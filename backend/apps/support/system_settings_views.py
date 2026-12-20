"""System Configuration, Live Server & Connectivity Diagnostics, Invoice Logo Upload, Real DB Backups & Public Mobile Bootstrap."""

from __future__ import annotations

import copy
import gzip
import io
import json
import os
import platform
import re
import shutil
import socket
import sqlite3
import sys
import tempfile
import time
import uuid
from datetime import datetime, timedelta, timezone as dt_timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import django
from django.conf import settings
from django.core.cache import cache
from django.core.files.storage import default_storage
from django.core.management import call_command
from django.db import connection
from django.http import FileResponse
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import AdminAuditLog, RiderProfile, User, UserSession
from apps.accounts.permissions import IsPlatformAdmin, require_admin_permission
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.merchants.models import MerchantStore
from apps.orders.models import Order
from apps.support.models import SystemSetting
from apps.wallets.models import Wallet

PLATFORM_SETTINGS_KEY = "platform_system_settings"
META_FILENAME = ".backups_meta.json"
SAFE_BACKUP_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*\.(json|sqlite3)\.gz$")

DEFAULT_PLATFORM_SYSTEM_SETTINGS: dict = {
    "general": {
        "platform_name_ar": "جيبلي | JEEBLI",
        "platform_name_en": "JEEBLI Delivery",
        "company_legal_name": "شركة جيبلي لخدمات التوصيل واللوجستيات",
        "commercial_reg_no": "",
        "tax_number": "",
        "default_currency": "IQD",
        "currency_symbol": "د.ع",
        "timezone": "Asia/Baghdad",
        "default_language": "ar",
        "country_code": "+964",
        "default_city": "بغداد",
        "support_phone": "+9647844112111",
        "support_whatsapp": "+9647844112111",
        "support_email": "support@jeebli.iq",
        "hq_address_ar": "بغداد، العراق",
        "working_hours_ar": "يومياً من 08:00 صباحاً حتى 02:00 بعد منتصف الليل",
    },
    "server": {
        "public_api_url": "https://api.jeebli.duckdns.org",
        "websocket_url": "wss://api.jeebli.duckdns.org/ws",
        "admin_panel_url": "https://admin.jeebli.duckdns.org",
        "sms_provider": "console",
        "sms_sender_id": "JEEBLI",
        "maps_provider": "leaflet_satellite",
        "google_maps_api_key": "",
        "smtp_host": "",
        "smtp_port": 587,
        "smtp_from_email": "no-reply@jeebli.iq",
        "webhook_orders_url": "",
        "cors_origins_text": "https://jeebli.duckdns.org, https://admin.jeebli.duckdns.org, https://portal.jeebli.duckdns.org",
        "request_timeout_sec": 30,
    },
    "mobile_app": {
        "customer_android_version": "1.0.0",
        "customer_ios_version": "1.0.0",
        "rider_android_version": "1.0.0",
        "rider_ios_version": "1.0.0",
        "merchant_android_version": "1.0.0",
        "force_update_customer": False,
        "force_update_rider": False,
        "maintenance_mode": False,
        "maintenance_message_ar": "نعمل حالياً على تحديثات سريعة لتحسين الخدمة، سنعود خلال دقائق.",
        "allow_guest_browsing": True,
        "allow_cod_payment": True,
        "allow_wallet_payment": True,
        "allow_online_payment": False,
        "enable_private_rider_orders": True,
        "enable_non_partner_purchase": True,
        "enable_order_chat": True,
        "enable_live_tracking": True,
        "location_ping_interval_sec": 10,
        "otp_expiry_seconds": 300,
        "otp_max_attempts": 5,
        "play_store_customer_url": "",
        "app_store_customer_url": "",
        "play_store_rider_url": "",
    },
    "invoice": {
        "company_title_ar": "منصة جيبلي للتوصيل",
        "company_title_en": "JEEBLI DELIVERY",
        "logo_url": "",
        "invoice_prefix": "INV-JB-",
        "paper_size": "THERMAL_80MM",
        "accent_color": "#FFC700",
        "show_logo": True,
        "show_qr_code": True,
        "show_tax_number": True,
        "show_customer_address": True,
        "show_rider_info": True,
        "show_store_info": True,
        "show_payment_method": True,
        "show_delivery_breakdown": True,
        "tax_rate_percent": 0,
        "header_note_ar": "شكراً لاختياركم منصة جيبلي — توصيل سريع وآمن",
        "footer_note_ar": "للدعم والاستفسار تواصل معنا عبر واتساب أو تطبيق جيبلي",
        "terms_note_ar": "يرجى فحص الطلب عند الاستلام. هذه الفاتورة صادرة إلكترونياً من منصة جيبلي.",
    },
    "operations": {
        "default_delivery_fee_iqd": 3000,
        "min_order_amount_iqd": 5000,
        "max_cod_order_iqd": 250000,
        "default_commission_percent": 10,
        "auto_dispatch_enabled": True,
        "dispatch_radius_km": 8,
        "rider_accept_timeout_sec": 45,
        "merchant_accept_timeout_min": 10,
        "free_cancel_window_min": 3,
        "max_concurrent_rider_orders": 3,
        "auto_complete_after_hours": 24,
    },
    "backup": {
        "auto_backup_enabled": True,
        "frequency": "DAILY",
        "backup_time": "03:00",
        "day_of_week": 4,
        "day_of_month": 1,
        "retention_count": 14,
        "default_format": "json",
        "last_auto_backup_at": None,
        "last_auto_backup_status": None,
        "last_auto_backup_file": "",
        "last_auto_backup_error": "",
    },
    "live_chat": {
        "enabled": True,
        "show_topbar_button": True,
        "allow_customers": True,
        "allow_riders": True,
        "allow_restaurants": True,
        "allow_markets": True,
        "working_hours_enabled": False,
        "working_hours_start": "08:00",
        "working_hours_end": "23:59",
        "offline_auto_reply_ar": "شكراً لتواصلك مع دعم جيبلي. فريق الدردشة خارج أوقات العمل حالياً وسنرد عليك فور بدء الدوام.",
        "auto_welcome_enabled": True,
        "welcome_message_ar": "أهلاً بك في الدعم المباشر لمنصة جيبلي! اكتب استفسارك وسيرد عليك أحد موظفينا خلال لحظات.",
        "closing_message_ar": "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.",
        "allow_attachments": True,
        "allow_images_only": False,
        "allow_voice_messages": True,
        "max_voice_duration_sec": 120,
        "max_attachment_mb": 10,
        "max_message_length": 2000,
        "reuse_open_thread": True,
        "notify_user_on_admin_reply": True,
        "auto_assign_on_reply": True,
        "sla_first_response_minutes": 5,
        "auto_close_inactive_hours": 48,
        "allow_internal_notes": True,
        "allow_ticket_escalation": True,
        "page_title_ar": "مركز الدردشة المباشرة",
        "chat_accent_color": "#0D1B3E",
        "polling_interval_sec": 4,
        "sound_alerts_enabled": True,
        "show_user_context_by_default": True,
        "show_read_receipts": True,
        "canned_replies": [
            "أهلاً بك في دعم جيبلي، كيف يمكننا مساعدتك اليوم؟",
            "تم استلام ملاحظتك وجارٍ المتابعة مع القسم المختص فوراً.",
            "تم التحقق من الطلب وتحديث حالته، يرجى التحقق الآن.",
            "تم إرسال التوجيه للمندوب، سيصلك التحديث خلال دقائق.",
            "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.",
        ],
    },
}


