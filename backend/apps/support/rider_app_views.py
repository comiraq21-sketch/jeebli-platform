"""Rider App Settings Admin API & Live Public Bootstrap for JEEBLI Rider Mobile App."""

from __future__ import annotations

import copy

from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.permissions import require_admin_permission
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.support.maintenance import build_public_maintenance_payload
from apps.support.models import SystemSetting

RIDER_APP_CONFIG_KEY = "rider_app_full_config"

DEFAULT_RIDER_APP_CONFIG: dict = {
    "account_verification": {
        "allow_self_registration": True,
        "require_phone_otp": True,
        "require_national_id": True,
        "require_residence_card": True,
        "require_vehicle_license": True,
        "require_live_selfie": True,
        "auto_suspend_on_expired_docs": True,
        "suspension_reasons_ar": [
            "انتهاء صلاحية المستمسكات",
            "تجاوز سقف الذمة النقدية",
            "مخالفة سياسة التوصيل أو السلوك",
            "شكاوى متكررة من العملاء أو المطاعم",
        ],
    },
    "availability_zones": {
        "allow_self_online_toggle": True,
        "enforce_assigned_zones": True,
        "max_idle_offline_minutes": 45,
        "pause_reasons_ar": [
            "استراحة قصيرة",
            "تعبئة وقود / صيانة دراجة",
            "ازدحام مروري شديد",
            "ظرف شخصي طارئ",
        ],
    },
    "offers_timeouts": {
        "auto_dispatch_enabled": True,
        "offer_accept_timeout_sec": 45,
        "offer_radius_km": 8,
        "max_concurrent_orders": 3,
        "reoffer_cooldown_sec": 20,
        "max_consecutive_rejections_before_pause": 5,
    },
    "navigation_location": {
        "bg_location_interval_sec": 10,
        "min_gps_accuracy_meters": 50,
        "routing_provider": "leaflet_osrm",
        "show_battery_optimization_guide": True,
        "require_always_location_permission": True,
    },
    "proof_of_delivery": {
        "require_photo": True,
        "require_pin": False,
        "require_otp": False,
        "allow_delivery_notes": True,
        "require_cod_amount_confirmation": True,
    },
    "cash_settlement": {
        "rider_cash_limit_iqd": 150000,
        "auto_block_on_cash_limit": True,
        "settlement_cycle": "WEEKLY",
        "warning_threshold_percent": 80,
    },
    "notifications": {
        "push_enabled": True,
        "sound_alert_on_new_offer": True,
        "vibrate_on_new_offer": True,
        "new_offer_title_ar": "عرض توصيل جديد قريب منك!",
        "order_ready_title_ar": "الطلب جاهز للاستلام من المطعم",
        "settlement_approved_title_ar": "تم اعتماد تسويتك المالية بنجاح",
    },
    "support_safety": {
        "emergency_phone": "",
        "support_whatsapp": "+9647844112111",
        "enable_live_location_share": True,
        "enable_incident_reporting": True,
        "safety_note_ar": "سلامتك أولويتنا — التزم بالخوذة وقوانين المرور وتواصل مع الدعم فوراً عند أي طارئ.",
    },
    "version_maintenance": {
        "min_android_version": "1.0.0",
        "latest_android_version": "1.0.0",
        "min_ios_version": "1.0.0",
        "latest_ios_version": "1.0.0",
        "force_update": False,
        "force_update_message_ar": "يتوفر تحديث مهم لتطبيق جيبلي مندوب. يرجى التحديث الآن للاستمرار باستلام الطلبات.",
        "maintenance_mode": False,
        "maintenance_message_ar": "تطبيق جيبلي مندوب قيد تحديث سريع لتحسين الأداء، سنعود خلال دقائق.",
    },
}


def _deep_merge_rider_config(saved: dict | None) -> dict:
    merged = copy.deepcopy(DEFAULT_RIDER_APP_CONFIG)
    if not isinstance(saved, dict):
        return merged
    for sec_key, sec_defaults in merged.items():
        inc = saved.get(sec_key)
        if isinstance(inc, dict):
            for k in sec_defaults:
                if k in inc:
                    merged[sec_key][k] = inc[k]
    return merged


def _int_bound(val, default: int, lo: int, hi: int, field: str) -> int:
    try:
        parsed = int(val)
    except (TypeError, ValueError) as exc:
        raise ValidationError({field: "يجب إدخال رقم صحيح."}) from exc
    if parsed < lo or parsed > hi:
        raise ValidationError({field: f"القيمة يجب أن تكون بين {lo} و {hi}."})
    return parsed


