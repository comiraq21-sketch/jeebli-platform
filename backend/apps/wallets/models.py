"""Immutable WalletLedger, Wallets, TopUpRequests, Settlements, Payouts, and FinancialReconciliation."""

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models
from django.db.models import Q

from apps.common.models import UUIDTimeStampedModel
from apps.merchants.models import MerchantStore


class Wallet(UUIDTimeStampedModel):
    class WalletType(models.TextChoices):
        CUSTOMER = "CUSTOMER", "محفظة عميل"
        RIDER = "RIDER", "محفظة مندوب"
        MERCHANT = "MERCHANT", "محفظة متجر"
        PLATFORM_REVENUE = "PLATFORM_REVENUE", "إيرادات المنصة"
        PLATFORM_ESCROW = "PLATFORM_ESCROW", "حساب الضمان"

    owner_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="wallets",
    )
    owner_store = models.ForeignKey(
        MerchantStore,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="wallets",
    )
    wallet_type = models.CharField(max_length=24, choices=WalletType.choices)
    currency = models.CharField(max_length=8, default="IQD")
    available_balance_iqd = models.BigIntegerField(default=0)
    held_balance_iqd = models.BigIntegerField(default=0)
    allow_credit = models.BooleanField(default=False)
    credit_limit_iqd = models.BigIntegerField(default=0)

    class Meta:
        db_table = "wallets_wallets"
        constraints = [
            models.CheckConstraint(
                condition=Q(allow_credit=True) | Q(available_balance_iqd__gte=0),
                name="chk_wallet_no_negative_without_credit",
            ),
            models.CheckConstraint(
                condition=Q(held_balance_iqd__gte=0),
                name="chk_wallet_held_non_negative",
            ),
        ]

    def __str__(self) -> str:
        owner = self.owner_store.name_ar if self.owner_store else (self.owner_user.phone if self.owner_user else "PLATFORM")
        return f"{self.wallet_type} ({owner}): {self.available_balance_iqd} {self.currency}"


class ImmutableLedgerQuerySet(models.QuerySet):
    """Blocks bulk UPDATE and DELETE operations on the immutable financial ledger."""

    def update(self, **kwargs):
        raise PermissionDenied("قيود السجل المالي غير قابلة للتعديل المباشر (Immutable Ledger).")

    def delete(self):
        raise PermissionDenied("قيود السجل المالي غير قابلة للحذف (Immutable Ledger).")


class ImmutableLedgerManager(models.Manager.from_queryset(ImmutableLedgerQuerySet)):
    pass