def get_backups_dir() -> Path:
    raw = os.getenv("BACKUPS_DIR", "").strip() or getattr(settings, "BACKUPS_DIR", None)
    path = Path(raw) if raw else Path(settings.BASE_DIR) / "backups"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _detect_live_aws_server_urls() -> dict:
    """Derive live active URLs & CORS origins from running Django/AWS environment."""
    allowed = [
        str(h).strip()
        for h in getattr(settings, "ALLOWED_HOSTS", [])
        if str(h).strip() and str(h).strip() not in {"*", "localhost", "127.0.0.1", "testserver"}
    ]
    api_host = next((h for h in allowed if h.startswith("api.")), "")
    admin_host = next((h for h in allowed if h.startswith("admin.")), "")
    portal_host = next((h for h in allowed if h.startswith("portal.")), "")
    root_host = next(
        (h for h in allowed if not h.startswith(("api.", "admin.", "portal.", "www."))),
        "",
    )
    if not api_host and root_host:
        api_host = f"api.{root_host}"
    if not admin_host and root_host:
        admin_host = f"admin.{root_host}"
    if not portal_host and root_host:
        portal_host = f"portal.{root_host}"

    cors_list = [str(o).strip() for o in getattr(settings, "CORS_ALLOWED_ORIGINS", []) if str(o).strip()]
    return {
        "public_site_url": f"https://{root_host}" if root_host else "https://jeebli.duckdns.org",
        "public_api_url": f"https://{api_host}" if api_host else "https://api.jeebli.duckdns.org",
        "websocket_url": f"wss://{api_host}/ws" if api_host else "wss://api.jeebli.duckdns.org/ws",
        "admin_panel_url": f"https://{admin_host}" if admin_host else "https://admin.jeebli.duckdns.org",
        "portal_url": f"https://{portal_host}" if portal_host else "https://portal.jeebli.duckdns.org",
        "cors_origins": cors_list,
        "cors_origins_text": ", ".join(cors_list)
        if cors_list
        else "https://jeebli.duckdns.org, https://admin.jeebli.duckdns.org, https://portal.jeebli.duckdns.org",
        "allowed_hosts": allowed,
    }


def _read_linux_memory_info() -> dict | None:
    """Read host RAM/Swap usage from /proc/meminfo on Linux AWS EC2 instances."""
    meminfo_path = Path("/proc/meminfo")
    if not meminfo_path.is_file():
        return None
    try:
        vals: dict[str, int] = {}
        for line in meminfo_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            parts = line.split(":")
            if len(parts) != 2:
                continue
            key = parts[0].strip()
            num_str = parts[1].strip().split()[0]
            if num_str.isdigit():
                vals[key] = int(num_str)  # kB
        mem_total_kb = vals.get("MemTotal", 0)
        mem_avail_kb = vals.get("MemAvailable", vals.get("MemFree", 0))
        mem_used_kb = max(0, mem_total_kb - mem_avail_kb)
        swap_total_kb = vals.get("SwapTotal", 0)
        swap_free_kb = vals.get("SwapFree", 0)
        swap_used_kb = max(0, swap_total_kb - swap_free_kb)
        return {
            "mem_total_mb": round(mem_total_kb / 1024, 1),
            "mem_used_mb": round(mem_used_kb / 1024, 1),
            "mem_available_mb": round(mem_avail_kb / 1024, 1),
            "mem_used_percent": round((mem_used_kb / mem_total_kb) * 100, 1) if mem_total_kb else 0.0,
            "swap_total_mb": round(swap_total_kb / 1024, 1),
            "swap_used_mb": round(swap_used_kb / 1024, 1),
        }
    except Exception:
        return None


def _check_redis_cache() -> dict:
    backend_path = str(getattr(settings, "CACHES", {}).get("default", {}).get("BACKEND", ""))
    is_redis = "redis" in backend_path.lower()
    t0 = time.perf_counter()
    try:
        probe_key = f"jeebli:health:probe:{uuid.uuid4().hex[:8]}"
        cache.set(probe_key, "ok", timeout=10)
        val = cache.get(probe_key)
        cache.delete(probe_key)
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        if val == "ok":
            return {
                "backend": "redis" if is_redis else "locmem",
                "status": "ok",
                "latency_ms": latency_ms,
                "detail_ar": f"ذاكرة التخزين المؤقت ({'Redis' if is_redis else 'محلي'}) تعمل بكفاءة خلال {latency_ms} مللي ثانية.",
            }
        return {
            "backend": "redis" if is_redis else "locmem",
            "status": "warn",
            "latency_ms": latency_ms,
            "detail_ar": "تعذر التحقق من قراءة القيمة المخزنة مؤقتاً.",
        }
    except Exception as exc:
        return {
            "backend": "redis" if is_redis else "locmem",
            "status": "error",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "detail_ar": f"تعذر الاتصال بخدمة Redis/Cache: {exc}",
        }


def _get_scheduler_status() -> dict:
    """Inspect Celery Beat / Worker heartbeats stored in DB or cache."""
    now = timezone.now()
    wd = SystemSetting.objects.filter(key="dispatch_watchdog_heartbeat").first()
    wd_iso = None
    if wd and isinstance(wd.value_json, dict):
        wd_iso = wd.value_json.get("last_run_at") or wd.value_json.get("timestamp")
    if not wd_iso and wd:
        wd_iso = wd.updated_at.isoformat()

    bkp_hb = SystemSetting.objects.filter(key="backup_scheduler_heartbeat").first()
    bkp_hb_iso = None
    if bkp_hb and isinstance(bkp_hb.value_json, dict):
        bkp_hb_iso = bkp_hb.value_json.get("last_checked_at")
    if not bkp_hb_iso and bkp_hb:
        bkp_hb_iso = bkp_hb.updated_at.isoformat()

    is_healthy = False
    age_seconds = None
    if wd_iso:
        try:
            dt = datetime.fromisoformat(str(wd_iso).replace("Z", "+00:00"))
            age_seconds = int((now - dt).total_seconds())
            is_healthy = age_seconds <= 300
        except Exception:
            pass
    return {
        "status": "ok" if is_healthy else ("warn" if wd_iso else "unknown"),
        "dispatch_last_heartbeat_at": wd_iso,
        "backup_last_checked_at": bkp_hb_iso,
        "heartbeat_age_seconds": age_seconds,
        "detail_ar": (
            f"مجدول المهام (Celery Beat) نشط — آخر نبضة قبل {age_seconds} ثانية."
            if is_healthy and age_seconds is not None
            else (
                f"آخر نبضة للمجدول كانت قبل {age_seconds} ثانية."
                if age_seconds is not None
                else "بانتظار أول نبضة من مجدول المهام الخلفية (Celery Beat)."
            )
        ),
    }


def _parse_backup_time(raw: str | None) -> tuple[int, int]:
    text = str(raw or "03:00").strip()
    m = re.match(r"^(\d{1,2}):(\d{2})$", text)
    if not m:
        return 3, 0
    hh, mm = int(m.group(1)), int(m.group(2))
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        return 3, 0
    return hh, mm


def compute_next_backup_run(backup_cfg: dict, now_dt: datetime | None = None) -> str | None:
    """Compute the next scheduled automatic backup run ISO timestamp in Asia/Baghdad."""
    if not backup_cfg.get("auto_backup_enabled"):
        return None
    tz = ZoneInfo(getattr(settings, "TIME_ZONE", "Asia/Baghdad") or "Asia/Baghdad")
    now_local = (now_dt or timezone.now()).astimezone(tz)
    hh, mm = _parse_backup_time(backup_cfg.get("backup_time"))
    freq = str(backup_cfg.get("frequency") or "DAILY").upper()

    if freq == "DAILY":
        candidate = now_local.replace(hour=hh, minute=mm, second=0, microsecond=0)
        if candidate <= now_local:
            candidate += timedelta(days=1)
        return candidate.isoformat()

    if freq == "WEEKLY":
        target_dow = int(backup_cfg.get("day_of_week") if backup_cfg.get("day_of_week") is not None else 4)
        target_dow = max(0, min(6, target_dow))
        days_ahead = (target_dow - now_local.weekday()) % 7
        candidate = (now_local + timedelta(days=days_ahead)).replace(hour=hh, minute=mm, second=0, microsecond=0)
        if candidate <= now_local:
            candidate += timedelta(days=7)
        return candidate.isoformat()

    if freq == "MONTHLY":
        target_dom = int(backup_cfg.get("day_of_month") if backup_cfg.get("day_of_month") is not None else 1)
        target_dom = max(1, min(28, target_dom))
        candidate = now_local.replace(day=target_dom, hour=hh, minute=mm, second=0, microsecond=0)
        if candidate <= now_local:
            if candidate.month == 12:
                candidate = candidate.replace(year=candidate.year + 1, month=1, day=target_dom)
            else:
                candidate = candidate.replace(month=candidate.month + 1, day=target_dom)
        return candidate.isoformat()

    return None


