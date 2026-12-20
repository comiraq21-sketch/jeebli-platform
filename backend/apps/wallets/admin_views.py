"""Admin Finance Center API views: manual top-ups, Iraq payment channels, global ledger & settlements."""

import csv
import uuid
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import CustomerProfile, RiderProfile, User
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.billing.models import CommissionEntry, Subscription
from apps.common.pagination import paginate_queryset_response
from apps.common.responses import api_success
from apps.merchants.models import MerchantStore
from apps.notifications.services import send_notification
from apps.support.models import SystemSetting
from apps.wallets.models import Settlement, TopUpRequest, Wallet, WalletLedger
from apps.wallets.serializers import (
    AdminManualTopUpSerializer,
    AdminSettlementCreateSerializer,
    AdminWalletSettingsSerializer,
    SettlementSerializer,
    TopUpRequestSerializer,
    WalletLedgerSerializer,
    WalletSerializer,
)
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


DEFAULT_FINANCE_SETTINGS = {
    "zaincash_enabled": False,
    "zaincash_wallet_number": "",
    "zaincash_account_name": "شركة جيبلي للتوصيل",
    "mastercard_enabled": False,
    "mastercard_card_number": "",
    "mastercard_holder_name": "JEEBLI FINANCE",
    "whatsapp_enabled": False,
    "whatsapp_finance_phone": "",
    "website_transfer_enabled": False,
    "cash_office_enabled": True,
    "cash_office_address": "بغداد — العراق",
    "min_topup_iqd": 5000,
    "max_topup_iqd": 5000000,
    "min_rider_balance_iqd": 0,
    "default_rider_credit_limit_iqd": 25000,
    "default_commission_percent": 10,
    "auto_notify_on_topup": True,
    "transfer_instructions_ar": (
        "خدمة التعبئة الإلكترونية غير متاحة حالياً في مرحلة التجربة المغلقة. "
        "سيتم تفعيل قنوات الشحن فور إدخال البيانات الرسمية من الإدارة."
    ),
}


def get_finance_settings_data() -> dict:
    setting = SystemSetting.objects.filter(key="finance_payment_settings").first()
    raw = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
    merged = {**DEFAULT_FINANCE_SETTINGS, **raw}
    return merged


