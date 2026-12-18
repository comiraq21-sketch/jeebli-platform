"""Advanced Notification Studio APIs:
1. Zone-targeted broadcasting (linked to Dispatch Zones)
2. Image upload & Deep-Link action URLs
3. Scheduled campaigns (with automatic due dispatch)
4. Event Auto-Triggers (Welcome, Order Status, VIP Subscribed, Abandoned Cart)
5. Live Customer App Notifications feed (/api/v1/notifications/my/)
"""

from __future__ import annotations

import os
import uuid
from typing import Any

from django.conf import settings
from django.core.files.storage import default_storage
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.dispatch.pricing_zones import get_dispatch_zones, haversine_km
from apps.notifications.models import Notification, NotificationCampaign, NotificationTemplate
from apps.notifications.services import send_notification
from apps.support.models import SystemSetting

SCHEDULED_CAMPAIGNS_KEY = "scheduled_notification_campaigns"
AUTO_TRIGGERS_KEY = "notification_auto_triggers"
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

DEFAULT_AUTO_TRIGGERS: list[dict[str, Any]] = [
    {
        "key": "welcome_new_customer",
        "label_ar": "ترحيب بحساب عميل جديد",
        "desc_ar": "يُرسل تلقائياً فور إنشاء حساب جديد في تطبيق العميل",
        "enabled": True,
        "channel": "IN_APP",
        "title_ar": "أهلاً بك في جيبلي، {name} 🎉",
        "body_ar": "نورت عائلة جيبلي! تصفّح أقرب المطاعم والمتاجر واستمتع بأسرع توصيل.",
        "action_url": "jeebli://offers",
    },
    {
        "key": "order_accepted",
        "label_ar": "قبول الطلب من المطعم",
        "desc_ar": "يُرسل تلقائياً عند قبول المطعم لطلب العميل من بوابة المطاعم",
        "enabled": True,
        "channel": "PUSH",
        "title_ar": "تم قبول طلبك #{order_number} ✅",
        "body_ar": "وافق {store_name} على طلبك وبدأ بمتابعته الآن.",
        "action_url": "jeebli://orders",
    },
    {
        "key": "order_preparing",
        "label_ar": "جاري تحضير الطلب",
        "desc_ar": "يُرسل تلقائياً عندما يحوّل المطعم حالة الطلب إلى «قيد التحضير»",
        "enabled": True,
        "channel": "PUSH",
        "title_ar": "طلبك #{order_number} قيد التحضير 🍳",
        "body_ar": "يقوم {store_name} حالياً بتحضير وجبتك الطازجة.",
        "action_url": "jeebli://orders",
    },
    {
        "key": "order_ready",
        "label_ar": "الطلب جاهز للاستلام (مع المندوب)",
        "desc_ar": "يُرسل تلقائياً عند جاهزية الطلب لتسليمه للمندوب",
        "enabled": True,
        "channel": "PUSH",
        "title_ar": "طلبك #{order_number} جاهز الآن 🛵",
        "body_ar": "طلبك من {store_name} جاهز للاستلام وسيصلك قريباً.",
        "action_url": "jeebli://orders",
    },
    {
        "key": "vip_subscribed",
        "label_ar": "تفعيل عضوية جيبلي بلس VIP",
        "desc_ar": "يُرسل تلقائياً فور اشتراك العميل في باقة جيبلي بلس VIP",
        "enabled": True,
        "channel": "IN_APP",
        "title_ar": "مبارك! تم تفعيل عضوية جيبلي بلس VIP 👑",
        "body_ar": "تم تفعيل {plan_name} بنجاح! استمتع بالتوصيل المجاني والعروض الحصرية.",
        "action_url": "jeebli://vip",
    },
    {
        "key": "abandoned_cart",
        "label_ar": "تذكير السلة المتروكة",
        "desc_ar": "رسالة تذكير تلقائية للعميل عند ترك وجبات في سلة المشتريات",
        "enabled": False,
        "channel": "PUSH",
        "title_ar": "سلتك بانتظارك في جيبلي 🛒",
        "body_ar": "لا تنسَ إكمال طلبك الآن قبل انتهاء العروض المتاحة!",
        "action_url": "jeebli://cart",
    },
]