def _current_scheduled_slot_start(backup_cfg: dict, now_local: datetime) -> datetime | None:
    """Return the most recent scheduled slot datetime <= now_local for DAILY / WEEKLY / MONTHLY."""
    hh, mm = _parse_backup_time(backup_cfg.get("backup_time"))
    freq = str(backup_cfg.get("frequency") or "DAILY").upper()

    if freq == "DAILY":
        slot = now_local.replace(hour=hh, minute=mm, second=0, microsecond=0)
        return slot if now_local >= slot else None

    if freq == "WEEKLY":
        target_dow = max(0, min(6, int(backup_cfg.get("day_of_week") if backup_cfg.get("day_of_week") is not None else 4)))
        if now_local.weekday() != target_dow:
            return None
        slot = now_local.replace(hour=hh, minute=mm, second=0, microsecond=0)
        return slot if now_local >= slot else None

    if freq == "MONTHLY":
        target_dom = max(1, min(28, int(backup_cfg.get("day_of_month") if backup_cfg.get("day_of_month") is not None else 1)))
        if now_local.day != target_dom:
            return None
        slot = now_local.replace(hour=hh, minute=mm, second=0, microsecond=0)
        return slot if now_local >= slot else None

    return None


def _deep_merge_config(defaults: dict, saved: dict | None) -> dict:
    merged = copy.deepcopy(defaults)
    if not isinstance(saved, dict):
        return merged
    for section_key, section_val in merged.items():
        if isinstance(saved.get(section_key), dict) and isinstance(section_val, dict):
            for k, v in saved[section_key].items():
                if k in section_val:
                    section_val[k] = v
    return merged


def _load_platform_config() -> tuple[dict, str | None]:
    setting = SystemSetting.objects.filter(key=PLATFORM_SETTINGS_KEY).first()
    raw = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
    config = _deep_merge_config(DEFAULT_PLATFORM_SYSTEM_SETTINGS, raw)

    # In AWS production, auto-replace stale localhost dev placeholders with live active AWS values
    live_urls = _detect_live_aws_server_urls()
    if getattr(settings, "APP_ENV", "development") == "production":
        srv = config["server"]
        if "localhost" in str(srv.get("cors_origins_text") or "") or "127.0.0.1" in str(srv.get("cors_origins_text") or ""):
            srv["cors_origins_text"] = live_urls["cors_origins_text"]
        if str(srv.get("public_api_url") or "").strip() in {"", "https://api.jeebli.iq"} and "duckdns.org" in live_urls["public_api_url"]:
            srv["public_api_url"] = live_urls["public_api_url"]
        if str(srv.get("websocket_url") or "").strip() in {"", "wss://api.jeebli.iq/ws"} and "duckdns.org" in live_urls["websocket_url"]:
            srv["websocket_url"] = live_urls["websocket_url"]
        if str(srv.get("admin_panel_url") or "").strip() in {"", "https://admin.jeebli.iq"} and "duckdns.org" in live_urls["admin_panel_url"]:
            srv["admin_panel_url"] = live_urls["admin_panel_url"]
        if str(config["general"].get("support_phone") or "").strip() == "+9647700000000":
            config["general"]["support_phone"] = "+9647844112111"
        if str(config["general"].get("support_whatsapp") or "").strip() == "+9647700000000":
            config["general"]["support_whatsapp"] = "+9647844112111"

    # Auto-fallback backup default_format to json on PostgreSQL
    if _get_sqlite_file_path() is None and config["backup"].get("default_format") == "sqlite":
        config["backup"]["default_format"] = "json"
    config["backup"]["next_scheduled_run_at"] = compute_next_backup_run(config["backup"])

    # Hydrate maps settings from google_maps_config so Live Map and General Settings stay aligned
    maps_setting = SystemSetting.objects.filter(key="google_maps_config").first()
    if maps_setting and isinstance(maps_setting.value_json, dict):
        m_val = maps_setting.value_json
        if m_val.get("provider") in {"google", "leaflet_satellite"}:
            config["server"]["maps_provider"] = m_val["provider"]
        if "google_api_key" in m_val and m_val.get("google_api_key"):
            config["server"]["google_maps_api_key"] = str(m_val["google_api_key"])
    elif getattr(settings, "MAPS_API_KEY", ""):
        config["server"]["google_maps_api_key"] = str(settings.MAPS_API_KEY)

    updated_at = setting.updated_at.isoformat() if setting else None
    return config, updated_at


def _to_int(val, default: int, minimum: int = 0, maximum: int | None = None, field_name: str = "") -> int:
    if val is None or val == "":
        return default
    try:
        parsed = int(val)
    except (TypeError, ValueError) as exc:
        raise ValidationError({field_name or "value": "يجب إدخال رقم صحيح."}) from exc
    if parsed < minimum:
        raise ValidationError({field_name or "value": f"القيمة يجب أن تكون {minimum} أو أكثر."})
    if maximum is not None and parsed > maximum:
        raise ValidationError({field_name or "value": f"القيمة يجب ألا تتجاوز {maximum}."})
    return parsed


def _to_float(val, default: float, minimum: float = 0.0, maximum: float | None = None, field_name: str = "") -> float:
    if val is None or val == "":
        return default
    try:
        parsed = float(val)
    except (TypeError, ValueError) as exc:
        raise ValidationError({field_name or "value": "يجب إدخال رقم صالح."}) from exc
    if parsed < minimum:
        raise ValidationError({field_name or "value": f"القيمة يجب أن تكون {minimum} أو أكثر."})
    if maximum is not None and parsed > maximum:
        raise ValidationError({field_name or "value": f"القيمة يجب ألا تتجاوز {maximum}."})
    return round(parsed, 2)


