"""Server-Side Rendered (SSR) Public SEO HTML, Dynamic robots.txt, Sitemap XML, Redirects, and True 404 Handler."""

from __future__ import annotations

import html as html_lib
import json
import os
import re
import urllib.request
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.db.models import F
from django.http import HttpResponse, HttpResponsePermanentRedirect, HttpResponseRedirect
from django.utils import timezone
from django.views import View

from apps.support.brand_inline import INLINE_JEEBLI_LOGO_DATA_URI
from apps.support.maintenance import get_effective_maintenance_state, render_maintenance_html
from apps.support.models import PublicSitePage, SeoNotFoundLog, SeoRedirect
from apps.support.seo_service import (
    ROBOTS_CACHE_KEY,
    SITEMAP_CACHE_KEY,
    build_robots_txt,
    build_sitemap_xml,
    ensure_system_legal_pages,
    load_published_seo_config,
    normalize_path,
    serialize_public_page,
    strip_html_tags,
)

_SPA_ASSETS_CACHE_KEY = "jeebli:ssr:spa_assets:v1"
_ASSET_TAG_RE = re.compile(
    r'(<script\b[^>]*type="module"[^>]*></script>|<link\b[^>]*rel="(?:stylesheet|modulepreload|icon)"[^>]*>)',
    flags=re.IGNORECASE,
)


def _absolute_url(base: str, path_or_url: str) -> str:
    s = str(path_or_url or "").strip()
    if not s:
        return base.rstrip("/")
    if s.startswith("http://") or s.startswith("https://"):
        return s
    if not s.startswith("/"):
        s = "/" + s
    return base.rstrip("/") + s


def _fetch_spa_asset_tags() -> str:
    """Extract Vite production CSS/JS tags from internal admin_web container or local dist/index.html."""
    cached = cache.get(_SPA_ASSETS_CACHE_KEY)
    if isinstance(cached, str) and cached:
        return cached

    raw_html = ""
    # 1) Try internal Docker admin_web service first (fast loopback/bridge fetch)
    internal_url = os.environ.get("ADMIN_WEB_INTERNAL_URL", "http://admin_web:8080/index.html")
    try:
        req = urllib.request.Request(internal_url, headers={"User-Agent": "JEEBLI-SSR/1.0"})
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            if resp.status == 200:
                raw_html = resp.read().decode("utf-8", errors="ignore")
    except Exception:
        raw_html = ""

    # 2) Fallback to local built dist/index.html (useful during local dev/testing)
    if not raw_html:
        candidate = Path(settings.BASE_DIR).parent / "admin-web" / "dist" / "index.html"
        if candidate.exists():
            try:
                raw_html = candidate.read_text(encoding="utf-8", errors="ignore")
            except Exception:
                raw_html = ""

    tags = _ASSET_TAG_RE.findall(raw_html) if raw_html else []
    joined = "\n  ".join(tags)
    if joined:
        cache.set(_SPA_ASSETS_CACHE_KEY, joined, timeout=60)
    return joined


def _safe_json_for_script(obj: object) -> str:
    """Safely encode JSON for embedding inside <script> (escaping </script> sequences)."""
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


def _filter_active_footer_custom_links(landing_cfg: dict, published_map: dict[str, PublicSitePage]) -> list[dict]:
    """Filter custom footer links so deleted/draft/hidden linked pages never produce broken links publicly."""
    raw = landing_cfg.get("footer", {}).get("custom_links") or []
    result: list[dict] = []
    for item in raw:
        if not isinstance(item, dict) or item.get("enabled") is False:
            continue
        href = str(item.get("href") or "").strip()
        page_slug = str(item.get("page_slug") or "").strip().lower()
        if page_slug and page_slug not in ("contact",) and page_slug not in published_map:
            continue
        if href.startswith("/") and href not in ("/", "/contact"):
            slug_guess = href.strip("/").lower()
            if slug_guess not in published_map and not SeoRedirect.objects.filter(source_path=normalize_path(href), is_active=True).exists():
                continue
        result.append(item)
    return result


