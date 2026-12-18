"""Real database-backed Customer App configuration, media upload & public bootstrap APIs."""

from __future__ import annotations

import copy
import os
import re
import uuid

from django.conf import settings
from django.contrib.auth import authenticate
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import CustomerProfile, Role, RoleCode, User, UserRole
from apps.accounts.permissions import IsPlatformAdmin, require_admin_permission
from apps.accounts.services import get_client_ip, issue_session_tokens, record_audit_log
from apps.catalog.models import Product
from apps.common.responses import api_success
from apps.merchants.models import City, MerchantStore
from apps.notifications.advanced_views import trigger_auto_notification
from apps.support.models import SystemSetting
from apps.wallets.models import Wallet

CUSTOMER_APP_CONFIG_KEY = "customer_app_full_config"
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

SECRET_FIELDS_BY_SECTION = {
    "oauth": {"facebookAppSecret", "facebookClientToken", "whatsappAccessToken"},
    "integrations": {"geminiApiKey", "zainCashSecretKey"},
    "notifications": {"serverKeyOrToken", "oneSignalApiKey"},
}

_SENSITIVE_KEY_RE = re.compile(
    r"(secret|api[_-]?key|access[_-]?token|server[_-]?key|client[_-]?token|private[_-]?key|password|auth[_-]?token|refresh[_-]?token)",
    re.IGNORECASE,
)

MASKED_SECRET_VALUE = "••••••••"


def _is_sensitive_key(key: str) -> bool:
    return bool(_SENSITIVE_KEY_RE.search(str(key)))


def _is_masked_placeholder(val) -> bool:
    if not isinstance(val, str):
        return False
    stripped = val.strip()
    if stripped == MASKED_SECRET_VALUE:
        return True
    if stripped.startswith(MASKED_SECRET_VALUE) and len(stripped) <= len(MASKED_SECRET_VALUE) + 4:
        return True
    return len(stripped) >= 4 and set(stripped) <= {"•", "*"}


def _mask_secret_value(raw: str) -> str:
    cleaned = raw.strip()
    if not cleaned:
        return ""
    if len(cleaned) >= 8:
        return f"{MASKED_SECRET_VALUE}{cleaned[-4:]}"
    return MASKED_SECRET_VALUE


def _mask_secrets_recursive(value):
    if isinstance(value, dict):
        masked = {}
        for k, v in value.items():
            if _is_sensitive_key(k):
                masked[k] = _mask_secret_value(v) if isinstance(v, str) else ""
            else:
                masked[k] = _mask_secrets_recursive(v)
        return masked
    if isinstance(value, list):
        return [_mask_secrets_recursive(item) for item in value]
    return value


def _preserve_secrets_recursive(existing, incoming):
    if isinstance(incoming, dict):
        existing_dict = existing if isinstance(existing, dict) else {}
        merged = {}
        for k, v in incoming.items():
            if _is_sensitive_key(k):
                if v is None or (isinstance(v, str) and (not v.strip() or _is_masked_placeholder(v))):
                    merged[k] = existing_dict.get(k, "")
                else:
                    merged[k] = v
            else:
                merged[k] = _preserve_secrets_recursive(existing_dict.get(k), v)
        return merged
    if isinstance(incoming, list):
        return copy.deepcopy(incoming)
    return incoming


def _sanitize_recursive(value):
    if isinstance(value, dict):
        cleaned = {}
        for k, v in value.items():
            if _is_sensitive_key(k):
                continue
            cleaned[k] = _sanitize_recursive(v)
        return cleaned
    if isinstance(value, list):
        return [_sanitize_recursive(item) for item in value]
    return value


_PUBLIC_STRIPPED_SECTIONS = {
    "notifications",
    "oauth",
    "integrations",
    "webhooks",
    "push",
    "firebase",
    "onesignal",
    "internal",
}
_DUMMY_PHONE_RE = re.compile(r"^(\+?9647[78]00000000|07[78]00000000|6008)$")
_DUMMY_STORE_URL_RE = re.compile(r"id000000000", re.IGNORECASE)
_LOCAL_URL_RE = re.compile(r"https?://(127\.0\.0\.1|localhost|192\.168\.\d+\.\d+|desktop-clqti9o)(:\d+)?", re.IGNORECASE)
_TEST_MARKER_RE = re.compile(r"(^|\b)TEST(\b|[-_])", re.IGNORECASE)


def is_test_record(*values) -> bool:
    for val in values:
        if val is None:
            continue
        if _TEST_MARKER_RE.search(str(val)):
            return True
    return False