def _validate_and_normalize_config(merged: dict) -> dict:
    # Server checks
    srv = merged["server"]
    if srv["sms_provider"] not in {"console", "local_iraq_sms", "twilio", "whatsapp_otp"}:
        raise ValidationError({"sms_provider": "مزود رسائل OTP غير مدعوم."})
    if srv["maps_provider"] not in {"leaflet_satellite", "google"}:
        raise ValidationError({"maps_provider": "مزود الخرائط يجب أن يكون google أو leaflet_satellite."})
    srv["google_maps_api_key"] = str(srv.get("google_maps_api_key") or "").strip()
    if srv["maps_provider"] == "google" and not srv["google_maps_api_key"]:
        raise ValidationError({"google_maps_api_key": "يرجى إدخال مفتاح Google Maps API عند اختيار خرائط Google."})
    srv["smtp_port"] = _to_int(srv.get("smtp_port"), 587, 1, 65535, "smtp_port")
    srv["request_timeout_sec"] = _to_int(srv.get("request_timeout_sec"), 30, 5, 180, "request_timeout_sec")

    # Mobile App checks
    mob = merged["mobile_app"]
    mob["location_ping_interval_sec"] = _to_int(
        mob.get("location_ping_interval_sec"), 10, 3, 120, "location_ping_interval_sec"
    )
    mob["otp_expiry_seconds"] = _to_int(mob.get("otp_expiry_seconds"), 300, 60, 1800, "otp_expiry_seconds")
    mob["otp_max_attempts"] = _to_int(mob.get("otp_max_attempts"), 5, 1, 20, "otp_max_attempts")

    # Invoice checks
    inv = merged["invoice"]
    if inv["paper_size"] not in {"A4", "THERMAL_80MM", "THERMAL_58MM"}:
        raise ValidationError({"paper_size": "مقاس الفاتورة يجب أن يكون A4 أو THERMAL_80MM أو THERMAL_58MM."})
    accent = str(inv.get("accent_color") or "#FFC700").strip()
    if not re.match(r"^#[0-9A-Fa-f]{6}$", accent):
        accent = "#FFC700"
    inv["accent_color"] = accent.upper()
    inv["tax_rate_percent"] = _to_float(inv.get("tax_rate_percent"), 0, 0, 50, "tax_rate_percent")

    # Operations checks
    ops = merged["operations"]
    ops["default_delivery_fee_iqd"] = _to_int(
        ops.get("default_delivery_fee_iqd"), 3000, 0, 200000, "default_delivery_fee_iqd"
    )
    ops["min_order_amount_iqd"] = _to_int(ops.get("min_order_amount_iqd"), 5000, 0, 1000000, "min_order_amount_iqd")
    ops["max_cod_order_iqd"] = _to_int(ops.get("max_cod_order_iqd"), 250000, 0, 10000000, "max_cod_order_iqd")
    ops["default_commission_percent"] = _to_float(
        ops.get("default_commission_percent"), 10, 0, 100, "default_commission_percent"
    )
    ops["dispatch_radius_km"] = _to_int(ops.get("dispatch_radius_km"), 8, 1, 100, "dispatch_radius_km")
    ops["rider_accept_timeout_sec"] = _to_int(
        ops.get("rider_accept_timeout_sec"), 45, 10, 600, "rider_accept_timeout_sec"
    )
    ops["merchant_accept_timeout_min"] = _to_int(
        ops.get("merchant_accept_timeout_min"), 10, 1, 120, "merchant_accept_timeout_min"
    )
    ops["free_cancel_window_min"] = _to_int(ops.get("free_cancel_window_min"), 3, 0, 60, "free_cancel_window_min")
    ops["max_concurrent_rider_orders"] = _to_int(
        ops.get("max_concurrent_rider_orders"), 3, 1, 20, "max_concurrent_rider_orders"
    )
    ops["auto_complete_after_hours"] = _to_int(
        ops.get("auto_complete_after_hours"), 24, 1, 168, "auto_complete_after_hours"
    )

    # Backup policy checks
    bkp = merged["backup"]
    bkp["frequency"] = str(bkp.get("frequency") or "DAILY").strip().upper()
    if bkp["frequency"] not in {"DAILY", "WEEKLY", "MONTHLY"}:
        raise ValidationError({"frequency": "تكرار النسخ يجب أن يكون DAILY أو WEEKLY أو MONTHLY."})
    bkp["default_format"] = str(bkp.get("default_format") or "json").strip().lower()
    if bkp["default_format"] not in {"json", "sqlite"}:
        raise ValidationError({"default_format": "صيغة النسخ يجب أن تكون json أو sqlite."})
    if _get_sqlite_file_path() is None and bkp["default_format"] == "sqlite":
        bkp["default_format"] = "json"
    hh, mm = _parse_backup_time(bkp.get("backup_time"))
    bkp["backup_time"] = f"{hh:02d}:{mm:02d}"
    bkp["day_of_week"] = _to_int(bkp.get("day_of_week"), 4, 0, 6, "day_of_week")
    bkp["day_of_month"] = _to_int(bkp.get("day_of_month"), 1, 1, 28, "day_of_month")
    bkp["retention_count"] = _to_int(bkp.get("retention_count"), 14, 1, 100, "retention_count")
    bkp["next_scheduled_run_at"] = compute_next_backup_run(bkp)

    # Convert explicit booleans
    for bool_key in (
        "force_update_customer",
        "force_update_rider",
        "maintenance_mode",
        "allow_guest_browsing",
        "allow_cod_payment",
        "allow_wallet_payment",
        "allow_online_payment",
        "enable_private_rider_orders",
        "enable_non_partner_purchase",
        "enable_order_chat",
        "enable_live_tracking",
    ):
        mob[bool_key] = bool(mob.get(bool_key))

    for bool_key in (
        "show_logo",
        "show_qr_code",
        "show_tax_number",
        "show_customer_address",
        "show_rider_info",
        "show_store_info",
        "show_payment_method",
        "show_delivery_breakdown",
    ):
        inv[bool_key] = bool(inv.get(bool_key))

    ops["auto_dispatch_enabled"] = bool(ops.get("auto_dispatch_enabled"))
    bkp["auto_backup_enabled"] = bool(bkp.get("auto_backup_enabled"))

    # Live Chat checks
    lc = merged["live_chat"]
    for bool_key in (
        "enabled",
        "show_topbar_button",
        "allow_customers",
        "allow_riders",
        "allow_restaurants",
        "allow_markets",
        "working_hours_enabled",
        "auto_welcome_enabled",
        "allow_attachments",
        "allow_images_only",
        "allow_voice_messages",
        "reuse_open_thread",
        "notify_user_on_admin_reply",
        "auto_assign_on_reply",
        "allow_internal_notes",
        "allow_ticket_escalation",
        "sound_alerts_enabled",
        "show_user_context_by_default",
        "show_read_receipts",
    ):
        lc[bool_key] = bool(lc.get(bool_key))

    lc["max_attachment_mb"] = _to_int(lc.get("max_attachment_mb"), 10, 1, 50, "max_attachment_mb")
    lc["max_voice_duration_sec"] = _to_int(
        lc.get("max_voice_duration_sec"), 120, 10, 600, "max_voice_duration_sec"
    )
    lc["max_message_length"] = _to_int(lc.get("max_message_length"), 2000, 100, 10000, "max_message_length")
    lc["sla_first_response_minutes"] = _to_int(
        lc.get("sla_first_response_minutes"), 5, 1, 120, "sla_first_response_minutes"
    )
    lc["auto_close_inactive_hours"] = _to_int(
        lc.get("auto_close_inactive_hours"), 48, 1, 720, "auto_close_inactive_hours"
    )
    lc["polling_interval_sec"] = _to_int(lc.get("polling_interval_sec"), 4, 2, 60, "polling_interval_sec")

    lc_accent = str(lc.get("chat_accent_color") or "#0D1B3E").strip()
    if not re.match(r"^#[0-9A-Fa-f]{6}$", lc_accent):
        lc_accent = "#0D1B3E"
    lc["chat_accent_color"] = lc_accent.upper()

    lc["page_title_ar"] = str(lc.get("page_title_ar") or "مركز الدردشة المباشرة").strip()[:120]
    raw_canned = lc.get("canned_replies")
    if isinstance(raw_canned, list):
        lc["canned_replies"] = [str(x).strip()[:240] for x in raw_canned if str(x).strip()][:30]
    else:
        lc["canned_replies"] = list(DEFAULT_PLATFORM_SYSTEM_SETTINGS["live_chat"]["canned_replies"])

    return merged


def get_live_chat_config() -> dict:
    """Return validated merged live chat settings for runtime enforcement & UI consumption."""
    config, _ = _load_platform_config()
    return config["live_chat"]


def _save_platform_config(config: dict) -> SystemSetting:
    setting, _ = SystemSetting.objects.get_or_create(
        key=PLATFORM_SETTINGS_KEY,
        defaults={
            "is_public": False,
            "description": "الإعدادات الشاملة للمنصة (العامة، السيرفر، التطبيق، الفواتير، التشغيل، النسخ الاحتياطي)",
        },
    )
    setting.value_json = config
    setting.save(update_fields=["value_json", "updated_at"])
    return setting


def _get_sqlite_file_path() -> Path | None:
    if connection.vendor != "sqlite":
        return None
    db_name = str(connection.settings_dict.get("NAME") or "")
    if not db_name or db_name == ":memory:" or db_name.startswith("file::memory:"):
        return None
    p = Path(db_name)
    return p if p.is_file() else None


def _dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    total = 0
    for root, _, files in os.walk(path):
        for fname in files:
            try:
                total += (Path(root) / fname).stat().st_size
            except OSError:
                pass
    return total


