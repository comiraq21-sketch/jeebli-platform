"""Views for Wallets, Immutable Ledger, Transfers, Server-Verified Payments, TopUps & Reconciliation."""

import json
import uuid

from django.conf import settings
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.merchants.permissions import is_platform_admin, user_managed_store_ids
from apps.wallets.models import (
    FinancialIdempotencyRecord,
    FinancialReconciliation,
    PaymentTransaction,
    TopUpRequest,
    Wallet,
    WalletLedger,
)
from apps.wallets.providers.payment_gateway import verify_webhook_signature
from apps.wallets.serializers import (
    FinancialReconciliationSerializer,
    PaymentInitiateSerializer,
    PaymentTransactionSerializer,
    PaymentVerifySerializer,
    TopUpCreateSerializer,
    TopUpRequestSerializer,
    WalletAdjustSerializer,
    WalletLedgerSerializer,
    WalletSerializer,
    WalletTransferSerializer,
    WalletWithdrawalSerializer,
)
from apps.wallets.services import (
    approve_topup_request,
    check_or_register_idempotency,
    get_or_create_wallet,
    initiate_electronic_payment,
    post_ledger_entry,
    reject_topup_request,
    run_financial_reconciliation,
    transfer_between_wallets,
    verify_and_complete_electronic_payment,
    withdraw_from_wallet,
)


class WalletViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = WalletSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["wallet_type"]
    search_fields = ["owner_user__full_name", "owner_user__phone", "owner_store__name_ar"]

    def get_queryset(self):
        qs = Wallet.objects.select_related("owner_user", "owner_store").all().order_by("wallet_type", "-updated_at")
        if is_platform_admin(self.request.user):
            return qs
        managed_stores = user_managed_store_ids(self.request.user)
        return qs.filter(Q(owner_user=self.request.user) | Q(owner_store_id__in=managed_stores))

    @action(detail=True, methods=["get"], url_path="ledger")
    def ledger(self, request, pk=None):
        wallet = self.get_object()
        entries = WalletLedger.objects.filter(wallet=wallet).select_related("created_by")[:100]
        return api_success(WalletLedgerSerializer(entries, many=True).data)

    @action(detail=True, methods=["post"], url_path="adjust")
    def adjust(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("التعديل المالي الإداري يتطلب صلاحية إدارة المنصة.")
        wallet = self.get_object()
        serializer = WalletAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        idem = (
            data.get("idempotency_key")
            or request.headers.get("Idempotency-Key", "").strip()
            or f"admin-adj:{uuid.uuid4()}"
        )
        idem_rec, _ = check_or_register_idempotency(
            idempotency_key=f"adjust:{idem}",
            operation_type="WALLET_ADJUST",
            payload={
                "wallet_id": str(wallet.id),
                "entry_type": data["entry_type"],
                "amount_iqd": data["amount_iqd"],
            },
            actor=request.user,
        )
        entry, created = post_ledger_entry(
            wallet_id=wallet.id,
            entry_type=data["entry_type"],
            amount_iqd=data["amount_iqd"],
            reference_type="AdminAdjustment",
            reference_id=str(wallet.id),
            idempotency_key=idem,
            description=data["description"],
            reason=data["description"],
            actor=request.user,
        )
        if created:
            idem_rec.status = FinancialIdempotencyRecord.Status.COMPLETED
            idem_rec.ledger_entry = entry
            idem_rec.save(update_fields=["status", "ledger_entry", "updated_at"])
            record_audit_log(
                actor=request.user,
                action="WALLET_ADJUSTED",
                entity_type="Wallet",
                entity_id=str(wallet.id),
                after={"amount_iqd": data["amount_iqd"], "description": data["description"]},
                request=request,
            )
        wallet.refresh_from_db()
        return api_success(
            {
                "wallet": WalletSerializer(wallet).data,
                "ledger_entry": WalletLedgerSerializer(entry).data,
                "created": created,
            }
        )

    @action(detail=True, methods=["post"], url_path="withdraw")
    def withdraw(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("عملية السحب المالي تتطلب صلاحية إدارة المنصة.")
        wallet = self.get_object()
        serializer = WalletWithdrawalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        idem = (
            data.get("idempotency_key")
            or request.headers.get("Idempotency-Key", "").strip()
            or f"wd:{uuid.uuid4()}"
        )
        idem_rec, _ = check_or_register_idempotency(
            idempotency_key=f"withdraw-req:{idem}",
            operation_type="WALLET_WITHDRAWAL",
            payload={"wallet_id": str(wallet.id), "amount_iqd": data["amount_iqd"]},
            actor=request.user,
        )
        entry, created = withdraw_from_wallet(
            wallet_id=wallet.id,
            amount_iqd=data["amount_iqd"],
            idempotency_key=idem,
            reason=data["reason"],
            financial_reference=data.get("financial_reference", ""),
            actor=request.user,
            request=request,
        )
        if created:
            idem_rec.status = FinancialIdempotencyRecord.Status.COMPLETED
            idem_rec.ledger_entry = entry
            idem_rec.save(update_fields=["status", "ledger_entry", "updated_at"])
        wallet.refresh_from_db()
        return api_success(
            {
                "wallet": WalletSerializer(wallet).data,
                "ledger_entry": WalletLedgerSerializer(entry).data,
                "created": created,
            }
        )


class WalletTransferView(APIView):
    """Backend-only atomic wallet-to-wallet transfer with deadlock-free locking & idempotency."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [JSONParser]

    def post(self, request):
        serializer = WalletTransferSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        idem = (
            data.get("idempotency_key")
            or request.headers.get("Idempotency-Key", "").strip()
        )
        if not idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب للتحويلات."})

        debit_entry, credit_entry, created = transfer_between_wallets(
            from_wallet_id=data["from_wallet_id"],
            to_wallet_id=data["to_wallet_id"],
            amount_iqd=data["amount_iqd"],
            idempotency_key=idem,
            reason=data["reason"],
            financial_reference=data.get("financial_reference", ""),
            actor=request.user,
            request=request,
        )
        return api_success(
            {
                "debit_entry": WalletLedgerSerializer(debit_entry).data,
                "credit_entry": WalletLedgerSerializer(credit_entry).data,
                "created": created,
            },
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class PaymentInitiateView(APIView):
    """Initiate an electronic payment (does NOT credit wallet until server-side verification)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def post(self, request):
        from apps.support.models import SystemSetting

        pilot_setting = SystemSetting.objects.filter(key="pilot_scope_flags").first()
        pilot_cfg = pilot_setting.value_json if (pilot_setting and isinstance(pilot_setting.value_json, dict)) else {}
        if pilot_cfg.get("online_payment_enabled", False) is False:
            raise ValidationError(
                {"payment_method": "الدفع الإلكتروني متوقف مؤقتاً ضمن نطاق الإطلاق التجريبي (الدفع عند الاستلام فقط)."}
            )
        serializer = PaymentInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if data.get("wallet") and is_platform_admin(request.user):
            wallet = get_object_or_404(Wallet, id=data["wallet"])
        else:
            wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=request.user)

        idem = (
            data.get("idempotency_key")
            or request.headers.get("Idempotency-Key", "").strip()
            or f"epay-init:{uuid.uuid4()}"
        )
        tx, created = initiate_electronic_payment(
            wallet_id=wallet.id,
            amount_iqd=data["amount_iqd"],
            provider=data["provider"],
            idempotency_key=idem,
            actor=request.user,
            currency=data.get("currency", "IQD"),
        )
        return api_success(
            PaymentTransactionSerializer(tx).data,
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class PaymentVerifyView(APIView):
    """Server-side payment verification endpoint (NEVER trusts client-only notifications)."""

    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        tx = get_object_or_404(PaymentTransaction.objects.select_related("wallet"), id=pk)
        if not is_platform_admin(request.user) and tx.wallet.owner_user_id != request.user.id:
            raise PermissionDenied("لا تملك صلاحية التحقق من هذه المعاملة.")

        serializer = PaymentVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        verified_tx, credited = verify_and_complete_electronic_payment(
            payment_id=tx.id,
            client_reported_status=serializer.validated_data.get("client_reported_status", ""),
            actor=request.user,
            verified_by_webhook=False,
            request=request,
        )
        return api_success(
            {
                "payment": PaymentTransactionSerializer(verified_tx).data,
                "wallet_credited": credited,
            }
        )


class PaymentWebhookView(APIView):
    """HMAC-SHA256 authenticated server-to-server payment gateway webhook with strict schema & idempotent replay."""

    permission_classes = [AllowAny]
    authentication_classes = []

    ALLOWED_WEBHOOK_KEYS = frozenset(
        {
            "external_payment_id",
            "event_id",
            "status",
            "amount_iqd",
            "currency",
            "provider_reference",
            "timestamp",
        }
    )

    def post(self, request, provider: str):
        raw_body = request.body or b""
        signature = request.headers.get("X-Payment-Signature", "")
        if not verify_webhook_signature(raw_body=raw_body, signature_header=signature):
            raise PermissionDenied("توقيع إشعار بوابة الدفع (HMAC Signature) غير صالح.")

        try:
            payload = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        except ValueError as exc:
            raise ValidationError({"payload": "تنسيق JSON غير صالح."}) from exc

        if not isinstance(payload, dict):
            raise ValidationError({"payload": "يجب أن يكون جسم الطلب كائن JSON."})

        unexpected = set(payload.keys()) - self.ALLOWED_WEBHOOK_KEYS
        if unexpected:
            raise ValidationError({"unexpected_fields": f"حقول غير مسموح بها في إشعار الدفع: {', '.join(sorted(unexpected))}"})

        external_payment_id = str(payload.get("external_payment_id", "")).strip()
        if not external_payment_id:
            raise ValidationError({"external_payment_id": "معرّف الدفع الخارجي مطلوب."})

        tx = get_object_or_404(PaymentTransaction, external_payment_id=external_payment_id)
        verified_tx, credited = verify_and_complete_electronic_payment(
            payment_id=tx.id,
            verified_by_webhook=True,
            request=request,
        )
        return api_success(
            {
                "payment": PaymentTransactionSerializer(verified_tx).data,
                "wallet_credited": credited,
                "idempotent_replay": not credited,
            }
        )


class WalletRealtimeConfigView(APIView):
    """Return read-only Supabase Realtime channel metadata for UI balance display only."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        managed_stores = user_managed_store_ids(request.user)
        wallets = Wallet.objects.filter(
            Q(owner_user=request.user) | Q(owner_store_id__in=managed_stores)
        ).values_list("id", "wallet_type")
        return api_success(
            {
                "mode": "READ_ONLY_DISPLAY",
                "realtime_enabled": bool(getattr(settings, "SUPABASE_REALTIME_ENABLED", False)),
                "supabase_url": getattr(settings, "SUPABASE_URL", ""),
                "channels": [
                    {
                        "wallet_id": str(w_id),
                        "wallet_type": w_type,
                        "topic": f"wallet:{w_id}",
                        "events": ["wallet_balance_updated", "transaction_status_updated"],
                    }
                    for w_id, w_type in wallets
                ],
            }
        )


class TopUpRequestViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = TopUpRequestSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["status", "method", "channel_source"]
    search_fields = ["wallet__owner_user__full_name", "wallet__owner_user__phone", "transfer_reference", "reference_note"]

    def get_queryset(self):
        qs = TopUpRequest.objects.select_related(
            "wallet__owner_user", "wallet__owner_store", "reviewed_by"
        ).all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(wallet__owner_user=self.request.user)

    def create(self, request):
        from apps.support.models import SystemSetting

        pilot_setting = SystemSetting.objects.filter(key="pilot_scope_flags").first()
        pilot_cfg = pilot_setting.value_json if (pilot_setting and isinstance(pilot_setting.value_json, dict)) else {}
        if (
            pilot_cfg.get("manual_wallet_topup_enabled") is False
            or pilot_cfg.get("wallet_checkout_enabled") is False
        ):
            raise ValidationError(
                {"topup": "شحن المحفظة اليدوي متوقف مؤقتاً ضمن نطاق الإطلاق التجريبي (الدفع عند الاستلام فقط)."}
            )
        serializer = TopUpCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if data.get("wallet") and is_platform_admin(request.user):
            wallet = get_object_or_404(Wallet, id=data["wallet"])
        else:
            wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=request.user)

        idem = str(
            request.headers.get("Idempotency-Key") or request.data.get("idempotency_key") or ""
        ).strip()
        if not idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب لطلبات شحن المحفظة."})
        existing = TopUpRequest.objects.filter(idempotency_key=idem).first()
        if existing:
            return api_success(TopUpRequestSerializer(existing).data, status_code=status.HTTP_200_OK)

        receipt_file = request.FILES.get("receipt_file") or request.FILES.get("file")
        topup = TopUpRequest.objects.create(
            wallet=wallet,
            amount_iqd=data["amount_iqd"],
            method=data["method"],
            channel_source=data.get("channel_source", TopUpRequest.ChannelSource.WEBSITE),
            transfer_reference=data.get("transfer_reference", "").strip(),
            sender_phone_or_card=data.get("sender_phone_or_card", "").strip(),
            receipt_file=receipt_file,
            receipt_url=data.get("receipt_url", ""),
            reference_note=data.get("reference_note", ""),
            idempotency_key=idem,
        )
        return api_success(TopUpRequestSerializer(topup).data, status_code=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("اعتماد الشحن يتطلب صلاحية إدارة المنصة.")
        topup = approve_topup_request(topup_id=pk, admin_user=request.user, request=request)
        return api_success(TopUpRequestSerializer(topup).data)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("رفض الشحن يتطلب صلاحية إدارة المنصة.")
        note = str(request.data.get("note", ""))
        topup = reject_topup_request(topup_id=pk, admin_user=request.user, note=note, request=request)
        return api_success(TopUpRequestSerializer(topup).data)


class FinancialReconciliationView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        records = FinancialReconciliation.objects.all()[:20]
        return api_success(FinancialReconciliationSerializer(records, many=True).data)

    def post(self, request):
        recon = run_financial_reconciliation(actor=request.user, request=request)
        return api_success(FinancialReconciliationSerializer(recon).data, status_code=status.HTTP_201_CREATED)
