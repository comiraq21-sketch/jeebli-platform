"""Serializers for Support, Tickets, Complaints, Disputes, Coupons, Promotions, CMS, FAQs, FeatureFlags, SystemSettings."""

from django.utils import timezone
from rest_framework import serializers

from apps.accounts.rbac import mask_phone_number

from apps.merchants.permissions import is_platform_admin
from apps.support.models import (
    CMSPage,
    Complaint,
    Coupon,
    Dispute,
    FAQItem,
    FeatureFlag,
    Promotion,
    SupportTicket,
    SupportTicketMessage,
    SystemSetting,
)


class SupportTicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_phone = serializers.SerializerMethodField()
    is_admin_sender = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicketMessage
        fields = [
            "id",
            "ticket",
            "sender",
            "sender_name",
            "sender_phone",
            "is_admin_sender",
            "body",
            "is_internal_note",
            "created_at",
        ]
        read_only_fields = ["id", "ticket", "sender", "created_at"]

    def get_sender_phone(self, obj: SupportTicketMessage) -> str:
        return mask_phone_number(obj.sender.phone) if obj.sender else ""

    def get_sender_name(self, obj: SupportTicketMessage) -> str:
        if obj.sender:
            return obj.sender.full_name or mask_phone_number(obj.sender.phone)
        return "النظام"

    def get_is_admin_sender(self, obj: SupportTicketMessage) -> bool:
        return bool(obj.sender and is_platform_admin(obj.sender))


class SupportTicketSerializer(serializers.ModelSerializer):
    user_phone = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    order_number = serializers.SerializerMethodField()
    assigned_admin_name = serializers.SerializerMethodField()
    messages_count = serializers.SerializerMethodField()
    status_ar = serializers.CharField(source="get_status_display", read_only=True)
    priority_ar = serializers.CharField(source="get_priority_display", read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "user",
            "user_phone",
            "user_name",
            "order",
            "order_number",
            "category",
            "subject",
            "description",
            "priority",
            "priority_ar",
            "status",
            "status_ar",
            "assigned_admin",
            "assigned_admin_name",
            "resolution_note",
            "messages_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user", "created_at", "updated_at"]

    def get_user_phone(self, obj: SupportTicket) -> str:
        return mask_phone_number(obj.user.phone) if obj.user else ""

    def get_order_number(self, obj: SupportTicket) -> str:
        return obj.order.order_number if obj.order else ""

    def get_assigned_admin_name(self, obj: SupportTicket) -> str:
        if obj.assigned_admin:
            return obj.assigned_admin.full_name or obj.assigned_admin.phone
        return ""

    def get_messages_count(self, obj: SupportTicket) -> int:
        if hasattr(obj, "messages_count"):
            return int(obj.messages_count or 0)
        return obj.messages.count()


class ComplaintSerializer(serializers.ModelSerializer):
    complainant_phone = serializers.SerializerMethodField()
    complainant_name = serializers.CharField(source="complainant.full_name", read_only=True)
    order_number = serializers.SerializerMethodField()
    against_type_ar = serializers.CharField(source="get_against_type_display", read_only=True)
    status_ar = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id",
            "order",
            "order_number",
            "complainant",
            "complainant_phone",
            "complainant_name",
            "against_type",
            "against_type_ar",
            "description",
            "status",
            "status_ar",
            "resolution_note",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "complainant", "created_at", "updated_at"]

    def get_complainant_phone(self, obj: Complaint) -> str:
        return mask_phone_number(obj.complainant.phone) if obj.complainant else ""

    def get_order_number(self, obj: Complaint) -> str:
        return obj.order.order_number if obj.order else ""


class DisputeSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    opened_by_phone = serializers.SerializerMethodField()
    opened_by_name = serializers.SerializerMethodField()
    resolved_by_name = serializers.SerializerMethodField()
    status_ar = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Dispute
        fields = [
            "id",
            "order",
            "order_number",
            "opened_by",
            "opened_by_name",
            "opened_by_phone",
            "disputed_amount_iqd",
            "status",
            "status_ar",
            "decision",
            "resolved_by",
            "resolved_by_name",
            "resolved_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "opened_by", "resolved_by", "resolved_at", "created_at", "updated_at"]

    def get_opened_by_phone(self, obj: Dispute) -> str:
        return mask_phone_number(obj.opened_by.phone) if obj.opened_by else ""

    def get_opened_by_name(self, obj: Dispute) -> str:
        return (obj.opened_by.full_name or mask_phone_number(obj.opened_by.phone)) if obj.opened_by else ""

    def get_resolved_by_name(self, obj: Dispute) -> str:
        return (obj.resolved_by.full_name or obj.resolved_by.phone) if obj.resolved_by else ""


class CouponSerializer(serializers.ModelSerializer):
    store_name_ar = serializers.SerializerMethodField()

    class Meta:
        model = Coupon
        fields = [
            "id",
            "code",
            "store",
            "store_name_ar",
            "discount_type",
            "discount_value",
            "max_discount_iqd",
            "min_order_iqd",
            "usage_limit",
            "used_count",
            "starts_at",
            "ends_at",
            "is_active",
        ]
        read_only_fields = ["id", "used_count"]

    def get_store_name_ar(self, obj: Coupon) -> str:
        return obj.store.name_ar if obj.store else "كل المتاجر"


class PromotionSerializer(serializers.ModelSerializer):
    banner_display_url = serializers.SerializerMethodField()
    store_name_ar = serializers.SerializerMethodField()
    placement_ar = serializers.CharField(source="get_placement_display", read_only=True)
    target_audience_ar = serializers.CharField(source="get_target_audience_display", read_only=True)
    action_type_ar = serializers.CharField(source="get_action_type_display", read_only=True)
    is_live_now = serializers.SerializerMethodField()

    class Meta:
        model = Promotion
        fields = [
            "id",
            "title_ar",
            "title_en",
            "subtitle_ar",
            "store",
            "store_name_ar",
            "banner_image",
            "banner_url",
            "banner_display_url",
            "placement",
            "placement_ar",
            "target_audience",
            "target_audience_ar",
            "action_type",
            "action_type_ar",
            "action_value",
            "sort_order",
            "views_count",
            "clicks_count",
            "starts_at",
            "ends_at",
            "is_active",
            "is_live_now",
            "created_at",
        ]
        read_only_fields = ["id", "views_count", "clicks_count", "created_at"]

    def get_banner_display_url(self, obj: Promotion) -> str:
        if obj.banner_image:
            try:
                return obj.banner_image.url
            except ValueError:
                pass
        return obj.banner_url or ""

    def get_store_name_ar(self, obj: Promotion) -> str:
        return obj.store.name_ar if obj.store else ""

    def get_is_live_now(self, obj: Promotion) -> bool:
        now = timezone.now()
        return bool(obj.is_active and obj.starts_at <= now <= obj.ends_at)


class CMSPageSerializer(serializers.ModelSerializer):
    page_type_ar = serializers.CharField(source="get_page_type_display", read_only=True)

    class Meta:
        model = CMSPage
        fields = [
            "id",
            "slug",
            "page_type",
            "page_type_ar",
            "title_ar",
            "title_en",
            "body_ar",
            "body_en",
            "show_in_footer",
            "show_in_app_menu",
            "version",
            "is_published",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "version", "created_at", "updated_at"]


class FAQItemSerializer(serializers.ModelSerializer):
    target_audience_ar = serializers.CharField(source="get_target_audience_display", read_only=True)

    class Meta:
        model = FAQItem
        fields = [
            "id",
            "category_ar",
            "target_audience",
            "target_audience_ar",
            "question_ar",
            "answer_ar",
            "sort_order",
            "is_published",
        ]


class FeatureFlagSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeatureFlag
        fields = ["id", "key", "is_enabled", "description", "is_security_protected", "updated_at"]


class SystemSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemSetting
        fields = ["id", "key", "value_json", "description", "is_public", "updated_at"]
