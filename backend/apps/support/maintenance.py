"""System-wide JEEBLI Maintenance Mode engine, HTTP 503 SEO gate, schedule evaluator, and Admin API."""

from __future__ import annotations

import copy
import html
from datetime import datetime
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from django.core.cache import cache
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import AdminAuditLog
from apps.accounts.permissions import require_admin_permission
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.orders.models import Order
from apps.support.models import SystemSetting

MAINTENANCE_SETTING_KEY = "system_maintenance_mode"
MAINTENANCE_CACHE_KEY = "jeebli:system:maintenance:v1"
BAGHDAD_TZ = ZoneInfo("Asia/Baghdad")

ACTIVE_ORDER_STATUSES = [
    Order.Status.CREATED,
    Order.Status.PENDING_MERCHANT,
    Order.Status.MERCHANT_ACCEPTED,
    Order.Status.PREPARING,
    Order.Status.READY_FOR_PICKUP,
    Order.Status.SEARCHING_RIDER,
    Order.Status.RIDER_ASSIGNED,
    Order.Status.EN_ROUTE_TO_PICKUP,
    Order.Status.ARRIVED_AT_PICKUP,
    Order.Status.PICKED_UP,
    Order.Status.EN_ROUTE_TO_CUSTOMER,
]


def default_maintenance_config() -> dict:
    """Default honest, branded Arabic RTL configuration for global maintenance mode."""
    return {
        "enabled": False,
        "title": "نطوّر تجربتكم الآن",
        "message": (
            "نظام جيبلي قيد الصيانة مؤقتاً لإجراء تحسينات تليق بكم. "
            "نعود إليكم قريباً بتجربة أسرع وأجمل. شكراً لصبركم وثقتكم بنا."
        ),
        "image_url": "/jeebli-bike.png",
        "logo_url": "/jeebli-logo.png",
        "show_eta": False,
        "show_countdown": False,
        "eta_iso": "",
        "schedule_enabled": False,
        "schedule_start_iso": "",
        "schedule_end_iso": "",
        "auto_disable_on_end": True,
        "contact_whatsapp": "",
        "contact_email": "",
        "contact_button_label": "تواصل مع الدعم",
        "social_links": {
            "instagram": "",
            "facebook": "",
            "telegram": "",
            "tiktok": "",
        },
        "retry_after_seconds": 1800,
    }


def _safe_url(value: str, field: str) -> str:
    s = str(value or "").strip()
    if not s:
        return ""
    if s.startswith("/") and not s.startswith("//"):
        return s
    parsed = urlparse(s)
    if parsed.scheme in ("https", "http") and parsed.netloc:
        return s
    raise ValidationError({field: f"الرابط غير صالح أو غير آمن في الحقل ({field})."})


def _parse_baghdad_iso(raw: str) -> datetime | None:
    s = str(raw or "").strip()
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=BAGHDAD_TZ)
        return dt.astimezone(BAGHDAD_TZ)
    except ValueError:
        return None