def _read_backups_meta(backups_dir: Path) -> dict[str, dict]:
    meta_file = backups_dir / META_FILENAME
    if not meta_file.is_file():
        return {}
    try:
        data = json.loads(meta_file.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_backups_meta(backups_dir: Path, meta: dict[str, dict]) -> None:
    meta_file = backups_dir / META_FILENAME
    meta_file.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


def _list_backups_info(backups_dir: Path) -> list[dict]:
    meta = _read_backups_meta(backups_dir)
    items: list[dict] = []
    for entry in backups_dir.iterdir():
        if not entry.is_file() or entry.name.startswith("."):
            continue
        if not SAFE_BACKUP_NAME_RE.match(entry.name):
            continue
        stat = entry.stat()
        fmt = "sqlite" if entry.name.endswith(".sqlite3.gz") else "json"
        m = meta.get(entry.name) or {}
        created_at = m.get("created_at") or datetime.fromtimestamp(stat.st_mtime, tz=dt_timezone.utc).isoformat()
        items.append(
            {
                "filename": entry.name,
                "format": fmt,
                "size_bytes": stat.st_size,
                "created_at": created_at,
                "note": m.get("note", ""),
                "created_by": m.get("created_by", ""),
                "source": m.get("source", "manual"),
                "record_count": m.get("record_count"),
            }
        )
    items.sort(key=lambda x: x["created_at"], reverse=True)
    return items


def create_database_backup(
    *,
    req_format: str | None = None,
    note: str = "",
    actor_user=None,
    actor_name: str = "النظام",
    source: str = "manual",
    request=None,
) -> tuple[dict, int]:
    """Create a compressed JSON or SQLite backup snapshot atomically, enforce retention, and audit it."""
    config, _ = _load_platform_config()
    backups_dir = get_backups_dir()
    fmt = str(req_format or config["backup"].get("default_format") or "json").strip().lower()
    clean_note = str(note or "").strip()[:180]

    if fmt not in {"json", "sqlite"}:
        raise ValidationError({"format": "صيغة النسخة يجب أن تكون json أو sqlite."})

    stamp = timezone.now().strftime("%Y%m%d-%H%M%S")
    short_id = uuid.uuid4().hex[:4]
    prefix = "jeebli-auto" if source == "scheduled" else "jeebli-backup"
    record_count: int | None = None

    if fmt == "sqlite":
        sqlite_path = _get_sqlite_file_path()
        if not sqlite_path:
            raise ValidationError(
                {
                    "format": "النسخ الثنائي SQLite متاح فقط عند تشغيل قاعدة بيانات SQLite المحلية. استخدم صيغة JSON الشاملة."
                }
            )
        filename = f"{prefix}-{stamp}-{short_id}.sqlite3.gz"
        target = backups_dir / filename
        fd, tmp_sqlite_raw = tempfile.mkstemp(suffix=".sqlite3", dir=str(backups_dir))
        os.close(fd)
        tmp_sqlite = Path(tmp_sqlite_raw)
        tmp_gz = backups_dir / f".{filename}.tmp"
        try:
            src_conn = sqlite3.connect(str(sqlite_path))
            dst_conn = sqlite3.connect(str(tmp_sqlite))
            try:
                src_conn.backup(dst_conn)
            finally:
                dst_conn.close()
                src_conn.close()
            with open(tmp_sqlite, "rb") as f_in, gzip.open(tmp_gz, "wb", compresslevel=6) as f_out:
                shutil.copyfileobj(f_in, f_out)
            os.replace(tmp_gz, target)
        finally:
            tmp_sqlite.unlink(missing_ok=True)
            tmp_gz.unlink(missing_ok=True)
    else:
        filename = f"{prefix}-{stamp}-{short_id}.json.gz"
        target = backups_dir / filename
        buf = io.StringIO()
        call_command(
            "dumpdata",
            exclude=["contenttypes", "auth.permission", "sessions.session"],
            indent=None,
            stdout=buf,
        )
        raw_json = buf.getvalue()
        try:
            parsed = json.loads(raw_json)
            record_count = len(parsed) if isinstance(parsed, list) else None
        except Exception:
            record_count = None

        tmp_gz = backups_dir / f".{filename}.tmp"
        try:
            with gzip.open(tmp_gz, "wb", compresslevel=6) as f_out:
                f_out.write(raw_json.encode("utf-8"))
            os.replace(tmp_gz, target)
        finally:
            tmp_gz.unlink(missing_ok=True)

    created_at = timezone.now().isoformat()
    resolved_actor = (
        (getattr(actor_user, "full_name", "") or getattr(actor_user, "phone", ""))
        if actor_user is not None
        else actor_name
    )
    meta = _read_backups_meta(backups_dir)
    meta[filename] = {
        "note": clean_note,
        "created_by": resolved_actor or "النظام",
        "source": source,
        "format": fmt,
        "record_count": record_count,
        "created_at": created_at,
    }

    retention = int(config["backup"].get("retention_count") or 14)
    pruned_count = 0
    all_items = _list_backups_info(backups_dir)
    if len(all_items) > retention:
        for old_item in all_items[retention:]:
            old_name = old_item["filename"]
            if old_name == filename:
                continue
            (backups_dir / old_name).unlink(missing_ok=True)
            meta.pop(old_name, None)
            pruned_count += 1

    _write_backups_meta(backups_dir, meta)

    created_record = {
        "filename": filename,
        "format": fmt,
        "size_bytes": target.stat().st_size,
        "created_at": created_at,
        "note": clean_note,
        "created_by": meta[filename]["created_by"],
        "source": source,
        "record_count": record_count,
    }

    record_audit_log(
        actor=actor_user,
        action="DATABASE_BACKUP_AUTO_CREATED" if source == "scheduled" else "DATABASE_BACKUP_CREATED",
        entity_type="DatabaseBackup",
        entity_id=filename,
        after={
            "format": fmt,
            "source": source,
            "size_bytes": created_record["size_bytes"],
            "pruned_count": pruned_count,
        },
        request=request,
    )
    return created_record, pruned_count


def execute_scheduled_backup_if_due(*, force: bool = False, now_dt: datetime | None = None) -> dict:
    """Called periodically by Celery Beat to run DAILY / WEEKLY / MONTHLY automatic server backups."""
    now = now_dt or timezone.now()
    tz = ZoneInfo(getattr(settings, "TIME_ZONE", "Asia/Baghdad") or "Asia/Baghdad")
    now_local = now.astimezone(tz)

    # Record heartbeat so Admin Server tab knows backup scheduler is alive
    hb, _ = SystemSetting.objects.get_or_create(
        key="backup_scheduler_heartbeat",
        defaults={"is_public": False, "description": "نبضة مجدول النسخ الاحتياطي التلقائي"},
    )
    hb.value_json = {"last_checked_at": now.isoformat(), "timezone": str(tz)}
    hb.save(update_fields=["value_json", "updated_at"])

    config, _ = _load_platform_config()
    bkp = config["backup"]
    if not force and not bkp.get("auto_backup_enabled"):
        return {"ran": False, "reason": "auto_backup_disabled"}

    if not force:
        slot = _current_scheduled_slot_start(bkp, now_local)
        if slot is None:
            return {
                "ran": False,
                "reason": "not_due_yet",
                "next_scheduled_run_at": compute_next_backup_run(bkp, now),
            }
        last_iso = bkp.get("last_auto_backup_at")
        if last_iso:
            try:
                last_dt = datetime.fromisoformat(str(last_iso).replace("Z", "+00:00")).astimezone(tz)
                if last_dt >= slot:
                    return {
                        "ran": False,
                        "reason": "already_completed_for_slot",
                        "last_auto_backup_at": last_iso,
                    }
            except Exception:
                pass

    freq = str(bkp.get("frequency") or "DAILY").upper()
    freq_ar = {"DAILY": "يومي", "WEEKLY": "أسبوعي", "MONTHLY": "شهري"}.get(freq, freq)
    fmt = "json" if _get_sqlite_file_path() is None else str(bkp.get("default_format") or "json")

    try:
        record, pruned = create_database_backup(
            req_format=fmt,
            note=f"نسخة احتياطية تلقائية مجدولة ({freq_ar})",
            actor_user=None,
            actor_name="النسخ التلقائي على السيرفر (Celery Beat)",
            source="scheduled",
        )
        config["backup"]["last_auto_backup_at"] = record["created_at"]
        config["backup"]["last_auto_backup_status"] = "ok"
        config["backup"]["last_auto_backup_file"] = record["filename"]
        config["backup"]["last_auto_backup_error"] = ""
        config["backup"]["next_scheduled_run_at"] = compute_next_backup_run(config["backup"], now)
        _save_platform_config(config)
        return {
            "ran": True,
            "status": "ok",
            "filename": record["filename"],
            "size_bytes": record["size_bytes"],
            "pruned_count": pruned,
        }
    except Exception as exc:
        config["backup"]["last_auto_backup_at"] = now.isoformat()
        config["backup"]["last_auto_backup_status"] = "error"
        config["backup"]["last_auto_backup_error"] = str(exc)[:240]
        _save_platform_config(config)
        return {"ran": True, "status": "error", "error": str(exc)}


def _resolve_safe_backup_path(backups_dir: Path, filename: str) -> Path:
    clean = str(filename or "").strip()
    if not clean or clean.startswith(".") or not SAFE_BACKUP_NAME_RE.match(clean):
        raise ValidationError({"filename": "اسم ملف النسخة الاحتياطية غير صالح."})
    resolved_root = backups_dir.resolve()
    target = (resolved_root / clean).resolve()
    if target.parent != resolved_root:
        raise ValidationError({"filename": "مسار ملف غير مصرح به."})
    if not target.is_file():
        raise NotFound("ملف النسخة الاحتياطية غير موجود.")
    return target


class AdminSystemConfigView(APIView):
    """Read and update unified 6-section platform configuration."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.view", "settings.manage")]

    def get(self, request):
        config, updated_at = _load_platform_config()
        return api_success({**config, "updated_at": updated_at})

    def put(self, request):
        current, current_updated_at = _load_platform_config()
        payload = request.data if isinstance(request.data, dict) else {}
        expected_updated_at = str(
            payload.get("expected_updated_at") or payload.get("updated_at") or ""
        ).strip()
        if expected_updated_at and current_updated_at and expected_updated_at != current_updated_at:
            from rest_framework import status as drf_status
            from rest_framework.response import Response

            return Response(
                {
                    "success": False,
                    "error": {
                        "code": "CONFLICT",
                        "message": "تم تعديل الإعدادات من جلسة أخرى؛ يرجى تحديث الصفحة قبل الحفظ لتجنب الكتابة فوق تعديلات أحدث.",
                        "details": {"current_updated_at": current_updated_at},
                    },
                },
                status=drf_status.HTTP_409_CONFLICT,
            )
        # Enforce financial-lock: reject modifications to locked financial fields without explicit permission
        from apps.accounts.rbac import get_effective_permissions

        user_perms = get_effective_permissions(request.user)
        has_fin_perm = "settings.edit_financial" in user_perms
        if not has_fin_perm:
            locked_checks = [
                ("operations", "default_delivery_fee_iqd"),
                ("operations", "min_order_amount_iqd"),
                ("operations", "max_cod_order_iqd"),
                ("operations", "default_commission_percent"),
                ("invoice", "tax_rate_percent"),
            ]
            for sec, fld in locked_checks:
                inc_sec = payload.get(sec)
                if isinstance(inc_sec, dict) and fld in inc_sec:
                    old_val = current.get(sec, {}).get(fld)
                    new_val = inc_sec.get(fld)
                    if str(new_val) != str(old_val) and new_val is not None:
                        from rest_framework import status as drf_status
                        from rest_framework.response import Response

                        return Response(
                            {
                                "success": False,
                                "error": {
                                    "code": "FORBIDDEN",
                                    "message": "تعديل القيم المالية مقيّد بصلاحية مالية مخصصة ولا يُسمح بتعديله من هذه الشاشة.",
                                    "details": {"field": f"{sec}.{fld}"},
                                },
                            },
                            status=drf_status.HTTP_403_FORBIDDEN,
                        )

        updated = copy.deepcopy(current)

        for section_key in DEFAULT_PLATFORM_SYSTEM_SETTINGS:
            incoming = payload.get(section_key)
            if isinstance(incoming, dict):
                for k, v in incoming.items():
                    if k in updated[section_key]:
                        updated[section_key][k] = v

        # Protect read-only auto-backup telemetry fields from client overwrites
        if isinstance(payload.get("backup"), dict):
            for ro_field in ("last_auto_backup_at", "last_auto_backup_status", "last_auto_backup_file", "last_auto_backup_error"):
                updated["backup"][ro_field] = current["backup"].get(ro_field)

        updated = _validate_and_normalize_config(updated)
        setting = _save_platform_config(updated)

        # Keep google_maps_config synced when server section was sent
        if isinstance(payload.get("server"), dict):
            maps_setting, _ = SystemSetting.objects.get_or_create(
                key="google_maps_config",
                defaults={
                    "is_public": False,
                    "description": "إعدادات مزود الخرائط في لوحة الإدارة",
                },
            )
            maps_setting.value_json = {
                "provider": updated["server"]["maps_provider"],
                "google_api_key": updated["server"]["google_maps_api_key"],
            }
            maps_setting.save(update_fields=["value_json", "updated_at"])

        # Keep CMS maintenance mode synced if mobile_app was updated
        if isinstance(payload.get("mobile_app"), dict):
            cms_setting = SystemSetting.objects.filter(key="cms_platform_config").first()
            if cms_setting and isinstance(cms_setting.value_json, dict):
                cms_val = copy.deepcopy(cms_setting.value_json)
                ann = cms_val.get("announcement")
                if not isinstance(ann, dict):
                    ann = {}
                ann["maintenance_mode"] = updated["mobile_app"]["maintenance_mode"]
                ann["maintenance_message_ar"] = updated["mobile_app"]["maintenance_message_ar"]
                cms_val["announcement"] = ann
                cms_setting.value_json = cms_val
                cms_setting.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="PLATFORM_SYSTEM_CONFIG_UPDATED",
            entity_type="SystemSetting",
            entity_id=PLATFORM_SETTINGS_KEY,
            before=current,
            after=updated,
            request=request,
        )
        return api_success({**updated, "updated_at": setting.updated_at.isoformat()})


class AdminInvoiceLogoUploadView(APIView):
    """Upload custom invoice logo image into MEDIA_ROOT/branding."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.invoice")]
    parser_classes = [MultiPartParser, FormParser]

    ALLOWED_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
    MAX_BYTES = 5 * 1024 * 1024

    def post(self, request):
        uploaded = request.FILES.get("file") or request.FILES.get("logo")
        if not uploaded:
            raise ValidationError({"file": "يرجى إرفاق ملف الشعار."})
        ext = Path(uploaded.name or "").suffix.lower()
        if ext not in self.ALLOWED_EXTS:
            raise ValidationError({"file": "صيغة الشعار يجب أن تكون PNG أو JPG أو WEBP أو SVG."})
        if uploaded.size > self.MAX_BYTES:
            raise ValidationError({"file": "حجم الشعار يتجاوز الحد المسموح (5 ميغابايت)."})

        rel_path = default_storage.save(f"branding/invoice-logo-{uuid.uuid4().hex[:10]}{ext}", uploaded)
        logo_url = default_storage.url(rel_path)

        config, _ = _load_platform_config()
        config["invoice"]["logo_url"] = logo_url
        setting = _save_platform_config(config)

        record_audit_log(
            actor=request.user,
            action="INVOICE_LOGO_UPLOADED",
            entity_type="SystemSetting",
            entity_id=PLATFORM_SETTINGS_KEY,
            after={"logo_url": logo_url},
            request=request,
        )
        return api_success(
            {
                "logo_url": logo_url,
                "invoice": config["invoice"],
                "updated_at": setting.updated_at.isoformat(),
            }
        )