class WalletLedger(UUIDTimeStampedModel):
    """Append-only immutable financial ledger entry."""

    class EntryType(models.TextChoices):
        TOPUP = "TOPUP", "شحن رصيد"
        WITHDRAWAL = "WITHDRAWAL", "سحب رصيد"
        TRANSFER_IN = "TRANSFER_IN", "تحويل وارد"
        TRANSFER_OUT = "TRANSFER_OUT", "تحويل صادر"
        HOLD = "HOLD", "حجز"
        RELEASE = "RELEASE", "إطلاق محجوز"
        DEBIT = "DEBIT", "خصم"
        CREDIT = "CREDIT", "إيداع"
        COMMISSION = "COMMISSION", "عمولة منصة"
        SETTLEMENT = "SETTLEMENT", "تسوية"
        REFUND = "REFUND", "استرداد"
        ADJUSTMENT = "ADJUSTMENT", "تعديل إداري"

    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="ledger_entries")
    entry_type = models.CharField(max_length=20, choices=EntryType.choices)
    amount_iqd = models.BigIntegerField()
    balance_before_iqd = models.BigIntegerField(default=0)
    balance_after_iqd = models.BigIntegerField()
    reference_type = models.CharField(max_length=60)
    reference_id = models.CharField(max_length=80)
    financial_reference = models.CharField(max_length=120, blank=True, default="", db_index=True)
    idempotency_key = models.CharField(max_length=140, unique=True)
    description = models.CharField(max_length=255)
    reason = models.CharField(max_length=255, blank=True, default="")
    metadata_json = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_ledger_entries",
    )

    objects = ImmutableLedgerManager()

    class Meta:
        db_table = "wallets_ledger"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["wallet", "created_at"], name="idx_ledger_wallet_time"),
            models.Index(fields=["reference_type", "reference_id"], name="idx_ledger_ref_lookup"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied("قيود السجل المالي غير قابلة للتعديل المباشر (Immutable Ledger).")
        if not self.reason:
            self.reason = self.description
        if not self.financial_reference:
            self.financial_reference = f"{self.reference_type}:{self.reference_id}"
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied("قيود المحفظة المالية غير قابلة للحذف.")


class FinancialIdempotencyRecord(UUIDTimeStampedModel):
    """Centralized idempotency registry preventing duplicate financial execution & payload tampering."""

    class Status(models.TextChoices):
        IN_PROGRESS = "IN_PROGRESS", "قيد التنفيذ"
        COMPLETED = "COMPLETED", "مكتمل"
        FAILED = "FAILED", "فشل"

    idempotency_key = models.CharField(max_length=160, unique=True)
    operation_type = models.CharField(max_length=64)
    request_hash = models.CharField(max_length=64)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="financial_idempotency_records",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_PROGRESS)
    response_status_code = models.PositiveSmallIntegerField(default=200)
    response_body_json = models.JSONField(default=dict, blank=True)
    ledger_entry = models.ForeignKey(
        WalletLedger,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="idempotency_records",
    )

    class Meta:
        db_table = "wallets_idempotency_records"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["operation_type", "status"], name="idx_idem_op_status"),
        ]


class PaymentTransaction(UUIDTimeStampedModel):
    """Electronic payment transaction verified exclusively server-side against the payment gateway."""

    class Provider(models.TextChoices):
        ZAIN_CASH = "ZAIN_CASH", "زين كاش (ZainCash)"
        QI_CARD = "QI_CARD", "كي كارد (QiCard)"
        MASTERCARD = "MASTERCARD", "ماستر كارد (MasterCard)"
        MOCK_GATEWAY = "MOCK_GATEWAY", "بوابة اختبارية"

    class Status(models.TextChoices):
        INITIATED = "INITIATED", "مبدوء"
        PENDING_VERIFICATION = "PENDING_VERIFICATION", "بانتظار التحقق من الخادم"
        VERIFIED = "VERIFIED", "تم التحقق والاعتماد"
        FAILED = "FAILED", "فشل الدفع"
        CANCELLED = "CANCELLED", "ملغي"
        EXPIRED = "EXPIRED", "منتهي الصلاحية"

    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="payment_transactions")
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="initiated_payments",
    )
    provider = models.CharField(max_length=32, choices=Provider.choices, default=Provider.ZAIN_CASH)
    external_payment_id = models.CharField(max_length=140, unique=True)
    amount_iqd = models.BigIntegerField()
    currency = models.CharField(max_length=8, default="IQD")
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.INITIATED)
    client_reported_status = models.CharField(max_length=32, blank=True, default="")
    server_verified_at = models.DateTimeField(null=True, blank=True)
    verified_by_webhook = models.BooleanField(default=False)
    gateway_response_json = models.JSONField(default=dict, blank=True)
    failure_reason = models.CharField(max_length=255, blank=True, default="")
    idempotency_key = models.CharField(max_length=140, unique=True)
    ledger_entry = models.ForeignKey(
        WalletLedger,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="payment_transactions",
    )

    class Meta:
        db_table = "wallets_payment_transactions"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount_iqd__gt=0), name="chk_payment_tx_positive_amount"),
        ]
        indexes = [
            models.Index(fields=["provider", "status"], name="idx_paytx_provider_status"),
            models.Index(fields=["wallet", "created_at"], name="idx_paytx_wallet_time"),
        ]