class PublicPaymentChannelsView(APIView):
    """Return active manual transfer channels (ZainCash, MasterCard, WhatsApp, Cash Office) to authenticated users."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        cfg = get_finance_settings_data()
        return api_success(
            {
                "zaincash": {
                    "enabled": bool(cfg["zaincash_enabled"]),
                    "wallet_number": cfg["zaincash_wallet_number"],
                    "account_name": cfg["zaincash_account_name"],
                },
                "mastercard": {
                    "enabled": bool(cfg["mastercard_enabled"]),
                    "card_number": cfg["mastercard_card_number"],
                    "holder_name": cfg["mastercard_holder_name"],
                },
                "whatsapp": {
                    "enabled": bool(cfg["whatsapp_enabled"]),
                    "phone": cfg["whatsapp_finance_phone"],
                },
                "website_transfer_enabled": bool(cfg["website_transfer_enabled"]),
                "cash_office": {
                    "enabled": bool(cfg["cash_office_enabled"]),
                    "address": cfg["cash_office_address"],
                },
                "min_topup_iqd": int(cfg["min_topup_iqd"]),
                "max_topup_iqd": int(cfg["max_topup_iqd"]),
                "transfer_instructions_ar": cfg["transfer_instructions_ar"],
            }
        )


class AdminFinanceSettingsView(APIView):
    """Manage all Wallets, Payment Channels (ZainCash/MasterCard/WhatsApp) & Finance Rules."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [JSONParser]

    def get(self, request):
        return api_success(get_finance_settings_data())

    def put(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError({"settings": "بيانات الإعدادات غير صالحة."})

        current = get_finance_settings_data()
        merged = {**current}

        bool_keys = (
            "zaincash_enabled",
            "mastercard_enabled",
            "whatsapp_enabled",
            "website_transfer_enabled",
            "cash_office_enabled",
            "auto_notify_on_topup",
        )
        str_keys = (
            "zaincash_wallet_number",
            "zaincash_account_name",
            "mastercard_card_number",
            "mastercard_holder_name",
            "whatsapp_finance_phone",
            "cash_office_address",
            "transfer_instructions_ar",
        )
        int_keys = (
            "min_topup_iqd",
            "max_topup_iqd",
            "min_rider_balance_iqd",
            "default_rider_credit_limit_iqd",
        )

        # Enforce financial-lock: reject changes to financial limits/commission without explicit financial permission
        from apps.accounts.rbac import get_effective_permissions

        user_perms = get_effective_permissions(request.user)
        if "settings.edit_financial" not in user_perms:
            locked_fin_keys = (
                "min_topup_iqd",
                "max_topup_iqd",
                "default_rider_credit_limit_iqd",
                "default_commission_percent",
            )
            for lk in locked_fin_keys:
                if lk in request.data and request.data[lk] not in (None, ""):
                    if str(request.data[lk]).strip() != str(merged.get(lk, "")).strip():
                        from rest_framework import status as drf_status
                        from rest_framework.response import Response

                        return Response(
                            {
                                "success": False,
                                "error": {
                                    "code": "FORBIDDEN",
                                    "message": "تعديل حدود الشحن وسقف ائتمان المندوب والعمولة الافتراضية مقيّد بصلاحية مالية مخصصة.",
                                    "details": {"field": lk},
                                },
                            },
                            status=drf_status.HTTP_403_FORBIDDEN,
                        )

        for k in bool_keys:
            if k in request.data:
                merged[k] = bool(request.data[k])
        for k in str_keys:
            if k in request.data:
                merged[k] = str(request.data[k] or "").strip()
        for k in int_keys:
            if k in request.data and request.data[k] != "":
                try:
                    val = int(request.data[k])
                    if val < 0 and k != "min_rider_balance_iqd":
                        raise ValueError
                    merged[k] = val
                except (TypeError, ValueError) as exc:
                    raise ValidationError({k: "يرجى إدخال رقم صحيح صالح."}) from exc

        if "default_commission_percent" in request.data:
            try:
                pct = float(request.data["default_commission_percent"])
                if pct < 0 or pct > 100:
                    raise ValueError
                merged["default_commission_percent"] = round(pct, 2)
            except (TypeError, ValueError) as exc:
                raise ValidationError({"default_commission_percent": "نسبة العمولة يجب أن تكون بين 0 و 100."}) from exc

        setting, _ = SystemSetting.objects.get_or_create(
            key="finance_payment_settings",
            defaults={
                "is_public": False,
                "description": "إعدادات المحافظ وقنوات الدفع اليدوي (زين كاش / ماستر كارد / واتساب)",
            },
        )
        setting.value_json = merged
        setting.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="FINANCE_SETTINGS_UPDATED",
            entity_type="SystemSetting",
            entity_id="finance_payment_settings",
            after=merged,
            request=request,
        )
        return api_success(merged)


