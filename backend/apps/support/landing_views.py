"""Public Landing Website CMS, Download Modal QR, Media Upload, and Contact Messages API."""

from __future__ import annotations

import base64
import copy
import io
import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlparse

import segno
from django.conf import settings
from django.core.cache import cache
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image, UnidentifiedImageError
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import AdminAuditLog
from apps.accounts.permissions import require_admin_permission, require_any_admin_permission
from apps.accounts.services import get_client_ip, record_audit_log
from apps.common.responses import api_success
from apps.support.models import LandingContactMessage, LandingPageVersion, SystemSetting

LANDING_CACHE_KEY = "jeebli:landing:published:v1"
LANDING_DRAFT_KEY = "landing_page_draft"
LANDING_PUBLISHED_KEY = "landing_page_published"

_SAFE_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
_ALLOWED_IMAGE_FORMATS = {"PNG", "JPEG", "WEBP"}
_MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def default_landing_config() -> dict:
    """Default honest Arabic RTL configuration matching the official JEEBLI reference design."""
    return {
        "brand": {
            "name_ar": "جيبلي",
            "name_en": "JEEBLI",
            "tagline_ar": "جيبلي... طلبك يوصل بسرعة وأمان",
            "logo_url": "/jeebli-logo.png",
            "logo_alt": "شعار منصة جيبلي للتوصيل في العراق",
            "rider_image_url": "/jeebli-bike.png",
            "rider_alt": "سائق توصيل منصة جيبلي على دراجة التوصيل الصفراء",
            "og_image_url": "/jeebli-og-1200x630.png",
            "primary_color": "#0A2351",
            "secondary_color": "#061635",
            "accent_color": "#FFC700",
        },
        "seo": {
            "title": "جيبلي | JEEBLI — طلبك يوصل بسرعة وأمان",
            "description": "منصة توصيل عراقية تربط العميل والمطعم والمندوب في تجربة واحدة سريعة وآمنة، نوصل طلبك لبابك بكل سهولة وثقة مع الدفع عند الاستلام.",
            "canonical_url": "https://jeebli.duckdns.org",
        },
        "navbar": {
            "download_button_label": "تحميل التطبيقات",
            "show_phone_desktop": True,
            "show_whatsapp_desktop": True,
            "phone_label": "خدمة العملاء",
            "whatsapp_label": "واتساب",
            "links": [
                {"label": "الرئيسية", "href": "#hero", "enabled": True, "show_desktop": True, "show_mobile": True, "open_in_new_tab": False},
                {"label": "خدماتنا", "href": "#services", "enabled": True, "show_desktop": True, "show_mobile": True, "open_in_new_tab": False},
                {"label": "كيف نعمل", "href": "#how-it-works", "enabled": True, "show_desktop": True, "show_mobile": True, "open_in_new_tab": False},
                {"label": "مزايانا", "href": "#features", "enabled": True, "show_desktop": True, "show_mobile": True, "open_in_new_tab": False},
                {"label": "تواصل معنا", "href": "/contact", "enabled": True, "show_desktop": True, "show_mobile": True, "open_in_new_tab": False},
            ],
        },
        "section_order": [
            "hero",
            "features",
            "how_it_works",
            "services",
            "about",
            "faqs",
            "final_cta",
        ],
        "sections_visibility": {
            "hero": True,
            "features": True,
            "how_it_works": True,
            "services": True,
            "about": False,
            "stats": False,
            "faqs": True,
            "final_cta": True,
        },
        "hero": {
            "badge": "منصة توصيل عراقية",
            "title": "جيبلي... طلبك يوصل بسرعة وأمان",
            "title_line1": "جيبلي...",
            "title_line2": "طلبك يوصل",
            "title_line3_accent": "بسرعة",
            "title_line3_navy": "وأمان",
            "subtitle": "منصة توصيل عراقية تربط العميل والمطعم والمندوب في تجربة واحدة سريعة وآمنة، نوصل طلبك لبابك أينما كنت في العراق بكل سهولة وثقة.",
            "highlights": [
                "تغطية في العراق",
                "سرعة في التنفيذ",
                "توصيل موثوق",
            ],
            "floating_cards": {
                "on_the_way_title": "طلبك في الطريق",
                "on_the_way_sub": "يتم التوصيل الآن",
                "pickup_title": "الاستلام",
                "pickup_sub": "تجهيز واستلام مباشر",
                "rider_near_title": "المندوب قريب منك",
                "rider_near_sub": "متابعة حية حتى بابك",
            },
        },
        "about": {
            "title": "عن منصة جيبلي",
            "subtitle": "رؤيتنا لتطوير تجربة التوصيل في العراق",
            "body": "أُسّست منصة جيبلي (JEEBLI) لتقديم بنية تشغيلية موثوقة للتوصيل والطلبات، تجمع بين سهولة الاستخدام للعميل، وأدوات إدارة دقيقة للمطاعم الشريكة، وتطبيق مخصص لمناديب التوصيل يضمن سرعة الاستجابة ودقة التسليم.",
            "points": [
                "هوية عراقية أصيلة بتوقيت بغداد والدينار العراقي",
                "إدارة تشغيلية مركزية تراقب جودة كل طلب حتى التسليم",
                "نظام أمان متقدم يحمي بيانات العملاء والشركاء والمناديب",
            ],
        },
        "services": {
            "badge": "منظومة متكاملة",
            "title": "خدماتنا",
            "subtitle": "نربط العميل والمطعم الشريك والمندوب المعتمد في تجربة سلسة واحدة",
            "items": [
                {
                    "icon": "utensils",
                    "title": "توصيل المطاعم الشريكة",
                    "description": "استقبال الطلبات مباشرة عبر بوابة المطعم وتجهيزها وتوزيعها بدقة وسرعة.",
                },
                {
                    "icon": "bike",
                    "title": "شبكة مناديب معتمدة",
                    "description": "مناديب موثقون ومعتمدون من إدارة المنصة مع متابعة حية لمسار التوصيل.",
                },
                {
                    "icon": "shield",
                    "title": "توثيق التسليم والشفافية",
                    "description": "مراحل واضحة من تأكيد الطلب حتى التسليم بإثبات والدفع عند الاستلام.",
                },
                {
                    "icon": "headphones",
                    "title": "متابعة تشغيلية مستمرة",
                    "description": "فريق عمليات ودعم يتابع الطلبات ويعالج أي ملاحظة بشكل فوري.",
                },
            ],
        },
        "features": {
            "badge": "لماذا جيبلي؟",
            "title": "مزايا تصنع الفرق",
            "subtitle": "نلتزم بتقديم تجربة توصيل متكاملة تركز على السرعة والأمان والسهولة.",
            "items": [
                {
                    "icon": "zap",
                    "title": "توصيل سريع",
                    "description": "نوصل طلبك بأسرع وقت ممكن",
                },
                {
                    "icon": "map",
                    "title": "تتبع مباشر",
                    "description": "تابع طلبك لحظة بلحظة",
                },
                {
                    "icon": "wallet",
                    "title": "دفع عند الاستلام",
                    "description": "ادفع نقداً عند وصول طلبك",
                },
                {
                    "icon": "headphones",
                    "title": "دعم محلي",
                    "description": "فريق دعم عراقي يخدمك دائماً",
                },
                {
                    "icon": "shield",
                    "title": "أمان الطلب",
                    "description": "نتأكد من سلامة طلبك حتى الوصول",
                },
                {
                    "icon": "route",
                    "title": "تغطية متنامية",
                    "description": "نغطي مدناً أكثر لخدمتك أينما كنت",
                },
            ],
        },
        "how_it_works": {
            "badge": "خطوات بسيطة",
            "title": "كيف يعمل جيبلي؟",
            "subtitle": "ثلاث خطوات فقط تفصلك عن استلام طلبك",
            "steps": [
                {
                    "step_number": "1",
                    "icon": "map-pin",
                    "title": "اطلب",
                    "description": "اختر طلبك وحدد عنوان التوصيل",
                },
                {
                    "step_number": "2",
                    "icon": "route",
                    "title": "نتابع طلبك",
                    "description": "نتابع تجهيز طلبك ونتحرك به نحوك",
                },
                {
                    "step_number": "3",
                    "icon": "home",
                    "title": "يصلك لبابك",
                    "description": "يستلم المندوب طلبك ويوصله إلى بابك بأمان",
                },
            ],
        },
        "stats": {
            "title": "أرقام منصة جيبلي",
            "subtitle": "إحصائيات حقيقية تُحدّثها إدارة المنصة",
            "items": [],
        },
        "faqs": {
            "title": "الأسئلة الشائعة",
            "subtitle": "إجابات واضحة حول منصة جيبلي وتطبيقاتها",
            "items": [
                {
                    "question": "كيف أحمّل تطبيق جيبلي للعملاء أو المندوبين؟",
                    "answer": "اضغط على زر «تحميل التطبيقات» في أعلى الصفحة لاختيار تطبيق العميل أو تطبيق المندوب والوصول إلى روابط التحميل الرسمية المتاحة.",
                },
                {
                    "question": "ما هي طريقة الدفع المتاحة حالياً؟",
                    "answer": "تتوفر حالياً خدمة الدفع نقداً عند الاستلام (COD) بالدينار العراقي لضمان أقصى درجات السهولة والموثوقية.",
                },
                {
                    "question": "كيف ينضم المطعم أو المندوب إلى منصة جيبلي؟",
                    "answer": "يمكنكم التواصل مباشرة مع فريق الإدارة عبر صفحة «تواصل معنا» وسيتم التواصل معكم لاستكمال إجراءات الاعتماد.",
                },
            ],
        },
        "final_cta": {
            "title": "جاهز لتجربة التوصيل السريع مع جيبلي؟",
            "subtitle": "حمّل تطبيق العميل أو تطبيق المندوب الآن وابدأ تجربتك بكل سهولة.",
            "button_label": "تحميل التطبيقات",
        },
        "download_modal": {
            "title": "تحميل تطبيقات جيبلي",
            "subtitle": "اختر التطبيق المناسب لك وحمّله مباشرة من الروابط الرسمية المتاحة",
            "customer_app": {
                "name": "تطبيق العميل",
                "description": "اطلب من المطاعم الشريكة وتابع طلبك خطوة بخطوة مع الدفع عند الاستلام.",
                "version": "1.0.1",
                "file_size": "65 MB",
                "image_url": "/jeebli-logo.png",
                "links": {
                    "google_play": {"url": "", "enabled": False},
                    "apk": {"url": "", "enabled": False},
                    "app_store": {"url": "", "enabled": False},
                },
                "qr_enabled": True,
            },
            "rider_app": {
                "name": "تطبيق المندوب",
                "description": "للمناديب المعتمدين: استقبل عروض التوصيل وتابع مسارك وسلّم الطلبات باحترافية.",
                "version": "1.0.0",
                "file_size": "52 MB",
                "image_url": "/jeebli-bike.png",
                "links": {
                    "google_play": {"url": "", "enabled": False},
                    "apk": {"url": "", "enabled": False},
                    "app_store": {"url": "", "enabled": False},
                },
                "qr_enabled": True,
            },
        },
        "contact": {
            "title": "تواصل معنا",
            "subtitle": "فريق جيبلي جاهز للإجابة عن استفساراتكم وطلبات الشراكة والانضمام.",
            "phone": "",
            "whatsapp": "07844112111",
            "whatsapp_url": "",
            "whatsapp_message": "",
            "email": "",
            "address": "",
            "working_hours": "",
            "map_url": "",
            "form_title": "أرسل لنا رسالة",
            "form_subtitle": "سجّل بياناتك ورسالتك وسيتواصل معك فريقنا في أقرب وقت.",
            "visibility": {
                "phone": True,
                "whatsapp": True,
                "email": True,
                "address": True,
                "working_hours": True,
                "map_url": True,
                "social_links": True,
            },
            "extra_page_links": [],
        },
        "floating_whatsapp": {
            "enabled": False,
            "number": "",
            "message": "مرحباً فريق جيبلي، لدي استفسار بخصوص المنصة.",
            "position": "bottom-right",
        },
        "social_links": {
            "whatsapp": "",
            "instagram": "",
            "facebook": "",
            "telegram": "",
            "tiktok": "",
            "youtube": "",
        },
        "footer": {
            "description": "جيبلي... طلبك يوصل بسرعة وأمان",
            "copyright": "© منصة جيبلي | JEEBLI — جميع الحقوق محفوظة",
            "privacy_url": "/privacy-policy",
            "terms_url": "/terms",
            "privacy_label": "سياسة الخصوصية",
            "terms_label": "الشروط والأحكام",
            "custom_links": [],
        },
    }


