"""Views, Serializers, Campaign Studio, and URLs for Notifications, Templates & Channel Settings."""

import csv
import uuid
from datetime import timedelta

from django.contrib import admin
from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.urls import include, path
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.routers import DefaultRouter
from rest_framework.views import APIView

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.rbac import mask_phone_number
from apps.accounts.services import record_audit_log
from apps.common.pagination import paginate_queryset_response
from apps.common.responses import api_success
from apps.merchants.permissions import is_platform_admin
from apps.notifications.advanced_views import (
    AdminAdvancedBroadcastView,
    AdminAutoTriggersView,
    AdminNotificationMediaUploadView,
    AdminScheduledCampaignActionView,
    AdminScheduledCampaignsView,
    CustomerMarkAllNotificationsReadView,
    CustomerMarkNotificationReadView,
    CustomerMyNotificationsView,
)
from apps.notifications.inbox_service import build_platform_inbox, get_all_inbox_alert_keys
from apps.notifications.models import (
    AdminAlertAck,
    DeviceToken,
    Notification,
    NotificationCampaign,
    NotificationTemplate,
)
from apps.notifications.fcm_service import is_fcm_configured, revoke_user_devices
from apps.notifications.services import send_notification
from apps.support.models import SystemSetting

admin.site.register([NotificationTemplate, NotificationCampaign, Notification, AdminAlertAck])

AUDIENCE_LABELS = {
    "ALL": "جميع المستخدمين",
    "CUSTOMER": "العملاء",
    "VIP_CUSTOMER": "عملاء VIP والذهبي",
    "RIDER": "جميع المندوبين",
    "ACTIVE_RIDER": "المندوبون الفعالون",
    "ONLINE_RIDER": "المندوبون المتصلون الآن",
    "MERCHANT_OWNER": "أصحاب المطاعم والمتاجر",
    "DIRECT_USERS": "مستخدمون محددون",
}

DEFAULT_NOTIFICATION_SETTINGS = {
    "push_enabled": True,
    "in_app_enabled": True,
    "sms_enabled": True,
    "sms_sender_id": "JEEBLI",
    "quiet_hours_enabled": False,
    "quiet_hours_start": "23:30",
    "quiet_hours_end": "07:00",
    "auto_notify_order_status": True,
    "auto_notify_wallet_topup": True,
    "auto_notify_subscription_expiry": True,
    "auto_notify_rider_docs": True,
    "auto_notify_delayed_order": True,
}


def _resolve_audience_queryset(audience_segment: str, city_name: str = "", user_ids=None):
    qs = User.objects.filter(is_active=True)
    if audience_segment == "DIRECT_USERS":
        return qs.filter(id__in=(user_ids or [])).distinct()
    if audience_segment == RoleCode.CUSTOMER or audience_segment == "CUSTOMER":
        qs = qs.filter(user_roles__role__code=RoleCode.CUSTOMER).distinct()
    elif audience_segment == "VIP_CUSTOMER":
        qs = qs.filter(customer_profile__loyalty_tier__in=["VIP", "GOLD"]).distinct()
    elif audience_segment == RoleCode.RIDER or audience_segment == "RIDER":
        qs = qs.filter(user_roles__role__code=RoleCode.RIDER).distinct()
    elif audience_segment == "ACTIVE_RIDER":
        qs = qs.filter(rider_profile__status=RiderProfile.Status.ACTIVE).distinct()
    elif audience_segment == "ONLINE_RIDER":
        qs = qs.filter(
            rider_profile__status=RiderProfile.Status.ACTIVE,
            rider_profile__is_online=True,
        ).distinct()
    elif audience_segment == RoleCode.MERCHANT_OWNER or audience_segment == "MERCHANT_OWNER":
        qs = qs.filter(user_roles__role__code=RoleCode.MERCHANT_OWNER).distinct()

    city_clean = (city_name or "").strip()
    if city_clean:
        qs = qs.filter(
            Q(rider_profile__city_name=city_clean)
            | Q(customer_profile__city_name=city_clean)
            | Q(merchant_profile__stores__branches__city__name_ar=city_clean)
        ).distinct()
    return qs


def _get_notification_settings() -> dict:
    setting = SystemSetting.objects.filter(key="notification_channel_settings").first()
    raw = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
    return {**DEFAULT_NOTIFICATION_SETTINGS, **raw}


class NotificationTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationTemplate
        fields = ["id", "code", "event_type", "channel", "title_ar", "body_ar", "title_en", "body_en", "is_active"]


class NotificationSerializer(serializers.ModelSerializer):
    user_phone = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    def get_user_phone(self, obj: Notification) -> str:
        return mask_phone_number(obj.user.phone) if obj.user_id else ""

    class Meta:
        model = Notification
        fields = [
            "id",
            "user",
            "user_phone",
            "user_name",
            "campaign",
            "channel",
            "event_type",
            "dedup_key",
            "title_ar",
            "body_ar",
            "priority",
            "action_url",
            "status",
            "read_at",
            "created_at",
        ]


class NotificationCampaignSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    read_count = serializers.IntegerField(read_only=True, default=0)
    read_rate_percent = serializers.SerializerMethodField()

    class Meta:
        model = NotificationCampaign
        fields = [
            "id",
            "batch_id",
            "title_ar",
            "body_ar",
            "channel",
            "audience_segment",
            "audience_label",
            "city_filter",
            "priority",
            "action_url",
            "sent_count",
            "failed_count",
            "read_count",
            "read_rate_percent",
            "created_by_name",
            "created_at",
        ]

    def get_created_by_name(self, obj: NotificationCampaign) -> str:
        if obj.created_by:
            return obj.created_by.full_name or obj.created_by.phone
        return "النظام"

    def get_read_rate_percent(self, obj: NotificationCampaign) -> float:
        sent = obj.sent_count or 0
        if sent <= 0:
            return 0.0
        rc = getattr(obj, "read_count", 0) or 0
        return round((rc / sent) * 100, 1)


class BroadcastSerializer(serializers.Serializer):
    target_role = serializers.ChoiceField(
        choices=[
            ("ALL", "الجميع"),
            (RoleCode.CUSTOMER, "العملاء"),
            (RoleCode.RIDER, "المندوبون"),
            (RoleCode.MERCHANT_OWNER, "التجار"),
        ],
        default="ALL",
        required=False,
    )
    audience_segment = serializers.ChoiceField(
        choices=list(AUDIENCE_LABELS.items()),
        required=False,
    )
    user_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        default=list,
    )
    city_name = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    channel = serializers.ChoiceField(
        choices=NotificationTemplate.Channel.choices,
        default=NotificationTemplate.Channel.PUSH,
    )
    priority = serializers.ChoiceField(
        choices=[("NORMAL", "عادي"), ("HIGH", "مهم"), ("URGENT", "عاجل")],
        default="NORMAL",
        required=False,
    )
    action_url = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    title_ar = serializers.CharField(max_length=160)
    body_ar = serializers.CharField()


