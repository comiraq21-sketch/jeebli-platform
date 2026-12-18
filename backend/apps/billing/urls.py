"""Serializers, Views, and URLs for Billing (SubscriptionPlans, Subscriptions, CommissionRules, Commissions)."""

import uuid
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.urls import include, path
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.routers import DefaultRouter
from rest_framework.views import APIView

from apps.accounts.models import RiderProfile
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.billing.models import (
    CommissionEntry,
    CommissionRule,
    Subscription,
    SubscriptionPayment,
    SubscriptionPlan,
)
from apps.billing.settlement_views import (
    AdminMerchantPayoutCreateView,
    AdminRiderDepositCreateView,
    AdminSettlementHubView,
    PublicRiderDepositChannelsView,
)
from apps.common.responses import api_success
from apps.merchants.permissions import IsAdminOrReadOnly
from apps.notifications.services import send_notification
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = [
            "id",
            "code",
            "name_ar",
            "name_en",
            "price_iqd",
            "duration_days",
            "requires_wallet_topup",
            "charges_order_commission",
            "min_wallet_balance_iqd",
            "max_concurrent_orders",
            "benefits_json",
            "is_active",
        ]


class SubscriptionPaymentSerializer(serializers.ModelSerializer):
    receipt_display_url = serializers.SerializerMethodField()

    class Meta:
        model = SubscriptionPayment
        fields = [
            "id",
            "amount_iqd",
            "method",
            "channel_source",
            "transfer_reference",
            "reference_note",
            "receipt_display_url",
            "status",
            "paid_at",
            "created_at",
        ]

    def get_receipt_display_url(self, obj: SubscriptionPayment) -> str:
        if obj.receipt_file:
            try:
                return obj.receipt_file.url
            except ValueError:
                pass
        return ""


