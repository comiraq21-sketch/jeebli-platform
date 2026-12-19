"""Serializers for Wallets, Immutable WalletLedger, TopUpRequests, Settlements & Finance Settings."""

from rest_framework import serializers

from apps.accounts.rbac import mask_phone_number
from apps.wallets.models import (
    FinancialReconciliation,
    MerchantPayout,
    PaymentTransaction,
    Settlement,
    TopUpRequest,
    Wallet,
    WalletLedger,
)


class WalletSerializer(serializers.ModelSerializer):
    owner_name = serializers.SerializerMethodField()
    owner_phone = serializers.SerializerMethodField()

    class Meta:
        model = Wallet
        fields = [
            "id",
            "wallet_type",
            "owner_user",
            "owner_phone",
            "owner_store",
            "owner_name",
            "currency",
            "available_balance_iqd",
            "held_balance_iqd",
            "allow_credit",
            "credit_limit_iqd",
            "updated_at",
        ]

    def get_owner_phone(self, obj: Wallet) -> str | None:
        return mask_phone_number(obj.owner_user.phone) if obj.owner_user else None

    def get_owner_name(self, obj: Wallet) -> str:
        if obj.owner_store:
            return obj.owner_store.name_ar
        if obj.owner_user:
            return obj.owner_user.full_name or mask_phone_number(obj.owner_user.phone)
        if obj.wallet_type == Wallet.WalletType.PLATFORM_REVENUE:
            return "خزينة إيرادات المنصة"
        if obj.wallet_type == Wallet.WalletType.PLATFORM_ESCROW:
            return "حساب الضمان (Escrow)"
        return "حساب المنصة"


class WalletLedgerSerializer(serializers.ModelSerializer):
    created_by_phone = serializers.SerializerMethodField()
    wallet_type = serializers.CharField(source="wallet.wallet_type", read_only=True)
    owner_name = serializers.SerializerMethodField()

    class Meta:
        model = WalletLedger
        fields = [
            "id",
            "wallet",
            "wallet_type",
            "owner_name",
            "entry_type",
            "amount_iqd",
            "balance_before_iqd",
            "balance_after_iqd",
            "reference_type",
            "reference_id",
            "financial_reference",
            "idempotency_key",
            "description",
            "reason",
            "metadata_json",
            "created_by",
            "created_by_phone",
            "created_at",
        ]

    def get_created_by_phone(self, obj: WalletLedger) -> str | None:
        return mask_phone_number(obj.created_by.phone) if obj.created_by else None

    def get_owner_name(self, obj: WalletLedger) -> str:
        w = obj.wallet
        if w.owner_store:
            return w.owner_store.name_ar
        if w.owner_user:
            return w.owner_user.full_name or mask_phone_number(w.owner_user.phone)
        if w.wallet_type == Wallet.WalletType.PLATFORM_REVENUE:
            return "إيرادات المنصة"
        if w.wallet_type == Wallet.WalletType.PLATFORM_ESCROW:
            return "حساب الضمان"
        return "المنصة"


class WalletAdjustSerializer(serializers.Serializer):
    entry_type = serializers.ChoiceField(
        choices=[WalletLedger.EntryType.ADJUSTMENT, WalletLedger.EntryType.CREDIT, WalletLedger.EntryType.DEBIT],
        default=WalletLedger.EntryType.ADJUSTMENT,
    )
    amount_iqd = serializers.IntegerField()
    description = serializers.CharField(max_length=255)
    idempotency_key = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")


class TopUpRequestSerializer(serializers.ModelSerializer):
    wallet_type = serializers.CharField(source="wallet.wallet_type", read_only=True)
    owner_phone = serializers.SerializerMethodField()
    owner_name = serializers.CharField(source="wallet.owner_user.full_name", read_only=True, default=None)
    owner_store_name = serializers.CharField(
        source="wallet.owner_store.name_ar", read_only=True, default=None
    )
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    channel_source_label = serializers.CharField(source="get_channel_source_display", read_only=True)
    receipt_display_url = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TopUpRequest
        fields = [
            "id",
            "wallet",
            "wallet_type",
            "owner_phone",
            "owner_name",
            "owner_store_name",
            "amount_iqd",
            "method",
            "method_label",
            "channel_source",
            "channel_source_label",
            "transfer_reference",
            "sender_phone_or_card",
            "receipt_url",
            "receipt_display_url",
            "reference_note",
            "status",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "idempotency_key",
            "created_at",
        ]
        read_only_fields = ["id", "status", "reviewed_by", "reviewed_at", "created_at"]

    def get_receipt_display_url(self, obj: TopUpRequest) -> str:
        if obj.receipt_file:
            try:
                return obj.receipt_file.url
            except ValueError:
                pass
        return obj.receipt_url or ""

    def get_owner_phone(self, obj: TopUpRequest) -> str | None:
        return mask_phone_number(obj.wallet.owner_user.phone) if obj.wallet and obj.wallet.owner_user else None

    def get_reviewed_by_name(self, obj: TopUpRequest) -> str | None:
        if obj.reviewed_by:
            return obj.reviewed_by.full_name or obj.reviewed_by.phone
        return None