class AdminFinanceSummaryView(APIView):
    """Executive financial summary KPIs across Platform, Riders, Merchants & Subscriptions."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = today_start - timedelta(days=30)

        rev_sum = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.PLATFORM_REVENUE).aggregate(
                s=Sum("available_balance_iqd")
            )["s"]
            or 0
        )
        escrow_sum = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.PLATFORM_ESCROW).aggregate(
                s=Sum("available_balance_iqd")
            )["s"]
            or 0
        )
        riders_sum = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.RIDER).aggregate(
                s=Sum("available_balance_iqd")
            )["s"]
            or 0
        )
        merchants_sum = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.MERCHANT).aggregate(
                s=Sum("available_balance_iqd")
            )["s"]
            or 0
        )
        customers_sum = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.CUSTOMER).aggregate(
                s=Sum("available_balance_iqd")
            )["s"]
            or 0
        )
        held_sum = Wallet.objects.aggregate(s=Sum("held_balance_iqd"))["s"] or 0

        pending_topups = TopUpRequest.objects.filter(status=TopUpRequest.Status.PENDING)
        pending_topups_count = pending_topups.count()
        pending_topups_amount = pending_topups.aggregate(s=Sum("amount_iqd"))["s"] or 0

        approved_today = (
            TopUpRequest.objects.filter(
                status=TopUpRequest.Status.APPROVED, reviewed_at__gte=today_start
            ).aggregate(s=Sum("amount_iqd"))["s"]
            or 0
        )
        approved_month = (
            TopUpRequest.objects.filter(
                status=TopUpRequest.Status.APPROVED, reviewed_at__gte=month_start
            ).aggregate(s=Sum("amount_iqd"))["s"]
            or 0
        )

        pending_settlements = Settlement.objects.filter(status=Settlement.Status.PENDING)
        pending_settlements_count = pending_settlements.count()
        pending_settlements_amount = pending_settlements.aggregate(s=Sum("total_iqd"))["s"] or 0

        active_subs = Subscription.objects.filter(
            status=Subscription.Status.ACTIVE, ends_at__gt=now
        ).count()
        subs_revenue = (
            Subscription.objects.filter(payments__status="PAID").aggregate(
                s=Sum("payments__amount_iqd")
            )["s"]
            or 0
        )
        commissions_sum = CommissionEntry.objects.aggregate(s=Sum("commission_iqd"))["s"] or 0

        topups_by_method = list(
            TopUpRequest.objects.filter(status=TopUpRequest.Status.APPROVED)
            .values("method")
            .annotate(count=Count("id"), total_iqd=Sum("amount_iqd"))
            .order_by("-total_iqd")
        )

        return api_success(
            {
                "platform_revenue_iqd": int(rev_sum),
                "platform_escrow_iqd": int(escrow_sum),
                "total_riders_balance_iqd": int(riders_sum),
                "total_merchants_balance_iqd": int(merchants_sum),
                "total_customers_balance_iqd": int(customers_sum),
                "total_held_balance_iqd": int(held_sum),
                "wallets_count": Wallet.objects.count(),
                "pending_topups_count": pending_topups_count,
                "pending_topups_amount_iqd": int(pending_topups_amount),
                "approved_topups_today_iqd": int(approved_today),
                "approved_topups_month_iqd": int(approved_month),
                "pending_settlements_count": pending_settlements_count,
                "pending_settlements_amount_iqd": int(pending_settlements_amount),
                "active_subscriptions_count": active_subs,
                "subscriptions_revenue_iqd": int(subs_revenue),
                "total_commissions_iqd": int(commissions_sum),
                "topups_by_method": topups_by_method,
            }
        )


class AdminManualTopUpView(APIView):
    """Instant admin manual top-up for ZainCash / MasterCard / WhatsApp / Website transfers."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = AdminManualTopUpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if data.get("wallet_id"):
            wallet = get_object_or_404(
                Wallet.objects.select_related("owner_user", "owner_store__merchant__user"),
                id=data["wallet_id"],
            )
        elif data.get("rider_id"):
            rider = get_object_or_404(
                RiderProfile.objects.select_related("user"), id=data["rider_id"]
            )
            wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider.user)
        elif data.get("customer_id"):
            cid = data["customer_id"]
            profile = (
                CustomerProfile.objects.select_related("user")
                .filter(Q(id=cid) | Q(user_id=cid))
                .first()
            )
            customer_user = profile.user if profile else get_object_or_404(User, id=cid)
            wallet = get_or_create_wallet(
                wallet_type=Wallet.WalletType.CUSTOMER,
                owner_user=customer_user,
            )
        else:
            store = get_object_or_404(
                MerchantStore.objects.select_related("merchant__user"), id=data["store_id"]
            )
            wallet = get_or_create_wallet(
                wallet_type=Wallet.WalletType.MERCHANT,
                owner_user=store.merchant.user,
                owner_store=store,
            )

        receipt_file = request.FILES.get("receipt_file") or request.FILES.get("file")
        now = timezone.now()
        raw_idem = str(
            request.headers.get("Idempotency-Key")
            or request.data.get("idempotency_key")
            or ""
        ).strip()
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب للعمليات المالية."})
        idem_key = f"admin-manual-topup:{raw_idem[:100]}"
        existing_topup = TopUpRequest.objects.filter(idempotency_key=idem_key).select_related("wallet").first()
        if existing_topup is not None:
            return api_success(
                {
                    "topup": TopUpRequestSerializer(existing_topup, context={"request": request}).data,
                    "wallet": WalletSerializer(existing_topup.wallet, context={"request": request}).data,
                    "entry": None,
                    "idempotent_replay": True,
                }
            )
        submit_as_pending = bool(data.get("submit_as_pending", False))

        staff_name = (request.user.full_name or request.user.phone or "موظف").strip()
        raw_note = data.get("reference_note", "").strip()
        final_note = raw_note
        if submit_as_pending:
            prefix = f"محال للموافقة بواسطة: {staff_name}"
            final_note = f"{prefix} — {raw_note}" if raw_note else prefix
            final_note = final_note[:255]

        entry = None
        with transaction.atomic():
            topup = TopUpRequest.objects.create(
                wallet=wallet,
                amount_iqd=data["amount_iqd"],
                method=data["method"],
                channel_source=data["channel_source"],
                transfer_reference=data.get("transfer_reference", "").strip(),
                sender_phone_or_card=data.get("sender_phone_or_card", "").strip(),
                receipt_file=receipt_file,
                receipt_url=data.get("receipt_url", "").strip(),
                reference_note=final_note,
                status=TopUpRequest.Status.PENDING if submit_as_pending else TopUpRequest.Status.APPROVED,
                reviewed_by=None if submit_as_pending else request.user,
                reviewed_at=None if submit_as_pending else now,
                idempotency_key=idem_key,
            )

            if submit_as_pending:
                record_audit_log(
                    actor=request.user,
                    action="MANUAL_TOPUP_REFERRED",
                    entity_type="TopUpRequest",
                    entity_id=str(topup.id),
                    after={
                        "wallet_id": str(wallet.id),
                        "amount_iqd": topup.amount_iqd,
                        "method": topup.method,
                        "channel_source": topup.channel_source,
                        "transfer_reference": topup.transfer_reference,
                        "status": "PENDING",
                    },
                    request=request,
                )
            else:
                desc_parts = [
                    f"تعبئة محفظة ({topup.get_method_display()} — {topup.get_channel_source_display()})"
                ]
                if topup.transfer_reference:
                    desc_parts.append(f"مرجع: {topup.transfer_reference}")
                if topup.reference_note:
                    desc_parts.append(topup.reference_note)

                entry, _ = post_ledger_entry(
                    wallet_id=wallet.id,
                    entry_type=WalletLedger.EntryType.TOPUP,
                    amount_iqd=topup.amount_iqd,
                    reference_type="TopUpRequest",
                    reference_id=str(topup.id),
                    idempotency_key=f"topup:{topup.id}",
                    description=" | ".join(desc_parts)[:255],
                    actor=request.user,
                )

                record_audit_log(
                    actor=request.user,
                    action="MANUAL_TOPUP_COMPLETED",
                    entity_type="TopUpRequest",
                    entity_id=str(topup.id),
                    after={
                        "wallet_id": str(wallet.id),
                        "amount_iqd": topup.amount_iqd,
                        "method": topup.method,
                        "channel_source": topup.channel_source,
                        "transfer_reference": topup.transfer_reference,
                    },
                    request=request,
                )

        wallet.refresh_from_db()
        if not submit_as_pending:
            notify_user = wallet.owner_user or (
                wallet.owner_store.merchant.user if wallet.owner_store else None
            )
            if notify_user is not None and data.get("send_notification", True):
                send_notification(
                    user=notify_user,
                    channel="PUSH",
                    event_type="WALLET_TOPUP_CREDITED",
                    dedup_key=f"manual-topup-notif:{topup.id}",
                    title_ar="تمت تعبئة رصيد محفظتك",
                    body_ar=(
                        f"تم شحن محفظتك بمبلغ {topup.amount_iqd:,} د.ع عبر {topup.get_method_display()}. "
                        f"رصيدك المتاح الآن: {wallet.available_balance_iqd:,} د.ع."
                    ),
                )

        return api_success(
            {
                "topup": TopUpRequestSerializer(topup).data,
                "wallet": WalletSerializer(wallet).data,
                "ledger_entry": WalletLedgerSerializer(entry).data if entry else None,
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminWalletSettingsView(APIView):
    """Update per-wallet credit allowance & credit limit."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def patch(self, request, pk):
        wallet = get_object_or_404(Wallet, id=pk)
        serializer = AdminWalletSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        before = {
            "allow_credit": wallet.allow_credit,
            "credit_limit_iqd": wallet.credit_limit_iqd,
        }
        wallet.allow_credit = bool(data["allow_credit"])
        wallet.credit_limit_iqd = int(data["credit_limit_iqd"]) if wallet.allow_credit else 0
        wallet.save(update_fields=["allow_credit", "credit_limit_iqd", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="WALLET_CREDIT_SETTINGS_UPDATED",
            entity_type="Wallet",
            entity_id=str(wallet.id),
            before=before,
            after={
                "allow_credit": wallet.allow_credit,
                "credit_limit_iqd": wallet.credit_limit_iqd,
            },
            request=request,
        )
        return api_success(WalletSerializer(wallet).data)


def _filter_global_ledger(query_params):
    qs = WalletLedger.objects.select_related(
        "wallet__owner_user", "wallet__owner_store", "created_by"
    ).order_by("-created_at")
    wallet_type = (query_params.get("wallet_type") or "").strip()
    if wallet_type:
        qs = qs.filter(wallet__wallet_type=wallet_type)
    entry_type = (query_params.get("entry_type") or "").strip()
    if entry_type:
        qs = qs.filter(entry_type=entry_type)
    search = (query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(description__icontains=search)
            | Q(reference_id__icontains=search)
            | Q(wallet__owner_user__full_name__icontains=search)
            | Q(wallet__owner_user__phone__icontains=search)
            | Q(wallet__owner_store__name_ar__icontains=search)
        )
    return qs


class AdminGlobalLedgerView(APIView):
    """Global financial ledger across all wallets with filters."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _filter_global_ledger(request.query_params)
        return paginate_queryset_response(
            qs,
            request,
            lambda page: WalletLedgerSerializer(page, many=True).data,
        )


class AdminGlobalLedgerExportView(APIView):
    """Export filtered global ledger entries to UTF-8 BOM CSV."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _filter_global_ledger(request.query_params)[:500]
        rows = WalletLedgerSerializer(qs, many=True).data

        response = HttpResponse(content_type="text/csv; charset=utf-8-sig")
        response["Content-Disposition"] = 'attachment; filename="jeebli-ledger.csv"'
        response.write("\ufeff")
        writer = csv.writer(response)
        writer.writerow(["التاريخ", "نوع المحفظة", "المالك", "نوع القيد", "المبلغ (د.ع)", "الرصيد بعد", "الوصف"])
        for row in rows:
            writer.writerow(
                [
                    row["created_at"],
                    row["wallet_type"],
                    row["owner_name"],
                    row["entry_type"],
                    row["amount_iqd"],
                    row["balance_after_iqd"],
                    row["description"],
                ]
            )
        return response


class AdminSettlementListCreateView(APIView):
    """List or create wallet settlement payouts."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = Settlement.objects.select_related(
            "wallet__owner_user", "wallet__owner_store", "approved_by"
        ).order_by("-created_at")
        status_param = (request.query_params.get("status") or "").strip()
        if status_param:
            qs = qs.filter(status=status_param)
        return paginate_queryset_response(
            qs,
            request,
            lambda page: SettlementSerializer(page, many=True).data,
        )

    def post(self, request):
        serializer = AdminSettlementCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        wallet = get_object_or_404(Wallet, id=data["wallet"])
        settlement = Settlement.objects.create(
            wallet=wallet,
            period_start=data["period_start"],
            period_end=data["period_end"],
            total_iqd=data["total_iqd"],
            reference_no=data["reference_no"].strip(),
            status=Settlement.Status.PENDING,
        )
        return api_success(SettlementSerializer(settlement).data, status_code=status.HTTP_201_CREATED)


class AdminSettlementActionView(APIView):
    """Complete (debits wallet atomically) or cancel a pending Settlement."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk, action_name: str):
        with transaction.atomic():
            settlement = get_object_or_404(
                Settlement.objects.select_for_update(), id=pk
            )
            if settlement.status != Settlement.Status.PENDING:
                raise ValidationError({"status": "تمت معالجة هذه التسوية مسبقاً."})

            if action_name == "complete":
                post_ledger_entry(
                    wallet_id=settlement.wallet_id,
                    entry_type=WalletLedger.EntryType.SETTLEMENT,
                    amount_iqd=-int(settlement.total_iqd),
                    reference_type="Settlement",
                    reference_id=str(settlement.id),
                    idempotency_key=f"settlement:{settlement.id}",
                    description=f"صرف تسوية مالية — مرجع: {settlement.reference_no}",
                    actor=request.user,
                )
                settlement.status = Settlement.Status.COMPLETED
                settlement.approved_by = request.user
                settlement.save(update_fields=["status", "approved_by", "updated_at"])
                audit_action = "SETTLEMENT_COMPLETED"
            else:
                settlement.status = Settlement.Status.CANCELLED
                settlement.approved_by = request.user
                settlement.save(update_fields=["status", "approved_by", "updated_at"])
                audit_action = "SETTLEMENT_CANCELLED"

            record_audit_log(
                actor=request.user,
                action=audit_action,
                entity_type="Settlement",
                entity_id=str(settlement.id),
                after={"total_iqd": settlement.total_iqd, "reference_no": settlement.reference_no},
                request=request,
            )
        return api_success(SettlementSerializer(settlement).data)
