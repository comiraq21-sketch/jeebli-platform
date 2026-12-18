"""Core SEO, Sitemap XML, robots.txt, Redirects, HTML Sanitization, Public Pages & Internal Audit Engine."""

from __future__ import annotations

import copy
import html as html_lib
import json
import re
from html.parser import HTMLParser
from urllib.parse import urlparse
from xml.sax.saxutils import escape as xml_escape

from django.core.cache import cache
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.support.models import (
    PublicSitePage,
    PublicSitePageVersion,
    SeoConfigVersion,
    SeoNotFoundLog,
    SeoRedirect,
    SystemSetting,
)

SEO_DRAFT_KEY = "seo_global_draft"
SEO_PUBLISHED_KEY = "seo_global_published"
SEO_CACHE_KEY = "jeebli:seo:published:v1"
SITEMAP_CACHE_KEY = "jeebli:seo:sitemap_xml:v1"
ROBOTS_CACHE_KEY = "jeebli:seo:robots_txt:v1"

RESERVED_SLUGS = {
    "",
    "admin",
    "portal",
    "api",
    "contact",
    "health",
    "static",
    "media",
    "assets",
    "robots.txt",
    "sitemap.xml",
    "favicon.ico",
    "sw.js",
    "restaurant-portal",
    "public-ssr",
    "login",
    "logout",
    "auth",
    "preview",
    "draft",
}

_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_GA4_RE = re.compile(r"^G-[A-Z0-9]{6,16}$")
_GTM_RE = re.compile(r"^GTM-[A-Z0-9]{4,16}$")
_PIXEL_RE = re.compile(r"^[0-9]{8,22}$")
_VERIFY_TOKEN_RE = re.compile(r"^[A-Za-z0-9_\-\.=]{6,160}$")

ALLOWED_HTML_TAGS = {
    "p",
    "br",
    "h2",
    "h3",
    "h4",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "ul",
    "ol",
    "li",
    "blockquote",
    "a",
    "img",
    "hr",
    "div",
    "span",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
}

VOID_HTML_TAGS = {"br", "hr", "img"}

ALLOWED_HTML_ATTRS: dict[str, set[str]] = {
    "a": {"href", "title", "target", "rel"},
    "img": {"src", "alt", "title", "width", "height", "loading"},
    "p": {"dir"},
    "div": {"dir"},
    "h2": {"id", "dir"},
    "h3": {"id", "dir"},
    "h4": {"id", "dir"},
    "span": {"dir"},
    "ul": {"dir"},
    "ol": {"dir"},
}


def is_safe_url(url: str) -> bool:
    s = str(url or "").strip()
    if not s:
        return True
    if s.startswith("/") and not s.startswith("//"):
        return True
    if s.startswith("#"):
        return True
    parsed = urlparse(s)
    return parsed.scheme in ("https", "http") and bool(parsed.netloc)


def sanitize_url(url: str, field_name: str) -> str:
    s = str(url or "").strip()
    if not is_safe_url(s):
        raise ValidationError(
            {field_name: f"الرابط غير آمن أو غير صالح ({field_name}). يُسمح فقط بـ https:// أو http:// أو مسار نسبي."}
        )
    return s