class AdminServerStatusView(APIView):
    """Live server runtime, database latency/size, disk capacity, core entity counts & security posture."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.server")]

    def get(self, request):
        config, _ = _load_platform_config()

        t0 = time.perf_counter()
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)

        sqlite_file = _get_sqlite_file_path()
        db_size_bytes = 0
        if sqlite_file:
            db_size_bytes = sqlite_file.stat().st_size
        elif connection.vendor == "postgresql":
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_database_size(current_database())")
                    row = cursor.fetchone()
                    db_size_bytes = int(row[0] or 0) if row else 0
            except Exception:
                db_size_bytes = 0

        disk_path = Path(settings.BASE_DIR)
        usage = shutil.disk_usage(disk_path)
        disk_total_gb = round(usage.total / (1024**3), 2)
        disk_used_gb = round(usage.used / (1024**3), 2)
        disk_free_gb = round(usage.free / (1024**3), 2)
        disk_used_percent = round((usage.used / usage.total) * 100, 1) if usage.total else 0.0

        media_root = Path(settings.MEDIA_ROOT)
        media_size_bytes = _dir_size_bytes(media_root)

        backups_dir = get_backups_dir()
        backups = _list_backups_info(backups_dir)
        backups_size_bytes = sum(int(b["size_bytes"]) for b in backups)
        last_backup_at = backups[0]["created_at"] if backups else None

        jwt_conf = getattr(settings, "SIMPLE_JWT", {})
        access_td = jwt_conf.get("ACCESS_TOKEN_LIFETIME")
        refresh_td = jwt_conf.get("REFRESH_TOKEN_LIFETIME")

        live_urls = _detect_live_aws_server_urls()
        cache_info = _check_redis_cache()
        scheduler_info = _get_scheduler_status()
        memory_info = _read_linux_memory_info()
        app_env = getattr(settings, "APP_ENV", "development")

        return api_success(
            {
                "runtime": {
                    "python_version": sys.version.split()[0],
                    "django_version": django.get_version(),
                    "os_platform": f"{platform.system()} {platform.release()}",
                    "hostname": socket.gethostname(),
                    "app_env": app_env,
                    "debug": bool(getattr(settings, "DEBUG", False)),
                    "timezone": getattr(settings, "TIME_ZONE", "Asia/Baghdad"),
                    "currency": getattr(settings, "DEFAULT_CURRENCY", "IQD"),
                    "server_time_iso": timezone.now().isoformat(),
                },
                "cloud": {
                    "provider": "AWS EC2" if app_env == "production" else "Local / Dev",
                    "instance_name": os.getenv("AWS_INSTANCE_NAME", "jeebli-prod" if app_env == "production" else socket.gethostname()),
                    "region": os.getenv("AWS_REGION", "eu-north-1" if app_env == "production" else "local"),
                    "instance_type": os.getenv("AWS_INSTANCE_TYPE", "t3.small" if app_env == "production" else "dev"),
                    "public_ip": os.getenv("AWS_PUBLIC_IP", "13.63.29.131" if app_env == "production" else "127.0.0.1"),
                    "https_enforced": bool(getattr(settings, "SECURE_HSTS_SECONDS", 0) > 0 or app_env == "production"),
                    "hsts_seconds": int(getattr(settings, "SECURE_HSTS_SECONDS", 0)),
                    "mfa_required": bool(getattr(settings, "ADMIN_MFA_REQUIRED", False)),
                    "allowed_hosts": live_urls["allowed_hosts"],
                    "cors_allowed_origins": live_urls["cors_origins"],
                    "active_urls": {
                        "public_site": live_urls["public_site_url"],
                        "api": live_urls["public_api_url"],
                        "websocket": live_urls["websocket_url"],
                        "admin": live_urls["admin_panel_url"],
                        "portal": live_urls["portal_url"],
                    },
                },
                "memory": memory_info,
                "cache": cache_info,
                "scheduler": scheduler_info,
                "database": {
                    "engine": str(connection.settings_dict.get("ENGINE", "")),
                    "vendor": connection.vendor,
                    "status": "healthy",
                    "latency_ms": db_latency_ms,
                    "size_bytes": db_size_bytes,
                    "sqlite_backup_supported": sqlite_file is not None,
                },
                "storage": {
                    "disk_total_gb": disk_total_gb,
                    "disk_used_gb": disk_used_gb,
                    "disk_free_gb": disk_free_gb,
                    "disk_used_percent": disk_used_percent,
                    "media_size_bytes": media_size_bytes,
                    "backups_count": len(backups),
                    "backups_size_bytes": backups_size_bytes,
                    "last_backup_at": last_backup_at,
                    "backups_dir": str(backups_dir),
                },
                "counts": {
                    "users": User.objects.count(),
                    "orders": Order.objects.count(),
                    "stores": MerchantStore.objects.count(),
                    "riders": RiderProfile.objects.count(),
                    "wallets": Wallet.objects.count(),
                    "audit_logs": AdminAuditLog.objects.count(),
                    "active_sessions": UserSession.objects.filter(
                        revoked_at__isnull=True, expires_at__gt=timezone.now()
                    ).count(),
                },
                "security": {
                    "jwt_access_minutes": int(access_td.total_seconds() // 60) if access_td else 30,
                    "jwt_refresh_days": int(refresh_td.days) if refresh_td else 14,
                    "otp_expiry_seconds": int(
                        config["mobile_app"].get("otp_expiry_seconds")
                        or getattr(settings, "OTP_EXPIRY_SECONDS", 300)
                    ),
                    "otp_max_attempts": int(
                        config["mobile_app"].get("otp_max_attempts")
                        or getattr(settings, "OTP_MAX_ATTEMPTS", 5)
                    ),
                    "sms_provider": config["server"].get("sms_provider", "console"),
                    "maps_provider": config["server"].get("maps_provider", "leaflet_satellite"),
                    "has_google_maps_key": bool(config["server"].get("google_maps_api_key")),
                    "admin_mfa_required": bool(getattr(settings, "ADMIN_MFA_REQUIRED", False)),
                },
            }
        )


class AdminConnectionTestView(APIView):
    """Run live non-destructive health diagnostics across DB, Redis, Celery, storage, maps, SMS & URLs."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.server")]

    def _check_dir_rw(self, path: Path) -> tuple[bool, float, str]:
        t0 = time.perf_counter()
        try:
            path.mkdir(parents=True, exist_ok=True)
            probe = path / f".probe-{uuid.uuid4().hex[:8]}.tmp"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return True, round((time.perf_counter() - t0) * 1000, 2), str(path)
        except Exception as exc:
            return False, round((time.perf_counter() - t0) * 1000, 2), str(exc)

    def post(self, request):
        config, _ = _load_platform_config()
        checks: list[dict] = []

        # 1. Database latency check
        t0 = time.perf_counter()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ms = round((time.perf_counter() - t0) * 1000, 2)
            checks.append(
                {
                    "key": "database",
                    "label_ar": "اتصال قاعدة البيانات",
                    "status": "ok" if db_ms < 200 else "warn",
                    "latency_ms": db_ms,
                    "detail_ar": f"الاستجابة ناجحة عبر محرك {connection.vendor} خلال {db_ms} مللي ثانية.",
                }
            )
        except Exception as exc:
            checks.append(
                {
                    "key": "database",
                    "label_ar": "اتصال قاعدة البيانات",
                    "status": "error",
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                    "detail_ar": f"تعذر الاتصال بقاعدة البيانات: {exc}",
                }
            )

        # 1b. Redis Cache check
        redis_check = _check_redis_cache()
        checks.append(
            {
                "key": "redis_cache",
                "label_ar": "خدمة التخزين المؤقت (Redis)",
                "status": redis_check["status"],
                "latency_ms": redis_check["latency_ms"],
                "detail_ar": redis_check["detail_ar"],
            }
        )

        # 1c. Celery Beat / Background Scheduler check
        sched_check = _get_scheduler_status()
        checks.append(
            {
                "key": "celery_scheduler",
                "label_ar": "مجدول المهام الخلفية والنسخ التلقائي (Celery Beat)",
                "status": "ok" if sched_check["status"] == "ok" else "warn",
                "latency_ms": 0.1,
                "detail_ar": sched_check["detail_ar"],
            }
        )

        # 2. Media directory check
        media_ok, media_ms, media_detail = self._check_dir_rw(Path(settings.MEDIA_ROOT))
        checks.append(
            {
                "key": "media_storage",
                "label_ar": "مجلد الوسائط والملفات المرفوعة",
                "status": "ok" if media_ok else "error",
                "latency_ms": media_ms,
                "detail_ar": f"صالح للقراءة والكتابة ({media_detail})." if media_ok else f"خطأ: {media_detail}",
            }
        )

        # 3. Backups directory check
        bkp_ok, bkp_ms, bkp_detail = self._check_dir_rw(get_backups_dir())
        checks.append(
            {
                "key": "backup_storage",
                "label_ar": "مجلد النسخ الاحتياطي الآمن",
                "status": "ok" if bkp_ok else "error",
                "latency_ms": bkp_ms,
                "detail_ar": f"جاهز لحفظ واستخراج النسخ ({bkp_detail})." if bkp_ok else f"خطأ: {bkp_detail}",
            }
        )

        # 4. Maps configuration
        maps_provider = config["server"].get("maps_provider", "leaflet_satellite")
        has_maps_key = bool(config["server"].get("google_maps_api_key"))
        if maps_provider == "google" and not has_maps_key:
            maps_status = "error"
            maps_detail = "تم اختيار خرائط Google بدون إدخال مفتاح API."
        elif maps_provider == "google":
            maps_status = "ok"
            maps_detail = "مفعّل على Google Maps API مع مفتاح مهيأ."
        else:
            maps_status = "ok"
            maps_detail = "يعمل عبر صور الأقمار الصناعية والبحث المدمج (Leaflet + Satellite)."
        checks.append(
            {
                "key": "maps_service",
                "label_ar": "خدمة الخرائط والموقع الجغرافي",
                "status": maps_status,
                "latency_ms": 0.1,
                "detail_ar": maps_detail,
            }
        )

        # 5. SMS OTP Gateway
        sms_provider = config["server"].get("sms_provider", "console")
        if sms_provider == "console":
            sms_status = "ok" if getattr(settings, "APP_ENV", "development") == "production" else "warn"
            sms_detail = (
                "وضع التجربة المغلقة على AWS (الدخول بكلمة مرور + MFA للمديرين، وOTP محلي للتجربة)."
                if getattr(settings, "APP_ENV", "development") == "production"
                else "يعمل حالياً على وضع التطوير المحلي (Console OTP)."
            )
        else:
            sms_status = "ok"
            sms_detail = f"مهيأ لإرسال رموز التحقق عبر بوابة ({sms_provider})."
        checks.append(
            {
                "key": "sms_otp_gateway",
                "label_ar": "بوابة رسائل التحقق (SMS / OTP)",
                "status": sms_status,
                "latency_ms": 0.1,
                "detail_ar": sms_detail,
            }
        )

        # 6. Public URLs syntax
        api_url = str(config["server"].get("public_api_url") or "").strip()
        ws_url = str(config["server"].get("websocket_url") or "").strip()
        urls_ok = api_url.startswith(("https://", "http://")) and ws_url.startswith(("wss://", "ws://"))
        checks.append(
            {
                "key": "api_url_syntax",
                "label_ar": "عناوين API و WebSocket",
                "status": "ok" if urls_ok else "warn",
                "latency_ms": 0.1,
                "detail_ar": (
                    f"الصيغة صالحة: {api_url} | {ws_url}"
                    if urls_ok
                    else "يرجى التأكد من صيغة رابط API و WebSocket (https:// و wss://)."
                ),
            }
        )

        statuses = {c["status"] for c in checks}
        overall = "error" if "error" in statuses else ("warn" if "warn" in statuses else "ok")
        return api_success(
            {
                "overall_status": overall,
                "checked_at": timezone.now().isoformat(),
                "checks": checks,
            }
        )