def get_auto_triggers() -> list[dict[str, Any]]:
    setting = SystemSetting.objects.filter(key=AUTO_TRIGGERS_KEY).first()
    saved_map: dict[str, dict[str, Any]] = {}
    if setting and isinstance(setting.value_json, list):
        for item in setting.value_json:
            if isinstance(item, dict) and item.get("key"):
                saved_map[str(item["key"])] = item
    result = []
    for default in DEFAULT_AUTO_TRIGGERS:
        merged = dict(default)
        if default["key"] in saved_map:
            for k in ("enabled", "channel", "title_ar", "body_ar", "action_url"):
                if k in saved_map[default["key"]]:
                    merged[k] = saved_map[default["key"]][k]
        result.append(merged)
    return result


def trigger_auto_notification(event_key: str, user: User | None, context: dict[str, Any] | None = None) -> bool:
    """Fire an enabled Auto-Trigger notification for a real platform event."""
    if not user:
        return False
    triggers = {t["key"]: t for t in get_auto_triggers()}
    rule = triggers.get(event_key)
    if not rule or not rule.get("enabled"):
        return False

    ctx = {
        "name": (user.full_name or "عميلنا العزيز").strip(),
        "order_number": "",
        "store_name": "المطعم",
        "plan_name": "جيبلي بلس VIP",
    }
    if context:
        ctx.update({k: str(v) for k, v in context.items()})

    class _SafeDict(dict):
        def __missing__(self, key):
            return ""

    title = str(rule.get("title_ar", "")).format_map(_SafeDict(ctx)).strip()
    body = str(rule.get("body_ar", "")).format_map(_SafeDict(ctx)).strip()
    if not title or not body:
        return False

    channel = str(rule.get("channel") or NotificationTemplate.Channel.IN_APP).upper()
    if channel not in ("PUSH", "IN_APP", "SMS"):
        channel = "IN_APP"

    try:
        send_notification(
            user=user,
            channel=channel,
            event_type=f"AUTO_{event_key.upper()}",
            dedup_key=f"auto:{event_key}:{user.id}:{uuid.uuid4().hex[:10]}",
            title_ar=title[:160],
            body_ar=body,
            priority="HIGH",
            action_url=str(rule.get("action_url") or "")[:255],
            provider_response={"auto_trigger": event_key, "image_url": ""},
        )
        return True
    except Exception:
        return False


def _resolve_target_users(
    audience_segment: str,
    *,
    city_name: str = "",
    zone_id: str = "",
    user_ids: list[str] | None = None,
):
    """Resolve users by segment, optional city, and optional Dispatch Zone circle."""
    qs = User.objects.filter(is_active=True)

    if audience_segment == "DIRECT_USERS":
        if not user_ids:
            return User.objects.none()
        return qs.filter(id__in=user_ids).distinct()

    if audience_segment == "CUSTOMER":
        qs = qs.filter(user_roles__role__code=RoleCode.CUSTOMER)
    elif audience_segment == "VIP_CUSTOMER":
        qs = qs.filter(
            user_roles__role__code=RoleCode.CUSTOMER,
            customer_profile__loyalty_tier__in=["GOLD", "VIP"],
        )
    elif audience_segment == "RIDER":
        qs = qs.filter(user_roles__role__code=RoleCode.RIDER)
    elif audience_segment == "ACTIVE_RIDER":
        qs = qs.filter(
            user_roles__role__code=RoleCode.RIDER,
            rider_profile__status=RiderProfile.Status.ACTIVE,
        )
    elif audience_segment == "ONLINE_RIDER":
        qs = qs.filter(
            user_roles__role__code=RoleCode.RIDER,
            rider_profile__is_online=True,
        )
    elif audience_segment == "MERCHANT_OWNER":
        qs = qs.filter(user_roles__role__code=RoleCode.MERCHANT_OWNER)

    if city_name:
        qs = qs.filter(
            Q(addresses__city__name_ar__icontains=city_name)
            | Q(rider_profile__city__name_ar__icontains=city_name)
            | Q(merchant_profile__stores__branches__city__name_ar__icontains=city_name)
        )

    qs = qs.distinct()

    # Optional Dispatch Zone circle filter (uses real Haversine distance against rider/customer coords)
    if zone_id:
        zones = get_dispatch_zones()
        zone = next((z for z in zones if str(z.get("id")) == str(zone_id)), None)
        if zone:
            z_lat = float(zone["center_lat"])
            z_lng = float(zone["center_lng"])
            z_rad = float(zone["radius_km"])
            z_city = str(zone.get("city_name") or "").strip()
            matched_ids: list[Any] = []
            for u in qs.prefetch_related("addresses", "rider_profile__last_location"):
                in_zone = False
                # Check customer saved addresses
                for addr in u.addresses.all():
                    if addr.lat is not None and addr.lng is not None:
                        if haversine_km(z_lat, z_lng, float(addr.lat), float(addr.lng)) <= z_rad:
                            in_zone = True
                            break
                # Check rider assigned zone or city
                if not in_zone and hasattr(u, "rider_profile"):
                    rp = u.rider_profile
                    if z_city and rp.city and z_city in rp.city.name_ar:
                        in_zone = True
                # If customer has no saved coordinates yet, include if zone is in default city
                if not in_zone and not u.addresses.exists():
                    in_zone = True
                if in_zone:
                    matched_ids.append(u.id)
            return User.objects.filter(id__in=matched_ids)

    return qs