def _validate_rider_config(cfg: dict) -> dict:
    ot = cfg["offers_timeouts"]
    ot["offer_accept_timeout_sec"] = _int_bound(ot.get("offer_accept_timeout_sec"), 45, 10, 300, "offer_accept_timeout_sec")
    ot["offer_radius_km"] = _int_bound(ot.get("offer_radius_km"), 8, 1, 50, "offer_radius_km")
    ot["max_concurrent_orders"] = _int_bound(ot.get("max_concurrent_orders"), 3, 1, 15, "max_concurrent_orders")
    ot["reoffer_cooldown_sec"] = _int_bound(ot.get("reoffer_cooldown_sec"), 20, 5, 300, "reoffer_cooldown_sec")
    ot["max_consecutive_rejections_before_pause"] = _int_bound(
        ot.get("max_consecutive_rejections_before_pause"), 5, 1, 50, "max_consecutive_rejections_before_pause"
    )

    nav = cfg["navigation_location"]
    nav["bg_location_interval_sec"] = _int_bound(nav.get("bg_location_interval_sec"), 10, 3, 120, "bg_location_interval_sec")
    nav["min_gps_accuracy_meters"] = _int_bound(nav.get("min_gps_accuracy_meters"), 50, 5, 500, "min_gps_accuracy_meters")
    if nav.get("routing_provider") not in {"leaflet_osrm", "google"}:
        nav["routing_provider"] = "leaflet_osrm"

    cs = cfg["cash_settlement"]
    cs["rider_cash_limit_iqd"] = _int_bound(cs.get("rider_cash_limit_iqd"), 150000, 0, 5000000, "rider_cash_limit_iqd")
    cs["warning_threshold_percent"] = _int_bound(cs.get("warning_threshold_percent"), 80, 10, 100, "warning_threshold_percent")
    if cs.get("settlement_cycle") not in {"DAILY", "WEEKLY", "MONTHLY"}:
        cs["settlement_cycle"] = "WEEKLY"

    av = cfg["availability_zones"]
    av["max_idle_offline_minutes"] = _int_bound(av.get("max_idle_offline_minutes"), 45, 5, 480, "max_idle_offline_minutes")

    return cfg


def load_rider_app_config() -> tuple[dict, str | None]:
    obj = SystemSetting.objects.filter(key=RIDER_APP_CONFIG_KEY).first()
    cfg = _deep_merge_rider_config(obj.value_json if obj and isinstance(obj.value_json, dict) else {})
    return cfg, (obj.updated_at.isoformat() if obj else None)


class AdminRiderAppConfigView(APIView):
    """GET / PUT complete Rider App settings with RBAC & mandatory Audit Log."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.view", "settings.manage")]

    def get(self, request):
        cfg, updated_at = load_rider_app_config()
        return api_success({"config": cfg, "updated_at": updated_at})

    def put(self, request):
        current, _ = load_rider_app_config()
        incoming = request.data.get("config") if isinstance(request.data, dict) and "config" in request.data else request.data
        if not isinstance(incoming, dict):
            raise ValidationError({"config": "بيانات الإعدادات غير صالحة."})

        merged = _deep_merge_rider_config({**current, **incoming})
        for k in current:
            if isinstance(incoming.get(k), dict):
                merged[k] = {**current[k], **incoming[k]}
        validated = _validate_rider_config(merged)

        obj, _ = SystemSetting.objects.get_or_create(
            key=RIDER_APP_CONFIG_KEY,
            defaults={
                "is_public": False,
                "description": "إعدادات تطبيق المندوب (جيبلي مندوب)",
            },
        )
        obj.value_json = validated
        obj.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="RIDER_APP_CONFIG_UPDATED",
            entity_type="SystemSetting",
            entity_id=RIDER_APP_CONFIG_KEY,
            before=current,
            after=validated,
            request=request,
        )
        return api_success({"config": validated, "updated_at": obj.updated_at.isoformat()})


class PublicRiderAppConfigView(APIView):
    """Live public bootstrap for JEEBLI Rider App — reflects Admin changes immediately without rebuild."""

    permission_classes = [AllowAny]

    def get(self, request):
        cfg, updated_at = load_rider_app_config()
        global_maint = build_public_maintenance_payload()
        vm = cfg["version_maintenance"]
        return api_success(
            {
                "account_verification": {
                    "allow_self_registration": bool(cfg["account_verification"]["allow_self_registration"]),
                    "require_phone_otp": bool(cfg["account_verification"]["require_phone_otp"]),
                    "required_documents": {
                        "national_id": bool(cfg["account_verification"]["require_national_id"]),
                        "residence_card": bool(cfg["account_verification"]["require_residence_card"]),
                        "vehicle_license": bool(cfg["account_verification"]["require_vehicle_license"]),
                        "live_selfie": bool(cfg["account_verification"]["require_live_selfie"]),
                    },
                },
                "availability_zones": cfg["availability_zones"],
                "offers_timeouts": cfg["offers_timeouts"],
                "navigation_location": cfg["navigation_location"],
                "proof_of_delivery": cfg["proof_of_delivery"],
                "cash_settlement": cfg["cash_settlement"],
                "notifications": cfg["notifications"],
                "support_safety": cfg["support_safety"],
                "version_maintenance": {
                    **vm,
                    "maintenance_mode": bool(global_maint["active"] or vm.get("maintenance_mode")),
                    "global_maintenance": global_maint,
                },
                "updated_at": updated_at or timezone.now().isoformat(),
            }
        )
