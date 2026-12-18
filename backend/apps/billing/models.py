"""SubscriptionPlans, Subscriptions, SubscriptionPayments, CommissionRules, and CommissionEntries."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounts.models import RiderProfile
from apps.common.models import UUIDTimeStampedModel
from apps.orders.models import Order
from apps.wallets.models import WalletLedger


class SubscriptionPlan(UUIDTimeStampedModel):
    code = models.CharField(max_length=40, unique=True)
    name_ar = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120)
    price_iqd = models.BigIntegerField()
    duration_days = models.PositiveIntegerField(default=30)
    # Section 8: independent flags per plan
    requires_wallet_topup = models.BooleanField(default=True)
    charges_order_commission = models.BooleanField(default=True)
    min_wallet_balance_iqd = models.BigIntegerField(default=0)
    max_concurrent_orders = models.PositiveSmallIntegerField(default=2)
    benefits_json = models.JSONField(default=list)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "billing_subscription_plans"
        ordering = ["price_iqd"]
        constraints = [
            models.CheckConstraint(condition=Q(price_iqd__gte=0), name="chk_plan_price_non_neg")
        ]

    def __str__(self) -> str:
        return f"{self.name_ar} ({self.price_iqd} IQD)"


class Subscription(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "PENDING", "معلق"
        ACTIVE = "ACTIVE", "فعال"
        EXPIRED = "EXPIRED", "منتهي"
        CANCELLED = "CANCELLED", "ملغي"

    rider = models.ForeignKey(RiderProfile, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    auto_renew = models.BooleanField(default=False)

    class Meta:
        db_table = "billing_subscriptions"
        ordering = ["-created_at"]


class SubscriptionPayment(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "PENDING", "معلق"
        PAID = "PAID", "مدفوع"
        FAILED = "FAILED", "فشل"

    subscription = models.ForeignKey(Subscription, on_delete=models.CASCADE, related_name="payments")
    amount_iqd = models.BigIntegerField()
    method = models.CharField(max_length=40, default="MANUAL_RECEIPT")
    channel_source = models.CharField(max_length=24, blank=True, default="ADMIN_MANUAL")
    transfer_reference = models.CharField(max_length=120, blank=True, default="")
    reference_note = models.CharField(max_length=255, blank=True, default="")
    receipt_file = models.FileField(upload_to="subscription_receipts/%Y/%m/", null=True, blank=True)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="processed_subscription_payments",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    idempotency_key = models.CharField(max_length=140, unique=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "billing_subscription_payments"


class CommissionRule(UUIDTimeStampedModel):
    class FeeType(models.TextChoices):
        PERCENT = "PERCENT", "نسبة مئوية"
        FIXED = "FIXED", "مبلغ ثابت"
        HYBRID = "HYBRID", "نسبة + ثابت"

    name = models.CharField(max_length=120)
    order_type = models.CharField(max_length=32, choices=Order.OrderType.choices)
    store_type = models.CharField(max_length=24, blank=True)
    fee_type = models.CharField(max_length=16, choices=FeeType.choices, default=FeeType.PERCENT)
    percent_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    fixed_iqd = models.BigIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "billing_commission_rules"
        ordering = ["-created_at"]


class CommissionEntry(UUIDTimeStampedModel):
    """Records single idempotent platform commission per completed order."""

    order = models.OneToOneField(Order, on_delete=models.PROTECT, related_name="commission_entry")
    rule = models.ForeignKey(
        CommissionRule, on_delete=models.SET_NULL, null=True, blank=True, related_name="entries"
    )
    gross_amount_iqd = models.BigIntegerField()
    commission_iqd = models.BigIntegerField()
    ledger_entry = models.ForeignKey(
        WalletLedger, on_delete=models.PROTECT, null=True, blank=True, related_name="commission_entries"
    )
    idempotency_key = models.CharField(max_length=140, unique=True)

    class Meta:
        db_table = "billing_commission_entries"
        ordering = ["-created_at"]