def _execute_broadcast(
    *,
    actor: User | None,
    title_ar: str,
    body_ar: str,
    channel: str,
    audience_segment: str,
    city_name: str = "",
    zone_id: str = "",
    zone_name: str = "",
    user_ids: list[str] | None = None,
    priority: str = "NORMAL",
    action_url: str = "",
    image_url: str = "",
    request=None,
) -> dict[str, Any]:
    users_qs = _resolve_target_users(
        audience_segment,
        city_name=city_name,
        zone_id=zone_id,
        user_ids=user_ids,
    )
    batch_id = uuid.uuid4().hex[:12]
    seg_label = audience_segment
    if zone_name:
        seg_label = f"{audience_segment} • زون {zone_name}"

    campaign = NotificationCampaign.objects.create(
        batch_id=batch_id,
        title_ar=title_ar[:160],
        body_ar=body_ar,
        channel=channel,
        audience_segment=audience_segment,
        audience_label=seg_label[:160],
        city_filter=zone_name or city_name,
        priority=priority,
        action_url=action_url[:255],
        created_by=actor,
    )

    sent_count = 0
    for u in users_qs:
        _, created = send_notification(
            user=u,
            channel=channel,
            event_type="ADMIN_BROADCAST",
            dedup_key=f"broadcast:{batch_id}:{u.id}",
            title_ar=title_ar[:160],
            body_ar=body_ar,
            campaign=campaign,
            priority=priority,
            action_url=action_url[:255],
            provider_response={
                "image_url": image_url,
                "zone_id": zone_id,
                "zone_name": zone_name,
                "action_url": action_url,
            },
        )
        if created:
            sent_count += 1

    campaign.sent_count = sent_count
    campaign.save(update_fields=["sent_count", "updated_at"])

    if actor:
        record_audit_log(
            actor=actor,
            action="NOTIFICATION_ADVANCED_BROADCAST",
            entity_type="NotificationCampaign",
            entity_id=str(campaign.id),
            after={
                "sent_count": sent_count,
                "zone_name": zone_name,
                "has_image": bool(image_url),
                "action_url": action_url,
            },
            request=request,
        )

    return {
        "campaign_id": str(campaign.id),
        "batch_id": batch_id,
        "sent_count": sent_count,
    }


def _get_scheduled_list() -> list[dict[str, Any]]:
    setting = SystemSetting.objects.filter(key=SCHEDULED_CAMPAIGNS_KEY).first()
    if setting and isinstance(setting.value_json, list):
        return list(setting.value_json)
    return []


def _save_scheduled_list(items: list[dict[str, Any]]) -> None:
    setting, _ = SystemSetting.objects.get_or_create(
        key=SCHEDULED_CAMPAIGNS_KEY,
        defaults={
            "value_json": items,
            "is_public": False,
            "description": "Scheduled notification campaigns queue",
        },
    )
    setting.value_json = items
    setting.save(update_fields=["value_json", "updated_at"])


def dispatch_due_scheduled_campaigns() -> int:
    """Automatically send any PENDING scheduled campaigns whose scheduled_for <= now."""
    items = _get_scheduled_list()
    if not items:
        return 0
    now = timezone.now()
    dispatched = 0
    changed = False
    for item in items:
        if item.get("status") != "PENDING":
            continue
        dt = parse_datetime(str(item.get("scheduled_for") or ""))
        if dt is None:
            continue
        if timezone.is_naive(dt):
            dt = timezone.make_aware(dt, timezone.get_current_timezone())
        if dt <= now:
            actor = User.objects.filter(id=item.get("created_by_id")).first() if item.get("created_by_id") else None
            res = _execute_broadcast(
                actor=actor,
                title_ar=str(item.get("title_ar") or ""),
                body_ar=str(item.get("body_ar") or ""),
                channel=str(item.get("channel") or "PUSH"),
                audience_segment=str(item.get("audience_segment") or "ALL"),
                city_name=str(item.get("city_name") or ""),
                zone_id=str(item.get("zone_id") or ""),
                zone_name=str(item.get("zone_name") or ""),
                user_ids=item.get("user_ids") or [],
                priority=str(item.get("priority") or "NORMAL"),
                action_url=str(item.get("action_url") or ""),
                image_url=str(item.get("image_url") or ""),
            )
            item["status"] = "SENT"
            item["sent_at"] = now.isoformat()
            item["sent_count"] = res["sent_count"]
            dispatched += 1
            changed = True
    if changed:
        _save_scheduled_list(items)
    return dispatched