class TopUpCreateSerializer(serializers.Serializer):
    wallet = serializers.UUIDField(required=False)
    amount_iqd = serializers.IntegerField(min_value=1000)
    method = serializers.ChoiceField(
        choices=TopUpRequest.Method.choices, default=TopUpRequest.Method.MANUAL_RECEIPT
    )
    channel_source = serializers.ChoiceField(
        choices=TopUpRequest.ChannelSource.choices,
        required=False,
        default=TopUpRequest.ChannelSource.WEBSITE,
    )
    transfer_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    sender_phone_or_card = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    receipt_url = serializers.URLField(required=False, allow_blank=True, default="")
    reference_note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class AdminManualTopUpSerializer(serializers.Serializer):
    wallet_id = serializers.UUIDField(required=False, allow_null=True)
    rider_id = serializers.UUIDField(required=False, allow_null=True)
    customer_id = serializers.UUIDField(required=False, allow_null=True)
    store_id = serializers.UUIDField(required=False, allow_null=True)
    amount_iqd = serializers.IntegerField(min_value=1000)
    method = serializers.ChoiceField(
        choices=TopUpRequest.Method.choices, default=TopUpRequest.Method.ZAIN_CASH
    )
    channel_source = serializers.ChoiceField(
        choices=TopUpRequest.ChannelSource.choices,
        default=TopUpRequest.ChannelSource.WHATSAPP,
    )
    transfer_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    sender_phone_or_card = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    receipt_url = serializers.URLField(required=False, allow_blank=True, default="")
    reference_note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    send_notification = serializers.BooleanField(default=True, required=False)
    submit_as_pending = serializers.BooleanField(default=False, required=False)

    def validate(self, attrs):
        if not (
            attrs.get("wallet_id")
            or attrs.get("rider_id")
            or attrs.get("customer_id")
            or attrs.get("store_id")
        ):
            raise serializers.ValidationError("يجب تحديد المحفظة أو العميل أو المندوب أو المتجر المستهدف للتعبئة.")
        return attrs


class AdminWalletSettingsSerializer(serializers.Serializer):
    allow_credit = serializers.BooleanField()
    credit_limit_iqd = serializers.IntegerField(min_value=0)


class FinancialReconciliationSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinancialReconciliation
        fields = [
            "id",
            "run_date",
            "total_credits_iqd",
            "total_debits_iqd",
            "discrepancy_iqd",
            "status",
            "report_json",
            "created_at",
        ]


class SettlementSerializer(serializers.ModelSerializer):
    wallet_type = serializers.CharField(source="wallet.wallet_type", read_only=True)
    owner_name = serializers.SerializerMethodField()
    owner_phone = serializers.CharField(source="wallet.owner_user.phone", read_only=True, default=None)
    approved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Settlement
        fields = [
            "id",
            "wallet",
            "wallet_type",
            "owner_name",
            "owner_phone",
            "period_start",
            "period_end",
            "total_iqd",
            "status",
            "reference_no",
            "approved_by",
            "approved_by_name",
            "created_at",
        ]

    def get_owner_name(self, obj: Settlement) -> str:
        w = obj.wallet
        if w.owner_store:
            return w.owner_store.name_ar
        if w.owner_user:
            return w.owner_user.full_name or w.owner_user.phone
        return "حساب المنصة"

    def get_approved_by_name(self, obj: Settlement) -> str | None:
        if obj.approved_by:
            return obj.approved_by.full_name or obj.approved_by.phone
        return None


class AdminSettlementCreateSerializer(serializers.Serializer):
    wallet = serializers.UUIDField()
    period_start = serializers.DateField()
    period_end = serializers.DateField()
    total_iqd = serializers.IntegerField(min_value=1000)
    reference_no = serializers.CharField(max_length=80)


class MerchantPayoutSerializer(serializers.ModelSerializer):
    class Meta:
        model = MerchantPayout
        fields = ["id", "store", "settlement", "amount_iqd", "payout_ref", "status", "paid_at", "created_at"]


class WalletTransferSerializer(serializers.Serializer):
    from_wallet_id = serializers.UUIDField()
    to_wallet_id = serializers.UUIDField()
    amount_iqd = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=255)
    financial_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")


class WalletWithdrawalSerializer(serializers.Serializer):
    amount_iqd = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=255)
    financial_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")


class PaymentTransactionSerializer(serializers.ModelSerializer):
    provider_label = serializers.CharField(source="get_provider_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "wallet",
            "initiated_by",
            "provider",
            "provider_label",
            "external_payment_id",
            "amount_iqd",
            "currency",
            "status",
            "status_label",
            "client_reported_status",
            "server_verified_at",
            "verified_by_webhook",
            "failure_reason",
            "idempotency_key",
            "ledger_entry",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class PaymentInitiateSerializer(serializers.Serializer):
    wallet = serializers.UUIDField(required=False)
    amount_iqd = serializers.IntegerField(min_value=1000)
    provider = serializers.ChoiceField(
        choices=PaymentTransaction.Provider.choices,
        default=PaymentTransaction.Provider.ZAIN_CASH,
    )
    currency = serializers.CharField(max_length=8, required=False, default="IQD")
    idempotency_key = serializers.CharField(max_length=140, required=False, allow_blank=True, default="")


class PaymentVerifySerializer(serializers.Serializer):
    client_reported_status = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")

