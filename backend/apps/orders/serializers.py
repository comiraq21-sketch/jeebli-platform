"""Serializers for Orders, OrderItems, Status History, Cancellations, and PricingRules."""

from rest_framework import serializers

from apps.orders.models import Cancellation, Order, OrderItem, OrderStatusHistory, PricingRule
from apps.orders.services import compute_order_monitor_meta


class PricingRuleSerializer(serializers.ModelSerializer):
    city_name_ar = serializers.CharField(source="city.name_ar", read_only=True, default=None)

    class Meta:
        model = PricingRule
        fields = [
            "id",
            "name",
            "city",
            "city_name_ar",
            "order_type",
            "base_fee_iqd",
            "per_km_fee_iqd",
            "surge_multiplier",
            "min_fee_iqd",
            "max_fee_iqd",
            "is_active",
        ]


class OrderItemCreateSerializer(serializers.Serializer):
    product = serializers.UUIDField(required=False, allow_null=True)
    item_name_snapshot = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    quantity = serializers.IntegerField(min_value=1, default=1)
    unit_price_iqd = serializers.IntegerField(min_value=0, required=False, default=0)
    options_snapshot = serializers.ListField(required=False, default=list)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class OrderCreateSerializer(serializers.Serializer):
    customer = serializers.UUIDField(required=False, allow_null=True)
    order_type = serializers.ChoiceField(choices=Order.OrderType.choices)
    branch = serializers.UUIDField(required=False, allow_null=True)
    items = OrderItemCreateSerializer(many=True, required=False, default=list)
    pickup_address_snapshot = serializers.DictField(required=False, default=dict)
    dropoff_address_snapshot = serializers.DictField(required=False, default=dict)
    task_description = serializers.CharField(required=False, allow_blank=True, default="")
    estimated_budget_iqd = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    payment_method = serializers.ChoiceField(
        choices=Order.PaymentMethod.choices, default=Order.PaymentMethod.COD
    )
    scheduled_for = serializers.DateTimeField(required=False, allow_null=True)


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "item_name_snapshot",
            "quantity",
            "unit_price_iqd",
            "options_snapshot",
            "notes",
            "is_shopping_list_item",
        ]


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True, default=None)

    class Meta:
        model = OrderStatusHistory
        fields = ["id", "from_status", "to_status", "actor", "actor_name", "actor_role", "note", "created_at"]


class CancellationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cancellation
        fields = [
            "reason_code",
            "reason_text",
            "cancelled_by_role",
            "stage_at_cancellation",
            "penalty_iqd",
            "refund_iqd",
            "created_at",
        ]


class OrderSerializer(serializers.ModelSerializer):
    customer_phone = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    store_name = serializers.CharField(source="branch.store.name_ar", read_only=True, default=None)
    branch_name = serializers.CharField(source="branch.name", read_only=True, default=None)
    branch_address = serializers.CharField(source="branch.address_text", read_only=True, default=None)
    merchant_phone = serializers.SerializerMethodField()
    rider_name = serializers.CharField(source="rider.user.full_name", read_only=True, default=None)
    rider_phone = serializers.SerializerMethodField()
    rider_vehicle_type = serializers.CharField(source="rider.vehicle_type", read_only=True, default=None)
    rider_is_online = serializers.SerializerMethodField()
    monitor = serializers.SerializerMethodField()
    open_disputes_count = serializers.SerializerMethodField()
    open_complaints_count = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    cancellation = CancellationSerializer(read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "order_type",
            "customer",
            "customer_phone",
            "customer_name",
            "branch",
            "store_name",
            "branch_name",
            "branch_address",
            "merchant_phone",
            "rider",
            "rider_name",
            "rider_phone",
            "rider_vehicle_type",
            "rider_is_online",
            "status",
            "scheduled_for",
            "pickup_address_snapshot",
            "dropoff_address_snapshot",
            "task_description",
            "estimated_budget_iqd",
            "subtotal_iqd",
            "delivery_fee_iqd",
            "discount_iqd",
            "service_fee_iqd",
            "total_iqd",
            "payment_method",
            "pricing_rule_snapshot",
            "monitor",
            "open_disputes_count",
            "open_complaints_count",
            "items",
            "status_history",
            "cancellation",
            "created_at",
            "updated_at",
        ]

    def get_customer_phone(self, obj: Order) -> str | None:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.customer.phone) if obj.customer_id else None

    def get_rider_phone(self, obj: Order) -> str | None:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.rider.user.phone) if obj.rider_id and obj.rider.user_id else None

    def get_merchant_phone(self, obj: Order) -> str | None:
        from apps.accounts.rbac import mask_phone_number

        if obj.branch_id and obj.branch.store_id and obj.branch.store.merchant_id:
            return mask_phone_number(obj.branch.store.merchant.user.phone)
        return None

    def get_rider_is_online(self, obj: Order) -> bool:
        return bool(obj.rider_id and obj.rider.is_online)

    def get_monitor(self, obj: Order) -> dict:
        return compute_order_monitor_meta(obj)

    def get_open_disputes_count(self, obj: Order) -> int:
        return sum(1 for d in obj.disputes.all() if d.status in {"OPEN", "UNDER_REVIEW"})

    def get_open_complaints_count(self, obj: Order) -> int:
        return sum(1 for c in obj.complaints.all() if c.status in {"OPEN", "INVESTIGATING"})


class OrderTransitionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)
    note = serializers.CharField(required=False, allow_blank=True, default="")


class OrderCancelSerializer(serializers.Serializer):
    reason_code = serializers.CharField(max_length=60)
    reason_text = serializers.CharField(required=False, allow_blank=True, default="")


class OrderAssignRiderSerializer(serializers.Serializer):
    rider_id = serializers.UUIDField()


class OrderReassignRiderSerializer(serializers.Serializer):
    rider_id = serializers.UUIDField()
    reason = serializers.CharField(
        max_length=400,
        required=False,
        allow_blank=True,
        default="تأخر المندوب في الاستلام / تحويل إداري",
    )


class OrderMediateSerializer(serializers.Serializer):
    target_party = serializers.ChoiceField(
        choices=["CUSTOMER", "RIDER", "MERCHANT", "ALL"]
    )
    channel = serializers.ChoiceField(choices=["PUSH", "SMS", "EMAIL"], default="PUSH")
    title_ar = serializers.CharField(max_length=160)
    message_ar = serializers.CharField(max_length=1200)
    post_to_order_chat = serializers.BooleanField(default=True, required=False)