def _build_json_ld(
    *,
    route_path: str,
    title: str,
    description: str,
    canonical_url: str,
    og_image_abs: str,
    seo_cfg: dict,
    landing_cfg: dict,
    page: PublicSitePage | None = None,
    custom_schema_raw: str = "",
) -> list[dict]:
    base = seo_cfg["site_url"].rstrip("/")
    org_cfg = seo_cfg.get("organization") or {}
    brand = landing_cfg.get("brand") or {}
    contact = landing_cfg.get("contact") or {}
    social = landing_cfg.get("social_links") or {}

    same_as = [
        str(social.get(k) or "").strip()
        for k in ("instagram", "facebook", "telegram", "tiktok", "youtube")
        if str(social.get(k) or "").strip().startswith("http")
    ]

    org_obj: dict = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": org_cfg.get("legal_name") or f"{seo_cfg.get('site_name_ar', 'جيبلي')} | {seo_cfg.get('site_name_en', 'JEEBLI')}",
        "url": base,
        "logo": _absolute_url(base, org_cfg.get("logo_url") or brand.get("logo_url") or "/jeebli-logo.png"),
        "description": seo_cfg.get("default_description") or description,
    }
    if same_as:
        org_obj["sameAs"] = same_as
    contact_phone = (org_cfg.get("phone") or contact.get("phone") or contact.get("whatsapp") or "").strip()
    contact_email = (org_cfg.get("email") or contact.get("email") or "").strip()
    if contact_phone or contact_email:
        cp: dict = {"@type": "ContactPoint", "contactType": "customer service", "areaServed": "IQ", "availableLanguage": ["ar"]}
        if contact_phone:
            cp["telephone"] = contact_phone
        if contact_email:
            cp["email"] = contact_email
        org_obj["contactPoint"] = [cp]

    graph: list[dict] = [
        org_obj,
        {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": f"{seo_cfg.get('site_name_ar', 'جيبلي')} | {seo_cfg.get('site_name_en', 'JEEBLI')}",
            "url": base,
            "inLanguage": "ar",
        },
        {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": description,
            "url": canonical_url,
            "inLanguage": "ar",
            "primaryImageOfPage": og_image_abs,
        },
    ]

    # LocalBusiness ONLY when admin explicitly enabled AND entered real complete address + contact (zero fabricated claims!)
    if (
        org_cfg.get("enable_local_business")
        and str(org_cfg.get("street_address") or "").strip()
        and str(org_cfg.get("address_locality") or "").strip()
        and contact_phone
    ):
        graph.append(
            {
                "@context": "https://schema.org",
                "@type": "LocalBusiness",
                "name": org_obj["name"],
                "url": base,
                "image": og_image_abs,
                "telephone": contact_phone,
                "address": {
                    "@type": "PostalAddress",
                    "streetAddress": str(org_cfg.get("street_address")).strip(),
                    "addressLocality": str(org_cfg.get("address_locality")).strip(),
                    "addressCountry": str(org_cfg.get("address_country") or "IQ").strip(),
                },
            }
        )

    # FAQPage on Home ONLY for real visible FAQs
    if route_path == "/" and landing_cfg.get("sections_visibility", {}).get("faqs", True) is not False:
        faq_items = [
            f
            for f in (landing_cfg.get("faqs", {}).get("items") or [])
            if isinstance(f, dict) and str(f.get("question") or "").strip() and str(f.get("answer") or "").strip()
        ]
        if faq_items:
            graph.append(
                {
                    "@context": "https://schema.org",
                    "@type": "FAQPage",
                    "mainEntity": [
                        {
                            "@type": "Question",
                            "name": str(f["question"]).strip(),
                            "acceptedAnswer": {"@type": "Answer", "text": str(f["answer"]).strip()},
                        }
                        for f in faq_items
                    ],
                }
            )

    # BreadcrumbList on inner pages (/contact, /privacy-policy, /terms, /<slug>)
    if route_path != "/":
        crumb_name = "تواصل معنا" if route_path == "/contact" else (page.name if page else title)
        graph.append(
            {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "الرئيسية", "item": f"{base}/"},
                    {"@type": "ListItem", "position": 2, "name": crumb_name, "item": canonical_url},
                ],
            }
        )

    # Custom JSON-LD (already validated as JSON on save)
    if custom_schema_raw:
        try:
            parsed = json.loads(custom_schema_raw)
            if isinstance(parsed, list):
                graph.extend([x for x in parsed if isinstance(x, dict)])
            elif isinstance(parsed, dict):
                graph.append(parsed)
        except Exception:
            pass

    return graph


