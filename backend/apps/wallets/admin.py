from django.contrib import admin

from apps.wallets.models import (
    FinancialReconciliation,
    MerchantPayout,
    Settlement,
    TopUpRequest,
    Wallet,
    WalletLedger,
)

admin.site.register([Wallet, TopUpRequest, Settlement, MerchantPayout, FinancialReconciliation])


@admin.register(WalletLedger)
class WalletLedgerAdmin(admin.ModelAdmin):
    list_display = ("created_at", "wallet", "entry_type", "amount_iqd", "balance_after_iqd", "idempotency_key")
    readonly_fields = ("wallet", "entry_type", "amount_iqd", "balance_after_iqd", "reference_type", "reference_id", "idempotency_key", "description", "created_by", "created_at")

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False