class AdminNotificationMediaUploadView(APIView):
    """Upload notification banner image for Push / In-App campaigns."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_obj = request.FILES.get("file") or request.FILES.get("image")
        if not file_obj:
            raise ValidationError({"file": "يرجى اختيار صورة للإشعار."})
        if file_obj.size > MAX_IMAGE_BYTES:
            raise ValidationError({"file": "حجم الصورة يتجاوز الحد الأقصى (5 ميجابايت)."})
        _, ext = os.path.splitext(file_obj.name or "")
        ext = ext.lower() if ext else ".jpg"
        if ext not in ALLOWED_IMAGE_EXTS:
            raise ValidationError({"file": "صيغة الملف غير مدعومة (JPG, PNG, WEBP, GIF)."})
        filename = f"notifications/{uuid.uuid4().hex}{ext}"
        saved_path = default_storage.save(filename, file_obj)
        media_url = f"{settings.MEDIA_URL.rstrip('/')}/{saved_path.lstrip('/')}"
        return api_success({"url": request.build_absolute_uri(media_url), "path": saved_path})


class AdminAdvancedBroadcastView(APIView):
    """Send immediately OR schedule a rich broadcast with Zone targeting, image & deep-link."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        data = request.data
        title_ar = str(data.get("title_ar") or "").strip()
        body_ar = str(data.get("body_ar") or "").strip()
        if not title_ar or not body_ar:
            raise ValidationError({"detail": "يرجى إدخال عنوان ونص الإشعار."})

        channel = str(data.get("channel") or "PUSH").upper()
        if channel not in ("PUSH", "IN_APP", "SMS"):
            channel = "PUSH"
        audience_segment = str(data.get("audience_segment") or "ALL").upper()
        city_name = str(data.get("city_name") or "").strip()
        zone_id = str(data.get("zone_id") or "").strip()
        zone_name = str(data.get("zone_name") or "").strip()
        if zone_id and not zone_name:
            z = next((x for x in get_dispatch_zones() if str(x.get("id")) == zone_id), None)
            zone_name = str(z.get("name_ar") or "") if z else ""
        user_ids = data.get("user_ids") if isinstance(data.get("user_ids"), list) else []
        priority = str(data.get("priority") or "NORMAL").upper()
        action_url = str(data.get("action_url") or "").strip()
        image_url = str(data.get("image_url") or "").strip()
        scheduled_for_raw = str(data.get("scheduled_for") or "").strip()

        if scheduled_for_raw:
            dt = parse_datetime(scheduled_for_raw)
            if dt is None:
                raise ValidationError({"scheduled_for": "صيغة تاريخ ووقت الجدولة غير صالحة."})
            if timezone.is_naive(dt):
                dt = timezone.make_aware(dt, timezone.get_current_timezone())
            if dt > timezone.now():
                items = _get_scheduled_list()
                entry = {
                    "id": f"sched_{uuid.uuid4().hex[:10]}",
                    "title_ar": title_ar,
                    "body_ar": body_ar,
                    "channel": channel,
                    "audience_segment": audience_segment,
                    "city_name": city_name,
                    "zone_id": zone_id,
                    "zone_name": zone_name,
                    "user_ids": user_ids,
                    "priority": priority,
                    "action_url": action_url,
                    "image_url": image_url,
                    "scheduled_for": dt.isoformat(),
                    "status": "PENDING",
                    "sent_count": 0,
                    "created_at": timezone.now().isoformat(),
                    "created_by_id": str(request.user.id),
                }
                items.insert(0, entry)
                _save_scheduled_list(items[:100])
                return api_success(
                    {"scheduled": True, "item": entry},
                    status_code=status.HTTP_201_CREATED,
                )

        res = _execute_broadcast(
            actor=request.user,
            title_ar=title_ar,
            body_ar=body_ar,
            channel=channel,
            audience_segment=audience_segment,
            city_name=city_name,
            zone_id=zone_id,
            zone_name=zone_name,
            user_ids=user_ids,
            priority=priority,
            action_url=action_url,
            image_url=image_url,
            request=request,
        )
        return api_success({"scheduled": False, **res}, status_code=status.HTTP_201_CREATED)