class AdminBackupsListCreateView(APIView):
    """List existing backups and create a real compressed JSON or SQLite snapshot."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.backups")]

    def get(self, request):
        config, _ = _load_platform_config()
        backups_dir = get_backups_dir()
        backups = _list_backups_info(backups_dir)
        return api_success(
            {
                "backups": backups,
                "sqlite_supported": _get_sqlite_file_path() is not None,
                "backup_config": config["backup"],
            }
        )

    def post(self, request):
        req_format = str(request.data.get("format") or "").strip().lower() or None
        note = str(request.data.get("note") or "").strip()[:180]
        created_record, pruned_count = create_database_backup(
            req_format=req_format,
            note=note,
            actor_user=request.user,
            source="manual",
            request=request,
        )
        return api_success(
            {
                "backup": created_record,
                "pruned_count": pruned_count,
            },
            status_code=201,
        )


class AdminBackupDownloadView(APIView):
    """Authenticated download of a backup archive with strict path validation."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.backups")]

    def get(self, request, filename: str):
        backups_dir = get_backups_dir()
        target = _resolve_safe_backup_path(backups_dir, filename)
        return FileResponse(
            open(target, "rb"),
            as_attachment=True,
            filename=target.name,
            content_type="application/gzip",
        )


class AdminBackupDeleteView(APIView):
    """Delete an existing backup archive with strict path validation."""

    permission_classes = [IsAuthenticated, require_admin_permission("settings.backups")]

    def delete(self, request, filename: str):
        backups_dir = get_backups_dir()
        target = _resolve_safe_backup_path(backups_dir, filename)
        target.unlink(missing_ok=True)
        meta = _read_backups_meta(backups_dir)
        meta.pop(target.name, None)
        _write_backups_meta(backups_dir, meta)

        record_audit_log(
            actor=request.user,
            action="DATABASE_BACKUP_DELETED",
            entity_type="DatabaseBackup",
            entity_id=target.name,
            request=request,
        )
        return api_success({"deleted": True, "filename": target.name})