class _SafeHTMLSanitizer(HTMLParser):
    """Strict allowlist HTML sanitizer blocking scripts, iframes, styles, event handlers, and javascript: URIs."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in ("script", "style", "iframe", "object", "embed", "form", "input", "button", "textarea", "select"):
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return
        # Demote any raw <h1> inside rich body to <h2> to guarantee a single H1 per page!
        if t == "h1":
            t = "h2"
        if t not in ALLOWED_HTML_TAGS:
            return

        allowed = ALLOWED_HTML_ATTRS.get(t, set())
        clean_attrs: list[str] = []
        has_target_blank = False
        has_rel = False
        for k, v in attrs:
            ak = (k or "").lower().strip()
            if ak not in allowed or ak.startswith("on"):
                continue
            val = (v or "").strip()
            if ak in ("href", "src"):
                if not val or not is_safe_url(val):
                    continue
            if ak == "target":
                if val == "_blank":
                    has_target_blank = True
                else:
                    continue
            if ak == "rel":
                has_rel = True
                val = "noopener noreferrer"
            if ak == "loading" and val not in ("lazy", "eager"):
                val = "lazy"
            clean_attrs.append(f'{ak}="{html_lib.escape(val, quote=True)}"')

        if t == "a" and has_target_blank and not has_rel:
            clean_attrs.append('rel="noopener noreferrer"')
        if t == "img" and not any(a.startswith("loading=") for a in clean_attrs):
            clean_attrs.append('loading="lazy"')

        attr_str = (" " + " ".join(clean_attrs)) if clean_attrs else ""
        if t in VOID_HTML_TAGS:
            self.parts.append(f"<{t}{attr_str} />")
        else:
            self.parts.append(f"<{t}{attr_str}>")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("script", "style", "iframe", "object", "embed", "form", "input", "button", "textarea", "select"):
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return
        if t == "h1":
            t = "h2"
        if t in ALLOWED_HTML_TAGS and t not in VOID_HTML_TAGS:
            self.parts.append(f"</{t}>")

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        self.parts.append(html_lib.escape(data, quote=False))


def sanitize_rich_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    parser = _SafeHTMLSanitizer()
    parser.feed(str(raw_html))
    parser.close()
    return "".join(parser.parts).strip()


def strip_html_tags(raw_html: str) -> str:
    text = re.sub(r"<[^>]+>", " ", str(raw_html or ""))
    text = html_lib.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_slug(raw: str) -> str:
    s = str(raw or "").strip().lower().strip("/")
    s = re.sub(r"\s+", "-", s)
    s = re.sub(r"[^a-z0-9\-]", "", s)
    s = re.sub(r"-{2,}", "-", s).strip("-")
    return s


def validate_page_slug(raw_slug: str, *, exclude_id=None) -> str:
    slug = normalize_slug(raw_slug)
    if not slug or len(slug) < 2 or len(slug) > 90:
        raise ValidationError({"slug": "الرابط (Slug) يجب أن يكون بأحرف إنجليزية صغيرة وأرقام وشرطات فقط (2–90 حرفاً)، مثل about-us أو privacy-policy."})
    if not _SLUG_RE.match(slug):
        raise ValidationError({"slug": "صيغة الرابط غير صالحة. استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط مثل privacy-policy."})
    if slug in RESERVED_SLUGS:
        raise ValidationError({"slug": f"الرابط «/{slug}» محجوز لروابط النظام ولا يمكن استخدامه."})
    qs = PublicSitePage.objects.filter(slug=slug)
    if exclude_id is not None:
        qs = qs.exclude(id=exclude_id)
    if qs.exists():
        raise ValidationError({"slug": f"الرابط «/{slug}» مستخدم بالفعل لصفحة أخرى، يرجى اختيار رابط فريد."})
    return slug


def normalize_path(raw: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return "/"
    if s.startswith("http://") or s.startswith("https://"):
        parsed = urlparse(s)
        s = parsed.path or "/"
    if not s.startswith("/"):
        s = "/" + s
    if len(s) > 1:
        s = s.rstrip("/")
    return s


def check_redirect_loop(source_path: str, target_url: str, *, exclude_id=None) -> None:
    src = normalize_path(source_path)
    tgt = str(target_url or "").strip()
    if not tgt:
        raise ValidationError({"target_url": "يرجى إدخال الرابط الهدف للتحويل."})
    if not is_safe_url(tgt):
        raise ValidationError({"target_url": "الرابط الهدف غير آمن."})
    if tgt.startswith("/"):
        tgt_norm = normalize_path(tgt)
        if tgt_norm == src:
            raise ValidationError({"target_url": "لا يمكن إنشاء تحويل من رابط إلى نفسه (حلقة لا نهائية)."})
        # Walk existing redirect graph to prevent transitive loops (A -> B -> A)
        visited = {src}
        cur = tgt_norm
        for _ in range(20):
            if cur in visited:
                raise ValidationError({"target_url": "هذا التحويل يسبب حلقة تحويل (Redirect Loop) مع تحويل آخر."})
            visited.add(cur)
            qs = SeoRedirect.objects.filter(source_path=cur, is_active=True)
            if exclude_id is not None:
                qs = qs.exclude(id=exclude_id)
            nxt = qs.first()
            if not nxt or not nxt.target_url.startswith("/"):
                break
            cur = normalize_path(nxt.target_url)


def default_robots_txt(site_url: str = "https://jeebli.duckdns.org") -> str:
    base = site_url.rstrip("/")
    return (
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /admin/\n"
        "Disallow: /api/\n"
        "Disallow: /portal/\n"
        "Disallow: /restaurant-portal\n"
        "Disallow: /preview\n"
        "Disallow: /draft\n"
        f"\nSitemap: {base}/sitemap.xml\n"
    )


def default_seo_config() -> dict:
    site_url = "https://jeebli.duckdns.org"
    return {
        "site_url": site_url,
        "site_name_ar": "جيبلي",
        "site_name_en": "JEEBLI",
        "default_title": "جيبلي | JEEBLI — منصة توصيل عراقية بسرعة وأمان",
        "default_description": "منصة جيبلي العراقية للتوصيل تربط العميل والمطعم الشريك والمندوب المعتمد في تجربة سريعة وآمنة مع الدفع عند الاستلام.",
        "primary_keywords": "جيبلي, JEEBLI, توصيل العراق, توصيل طعام العراق, تطبيق توصيل بغداد, الدفع عند الاستلام",
        "default_og_image_url": "/jeebli-og-1200x630.png",
        "default_og_image_alt": "منصة جيبلي JEEBLI للتوصيل السريع والآمن في العراق",
        "organization": {
            "legal_name": "منصة جيبلي | JEEBLI",
            "logo_url": "/jeebli-logo.png",
            "email": "",
            "phone": "",
            "street_address": "",
            "address_locality": "",
            "address_country": "IQ",
            "enable_local_business": False,
        },
        "home_seo": {
            "title": "جيبلي | JEEBLI — طلبك يوصل بسرعة وأمان في العراق",
            "description": "منصة توصيل عراقية تربط العميل والمطعم والمندوب في تجربة واحدة سريعة وآمنة، نوصل طلبك لبابك في العراق بكل سهولة مع الدفع عند الاستلام.",
            "canonical": "",
            "og_image_url": "/jeebli-og-1200x630.png",
            "og_image_alt": "جيبلي — منصة توصيل عراقية بسرعة وأمان",
            "index": True,
            "follow": True,
            "schema_json": "",
        },
        "contact_seo": {
            "title": "تواصل معنا | جيبلي JEEBLI",
            "description": "تواصل مع فريق منصة جيبلي للاستفسارات العامة، شراكة المطاعم، أو الانضمام كمندوب توصيل معتمد في العراق.",
            "canonical": "",
            "og_image_url": "/jeebli-og-1200x630.png",
            "og_image_alt": "تواصل مع فريق منصة جيبلي في العراق",
            "index": True,
            "follow": True,
            "schema_json": "",
        },
        "robots_txt": default_robots_txt(site_url),
        "verification": {
            "google": "",
            "bing": "",
            "yandex": "",
        },
        "tracking": {
            "ga4_id": "",
            "gtm_id": "",
            "meta_pixel_id": "",
            "require_cookie_consent": True,
        },
    }


def _deep_merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    if not isinstance(override, dict):
        return out
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def is_dangerous_robots(robots_txt: str) -> bool:
    """Detect if robots.txt blocks the entire site or home page for all crawlers."""
    lines = [ln.strip() for ln in str(robots_txt or "").splitlines()]
    in_wildcard = False
    for ln in lines:
        low = ln.lower()
        if low.startswith("user-agent:"):
            agent = low.split(":", 1)[1].strip()
            in_wildcard = agent == "*"
        elif in_wildcard and low.startswith("disallow:"):
            rule = ln.split(":", 1)[1].strip()
            if rule in ("/", "/*"):
                return True
    return False


def _validate_optional_json_ld(raw_str: str, field_name: str) -> str:
    s = str(raw_str or "").strip()
    if not s:
        return ""
    try:
        parsed = json.loads(s)
    except json.JSONDecodeError as exc:
        raise ValidationError({field_name: "البيانات المنظمة JSON-LD يجب أن تكون كائن JSON صالحاً."}) from exc
    if not isinstance(parsed, (dict, list)):
        raise ValidationError({field_name: "البيانات المنظمة JSON-LD يجب أن تكون كائن أو مصفوفة JSON."})
    return json.dumps(parsed, ensure_ascii=False, indent=2)


def validate_and_sanitize_seo_config(
    raw: dict,
    *,
    confirm_home_noindex: bool = False,
    confirm_dangerous_robots: bool = False,
) -> dict:
    if not isinstance(raw, dict):
        raise ValidationError({"config": "يجب أن تكون إعدادات السيو كائن JSON صالحاً."})
    cfg = _deep_merge(default_seo_config(), raw)

    site_url = str(cfg.get("site_url") or "https://jeebli.duckdns.org").strip().rstrip("/")
    parsed_site = urlparse(site_url)
    if parsed_site.scheme not in ("https", "http") or not parsed_site.netloc:
        raise ValidationError({"site_url": "رابط الموقع الرسمي غير صالح (مثال: https://jeebli.duckdns.org أو https://jeebli.iq)."})
    cfg["site_url"] = f"{parsed_site.scheme}://{parsed_site.netloc}"

    cfg["default_og_image_url"] = sanitize_url(cfg.get("default_og_image_url", ""), "default_og_image_url")
    org = cfg.get("organization", {})
    org["logo_url"] = sanitize_url(org.get("logo_url", ""), "organization.logo_url")

    for section_key in ("home_seo", "contact_seo"):
        sec = cfg.get(section_key, {})
        sec["canonical"] = sanitize_url(sec.get("canonical", ""), f"{section_key}.canonical")
        sec["og_image_url"] = sanitize_url(sec.get("og_image_url", ""), f"{section_key}.og_image_url")
        sec["index"] = bool(sec.get("index", True))
        sec["follow"] = bool(sec.get("follow", True))
        sec["schema_json"] = _validate_optional_json_ld(sec.get("schema_json", ""), f"{section_key}.schema_json")

    if not cfg["home_seo"]["index"] and not confirm_home_noindex:
        raise ValidationError(
            {
                "confirm_home_noindex": "تحذير: أنت على وشك تفعيل noindex على الصفحة الرئيسية مما يزيلها من Google. يرجى التأكيد الصريح للمتابعة."
            }
        )

    # Validate robots.txt safely (strip control chars, keep standard directives only)
    robots_raw = str(cfg.get("robots_txt") or "").replace("\r\n", "\n").strip()
    if not robots_raw:
        robots_raw = default_robots_txt(cfg["site_url"])
    safe_lines: list[str] = []
    allowed_prefixes = ("user-agent:", "allow:", "disallow:", "sitemap:", "crawl-delay:", "#")
    for line in robots_raw.splitlines():
        st = line.strip()
        if not st:
            safe_lines.append("")
            continue
        if not any(st.lower().startswith(p) for p in allowed_prefixes):
            raise ValidationError({"robots_txt": f"سطر غير مدعوم في robots.txt: {st[:60]}"})
        safe_lines.append(st)
    robots_clean = "\n".join(safe_lines).strip() + "\n"
    if is_dangerous_robots(robots_clean) and not confirm_dangerous_robots:
        raise ValidationError(
            {
                "confirm_dangerous_robots": "تحذير خطير: القاعدة Disallow: / تمنع أرشفة الموقع بالكامل في محركات البحث. يرجى التأكيد الصريح إذا كنت متأكداً."
            }
        )
    cfg["robots_txt"] = robots_clean

    # Verification tokens
    ver = cfg.get("verification", {})
    for vk in ("google", "bing", "yandex"):
        val = str(ver.get(vk) or "").strip()
        if val and not _VERIFY_TOKEN_RE.match(val):
            raise ValidationError({f"verification.{vk}": f"رمز التحقق ({vk}) غير صالح. أدخل قيمة content فقط دون وسوم HTML."})
        ver[vk] = val

    # Optional analytics IDs
    trk = cfg.get("tracking", {})
    ga4 = str(trk.get("ga4_id") or "").strip().upper()
    gtm = str(trk.get("gtm_id") or "").strip().upper()
    px = str(trk.get("meta_pixel_id") or "").strip()
    if ga4 and not _GA4_RE.match(ga4):
        raise ValidationError({"tracking.ga4_id": "معرّف Google Analytics 4 يجب أن يكون بصيغة G-XXXXXXXXXX."})
    if gtm and not _GTM_RE.match(gtm):
        raise ValidationError({"tracking.gtm_id": "معرّف Google Tag Manager يجب أن يكون بصيغة GTM-XXXXXXX."})
    if px and not _PIXEL_RE.match(px):
        raise ValidationError({"tracking.meta_pixel_id": "معرّف Meta Pixel يجب أن يكون أرقاماً فقط (8 إلى 22 رقماً)."})
    trk["ga4_id"] = ga4
    trk["gtm_id"] = gtm
    trk["meta_pixel_id"] = px
    trk["require_cookie_consent"] = bool(trk.get("require_cookie_consent", True))

    return cfg


def load_published_seo_config() -> tuple[dict, int]:
    pub = SystemSetting.objects.filter(key=SEO_PUBLISHED_KEY).first()
    if pub and isinstance(pub.value_json, dict) and pub.value_json:
        latest = SeoConfigVersion.objects.filter(status=SeoConfigVersion.Status.PUBLISHED).first()
        ver = latest.version_number if latest else 1
        return _deep_merge(default_seo_config(), pub.value_json), ver
    return default_seo_config(), 0


def load_draft_seo_config() -> dict:
    draft = SystemSetting.objects.filter(key=SEO_DRAFT_KEY).first()
    if draft and isinstance(draft.value_json, dict) and draft.value_json:
        return _deep_merge(default_seo_config(), draft.value_json)
    pub, _ = load_published_seo_config()
    return pub


def invalidate_seo_and_site_caches() -> None:
    cache.delete(SEO_CACHE_KEY)
    cache.delete(SITEMAP_CACHE_KEY)
    cache.delete(ROBOTS_CACHE_KEY)
    cache.delete("jeebli:landing:published:v1")


def ensure_system_legal_pages() -> None:
    """Idempotently ensure Privacy Policy & Terms pages exist as honest admin-editable pages (no fabricated legal text)."""
    defaults_map = [
        {
            "page_kind": PublicSitePage.PageKind.PRIVACY,
            "slug": "privacy-policy",
            "name": "سياسة الخصوصية",
            "h1_title": "سياسة الخصوصية لمنصة جيبلي",
            "subtitle": "توضح هذه الصفحة كيفية تعامل منصة جيبلي مع بيانات المستخدمين وسيتم اعتماد النص الرسمي النهائي من إدارة المنصة.",
            "body_html": (
                "<p>تعمل إدارة منصة <strong>جيبلي (JEEBLI)</strong> حالياً على مراجعة واعتماد النص الرسمي النهائي لسياسة الخصوصية.</p>"
                "<h2>تحديث المحتوى</h2>"
                "<p>يمكن لإدارة المنصة تعديل نص سياسة الخصوصية ونشره مباشرة من لوحة التحكم عبر قسم «إدارة الصفحة ← إعدادات صفحة سياسة الخصوصية» دون الحاجة لأي تعديل برمجي.</p>"
                "<p>لأي استفسار حالي حول الخصوصية أو بيانات الحساب، يرجى التواصل معنا عبر <a href=\"/contact\">صفحة تواصل معنا</a>.</p>"
            ),
            "seo_title": "سياسة الخصوصية | جيبلي JEEBLI",
            "seo_description": "صفحة سياسة الخصوصية الرسمية لمنصة جيبلي للتوصيل في العراق، وتوضيح التزامنا بحماية بيانات العملاء والمطاعم والمناديب.",
            "sort_order": 10,
        },
        {
            "page_kind": PublicSitePage.PageKind.TERMS,
            "slug": "terms",
            "name": "الشروط والأحكام",
            "h1_title": "الشروط والأحكام لمنصة جيبلي",
            "subtitle": "توضح هذه الصفحة الضوابط التنظيمية لاستخدام منصة جيبلي وسيتم اعتماد النص الرسمي النهائي من إدارة المنصة.",
            "body_html": (
                "<p>تعمل إدارة منصة <strong>جيبلي (JEEBLI)</strong> حالياً على مراجعة واعتماد النص الرسمي النهائي للشروط والأحكام.</p>"
                "<h2>تحديث المحتوى</h2>"
                "<p>يمكن لإدارة المنصة تعديل نص الشروط والأحكام ونشره مباشرة من لوحة التحكم عبر قسم «إدارة الصفحة ← إعدادات صفحة الشروط والأحكام» دون الحاجة لأي تعديل برمجي.</p>"
                "<p>للاستفسارات التنظيمية أو طلبات الشراكة، تواصل معنا عبر <a href=\"/contact\">صفحة تواصل معنا</a>.</p>"
            ),
            "seo_title": "الشروط والأحكام | جيبلي JEEBLI",
            "seo_description": "الشروط والأحكام المنظمة لاستخدام منصة جيبلي للتوصيل وتطبيقات العملاء والمناديب وبوابة المطاعم الشريكة في العراق.",
            "sort_order": 20,
        },
    ]
    for item in defaults_map:
        if not PublicSitePage.objects.filter(page_kind=item["page_kind"]).exists():
            # Ensure slug uniqueness if admin already created a custom page with same slug
            slug = item["slug"]
            if PublicSitePage.objects.filter(slug=slug).exists():
                slug = f"jeebli-{slug}"
            page = PublicSitePage.objects.create(
                page_kind=item["page_kind"],
                slug=slug,
                name=item["name"],
                h1_title=item["h1_title"],
                subtitle=item["subtitle"],
                body_html=item["body_html"],
                last_updated_label="",
                status=PublicSitePage.Status.PUBLISHED,
                is_visible=True,
                sort_order=item["sort_order"],
                seo_title=item["seo_title"],
                seo_description=item["seo_description"],
                seo_og_image_url="/jeebli-og-1200x630.png",
                seo_og_image_alt=item["h1_title"],
                seo_index=True,
                seo_follow=True,
                published_at=timezone.now(),
            )
            PublicSitePageVersion.objects.create(
                page=page,
                version_number=1,
                snapshot_json=page_to_snapshot(page),
                note="إنشاء الصفحة الافتراضية القابلة للتعديل",
            )


def page_to_snapshot(page: PublicSitePage) -> dict:
    return {
        "name": page.name,
        "slug": page.slug,
        "h1_title": page.h1_title,
        "subtitle": page.subtitle,
        "body_html": page.body_html,
        "cover_image_url": page.cover_image_url,
        "cover_image_alt": page.cover_image_alt,
        "last_updated_label": page.last_updated_label,
        "status": page.status,
        "is_visible": page.is_visible,
        "sort_order": page.sort_order,
        "seo_title": page.seo_title,
        "seo_description": page.seo_description,
        "seo_canonical": page.seo_canonical,
        "seo_og_image_url": page.seo_og_image_url,
        "seo_og_image_alt": page.seo_og_image_alt,
        "seo_index": page.seo_index,
        "seo_follow": page.seo_follow,
        "seo_schema_json": page.seo_schema_json,
    }


def serialize_public_page(page: PublicSitePage, *, include_admin_fields: bool = False) -> dict:
    data = {
        "id": str(page.id),
        "page_kind": page.page_kind,
        "name": page.name,
        "slug": page.slug,
        "url_path": f"/{page.slug}",
        "h1_title": page.h1_title,
        "subtitle": page.subtitle,
        "body_html": page.body_html,
        "cover_image_url": page.cover_image_url,
        "cover_image_alt": page.cover_image_alt,
        "last_updated_label": page.last_updated_label,
        "status": page.status,
        "is_visible": page.is_visible,
        "sort_order": page.sort_order,
        "seo": {
            "title": page.seo_title or f"{page.name} | جيبلي JEEBLI",
            "description": page.seo_description or strip_html_tags(page.body_html)[:155],
            "canonical": page.seo_canonical,
            "og_image_url": page.seo_og_image_url,
            "og_image_alt": page.seo_og_image_alt or page.cover_image_alt or page.h1_title,
            "index": page.seo_index,
            "follow": page.seo_follow,
            "schema_json": page.seo_schema_json,
        },
        "version_number": page.version_number,
        "published_at": page.published_at.isoformat() if page.published_at else None,
        "updated_at": page.updated_at.isoformat() if page.updated_at else None,
    }
    if include_admin_fields:
        draft_data = page.draft_json if isinstance(page.draft_json, dict) and page.draft_json else page_to_snapshot(page)
        data["draft"] = draft_data
        data["has_unpublished_changes"] = bool(page.draft_json and page.draft_json != page_to_snapshot(page))
        data["versions"] = [
            {
                "id": str(v.id),
                "version_number": v.version_number,
                "note": v.note,
                "created_by_name": (v.created_by.full_name or "مدير") if v.created_by else "النظام",
                "created_at": v.created_at.isoformat(),
            }
            for v in page.versions.select_related("created_by")[:15]
        ]
    return data


def build_sitemap_entries() -> list[dict]:
    """Return ONLY public, published, visible, indexable URLs with accurate lastmod."""
    ensure_system_legal_pages()
    seo_cfg, _ = load_published_seo_config()
    base = seo_cfg["site_url"].rstrip("/")

    from apps.support.models import LandingPageVersion

    latest_landing = LandingPageVersion.objects.filter(status=LandingPageVersion.Status.PUBLISHED).first()
    home_lastmod = (
        latest_landing.published_at or latest_landing.updated_at
        if latest_landing
        else timezone.now()
    )

    entries: list[dict] = []
    if seo_cfg.get("home_seo", {}).get("index", True):
        entries.append(
            {
                "loc": f"{base}/",
                "path": "/",
                "label": "الصفحة الرئيسية",
                "lastmod": home_lastmod.date().isoformat(),
                "changefreq": "daily",
                "priority": "1.0",
            }
        )
    if seo_cfg.get("contact_seo", {}).get("index", True):
        entries.append(
            {
                "loc": f"{base}/contact",
                "path": "/contact",
                "label": "تواصل معنا",
                "lastmod": home_lastmod.date().isoformat(),
                "changefreq": "weekly",
                "priority": "0.8",
            }
        )

    pages = PublicSitePage.objects.filter(
        status=PublicSitePage.Status.PUBLISHED,
        is_visible=True,
        seo_index=True,
    ).order_by("sort_order", "slug")

    for p in pages:
        lm = p.published_at or p.updated_at or timezone.now()
        entries.append(
            {
                "loc": f"{base}/{p.slug}",
                "path": f"/{p.slug}",
                "label": p.name,
                "lastmod": lm.date().isoformat(),
                "changefreq": "monthly" if p.page_kind in (PublicSitePage.PageKind.PRIVACY, PublicSitePage.PageKind.TERMS) else "weekly",
                "priority": "0.6" if p.page_kind in (PublicSitePage.PageKind.PRIVACY, PublicSitePage.PageKind.TERMS) else "0.75",
            }
        )
    return entries


def build_sitemap_xml() -> str:
    entries = build_sitemap_entries()
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for e in entries:
        lines.append("  <url>")
        lines.append(f"    <loc>{xml_escape(e['loc'])}</loc>")
        lines.append(f"    <lastmod>{xml_escape(e['lastmod'])}</lastmod>")
        lines.append(f"    <changefreq>{xml_escape(e['changefreq'])}</changefreq>")
        lines.append(f"    <priority>{xml_escape(e['priority'])}</priority>")
        lines.append("  </url>")
    lines.append("</urlset>\n")
    return "\n".join(lines)


def build_robots_txt() -> str:
    seo_cfg, _ = load_published_seo_config()
    txt = str(seo_cfg.get("robots_txt") or "").strip()
    base = seo_cfg["site_url"].rstrip("/")
    if not txt:
        return default_robots_txt(base)
    # Auto-keep Sitemap line synchronized with active site_url when domain changes to jeebli.iq!
    out_lines: list[str] = []
    has_sitemap = False
    for ln in txt.splitlines():
        if ln.strip().lower().startswith("sitemap:"):
            out_lines.append(f"Sitemap: {base}/sitemap.xml")
            has_sitemap = True
        else:
            out_lines.append(ln)
    if not has_sitemap:
        out_lines.append(f"\nSitemap: {base}/sitemap.xml")
    return "\n".join(out_lines).strip() + "\n"


def run_internal_seo_audit() -> dict:
    """Comprehensive real internal SEO audit across Home, Contact, Legal, and Custom Pages."""
    ensure_system_legal_pages()
    seo_cfg, _ = load_published_seo_config()
    base = seo_cfg["site_url"].rstrip("/")

    from apps.support.landing_views import _load_published_config

    landing_cfg, _ = _load_published_config()
    sitemap_entries = build_sitemap_entries()
    sitemap_paths = {e["path"] for e in sitemap_entries}

    issues: list[dict] = []
    passed: list[str] = []

    def add_issue(severity: str, category: str, page: str, message: str, fix_hint: str) -> None:
        issues.append(
            {
                "severity": severity,  # critical | warning | info
                "category": category,
                "page": page,
                "message": message,
                "fix_hint": fix_hint,
            }
        )

    # 1. Check robots.txt & home noindex
    robots_content = build_robots_txt()
    if is_dangerous_robots(robots_content):
        add_issue(
            "critical",
            "robots",
            "الموقع بالكامل",
            "ملف robots.txt يحتوي على Disallow: / مما يمنع محركات البحث من أرشفة الموقع.",
            "افتح تبويب «robots.txt و Sitemap» وأزل حظر الجذر /.",
        )
    else:
        passed.append("ملف robots.txt يسمح بزحف الصفحات العامة ويحجب مسارات الإدارة وAPI.")

    if not seo_cfg.get("home_seo", {}).get("index", True):
        add_issue(
            "critical",
            "indexing",
            "الصفحة الرئيسية (/)",
            "الصفحة الرئيسية مضبوطة على noindex ولن تظهر في نتائج Google.",
            "فعّل Index للصفحة الرئيسية من تبويب «سيو الصفحات والمعاينة».",
        )
    else:
        passed.append("الصفحة الرئيسية مفعّلة للأرشفة (Index, Follow).")

    # Collect all published pages for unified title/desc/canonical/H1/Alt/orphan checks
    pages_to_check: list[dict] = [
        {
            "key": "/",
            "label": "الصفحة الرئيسية",
            "title": (seo_cfg.get("home_seo", {}).get("title") or landing_cfg.get("seo", {}).get("title") or "").strip(),
            "description": (seo_cfg.get("home_seo", {}).get("description") or landing_cfg.get("seo", {}).get("description") or "").strip(),
            "canonical": (seo_cfg.get("home_seo", {}).get("canonical") or f"{base}/").strip(),
            "expected_canonical": f"{base}/",
            "h1_count": 1 if (landing_cfg.get("hero", {}).get("title") or "").strip() else 0,
            "og_image": (seo_cfg.get("home_seo", {}).get("og_image_url") or seo_cfg.get("default_og_image_url") or "").strip(),
            "og_alt": (seo_cfg.get("home_seo", {}).get("og_image_alt") or "").strip(),
            "index": bool(seo_cfg.get("home_seo", {}).get("index", True)),
            "body_html": "",
            "is_custom": False,
        },
        {
            "key": "/contact",
            "label": "تواصل معنا",
            "title": (seo_cfg.get("contact_seo", {}).get("title") or "").strip(),
            "description": (seo_cfg.get("contact_seo", {}).get("description") or "").strip(),
            "canonical": (seo_cfg.get("contact_seo", {}).get("canonical") or f"{base}/contact").strip(),
            "expected_canonical": f"{base}/contact",
            "h1_count": 1 if (landing_cfg.get("contact", {}).get("title") or "تواصل معنا").strip() else 0,
            "og_image": (seo_cfg.get("contact_seo", {}).get("og_image_url") or seo_cfg.get("default_og_image_url") or "").strip(),
            "og_alt": (seo_cfg.get("contact_seo", {}).get("og_image_alt") or "").strip(),
            "index": bool(seo_cfg.get("contact_seo", {}).get("index", True)),
            "body_html": "",
            "is_custom": False,
        },
    ]

    published_pages = list(
        PublicSitePage.objects.filter(status=PublicSitePage.Status.PUBLISHED, is_visible=True).order_by("sort_order")
    )
    published_slugs = {p.slug for p in published_pages}

    for p in published_pages:
        raw_h1_in_body = len(re.findall(r"<h1\b", p.body_html or "", flags=re.IGNORECASE))
        h1_cnt = (1 if (p.h1_title or "").strip() else 0) + raw_h1_in_body
        pages_to_check.append(
            {
                "key": f"/{p.slug}",
                "label": p.name,
                "title": (p.seo_title or "").strip(),
                "description": (p.seo_description or "").strip(),
                "canonical": (p.seo_canonical or f"{base}/{p.slug}").strip(),
                "expected_canonical": f"{base}/{p.slug}",
                "h1_count": h1_cnt,
                "og_image": (p.seo_og_image_url or p.cover_image_url or seo_cfg.get("default_og_image_url") or "").strip(),
                "og_alt": (p.seo_og_image_alt or p.cover_image_alt or "").strip(),
                "index": bool(p.seo_index),
                "body_html": p.body_html or "",
                "is_custom": p.page_kind == PublicSitePage.PageKind.CUSTOM,
                "slug": p.slug,
            }
        )

    # Collect internal links from navbar, footer, and contact page
    linked_paths: set[str] = {"/", "/contact"}
    all_configured_links: list[tuple[str, str]] = []
    for lnk in landing_cfg.get("navbar", {}).get("links", []):
        if isinstance(lnk, dict) and lnk.get("enabled", True):
            href = str(lnk.get("href") or "").strip()
            all_configured_links.append(("الشريط العلوي", href))
            if href.startswith("/"):
                linked_paths.add(normalize_path(href))

    footer = landing_cfg.get("footer", {})
    for f_label, f_key in (("رابط سياسة الخصوصية بالتذييل", "privacy_url"), ("رابط الشروط والأحكام بالتذييل", "terms_url")):
        href = str(footer.get(f_key) or "").strip()
        all_configured_links.append((f_label, href))
        if href.startswith("/"):
            linked_paths.add(normalize_path(href))

    for cl in footer.get("custom_links", []) or []:
        if isinstance(cl, dict) and cl.get("enabled", True):
            href = str(cl.get("href") or "").strip()
            all_configured_links.append((f"رابط التذييل ({cl.get('label') or href})", href))
            if href.startswith("/"):
                linked_paths.add(normalize_path(href))

    for el in landing_cfg.get("contact", {}).get("extra_page_links", []) or []:
        if isinstance(el, dict) and el.get("enabled", True):
            href = str(el.get("href") or "").strip()
            all_configured_links.append((f"رابط صفحة التواصل ({el.get('label') or href})", href))
            if href.startswith("/"):
                linked_paths.add(normalize_path(href))

    # Duplicate tracking
    seen_titles: dict[str, str] = {}
    seen_descs: dict[str, str] = {}

    for pg in pages_to_check:
        lbl = f"{pg['label']} ({pg['key']})"
        t = pg["title"]
        d = pg["description"]

        if not t:
            add_issue("critical", "title", lbl, "عنوان الصفحة (Title) مفقود.", "أضف عنواناً فريداً بطول 30–60 حرفاً.")
        else:
            if len(t) < 20:
                add_issue("warning", "title", lbl, f"العنوان قصير جداً ({len(t)} حرفاً).", "يفضّل أن يكون بين 30 و60 حرفاً.")
            elif len(t) > 65:
                add_issue("warning", "title", lbl, f"العنوان طويل ({len(t)} حرفاً) وقد يُقتطع في Google.", "اختصره إلى أقل من 60 حرفاً.")
            if t.lower() in seen_titles:
                add_issue("critical", "duplicate_title", lbl, f"العنوان مكرر مع صفحة «{seen_titles[t.lower()]}».", "اجعل لكل صفحة عنواناً فريداً.")
            else:
                seen_titles[t.lower()] = lbl

        if not d:
            add_issue("critical", "description", lbl, "الوصف التعريفي (Meta Description) مفقود.", "أضف وصفاً فريداً بين 80 و155 حرفاً.")
        else:
            if len(d) < 60:
                add_issue("warning", "description", lbl, f"الوصف قصير ({len(d)} حرفاً).", "اكتب وصفاً أوضح بين 80 و155 حرفاً.")
            elif len(d) > 165:
                add_issue("warning", "description", lbl, f"الوصف طويل ({len(d)} حرفاً) وقد يُقتطع في نتائج البحث.", "اختصره إلى أقل من 160 حرفاً.")
            if d.lower() in seen_descs:
                add_issue("critical", "duplicate_description", lbl, f"الوصف مكرر مع صفحة «{seen_descs[d.lower()]}».", "اكتب وصفاً مستقلاً لكل صفحة.")
            else:
                seen_descs[d.lower()] = lbl

        if pg["h1_count"] == 0:
            add_issue("critical", "headings", lbl, "لا يوجد عنوان رئيسي H1 في الصفحة.", "أضف عنواناً رئيسياً H1 واحداً واضحاً.")
        elif pg["h1_count"] > 1:
            add_issue("warning", "headings", lbl, f"يوجد أكثر من عنوان H1 ({pg['h1_count']}).", "اترك H1 واحداً فقط واستخدم H2 وH3 للعناوين الفرعية.")

        if not pg["og_image"]:
            add_issue("warning", "og_image", lbl, "لا توجد صورة مشاركة Open Graph.", "أضف صورة بمقاس 1200×630.")
        if not pg["og_alt"]:
            add_issue("warning", "alt", lbl, "النص البديل (Alt) لصورة الصفحة/المشاركة مفقود.", "أدخل نصاً وصفياً للصورة.")

        # Inline <img> missing alt in body_html
        for img_tag in re.findall(r"<img\b[^>]*>", pg["body_html"], flags=re.IGNORECASE):
            if not re.search(r'\balt\s*=\s*"[^"]+"', img_tag, flags=re.IGNORECASE):
                add_issue("warning", "alt", lbl, "توجد صورة داخل محتوى الصفحة بدون نص بديل (Alt).", "أضف وصف Alt لجميع الصور داخل المحرر.")
                break

        # Canonical check
        if pg["canonical"] and not pg["canonical"].startswith(base):
            add_issue(
                "warning",
                "canonical",
                lbl,
                f"الرابط الأساسي Canonical ({pg['canonical']}) لا يطابق نطاق الموقع النشط ({base}).",
                "حدّث Canonical أو اتركه فارغاً ليُولد تلقائياً على النطاق النشط.",
            )

        # Sitemap presence check
        if pg["index"] and pg["key"] not in sitemap_paths:
            add_issue("critical", "sitemap", lbl, "الصفحة منشورة ومفعّلة للأرشفة لكنها غير موجودة في Sitemap.", "اضغط «إعادة توليد Sitemap».")

        # Orphan page check
        if pg["is_custom"] and pg["key"] not in linked_paths:
            add_issue(
                "warning",
                "orphan_page",
                lbl,
                "صفحة يتيمة لا يوجد رابط داخلي يشير إليها من التذييل أو القائمة.",
                "اربطها من «إدارة الصفحة ← التواصل والتذييل والواتساب ← إضافة رابط لصفحة».",
            )

    # Broken internal link checks
    valid_internal = {"/", "/contact"} | {f"/{s}" for s in published_slugs}
    for source_lbl, href in all_configured_links:
        if not href or href.startswith("#") or href.startswith("http://") or href.startswith("https://"):
            continue
        norm = normalize_path(href)
        if norm not in valid_internal and not SeoRedirect.objects.filter(source_path=norm, is_active=True).exists():
            add_issue(
                "critical",
                "broken_link",
                source_lbl,
                f"رابط داخلي مكسور أو يشير إلى صفحة غير منشورة: {norm}",
                "صحّح الرابط من تبويب «التواصل والتذييل والواتساب» أو انشر الصفحة المرتبطة.",
            )

    # Check privacy & terms not pointing to /contact
    if normalize_path(footer.get("privacy_url") or "") == "/contact":
        add_issue("warning", "legal_links", "التذييل", "رابط سياسة الخصوصية ما زال يشير إلى /contact.", "اربطه بصفحة سياسة الخصوصية (/privacy-policy).")
    if normalize_path(footer.get("terms_url") or "") == "/contact":
        add_issue("warning", "legal_links", "التذييل", "رابط الشروط والأحكام ما زال يشير إلى /contact.", "اربطه بصفحة الشروط والأحكام (/terms).")

    # Unresolved 404 logs
    unresolved_404 = SeoNotFoundLog.objects.filter(resolved_redirect__isnull=True, is_ignored=False).count()
    if unresolved_404 > 0:
        add_issue(
            "info",
            "not_found",
            "سجل أخطاء 404",
            f"يوجد {unresolved_404} رابطاً غير موجود (404) لم يُعالج بعد.",
            "راجع تبويب «التحويلات وأخطاء 404» وحوّل الروابط المهمة بتحويل 301.",
        )

    critical_count = sum(1 for i in issues if i["severity"] == "critical")
    warning_count = sum(1 for i in issues if i["severity"] == "warning")
    info_count = sum(1 for i in issues if i["severity"] == "info")

    score = max(0, min(100, 100 - (critical_count * 15) - (warning_count * 5) - (info_count * 2)))
    if not issues:
        passed.append("جميع الصفحات العامة تمتلك عناوين وأوصافاً فريدة وروابط داخلية سليمة وSitemap محدّثاً.")

    return {
        "score": score,
        "pages_audited": len(pages_to_check),
        "sitemap_count": len(sitemap_entries),
        "critical_count": critical_count,
        "warning_count": warning_count,
        "info_count": info_count,
        "issues": issues,
        "passed": passed,
        "audited_at": timezone.now().isoformat(),
    }