class AdminSubscriptionSerializer(serializers.ModelSerializer):
    rider_name = serializers.CharField(source="rider.user.full_name", read_only=True)
    rider_phone = serializers.CharField(source="rider.user.phone", read_only=True)
    plan_name_ar = serializers.CharField(source="plan.name_ar", read_only=True)
    plan_price_iqd = serializers.IntegerField(source="plan.price_iqd", read_only=True)
    plan_duration_days = serializers.IntegerField(source="plan.duration_days", read_only=True)
    days_remaining = serializers.SerializerMethodField()
    latest_payment = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields = [
            "id",
            "rider",
            "rider_name",
            "rider_phone",
            "plan",
            "plan_name_ar",
            "plan_price_iqd",
            "plan_duration_days",
            "status",
            "starts_at",
            "ends_at",
            "days_remaining",
            "auto_renew",
            "latest_payment",
            "created_at",
        ]

    def get_days_remaining(self, obj: Subscription) -> int:
        if obj.status != Subscription.Status.ACTIVE:
            return 0
        delta = obj.ends_at - timezone.now()
        return max(0, int(delta.total_seconds() // 86400) + (1 if delta.total_seconds() > 0 else 0))

    def get_latest_payment(self, obj: Subscription):
        p = obj.payments.order_by("-created_at").first()
        if not p:
            return None
        return SubscriptionPaymentSerializer(p).data


class AdminManualSubscriptionActivateSerializer(serializers.Serializer):
    METHOD_CHOICES = [
        ("ZAIN_CASH", "زين كاش (ZainCash)"),
        ("MASTERCARD", "ماستر كارد / كي كارد"),
        ("WALLET", "خصم من رصيد محفظة المندوب"),
        ("WHATSAPP", "اتفاق واتساب"),
        ("WEBSITE_TRANSFER", "تحويل عبر الموقع / التطبيق"),
        ("CASH_OFFICE", "نقداً في المكتب"),
        ("BANK_TRANSFER", "تحويل مصرفي"),
        ("MANUAL_RECEIPT", "إيصال يدوي"),
    ]
    rider_id = serializers.UUIDField()
    plan_id = serializers.UUIDField()
    method = serializers.ChoiceField(choices=METHOD_CHOICES, default="ZAIN_CASH")
    channel_source = serializers.CharField(max_length=24, default="WHATSAPP", required=False)
    amount_iqd = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    duration_days = serializers.IntegerField(min_value=1, max_value=365, required=False, allow_null=True)
    transfer_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    reference_note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    extend_if_active = serializers.BooleanField(default=True, required=False)
    send_notification = serializers.BooleanField(default=True, required=False)


class CommissionRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CommissionRule
        fields = [
            "id",
            "name",
            "order_type",
            "store_type",
            "fee_type",
            "percent_rate",
            "fixed_iqd",
            "is_active",
        ]


class CommissionEntrySerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)

    class Meta:
        model = CommissionEntry
        fields = [
            "id",
            "order",
            "order_number",
            "rule",
            "gross_amount_iqd",
            "commission_iqd",
            "ledger_entry",
            "idempotency_key",
            "created_at",
        ]


class SubscriptionPlanViewSet(viewsets.ModelViewSet):
    queryset = SubscriptionPlan.objects.all()
    serializer_class = SubscriptionPlanSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["is_active", "requires_wallet_topup", "charges_order_commission"]

    def perform_create(self, serializer):
        plan = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="SUBSCRIPTION_PLAN_CREATED",
            entity_type="SubscriptionPlan",
            entity_id=str(plan.id),
            after={"code": plan.code, "price_iqd": plan.price_iqd},
            request=self.request,
        )

    def perform_update(self, serializer):
        plan = serializer.instance
        before = {
            "price_iqd": plan.price_iqd,
            "requires_wallet_topup": plan.requires_wallet_topup,
            "charges_order_commission": plan.charges_order_commission,
            "is_active": plan.is_active,
        }
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="SUBSCRIPTION_PLAN_UPDATED",
            entity_type="SubscriptionPlan",
            entity_id=str(updated.id),
            before=before,
            after={
                "price_iqd": updated.price_iqd,
                "requires_wallet_topup": updated.requires_wallet_topup,
                "charges_order_commission": updated.charges_order_commission,
                "is_active": updated.is_active,
            },
            request=self.request,
        )


class AdminSubscriptionListView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = (
            Subscription.objects.select_related("rider__user", "plan")
            .prefetch_related("payments")
            .order_by("-created_at")
        )
        status_param = (request.query_params.get("status") or "").strip()
        if status_param:
            qs = qs.filter(status=status_param)
        rider_id = (request.query_params.get("rider_id") or "").strip()
        if rider_id:
            qs = qs.filter(rider_id=rider_id)
        plan_id = (request.query_params.get("plan_id") or "").strip()
        if plan_id:
            qs = qs.filter(plan_id=plan_id)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(rider__user__full_name__icontains=search)
                | Q(rider__user__phone__icontains=search)
                | Q(plan__name_ar__icontains=search)
            )
        return api_success(AdminSubscriptionSerializer(qs[:150], many=True).data)