class PublicMobileConfigView(APIView):
    """Public bootstrap configuration for Customer, Rider & Merchant mobile apps (unified source of truth, no secrets)."""

    permission_classes = [AllowAny]

    def get(self, request):
        from apps.support.customer_app_views import build_unified_public_settings

        config, updated_at = _load_platform_config()
        inv = config["invoice"]
        lc = config["live_chat"]
        unified = build_unified_public_settings(request)

        return api_success(
            {
                "source_of_truth": unified["source_of_truth"],
                "platform": unified["platform"],
                "mobile_app": unified["app_versions"],
                "app_versions": unified["app_versions"],
                "operations_public": unified["operations_public"],
                "otp": unified["otp"],
                "feature_flags": unified["feature_flags"],
                "support": unified["support"],
                "invoice_public": {
                    "company_title_ar": inv["company_title_ar"],
                    "company_title_en": inv["company_title_en"],
                    "logo_url": inv["logo_url"],
                    "invoice_prefix": inv["invoice_prefix"],
                    "paper_size": inv["paper_size"],
                    "accent_color": inv["accent_color"],
                    "show_qr_code": inv["show_qr_code"],
                    "tax_rate_percent": inv["tax_rate_percent"],
                    "footer_note_ar": inv["footer_note_ar"],
                },
                "live_chat_public": {
                    "enabled": False,
                    "order_chat_enabled": True,
                    "allow_customers": lc["allow_customers"],
                    "allow_riders": lc["allow_riders"],
                    "allow_restaurants": lc["allow_restaurants"],
                    "allow_markets": lc["allow_markets"],
                    "working_hours_enabled": lc["working_hours_enabled"],
                    "working_hours_start": lc["working_hours_start"],
                    "working_hours_end": lc["working_hours_end"],
                    "welcome_message_ar": lc["welcome_message_ar"],
                    "offline_auto_reply_ar": lc["offline_auto_reply_ar"],
                },
                "updated_at": unified["updated_at"] or updated_at,
            }
        )