def _render_ssr_semantic_body(
    *,
    route_path: str,
    landing_cfg: dict,
    published_map: dict[str, PublicSitePage],
    page: PublicSitePage | None,
    is_not_found: bool,
) -> str:
    """Render full crawlable Arabic RTL semantic HTML inside #root before React hydrates."""
    brand = landing_cfg.get("brand") or {}
    nav_links = [l for l in (landing_cfg.get("navbar", {}).get("links") or []) if isinstance(l, dict) and l.get("enabled", True)]
    footer = landing_cfg.get("footer") or {}
    custom_footer_links = _filter_active_footer_custom_links(landing_cfg, published_map)

    nav_html = "".join(
        f'<a href="{html_lib.escape(str(l.get("href") or "/"), quote=True)}" style="color:#0A2351;text-decoration:none;font-weight:800">{html_lib.escape(str(l.get("label") or ""))}</a>'
        for l in nav_links
    )

    logo_raw = str(brand.get("logo_url") or "/jeebli-logo.png").strip()
    logo_src = INLINE_JEEBLI_LOGO_DATA_URI if logo_raw in ("", "/jeebli-logo.png", "/jeebli-logo.webp") else logo_raw
    header_html = (
        '<header style="background:#fff;border-bottom:1px solid #eef2f7;padding:14px 20px">'
        '<div style="max-width:1200px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">'
        f'<a href="/"><img src="{html_lib.escape(logo_src, quote=True)}" width="73" height="46" decoding="sync" '
        f'alt="{html_lib.escape(str(brand.get("logo_alt") or "شعار منصة جيبلي للتوصيل في العراق"), quote=True)}" style="height:46px;width:auto;display:block" /></a>'
        f'<nav aria-label="التنقل الرئيسي" style="display:flex;gap:18px;flex-wrap:wrap">{nav_html}</nav>'
        "</div></header>"
    )

    if is_not_found:
        main_html = (
            '<main style="max-width:760px;margin:64px auto;padding:32px 20px;text-align:center">'
            '<div style="display:inline-block;background:#FFF7D6;color:#0A2351;padding:6px 16px;border-radius:999px;font-weight:900;margin-bottom:12px">خطأ 404</div>'
            '<h1 style="font-size:34px;color:#0A2351;margin:0 0 12px">الصفحة غير موجودة</h1>'
            '<p style="color:#475569;font-size:16px;line-height:1.8;margin:0 0 24px">عذراً، الرابط الذي طلبته غير موجود أو تم نقله إلى عنوان آخر في منصة جيبلي.</p>'
            '<div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap">'
            '<a href="/" style="background:#FFC700;color:#0A2351;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:900">العودة إلى الصفحة الرئيسية</a>'
            '<a href="/contact" style="background:#0A2351;color:#FFFFFF;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:800">تواصل معنا</a>'
            "</div></main>"
        )
    elif route_path == "/":
        hero = landing_cfg.get("hero") or {}
        features = landing_cfg.get("features") or {}
        how = landing_cfg.get("how_it_works") or {}
        services = landing_cfg.get("services") or {}
        faqs = landing_cfg.get("faqs") or {}

        feat_html = "".join(
            f'<article><h3>{html_lib.escape(str(it.get("title") or ""))}</h3><p>{html_lib.escape(str(it.get("description") or ""))}</p></article>'
            for it in (features.get("items") or [])
            if isinstance(it, dict)
        )
        steps_html = "".join(
            f'<li><h3>{html_lib.escape(str(st.get("title") or ""))}</h3><p>{html_lib.escape(str(st.get("description") or ""))}</p></li>'
            for st in (how.get("steps") or [])
            if isinstance(st, dict)
        )
        srv_html = "".join(
            f'<article><h3>{html_lib.escape(str(it.get("title") or ""))}</h3><p>{html_lib.escape(str(it.get("description") or ""))}</p></article>'
            for it in (services.get("items") or [])
            if isinstance(it, dict)
        )
        faq_html = "".join(
            f'<article><h3>{html_lib.escape(str(it.get("question") or ""))}</h3><p>{html_lib.escape(str(it.get("answer") or ""))}</p></article>'
            for it in (faqs.get("items") or [])
            if isinstance(it, dict)
        )
        rider_raw = str(brand.get("rider_image_url") or "/jeebli-bike.png").strip()
        rider_src = "/jeebli-bike.webp" if rider_raw in ("", "/jeebli-bike.png", "/jeebli-bike.webp") else rider_raw
        main_html = (
            '<main style="max-width:1200px;margin:0 auto;padding:32px 20px">'
            f'<section id="hero"><h1>{html_lib.escape(str(hero.get("title") or "جيبلي... طلبك يوصل بسرعة وأمان"))}</h1>'
            f'<p>{html_lib.escape(str(hero.get("subtitle") or ""))}</p>'
            f'<img src="{html_lib.escape(rider_src, quote=True)}" width="520" height="388" fetchpriority="high" decoding="sync" '
            f'alt="{html_lib.escape(str(brand.get("rider_alt") or "سائق توصيل منصة جيبلي"), quote=True)}" loading="eager" style="max-width:340px;height:auto" />'
            "</section>"
            f'<section id="features"><h2>{html_lib.escape(str(features.get("title") or "مزايا تصنع الفرق"))}</h2><div>{feat_html}</div></section>'
            f'<section id="how-it-works"><h2>{html_lib.escape(str(how.get("title") or "كيف يعمل جيبلي؟"))}</h2><ol>{steps_html}</ol></section>'
            f'<section id="services"><h2>{html_lib.escape(str(services.get("title") or "خدماتنا"))}</h2><div>{srv_html}</div></section>'
            f'<section id="faqs"><h2>{html_lib.escape(str(faqs.get("title") or "الأسئلة الشائعة"))}</h2><div>{faq_html}</div></section>'
            "</main>"
        )
    elif route_path == "/contact":
        contact = landing_cfg.get("contact") or {}
        c_vis = contact.get("visibility") or {}
        wa_val = "" if c_vis.get("whatsapp") is False else str(contact.get("whatsapp") or "").strip()
        phone_val = "" if c_vis.get("phone") is False else str(contact.get("phone") or "").strip()
        email_val = "" if c_vis.get("email") is False else str(contact.get("email") or "").strip()
        addr_val = "" if c_vis.get("address") is False else str(contact.get("address") or "").strip()
        hours_val = "" if c_vis.get("working_hours") is False else str(contact.get("working_hours") or "").strip()
        details_parts = []
        if wa_val:
            details_parts.append(f'<div style="padding:10px 12px;border-radius:12px;background:#f8fbff;border:1px solid #edf2f7;margin-bottom:8px"><strong>واتساب:</strong> <span dir="ltr">{html_lib.escape(wa_val)}</span></div>')
        if phone_val:
            details_parts.append(f'<div style="padding:10px 12px;border-radius:12px;background:#f8fbff;border:1px solid #edf2f7;margin-bottom:8px"><strong>الهاتف:</strong> <span dir="ltr">{html_lib.escape(phone_val)}</span></div>')
        if email_val:
            details_parts.append(f'<div style="padding:10px 12px;border-radius:12px;background:#f8fbff;border:1px solid #edf2f7;margin-bottom:8px"><strong>البريد الإلكتروني:</strong> <span dir="ltr">{html_lib.escape(email_val)}</span></div>')
        if addr_val:
            details_parts.append(f'<div style="padding:10px 12px;border-radius:12px;background:#f8fbff;border:1px solid #edf2f7;margin-bottom:8px"><strong>العنوان:</strong> {html_lib.escape(addr_val)}</div>')
        if hours_val:
            details_parts.append(f'<div style="padding:10px 12px;border-radius:12px;background:#f8fbff;border:1px solid #edf2f7;margin-bottom:8px"><strong>ساعات العمل:</strong> {html_lib.escape(hours_val)}</div>')
        details_html = "".join(details_parts) or '<p style="color:#64748b">يمكنك التواصل معنا مباشرة عبر نموذج الرسائل وسيتواصل معك فريق جيبلي قريباً.</p>'
        main_html = (
            '<main style="background:#f8fbff;padding:36px 20px 64px">'
            '<div style="max-width:1180px;margin:0 auto">'
            '<nav aria-label="مسار التنقل" style="font-size:13px;color:#64748b;margin-bottom:14px"><a href="/" style="color:#0A2351;text-decoration:none;font-weight:800">الرئيسية</a> / <span>تواصل معنا</span></nav>'
            '<div style="text-align:center;max-width:680px;margin:0 auto 28px">'
            '<span style="display:inline-block;background:#FFF7D6;border:1px solid #fde047;color:#0A2351;font-size:13px;font-weight:800;padding:4px 16px;border-radius:999px;margin-bottom:10px">نحن هنا لخدمتك</span>'
            f'<h1 style="margin:0 0 8px;font-size:32px;font-weight:900;color:#0A2351">{html_lib.escape(str(contact.get("title") or "تواصل معنا"))}</h1>'
            f'<p style="margin:0;color:#475569;font-size:15px;line-height:1.75">{html_lib.escape(str(contact.get("subtitle") or ""))}</p>'
            '</div>'
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;align-items:start">'
            f'<div style="background:#fff;border:1px solid #e7eef8;border-radius:22px;padding:24px"><h2 style="margin:0 0 14px;color:#0A2351;font-size:19px">وسائل التواصل الرسمية</h2>{details_html}</div>'
            f'<div style="background:#fff;border:1px solid #e7eef8;border-radius:22px;padding:24px"><h2 style="margin:0 0 6px;color:#0A2351;font-size:19px">{html_lib.escape(str(contact.get("form_title") or "أرسل لنا رسالة"))}</h2><p style="margin:0 0 14px;color:#64748b;font-size:13.5px">{html_lib.escape(str(contact.get("form_subtitle") or ""))}</p></div>'
            '</div></div></main>'
        )
    else:
        assert page is not None
        cover_html = ""
        if page.cover_image_url:
            cover_html = (
                f'<img src="{html_lib.escape(page.cover_image_url, quote=True)}" '
                f'alt="{html_lib.escape(page.cover_image_alt or page.h1_title, quote=True)}" '
                'loading="lazy" style="max-width:100%;border-radius:16px;margin:16px 0" />'
            )
        updated_html = (
            f'<p style="color:#64748b;font-size:13px">آخر تحديث: {html_lib.escape(page.last_updated_label)}</p>'
            if page.last_updated_label
            else ""
        )
        main_html = (
            '<main style="max-width:920px;margin:0 auto;padding:36px 20px">'
            f'<nav aria-label="مسار التنقل"><a href="/">الرئيسية</a> / <span>{html_lib.escape(page.name)}</span></nav>'
            f'<h1>{html_lib.escape(page.h1_title)}</h1>'
            f'{f"<p>{html_lib.escape(page.subtitle)}</p>" if page.subtitle else ""}'
            f"{updated_html}{cover_html}"
            f'<article>{page.body_html}</article>'
            "</main>"
        )

    privacy_url = str(footer.get("privacy_url") or "/privacy-policy").strip() or "/privacy-policy"
    terms_url = str(footer.get("terms_url") or "/terms").strip() or "/terms"
    extra_footer_html = "".join(
        f'<a href="{html_lib.escape(str(cl.get("href") or "/"), quote=True)}" style="color:#fff;margin-left:14px">{html_lib.escape(str(cl.get("label") or ""))}</a>'
        for cl in custom_footer_links
    )
    footer_html = (
        '<footer style="background:#0A2351;color:#fff;padding:28px 20px;margin-top:40px">'
        '<div style="max-width:1200px;margin:0 auto">'
        f'<p>{html_lib.escape(str(footer.get("description") or brand.get("tagline_ar") or ""))}</p>'
        '<nav aria-label="روابط التذييل">'
        f'<a href="{html_lib.escape(privacy_url, quote=True)}" style="color:#FFC700;margin-left:14px">{html_lib.escape(str(footer.get("privacy_label") or "سياسة الخصوصية"))}</a>'
        f'<a href="{html_lib.escape(terms_url, quote=True)}" style="color:#FFC700;margin-left:14px">{html_lib.escape(str(footer.get("terms_label") or "الشروط والأحكام"))}</a>'
        f"{extra_footer_html}"
        "</nav>"
        f'<p style="opacity:.75;font-size:13px">{html_lib.escape(str(footer.get("copyright") or ""))}</p>'
        "</div></footer>"
    )
    return header_html + main_html + footer_html


