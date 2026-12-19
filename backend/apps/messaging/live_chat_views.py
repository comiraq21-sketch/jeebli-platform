"""Live Support Chat views connecting Customers, Riders, Restaurants, Supermarkets, Markets & Groceries with Platform Support."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import PLATFORM_ADMIN_ROLES, RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin, require_admin_permission
from apps.accounts.rbac import mask_phone_for_viewer
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.merchants.models import MerchantStore
from apps.merchants.permissions import is_platform_admin
from apps.messaging.models import LiveChatMessage, LiveChatThread
from apps.notifications.services import send_notification
from apps.orders.models import Order
from apps.support.models import Complaint, SupportTicket
from apps.support.system_settings_views import get_live_chat_config
from apps.wallets.models import Wallet

PARTICIPANT_LABELS: dict[str, str] = {
    LiveChatThread.ParticipantType.CUSTOMER: "عميل",
    LiveChatThread.ParticipantType.RIDER: "مندوب",
    LiveChatThread.ParticipantType.RESTAURANT: "مطعم",
    LiveChatThread.ParticipantType.SUPERMARKET: "سوبر ماركت",
    LiveChatThread.ParticipantType.MARKET: "سوق",
    LiveChatThread.ParticipantType.GROCERY: "بقالة",
    LiveChatThread.ParticipantType.MERCHANT: "متجر",
}

STATUS_LABELS: dict[str, str] = {
    LiveChatThread.Status.OPEN: "مفتوحة",
    LiveChatThread.Status.PENDING: "بانتظار رد المستخدم",
    LiveChatThread.Status.RESOLVED: "تم الحل",
    LiveChatThread.Status.CLOSED: "مغلقة",
}

PRIORITY_LABELS: dict[str, str] = {
    LiveChatThread.Priority.NORMAL: "عادية",
    LiveChatThread.Priority.HIGH: "عالية",
    LiveChatThread.Priority.URGENT: "عاجلة",
}

ALLOWED_ATTACHMENT_EXTS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".pdf",
    ".txt",
    ".doc",
    ".docx",
    ".webm",
    ".ogg",
    ".mp3",
    ".m4a",
    ".wav",
    ".aac",
    ".opus",
}
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
AUDIO_EXTS = {".webm", ".ogg", ".mp3", ".m4a", ".wav", ".aac", ".opus"}
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024


def _resolve_participant_info(user: User, explicit_type: str | None = None) -> tuple[str, MerchantStore | None]:
    store = (
        MerchantStore.objects.filter(
            Q(merchant__user=user) | Q(staff_members__user=user, staff_members__is_active=True)
        )
        .select_related("merchant")
        .first()
    )

    if explicit_type and explicit_type in LiveChatThread.ParticipantType.values:
        return explicit_type, store

    if store is not None:
        st_map = {
            MerchantStore.StoreType.RESTAURANT: LiveChatThread.ParticipantType.RESTAURANT,
            MerchantStore.StoreType.SUPERMARKET: LiveChatThread.ParticipantType.SUPERMARKET,
            MerchantStore.StoreType.MARKET: LiveChatThread.ParticipantType.MARKET,
            MerchantStore.StoreType.GROCERY: LiveChatThread.ParticipantType.GROCERY,
        }
        return st_map.get(store.store_type, LiveChatThread.ParticipantType.MERCHANT), store

    is_rider = hasattr(user, "rider_profile") or user.user_roles.filter(role__code=RoleCode.RIDER).exists()
    if is_rider:
        return LiveChatThread.ParticipantType.RIDER, None

    return LiveChatThread.ParticipantType.CUSTOMER, None


def _serialize_thread(thread: LiveChatThread, viewer: User | None = None) -> dict:
    user = thread.user
    store = thread.store
    order = thread.order
    assigned = thread.assigned_admin
    masked_phone = (
        user.phone
        if (not user or viewer is None or viewer.id == user.id)
        else mask_phone_for_viewer(user.phone, viewer)
    )
    return {
        "id": str(thread.id),
        "user_id": str(thread.user_id),
        "user_name": (user.full_name or masked_phone) if user else "مستخدم",
        "user_phone": masked_phone if user else "",
        "participant_type": thread.participant_type,
        "participant_type_ar": PARTICIPANT_LABELS.get(thread.participant_type, thread.participant_type),
        "store_id": str(store.id) if store else None,
        "store_name": store.name_ar if store else "",
        "order_id": str(order.id) if order else None,
        "order_number": order.order_number if order else "",
        "subject": thread.subject,
        "status": thread.status,
        "status_ar": STATUS_LABELS.get(thread.status, thread.status),
        "priority": thread.priority,
        "priority_ar": PRIORITY_LABELS.get(thread.priority, thread.priority),
        "assigned_admin_id": str(assigned.id) if assigned else None,
        "assigned_admin_name": (assigned.full_name or assigned.phone) if assigned else "",
        "last_message_preview": thread.last_message_preview,
        "last_message_at": thread.last_message_at.isoformat() if thread.last_message_at else None,
        "unread_admin_count": thread.unread_admin_count,
        "unread_user_count": thread.unread_user_count,
        "tags_json": thread.tags_json or [],
        "resolved_at": thread.resolved_at.isoformat() if thread.resolved_at else None,
        "created_at": thread.created_at.isoformat(),
    }


def _serialize_message(msg: LiveChatMessage, request=None) -> dict:
    att_url = ""
    if msg.attachment:
        try:
            att_url = msg.attachment.url
            if request is not None and att_url.startswith("/"):
                att_url = request.build_absolute_uri(att_url)
        except Exception:
            att_url = ""
    sender = msg.sender
    return {
        "id": str(msg.id),
        "thread_id": str(msg.thread_id),
        "sender_id": str(msg.sender_id) if msg.sender_id else None,
        "sender_name": (sender.full_name or sender.phone) if sender else (
            "النظام" if msg.sender_side == LiveChatMessage.SenderSide.SYSTEM else "فريق الدعم"
        ),
        "sender_side": msg.sender_side,
        "message_type": msg.message_type,
        "body": msg.body,
        "attachment_url": att_url,
        "attachment_name": msg.attachment_name,
        "attachment_duration_seconds": msg.attachment_duration_seconds,
        "is_internal_note": msg.is_internal_note,
        "client_msg_id": msg.client_msg_id,
        "read_at": msg.read_at.isoformat() if msg.read_at else None,
        "created_at": msg.created_at.isoformat(),
    }


def _build_user_context(thread: LiveChatThread, viewer: User | None = None) -> dict:
    user = thread.user
    store = thread.store
    if store is None:
        _, store = _resolve_participant_info(user)

    roles = list(user.user_roles.values_list("role__code", flat=True))
    rider_info = None
    rider_prof = getattr(user, "rider_profile", None)
    if rider_prof is not None:
        rider_info = {
            "id": str(rider_prof.id),
            "status": rider_prof.status,
            "is_online": bool(rider_prof.is_online),
            "vehicle_type": rider_prof.vehicle_type,
            "plate_number": rider_prof.plate_number,
            "city_name": rider_prof.city_name,
        }

    store_info = None
    if store is not None:
        store_info = {
            "id": str(store.id),
            "name_ar": store.name_ar,
            "store_type": store.store_type,
            "is_active": store.is_active,
            "branches_count": store.branches.count(),
        }

    wallet = None
    if store is not None:
        wallet = Wallet.objects.filter(owner_store=store).first()
    if wallet is None:
        wallet = Wallet.objects.filter(owner_user=user).first()

    recent_orders_qs = Order.objects.filter(
        Q(customer=user)
        | (Q(rider=rider_prof) if rider_prof is not None else Q(pk__isnull=True))
        | (Q(branch__store=store) if store is not None else Q(pk__isnull=True))
    ).order_by("-created_at")[:5]

    recent_orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "status": o.status,
            "total_iqd": o.total_iqd,
            "created_at": o.created_at.isoformat(),
        }
        for o in recent_orders_qs
    ]
    if thread.order is not None and not any(ro["id"] == str(thread.order.id) for ro in recent_orders):
        recent_orders.insert(
            0,
            {
                "id": str(thread.order.id),
                "order_number": thread.order.order_number,
                "status": thread.order.status,
                "total_iqd": thread.order.total_iqd,
                "created_at": thread.order.created_at.isoformat(),
            },
        )

    open_tickets_count = SupportTicket.objects.filter(
        user=user, status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS]
    ).count()
    open_complaints_count = Complaint.objects.filter(
        complainant=user, status__in=[Complaint.Status.OPEN, Complaint.Status.INVESTIGATING]
    ).count()

    masked_phone = (
        user.phone
        if (viewer is None or viewer.id == user.id)
        else mask_phone_for_viewer(user.phone, viewer)
    )
    from apps.accounts.rbac import mask_email_address

    return {
        "user": {
            "id": str(user.id),
            "full_name": user.full_name or masked_phone,
            "phone": masked_phone,
            "email": mask_email_address(user.email) if user.email else "",
            "is_active": user.is_active,
            "roles": roles,
            "joined_at": user.created_at.isoformat(),
        },
        "store": store_info,
        "rider": rider_info,
        "wallet": {
            "available_balance_iqd": wallet.available_balance_iqd if wallet else 0,
            "held_balance_iqd": wallet.held_balance_iqd if wallet else 0,
        },
        "recent_orders": recent_orders,
        "open_tickets_count": open_tickets_count,
        "open_complaints_count": open_complaints_count,
    }


def _post_message_to_thread(
    *,
    thread: LiveChatThread,
    sender: User,
    is_admin: bool,
    body: str,
    attachment=None,
    is_internal_note: bool = False,
    client_msg_id: str = "",
    duration_seconds: int | None = None,
    request=None,
) -> tuple[LiveChatMessage, bool]:
    chat_cfg = get_live_chat_config()
    if not is_admin and not chat_cfg.get("enabled", True):
        raise ValidationError({"live_chat": "خدمة الدردشة المباشرة متوقفة مؤقتاً من قبل الإدارة."})

    body_clean = (body or "").strip()
    if not body_clean and attachment is None:
        raise ValidationError({"body": "يرجى كتابة رسالة أو إرفاق ملف."})

    max_len = int(chat_cfg.get("max_message_length") or 2000)
    if len(body_clean) > max_len:
        raise ValidationError({"body": f"طول الرسالة يتجاوز الحد الأقصى ({max_len} حرف)."})

    if client_msg_id:
        existing = LiveChatMessage.objects.filter(
            thread=thread, sender=sender, client_msg_id=client_msg_id
        ).first()
        if existing is not None:
            return existing, False

    msg_type = LiveChatMessage.MessageType.TEXT
    att_name = ""
    stored_duration: int | None = None
    if attachment is not None:
        ext = Path(attachment.name or "").suffix.lower()
        content_type = str(getattr(attachment, "content_type", "") or "").lower()
        is_audio = ext in AUDIO_EXTS or content_type.startswith("audio/")

        if ext and ext not in ALLOWED_ATTACHMENT_EXTS and not is_audio:
            raise ValidationError({"attachment": "صيغة المرفق غير مدعومة."})
        if not ext and not is_audio:
            raise ValidationError({"attachment": "صيغة المرفق غير مدعومة."})

        max_bytes = int(chat_cfg.get("max_attachment_mb") or 10) * 1024 * 1024
        if attachment.size > max_bytes:
            raise ValidationError(
                {"attachment": f"حجم المرفق يتجاوز الحد المسموح ({chat_cfg.get('max_attachment_mb', 10)} ميغابايت)."}
            )

        if is_audio:
            if not chat_cfg.get("allow_voice_messages", True):
                raise ValidationError({"attachment": "إرسال البصمات الصوتية معطّل حالياً من إعدادات الدردشة."})
            max_dur = int(chat_cfg.get("max_voice_duration_sec") or 120)
            if duration_seconds is not None and duration_seconds > max_dur:
                raise ValidationError(
                    {"duration_seconds": f"مدة البصمة الصوتية تتجاوز الحد الأقصى ({max_dur} ثانية)."}
                )
            msg_type = LiveChatMessage.MessageType.AUDIO
            att_name = (attachment.name or "voice-note.webm")[:180]
            stored_duration = max(1, int(duration_seconds)) if duration_seconds else None
        else:
            if not chat_cfg.get("allow_attachments", True):
                raise ValidationError({"attachment": "إرسال المرفقات معطّل حالياً من إعدادات الدردشة."})
            if chat_cfg.get("allow_images_only", False) and ext not in IMAGE_EXTS:
                raise ValidationError({"attachment": "يُسمح بإرفاق الصور فقط حسب إعدادات الدردشة."})
            att_name = (attachment.name or "file")[:180]
            msg_type = (
                LiveChatMessage.MessageType.IMAGE
                if ext in IMAGE_EXTS
                else LiveChatMessage.MessageType.FILE
            )

    sender_side = (
        LiveChatMessage.SenderSide.ADMIN if is_admin else LiveChatMessage.SenderSide.USER
    )
    internal_flag = bool(is_internal_note and is_admin)

    with transaction.atomic():
        msg = LiveChatMessage.objects.create(
            thread=thread,
            sender=sender,
            sender_side=sender_side,
            message_type=msg_type,
            body=body_clean,
            attachment=attachment,
            attachment_name=att_name,
            attachment_duration_seconds=stored_duration,
            is_internal_note=internal_flag,
            client_msg_id=client_msg_id,
        )

        if not internal_flag:
            now = timezone.now()
            if msg_type == LiveChatMessage.MessageType.AUDIO:
                preview = (
                    f"🎤 رسالة صوتية ({stored_duration} ث)"
                    if stored_duration
                    else "🎤 رسالة صوتية"
                )
            else:
                preview = body_clean or (f"مرفق: {att_name}" if att_name else "رسالة جديدة")
            thread.last_message_preview = preview[:235]
            thread.last_message_at = now
            update_fields = ["last_message_preview", "last_message_at", "updated_at"]

            if is_admin:
                thread.unread_user_count = int(thread.unread_user_count or 0) + 1
                update_fields.append("unread_user_count")
                if chat_cfg.get("auto_assign_on_reply", True) and thread.assigned_admin_id is None:
                    thread.assigned_admin = sender
                    update_fields.append("assigned_admin")
                if thread.status in (LiveChatThread.Status.RESOLVED, LiveChatThread.Status.CLOSED):
                    thread.status = LiveChatThread.Status.OPEN
                    update_fields.append("status")
            else:
                thread.unread_admin_count = int(thread.unread_admin_count or 0) + 1
                update_fields.append("unread_admin_count")
                if thread.status in (LiveChatThread.Status.PENDING, LiveChatThread.Status.RESOLVED):
                    thread.status = LiveChatThread.Status.OPEN
                    update_fields.append("status")

            thread.save(update_fields=update_fields)

    if is_admin and not internal_flag and chat_cfg.get("notify_user_on_admin_reply", True):
        notif_body = (
            "أرسل فريق الدعم رسالة صوتية 🎤"
            if msg_type == LiveChatMessage.MessageType.AUDIO
            else (body_clean or f"أرسل فريق الدعم مرفقاً: {att_name}")
        )
        send_notification(
            user=thread.user,
            channel="PUSH",
            event_type="LIVE_CHAT_REPLY",
            dedup_key=f"live-chat-msg:{msg.id}",
            title_ar="رد جديد من فريق دعم جيبلي",
            body_ar=notif_body[:140],
            priority="HIGH",
            action_url=f"/live-chat/{thread.id}",
        )

    return msg, True


def _is_within_working_hours(start_hhmm: str, end_hhmm: str) -> bool:
    cur = timezone.localtime().strftime("%H:%M")
    s = str(start_hhmm or "00:00")[:5]
    e = str(end_hhmm or "23:59")[:5]
    if s <= e:
        return s <= cur <= e
    return cur >= s or cur <= e


class UserLiveChatThreadsView(APIView):
    """App users (Customer, Rider, Restaurant, Supermarket, Market, Grocery) list or start direct live chats."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        threads = (
            LiveChatThread.objects.filter(user=request.user)
            .select_related("user", "store", "order", "assigned_admin")
            .order_by("-last_message_at", "-created_at")[:40]
        )
        return api_success([_serialize_thread(t) for t in threads])

    def post(self, request):
        chat_cfg = get_live_chat_config()
        if not chat_cfg.get("enabled", True):
            raise ValidationError({"live_chat": "خدمة الدردشة المباشرة متوقفة مؤقتاً من قبل الإدارة."})

        data = request.data if isinstance(request.data, dict) else {}
        explicit_type = str(data.get("participant_type") or "").strip() or None
        ptype, store = _resolve_participant_info(request.user, explicit_type)

        if ptype == LiveChatThread.ParticipantType.CUSTOMER and not chat_cfg.get("allow_customers", True):
            raise ValidationError({"participant_type": "الدردشة المباشرة للعملاء معطلة حالياً."})
        if ptype == LiveChatThread.ParticipantType.RIDER and not chat_cfg.get("allow_riders", True):
            raise ValidationError({"participant_type": "الدردشة المباشرة للمناديب معطلة حالياً."})
        if ptype == LiveChatThread.ParticipantType.RESTAURANT and not chat_cfg.get("allow_restaurants", True):
            raise ValidationError({"participant_type": "الدردشة المباشرة للمطاعم معطلة حالياً."})
        if ptype in {
            LiveChatThread.ParticipantType.SUPERMARKET,
            LiveChatThread.ParticipantType.MARKET,
            LiveChatThread.ParticipantType.GROCERY,
            LiveChatThread.ParticipantType.MERCHANT,
        } and not chat_cfg.get("allow_markets", True):
            raise ValidationError({"participant_type": "الدردشة المباشرة للمتاجر والأسواق معطلة حالياً."})

        reuse_open = (
            bool(data.get("reuse_open"))
            if "reuse_open" in data
            else bool(chat_cfg.get("reuse_open_thread", True))
        )
        subject = str(data.get("subject") or "").strip()[:160]
        priority = str(data.get("priority") or LiveChatThread.Priority.NORMAL).strip()
        if priority not in LiveChatThread.Priority.values:
            priority = LiveChatThread.Priority.NORMAL
        initial_message = str(data.get("initial_message") or "").strip()

        order_obj = None
        order_id = data.get("order_id")
        if order_id:
            order_obj = Order.objects.filter(id=order_id).first()
            if order_obj is None:
                raise ValidationError({"order_id": "الطلب المحدد غير موجود."})

        thread = None
        if reuse_open:
            thread = (
                LiveChatThread.objects.filter(
                    user=request.user,
                    status__in=[LiveChatThread.Status.OPEN, LiveChatThread.Status.PENDING],
                )
                .select_related("user", "store", "order", "assigned_admin")
                .first()
            )

        created_new = False
        if thread is None:
            created_new = True
            thread = LiveChatThread.objects.create(
                user=request.user,
                participant_type=ptype,
                store=store,
                order=order_obj,
                subject=subject or f"محادثة مباشرة — {PARTICIPANT_LABELS.get(ptype, 'مستخدم')}",
                priority=priority,
                last_message_preview=initial_message[:235] if initial_message else "بدأت محادثة جديدة",
                last_message_at=timezone.now(),
            )
            if chat_cfg.get("auto_welcome_enabled", True) and chat_cfg.get("welcome_message_ar"):
                LiveChatMessage.objects.create(
                    thread=thread,
                    sender=None,
                    sender_side=LiveChatMessage.SenderSide.SYSTEM,
                    message_type=LiveChatMessage.MessageType.SYSTEM,
                    body=str(chat_cfg["welcome_message_ar"]).strip(),
                )
            if (
                chat_cfg.get("working_hours_enabled", False)
                and not _is_within_working_hours(
                    chat_cfg.get("working_hours_start", "08:00"),
                    chat_cfg.get("working_hours_end", "23:59"),
                )
                and chat_cfg.get("offline_auto_reply_ar")
            ):
                LiveChatMessage.objects.create(
                    thread=thread,
                    sender=None,
                    sender_side=LiveChatMessage.SenderSide.SYSTEM,
                    message_type=LiveChatMessage.MessageType.SYSTEM,
                    body=str(chat_cfg["offline_auto_reply_ar"]).strip(),
                )

        if initial_message:
            _post_message_to_thread(
                thread=thread,
                sender=request.user,
                is_admin=False,
                body=initial_message,
                request=request,
            )

        thread.refresh_from_db()
        return api_success(
            {
                "thread": _serialize_thread(thread),
                "created": created_new,
            },
            status_code=201 if created_new else 200,
        )


