"""NotificationTemplate, NotificationCampaign, and deduplicated Notification delivery models."""

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class NotificationTemplate(UUIDTimeStampedModel):
    class Channel(models.TextChoices):
        PUSH = "PUSH", "إشعار فوري"
        SMS = "SMS", "رسالة نصية"
        IN_APP = "IN_APP", "داخل التطبيق"

    code = models.CharField(max_length=60, unique=True)
    event_type = models.CharField(max_length=60)
    channel = models.CharField(max_length=16, choices=Channel.choices, default=Channel.PUSH)
    title_ar = models.CharField(max_length=160)
    body_ar = models.TextField()
    title_en = models.CharField(max_length=160, blank=True)
    body_en = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "notifications_templates"
        ordering = ["code"]


class NotificationCampaign(UUIDTimeStampedModel):
    """Stores broadcast campaigns sent from Admin Notification Studio."""

    batch_id = models.CharField(max_length=40, unique=True)
    title_ar = models.CharField(max_length=160)
    body_ar = models.TextField()
    channel = models.CharField(
        max_length=16,
        choices=NotificationTemplate.Channel.choices,
        default=NotificationTemplate.Channel.PUSH,
    )
    audience_segment = models.CharField(max_length=32, default="ALL")
    audience_label = models.CharField(max_length=160, blank=True, default="")
    city_filter = models.CharField(max_length=80, blank=True, default="")
    priority = models.CharField(max_length=16, default="NORMAL")
    action_url = models.CharField(max_length=255, blank=True, default="")
    sent_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_notification_campaigns",
    )

    class Meta:
        db_table = "notifications_campaigns"
        ordering = ["-created_at"]


class Notification(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        QUEUED = "QUEUED", "بالانتظار"
        SENT = "SENT", "مُرسل"
        FAILED = "FAILED", "فشل"
        READ = "READ", "مقروء"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    campaign = models.ForeignKey(
        NotificationCampaign,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications",
    )
    channel = models.CharField(
        max_length=16, choices=NotificationTemplate.Channel.choices, default=NotificationTemplate.Channel.PUSH
    )
    event_type = models.CharField(max_length=60)
    dedup_key = models.CharField(max_length=140, unique=True)
    title_ar = models.CharField(max_length=160)
    body_ar = models.TextField()
    priority = models.CharField(max_length=16, blank=True, default="NORMAL")
    action_url = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.SENT)
    provider_response = models.JSONField(default=dict)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_items"
        ordering = ["-created_at"]


class AdminAlertAck(UUIDTimeStampedModel):
    """Tracks which incoming platform alerts an admin user has marked as read."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="acked_platform_alerts",
    )
    alert_key = models.CharField(max_length=160, db_index=True)
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "notifications_admin_alert_acks"
        ordering = ["-read_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "alert_key"], name="uniq_admin_alert_ack")
        ]


class DeviceToken(UUIDTimeStampedModel):
    """Stores per-account, per-role FCM/WebPush device tokens with explicit revocation on logout/delete."""

    class Role(models.TextChoices):
        CUSTOMER = "CUSTOMER", "عميل"
        MERCHANT = "MERCHANT", "مطعم"
        RIDER = "RIDER", "مندوب"
        ADMIN = "ADMIN", "إدارة"

    class Platform(models.TextChoices):
        ANDROID = "ANDROID", "أندرويد"
        IOS = "IOS", "آيفون"
        WEB = "WEB", "ويب"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="device_tokens",
    )
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.CUSTOMER, db_index=True)
    platform = models.CharField(max_length=16, choices=Platform.choices, default=Platform.ANDROID)
    token = models.CharField(max_length=512, unique=True)
    device_id = models.CharField(max_length=120, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notifications_device_tokens"
        ordering = ["-last_seen_at"]