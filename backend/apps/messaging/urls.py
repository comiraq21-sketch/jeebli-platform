"""Order-scoped Chat & Messaging views and URLs with strict participant isolation."""

from django.contrib import admin
from django.shortcuts import get_object_or_404
from django.urls import path
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.common.responses import api_success
from apps.merchants.permissions import is_platform_admin, user_managed_store_ids
from apps.messaging.live_chat_views import (
    AdminLiveChatContactsView,
    AdminLiveChatConvertTicketView,
    AdminLiveChatEndView,
    AdminLiveChatMarkReadView,
    AdminLiveChatStartView,
    AdminLiveChatSummaryView,
    AdminLiveChatThreadDetailView,
    AdminLiveChatThreadsView,
    LiveChatThreadMessagesView,
    UserLiveChatThreadsView,
)
from apps.messaging.models import (
    CallLog,
    Chat,
    LiveChatMessage,
    LiveChatThread,
    Message,
    MessageAttachment,
)
from apps.orders.models import Order

admin.site.register([Chat, Message, MessageAttachment, CallLog, LiveChatThread, LiveChatMessage])


class MessageAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = MessageAttachment
        fields = ["id", "attachment_type", "file_url", "mime_type", "size_bytes", "duration_seconds"]


class MessageSerializer(serializers.ModelSerializer):
    sender_phone = serializers.CharField(source="sender.phone", read_only=True)
    sender_name = serializers.CharField(source="sender.full_name", read_only=True)
    attachments = MessageAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Message
        fields = [
            "id",
            "message_type",
            "body",
            "sender",
            "sender_phone",
            "sender_name",
            "client_msg_id",
            "attachments",
            "created_at",
        ]


class MessageCreateSerializer(serializers.Serializer):
    message_type = serializers.ChoiceField(
        choices=Message.MessageType.choices, default=Message.MessageType.TEXT
    )
    body = serializers.CharField(required=False, allow_blank=True, default="")
    client_msg_id = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    attachments = MessageAttachmentSerializer(many=True, required=False, default=list)


def _assert_order_chat_participant(user, order: Order) -> None:
    if is_platform_admin(user):
        return
    if order.customer_id == user.id:
        return
    if order.rider_id and order.rider.user_id == user.id:
        return
    if order.branch_id and order.branch.store_id in user_managed_store_ids(user):
        return
    raise PermissionDenied("لا تملك صلاحية الوصول إلى محادثة هذا الطلب.")


class OrderChatMessagesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, order_id):
        order = get_object_or_404(Order, id=order_id)
        _assert_order_chat_participant(request.user, order)
        chat, _ = Chat.objects.get_or_create(order=order)
        msgs = chat.messages.select_related("sender").prefetch_related("attachments").all()
        return api_success(
            {
                "chat_id": str(chat.id),
                "is_locked": chat.is_locked,
                "messages": MessageSerializer(msgs, many=True).data,
            }
        )

    def post(self, request, order_id):
        order = get_object_or_404(Order, id=order_id)
        _assert_order_chat_participant(request.user, order)
        chat, _ = Chat.objects.get_or_create(order=order)
        if chat.is_locked:
            raise ValidationError({"chat": "المحادثة مغلقة لهذا الطلب."})

        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        client_msg_id = data.get("client_msg_id", "").strip()
        if client_msg_id:
            existing = Message.objects.filter(
                chat=chat, sender=request.user, client_msg_id=client_msg_id
            ).first()
            if existing is not None:
                return api_success(MessageSerializer(existing).data, status_code=status.HTTP_200_OK)

        msg = Message.objects.create(
            chat=chat,
            sender=request.user,
            message_type=data["message_type"],
            body=data.get("body", ""),
            client_msg_id=client_msg_id,
        )
        for att in data.get("attachments", []):
            MessageAttachment.objects.create(message=msg, **att)

        return api_success(MessageSerializer(msg).data, status_code=status.HTTP_201_CREATED)


urlpatterns = [
    path("orders/<uuid:order_id>/messages/", OrderChatMessagesView.as_view(), name="order-chat-messages"),
    # App Users / Stores / Riders Live Support Chat
    path("live-chat/my-threads/", UserLiveChatThreadsView.as_view(), name="live-chat-my-threads"),
    path(
        "live-chat/threads/<uuid:thread_id>/messages/",
        LiveChatThreadMessagesView.as_view(),
        name="live-chat-thread-messages",
    ),
    # Admin Platform Support Live Chat
    path("live-chat/admin/summary/", AdminLiveChatSummaryView.as_view(), name="live-chat-admin-summary"),
    path("live-chat/admin/threads/", AdminLiveChatThreadsView.as_view(), name="live-chat-admin-threads"),
    path("live-chat/admin/threads/start/", AdminLiveChatStartView.as_view(), name="live-chat-admin-start"),
    path(
        "live-chat/admin/threads/<uuid:thread_id>/",
        AdminLiveChatThreadDetailView.as_view(),
        name="live-chat-admin-detail",
    ),
    path(
        "live-chat/admin/threads/<uuid:thread_id>/mark-read/",
        AdminLiveChatMarkReadView.as_view(),
        name="live-chat-admin-mark-read",
    ),
    path(
        "live-chat/admin/threads/<uuid:thread_id>/convert-ticket/",
        AdminLiveChatConvertTicketView.as_view(),
        name="live-chat-admin-convert-ticket",
    ),
    path(
        "live-chat/admin/threads/<uuid:thread_id>/end/",
        AdminLiveChatEndView.as_view(),
        name="live-chat-admin-end",
    ),
    path("live-chat/admin/contacts/", AdminLiveChatContactsView.as_view(), name="live-chat-admin-contacts"),
]