class LiveChatThreadMessagesView(APIView):
    """Read or post messages in a live chat thread (participant or platform admin)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_authorized_thread(self, user: User, thread_id) -> tuple[LiveChatThread, bool]:
        thread = get_object_or_404(
            LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin"),
            id=thread_id,
        )
        admin_flag = is_platform_admin(user)
        if thread.user_id != user.id and not admin_flag:
            raise PermissionDenied("لا تملك صلاحية الوصول إلى هذه المحادثة المباشرة.")
        return thread, admin_flag

    def get(self, request, thread_id):
        thread, is_admin = self._get_authorized_thread(request.user, thread_id)
        peek = str(request.query_params.get("peek") or "") in {"1", "true"}
        now = timezone.now()

        if not peek:
            if is_admin:
                thread.messages.filter(
                    sender_side=LiveChatMessage.SenderSide.USER,
                    read_at__isnull=True,
                ).update(read_at=now)
                if thread.unread_admin_count > 0:
                    thread.unread_admin_count = 0
                    thread.save(update_fields=["unread_admin_count", "updated_at"])
            else:
                thread.messages.filter(
                    sender_side=LiveChatMessage.SenderSide.ADMIN,
                    is_internal_note=False,
                    read_at__isnull=True,
                ).update(read_at=now)
                if thread.unread_user_count > 0:
                    thread.unread_user_count = 0
                    thread.save(update_fields=["unread_user_count", "updated_at"])

        msgs_qs = thread.messages.select_related("sender").all()
        if not is_admin:
            msgs_qs = msgs_qs.filter(is_internal_note=False)

        return api_success(
            {
                "thread": _serialize_thread(thread),
                "messages": [_serialize_message(m, request) for m in msgs_qs],
            }
        )

    def post(self, request, thread_id):
        thread, is_admin = self._get_authorized_thread(request.user, thread_id)
        if thread.status == LiveChatThread.Status.CLOSED and not is_admin:
            raise ValidationError({"thread": "هذه المحادثة مغلقة حالياً. يمكنك فتح محادثة جديدة."})

        body = str(request.data.get("body") or "")
        attachment = request.FILES.get("attachment") or request.FILES.get("file")
        raw_internal = request.data.get("is_internal_note", False)
        is_internal = str(raw_internal).lower() in {"1", "true", "yes"} if isinstance(raw_internal, str) else bool(raw_internal)
        if is_internal and is_admin and not get_live_chat_config().get("allow_internal_notes", True):
            raise ValidationError({"is_internal_note": "الملاحظات الداخلية معطلة حالياً في إعدادات الدردشة."})
        client_msg_id = str(request.data.get("client_msg_id") or "").strip()[:80]
        raw_duration = request.data.get("duration_seconds")
        duration_seconds: int | None = None
        if raw_duration not in (None, ""):
            try:
                duration_seconds = int(raw_duration)
            except (TypeError, ValueError):
                duration_seconds = None

        msg, created = _post_message_to_thread(
            thread=thread,
            sender=request.user,
            is_admin=is_admin,
            body=body,
            attachment=attachment,
            is_internal_note=is_internal,
            client_msg_id=client_msg_id,
            duration_seconds=duration_seconds,
            request=request,
        )
        thread.refresh_from_db()
        return api_success(
            {
                "message": _serialize_message(msg, request),
                "thread": _serialize_thread(thread),
            },
            status_code=201 if created else 200,
        )


class AdminLiveChatSummaryView(APIView):
    """Live Chat counters and top recent conversations for Topbar Quick Chat Popup & Dashboard."""

    permission_classes = [IsAuthenticated, require_admin_permission("live_chat.view")]

    def get(self, request):
        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        total_unread_messages = (
            LiveChatThread.objects.aggregate(s=Sum("unread_admin_count")).get("s") or 0
        )
        unread_threads_count = LiveChatThread.objects.filter(unread_admin_count__gt=0).count()
        open_count = LiveChatThread.objects.filter(status=LiveChatThread.Status.OPEN).count()
        pending_count = LiveChatThread.objects.filter(status=LiveChatThread.Status.PENDING).count()
        urgent_count = LiveChatThread.objects.filter(
            priority=LiveChatThread.Priority.URGENT,
            status__in=[LiveChatThread.Status.OPEN, LiveChatThread.Status.PENDING],
        ).count()
        resolved_today_count = LiveChatThread.objects.filter(
            status=LiveChatThread.Status.RESOLVED,
            resolved_at__gte=today_start,
        ).count()

        by_type_rows = LiveChatThread.objects.values("participant_type").annotate(cnt=Count("id"))
        by_participant_type = {r["participant_type"]: r["cnt"] for r in by_type_rows}

        recent_threads = (
            LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin")
            .order_by("-unread_admin_count", "-last_message_at")[:15]
        )

        return api_success(
            {
                "total_unread_messages": int(total_unread_messages),
                "unread_threads_count": unread_threads_count,
                "open_count": open_count,
                "pending_count": pending_count,
                "urgent_count": urgent_count,
                "resolved_today_count": resolved_today_count,
                "by_participant_type": by_participant_type,
                "recent_threads": [_serialize_thread(t, viewer=request.user) for t in recent_threads],
                "chat_settings": get_live_chat_config(),
            }
        )


class AdminLiveChatThreadsView(APIView):
    """Filterable Live Chat queue for platform support agents."""

    permission_classes = [IsAuthenticated, require_admin_permission("live_chat.view")]

    def get(self, request):
        qs = LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin").all()

        st = str(request.query_params.get("status") or "").strip().upper()
        if st == "ACTIVE":
            qs = qs.filter(status__in=[LiveChatThread.Status.OPEN, LiveChatThread.Status.PENDING])
        elif st in LiveChatThread.Status.values:
            qs = qs.filter(status=st)

        ptype = str(request.query_params.get("participant_type") or "").strip().upper()
        if ptype == "STORES_ALL":
            qs = qs.filter(
                participant_type__in=[
                    LiveChatThread.ParticipantType.RESTAURANT,
                    LiveChatThread.ParticipantType.SUPERMARKET,
                    LiveChatThread.ParticipantType.MARKET,
                    LiveChatThread.ParticipantType.GROCERY,
                    LiveChatThread.ParticipantType.MERCHANT,
                ]
            )
        elif ptype in LiveChatThread.ParticipantType.values:
            qs = qs.filter(participant_type=ptype)

        if str(request.query_params.get("unread_only") or "") in {"1", "true"}:
            qs = qs.filter(unread_admin_count__gt=0)

        assigned = str(request.query_params.get("assigned") or "").strip().lower()
        if assigned == "me":
            qs = qs.filter(assigned_admin=request.user)
        elif assigned == "unassigned":
            qs = qs.filter(assigned_admin__isnull=True)

        q = str(request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(user__full_name__icontains=q)
                | Q(user__phone__icontains=q)
                | Q(store__name_ar__icontains=q)
                | Q(subject__icontains=q)
                | Q(last_message_preview__icontains=q)
                | Q(order__order_number__icontains=q)
            )

        qs = qs.order_by("-unread_admin_count", "-last_message_at")[:100]
        return api_success([_serialize_thread(t, viewer=request.user) for t in qs])


class AdminLiveChatContactsView(APIView):
    """Search Customers, Riders & Stores (Restaurants/Supermarkets/Markets) to start a proactive chat."""

    permission_classes = [IsAuthenticated, require_admin_permission("live_chat.view")]

    def get(self, request):
        q = str(request.query_params.get("q") or "").strip()
        ptype_filter = str(request.query_params.get("participant_type") or "").strip().upper()

        users_qs = (
            User.objects.exclude(user_roles__role__code__in=PLATFORM_ADMIN_ROLES)
            .filter(is_superuser=False)
            .distinct()
        )
        if q:
            users_qs = users_qs.filter(
                Q(full_name__icontains=q)
                | Q(phone__icontains=q)
                | Q(merchant_profile__stores__name_ar__icontains=q)
            )

        results: list[dict] = []
        for u in users_qs.order_by("-created_at")[:60]:
            ptype, store = _resolve_participant_info(u)
            if ptype_filter == "STORES_ALL":
                if ptype not in {
                    LiveChatThread.ParticipantType.RESTAURANT,
                    LiveChatThread.ParticipantType.SUPERMARKET,
                    LiveChatThread.ParticipantType.MARKET,
                    LiveChatThread.ParticipantType.GROCERY,
                    LiveChatThread.ParticipantType.MERCHANT,
                }:
                    continue
            elif ptype_filter in LiveChatThread.ParticipantType.values and ptype != ptype_filter:
                continue

            results.append(
                {
                    "user_id": str(u.id),
                    "full_name": u.full_name or u.phone,
                    "phone": u.phone,
                    "participant_type": ptype,
                    "participant_type_ar": PARTICIPANT_LABELS.get(ptype, ptype),
                    "store_id": str(store.id) if store else None,
                    "store_name": store.name_ar if store else "",
                    "is_active": u.is_active,
                }
            )
            if len(results) >= 40:
                break

        return api_success(results)


class AdminLiveChatStartView(APIView):
    """Start or reopen a direct live chat with any Customer, Rider, Restaurant, Supermarket, or Market."""

    permission_classes = [IsAuthenticated, require_admin_permission("live_chat.reply")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        user_id = data.get("user_id")
        phone = str(data.get("phone") or "").strip()
        target_user = None
        if user_id:
            target_user = User.objects.filter(id=user_id).first()
        elif phone:
            target_user = User.objects.filter(phone=phone).first()

        if target_user is None:
            raise ValidationError({"user_id": "يرجى اختيار مستخدم أو رقم هاتف صالح."})

        ptype, store = _resolve_participant_info(target_user, data.get("participant_type"))
        subject = str(data.get("subject") or "").strip()[:160]
        priority = str(data.get("priority") or LiveChatThread.Priority.NORMAL).strip()
        if priority not in LiveChatThread.Priority.values:
            priority = LiveChatThread.Priority.NORMAL
        initial_message = str(data.get("initial_message") or "").strip()

        order_obj = None
        if data.get("order_id"):
            order_obj = Order.objects.filter(id=data["order_id"]).first()

        thread = (
            LiveChatThread.objects.filter(
                user=target_user,
                status__in=[LiveChatThread.Status.OPEN, LiveChatThread.Status.PENDING],
            )
            .select_related("user", "store", "order", "assigned_admin")
            .first()
        )
        created_new = False
        if thread is None:
            created_new = True
            thread = LiveChatThread.objects.create(
                user=target_user,
                participant_type=ptype,
                store=store,
                order=order_obj,
                assigned_admin=request.user,
                subject=subject or f"تواصل الدعم مع {target_user.full_name or target_user.phone}",
                priority=priority,
                last_message_preview=initial_message[:235] if initial_message else "بدأت محادثة من فريق الدعم",
                last_message_at=timezone.now(),
            )

        if initial_message:
            _post_message_to_thread(
                thread=thread,
                sender=request.user,
                is_admin=True,
                body=initial_message,
                request=request,
            )

        record_audit_log(
            actor=request.user,
            action="LIVE_CHAT_STARTED_BY_ADMIN",
            entity_type="LiveChatThread",
            entity_id=str(thread.id),
            after={"target_user": str(target_user.id), "participant_type": ptype},
            request=request,
        )
        thread.refresh_from_db()
        return api_success(
            {"thread": _serialize_thread(thread), "created": created_new},
            status_code=201 if created_new else 200,
        )


class AdminLiveChatThreadDetailView(APIView):
    """Get full thread detail + messages + user/store/rider/wallet/orders context, or update status/priority/assignment."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, thread_id):
        thread = get_object_or_404(
            LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin"),
            id=thread_id,
        )
        peek = str(request.query_params.get("peek") or "") in {"1", "true"}
        if not peek:
            now = timezone.now()
            thread.messages.filter(
                sender_side=LiveChatMessage.SenderSide.USER, read_at__isnull=True
            ).update(read_at=now)
            if thread.unread_admin_count > 0:
                thread.unread_admin_count = 0
                thread.save(update_fields=["unread_admin_count", "updated_at"])

        msgs = thread.messages.select_related("sender").all()
        return api_success(
            {
                "thread": _serialize_thread(thread, viewer=request.user),
                "messages": [_serialize_message(m, request) for m in msgs],
                "user_context": _build_user_context(thread, viewer=request.user),
            }
        )

    def patch(self, request, thread_id):
        thread = get_object_or_404(
            LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin"),
            id=thread_id,
        )
        data = request.data if isinstance(request.data, dict) else {}
        before = {"status": thread.status, "priority": thread.priority, "assigned_admin": str(thread.assigned_admin_id)}
        events: list[str] = []

        if "status" in data:
            new_status = str(data.get("status") or "").strip()
            if new_status not in LiveChatThread.Status.values:
                raise ValidationError({"status": "حالة المحادثة غير صالحة."})
            if new_status != thread.status:
                thread.status = new_status
                if new_status == LiveChatThread.Status.RESOLVED:
                    thread.resolved_at = timezone.now()
                events.append(f"تغيرت حالة المحادثة إلى: {STATUS_LABELS.get(new_status, new_status)}")

        if "priority" in data:
            new_prio = str(data.get("priority") or "").strip()
            if new_prio not in LiveChatThread.Priority.values:
                raise ValidationError({"priority": "أولوية المحادثة غير صالحة."})
            if new_prio != thread.priority:
                thread.priority = new_prio
                events.append(f"تغيرت الأولوية إلى: {PRIORITY_LABELS.get(new_prio, new_prio)}")

        if "assigned_admin" in data:
            raw_assign = data.get("assigned_admin")
            if raw_assign in (None, "", "unassigned"):
                thread.assigned_admin = None
                events.append("تم إلغاء تعيين موظف الدعم.")
            elif raw_assign == "me":
                thread.assigned_admin = request.user
                events.append(f"تم تعيين المحادثة إلى: {request.user.full_name or request.user.phone}")
            else:
                admin_user = User.objects.filter(id=raw_assign).first()
                if admin_user is None:
                    raise ValidationError({"assigned_admin": "المشرف المحدد غير موجود."})
                thread.assigned_admin = admin_user
                events.append(f"تم تعيين المحادثة إلى: {admin_user.full_name or admin_user.phone}")

        if "subject" in data:
            thread.subject = str(data.get("subject") or "").strip()[:160]

        if "tags_json" in data and isinstance(data["tags_json"], list):
            thread.tags_json = [str(t)[:40] for t in data["tags_json"][:10]]

        thread.save()

        if events:
            LiveChatMessage.objects.create(
                thread=thread,
                sender=request.user,
                sender_side=LiveChatMessage.SenderSide.SYSTEM,
                message_type=LiveChatMessage.MessageType.SYSTEM,
                body=" • ".join(events),
            )

        record_audit_log(
            actor=request.user,
            action="LIVE_CHAT_THREAD_UPDATED",
            entity_type="LiveChatThread",
            entity_id=str(thread.id),
            before=before,
            after={"status": thread.status, "priority": thread.priority},
            request=request,
        )
        thread.refresh_from_db()
        return api_success(_serialize_thread(thread))