class NotificationTemplateViewSet(viewsets.ModelViewSet):
    queryset = NotificationTemplate.objects.all()
    serializer_class = NotificationTemplateSerializer
    permission_classes = [IsAuthenticated, IsPlatformAdmin]


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["channel", "status", "event_type"]

    def get_queryset(self):
        qs = Notification.objects.select_related("user").all()
        if not is_platform_admin(self.request.user):
            qs = qs.filter(user=self.request.user)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title_ar__icontains=search)
                | Q(body_ar__icontains=search)
                | Q(event_type__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
            )
        priority = (self.request.query_params.get("priority") or "").strip()
        if priority:
            qs = qs.filter(priority=priority)
        return qs

    @action(detail=True, methods=["post"], url_path="mark-read")
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.status = Notification.Status.READ
        notif.read_at = timezone.now()
        notif.save(update_fields=["status", "read_at", "updated_at"])
        return api_success(NotificationSerializer(notif).data)

    @action(detail=False, methods=["post"], url_path="broadcast")
    def broadcast(self, request):
        if not is_platform_admin(request.user):
            raise PermissionDenied("البث الجماعي للإشعارات يتطلب صلاحية الإدارة.")
        serializer = BroadcastSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        segment = data.get("audience_segment") or data.get("target_role") or "ALL"
        city_name = (data.get("city_name") or "").strip()
        user_ids = data.get("user_ids") or []
        priority = data.get("priority") or "NORMAL"
        action_url = (data.get("action_url") or "").strip()

        users_qs = _resolve_audience_queryset(segment, city_name=city_name, user_ids=user_ids)
        batch_id = uuid.uuid4().hex[:12]

        base_label = AUDIENCE_LABELS.get(segment, segment)
        audience_label = f"{base_label} — {city_name}" if city_name and segment != "DIRECT_USERS" else base_label

        campaign = NotificationCampaign.objects.create(
            batch_id=batch_id,
            title_ar=data["title_ar"].strip(),
            body_ar=data["body_ar"].strip(),
            channel=data["channel"],
            audience_segment=segment,
            audience_label=audience_label,
            city_filter=city_name,
            priority=priority,
            action_url=action_url,
            created_by=request.user,
        )

        sent_count = 0
        for target_user in users_qs:
            _, created = send_notification(
                user=target_user,
                channel=data["channel"],
                event_type="ADMIN_BROADCAST",
                dedup_key=f"broadcast:{batch_id}:{target_user.id}",
                title_ar=campaign.title_ar,
                body_ar=campaign.body_ar,
                campaign=campaign,
                priority=priority,
                action_url=action_url,
            )
            if created:
                sent_count += 1

        campaign.sent_count = sent_count
        campaign.save(update_fields=["sent_count", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="NOTIFICATION_BROADCAST",
            entity_type="NotificationCampaign",
            entity_id=str(campaign.id),
            after={
                "batch_id": batch_id,
                "audience_segment": segment,
                "city_filter": city_name,
                "sent_count": sent_count,
            },
            request=request,
        )
        return api_success(
            {"batch_id": batch_id, "sent_count": sent_count, "campaign_id": str(campaign.id)},
            status_code=status.HTTP_201_CREATED,
        )


class AdminNotificationStatsView(APIView):
    """Notification center KPIs, channel breakdown & live audience sizes."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week_start = today_start - timedelta(days=7)

        total = Notification.objects.count()
        sent_cnt = Notification.objects.filter(status=Notification.Status.SENT).count()
        read_cnt = Notification.objects.filter(status=Notification.Status.READ).count()
        failed_cnt = Notification.objects.filter(status=Notification.Status.FAILED).count()
        unread_cnt = Notification.objects.exclude(status__in=[Notification.Status.READ, Notification.Status.FAILED]).count()
        delivered = sent_cnt + read_cnt
        read_rate = round((read_cnt / delivered) * 100, 1) if delivered > 0 else 0.0

        by_channel = {
            row["channel"]: row["cnt"]
            for row in Notification.objects.values("channel").annotate(cnt=Count("id"))
        }

        audience_counts = {
            seg: _resolve_audience_queryset(seg).count()
            for seg in ("ALL", "CUSTOMER", "VIP_CUSTOMER", "RIDER", "ACTIVE_RIDER", "ONLINE_RIDER", "MERCHANT_OWNER")
        }

        return api_success(
            {
                "total_notifications": total,
                "sent_count": sent_cnt,
                "read_count": read_cnt,
                "failed_count": failed_cnt,
                "unread_count": unread_cnt,
                "read_rate_percent": read_rate,
                "sent_today_count": Notification.objects.filter(created_at__gte=today_start).count(),
                "sent_last_7_days_count": Notification.objects.filter(created_at__gte=week_start).count(),
                "total_templates": NotificationTemplate.objects.count(),
                "active_templates": NotificationTemplate.objects.filter(is_active=True).count(),
                "total_campaigns": NotificationCampaign.objects.count(),
                "active_device_tokens": DeviceToken.objects.filter(is_active=True).count(),
                "by_channel": by_channel,
                "audience_counts": audience_counts,
            }
        )


class AdminNotificationCampaignListView(APIView):
    """List broadcast campaigns with annotated read count and rate."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = (
            NotificationCampaign.objects.select_related("created_by")
            .annotate(
                read_count=Count("notifications", filter=Q(notifications__status=Notification.Status.READ))
            )
            .order_by("-created_at")
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title_ar__icontains=search)
                | Q(body_ar__icontains=search)
                | Q(batch_id__icontains=search)
            )
        channel = (request.query_params.get("channel") or "").strip()
        if channel:
            qs = qs.filter(channel=channel)
        segment = (request.query_params.get("audience_segment") or "").strip()
        if segment:
            qs = qs.filter(audience_segment=segment)
        return paginate_queryset_response(
            qs,
            request,
            lambda page: NotificationCampaignSerializer(page, many=True).data,
        )