def _normalize_iso_or_raise(raw: str, field: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return ""
    parsed = _parse_baghdad_iso(s)
    if parsed is None:
        raise ValidationError({field: "صيغة التاريخ والوقت غير صالحة (استخدم ISO بتوقيت Asia/Baghdad)."})
    return parsed.isoformat()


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


def validate_maintenance_config(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise ValidationError({"config": "بيانات إعدادات الصيانة غير صالحة."})
    cfg = _deep_merge(default_maintenance_config(), raw)
    cfg["enabled"] = bool(cfg.get("enabled", False))
    cfg["title"] = str(cfg.get("title") or "").strip()[:160] or default_maintenance_config()["title"]
    cfg["message"] = str(cfg.get("message") or "").strip()[:1500] or default_maintenance_config()["message"]
    cfg["image_url"] = _safe_url(cfg.get("image_url", "/jeebli-bike.png"), "image_url") or "/jeebli-bike.png"
    cfg["logo_url"] = _safe_url(cfg.get("logo_url", "/jeebli-logo.png"), "logo_url") or "/jeebli-logo.png"
    cfg["show_eta"] = bool(cfg.get("show_eta", False))
    cfg["show_countdown"] = bool(cfg.get("show_countdown", False))
    cfg["eta_iso"] = _normalize_iso_or_raise(cfg.get("eta_iso", ""), "eta_iso")
    cfg["schedule_enabled"] = bool(cfg.get("schedule_enabled", False))
    cfg["schedule_start_iso"] = _normalize_iso_or_raise(cfg.get("schedule_start_iso", ""), "schedule_start_iso")
    cfg["schedule_end_iso"] = _normalize_iso_or_raise(cfg.get("schedule_end_iso", ""), "schedule_end_iso")
    cfg["auto_disable_on_end"] = bool(cfg.get("auto_disable_on_end", True))

    if cfg["schedule_enabled"]:
        s_dt = _parse_baghdad_iso(cfg["schedule_start_iso"])
        e_dt = _parse_baghdad_iso(cfg["schedule_end_iso"])
        if s_dt is None or e_dt is None:
            raise ValidationError({"schedule": "عند تفعيل الجدولة يجب تحديد وقت بدء وانتهاء الصيانة بتوقيت بغداد."})
        if e_dt <= s_dt:
            raise ValidationError({"schedule_end_iso": "وقت انتهاء الصيانة يجب أن يكون بعد وقت البدء."})

    cfg["contact_whatsapp"] = str(cfg.get("contact_whatsapp") or "").strip()[:40]
    cfg["contact_email"] = str(cfg.get("contact_email") or "").strip()[:160]
    cfg["contact_button_label"] = str(cfg.get("contact_button_label") or "تواصل مع الدعم").strip()[:60]

    social = cfg.get("social_links") if isinstance(cfg.get("social_links"), dict) else {}
    cleaned_social = {}
    for k in ("instagram", "facebook", "telegram", "tiktok"):
        cleaned_social[k] = _safe_url(social.get(k, ""), f"social_links.{k}")
    cfg["social_links"] = cleaned_social

    try:
        retry_s = int(cfg.get("retry_after_seconds", 1800))
    except (TypeError, ValueError):
        retry_s = 1800
    cfg["retry_after_seconds"] = max(60, min(retry_s, 86400))
    return cfg


def get_active_orders_count() -> int:
    return Order.objects.filter(status__in=ACTIVE_ORDER_STATUSES).count()


def load_raw_maintenance_config() -> dict:
    cached = cache.get(MAINTENANCE_CACHE_KEY)
    if isinstance(cached, dict):
        return copy.deepcopy(cached)
    obj = SystemSetting.objects.filter(key=MAINTENANCE_SETTING_KEY).first()
    cfg = _deep_merge(
        default_maintenance_config(),
        obj.value_json if (obj and isinstance(obj.value_json, dict)) else {},
    )
    cache.set(MAINTENANCE_CACHE_KEY, cfg, timeout=60)
    return copy.deepcopy(cfg)


def save_raw_maintenance_config(cfg: dict) -> None:
    SystemSetting.objects.update_or_create(
        key=MAINTENANCE_SETTING_KEY,
        defaults={
            "value_json": cfg,
            "description": "Single source of truth for global JEEBLI system maintenance mode",
            "is_public": True,
        },
    )
    cache.set(MAINTENANCE_CACHE_KEY, copy.deepcopy(cfg), timeout=60)
    # Also invalidate public landing cache so it stays 100% in sync immediately
    cache.delete("jeebli:landing:published:v1")


def get_effective_maintenance_state() -> dict:
    """Evaluate active maintenance state (manual toggle + Asia/Baghdad schedule + auto-disable)."""
    cfg = load_raw_maintenance_config()
    now_bgd = timezone.now().astimezone(BAGHDAD_TZ)

    is_active = bool(cfg.get("enabled", False))
    schedule_active = False
    schedule_start = _parse_baghdad_iso(cfg.get("schedule_start_iso", ""))
    schedule_end = _parse_baghdad_iso(cfg.get("schedule_end_iso", ""))

    if cfg.get("schedule_enabled") and schedule_start and schedule_end:
        if now_bgd >= schedule_end:
            if cfg.get("auto_disable_on_end", True) and (cfg.get("enabled") or cfg.get("schedule_enabled")):
                cfg["enabled"] = False
                cfg["schedule_enabled"] = False
                save_raw_maintenance_config(cfg)
                try:
                    record_audit_log(
                        actor=None,
                        action="MAINTENANCE_AUTO_DISABLED",
                        entity_type="SystemMaintenance",
                        entity_id=MAINTENANCE_SETTING_KEY,
                        after={"auto_disabled_at": now_bgd.isoformat()},
                    )
                except Exception:
                    pass
                is_active = False
        elif schedule_start <= now_bgd < schedule_end:
            is_active = True
            schedule_active = True

    # Effective return ETA & Retry-After header
    eta_iso = cfg.get("eta_iso", "")
    if not eta_iso and schedule_active and schedule_end:
        eta_iso = schedule_end.isoformat()

    retry_after = int(cfg.get("retry_after_seconds", 1800) or 1800)
    target_dt = _parse_baghdad_iso(eta_iso) or (schedule_end if schedule_active else None)
    if target_dt and target_dt > now_bgd:
        remaining = int((target_dt - now_bgd).total_seconds())
        retry_after = max(60, min(remaining, 86400))

    return {
        "is_active": is_active,
        "schedule_active": schedule_active,
        "retry_after_seconds": retry_after,
        "effective_eta_iso": eta_iso,
        "timezone": "Asia/Baghdad",
        "server_time_iso": now_bgd.isoformat(),
        "config": cfg,
    }


def build_public_maintenance_payload(state: dict | None = None) -> dict:
    """Public-safe payload consumed by Landing, Contact, Restaurant Portal, Customer & Rider apps."""
    st = state or get_effective_maintenance_state()
    cfg = st["config"]
    social = {
        k: v
        for k, v in (cfg.get("social_links") or {}).items()
        if isinstance(v, str) and v.strip()
    }
    return {
        "active": bool(st["is_active"]),
        "title": cfg["title"],
        "message": cfg["message"],
        "image_url": cfg["image_url"],
        "logo_url": cfg["logo_url"],
        "show_eta": bool(cfg.get("show_eta") and st["effective_eta_iso"]),
        "show_countdown": bool(cfg.get("show_countdown") and st["effective_eta_iso"]),
        "eta_iso": st["effective_eta_iso"] if (cfg.get("show_eta") or cfg.get("show_countdown")) else "",
        "retry_after_seconds": st["retry_after_seconds"],
        "contact_whatsapp": cfg.get("contact_whatsapp", ""),
        "contact_email": cfg.get("contact_email", ""),
        "contact_button_label": cfg.get("contact_button_label", "تواصل مع الدعم"),
        "social_links": social,
        "timezone": "Asia/Baghdad",
    }


def render_maintenance_html(payload: dict) -> str:
    """Standalone responsive RTL JEEBLI Maintenance HTML served with HTTP 503 + Retry-After + noindex."""
    title = html.escape(str(payload.get("title") or "نطوّر تجربتكم الآن"))
    message = html.escape(str(payload.get("message") or ""))
    logo_url = html.escape(str(payload.get("logo_url") or "/jeebli-logo.png"))
    image_url = html.escape(str(payload.get("image_url") or "/jeebli-bike.png"))
    eta_iso = html.escape(str(payload.get("eta_iso") or ""))
    show_eta = bool(payload.get("show_eta") and eta_iso)
    show_cd = bool(payload.get("show_countdown") and eta_iso)
    wa = str(payload.get("contact_whatsapp") or "").strip()
    email = str(payload.get("contact_email") or "").strip()
    btn_label = html.escape(str(payload.get("contact_button_label") or "تواصل مع الدعم"))
    social = payload.get("social_links") or {}

    contact_btns = []
    if wa:
        wa_digits = "".join(ch for ch in wa if ch.isdigit())
        if wa_digits:
            contact_btns.append(
                f'<a class="btn-primary" href="https://wa.me/{wa_digits}" target="_blank" rel="noopener noreferrer">{btn_label} (واتساب)</a>'
            )
    if email:
        safe_email = html.escape(email)
        contact_btns.append(
            f'<a class="btn-outline" href="mailto:{safe_email}">مراسلة الدعم ({safe_email})</a>'
        )
    contacts_html = (
        f'<div class="actions">{"".join(contact_btns)}</div>' if contact_btns else ""
    )

    social_labels = {
        "instagram": "إنستغرام",
        "facebook": "فيسبوك",
        "telegram": "تيليغرام",
        "tiktok": "تيك توك",
    }
    social_links_html = ""
    if social:
        items = [
            f'<a class="social-pill" href="{html.escape(url)}" target="_blank" rel="noopener noreferrer">{social_labels.get(k, k)}</a>'
            for k, url in social.items()
            if url
        ]
        if items:
            social_links_html = f'<div class="socials">{"".join(items)}</div>'

    eta_block = ""
    if show_eta or show_cd:
        eta_block = (
            '<div class="eta-box" id="jb-eta-box" data-eta="' + eta_iso + '">'
            + ('<div class="eta-label">وقت العودة المتوقع (توقيت بغداد)</div><div class="eta-time" id="jb-eta-text"></div>' if show_eta else "")
            + ('<div class="countdown" id="jb-cd"></div>' if show_cd else "")
            + "</div>"
        )

    return f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>{title} | جيبلي JEEBLI</title>
  <link rel="icon" type="image/png" href="{logo_url}" />
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0; min-height: 100vh; font-family: "Cairo", system-ui, -apple-system, sans-serif;
      background: linear-gradient(155deg, #051433 0%, #0A2351 58%, #10326E 100%);
      color: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 20px 14px; direction: rtl; overflow-x: clip;
    }}
    .card {{
      width: 100%; max-width: 680px; background: #FFFFFF; color: #0A2351;
      border-radius: 28px; padding: 30px 24px; text-align: center;
      box-shadow: 0 24px 64px rgba(0,0,0,0.34); border-top: 6px solid #FFC700;
    }}
    .logo {{ height: 54px; width: auto; max-width: 160px; object-fit: contain; display: block; margin: 0 auto 14px; }}
    .badge {{
      display: inline-block; background: #FFF7D6; border: 1px solid #FDE047; color: #0A2351;
      font-size: 13px; font-weight: 800; padding: 5px 16px; border-radius: 999px; margin-bottom: 12px;
    }}
    h1 {{ margin: 0 0 12px; font-size: clamp(24px, 5vw, 34px); font-weight: 900; color: #0A2351; line-height: 1.28; }}
    p {{ margin: 0 auto 18px; max-width: 520px; font-size: 15.5px; line-height: 1.85; color: #475569; font-weight: 600; }}
    .bike {{ width: min(240px, 68%); height: auto; object-fit: contain; margin: 4px auto 16px; display: block; }}
    .eta-box {{
      background: #F8FBFF; border: 1px solid #DCE7F5; border-radius: 16px; padding: 14px; margin: 0 auto 18px; max-width: 460px;
    }}
    .eta-label {{ font-size: 12px; font-weight: 700; color: #64748B; }}
    .eta-time {{ font-size: 15px; font-weight: 900; color: #0A2351; margin-top: 4px; }}
    .countdown {{
      margin-top: 8px; font-size: 20px; font-weight: 900; color: #0A2351;
      background: #FFC700; display: inline-block; padding: 4px 16px; border-radius: 999px;
    }}
    .actions {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 10px; }}
    .btn-primary {{
      background: #FFC700; color: #0A2351; text-decoration: none; font-weight: 900; font-size: 14.5px;
      padding: 11px 22px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center;
    }}
    .btn-outline {{
      background: #F8FAFC; color: #0A2351; border: 1.5px solid #CBD5E1; text-decoration: none; font-weight: 800;
      font-size: 14px; padding: 10px 18px; border-radius: 999px;
    }}
    .socials {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 16px; }}
    .social-pill {{
      background: #EEF5FF; color: #0A2351; text-decoration: none; font-size: 12.5px; font-weight: 800;
      padding: 6px 14px; border-radius: 999px;
    }}
    .foot {{ margin-top: 18px; font-size: 12.5px; color: rgba(255,255,255,0.75); font-weight: 600; }}
    @media (max-width: 400px) {{
      .card {{ padding: 22px 16px; border-radius: 22px; }}
      .logo {{ height: 42px; }}
    }}
  </style>
</head>
<body>
  <main class="card" role="main">
    <img class="logo" src="{logo_url}" alt="جيبلي | JEEBLI" />
    <div class="badge">النظام قيد الصيانة المؤقتة</div>
    <h1>{title}</h1>
    <p>{message}</p>
    <img class="bike" src="{image_url}" alt="جيبلي للتوصيل" />
    {eta_block}
    {contacts_html}
    {social_links_html}
  </main>
  <div class="foot">© منصة جيبلي | JEEBLI — نعود إليكم قريباً</div>
  <script>
    (function(){{
      var box = document.getElementById("jb-eta-box");
      if (!box) return;
      var iso = box.getAttribute("data-eta");
      if (!iso) return;
      var target = new Date(iso);
      if (isNaN(target.getTime())) return;
      var tEl = document.getElementById("jb-eta-text");
      if (tEl) tEl.textContent = target.toLocaleString("ar-IQ", {{ timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }});
      var cdEl = document.getElementById("jb-cd");
      if (!cdEl) return;
      function tick() {{
        var diff = Math.max(0, Math.floor((target.getTime() - Date.now()) / 1000));
        if (diff <= 0) {{ cdEl.textContent = "العودة خلال لحظات..."; return; }}
        var h = Math.floor(diff / 3600), m = Math.floor((diff % 3600) / 60), s = diff % 60;
        cdEl.textContent = String(h).padStart(2,"0") + ":" + String(m).padStart(2,"0") + ":" + String(s).padStart(2,"0");
      }}
      tick(); setInterval(tick, 1000);
    }})();
  </script>
</body>
</html>"""


class PublicMaintenanceStatusView(APIView):
    """Public single-source-of-truth endpoint for Landing, Contact, Portal, Customer & Rider apps."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        state = get_effective_maintenance_state()
        payload = build_public_maintenance_payload(state)
        resp = api_success(payload)
        resp["Cache-Control"] = "no-store, no-cache, must-revalidate"
        if payload["active"]:
            resp["Retry-After"] = str(payload["retry_after_seconds"])
            resp["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        return resp


class PublicMaintenanceGateView(APIView):
    """Caddy forward_auth SEO gate: returns 200 when live, or HTTP 503 + Retry-After + HTML page during maintenance."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        state = get_effective_maintenance_state()
        if not state["is_active"]:
            resp = HttpResponse("ok", status=200, content_type="text/plain")
            resp["Cache-Control"] = "no-store"
            return resp
        payload = build_public_maintenance_payload(state)
        resp = HttpResponse(
            render_maintenance_html(payload),
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
            content_type="text/html; charset=utf-8",
        )
        resp["Retry-After"] = str(payload["retry_after_seconds"])
        resp["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        resp["Cache-Control"] = "no-store, no-cache, must-revalidate"
        return resp


class AdminMaintenanceView(APIView):
    """Admin-only management of Global Maintenance Mode (strictly requires `maintenance.manage`)."""

    permission_classes = [IsAuthenticated, require_admin_permission("maintenance.manage")]
    parser_classes = [JSONParser]

    def get(self, request):
        state = get_effective_maintenance_state()
        audit_logs = [
            {
                "id": str(a.id),
                "action": a.action,
                "actor_name": (a.actor.full_name or "مدير") if a.actor else "النظام (جدولة تلقائية)",
                "created_at": a.created_at.isoformat(),
                "summary": a.after_json if isinstance(a.after_json, dict) else {},
            }
            for a in AdminAuditLog.objects.select_related("actor").filter(
                action__in=[
                    "MAINTENANCE_ENABLED",
                    "MAINTENANCE_DISABLED",
                    "MAINTENANCE_UPDATED",
                    "MAINTENANCE_SCHEDULED",
                    "MAINTENANCE_AUTO_DISABLED",
                ]
            )[:25]
        ]
        return api_success(
            {
                "is_active": state["is_active"],
                "schedule_active": state["schedule_active"],
                "retry_after_seconds": state["retry_after_seconds"],
                "active_orders_count": get_active_orders_count(),
                "server_time_iso": state["server_time_iso"],
                "timezone": "Asia/Baghdad",
                "config": state["config"],
                "public_preview": build_public_maintenance_payload(state),
                "audit_logs": audit_logs,
            }
        )

    def put(self, request):
        prev_state = get_effective_maintenance_state()
        prev_cfg = prev_state["config"]
        prev_active = bool(prev_state["is_active"])

        raw_cfg = request.data.get("config") if isinstance(request.data, dict) else None
        if raw_cfg is None:
            raw_cfg = request.data if isinstance(request.data, dict) else {}
        confirm_active_orders = bool(
            isinstance(request.data, dict) and request.data.get("confirm_active_orders", False)
        )

        new_cfg = validate_maintenance_config(raw_cfg)
        turning_on = bool(new_cfg["enabled"]) and not bool(prev_cfg.get("enabled"))
        active_orders_count = get_active_orders_count()

        if turning_on and active_orders_count > 0 and not confirm_active_orders:
            raise ValidationError(
                {
                    "confirm_active_orders": (
                        f"يوجد حالياً {active_orders_count} طلب نشط قيد التنفيذ. "
                        "لن يتم حذف أو إلغاء أي طلب، لكن يلزم تأكيد صريح قبل تفعيل وضع الصيانة."
                    )
                }
            )

        save_raw_maintenance_config(new_cfg)
        next_state = get_effective_maintenance_state()

        if bool(new_cfg["enabled"]) != bool(prev_cfg.get("enabled")):
            action = "MAINTENANCE_ENABLED" if new_cfg["enabled"] else "MAINTENANCE_DISABLED"
        elif bool(new_cfg["schedule_enabled"]) != bool(prev_cfg.get("schedule_enabled")) or (
            new_cfg["schedule_enabled"]
            and (
                new_cfg["schedule_start_iso"] != prev_cfg.get("schedule_start_iso")
                or new_cfg["schedule_end_iso"] != prev_cfg.get("schedule_end_iso")
            )
        ):
            action = "MAINTENANCE_SCHEDULED"
        else:
            action = "MAINTENANCE_UPDATED"

        record_audit_log(
            actor=request.user,
            action=action,
            entity_type="SystemMaintenance",
            entity_id=MAINTENANCE_SETTING_KEY,
            before={"enabled": bool(prev_cfg.get("enabled")), "was_active": prev_active},
            after={
                "enabled": bool(new_cfg["enabled"]),
                "is_active": bool(next_state["is_active"]),
                "schedule_enabled": bool(new_cfg["schedule_enabled"]),
                "active_orders_count_at_change": active_orders_count,
            },
            request=request,
        )

        return api_success(
            {
                "saved": True,
                "action": action,
                "is_active": next_state["is_active"],
                "schedule_active": next_state["schedule_active"],
                "active_orders_count": active_orders_count,
                "config": next_state["config"],
                "public_preview": build_public_maintenance_payload(next_state),
            }
        )