class AdminLiveChatMarkReadView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, thread_id):
        thread = get_object_or_404(LiveChatThread, id=thread_id)
        now = timezone.now()
        thread.messages.filter(sender_side=LiveChatMessage.SenderSide.USER, read_at__isnull=True).update(
            read_at=now
        )
        thread.unread_admin_count = 0
        thread.save(update_fields=["unread_admin_count", "updated_at"])
        return api_success({"thread_id": str(thread.id), "unread_admin_count": 0})


class AdminLiveChatConvertTicketView(APIView):
    """Escalate a live chat thread into a formal SupportTicket linked to the user & order."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, thread_id):
        if not get_live_chat_config().get("allow_ticket_escalation", True):
            raise ValidationError({"convert_ticket": "تصعيد المحادثات إلى تذاكر دعم معطل حالياً في إعدادات الدردشة."})
        thread = get_object_or_404(LiveChatThread.objects.select_related("user", "order"), id=thread_id)
        data = request.data if isinstance(request.data, dict) else {}

        recent_msgs = list(
            thread.messages.filter(is_internal_note=False).order_by("-created_at")[:8]
        )
        recent_msgs.reverse()
        transcript_lines = [
            f"[{m.get_sender_side_display()}]: {m.body or m.attachment_name}"
            for m in recent_msgs
        ]
        description = "\n".join(transcript_lines) or thread.last_message_preview or "محادثة دعم مصعدة"

        prio_map = {
            LiveChatThread.Priority.NORMAL: SupportTicket.Priority.MEDIUM,
            LiveChatThread.Priority.HIGH: SupportTicket.Priority.HIGH,
            LiveChatThread.Priority.URGENT: SupportTicket.Priority.URGENT,
        }
        ticket = SupportTicket.objects.create(
            user=thread.user,
            order=thread.order,
            category=f"LIVE_CHAT_{thread.participant_type}",
            subject=str(data.get("subject") or thread.subject or "تذكرة مصعدة من الدردشة المباشرة")[:160],
            description=description,
            priority=prio_map.get(thread.priority, SupportTicket.Priority.MEDIUM),
            assigned_admin=request.user,
        )

        LiveChatMessage.objects.create(
            thread=thread,
            sender=request.user,
            sender_side=LiveChatMessage.SenderSide.SYSTEM,
            message_type=LiveChatMessage.MessageType.SYSTEM,
            body=f"تم تصعيد المحادثة إلى تذكرة دعم رسمية (#{str(ticket.id)[:8]})",
        )

        record_audit_log(
            actor=request.user,
            action="LIVE_CHAT_CONVERTED_TO_TICKET",
            entity_type="SupportTicket",
            entity_id=str(ticket.id),
            after={"thread_id": str(thread.id), "ticket_id": str(ticket.id)},
            request=request,
        )

        return api_success(
            {
                "ticket_id": str(ticket.id),
                "subject": ticket.subject,
                "status": ticket.status,
            },
            status_code=201,
        )


class AdminLiveChatEndView(APIView):
    """Close a live chat thread atomically after sending the farewell thank-you message."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, thread_id):
        thread = get_object_or_404(
            LiveChatThread.objects.select_related("user", "store", "order", "assigned_admin"),
            id=thread_id,
        )
        data = request.data if isinstance(request.data, dict) else {}
        cfg = get_live_chat_config()
        farewell = str(
            data.get("closing_message")
            or cfg.get("closing_message_ar")
            or "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت."
        ).strip()

        with transaction.atomic():
            msg, _ = _post_message_to_thread(
                thread=thread,
                sender=request.user,
                is_admin=True,
                body=farewell,
                request=request,
            )
            now = timezone.now()
            thread.status = LiveChatThread.Status.CLOSED
            thread.resolved_at = now
            thread.unread_admin_count = 0
            thread.last_message_preview = farewell[:235]
            thread.last_message_at = now
            thread.save(
                update_fields=[
                    "status",
                    "resolved_at",
                    "unread_admin_count",
                    "last_message_preview",
                    "last_message_at",
                    "updated_at",
                ]
            )
            LiveChatMessage.objects.create(
                thread=thread,
                sender=request.user,
                sender_side=LiveChatMessage.SenderSide.SYSTEM,
                message_type=LiveChatMessage.MessageType.SYSTEM,
                body="تم إنهاء الدردشة من قبل فريق الدعم.",
            )

        record_audit_log(
            actor=request.user,
            action="LIVE_CHAT_ENDED_BY_ADMIN",
            entity_type="LiveChatThread",
            entity_id=str(thread.id),
            after={"status": thread.status, "closing_message": farewell},
            request=request,
        )
        thread.refresh_from_db()
        return api_success(
            {
                "thread": _serialize_thread(thread),
                "closing_message": _serialize_message(msg, request),
            }
        )