class TopUpRequest(UUIDTimeStampedModel):
    class Method(models.TextChoices):
        ZAIN_CASH = "ZAIN_CASH", "زين كاش (ZainCash)"
        MASTERCARD = "MASTERCARD", "ماستر كارد / كي كارد (MasterCard)"
        WHATSAPP = "WHATSAPP", "اتفاق واتساب"
        WEBSITE_TRANSFER = "WEBSITE_TRANSFER", "تحويل عبر الموقع / التطبيق"
        CASH_OFFICE = "CASH_OFFICE", "نقداً في المكتب"
        PAYMENT_GATEWAY = "PAYMENT_GATEWAY", "بوابة دفع"
        BANK_TRANSFER = "BANK_TRANSFER", "تحويل مصرفي"
        MANUAL_RECEIPT = "MANUAL_RECEIPT", "مراجعة يدوية بإيصال"

    class ChannelSource(models.TextChoices):
        WHATSAPP = "WHATSAPP", "اتفاق واتساب"
        WEBSITE = "WEBSITE", "الموقع / التطبيق"
        ADMIN_MANUAL = "ADMIN_MANUAL", "تعبئة يدوية من الإدارة"
        OFFICE = "OFFICE", "المكتب المباشر"

    class Status(models.TextChoices):
        PENDING = "PENDING", "قيد المراجعة"
        APPROVED = "APPROVED", "مؤكد"
        REJECTED = "REJECTED", "مرفوض"

    wallet = models.ForeignKey(Wallet, on_delete=models.CASCADE, related_name="topup_requests")
    amount_iqd = models.BigIntegerField()
    method = models.CharField(max_length=24, choices=Method.choices, default=Method.MANUAL_RECEIPT)
    channel_source = models.CharField(
        max_length=24, choices=ChannelSource.choices, default=ChannelSource.ADMIN_MANUAL
    )
    transfer_reference = models.CharField(max_length=120, blank=True, default="")
    sender_phone_or_card = models.CharField(max_length=64, blank=True, default="")
    receipt_file = models.FileField(upload_to="topup_receipts/%Y/%m/", null=True, blank=True)
    receipt_url = models.URLField(blank=True)
    reference_note = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_topups",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=140, unique=True)

    class Meta:
        db_table = "wallets_topup_requests"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount_iqd__gt=0), name="chk_topup_positive_amount")
        ]


class Settlement(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "PENDING", "معلق"
        COMPLETED = "COMPLETED", "مكتمل"
        CANCELLED = "CANCELLED", "ملغي"

    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="settlements")
    period_start = models.DateField()
    period_end = models.DateField()
    total_iqd = models.BigIntegerField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    reference_no = models.CharField(max_length=80)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_settlements",
    )

    class Meta:
        db_table = "wallets_settlements"
        ordering = ["-created_at"]


class MerchantPayout(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "PENDING", "قيد التحويل"
        PAID = "PAID", "مدفوع"
        FAILED = "FAILED", "فشل"

    store = models.ForeignKey(MerchantStore, on_delete=models.PROTECT, related_name="payouts")
    settlement = models.ForeignKey(
        Settlement, on_delete=models.SET_NULL, null=True, blank=True, related_name="merchant_payouts"
    )
    amount_iqd = models.BigIntegerField()
    payout_ref = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "wallets_merchant_payouts"
        ordering = ["-created_at"]


class FinancialReconciliation(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        BALANCED = "BALANCED", "متطابق"
        MISMATCH = "MISMATCH", "عدم تطابق"

    run_date = models.DateField()
    total_credits_iqd = models.BigIntegerField(default=0)
    total_debits_iqd = models.BigIntegerField(default=0)
    discrepancy_iqd = models.BigIntegerField(default=0)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.BALANCED)
    report_json = models.JSONField(default=dict)

    class Meta:
        db_table = "wallets_reconciliations"
        ordering = ["-created_at"]