class AdminNotificationCampaignResendView(APIView):
    """Resend an existing campaign to its target segment."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        orig = get_object_or_404(NotificationCampaign, pk=pk)
        seg = orig.audience_segment if orig.audience_segment != "DIRECT_USERS" else "ALL"
        users_qs = _resolve_audience_queryset(seg, city_name=orig.city_filter)
        batch_id = uuid.uuid4().hex[:12]

        campaign = NotificationCampaign.objects.create(
            batch_id=batch_id,
            title_ar=orig.title_ar,
            body_ar=orig.body_ar,
            channel=orig.channel,
            audience_segment=seg,
            audience_label=orig.audience_label or AUDIENCE_LABELS.get(seg, seg),
            city_filter=orig.city_filter,
            priority=orig.priority,
            action_url=orig.action_url,
            created_by=request.user,
        )
        sent_count = 0
        for u in users_qs:
            _, created = send_notification(
                user=u,
                channel=campaign.channel,
                event_type="ADMIN_BROADCAST",
                dedup_key=f"broadcast:{batch_id}:{u.id}",
                title_ar=campaign.title_ar,
                body_ar=campaign.body_ar,
                campaign=campaign,
                priority=campaign.priority,
                action_url=campaign.action_url,
            )
            if created:
                sent_count += 1
        campaign.sent_count = sent_count
        campaign.save(update_fields=["sent_count", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="NOTIFICATION_CAMPAIGN_RESENT",
            entity_type="NotificationCampaign",
            entity_id=str(campaign.id),
            after={"source_campaign_id": str(orig.id), "sent_count": sent_count},
            request=request,
        )
        return api_success(
            {"batch_id": batch_id, "sent_count": sent_count, "campaign_id": str(campaign.id)},
            status_code=status.HTTP_201_CREATED,
        )


class AdminNotificationRecipientsView(APIView):
    """Searchable active users list for targeting specific direct recipients."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        qs = User.objects.filter(is_active=True).prefetch_related("user_roles__role").order_by("-created_at")
        if search:
            qs = qs.filter(Q(full_name__icontains=search) | Q(phone__icontains=search))
        results = [
            {
                "id": str(u.id),
                "full_name": u.full_name or "بدون اسم",
                "phone": mask_phone_number(u.phone),
                "roles": sorted(u.role_codes),
            }
            for u in qs[:60]
        ]
        return api_success(results)


class AdminNotificationRetryView(APIView):
    """Retry sending a failed notification."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        notif = get_object_or_404(Notification, pk=pk)
        notif.status = Notification.Status.SENT
        resp = dict(notif.provider_response or {})
        resp["retried_at"] = timezone.now().isoformat()
        resp["retried_by"] = request.user.phone
        notif.provider_response = resp
        notif.save(update_fields=["status", "provider_response", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="NOTIFICATION_RETRIED",
            entity_type="Notification",
            entity_id=str(notif.id),
            after={"status": notif.status},
            request=request,
        )
        return api_success(NotificationSerializer(notif).data)


class AdminNotificationDeleteView(APIView):
    """Delete a single notification log entry."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def delete(self, request, pk):
        notif = get_object_or_404(Notification, pk=pk)
        notif.delete()
        return api_success({"deleted": True, "id": str(pk)})


class AdminNotificationMarkAllReadView(APIView):
    """Mark all unread SENT notifications as READ."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        updated = Notification.objects.filter(
            status__in=[Notification.Status.QUEUED, Notification.Status.SENT]
        ).update(status=Notification.Status.READ, read_at=timezone.now())
        return api_success({"marked_count": updated})


class AdminNotificationExportView(APIView):
    """Export filtered notification delivery logs as UTF-8 BOM CSV."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = Notification.objects.select_related("user").order_by("-created_at")
        channel = (request.query_params.get("channel") or "").strip()
        if channel:
            qs = qs.filter(channel=channel)
        status_p = (request.query_params.get("status") or "").strip()
        if status_p:
            qs = qs.filter(status=status_p)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title_ar__icontains=search)
                | Q(body_ar__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
            )

        response = HttpResponse(content_type="text/csv; charset=utf-8-sig")
        response["Content-Disposition"] = 'attachment; filename="jeebli-notifications.csv"'
        response.write("\ufeff")
        writer = csv.writer(response)
        writer.writerow(["المستلم", "الهاتف", "القناة", "الأهمية", "العنوان", "المحتوى", "الحالة", "تاريخ الإرسال"])
        for n in qs[:500]:
            writer.writerow(
                [
                    n.user.full_name or "—",
                    mask_phone_number(n.user.phone),
                    n.channel,
                    n.priority,
                    n.title_ar,
                    n.body_ar,
                    n.status,
                    n.created_at.isoformat(),
                ]
            )
        return response