class AdminManualSubscriptionActivateView(APIView):
    """Activate a rider subscription manually via ZainCash, MasterCard, WhatsApp, Cash or Wallet."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = AdminManualSubscriptionActivateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        rider = get_object_or_404(RiderProfile.objects.select_related("user"), id=data["rider_id"])
        plan = get_object_or_404(SubscriptionPlan, id=data["plan_id"])

        amount_iqd = int(data["amount_iqd"]) if data.get("amount_iqd") is not None else int(plan.price_iqd)
        duration_days = int(data["duration_days"]) if data.get("duration_days") else int(plan.duration_days)
        method = data["method"]
        channel_source = data.get("channel_source") or "WHATSAPP"
        receipt_file = request.FILES.get("receipt_file") or request.FILES.get("file")

        now = timezone.now()
        with transaction.atomic():
            starts_at = now
            if data.get("extend_if_active", True):
                active_sub = (
                    Subscription.objects.filter(
                        rider=rider, status=Subscription.Status.ACTIVE, ends_at__gt=now
                    )
                    .order_by("-ends_at")
                    .first()
                )
                if active_sub is not None and active_sub.plan_id == plan.id:
                    starts_at = active_sub.ends_at
            ends_at = starts_at + timedelta(days=duration_days)

            sub = Subscription.objects.create(
                rider=rider,
                plan=plan,
                status=Subscription.Status.ACTIVE,
                starts_at=starts_at,
                ends_at=ends_at,
                auto_renew=False,
            )

            payment = SubscriptionPayment.objects.create(
                subscription=sub,
                amount_iqd=amount_iqd,
                method=method,
                channel_source=channel_source,
                transfer_reference=data.get("transfer_reference", "").strip(),
                reference_note=data.get("reference_note", "").strip(),
                receipt_file=receipt_file,
                processed_by=request.user,
                status=SubscriptionPayment.Status.PAID,
                idempotency_key=f"sub-pay:{sub.id}:{uuid.uuid4()}",
                paid_at=now,
            )

            if amount_iqd > 0:
                if method == "WALLET":
                    rider_wallet = get_or_create_wallet(
                        wallet_type=Wallet.WalletType.RIDER, owner_user=rider.user
                    )
                    post_ledger_entry(
                        wallet_id=rider_wallet.id,
                        entry_type=WalletLedger.EntryType.DEBIT,
                        amount_iqd=-amount_iqd,
                        reference_type="SubscriptionPayment",
                        reference_id=str(payment.id),
                        idempotency_key=f"sub-debit:{payment.id}",
                        description=f"تفعيل باقة اشتراك: {plan.name_ar}",
                        actor=request.user,
                    )

                platform_wallet = get_or_create_wallet(
                    wallet_type=Wallet.WalletType.PLATFORM_REVENUE
                )
                post_ledger_entry(
                    wallet_id=platform_wallet.id,
                    entry_type=WalletLedger.EntryType.CREDIT,
                    amount_iqd=amount_iqd,
                    reference_type="SubscriptionPayment",
                    reference_id=str(payment.id),
                    idempotency_key=f"sub-rev:{payment.id}",
                    description=f"إيراد اشتراك ({plan.name_ar}) — {rider.user.full_name or rider.user.phone} ({method})",
                    actor=request.user,
                )

            record_audit_log(
                actor=request.user,
                action="SUBSCRIPTION_MANUALLY_ACTIVATED",
                entity_type="Subscription",
                entity_id=str(sub.id),
                after={
                    "rider_id": str(rider.id),
                    "plan": plan.name_ar,
                    "amount_iqd": amount_iqd,
                    "method": method,
                    "channel_source": channel_source,
                },
                request=request,
            )

        if data.get("send_notification", True):
            send_notification(
                user=rider.user,
                channel="PUSH",
                event_type="SUBSCRIPTION_ACTIVATED",
                dedup_key=f"sub-act-notif:{sub.id}",
                title_ar="تم تفعيل باقة اشتراكك بنجاح",
                body_ar=f"تم تفعيل باقة «{plan.name_ar}» لمدة {duration_days} يوم حتى {ends_at.strftime('%Y-%m-%d')}.",
            )

        return api_success(
            AdminSubscriptionSerializer(sub).data,
            status_code=status.HTTP_201_CREATED,
        )


class AdminSubscriptionApproveView(APIView):
    """Approve a pending subscription manually."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        with transaction.atomic():
            sub = get_object_or_404(Subscription.objects.select_for_update(), pk=pk)
            if sub.status == Subscription.Status.ACTIVE:
                raise ValidationError({"status": "هذا الاشتراك مفعل مسبقاً."})
            now = timezone.now()
            sub.status = Subscription.Status.ACTIVE
            sub.starts_at = now
            sub.ends_at = now + timedelta(days=sub.plan.duration_days)
            sub.save(update_fields=["status", "starts_at", "ends_at", "updated_at"])

            pending_pay = sub.payments.filter(status=SubscriptionPayment.Status.PENDING).first()
            if pending_pay:
                pending_pay.status = SubscriptionPayment.Status.PAID
                pending_pay.paid_at = now
                pending_pay.processed_by = request.user
                pending_pay.save(update_fields=["status", "paid_at", "processed_by", "updated_at"])
                if pending_pay.amount_iqd > 0:
                    platform_wallet = get_or_create_wallet(
                        wallet_type=Wallet.WalletType.PLATFORM_REVENUE
                    )
                    post_ledger_entry(
                        wallet_id=platform_wallet.id,
                        entry_type=WalletLedger.EntryType.CREDIT,
                        amount_iqd=pending_pay.amount_iqd,
                        reference_type="SubscriptionPayment",
                        reference_id=str(pending_pay.id),
                        idempotency_key=f"sub-approve-rev:{pending_pay.id}",
                        description=f"اعتماد اشتراك: {sub.plan.name_ar}",
                        actor=request.user,
                    )

            record_audit_log(
                actor=request.user,
                action="SUBSCRIPTION_APPROVED",
                entity_type="Subscription",
                entity_id=str(sub.id),
                after={"status": sub.status},
                request=request,
            )
        return api_success(AdminSubscriptionSerializer(sub).data)


