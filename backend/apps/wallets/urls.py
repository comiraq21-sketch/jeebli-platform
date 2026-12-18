"""URL routes for Wallets, Ledger, TopUps, Admin Finance Center, and Reconciliation."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.wallets.admin_views import (
    AdminFinanceSettingsView,
    AdminFinanceSummaryView,
    AdminGlobalLedgerExportView,
    AdminGlobalLedgerView,
    AdminManualTopUpView,
    AdminSettlementActionView,
    AdminSettlementListCreateView,
    AdminWalletSettingsView,
    PublicPaymentChannelsView,
)
from apps.wallets.views import (
    FinancialReconciliationView,
    PaymentInitiateView,
    PaymentVerifyView,
    PaymentWebhookView,
    TopUpRequestViewSet,
    WalletRealtimeConfigView,
    WalletTransferView,
    WalletViewSet,
)

router = DefaultRouter()
router.register("topups", TopUpRequestViewSet, basename="topup-request")
router.register("", WalletViewSet, basename="wallet")

urlpatterns = [
    path("reconcile/", FinancialReconciliationView.as_view(), name="wallets-reconcile"),
    path("transfer/", WalletTransferView.as_view(), name="wallets-transfer"),
    path("realtime-config/", WalletRealtimeConfigView.as_view(), name="wallets-realtime-config"),
    path("payments/initiate/", PaymentInitiateView.as_view(), name="wallets-payment-initiate"),
    path("payments/<uuid:pk>/verify/", PaymentVerifyView.as_view(), name="wallets-payment-verify"),
    path("payments/webhook/<str:provider>/", PaymentWebhookView.as_view(), name="wallets-payment-webhook"),
    path("payment-channels/", PublicPaymentChannelsView.as_view(), name="wallets-payment-channels"),
    path("admin/summary/", AdminFinanceSummaryView.as_view(), name="wallets-admin-summary"),
    path("admin/finance-settings/", AdminFinanceSettingsView.as_view(), name="wallets-admin-finance-settings"),
    path("admin/manual-topup/", AdminManualTopUpView.as_view(), name="wallets-admin-manual-topup"),
    path("admin/wallets/<uuid:pk>/settings/", AdminWalletSettingsView.as_view(), name="wallets-admin-wallet-settings"),
    path("admin/ledger/", AdminGlobalLedgerView.as_view(), name="wallets-admin-ledger"),
    path("admin/ledger/export/", AdminGlobalLedgerExportView.as_view(), name="wallets-admin-ledger-export"),
    path("admin/settlements/", AdminSettlementListCreateView.as_view(), name="wallets-admin-settlements"),
    path(
        "admin/settlements/<uuid:pk>/complete/",
        AdminSettlementActionView.as_view(),
        {"action_name": "complete"},
        name="wallets-admin-settlement-complete",
    ),
    path(
        "admin/settlements/<uuid:pk>/cancel/",
        AdminSettlementActionView.as_view(),
        {"action_name": "cancel"},
        name="wallets-admin-settlement-cancel",
    ),
    path("", include(router.urls)),
]