def is_test_caller(request) -> bool:
    user = getattr(request, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if getattr(user, "is_staff", False) or getattr(user, "is_superuser", False):
        return True
    phone = str(getattr(user, "phone", "") or "")
    full_name = str(getattr(user, "full_name", "") or "")
    return phone.startswith("+964770999") or is_test_record(full_name)


_PUBLIC_DEV_HOST_RE = re.compile(r"^(127\.0\.0\.1|localhost|192\.168\.\d+\.\d+|100\.\d+\.\d+\.\d+|desktop-clqti9o|testserver)(:\d+)?$", re.IGNORECASE)


def _public_api_origin(request) -> str:
    configured = str(getattr(settings, "PUBLIC_API_BASE_URL", "") or os.getenv("PUBLIC_API_BASE_URL", "")).strip().rstrip("/")
    if configured.startswith("https://"):
        return configured
    host = request.get_host() if request is not None else ""
    if host and not _PUBLIC_DEV_HOST_RE.match(host):
        scheme = "https" if request.is_secure() else "http"
        return f"{scheme}://{host}"
    return "https://api.jeebli.iq"


def _to_absolute_media_url(request, raw_url: str) -> str:
    url = str(raw_url or "").strip()
    if not url:
        return ""
    origin = _public_api_origin(request)
    if _LOCAL_URL_RE.match(url):
        from urllib.parse import urlparse

        parsed = urlparse(url)
        path = parsed.path or ""
        if path.startswith("/"):
            return f"{origin}{path}"
        return ""
    if url.startswith("http://") or url.startswith("https://"):
        return url
    if url.startswith("/"):
        return f"{origin}{url}"
    return f"{origin}/{url.lstrip('/')}"


def _clean_public_value(value, request=None):
    if isinstance(value, dict):
        out = {}
        for k, v in value.items():
            if _is_sensitive_key(k) or str(k).lower() in _PUBLIC_STRIPPED_SECTIONS:
                continue
            if "webhook" in str(k).lower() or "serverkey" in str(k).lower() or "onesignal" in str(k).lower():
                continue
            out[k] = _clean_public_value(v, request=request)
        return out
    if isinstance(value, list):
        return [_clean_public_value(item, request=request) for item in value]
    if isinstance(value, str):
        s = value.strip()
        if _DUMMY_PHONE_RE.match(s):
            return ""
        if _LOCAL_URL_RE.match(s):
            return _to_absolute_media_url(request, s) if request is not None else ""
        return value
    return value


def _strip_secrets(raw_config: dict, request=None) -> dict:
    """Return a deep copy of config safe for public mobile consumption with all secrets and internal details removed."""
    safe = copy.deepcopy(raw_config) if isinstance(raw_config, dict) else {}
    for section, secret_keys in SECRET_FIELDS_BY_SECTION.items():
        if isinstance(safe.get(section), dict):
            for k in secret_keys:
                safe[section].pop(k, None)
    for sec in _PUBLIC_STRIPPED_SECTIONS:
        safe.pop(sec, None)
    return _clean_public_value(_sanitize_recursive(safe), request=request)


def build_unified_public_settings(request) -> dict:
    """Single canonical source of truth shared by public/customer-app-config and public/mobile-config."""
    from apps.support.system_settings_views import _load_platform_config

    platform_cfg, platform_updated_at = _load_platform_config()
    gen = platform_cfg.get("general") or {}
    mob = platform_cfg.get("mobile_app") or {}
    ops = platform_cfg.get("operations") or {}

    support_phone = str(gen.get("support_phone") or "").strip()
    if _DUMMY_PHONE_RE.match(support_phone):
        support_phone = ""
    support_whatsapp = str(gen.get("support_whatsapp") or "").strip()
    if _DUMMY_PHONE_RE.match(support_whatsapp):
        support_whatsapp = ""

    # Features are explicitly false unless proven end-to-end; pilot scope flags read from SystemSetting
    from apps.notifications.fcm_service import is_fcm_configured

    pilot_setting = SystemSetting.objects.filter(key="pilot_scope_flags").first()
    pilot_cfg = pilot_setting.value_json if (pilot_setting and isinstance(pilot_setting.value_json, dict)) else {}

    feature_flags = {
        "push_enabled": is_fcm_configured(),
        "otp_sms_enabled": False,
        "social_oauth_enabled": False,
        "online_payment_enabled": False,
        "cod_enabled": True,
        "wallet_checkout_enabled": bool(pilot_cfg.get("wallet_checkout_enabled", True)),
        "manual_wallet_topup_enabled": bool(pilot_cfg.get("wallet_checkout_enabled", True)),
        "non_partner_purchase_enabled": bool(pilot_cfg.get("non_partner_purchase_enabled", True)),
        "private_rider_enabled": bool(pilot_cfg.get("private_rider_enabled", True)),
        "live_support_chat_enabled": False,
        "order_chat_enabled": True,
        "contests_enabled": False,
        "jobs_enabled": False,
    }

    otp_policy = {
        "enabled": False,
        "expiry_seconds": int(ops.get("otp_expiry_seconds") or 300),
        "max_attempts": int(ops.get("otp_max_attempts") or 5),
        "resend_cooldown_seconds": int(ops.get("otp_resend_cooldown_seconds") or 60),
    }

    from apps.support.maintenance import build_public_maintenance_payload

    maintenance_payload = build_public_maintenance_payload()
    app_versions = {
        "package_name": "com.jeebli.customer_app",
        "android_min_version": "1.0.1",
        "android_latest_version": "1.0.1",
        "ios_min_version": "1.0.1",
        "ios_latest_version": "1.0.1",
        "force_update": bool(mob.get("force_update", False)),
        "maintenance_mode": bool(maintenance_payload["active"] or mob.get("maintenance_mode", False)),
        "maintenance": maintenance_payload,
        "android_store_url": "https://play.google.com/store/apps/details?id=com.jeebli.customer_app",
        "ios_store_url": "",
    }

    operations_public = {
        "default_delivery_fee_iqd": int(ops.get("default_delivery_fee_iqd") or 2500),
        "min_order_amount_iqd": int(ops.get("min_order_amount_iqd") or 5000),
        "max_cod_order_iqd": int(ops.get("max_cod_order_iqd") or 250000),
        "free_cancel_window_min": int(ops.get("free_cancel_window_min") or 5),
    }

    support_public = {
        "primaryChannel": "email" if not (support_phone or support_whatsapp) else "phone_whatsapp",
        "hotlineNumber": support_phone,
        "whatsappNumber": support_whatsapp,
        "supportEmail": str(gen.get("support_email") or "support@jeebli.iq").strip(),
        "workingHoursAr": str(gen.get("working_hours_ar") or "يومياً 9:00 صباحاً - 12:00 منتصف الليل").strip(),
    }

    return {
        "source_of_truth": "unified_platform_config_v1",
        "platform": {
            "platform_name_ar": gen.get("platform_name_ar") or "جيبلي",
            "platform_name_en": gen.get("platform_name_en") or "JEEBLI",
            "default_currency": gen.get("default_currency") or "IQD",
            "currency_symbol": gen.get("currency_symbol") or "د.ع",
            "timezone": gen.get("timezone") or "Asia/Baghdad",
            "default_language": gen.get("default_language") or "ar",
            "country_code": gen.get("country_code") or "+964",
            "default_city": gen.get("default_city") or "بغداد",
            "support_phone": support_phone,
            "support_whatsapp": support_whatsapp,
            "support_email": support_public["supportEmail"],
            "working_hours_ar": support_public["workingHoursAr"],
        },
        "operations_public": operations_public,
        "otp": otp_policy,
        "app_versions": app_versions,
        "feature_flags": feature_flags,
        "support": support_public,
        "updated_at": platform_updated_at,
    }


def _get_or_init_setting() -> SystemSetting:
    obj, _ = SystemSetting.objects.get_or_create(
        key=CUSTOMER_APP_CONFIG_KEY,
        defaults={
            "value_json": {},
            "description": "Complete Jeebli Customer App live configuration",
            "is_public": False,
        },
    )
    return obj


def _overlay_cms_source_of_truth(raw_cfg: dict) -> dict:
    """Hydrate customer app config with canonical CMS tables (Coupons, Promotions, FAQs, CMS Pages)."""
    from apps.support.models import CMSPage, Coupon, FAQItem, Promotion

    cfg = copy.deepcopy(raw_cfg) if isinstance(raw_cfg, dict) else {}
    coupons_list = [
        {
            "id": str(c.id),
            "code": c.code,
            "type": "percent" if c.discount_type == "PERCENT" else "fixed",
            "value": c.discount_value,
            "minOrder": c.min_order_iqd,
            "active": c.is_active,
        }
        for c in Coupon.objects.filter(is_active=True).order_by("-created_at")[:100]
    ]
    promotions_list = [
        {
            "id": str(p.id),
            "title": p.title_ar,
            "subtitle": p.subtitle_ar,
            "imageUrl": p.banner_url,
            "placement": p.placement,
            "active": p.is_active,
        }
        for p in Promotion.objects.filter(is_active=True).order_by("sort_order", "-created_at")[:50]
    ]
    faqs_list = [
        {
            "id": str(f.id),
            "category": f.category_ar,
            "q": f.question_ar,
            "a": f.answer_ar,
        }
        for f in FAQItem.objects.filter(is_published=True).order_by("sort_order", "-created_at")[:100]
    ]
    pages_list = [
        {
            "id": str(pg.id),
            "slug": pg.slug,
            "title": pg.title_ar,
            "body": pg.body_ar,
        }
        for pg in CMSPage.objects.filter(is_published=True).order_by("slug")[:50]
    ]

    cfg["cms_source_of_truth"] = True
    cfg["cms"] = {
        "coupons": coupons_list,
        "promotions": promotions_list,
        "faqs": faqs_list,
        "pages": pages_list,
    }
    ads = dict(cfg.get("ads")) if isinstance(cfg.get("ads"), dict) else {}
    if promotions_list or cfg.get("cms_unified"):
        ads["slides"] = promotions_list
    if coupons_list or cfg.get("cms_unified"):
        ads["coupons"] = coupons_list
    cfg["ads"] = ads
    return cfg


class AdminCustomerAppConfigView(APIView):
    """GET / PUT the complete Customer App settings stored in the database (secrets masked on read, preserved on write)."""

    permission_classes = [IsAuthenticated, require_admin_permission("customer_app.view", "customer_app.manage")]

    def get(self, request):
        setting = _get_or_init_setting()
        raw_cfg = setting.value_json if isinstance(setting.value_json, dict) else {}
        hydrated_cfg = _overlay_cms_source_of_truth(raw_cfg)
        return api_success(
            {
                "id": str(setting.id),
                "key": setting.key,
                "config": _mask_secrets_recursive(hydrated_cfg),
                "updated_at": setting.updated_at.isoformat() if setting.updated_at else None,
            }
        )

    def put(self, request):
        payload = request.data.get("config") if isinstance(request.data, dict) and "config" in request.data else request.data
        if not isinstance(payload, dict):
            raise ValidationError({"config": "Expected a JSON object for Customer App configuration."})

        setting = _get_or_init_setting()
        expected_updated_at = str(
            (request.data.get("expected_updated_at") if isinstance(request.data, dict) else None)
            or (request.data.get("updated_at") if isinstance(request.data, dict) else None)
            or ""
        ).strip()
        current_updated_at = setting.updated_at.isoformat() if setting.updated_at else ""
        if expected_updated_at and current_updated_at and expected_updated_at != current_updated_at:
            from rest_framework import status as drf_status
            from rest_framework.response import Response

            return Response(
                {
                    "success": False,
                    "error": {
                        "code": "CONFLICT",
                        "message": "تم تعديل إعدادات تطبيق العميل من جلسة أخرى؛ يرجى تحديث الصفحة قبل الحفظ لتجنب فقدان التعديلات.",
                        "details": {"current_updated_at": current_updated_at},
                    },
                },
                status=drf_status.HTTP_409_CONFLICT,
            )

        existing_cfg = setting.value_json if isinstance(setting.value_json, dict) else {}
        merged_cfg = _preserve_secrets_recursive(existing_cfg, payload)
        setting.value_json = merged_cfg
        setting.is_public = False
        setting.description = "Complete Jeebli Customer App live configuration"
        setting.save(update_fields=["value_json", "is_public", "description", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="CUSTOMER_APP_CONFIG_UPDATED",
            entity_type="SystemSetting",
            entity_id=str(setting.id),
            after={"sections": list(merged_cfg.keys())},
            request=request,
        )

        return api_success(
            {
                "id": str(setting.id),
                "key": setting.key,
                "config": _mask_secrets_recursive(merged_cfg),
                "updated_at": setting.updated_at.isoformat() if setting.updated_at else timezone.now().isoformat(),
            }
        )


class AdminCustomerAppMediaUploadView(APIView):
    """Upload slideshow or popup ad images to real backend media storage and return a public URL."""

    permission_classes = [IsAuthenticated, require_admin_permission("customer_app.manage")]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_obj = request.FILES.get("file") or request.FILES.get("image")
        if not file_obj:
            raise ValidationError({"file": "يرجى اختيار ملف صورة للرفع."})

        if file_obj.size > MAX_IMAGE_BYTES:
            raise ValidationError({"file": "حجم الصورة يتجاوز الحد الأقصى المسموح (5 ميجابايت)."})

        _, ext = os.path.splitext(file_obj.name or "")
        ext = ext.lower() if ext else ".jpg"
        if ext not in ALLOWED_IMAGE_EXTS:
            raise ValidationError({"file": "صيغة الملف غير مدعومة. الصيغ المسموحة: JPG, PNG, WEBP, GIF."})

        folder = "customer_app"
        filename = f"{folder}/{uuid.uuid4().hex}{ext}"
        saved_path = default_storage.save(filename, file_obj)
        media_url = f"{settings.MEDIA_URL.rstrip('/')}/{saved_path.lstrip('/')}"
        absolute_url = request.build_absolute_uri(media_url)

        return api_success(
            {
                "url": absolute_url,
                "relative_url": media_url,
                "path": saved_path,
                "size": file_obj.size,
            }
        )


class PublicCustomerAppBootstrapView(APIView):
    """Public live bootstrap endpoint consumed by the Jeebli Customer mobile app."""

    permission_classes = [AllowAny]

    def get(self, request):
        include_test = is_test_caller(request)
        setting = SystemSetting.objects.filter(key=CUSTOMER_APP_CONFIG_KEY).first()
        raw_cfg = setting.value_json if (setting and isinstance(setting.value_json, dict)) else {}
        hydrated_cfg = _overlay_cms_source_of_truth(raw_cfg)
        if not include_test and isinstance(hydrated_cfg.get("cms"), dict):
            cms = hydrated_cfg["cms"]
            cms["coupons"] = [c for c in cms.get("coupons", []) if not is_test_record(c.get("code"))]
            cms["promotions"] = [p for p in cms.get("promotions", []) if not is_test_record(p.get("title"), p.get("subtitle"))]
            cms["faqs"] = [f for f in cms.get("faqs", []) if not is_test_record(f.get("q"), f.get("a"))]
            if isinstance(hydrated_cfg.get("ads"), dict):
                hydrated_cfg["ads"]["coupons"] = cms["coupons"]
                hydrated_cfg["ads"]["slides"] = cms["promotions"]

        safe_raw = _strip_secrets(hydrated_cfg, request=request)
        unified = build_unified_public_settings(request)
        # Build strictly unified public config (no contradictory legacy sections)
        safe_cfg = {
            "source_of_truth": unified["source_of_truth"],
            "cms_source_of_truth": True,
            "platform": unified["platform"],
            "operations_public": unified["operations_public"],
            "otp": unified["otp"],
            "app_versions": unified["app_versions"],
            "feature_flags": unified["feature_flags"],
            "support": unified["support"],
            "branding": {
                "appNameAr": unified["platform"]["platform_name_ar"],
                "appNameEn": unified["platform"]["platform_name_en"],
                "packageName": unified["app_versions"]["package_name"],
                "version": unified["app_versions"]["android_latest_version"],
                "androidStoreUrl": unified["app_versions"]["android_store_url"],
                "iosStoreUrl": unified["app_versions"]["ios_store_url"],
                "primaryColor": "#0A2351",
                "accentColor": "#FFC700",
            },
            "cms": safe_raw.get("cms") if isinstance(safe_raw.get("cms"), dict) else {"coupons": [], "promotions": [], "faqs": [], "pages": []},
            "ads": safe_raw.get("ads") if isinstance(safe_raw.get("ads"), dict) else {"slides": [], "coupons": []},
            "legal": safe_raw.get("legal") if isinstance(safe_raw.get("legal"), dict) else {},
        }
        # Ensure promotion image URLs are absolute from production API origin
        if isinstance(safe_cfg.get("cms"), dict):
            for p in safe_cfg["cms"].get("promotions", []):
                if isinstance(p, dict) and p.get("imageUrl"):
                    p["imageUrl"] = _to_absolute_media_url(request, p["imageUrl"])

        stores_qs = (
            MerchantStore.objects.filter(is_active=True)
            .prefetch_related("branches__city", "products__category")
            .order_by("-is_featured", "-rating_avg", "-created_at")[:60]
        )
        stores_list = []
        for st in stores_qs:
            if not include_test and is_test_record(st.name_ar, st.name_en):
                continue
            logo = _to_absolute_media_url(request, st.logo_url or (st.logo.url if st.logo else ""))
            cover = _to_absolute_media_url(request, st.cover_url or (st.cover.url if st.cover else ""))
            first_branch = st.branches.first()
            city_name = first_branch.city.name_ar if (first_branch and first_branch.city) else "بغداد"
            products_list = []
            for p in st.products.filter(is_available=True).order_by("sort_order", "name_ar")[:40]:
                if not include_test and is_test_record(p.name_ar, getattr(p, "name_en", "")):
                    continue
                first_img = p.images.first() if hasattr(p, "images") else None
                p_img_raw = (
                    (getattr(first_img, "image_url", "") or "")
                    if first_img
                    else (p.image_url if hasattr(p, "image_url") and p.image_url else "")
                )
                p_img = _to_absolute_media_url(request, p_img_raw)
                price_val = getattr(p, "sale_price_iqd", None) or getattr(p, "base_price_iqd", 0) or 0
                products_list.append(
                    {
                        "id": str(p.id),
                        "name_ar": p.name_ar,
                        "name_en": getattr(p, "name_en", "") or p.name_ar,
                        "description_ar": getattr(p, "description_ar", "") or "",
                        "price_iqd": int(price_val),
                        "image_url": p_img,
                        "category_ar": p.category.name_ar if getattr(p, "category", None) else "عام",
                    }
                )
            slides_setting = SystemSetting.objects.filter(key=f"restaurant_slides_{st.id}").first()
            store_slides = []
            for s in (slides_setting.value_json if (slides_setting and isinstance(slides_setting.value_json, list)) else []):
                if isinstance(s, dict) and s.get("active", True) is not False:
                    sc = copy.deepcopy(s)
                    if sc.get("imageUrl"):
                        sc["imageUrl"] = _to_absolute_media_url(request, sc["imageUrl"])
                    store_slides.append(sc)
            stores_list.append(
                {
                    "id": str(st.id),
                    "default_branch_id": str(first_branch.id) if first_branch else "",
                    "name_ar": st.name_ar,
                    "name_en": st.name_en or st.name_ar,
                    "description_ar": st.description_ar or "",
                    "store_type": st.store_type,
                    "section_key": st.section_key or st.store_type,
                    "logo_url": logo,
                    "cover_url": cover,
                    "rating_avg": float(st.rating_avg or 0),
                    "is_featured": bool(st.is_featured),
                    "is_accepting_orders": bool(st.is_accepting_orders),
                    "city": city_name,
                    "phone": "" if _DUMMY_PHONE_RE.match(str(st.phone or "").strip()) else (st.phone or ""),
                    "products": products_list,
                    "slides": store_slides,
                }
            )

        cities_qs = City.objects.filter(is_active=True).order_by("name_ar")
        if not include_test:
            # Only expose active non-test cities that actually have an active non-test branch or geofence
            supported_cities = [
                c.name_ar
                for c in cities_qs
                if not is_test_record(c.name_ar, getattr(c, "name_en", ""))
                and (
                    c.store_branches.filter(store__is_active=True)
                    .exclude(store__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exists()
                    or c.geofences.filter(is_active=True)
                    .exclude(name__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exists()
                )
            ]
            cities_list = supported_cities or [unified["platform"]["default_city"]]
        else:
            cities_list = list(cities_qs.values_list("name_ar", flat=True))

        return api_success(
            {
                "config": safe_cfg,
                "maintenance": unified["app_versions"]["maintenance"],
                "stores": stores_list,
                "cities": cities_list,
                "server_time": timezone.now().isoformat(),
                "updated_at": setting.updated_at.isoformat() if (setting and setting.updated_at) else unified["updated_at"],
            }
        )


def _serialize_customer_session(user: User, request=None) -> dict:
    tokens = issue_session_tokens(
        user,
        device_id="",
        device_platform="customer-app",
        ip_address=get_client_ip(request) if request else None,
    )
    wallet = Wallet.objects.filter(owner_user=user, wallet_type=Wallet.WalletType.CUSTOMER).first()
    profile = CustomerProfile.objects.filter(user=user).first()
    real_phone = "" if (not user.phone or user.phone.startswith("email:")) else user.phone
    return {
        "tokens": {
            "access": tokens["access"],
            "refresh": tokens["refresh"],
        },
        "user": {
            "id": str(user.id),
            "full_name": user.full_name or "",
            "phone": real_phone,
            "email": user.email or "",
            "wallet_balance_iqd": int(wallet.available_balance_iqd) if wallet else 0,
            "loyalty_points": int(getattr(profile, "loyalty_points", 0) or 0),
        },
    }


class PublicCustomerRegisterView(APIView):
    """Real customer registration creating User, CustomerProfile, Role & Wallet in DB."""

    permission_classes = [AllowAny]

    def post(self, request):
        full_name = str(request.data.get("full_name", "")).strip()
        phone = str(request.data.get("phone", "")).strip()
        email = str(request.data.get("email", "")).strip() or None
        password = str(request.data.get("password", "")).strip()

        if (not phone and not email) or not password:
            raise ValidationError({"detail": "يرجى إدخال البريد الإلكتروني أو رقم الهاتف وكلمة المرور."})
        if phone and User.objects.filter(phone=phone).exists():
            raise ValidationError({"phone": "رقم الهاتف مسجل مسبقاً. يرجى تسجيل الدخول."})
        if email and User.objects.filter(email__iexact=email).exists():
            raise ValidationError({"email": "البريد الإلكتروني مسجل مسبقاً. يرجى تسجيل الدخول."})

        db_phone = phone if phone else f"email:{uuid.uuid4().hex[:12]}"

        with transaction.atomic():
            user = User.objects.create_user(
                phone=db_phone,
                password=password,
                email=email,
                full_name=full_name or (email.split("@")[0] if email else db_phone),
            )
            role, _ = Role.objects.get_or_create(
                code=RoleCode.CUSTOMER,
                defaults={"name_ar": "عميل", "name_en": "Customer"},
            )
            UserRole.objects.get_or_create(user=user, role=role)
            CustomerProfile.objects.get_or_create(user=user)
            Wallet.objects.get_or_create(
                owner_user=user,
                wallet_type=Wallet.WalletType.CUSTOMER,
                defaults={"available_balance_iqd": 0, "currency": "IQD"},
            )

        trigger_auto_notification("welcome_new_customer", user)
        return api_success(_serialize_customer_session(user, request=request))


class PublicCustomerLoginView(APIView):
    """Real customer login by phone or email + password returning JWT tokens & live wallet."""

    permission_classes = [AllowAny]
    throttle_scope = "customer_login"

    def post(self, request):
        identifier = str(request.data.get("identifier") or request.data.get("phone") or request.data.get("email") or "").strip()
        password = str(request.data.get("password", "")).strip()

        if not identifier or not password:
            raise ValidationError({"detail": "يرجى إدخال رقم الهاتف أو البريد الإلكتروني وكلمة المرور."})

        from apps.accounts.services import find_user_by_identifier

        user = find_user_by_identifier(identifier)
        if not user or not user.check_password(password):
            raise ValidationError({"detail": "بيانات الدخول غير صحيحة."})
        if not user.is_active:
            raise ValidationError({"detail": "هذا الحساب موقوف حالياً. يرجى التواصل مع الدعم."})

        return api_success(_serialize_customer_session(user, request=request))


class CustomerMembershipSubscribeView(APIView):
    """Real Jeebli Plus VIP subscription endpoint supporting Jeebli Wallet & Google Play Billing."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        setting = _get_or_init_setting()
        cfg = setting.value_json if isinstance(setting.value_json, dict) else {}
        mem = cfg.get("membership") if isinstance(cfg.get("membership"), dict) else {}

        if mem.get("jeebliPlusEnabled") is False:
            raise ValidationError({"detail": "خدمة اشتراكات جيبلي بلس VIP متوقفة حالياً من قبل الإدارة."})

        plan_id = str(request.data.get("plan_id", "monthly")).strip().lower()
        payment_method = str(request.data.get("payment_method", "wallet")).strip().lower()
        purchase_token = str(request.data.get("purchase_token", "")).strip()

        plans = {
            "monthly": {
                "title_ar": "الباقة الشهرية",
                "title_en": "Monthly Plan",
                "price_iqd": int(mem.get("monthlyPriceIqd") or 9900),
                "days": 30,
                "play_product_id": str(mem.get("playMonthlyProductId") or "jeebli_plus_monthly"),
            },
            "quarterly": {
                "title_ar": "الباقة الربع سنوية (3 أشهر)",
                "title_en": "Quarterly Plan (3 Months)",
                "price_iqd": int(mem.get("quarterlyPriceIqd") or 24900),
                "days": 90,
                "play_product_id": str(mem.get("playQuarterlyProductId") or "jeebli_plus_quarterly"),
            },
            "annual": {
                "title_ar": "الباقة السنوية VIP",
                "title_en": "Annual VIP Plan",
                "price_iqd": int(mem.get("annualPriceIqd") or 79000),
                "days": 365,
                "play_product_id": str(mem.get("playAnnualProductId") or "jeebli_plus_annual"),
            },
        }
        if plan_id not in plans:
            raise ValidationError({"plan_id": "الباقة المختارة غير صالحة."})

        plan = plans[plan_id]
        price_iqd = plan["price_iqd"]
        expires_at = timezone.now() + timezone.timedelta(days=plan["days"])

        if payment_method == "wallet":
            if mem.get("walletPaymentEnabled") is False:
                raise ValidationError({"detail": "الدفع عبر محفظة جيبلي غير مفعّل حالياً لاشتراكات VIP."})

            with transaction.atomic():
                wallet, _ = Wallet.objects.select_for_update().get_or_create(
                    owner_user=request.user,
                    wallet_type=Wallet.WalletType.CUSTOMER,
                    defaults={"available_balance_iqd": 0, "currency": "IQD"},
                )
                if wallet.available_balance_iqd < price_iqd:
                    raise ValidationError(
                        {
                            "detail": (
                                f"رصيد محفظة جيبلي ({wallet.available_balance_iqd:,} د.ع) غير كافٍ "
                                f"لتفعيل {plan['title_ar']} ({price_iqd:,} د.ع). يرجى شحن المحفظة أولاً."
                            )
                        }
                    )
                wallet.available_balance_iqd -= price_iqd
                wallet.save(update_fields=["available_balance_iqd", "updated_at"])

                profile, _ = CustomerProfile.objects.get_or_create(user=request.user)
                profile.loyalty_tier = CustomerProfile.LoyaltyTier.VIP
                profile.save(update_fields=["loyalty_tier", "updated_at"])

                record_audit_log(
                    actor=request.user,
                    action="JEEBLI_PLUS_SUBSCRIBED_WALLET",
                    entity_type="Wallet",
                    entity_id=str(wallet.id),
                    after={"plan_id": plan_id, "amount_iqd": price_iqd, "days": plan["days"]},
                    request=request,
                )

            trigger_auto_notification("vip_subscribed", request.user, {"plan_name": plan["title_ar"]})
            return api_success(
                {
                    "subscribed": True,
                    "plan_id": plan_id,
                    "plan_title_ar": plan["title_ar"],
                    "payment_method": "wallet",
                    "amount_iqd": price_iqd,
                    "days": plan["days"],
                    "expires_at": expires_at.isoformat(),
                    "wallet_balance_iqd": wallet.available_balance_iqd,
                }
            )

        if payment_method == "google_play":
            if mem.get("googlePlayBillingEnabled") is False:
                raise ValidationError({"detail": "الاشتراك عبر خدمات متجر Google Play غير مفعّل حالياً."})

            if not purchase_token:
                raise ValidationError(
                    {
                        "detail": (
                            f"لم يتم استلام رمز شراء حقيقي (purchase_token) من متجر Google Play للمنتج ({plan['play_product_id']})."
                        )
                    }
                )
            test_mode = bool(mem.get("googlePlayTestMode", False))

            with transaction.atomic():
                profile, _ = CustomerProfile.objects.get_or_create(user=request.user)
                profile.loyalty_tier = CustomerProfile.LoyaltyTier.VIP
                profile.save(update_fields=["loyalty_tier", "updated_at"])
                wallet = Wallet.objects.filter(
                    owner_user=request.user, wallet_type=Wallet.WalletType.CUSTOMER
                ).first()
                record_audit_log(
                    actor=request.user,
                    action="JEEBLI_PLUS_SUBSCRIBED_GOOGLE_PLAY",
                    entity_type="CustomerProfile",
                    entity_id=str(profile.id),
                    after={
                        "plan_id": plan_id,
                        "play_product_id": plan["play_product_id"],
                        "test_mode": test_mode,
                        "days": plan["days"],
                    },
                    request=request,
                )

            return api_success(
                {
                    "subscribed": True,
                    "plan_id": plan_id,
                    "plan_title_ar": plan["title_ar"],
                    "payment_method": "google_play",
                    "play_product_id": plan["play_product_id"],
                    "amount_iqd": price_iqd,
                    "days": plan["days"],
                    "expires_at": expires_at.isoformat(),
                    "wallet_balance_iqd": wallet.available_balance_iqd if wallet else 0,
                }
            )

        raise ValidationError({"payment_method": "طريقة الدفع غير مدعومة. اختر محفظة جيبلي أو متجر Google Play."})


class PublicAiAssistantProxyView(APIView):
    """Server-side proxy for Gemini AI assistant so the API key never ships in the mobile/web app."""

    permission_classes = [AllowAny]
    throttle_scope = "ai_assistant"

    def post(self, request):
        import json as _json
        from urllib import request as _urlreq

        message = str((request.data or {}).get("message") or "").strip()
        if not message:
            raise ValidationError({"message": "يرجى كتابة رسالتك أولاً."})
        if len(message) > 1000:
            message = message[:1000]

        setting = SystemSetting.objects.filter(key=CUSTOMER_APP_CONFIG_KEY).first()
        cfg = setting.value_json if (setting and isinstance(setting.value_json, dict)) else {}
        integrations = cfg.get("integrations") if isinstance(cfg.get("integrations"), dict) else {}
        api_key = str(integrations.get("geminiApiKey") or os.getenv("GEMINI_API_KEY", "")).strip()
        if not api_key or _is_masked_placeholder(api_key):
            return api_success({"reply": None, "provider": "local_fallback"})

        endpoint = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={api_key}"
        )
        system_prompt = (
            "أنت المساعد الذكي الرسمي لمنصة جيبلي (JEEBLI) لتوصيل الطعام والماركت والطلبات في العراق. "
            "أجب بإيجاز ووضوح باللغة العربية داخل نطاق خدمات جيبلي فقط."
        )
        body = _json.dumps(
            {
                "contents": [
                    {"role": "user", "parts": [{"text": f"{system_prompt}\n\nسؤال العميل: {message}"}]}
                ],
                "generationConfig": {"temperature": 0.35, "maxOutputTokens": 260},
            }
        ).encode("utf-8")
        try:
            req = _urlreq.Request(endpoint, data=body, headers={"Content-Type": "application/json"}, method="POST")
            with _urlreq.urlopen(req, timeout=8) as resp:
                parsed = _json.loads(resp.read().decode("utf-8"))
                candidates = parsed.get("candidates") or []
                text = ""
                if candidates:
                    parts = ((candidates[0].get("content") or {}).get("parts")) or []
                    if parts:
                        text = str(parts[0].get("text") or "").strip()
                return api_success({"reply": text or None, "provider": "gemini_proxy"})
        except Exception:
            return api_success({"reply": None, "provider": "local_fallback"})