class AdminSubscriptionCancelView(APIView):
    """Cancel an active or pending subscription."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        sub = get_object_or_404(Subscription, pk=pk)
        sub.status = Subscription.Status.CANCELLED
        sub.save(update_fields=["status", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="SUBSCRIPTION_CANCELLED",
            entity_type="Subscription",
            entity_id=str(sub.id),
            after={"status": sub.status},
            request=request,
        )
        return api_success(AdminSubscriptionSerializer(sub).data)


class CommissionRuleViewSet(viewsets.ModelViewSet):
    queryset = CommissionRule.objects.all()
    serializer_class = CommissionRuleSerializer
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    filterset_fields = ["order_type", "fee_type", "is_active"]


class CommissionEntryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = CommissionEntry.objects.select_related("order", "rule").all()
    serializer_class = CommissionEntrySerializer
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    filterset_fields = ["order", "rule"]
    search_fields = ["order__order_number", "rule__name"]


router = DefaultRouter()
router.register("plans", SubscriptionPlanViewSet, basename="subscription-plan")
router.register("commission-rules", CommissionRuleViewSet, basename="commission-rule")
router.register("commissions", CommissionEntryViewSet, basename="commission-entry")

urlpatterns = [
    path("subscriptions/", AdminSubscriptionListView.as_view(), name="billing-subscriptions-list"),
    path(
        "subscriptions/manual-activate/",
        AdminManualSubscriptionActivateView.as_view(),
        name="billing-subscriptions-manual-activate",
    ),
    path(
        "subscriptions/<uuid:pk>/approve/",
        AdminSubscriptionApproveView.as_view(),
        name="billing-subscription-approve",
    ),
    path(
        "subscriptions/<uuid:pk>/cancel/",
        AdminSubscriptionCancelView.as_view(),
        name="billing-subscription-cancel",
    ),
    path("admin/settlement-hub/", AdminSettlementHubView.as_view(), name="billing-admin-settlement-hub"),
    path("admin/rider-deposits/", AdminRiderDepositCreateView.as_view(), name="billing-admin-rider-deposits"),
    path("admin/merchant-payouts/", AdminMerchantPayoutCreateView.as_view(), name="billing-admin-merchant-payouts"),
    path("public/rider-deposit-channels/", PublicRiderDepositChannelsView.as_view(), name="billing-public-deposit-channels"),
    path("", include(router.urls)),
]