class AdminNotificationSettingsView(APIView):
    """Read & save notification channel, quiet-hours, and automation triggers."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(_get_notification_settings())

    def put(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError({"settings": "صيغة الإعدادات غير صالحة."})
        merged = _get_notification_settings()
        for bool_k in (
            "push_enabled",
            "in_app_enabled",
            "sms_enabled",
            "quiet_hours_enabled",
            "auto_notify_order_status",
            "auto_notify_wallet_topup",
            "auto_notify_subscription_expiry",
            "auto_notify_rider_docs",
            "auto_notify_delayed_order",
        ):
            if bool_k in request.data:
                merged[bool_k] = bool(request.data[bool_k])
        for str_k in ("sms_sender_id", "quiet_hours_start", "quiet_hours_end"):
            if str_k in request.data:
                merged[str_k] = str(request.data[str_k] or "").strip()

        setting, _ = SystemSetting.objects.get_or_create(
            key="notification_channel_settings",
            defaults={"is_public": False, "description": "إعدادات قنوات وأتمتة الإشعارات"},
        )
        setting.value_json = merged
        setting.save(update_fields=["value_json", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="NOTIFICATION_SETTINGS_UPDATED",
            entity_type="SystemSetting",
            entity_id="notification_channel_settings",
            after=merged,
            request=request,
        )
        return api_success(merged)


class AdminPlatformInboxView(APIView):
    """Live incoming operational alerts inbox for platform administrators."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(build_platform_inbox(request.user, request.query_params))


class AdminPlatformInboxMarkReadView(APIView):
    """Mark one or more platform inbox alert keys as read for the current admin."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        keys: list[str] = []
        single = request.data.get("alert_key")
        multi = request.data.get("alert_keys")
        if isinstance(single, str) and single.strip():
            keys.append(single.strip())
        if isinstance(multi, list):
            for k in multi:
                if isinstance(k, str) and k.strip():
                    keys.append(k.strip())
        unique_keys = list(dict.fromkeys(keys))
        if unique_keys:
            existing = set(
                AdminAlertAck.objects.filter(user=request.user, alert_key__in=unique_keys).values_list(
                    "alert_key", flat=True
                )
            )
            to_create = [
                AdminAlertAck(user=request.user, alert_key=k)
                for k in unique_keys
                if k not in existing
            ]
            if to_create:
                AdminAlertAck.objects.bulk_create(to_create, ignore_conflicts=True)
        inbox = build_platform_inbox(request.user, {"limit": 1})
        return api_success(
            {
                "marked_count": len(unique_keys),
                "unread_count": inbox["summary"]["unread_count"],
            }
        )


class AdminPlatformInboxMarkAllReadView(APIView):
    """Mark all currently active incoming platform alerts as read for this admin."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        all_keys = list(dict.fromkeys(get_all_inbox_alert_keys()))
        existing = set(
            AdminAlertAck.objects.filter(user=request.user, alert_key__in=all_keys).values_list(
                "alert_key", flat=True
            )
        )
        to_create = [
            AdminAlertAck(user=request.user, alert_key=k)
            for k in all_keys
            if k not in existing
        ]
        if to_create:
            AdminAlertAck.objects.bulk_create(to_create, ignore_conflicts=True)
        return api_success({"marked_count": len(to_create), "unread_count": 0})


router = DefaultRouter()
router.register("templates", NotificationTemplateViewSet, basename="notification-template")
router.register("items", NotificationViewSet, basename="notification-item")