def _is_safe_url(url: str) -> bool:
    s = (url or "").strip()
    if not s:
        return True
    if s.startswith("/") and not s.startswith("//"):
        return True
    if s.startswith("#"):
        return True
    parsed = urlparse(s)
    return parsed.scheme in ("https", "http") and bool(parsed.netloc)


def _sanitize_url(url: str, field_name: str) -> str:
    s = str(url or "").strip()
    if not _is_safe_url(s):
        raise ValidationError({field_name: f"الرابط غير آمن أو غير صالح ({field_name}). يُسمح فقط بـ https:// أو http:// أو مسار نسبي."})
    return s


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


def _validate_and_sanitize_config(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise ValidationError({"config": "يجب أن تكون الإعدادات كائن JSON صالح."})
    cfg = _deep_merge(default_landing_config(), raw)

    # Validate brand colors & URLs
    brand = cfg.get("brand", {})
    for color_key in ("primary_color", "secondary_color", "accent_color"):
        val = str(brand.get(color_key, "")).strip()
        if not _SAFE_HEX_RE.match(val):
            raise ValidationError({color_key: f"لون غير صالح في {color_key} (استخدم صيغة مثل #FFC700)."})
    for url_key in ("logo_url", "rider_image_url", "og_image_url"):
        brand[url_key] = _sanitize_url(brand.get(url_key, ""), f"brand.{url_key}")

    seo = cfg.get("seo", {})
    seo["canonical_url"] = _sanitize_url(seo.get("canonical_url", ""), "seo.canonical_url")

    # Validate navbar links
    for idx, link in enumerate(cfg.get("navbar", {}).get("links", [])):
        if isinstance(link, dict):
            link["href"] = _sanitize_url(link.get("href", ""), f"navbar.links[{idx}].href")

    # Validate download modal URLs
    dm = cfg.get("download_modal", {})
    for app_key in ("customer_app", "rider_app"):
        app_cfg = dm.get(app_key, {})
        app_cfg["image_url"] = _sanitize_url(app_cfg.get("image_url", ""), f"download_modal.{app_key}.image_url")
        links = app_cfg.get("links", {})
        for store_key in ("google_play", "apk", "app_store"):
            entry = links.get(store_key, {})
            if isinstance(entry, dict):
                entry["url"] = _sanitize_url(entry.get("url", ""), f"download_modal.{app_key}.{store_key}")
                entry["enabled"] = bool(entry.get("enabled", False)) and bool(entry["url"])

    # Validate contact & footer URLs
    contact = cfg.get("contact", {})
    contact["map_url"] = _sanitize_url(contact.get("map_url", ""), "contact.map_url")
    contact["whatsapp_url"] = _sanitize_url(contact.get("whatsapp_url", ""), "contact.whatsapp_url")
    for idx, el in enumerate(contact.get("extra_page_links") or []):
        if isinstance(el, dict):
            el["href"] = _sanitize_url(el.get("href", ""), f"contact.extra_page_links[{idx}].href")

    footer = cfg.get("footer", {})
    footer["privacy_url"] = _sanitize_url(footer.get("privacy_url", ""), "footer.privacy_url")
    footer["terms_url"] = _sanitize_url(footer.get("terms_url", ""), "footer.terms_url")
    clean_custom_links = []
    for idx, cl in enumerate(footer.get("custom_links") or []):
        if isinstance(cl, dict):
            clean_custom_links.append(
                {
                    "id": str(cl.get("id") or f"fl-{idx + 1}")[:64],
                    "label": str(cl.get("label") or "").strip()[:120],
                    "page_id": str(cl.get("page_id") or "").strip()[:64],
                    "page_slug": str(cl.get("page_slug") or "").strip()[:100],
                    "href": _sanitize_url(cl.get("href", ""), f"footer.custom_links[{idx}].href"),
                    "enabled": bool(cl.get("enabled", True)),
                    "open_in_new_tab": bool(cl.get("open_in_new_tab", False)),
                }
            )
    footer["custom_links"] = clean_custom_links

    fw = cfg.get("floating_whatsapp")
    if isinstance(fw, dict):
        fw["enabled"] = bool(fw.get("enabled", False))
        fw["number"] = str(fw.get("number") or "").strip()[:40]
        fw["message"] = str(fw.get("message") or "").strip()[:300]
        if fw.get("position") not in ("bottom-right", "bottom-left"):
            fw["position"] = "bottom-right"

    social_links = cfg.get("social_links", {})
    if isinstance(social_links, dict):
        for sk in ("instagram", "facebook", "telegram", "tiktok", "youtube"):
            social_links[sk] = _sanitize_url(social_links.get(sk, ""), f"social_links.{sk}")
        social_links["whatsapp"] = str(social_links.get("whatsapp") or "").strip()[:40]

    return cfg


def _make_qr_data_uri(url: str) -> str:
    if not url:
        return ""
    qr = segno.make(url, error="m")
    buf = io.BytesIO()
    qr.save(buf, kind="svg", scale=5, border=2, xmldecl=False)
    return "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _enrich_with_qr(config: dict) -> dict:
    enriched = copy.deepcopy(config)
    dm = enriched.get("download_modal", {})
    for app_key in ("customer_app", "rider_app"):
        app_cfg = dm.get(app_key)
        if not isinstance(app_cfg, dict):
            continue
        links = app_cfg.get("links") or {}
        primary_url = ""
        for k in ("google_play", "apk", "app_store"):
            item = links.get(k) or {}
            if item.get("enabled") and str(item.get("url") or "").strip():
                primary_url = str(item["url"]).strip()
                break
        if app_cfg.get("qr_enabled", True) and primary_url:
            app_cfg["qr_svg_data_uri"] = _make_qr_data_uri(primary_url)
            app_cfg["primary_download_url"] = primary_url
        else:
            app_cfg["qr_svg_data_uri"] = ""
            app_cfg["primary_download_url"] = ""
    return enriched


def _repair_legacy_legal_urls(cfg: dict) -> dict:
    """Upgrade legacy /contact placeholder URLs in footer to real Privacy Policy and Terms page slugs."""
    from apps.support.models import PublicSitePage

    footer = cfg.setdefault("footer", {})
    if str(footer.get("privacy_url") or "").strip() in ("", "/contact"):
        priv = PublicSitePage.objects.filter(page_kind=PublicSitePage.PageKind.PRIVACY).first()
        footer["privacy_url"] = f"/{priv.slug}" if priv else "/privacy-policy"
    if str(footer.get("terms_url") or "").strip() in ("", "/contact"):
        terms = PublicSitePage.objects.filter(page_kind=PublicSitePage.PageKind.TERMS).first()
        footer["terms_url"] = f"/{terms.slug}" if terms else "/terms"
    return cfg


def _load_published_config() -> tuple[dict, int]:
    pub_setting = SystemSetting.objects.filter(key=LANDING_PUBLISHED_KEY).first()
    if pub_setting and isinstance(pub_setting.value_json, dict) and pub_setting.value_json:
        latest = LandingPageVersion.objects.filter(status=LandingPageVersion.Status.PUBLISHED).first()
        ver = latest.version_number if latest else 1
        return _repair_legacy_legal_urls(_deep_merge(default_landing_config(), pub_setting.value_json)), ver
    return _repair_legacy_legal_urls(default_landing_config()), 0


def _load_draft_config() -> dict:
    draft_setting = SystemSetting.objects.filter(key=LANDING_DRAFT_KEY).first()
    if draft_setting and isinstance(draft_setting.value_json, dict) and draft_setting.value_json:
        return _repair_legacy_legal_urls(_deep_merge(default_landing_config(), draft_setting.value_json))
    published, _ = _load_published_config()
    return published


class PublicLandingConfigView(APIView):
    """Public read-only endpoint returning the published landing configuration + QR codes."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        from apps.support.maintenance import build_public_maintenance_payload
        from apps.support.models import PublicSitePage
        from apps.support.public_ssr import _filter_active_footer_custom_links
        from apps.support.seo_service import ensure_system_legal_pages, load_published_seo_config

        ensure_system_legal_pages()
        cached = cache.get(LANDING_CACHE_KEY)
        if not isinstance(cached, dict):
            cfg, ver = _load_published_config()
            # Ensure privacy & terms links never stay stuck on /contact if system legal pages exist
            pub_pages = list(
                PublicSitePage.objects.filter(
                    status=PublicSitePage.Status.PUBLISHED,
                    is_visible=True,
                ).order_by("sort_order", "created_at")
            )
            pub_map = {p.slug: p for p in pub_pages}
            cfg.setdefault("footer", {})["custom_links"] = _filter_active_footer_custom_links(cfg, pub_map)
            seo_cfg, _ = load_published_seo_config()
            cached = {
                "version": ver,
                "config": _enrich_with_qr(cfg),
                "public_pages": [
                    {
                        "id": str(p.id),
                        "page_kind": p.page_kind,
                        "name": p.name,
                        "slug": p.slug,
                        "url_path": f"/{p.slug}",
                        "h1_title": p.h1_title,
                        "seo_index": p.seo_index,
                    }
                    for p in pub_pages
                ],
                "seo_meta": {
                    "site_url": seo_cfg["site_url"],
                    "site_name_ar": seo_cfg["site_name_ar"],
                    "site_name_en": seo_cfg["site_name_en"],
                    "default_og_image_url": seo_cfg["default_og_image_url"],
                    "home_seo": seo_cfg["home_seo"],
                    "contact_seo": seo_cfg["contact_seo"],
                    "tracking": seo_cfg["tracking"],
                },
            }
            cache.set(LANDING_CACHE_KEY, cached, timeout=300)
        payload = dict(cached)
        payload["maintenance"] = build_public_maintenance_payload()
        resp = api_success(payload)
        resp["Cache-Control"] = "no-cache, must-revalidate"
        return resp


class PublicLandingContactSubmitView(APIView):
    """Rate-limited, spam-protected contact form submission saved to DB."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "landing_contact"

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        # Honeypot spam trap: bots fill hidden 'website' field -> silently accept without storing
        if str(data.get("website") or "").strip():
            return api_success({"submitted": True, "message": "تم استلام رسالتك بنجاح."})

        full_name = str(data.get("full_name") or "").strip()
        contact_value = str(data.get("contact_value") or "").strip()
        subject = str(data.get("subject") or "").strip()
        message = str(data.get("message") or "").strip()

        errors = {}
        if len(full_name) < 2 or len(full_name) > 140:
            errors["full_name"] = "يرجى إدخال الاسم الكامل (بين 2 و140 حرفاً)."
        if len(contact_value) < 6 or len(contact_value) > 160:
            errors["contact_value"] = "يرجى إدخال رقم هاتف أو بريد إلكتروني صحيح."
        if len(subject) < 2 or len(subject) > 180:
            errors["subject"] = "يرجى إدخال موضوع الرسالة."
        if len(message) < 10 or len(message) > 3000:
            errors["message"] = "يرجى كتابة رسالة واضحة (10 أحرف على الأقل)."
        if errors:
            raise ValidationError(errors)

        msg = LandingContactMessage.objects.create(
            full_name=full_name,
            contact_value=contact_value,
            subject=subject,
            message=message,
            status=LandingContactMessage.Status.NEW,
            ip_address=get_client_ip(request),
        )
        return api_success(
            {
                "id": str(msg.id),
                "submitted": True,
                "message": "تم استلام رسالتك بنجاح، وسيتواصل معك فريق جيبلي قريباً.",
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminLandingConfigView(APIView):
    """Admin-only view to read/save draft of the landing website configuration."""

    permission_classes = [
        IsAuthenticated,
        require_any_admin_permission(["cms.view", "cms.manage", "pages.manage"], ["cms.manage", "pages.manage"]),
    ]

    def get(self, request):
        draft = _load_draft_config()
        published, pub_ver = _load_published_config()
        versions = [
            {
                "id": str(v.id),
                "version_number": v.version_number,
                "status": v.status,
                "note": v.note,
                "created_by_name": (v.created_by.full_name or v.created_by.email or "مدير") if v.created_by else "النظام",
                "published_at": v.published_at.isoformat() if v.published_at else None,
                "created_at": v.created_at.isoformat(),
            }
            for v in LandingPageVersion.objects.select_related("created_by")[:15]
        ]
        audit_logs = [
            {
                "id": str(a.id),
                "action": a.action,
                "actor_name": (a.actor.full_name or "مدير") if a.actor else "النظام",
                "created_at": a.created_at.isoformat(),
                "summary": a.after_json if isinstance(a.after_json, dict) else {},
            }
            for a in AdminAuditLog.objects.select_related("actor").filter(
                action__in=[
                    "LANDING_DRAFT_SAVED",
                    "LANDING_PUBLISHED",
                    "LANDING_ROLLBACK",
                    "LANDING_MEDIA_UPLOADED",
                    "LANDING_MESSAGE_UPDATED",
                ]
            )[:20]
        ]
        unread_messages_count = LandingContactMessage.objects.filter(
            status=LandingContactMessage.Status.NEW
        ).count()
        return api_success(
            {
                "draft": _enrich_with_qr(draft),
                "published": _enrich_with_qr(published),
                "published_version": pub_ver,
                "versions": versions,
                "audit_logs": audit_logs,
                "unread_messages_count": unread_messages_count,
            }
        )

    def put(self, request):
        raw_cfg = request.data.get("config") if isinstance(request.data, dict) else None
        if raw_cfg is None:
            raw_cfg = request.data
        sanitized = _validate_and_sanitize_config(raw_cfg)
        SystemSetting.objects.update_or_create(
            key=LANDING_DRAFT_KEY,
            defaults={
                "value_json": sanitized,
                "description": "Draft configuration for JEEBLI public landing page",
                "is_public": False,
            },
        )
        record_audit_log(
            actor=request.user,
            action="LANDING_DRAFT_SAVED",
            entity_type="LandingPage",
            entity_id=LANDING_DRAFT_KEY,
            after={"sections_enabled": sanitized.get("sections_visibility", {})},
            request=request,
        )
        return api_success({"saved": True, "draft": _enrich_with_qr(sanitized)})


class AdminLandingPublishView(APIView):
    """Publish current draft (or supplied config) live and invalidate cache immediately."""

    permission_classes = [IsAuthenticated, require_any_admin_permission(["cms.manage", "pages.manage"])]

    def post(self, request):
        raw_cfg = request.data.get("config") if isinstance(request.data, dict) else None
        note = str((request.data.get("note") if isinstance(request.data, dict) else "") or "").strip()[:255]
        if raw_cfg is not None:
            sanitized = _validate_and_sanitize_config(raw_cfg)
            SystemSetting.objects.update_or_create(
                key=LANDING_DRAFT_KEY,
                defaults={"value_json": sanitized, "is_public": False},
            )
        else:
            sanitized = _validate_and_sanitize_config(_load_draft_config())

        last = LandingPageVersion.objects.order_by("-version_number").first()
        next_ver = (last.version_number + 1) if last else 1

        LandingPageVersion.objects.filter(status=LandingPageVersion.Status.PUBLISHED).update(
            status=LandingPageVersion.Status.ARCHIVED
        )
        ver_obj = LandingPageVersion.objects.create(
            version_number=next_ver,
            status=LandingPageVersion.Status.PUBLISHED,
            config_json=sanitized,
            note=note or f"نشر الإصدار رقم {next_ver}",
            created_by=request.user,
            published_at=timezone.now(),
        )
        SystemSetting.objects.update_or_create(
            key=LANDING_PUBLISHED_KEY,
            defaults={
                "value_json": sanitized,
                "description": "Published configuration for JEEBLI public landing page",
                "is_public": True,
            },
        )
        cache.delete(LANDING_CACHE_KEY)
        from apps.support.seo_service import invalidate_seo_and_site_caches

        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="LANDING_PUBLISHED",
            entity_type="LandingPageVersion",
            entity_id=str(ver_obj.id),
            after={"version_number": next_ver, "note": ver_obj.note},
            request=request,
        )
        return api_success(
            {
                "published": True,
                "version_number": next_ver,
                "version_id": str(ver_obj.id),
                "config": _enrich_with_qr(sanitized),
            }
        )


class AdminLandingRollbackView(APIView):
    """Roll back published landing configuration to a previous published version."""

    permission_classes = [IsAuthenticated, require_any_admin_permission(["cms.manage", "pages.manage"])]

    def post(self, request):
        version_id = str((request.data.get("version_id") if isinstance(request.data, dict) else "") or "").strip()
        if version_id:
            target = get_object_or_404(LandingPageVersion, id=version_id)
        else:
            target = LandingPageVersion.objects.filter(status=LandingPageVersion.Status.ARCHIVED).first()
            if target is None:
                raise ValidationError({"version_id": "لا توجد نسخة منشورة سابقة للرجوع إليها."})

        sanitized = _validate_and_sanitize_config(target.config_json)
        last = LandingPageVersion.objects.order_by("-version_number").first()
        next_ver = (last.version_number + 1) if last else 1

        LandingPageVersion.objects.filter(status=LandingPageVersion.Status.PUBLISHED).update(
            status=LandingPageVersion.Status.ARCHIVED
        )
        new_ver = LandingPageVersion.objects.create(
            version_number=next_ver,
            status=LandingPageVersion.Status.PUBLISHED,
            config_json=sanitized,
            note=f"استرجاع من الإصدار #{target.version_number}",
            created_by=request.user,
            published_at=timezone.now(),
        )
        SystemSetting.objects.update_or_create(
            key=LANDING_PUBLISHED_KEY,
            defaults={"value_json": sanitized, "is_public": True},
        )
        SystemSetting.objects.update_or_create(
            key=LANDING_DRAFT_KEY,
            defaults={"value_json": sanitized, "is_public": False},
        )
        cache.delete(LANDING_CACHE_KEY)
        from apps.support.seo_service import invalidate_seo_and_site_caches

        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="LANDING_ROLLBACK",
            entity_type="LandingPageVersion",
            entity_id=str(new_ver.id),
            after={"restored_from_version": target.version_number, "new_version_number": next_ver},
            request=request,
        )
        return api_success(
            {
                "rolled_back": True,
                "restored_from_version": target.version_number,
                "version_number": next_ver,
                "config": _enrich_with_qr(sanitized),
            }
        )


class AdminLandingMediaUploadView(APIView):
    """Secure image-only upload (PNG/JPG/WEBP, <= 5MB) with Pillow verification & WebP compression."""

    permission_classes = [
        IsAuthenticated,
        require_any_admin_permission(["cms.manage", "pages.manage", "seo.manage"]),
    ]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError({"file": "يرجى اختيار صورة للرفع."})
        if upload.size > _MAX_UPLOAD_BYTES:
            raise ValidationError({"file": "الحد الأقصى لحجم الصورة هو 5 ميجابايت."})

        ext = Path(upload.name or "").suffix.lower()
        if ext not in {".png", ".jpg", ".jpeg", ".webp"}:
            raise ValidationError({"file": "يُسمح فقط برفع الصور بصيغ PNG أو JPG أو WEBP."})

        raw_bytes = upload.read()
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img_check:
                if (img_check.format or "").upper() not in _ALLOWED_IMAGE_FORMATS:
                    raise ValidationError({"file": "محتوى الملف ليس صورة صالحة (PNG/JPG/WEBP فقط)."})
                img_check.verify()
        except ValidationError:
            raise
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ValidationError({"file": "ملف الصورة تالف أو غير مدعوم."}) from exc

        media_dir = Path(settings.MEDIA_ROOT) / "landing"
        media_dir.mkdir(parents=True, exist_ok=True)
        filename = f"landing_{uuid.uuid4().hex[:16]}.webp"
        out_path = media_dir / filename

        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
            img.save(out_path, format="WEBP", quality=84, method=6)

        url = f"{settings.MEDIA_URL.rstrip('/')}/landing/{filename}"
        record_audit_log(
            actor=request.user,
            action="LANDING_MEDIA_UPLOADED",
            entity_type="LandingMedia",
            entity_id=filename,
            after={"url": url, "size_bytes": os.path.getsize(out_path)},
            request=request,
        )
        return api_success({"url": url, "filename": filename, "size_bytes": os.path.getsize(out_path)})


class AdminLandingContactMessagesView(APIView):
    """List contact messages submitted from /contact."""

    permission_classes = [
        IsAuthenticated,
        require_any_admin_permission(["cms.view", "cms.manage", "pages.manage"], ["cms.manage", "pages.manage"]),
    ]

    def get(self, request):
        status_filter = str(request.query_params.get("status") or "").strip().upper()
        qs = LandingContactMessage.objects.select_related("handled_by").all()
        if status_filter in {"NEW", "READ", "REPLIED"}:
            qs = qs.filter(status=status_filter)
        items = [
            {
                "id": str(m.id),
                "full_name": m.full_name,
                "contact_value": m.contact_value,
                "subject": m.subject,
                "message": m.message,
                "status": m.status,
                "admin_note": m.admin_note,
                "handled_by_name": (m.handled_by.full_name or "مدير") if m.handled_by else None,
                "handled_at": m.handled_at.isoformat() if m.handled_at else None,
                "created_at": m.created_at.isoformat(),
            }
            for m in qs[:100]
        ]
        counts = {
            "total": LandingContactMessage.objects.count(),
            "new": LandingContactMessage.objects.filter(status=LandingContactMessage.Status.NEW).count(),
            "read": LandingContactMessage.objects.filter(status=LandingContactMessage.Status.READ).count(),
            "replied": LandingContactMessage.objects.filter(status=LandingContactMessage.Status.REPLIED).count(),
        }
        return api_success({"items": items, "counts": counts})


class AdminLandingContactMessageDetailView(APIView):
    """Update contact message status (NEW / READ / REPLIED) and admin note."""

    permission_classes = [IsAuthenticated, require_any_admin_permission(["cms.manage", "pages.manage"])]
    parser_classes = [JSONParser]

    def patch(self, request, pk):
        msg = get_object_or_404(LandingContactMessage, id=pk)
        new_status = str(request.data.get("status") or msg.status).strip().upper()
        if new_status not in {"NEW", "READ", "REPLIED"}:
            raise ValidationError({"status": "الحالة يجب أن تكون NEW أو READ أو REPLIED."})
        msg.status = new_status
        if "admin_note" in request.data:
            msg.admin_note = str(request.data.get("admin_note") or "").strip()[:1000]
        msg.handled_by = request.user
        msg.handled_at = timezone.now()
        msg.save(update_fields=["status", "admin_note", "handled_by", "handled_at", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="LANDING_MESSAGE_UPDATED",
            entity_type="LandingContactMessage",
            entity_id=str(msg.id),
            after={"status": msg.status},
            request=request,
        )
        return api_success(
            {
                "id": str(msg.id),
                "status": msg.status,
                "admin_note": msg.admin_note,
                "handled_at": msg.handled_at.isoformat() if msg.handled_at else None,
            }
        )