class PublicRobotsTxtView(View):
    """Serve dynamic robots.txt managed from Admin SEO Manager."""

    def get(self, request):
        txt = cache.get(ROBOTS_CACHE_KEY)
        if not isinstance(txt, str) or not txt:
            txt = build_robots_txt()
            cache.set(ROBOTS_CACHE_KEY, txt, timeout=300)
        resp = HttpResponse(txt, content_type="text/plain; charset=utf-8", status=200)
        resp["Cache-Control"] = "public, max-age=300"
        return resp


class PublicSitemapXmlView(View):
    """Serve dynamic XML Sitemap containing ONLY published, visible, indexable public pages."""

    def get(self, request):
        xml_text = cache.get(SITEMAP_CACHE_KEY)
        if not isinstance(xml_text, str) or not xml_text:
            xml_text = build_sitemap_xml()
            cache.set(SITEMAP_CACHE_KEY, xml_text, timeout=300)
        resp = HttpResponse(xml_text, content_type="application/xml; charset=utf-8", status=200)
        resp["Cache-Control"] = "public, max-age=300"
        return resp


class PublicSiteSSRView(View):
    """Full Server-Side Rendered HTML5 + SEO + JSON-LD + React SPA Hydration + Redirects + True 404 + 503 Maintenance."""

    def get(self, request, subpath: str = ""):
        # 1. Maintenance Mode Gate: Return HTTP 503 + Retry-After + X-Robots-Tag: noindex (NEVER index maintenance page!)
        maint_state = get_effective_maintenance_state()
        if maint_state.get("is_active"):
            html_503 = render_maintenance_html(maint_state)
            retry_after = int(maint_state.get("retry_after_seconds") or 1800)
            resp = HttpResponse(html_503, status=503, content_type="text/html; charset=utf-8")
            resp["Retry-After"] = str(retry_after)
            resp["X-Robots-Tag"] = "noindex, nofollow, noarchive"
            resp["Cache-Control"] = "no-store, no-cache, must-revalidate"
            return resp

        ensure_system_legal_pages()
        route_path = normalize_path("/" + (subpath or "").lstrip("/"))

        # 2. Check active 301/302 Redirects
        redir = SeoRedirect.objects.filter(source_path=route_path, is_active=True).first()
        if redir is not None:
            SeoRedirect.objects.filter(id=redir.id).update(
                hit_count=F("hit_count") + 1,
                last_used_at=timezone.now(),
            )
            if redir.status_code == SeoRedirect.StatusCode.PERMANENT_301:
                return HttpResponsePermanentRedirect(redir.target_url)
            return HttpResponseRedirect(redir.target_url)

        # 3. Load SEO & Landing Configs + Published Public Pages
        seo_cfg, _ = load_published_seo_config()
        base = seo_cfg["site_url"].rstrip("/")

        from apps.support.landing_views import _enrich_with_qr, _load_published_config

        landing_cfg, landing_ver = _load_published_config()
        landing_cfg = _enrich_with_qr(landing_cfg)

        published_pages = list(
            PublicSitePage.objects.filter(
                status=PublicSitePage.Status.PUBLISHED,
                is_visible=True,
            ).order_by("sort_order", "created_at")
        )
        published_map = {p.slug: p for p in published_pages}

        # Filter broken custom footer links cleanly
        landing_cfg.setdefault("footer", {})["custom_links"] = _filter_active_footer_custom_links(landing_cfg, published_map)

        active_page: PublicSitePage | None = None
        is_not_found = False

        if route_path == "/":
            sec = seo_cfg.get("home_seo") or {}
            title = (sec.get("title") or landing_cfg.get("seo", {}).get("title") or seo_cfg["default_title"]).strip()
            description = (sec.get("description") or landing_cfg.get("seo", {}).get("description") or seo_cfg["default_description"]).strip()
            canonical = (sec.get("canonical") or f"{base}/").strip()
            og_img = _absolute_url(base, sec.get("og_image_url") or seo_cfg.get("default_og_image_url") or "/jeebli-og-share.jpg")
            og_alt = (sec.get("og_image_alt") or seo_cfg.get("default_og_image_alt") or title).strip()
            allow_index = bool(sec.get("index", True))
            allow_follow = bool(sec.get("follow", True))
            custom_schema = str(sec.get("schema_json") or "")
        elif route_path == "/contact":
            sec = seo_cfg.get("contact_seo") or {}
            title = (sec.get("title") or f"تواصل معنا | {seo_cfg.get('site_name_ar', 'جيبلي')} {seo_cfg.get('site_name_en', 'JEEBLI')}").strip()
            description = (sec.get("description") or landing_cfg.get("contact", {}).get("subtitle") or seo_cfg["default_description"]).strip()
            canonical = (sec.get("canonical") or f"{base}/contact").strip()
            og_img = _absolute_url(base, sec.get("og_image_url") or seo_cfg.get("default_og_image_url") or "/jeebli-og-share.jpg")
            og_alt = (sec.get("og_image_alt") or seo_cfg.get("default_og_image_alt") or title).strip()
            allow_index = bool(sec.get("index", True))
            allow_follow = bool(sec.get("follow", True))
            custom_schema = str(sec.get("schema_json") or "")
        else:
            slug = route_path.lstrip("/").lower()
            active_page = published_map.get(slug)
            if active_page is not None:
                title = (active_page.seo_title or f"{active_page.name} | {seo_cfg.get('site_name_ar', 'جيبلي')} {seo_cfg.get('site_name_en', 'JEEBLI')}").strip()
                description = (
                    active_page.seo_description
                    or active_page.subtitle
                    or strip_html_tags(active_page.body_html)[:155]
                    or seo_cfg["default_description"]
                ).strip()
                canonical = (active_page.seo_canonical or f"{base}/{active_page.slug}").strip()
                og_img = _absolute_url(
                    base,
                    active_page.seo_og_image_url
                    or active_page.cover_image_url
                    or seo_cfg.get("default_og_image_url")
                    or "/jeebli-og-share.jpg",
                )
                og_alt = (active_page.seo_og_image_alt or active_page.cover_image_alt or active_page.h1_title).strip()
                allow_index = bool(active_page.seo_index)
                allow_follow = bool(active_page.seo_follow)
                custom_schema = str(active_page.seo_schema_json or "")
            else:
                is_not_found = True
                title = f"الصفحة غير موجودة (404) | {seo_cfg.get('site_name_ar', 'جيبلي')} {seo_cfg.get('site_name_en', 'JEEBLI')}"
                description = "الصفحة المطلوبة غير موجودة على منصة جيبلي."
                canonical = f"{base}{route_path}"
                og_img = _absolute_url(base, seo_cfg.get("default_og_image_url") or "/jeebli-og-share.jpg")
                og_alt = title
                allow_index = False
                allow_follow = False
                custom_schema = ""
                # Log 404 for admin broken-link resolution (cap table noise)
                try:
                    if not any(noisy in route_path.lower() for noisy in (".php", ".env", "wp-", ".git", ".aspx")):
                        existing_404 = SeoNotFoundLog.objects.filter(path=route_path[:255]).first()
                        if existing_404:
                            SeoNotFoundLog.objects.filter(id=existing_404.id).update(
                                hits=F("hits") + 1,
                                last_seen_at=timezone.now(),
                                last_referer=str(request.META.get("HTTP_REFERER") or "")[:300],
                                last_user_agent=str(request.META.get("HTTP_USER_AGENT") or "")[:200],
                            )
                        elif SeoNotFoundLog.objects.count() < 500:
                            SeoNotFoundLog.objects.create(
                                path=route_path[:255],
                                hits=1,
                                last_referer=str(request.META.get("HTTP_REFERER") or "")[:300],
                                last_user_agent=str(request.META.get("HTTP_USER_AGENT") or "")[:200],
                            )
                except Exception:
                    pass

        robots_directive = f"{'index' if allow_index else 'noindex'}, {'follow' if allow_follow else 'nofollow'}"

        # Verification Meta Tags
        ver = seo_cfg.get("verification") or {}
        ver_tags: list[str] = []
        if ver.get("google"):
            ver_tags.append(f'<meta name="google-site-verification" content="{html_lib.escape(ver["google"], quote=True)}" />')
        if ver.get("bing"):
            ver_tags.append(f'<meta name="msvalidate.01" content="{html_lib.escape(ver["bing"], quote=True)}" />')
        if ver.get("yandex"):
            ver_tags.append(f'<meta name="yandex-verification" content="{html_lib.escape(ver["yandex"], quote=True)}" />')
        ver_html = "\n  ".join(ver_tags)

        json_ld_list = (
            []
            if is_not_found
            else _build_json_ld(
                route_path=route_path,
                title=title,
                description=description,
                canonical_url=canonical,
                og_image_abs=og_img,
                seo_cfg=seo_cfg,
                landing_cfg=landing_cfg,
                page=active_page,
                custom_schema_raw=custom_schema,
            )
        )
        json_ld_html = (
            f'<script id="jeebli-jsonld-seo" type="application/ld+json">{_safe_json_for_script(json_ld_list)}</script>'
            if json_ld_list
            else ""
        )

        ssr_bootstrap = {
            "routePath": route_path,
            "isNotFound": is_not_found,
            "landingVersion": landing_ver,
            "landingConfig": landing_cfg,
            "activePage": serialize_public_page(active_page) if active_page else None,
            "publicPages": [
                {
                    "id": str(p.id),
                    "page_kind": p.page_kind,
                    "name": p.name,
                    "slug": p.slug,
                    "url_path": f"/{p.slug}",
                    "h1_title": p.h1_title,
                    "seo_index": p.seo_index,
                }
                for p in published_pages
            ],
            "seoMeta": {
                "site_url": base,
                "site_name_ar": seo_cfg.get("site_name_ar", "جيبلي"),
                "site_name_en": seo_cfg.get("site_name_en", "JEEBLI"),
                "default_og_image_url": seo_cfg.get("default_og_image_url", "/jeebli-og-share.jpg"),
                "home_seo": seo_cfg.get("home_seo", {}),
                "contact_seo": seo_cfg.get("contact_seo", {}),
                "tracking": seo_cfg.get("tracking", {}),
            },
        }

        semantic_body = _render_ssr_semantic_body(
            route_path=route_path,
            landing_cfg=landing_cfg,
            published_map=published_map,
            page=active_page,
            is_not_found=is_not_found,
        )
        spa_assets = _fetch_spa_asset_tags()
        keywords_meta = (
            f'<meta name="keywords" content="{html_lib.escape(str(seo_cfg.get("primary_keywords") or ""), quote=True)}" />'
            if route_path == "/" and str(seo_cfg.get("primary_keywords") or "").strip()
            else ""
        )

        doc = f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html_lib.escape(title)}</title>
  <meta name="description" content="{html_lib.escape(description, quote=True)}" />
  {keywords_meta}
  <meta name="robots" content="{robots_directive}" />
  <link rel="canonical" href="{html_lib.escape(canonical, quote=True)}" />
  <link rel="icon" type="image/png" href="/jeebli-logo.png" />
  {'<link rel="preload" as="image" type="image/webp" href="/jeebli-bike.webp" fetchpriority="high" />' if route_path == "/" else ""}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  {ver_html}
  <meta property="og:type" content="{'article' if active_page else 'website'}" />
  <meta property="og:locale" content="ar_IQ" />
  <meta property="og:site_name" content="{html_lib.escape(seo_cfg.get('site_name_ar', 'جيبلي') + ' | ' + seo_cfg.get('site_name_en', 'JEEBLI'), quote=True)}" />
  <meta property="og:title" content="{html_lib.escape(title, quote=True)}" />
  <meta property="og:description" content="{html_lib.escape(description, quote=True)}" />
  <meta property="og:url" content="{html_lib.escape(canonical, quote=True)}" />
  <meta property="og:image" content="{html_lib.escape(og_img, quote=True)}" />
  <meta property="og:image:secure_url" content="{html_lib.escape(og_img, quote=True)}" />
  <meta property="og:image:type" content="{'image/jpeg' if og_img.lower().endswith(('.jpg', '.jpeg')) else ('image/webp' if og_img.lower().endswith('.webp') else 'image/png')}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="{html_lib.escape(og_alt, quote=True)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{html_lib.escape(title, quote=True)}" />
  <meta name="twitter:description" content="{html_lib.escape(description, quote=True)}" />
  <meta name="twitter:image" content="{html_lib.escape(og_img, quote=True)}" />
  <meta name="twitter:image:alt" content="{html_lib.escape(og_alt, quote=True)}" />
  {json_ld_html}
  {spa_assets}
</head>
<body style="margin:0;font-family:'Cairo',system-ui,sans-serif;background:#ffffff;color:#0A2351">
  <div id="root">{semantic_body}</div>
  <script id="jeebli-ssr-data" type="application/json">{_safe_json_for_script(ssr_bootstrap)}</script>
</body>
</html>
"""
        status_code = 404 if is_not_found else 200
        resp = HttpResponse(doc, status=status_code, content_type="text/html; charset=utf-8")
        resp["X-Robots-Tag"] = robots_directive
        resp["Cache-Control"] = "no-store" if is_not_found else "public, max-age=60, stale-while-revalidate=300"
        return resp