class AdminScheduledCampaignsView(APIView):
    """List scheduled campaigns (auto-dispatching any due items first)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        dispatch_due_scheduled_campaigns()
        return api_success(_get_scheduled_list())


class AdminScheduledCampaignActionView(APIView):
    """Send a scheduled campaign immediately OR delete/cancel it."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, sched_id: str):
        items = _get_scheduled_list()
        target = next((x for x in items if x.get("id") == sched_id), None)
        if not target:
            raise ValidationError({"detail": "الحملة المجدولة غير موجودة."})
        res = _execute_broadcast(
            actor=request.user,
            title_ar=str(target.get("title_ar") or ""),
            body_ar=str(target.get("body_ar") or ""),
            channel=str(target.get("channel") or "PUSH"),
            audience_segment=str(target.get("audience_segment") or "ALL"),
            city_name=str(target.get("city_name") or ""),
            zone_id=str(target.get("zone_id") or ""),
            zone_name=str(target.get("zone_name") or ""),
            user_ids=target.get("user_ids") or [],
            priority=str(target.get("priority") or "NORMAL"),
            action_url=str(target.get("action_url") or ""),
            image_url=str(target.get("image_url") or ""),
            request=request,
        )
        target["status"] = "SENT"
        target["sent_at"] = timezone.now().isoformat()
        target["sent_count"] = res["sent_count"]
        _save_scheduled_list(items)
        return api_success(res)

    def delete(self, request, sched_id: str):
        items = [x for x in _get_scheduled_list() if x.get("id") != sched_id]
        _save_scheduled_list(items)
        return api_success({"deleted": True})


class AdminAutoTriggersView(APIView):
    """Get or update event-driven Auto-Trigger notifications."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(get_auto_triggers())

    def put(self, request):
        triggers = request.data.get("triggers") if isinstance(request.data, dict) else request.data
        if not isinstance(triggers, list):
            raise ValidationError({"triggers": "Expected a list of auto-trigger rules."})
        setting, _ = SystemSetting.objects.get_or_create(
            key=AUTO_TRIGGERS_KEY,
            defaults={
                "value_json": triggers,
                "is_public": False,
                "description": "Automatic event notification triggers",
            },
        )
        setting.value_json = triggers
        setting.save(update_fields=["value_json", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="NOTIFICATION_AUTO_TRIGGERS_UPDATED",
            entity_type="SystemSetting",
            entity_id=str(setting.id),
            after={"count": len(triggers)},
            request=request,
        )
        return api_success(get_auto_triggers())


class CustomerMyNotificationsView(APIView):
    """Live authenticated notifications feed for the Customer App bell."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        dispatch_due_scheduled_campaigns()
        qs = Notification.objects.filter(user=request.user).order_by("-created_at")[:50]
        items = []
        unread_count = 0
        for n in qs:
            is_read = n.status == Notification.Status.READ or n.read_at is not None
            if not is_read:
                unread_count += 1
            resp = n.provider_response if isinstance(n.provider_response, dict) else {}
            items.append(
                {
                    "id": str(n.id),
                    "title_ar": n.title_ar,
                    "body_ar": n.body_ar,
                    "channel": n.channel,
                    "event_type": n.event_type,
                    "priority": n.priority or "NORMAL",
                    "action_url": n.action_url or str(resp.get("action_url") or ""),
                    "image_url": str(resp.get("image_url") or ""),
                    "zone_name": str(resp.get("zone_name") or ""),
                    "is_read": is_read,
                    "created_at": n.created_at.isoformat() if n.created_at else None,
                }
            )
        return api_success({"unread_count": unread_count, "items": items})


class CustomerMarkNotificationReadView(APIView):
    """Mark a single notification as read for the logged-in customer."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notif = get_object_or_404(Notification, pk=pk, user=request.user)
        notif.status = Notification.Status.READ
        notif.read_at = timezone.now()
        notif.save(update_fields=["status", "read_at", "updated_at"])
        return api_success({"id": str(notif.id), "is_read": True})


class CustomerMarkAllNotificationsReadView(APIView):
    """Mark all notifications as read for the logged-in customer."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated = Notification.objects.filter(user=request.user).exclude(status=Notification.Status.READ).update(
            status=Notification.Status.READ,
            read_at=timezone.now(),
        )
        return api_success({"marked_count": updated})
