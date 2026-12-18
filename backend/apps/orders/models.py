"""Orders, OrderItems, PricingRules, OrderStatusHistory, and Cancellations models."""

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models
from django.db.models import Q

from apps.accounts.models import RiderProfile
from apps.catalog.models import Product
from apps.common.models import UUIDTimeStampedModel
from apps.merchants.models import City, StoreBranch


class PricingRule(UUIDTimeStampedModel):
    class OrderType(models.TextChoices):
        PARTNER_STORE = "PARTNER_STORE", "طلب متجر/مطعم"
        PRIVATE_RIDER = "PRIVATE_RIDER", "طلب مندوب خاص"
        NON_PARTNER_PURCHASE = "NON_PARTNER_PURCHASE", "شراء من متجر غير مشترك"

    name = models.CharField(max_length=120)
    city = models.ForeignKey(City, on_delete=models.SET_NULL, null=True, blank=True, related_name="pricing_rules")
    order_type = models.CharField(max_length=32, choices=OrderType.choices, default=OrderType.PARTNER_STORE)
    base_fee_iqd = models.BigIntegerField(default=2000)
    per_km_fee_iqd = models.BigIntegerField(default=500)
    surge_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=1.00)
    min_fee_iqd = models.BigIntegerField(default=1500)
    max_fee_iqd = models.BigIntegerField(default=25000)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "orders_pricing_rules"
        ordering = ["-created_at"]


class Order(UUIDTimeStampedModel):
    class OrderType(models.TextChoices):
        PARTNER_STORE = "PARTNER_STORE", "طلب متجر/مطعم"
        PRIVATE_RIDER = "PRIVATE_RIDER", "طلب مندوب خاص"
        NON_PARTNER_PURCHASE = "NON_PARTNER_PURCHASE", "شراء من متجر غير مشترك"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "مسودة"
        CREATED = "CREATED", "تم الإنشاء"
        PENDING_MERCHANT = "PENDING_MERCHANT", "بانتظار المتجر"
        MERCHANT_ACCEPTED = "MERCHANT_ACCEPTED", "تم القبول من المتجر"
        PREPARING = "PREPARING", "قيد التجهيز"
        READY_FOR_PICKUP = "READY_FOR_PICKUP", "جاهز للاستلام"
        SEARCHING_RIDER = "SEARCHING_RIDER", "بانتظار مندوب"
        RIDER_ASSIGNED = "RIDER_ASSIGNED", "تم تعيين مندوب"
        EN_ROUTE_TO_PICKUP = "EN_ROUTE_TO_PICKUP", "في الطريق للاستلام"
        ARRIVED_AT_PICKUP = "ARRIVED_AT_PICKUP", "وصل للاستلام"
        PICKED_UP = "PICKED_UP", "تم الاستلام"
        EN_ROUTE_TO_CUSTOMER = "EN_ROUTE_TO_CUSTOMER", "في الطريق للعميل"
        DELIVERED = "DELIVERED", "تم التوصيل"
        COMPLETED = "COMPLETED", "مكتمل"
        CANCELLED = "CANCELLED", "ملغي"
        FAILED = "FAILED", "متعذر"
        DISPUTED = "DISPUTED", "قيد النزاع"

    class PaymentMethod(models.TextChoices):
        COD = "COD", "نقداً عند الاستلام"
        WALLET = "WALLET", "المحفظة"
        ONLINE = "ONLINE", "دفع إلكتروني"

    order_number = models.CharField(max_length=32, unique=True, db_index=True)
    order_type = models.CharField(max_length=32, choices=OrderType.choices)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="customer_orders"
    )
    branch = models.ForeignKey(
        StoreBranch, on_delete=models.PROTECT, null=True, blank=True, related_name="orders"
    )
    rider = models.ForeignKey(
        RiderProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders"
    )
    status = models.CharField(max_length=28, choices=Status.choices, default=Status.CREATED, db_index=True)
    scheduled_for = models.DateTimeField(null=True, blank=True)
    pickup_address_snapshot = models.JSONField(default=dict)
    dropoff_address_snapshot = models.JSONField(default=dict)
    task_description = models.TextField(blank=True)
    estimated_budget_iqd = models.BigIntegerField(null=True, blank=True)
    subtotal_iqd = models.BigIntegerField(default=0)
    delivery_fee_iqd = models.BigIntegerField(default=0)
    discount_iqd = models.BigIntegerField(default=0)
    service_fee_iqd = models.BigIntegerField(default=0)
    total_iqd = models.BigIntegerField(default=0)
    payment_method = models.CharField(
        max_length=16, choices=PaymentMethod.choices, default=PaymentMethod.COD
    )
    pricing_rule_snapshot = models.JSONField(default=dict)
    idempotency_key = models.CharField(max_length=120, blank=True)

    class Meta:
        db_table = "orders_orders"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "idempotency_key"],
                condition=~Q(idempotency_key=""),
                name="uniq_order_customer_idempotency",
            )
        ]
        indexes = [
            models.Index(fields=["status", "created_at"], name="idx_order_status_created"),
            models.Index(fields=["rider", "status"], name="idx_order_rider_status"),
            models.Index(fields=["branch", "status"], name="idx_order_branch_status"),
        ]

    def __str__(self) -> str:
        return f"{self.order_number} ({self.status})"


class OrderItem(UUIDTimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(
        Product, on_delete=models.SET_NULL, null=True, blank=True, related_name="order_items"
    )
    item_name_snapshot = models.CharField(max_length=180)
    quantity = models.PositiveIntegerField(default=1)
    unit_price_iqd = models.BigIntegerField(default=0)
    options_snapshot = models.JSONField(default=list)
    notes = models.TextField(blank=True)
    is_shopping_list_item = models.BooleanField(default=False)

    class Meta:
        db_table = "orders_order_items"


class OrderStatusHistory(UUIDTimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=28, blank=True)
    to_status = models.CharField(max_length=28)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    actor_role = models.CharField(max_length=32, blank=True)
    note = models.TextField(blank=True)

    class Meta:
        db_table = "orders_status_history"
        ordering = ["created_at"]

    def delete(self, *args, **kwargs):
        raise PermissionDenied("سجل حالات الطلب محمي ولا يمكن حذفه.")


class Cancellation(UUIDTimeStampedModel):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="cancellation")
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    cancelled_by_role = models.CharField(max_length=32)
    reason_code = models.CharField(max_length=60)
    reason_text = models.TextField(blank=True)
    stage_at_cancellation = models.CharField(max_length=28)
    penalty_iqd = models.BigIntegerField(default=0)
    refund_iqd = models.BigIntegerField(default=0)

    class Meta:
        db_table = "orders_cancellations"