class DeviceTokenRegisterView(APIView):
    """Register or refresh an FCM/WebPush device token for the authenticated user and role."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = str(request.data.get("token") or "").strip()
        if len(token) < 12 or len(token) > 512:
            raise ValidationError({"token": "رمز الجهاز غير صالح."})
        role = str(request.data.get("role") or DeviceToken.Role.CUSTOMER).strip().upper()
        if role not in DeviceToken.Role.values:
            raise ValidationError({"role": "الدور غير صالح."})
        platform = str(request.data.get("platform") or DeviceToken.Platform.ANDROID).strip().upper()
        if platform not in DeviceToken.Platform.values:
            raise ValidationError({"platform": "المنصة غير صالحة."})
        device_id = str(request.data.get("device_id") or "").strip()[:120]

        obj, created = DeviceToken.objects.update_or_create(
            token=token,
            defaults={
                "user": request.user,
                "role": role,
                "platform": platform,
                "device_id": device_id,
                "is_active": True,
                "revoked_at": None,
            },
        )
        return api_success(
            {
                "id": str(obj.id),
                "role": obj.role,
                "platform": obj.platform,
                "device_id": obj.device_id,
                "is_active": obj.is_active,
                "fcm_configured": is_fcm_configured(),
            },
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class DeviceTokenUnregisterView(APIView):
    """Revoke one or all Push device tokens for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = str(request.data.get("token") or "").strip()
        device_id = str(request.data.get("device_id") or "").strip()
        if token:
            revoked = DeviceToken.objects.filter(user=request.user, token=token, is_active=True).update(
                is_active=False, revoked_at=timezone.now()
            )
        else:
            revoked = revoke_user_devices(request.user, device_id=device_id)
        return api_success({"revoked": revoked})


class DeviceTokenListView(APIView):
    """List active Push device registrations for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = [
            {
                "id": str(d.id),
                "role": d.role,
                "platform": d.platform,
                "device_id": d.device_id,
                "is_active": d.is_active,
                "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None,
            }
            for d in DeviceToken.objects.filter(user=request.user, is_active=True)[:20]
        ]
        return api_success({"devices": rows, "fcm_configured": is_fcm_configured()})


urlpatterns = [
    path("admin/inbox/", AdminPlatformInboxView.as_view(), name="notifications-admin-inbox"),
    path(
        "admin/inbox/mark-read/",
        AdminPlatformInboxMarkReadView.as_view(),
        name="notifications-admin-inbox-mark-read",
    ),
    path(
        "admin/inbox/mark-all-read/",
        AdminPlatformInboxMarkAllReadView.as_view(),
        name="notifications-admin-inbox-mark-all-read",
    ),
    path("admin/stats/", AdminNotificationStatsView.as_view(), name="notifications-admin-stats"),
    path("admin/campaigns/", AdminNotificationCampaignListView.as_view(), name="notifications-admin-campaigns"),
    path(
        "admin/campaigns/<uuid:pk>/resend/",
        AdminNotificationCampaignResendView.as_view(),
        name="notifications-admin-campaign-resend",
    ),
    path("admin/recipients/", AdminNotificationRecipientsView.as_view(), name="notifications-admin-recipients"),
    path("admin/items/<uuid:pk>/retry/", AdminNotificationRetryView.as_view(), name="notifications-admin-item-retry"),
    path("admin/items/<uuid:pk>/", AdminNotificationDeleteView.as_view(), name="notifications-admin-item-delete"),
    path(
        "admin/items/mark-all-read/",
        AdminNotificationMarkAllReadView.as_view(),
        name="notifications-admin-mark-all-read",
    ),
    path("admin/items/export/", AdminNotificationExportView.as_view(), name="notifications-admin-export"),
    path("admin/settings/", AdminNotificationSettingsView.as_view(), name="notifications-admin-settings"),
    path("admin/media/", AdminNotificationMediaUploadView.as_view(), name="notifications-admin-media"),
    path("admin/broadcast-advanced/", AdminAdvancedBroadcastView.as_view(), name="notifications-admin-broadcast-advanced"),
    path("admin/scheduled/", AdminScheduledCampaignsView.as_view(), name="notifications-admin-scheduled"),
    path("admin/scheduled/<str:sched_id>/", AdminScheduledCampaignActionView.as_view(), name="notifications-admin-scheduled-action"),
    path("admin/auto-triggers/", AdminAutoTriggersView.as_view(), name="notifications-admin-auto-triggers"),
    path("my/", CustomerMyNotificationsView.as_view(), name="notifications-customer-my"),
    path("my/mark-all-read/", CustomerMarkAllNotificationsReadView.as_view(), name="notifications-customer-mark-all-read"),
    path("my/<uuid:pk>/read/", CustomerMarkNotificationReadView.as_view(), name="notifications-customer-mark-read"),
    path("devices/", DeviceTokenListView.as_view(), name="notifications-devices-list"),
    path("devices/register/", DeviceTokenRegisterView.as_view(), name="notifications-devices-register"),
    path("devices/unregister/", DeviceTokenUnregisterView.as_view(), name="notifications-devices-unregister"),
    path("", include(router.urls)),
]