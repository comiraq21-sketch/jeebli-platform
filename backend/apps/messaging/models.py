"""Order-scoped Chats, Messages, MessageAttachments, and CallLogs."""

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import UUIDTimeStampedModel
from apps.orders.models import Order


class Chat(UUIDTimeStampedModel):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="chat")
    is_locked = models.BooleanField(default=False)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "messaging_chats"


class Message(UUIDTimeStampedModel):
    class MessageType(models.TextChoices):
        TEXT = "TEXT", "نص"
        IMAGE = "IMAGE", "صورة"
        AUDIO = "AUDIO", "رسالة صوتية"
        SYSTEM = "SYSTEM", "نظام"

    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sent_messages")
    message_type = models.CharField(max_length=16, choices=MessageType.choices, default=MessageType.TEXT)
    body = models.TextField(blank=True)
    client_msg_id = models.CharField(max_length=80, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "messaging_messages"
        ordering = ["created_at"]


class MessageAttachment(UUIDTimeStampedModel):
    class AttachmentType(models.TextChoices):
        IMAGE = "IMAGE", "صورة"
        AUDIO = "AUDIO", "ملف صوتي"
        RECEIPT = "RECEIPT", "إيصال"

    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="attachments")
    attachment_type = models.CharField(max_length=16, choices=AttachmentType.choices)
    file_url = models.URLField()
    mime_type = models.CharField(max_length=64)
    size_bytes = models.PositiveIntegerField(default=0)
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        db_table = "messaging_attachments"


class CallLog(UUIDTimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="call_logs")
    caller = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="outgoing_calls"
    )
    callee = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="incoming_calls"
    )
    provider = models.CharField(max_length=40, default="disabled")
    masked_number = models.CharField(max_length=32, blank=True)
    status = models.CharField(max_length=24, default="INITIATED")
    duration_seconds = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "messaging_call_logs"
        ordering = ["-created_at"]


class LiveChatThread(UUIDTimeStampedModel):
    """Direct real-time support conversation between platform users/partners and support team."""

    class ParticipantType(models.TextChoices):
        CUSTOMER = "CUSTOMER", "عميل"
        RIDER = "RIDER", "مندوب"
        RESTAURANT = "RESTAURANT", "مطعم"
        SUPERMARKET = "SUPERMARKET", "سوبر ماركت"
        MARKET = "MARKET", "سوق"
        GROCERY = "GROCERY", "بقالة"
        MERCHANT = "MERCHANT", "متجر"

    class Status(models.TextChoices):
        OPEN = "OPEN", "مفتوحة"
        PENDING = "PENDING", "بانتظار رد المستخدم"
        RESOLVED = "RESOLVED", "تم الحل"
        CLOSED = "CLOSED", "مغلقة"

    class Priority(models.TextChoices):
        NORMAL = "NORMAL", "عادية"
        HIGH = "HIGH", "عالية"
        URGENT = "URGENT", "عاجلة"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="live_chat_threads",
    )
    participant_type = models.CharField(
        max_length=24,
        choices=ParticipantType.choices,
        default=ParticipantType.CUSTOMER,
    )
    store = models.ForeignKey(
        "merchants.MerchantStore",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="live_chat_threads",
    )
    order = models.ForeignKey(
        Order,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="live_chat_threads",
    )
    subject = models.CharField(max_length=160, blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    priority = models.CharField(max_length=16, choices=Priority.choices, default=Priority.NORMAL)
    assigned_admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_live_chats",
    )
    last_message_preview = models.CharField(max_length=240, blank=True, default="")
    last_message_at = models.DateTimeField(default=timezone.now, db_index=True)
    unread_admin_count = models.PositiveIntegerField(default=0)
    unread_user_count = models.PositiveIntegerField(default=0)
    tags_json = models.JSONField(default=list, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "messaging_live_chat_threads"
        ordering = ["-last_message_at", "-created_at"]


class LiveChatMessage(UUIDTimeStampedModel):
    """Single message or attachment in a live support chat thread."""

    class SenderSide(models.TextChoices):
        USER = "USER", "مستخدم"
        ADMIN = "ADMIN", "فريق الدعم"
        SYSTEM = "SYSTEM", "نظام"

    class MessageType(models.TextChoices):
        TEXT = "TEXT", "نص"
        IMAGE = "IMAGE", "صورة"
        FILE = "FILE", "ملف"
        AUDIO = "AUDIO", "بصمة صوتية"
        SYSTEM = "SYSTEM", "نظام"

    thread = models.ForeignKey(
        LiveChatThread,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="live_chat_messages",
    )
    sender_side = models.CharField(
        max_length=16,
        choices=SenderSide.choices,
        default=SenderSide.USER,
    )
    message_type = models.CharField(
        max_length=16,
        choices=MessageType.choices,
        default=MessageType.TEXT,
    )
    body = models.TextField(blank=True, default="")
    attachment = models.FileField(upload_to="live_chat/%Y/%m/", null=True, blank=True)
    attachment_name = models.CharField(max_length=180, blank=True, default="")
    attachment_duration_seconds = models.PositiveIntegerField(null=True, blank=True)
    is_internal_note = models.BooleanField(default=False)
    client_msg_id = models.CharField(max_length=80, blank=True, default="")
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "messaging_live_chat_messages"
        ordering = ["created_at"]
