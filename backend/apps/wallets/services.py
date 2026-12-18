"""Atomic WalletLedger services, Idempotency, Transfers, Electronic Payment Verification & Reconciliation."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import timedelta
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.exceptions import APIException, ValidationError

from apps.accounts.services import record_audit_log
from apps.wallets.models import (
    FinancialIdempotencyRecord,
    FinancialReconciliation,
    PaymentTransaction,
    TopUpRequest,
    Wallet,
    WalletLedger,
)
from apps.wallets.providers.payment_gateway import (
    BasePaymentGatewayVerifier,
    PaymentGatewayError,
    PaymentGatewayTimeoutError,
    get_payment_gateway_verifier,
)
from apps.wallets.realtime import (
    schedule_transaction_status_broadcast,
    schedule_wallet_balance_broadcast,
)


class IdempotencyConflictError(APIException):
    """HTTP 409 when the same Idempotency-Key is reused with a different request payload."""

    status_code = http_status.HTTP_409_CONFLICT
    default_detail = "تم استخدام مفتاح منع التكرار (Idempotency-Key) مسبقاً مع بيانات مختلفة."
    default_code = "idempotency_conflict"


def compute_request_hash(payload: dict[str, Any]) -> str:
    """Deterministic SHA-256 hash of a financial request payload."""
    canonical = json.dumps(payload, sort_keys=True, default=str, ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def check_or_register_idempotency(
    *,
    idempotency_key: str,
    operation_type: str,
    payload: dict[str, Any],
    actor=None,
) -> tuple[FinancialIdempotencyRecord, bool]:
    """Register a new idempotency key or return an existing completed record.

    Raises IdempotencyConflictError (409) if the key was previously used with a different payload.
    Returns (record, is_new).
    """
    if not idempotency_key or not idempotency_key.strip():
        raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب."})

    req_hash = compute_request_hash(payload)
    try:
        with transaction.atomic():
            record = FinancialIdempotencyRecord.objects.create(
                idempotency_key=idempotency_key.strip(),
                operation_type=operation_type,
                request_hash=req_hash,
                actor=actor,
                status=FinancialIdempotencyRecord.Status.IN_PROGRESS,
            )
            return record, True
    except IntegrityError:
        existing = FinancialIdempotencyRecord.objects.get(idempotency_key=idempotency_key.strip())
        if existing.request_hash != req_hash or existing.operation_type != operation_type:
            raise IdempotencyConflictError()
        return existing, False


def get_or_create_wallet(*, wallet_type: str, owner_user=None, owner_store=None) -> Wallet:
    """Fetch or create a segregated wallet by type and owner."""
    if wallet_type in (Wallet.WalletType.PLATFORM_REVENUE, Wallet.WalletType.PLATFORM_ESCROW):
        wallet, _ = Wallet.objects.get_or_create(
            wallet_type=wallet_type,
            owner_user=None,
            owner_store=None,
            defaults={"currency": "IQD"},
        )
        return wallet
    if owner_store is not None:
        wallet, _ = Wallet.objects.get_or_create(
            wallet_type=wallet_type,
            owner_store=owner_store,
            defaults={"owner_user": owner_user, "currency": "IQD"},
        )
        return wallet
    wallet, _ = Wallet.objects.get_or_create(
        wallet_type=wallet_type,
        owner_user=owner_user,
        owner_store=None,
        defaults={"currency": "IQD"},
    )
    return wallet


def post_ledger_entry(
    *,
    wallet_id,
    entry_type: str,
    amount_iqd: int,
    reference_type: str,
    reference_id: str,
    idempotency_key: str,
    description: str,
    actor=None,
    reason: str = "",
    financial_reference: str = "",
    metadata: dict[str, Any] | None = None,
) -> tuple[WalletLedger, bool]:
    """Atomically append an immutable WalletLedger entry with strict idempotency and balance guards.

    Uses row-level locking (`select_for_update`) inside `transaction.atomic()` and safe
    `IntegrityError` handling for concurrent duplicate idempotency keys.

    Returns (ledger_entry, created).
    """
    if amount_iqd == 0:
        raise ValidationError({"amount_iqd": "مبلغ القيد يجب ألا يساوي صفراً."})
    if not idempotency_key or not str(idempotency_key).strip():
        raise ValidationError({"idempotency_key": "مفتاح منع التكرار idempotency_key مطلوب."})
    if not description or not str(description).strip():
        raise ValidationError({"description": "سبب ووصف العملية المالية مطلوب."})

    idem_key = str(idempotency_key).strip()
    fin_ref = financial_reference.strip() if financial_reference else f"{reference_type}:{reference_id}"
    reason_text = reason.strip() if reason else description.strip()

    with transaction.atomic():
        existing = WalletLedger.objects.filter(idempotency_key=idem_key).first()
        if existing is not None:
            return existing, False

        wallet = Wallet.objects.select_for_update().get(id=wallet_id)

        # Re-check idempotency after acquiring the wallet row lock
        existing = WalletLedger.objects.filter(idempotency_key=idem_key).first()
        if existing is not None:
            return existing, False

        balance_before = wallet.available_balance_iqd
        new_balance = balance_before + amount_iqd

        min_allowed = -wallet.credit_limit_iqd if wallet.allow_credit else 0
        if new_balance < min_allowed:
            raise ValidationError({"amount_iqd": "الرصيد غير كافٍ ولا يُسمح بالرصيد السالب لهذه المحفظة."})

        try:
            with transaction.atomic():
                entry = WalletLedger.objects.create(
                    wallet=wallet,
                    entry_type=entry_type,
                    amount_iqd=amount_iqd,
                    balance_before_iqd=balance_before,
                    balance_after_iqd=new_balance,
                    reference_type=reference_type,
                    reference_id=str(reference_id),
                    financial_reference=fin_ref,
                    idempotency_key=idem_key,
                    description=description.strip(),
                    reason=reason_text,
                    metadata_json=metadata or {},
                    created_by=actor,
                )
        except IntegrityError:
            existing = WalletLedger.objects.get(idempotency_key=idem_key)
            return existing, False

        wallet.available_balance_iqd = new_balance
        wallet.save(update_fields=["available_balance_iqd", "updated_at"])

        schedule_wallet_balance_broadcast(
            wallet_id=wallet.id,
            available_balance_iqd=new_balance,
            held_balance_iqd=wallet.held_balance_iqd,
            currency=wallet.currency,
            entry_type=entry_type,
            financial_reference=fin_ref,
        )
        return entry, True


def transfer_between_wallets(
    *,
    from_wallet_id,
    to_wallet_id,
    amount_iqd: int,
    idempotency_key: str,
    reason: str,
    financial_reference: str = "",
    actor=None,
    request=None,
) -> tuple[WalletLedger, WalletLedger, bool]:
    """Atomically transfer IQD between two wallets with deadlock-free deterministic row locking.

    Returns (debit_entry, credit_entry, created).
    """
    if amount_iqd <= 0:
        raise ValidationError({"amount_iqd": "مبلغ التحويل يجب أن يكون أكبر من صفر."})
    if str(from_wallet_id) == str(to_wallet_id):
        raise ValidationError({"to_wallet_id": "لا يمكن التحويل إلى نفس المحفظة."})
    if not idempotency_key or not idempotency_key.strip():
        raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب."})
    if not reason or not reason.strip():
        raise ValidationError({"reason": "سبب التحويل مطلوب."})

    idem_base = idempotency_key.strip()
    out_key = f"transfer:out:{idem_base}"
    in_key = f"transfer:in:{idem_base}"
    transfer_ref = financial_reference.strip() or f"TRF-{uuid.uuid4().hex[:10].upper()}"

    payload = {
        "from_wallet_id": str(from_wallet_id),
        "to_wallet_id": str(to_wallet_id),
        "amount_iqd": int(amount_iqd),
    }

    with transaction.atomic():
        record, is_new = check_or_register_idempotency(
            idempotency_key=f"transfer:{idem_base}",
            operation_type="WALLET_TRANSFER",
            payload=payload,
            actor=actor,
        )
        if not is_new:
            existing_out = WalletLedger.objects.filter(idempotency_key=out_key).first()
            existing_in = WalletLedger.objects.filter(idempotency_key=in_key).first()
            if existing_out and existing_in:
                return existing_out, existing_in, False

        # Lock both wallets in deterministic UUID string order to prevent deadlocks
        ordered_ids = sorted([str(from_wallet_id), str(to_wallet_id)])
        locked_wallets = {
            str(w.id): w for w in Wallet.objects.select_for_update().filter(id__in=ordered_ids).order_by("id")
        }
        if str(from_wallet_id) not in locked_wallets or str(to_wallet_id) not in locked_wallets:
            raise ValidationError({"wallet": "إحدى المحفظتين غير موجودة."})

        src_wallet = locked_wallets[str(from_wallet_id)]
        dst_wallet = locked_wallets[str(to_wallet_id)]

        min_allowed = -src_wallet.credit_limit_iqd if src_wallet.allow_credit else 0
        if src_wallet.available_balance_iqd - amount_iqd < min_allowed:
            raise ValidationError({"amount_iqd": "الرصيد غير كافٍ لإتمام التحويل."})

        src_before = src_wallet.available_balance_iqd
        src_after = src_before - amount_iqd
        dst_before = dst_wallet.available_balance_iqd
        dst_after = dst_before + amount_iqd

        debit_entry = WalletLedger.objects.create(
            wallet=src_wallet,
            entry_type=WalletLedger.EntryType.TRANSFER_OUT,
            amount_iqd=-amount_iqd,
            balance_before_iqd=src_before,
            balance_after_iqd=src_after,
            reference_type="WalletTransfer",
            reference_id=transfer_ref,
            financial_reference=transfer_ref,
            idempotency_key=out_key,
            description=f"تحويل صادر إلى المحفظة {dst_wallet.id}: {reason.strip()}",
            reason=reason.strip(),
            metadata_json={"counterparty_wallet_id": str(dst_wallet.id)},
            created_by=actor,
        )
        credit_entry = WalletLedger.objects.create(
            wallet=dst_wallet,
            entry_type=WalletLedger.EntryType.TRANSFER_IN,
            amount_iqd=amount_iqd,
            balance_before_iqd=dst_before,
            balance_after_iqd=dst_after,
            reference_type="WalletTransfer",
            reference_id=transfer_ref,
            financial_reference=transfer_ref,
            idempotency_key=in_key,
            description=f"تحويل وارد من المحفظة {src_wallet.id}: {reason.strip()}",
            reason=reason.strip(),
            metadata_json={"counterparty_wallet_id": str(src_wallet.id)},
            created_by=actor,
        )

        src_wallet.available_balance_iqd = src_after
        src_wallet.save(update_fields=["available_balance_iqd", "updated_at"])
        dst_wallet.available_balance_iqd = dst_after
        dst_wallet.save(update_fields=["available_balance_iqd", "updated_at"])

        record.status = FinancialIdempotencyRecord.Status.COMPLETED
        record.ledger_entry = debit_entry
        record.response_body_json = {
            "transfer_ref": transfer_ref,
            "debit_entry_id": str(debit_entry.id),
            "credit_entry_id": str(credit_entry.id),
        }
        record.save(update_fields=["status", "ledger_entry", "response_body_json", "updated_at"])

        if actor is not None:
            record_audit_log(
                actor=actor,
                action="WALLET_TRANSFER",
                entity_type="WalletTransfer",
                entity_id=transfer_ref,
                after={
                    "from_wallet_id": str(from_wallet_id),
                    "to_wallet_id": str(to_wallet_id),
                    "amount_iqd": amount_iqd,
                    "reason": reason.strip(),
                },
                request=request,
            )

        schedule_wallet_balance_broadcast(
            wallet_id=src_wallet.id,
            available_balance_iqd=src_after,
            held_balance_iqd=src_wallet.held_balance_iqd,
            currency=src_wallet.currency,
            entry_type=WalletLedger.EntryType.TRANSFER_OUT,
            financial_reference=transfer_ref,
        )
        schedule_wallet_balance_broadcast(
            wallet_id=dst_wallet.id,
            available_balance_iqd=dst_after,
            held_balance_iqd=dst_wallet.held_balance_iqd,
            currency=dst_wallet.currency,
            entry_type=WalletLedger.EntryType.TRANSFER_IN,
            financial_reference=transfer_ref,
        )
        return debit_entry, credit_entry, True


def withdraw_from_wallet(
    *,
    wallet_id,
    amount_iqd: int,
    idempotency_key: str,
    reason: str,
    financial_reference: str = "",
    actor=None,
    request=None,
) -> tuple[WalletLedger, bool]:
    """Atomically withdraw funds from a wallet with strict negative-balance protection."""
    if amount_iqd <= 0:
        raise ValidationError({"amount_iqd": "مبلغ السحب يجب أن يكون أكبر من صفر."})
    ref = financial_reference.strip() or f"WD-{uuid.uuid4().hex[:10].upper()}"
    entry, created = post_ledger_entry(
        wallet_id=wallet_id,
        entry_type=WalletLedger.EntryType.WITHDRAWAL,
        amount_iqd=-amount_iqd,
        reference_type="Withdrawal",
        reference_id=ref,
        financial_reference=ref,
        idempotency_key=f"withdraw:{idempotency_key.strip()}",
        description=f"سحب رصيد: {reason.strip()}",
        reason=reason.strip(),
        actor=actor,
    )
    if created and actor is not None:
        record_audit_log(
            actor=actor,
            action="WALLET_WITHDRAWAL",
            entity_type="Wallet",
            entity_id=str(wallet_id),
            after={"amount_iqd": amount_iqd, "reason": reason.strip(), "financial_reference": ref},
            request=request,
        )
    return entry, created


@transaction.atomic
def initiate_electronic_payment(
    *,
    wallet_id,
    amount_iqd: int,
    provider: str,
    idempotency_key: str,
    actor=None,
    currency: str = "IQD",
    external_payment_id: str = "",
) -> tuple[PaymentTransaction, bool]:
    """Create an INITIATED electronic payment record without modifying any wallet balance."""
    if amount_iqd <= 0:
        raise ValidationError({"amount_iqd": "مبلغ الدفع يجب أن يكون أكبر من صفر."})
    if not idempotency_key or not idempotency_key.strip():
        raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب."})

    idem = idempotency_key.strip()
    existing = PaymentTransaction.objects.filter(idempotency_key=idem).first()
    if existing is not None:
        if existing.amount_iqd != amount_iqd or str(existing.wallet_id) != str(wallet_id):
            raise IdempotencyConflictError()
        return existing, False

    ext_id = external_payment_id.strip() or f"EPAY-{provider}-{uuid.uuid4().hex[:12].upper()}"
    tx = PaymentTransaction.objects.create(
        wallet_id=wallet_id,
        initiated_by=actor,
        provider=provider,
        external_payment_id=ext_id,
        amount_iqd=amount_iqd,
        currency=currency.upper(),
        status=PaymentTransaction.Status.INITIATED,
        idempotency_key=idem,
    )
    schedule_transaction_status_broadcast(
        wallet_id=tx.wallet_id,
        transaction_id=tx.id,
        transaction_type="PAYMENT_TRANSACTION",
        status=tx.status,
        amount_iqd=tx.amount_iqd,
    )
    return tx, True


@transaction.atomic
def verify_and_complete_electronic_payment(
    *,
    payment_id=None,
    external_payment_id: str = "",
    client_reported_status: str = "",
    actor=None,
    verified_by_webhook: bool = False,
    request=None,
    verifier: BasePaymentGatewayVerifier | None = None,
) -> tuple[PaymentTransaction, bool]:
    """Verify an electronic payment STRICTLY server-side with the payment gateway.

    Client-reported statuses are recorded for audit ONLY and NEVER trusted to credit balances.
    Returns (payment_transaction, wallet_credited_now).
    """
    qs = PaymentTransaction.objects.select_for_update()
    if payment_id is not None:
        tx = qs.get(id=payment_id)
    elif external_payment_id:
        tx = qs.get(external_payment_id=external_payment_id)
    else:
        raise ValidationError({"payment_id": "معرّف المعاملة مطلوب للتحقق."})

    if client_reported_status:
        tx.client_reported_status = client_reported_status[:32]

    # Idempotent: already verified -> return without crediting again
    if tx.status == PaymentTransaction.Status.VERIFIED and tx.ledger_entry_id is not None:
        return tx, False

    if tx.status in (PaymentTransaction.Status.CANCELLED, PaymentTransaction.Status.EXPIRED):
        raise ValidationError({"status": "لا يمكن اعتماد معاملة ملغاة أو منتهية الصلاحية."})

    gateway = verifier or get_payment_gateway_verifier(tx.provider)
    try:
        result = gateway.verify_payment(
            external_payment_id=tx.external_payment_id,
            expected_amount_iqd=tx.amount_iqd,
            expected_currency=tx.currency,
        )
    except PaymentGatewayTimeoutError as exc:
        tx.status = PaymentTransaction.Status.PENDING_VERIFICATION
        tx.failure_reason = str(exc)[:255]
        tx.save(update_fields=["status", "client_reported_status", "failure_reason", "updated_at"])
        schedule_transaction_status_broadcast(
            wallet_id=tx.wallet_id,
            transaction_id=tx.id,
            transaction_type="PAYMENT_TRANSACTION",
            status=tx.status,
            amount_iqd=tx.amount_iqd,
        )
        return tx, False
    except PaymentGatewayError as exc:
        tx.status = PaymentTransaction.Status.FAILED
        tx.failure_reason = str(exc)[:255]
        tx.save(update_fields=["status", "client_reported_status", "failure_reason", "updated_at"])
        schedule_transaction_status_broadcast(
            wallet_id=tx.wallet_id,
            transaction_id=tx.id,
            transaction_type="PAYMENT_TRANSACTION",
            status=tx.status,
            amount_iqd=tx.amount_iqd,
        )
        return tx, False

    tx.gateway_response_json = result.raw_payload
    if not result.verified:
        if result.gateway_status in ("PENDING", "PROCESSING", "INITIATED"):
            tx.status = PaymentTransaction.Status.PENDING_VERIFICATION
        else:
            tx.status = PaymentTransaction.Status.FAILED
        tx.failure_reason = result.failure_reason[:255]
        tx.save(
            update_fields=[
                "status",
                "client_reported_status",
                "gateway_response_json",
                "failure_reason",
                "updated_at",
            ]
        )
        schedule_transaction_status_broadcast(
            wallet_id=tx.wallet_id,
            transaction_id=tx.id,
            transaction_type="PAYMENT_TRANSACTION",
            status=tx.status,
            amount_iqd=tx.amount_iqd,
        )
        return tx, False

    # Server verification succeeded! Credit the wallet atomically with idempotency.
    ledger_entry, created = post_ledger_entry(
        wallet_id=tx.wallet_id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=tx.amount_iqd,
        reference_type="PaymentTransaction",
        reference_id=str(tx.id),
        financial_reference=tx.external_payment_id,
        idempotency_key=f"epay:{tx.id}",
        description=f"شحن إلكتروني موثّق عبر الخادم ({tx.get_provider_display()})",
        reason=f"دفع إلكتروني موثّق — مرجع {tx.external_payment_id}",
        metadata={"provider": tx.provider, "verified_by_webhook": verified_by_webhook},
        actor=actor or tx.initiated_by,
    )
    tx.status = PaymentTransaction.Status.VERIFIED
    tx.server_verified_at = timezone.now()
    tx.verified_by_webhook = verified_by_webhook
    tx.failure_reason = ""
    tx.ledger_entry = ledger_entry
    tx.save(
        update_fields=[
            "status",
            "client_reported_status",
            "server_verified_at",
            "verified_by_webhook",
            "gateway_response_json",
            "failure_reason",
            "ledger_entry",
            "updated_at",
        ]
    )

    if actor or tx.initiated_by:
        record_audit_log(
            actor=actor or tx.initiated_by,
            action="ELECTRONIC_PAYMENT_VERIFIED",
            entity_type="PaymentTransaction",
            entity_id=str(tx.id),
            after={
                "external_payment_id": tx.external_payment_id,
                "amount_iqd": tx.amount_iqd,
                "provider": tx.provider,
                "verified_by_webhook": verified_by_webhook,
            },
            request=request,
        )

    schedule_transaction_status_broadcast(
        wallet_id=tx.wallet_id,
        transaction_id=tx.id,
        transaction_type="PAYMENT_TRANSACTION",
        status=tx.status,
        amount_iqd=tx.amount_iqd,
    )
    return tx, created


@transaction.atomic
def approve_topup_request(*, topup_id, admin_user, request=None) -> TopUpRequest:
    """Confirm a pending TopUpRequest and credit the wallet exactly once."""
    topup = TopUpRequest.objects.select_for_update().get(id=topup_id)
    if topup.status != TopUpRequest.Status.PENDING:
        raise ValidationError({"status": "تمت معالجة طلب الشحن هذا مسبقاً."})

    topup.status = TopUpRequest.Status.APPROVED
    topup.reviewed_by = admin_user
    topup.reviewed_at = timezone.now()
    topup.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])

    post_ledger_entry(
        wallet_id=topup.wallet_id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=topup.amount_iqd,
        reference_type="TopUpRequest",
        reference_id=str(topup.id),
        financial_reference=topup.transfer_reference or f"TOPUP-{str(topup.id)[:8].upper()}",
        idempotency_key=f"topup:{topup.id}",
        description=f"تأكيد شحن محفظة ({topup.get_method_display()})",
        reason=topup.reference_note or f"اعتماد طلب شحن ({topup.get_method_display()})",
        actor=admin_user,
    )
    record_audit_log(
        actor=admin_user,
        action="TOPUP_APPROVED",
        entity_type="TopUpRequest",
        entity_id=str(topup.id),
        after={"amount_iqd": topup.amount_iqd, "wallet_id": str(topup.wallet_id)},
        request=request,
    )
    schedule_transaction_status_broadcast(
        wallet_id=topup.wallet_id,
        transaction_id=topup.id,
        transaction_type="TOPUP_REQUEST",
        status=topup.status,
        amount_iqd=topup.amount_iqd,
    )
    return topup


@transaction.atomic
def reject_topup_request(*, topup_id, admin_user, note: str = "", request=None) -> TopUpRequest:
    topup = TopUpRequest.objects.select_for_update().get(id=topup_id)
    if topup.status != TopUpRequest.Status.PENDING:
        raise ValidationError({"status": "تمت معالجة طلب الشحن هذا مسبقاً."})
    topup.status = TopUpRequest.Status.REJECTED
    topup.reviewed_by = admin_user
    topup.reviewed_at = timezone.now()
    if note:
        topup.reference_note = note
    topup.save(update_fields=["status", "reviewed_by", "reviewed_at", "reference_note", "updated_at"])
    record_audit_log(
        actor=admin_user,
        action="TOPUP_REJECTED",
        entity_type="TopUpRequest",
        entity_id=str(topup.id),
        after={"note": note},
        request=request,
    )
    schedule_transaction_status_broadcast(
        wallet_id=topup.wallet_id,
        transaction_id=topup.id,
        transaction_type="TOPUP_REQUEST",
        status=topup.status,
        amount_iqd=topup.amount_iqd,
    )
    return topup


def run_financial_reconciliation(
    actor=None,
    request=None,
    stale_minutes: int = 30,
) -> FinancialReconciliation:
    """Comprehensive financial audit & reconciliation.

    Verifies:
    1. Every wallet's stored balance matches the sum of its immutable WalletLedger entries.
    2. Ledger balance arithmetic continuity (balance_before + amount == balance_after).
    3. Duplicate financial operations (duplicate ledger reference tuples & duplicate approved transfer refs).
    4. Incomplete / stuck or orphan operations (stale pending topups/payments, approved topups
       or verified payments missing a ledger entry).
    """
    wallets = list(Wallet.objects.all())
    mismatches = []
    ledger_chain_breaks = []
    duplicate_operations = []
    incomplete_operations = []
    total_credits = 0
    total_debits = 0

    for wallet in wallets:
        entries = list(wallet.ledger_entries.order_by("created_at", "id"))
        ledger_sum = sum(e.amount_iqd for e in entries)
        credits = sum(e.amount_iqd for e in entries if e.amount_iqd > 0)
        debits = sum(abs(e.amount_iqd) for e in entries if e.amount_iqd < 0)
        total_credits += credits
        total_debits += debits

        if ledger_sum != wallet.available_balance_iqd:
            mismatches.append(
                {
                    "wallet_id": str(wallet.id),
                    "wallet_type": wallet.wallet_type,
                    "stored_balance_iqd": wallet.available_balance_iqd,
                    "ledger_sum_iqd": ledger_sum,
                    "diff_iqd": wallet.available_balance_iqd - ledger_sum,
                }
            )

        running = 0
        for e in entries:
            running += e.amount_iqd
            if e.balance_after_iqd != running:
                ledger_chain_breaks.append(
                    {
                        "wallet_id": str(wallet.id),
                        "ledger_entry_id": str(e.id),
                        "expected_balance_after_iqd": running,
                        "recorded_balance_after_iqd": e.balance_after_iqd,
                    }
                )

    # Detect duplicate ledger entries sharing (wallet, reference_type, reference_id, entry_type)
    # excluding intentional admin adjustments on the same wallet
    dup_ledger_qs = (
        WalletLedger.objects.exclude(reference_type="AdminAdjustment")
        .values("wallet_id", "reference_type", "reference_id", "entry_type")
        .annotate(cnt=Count("id"))
        .filter(cnt__gt=1)
    )
    for row in dup_ledger_qs:
        duplicate_operations.append(
            {
                "kind": "DUPLICATE_LEDGER_REFERENCE",
                "wallet_id": str(row["wallet_id"]),
                "reference_type": row["reference_type"],
                "reference_id": row["reference_id"],
                "entry_type": row["entry_type"],
                "count": row["cnt"],
            }
        )

    # Detect duplicate non-empty transfer references among approved TopUpRequests
    dup_topup_refs = (
        TopUpRequest.objects.filter(status=TopUpRequest.Status.APPROVED)
        .exclude(transfer_reference="")
        .values("transfer_reference")
        .annotate(cnt=Count("id"))
        .filter(cnt__gt=1)
    )
    for row in dup_topup_refs:
        duplicate_operations.append(
            {
                "kind": "DUPLICATE_TOPUP_TRANSFER_REFERENCE",
                "transfer_reference": row["transfer_reference"],
                "count": row["cnt"],
            }
        )

    # Detect orphan APPROVED TopUpRequests missing a WalletLedger entry
    approved_topups = TopUpRequest.objects.filter(status=TopUpRequest.Status.APPROVED).values_list("id", "amount_iqd")
    ledger_topup_ids = set(
        WalletLedger.objects.filter(reference_type="TopUpRequest").values_list("reference_id", flat=True)
    )
    for topup_id, amount_iqd in approved_topups:
        if str(topup_id) not in ledger_topup_ids:
            incomplete_operations.append(
                {
                    "kind": "APPROVED_TOPUP_MISSING_LEDGER",
                    "topup_id": str(topup_id),
                    "amount_iqd": amount_iqd,
                }
            )

    # Detect VERIFIED PaymentTransactions missing a WalletLedger entry
    orphan_payments = PaymentTransaction.objects.filter(
        status=PaymentTransaction.Status.VERIFIED, ledger_entry__isnull=True
    )
    for p in orphan_payments:
        incomplete_operations.append(
            {
                "kind": "VERIFIED_PAYMENT_MISSING_LEDGER",
                "payment_id": str(p.id),
                "external_payment_id": p.external_payment_id,
                "amount_iqd": p.amount_iqd,
            }
        )

    # Detect stale/incomplete pending operations older than stale_minutes
    stale_cutoff = timezone.now() - timedelta(minutes=stale_minutes)
    stale_topups = TopUpRequest.objects.filter(
        status=TopUpRequest.Status.PENDING, created_at__lt=stale_cutoff
    )
    for t in stale_topups:
        incomplete_operations.append(
            {
                "kind": "STALE_PENDING_TOPUP",
                "topup_id": str(t.id),
                "amount_iqd": t.amount_iqd,
                "created_at": t.created_at.isoformat(),
            }
        )

    stale_payments = PaymentTransaction.objects.filter(
        status__in=[PaymentTransaction.Status.INITIATED, PaymentTransaction.Status.PENDING_VERIFICATION],
        created_at__lt=stale_cutoff,
    )
    for p in stale_payments:
        incomplete_operations.append(
            {
                "kind": "STALE_INCOMPLETE_PAYMENT",
                "payment_id": str(p.id),
                "external_payment_id": p.external_payment_id,
                "status": p.status,
                "amount_iqd": p.amount_iqd,
                "created_at": p.created_at.isoformat(),
            }
        )

    discrepancy = sum(abs(m["diff_iqd"]) for m in mismatches)
    has_critical_anomaly = bool(
        mismatches
        or ledger_chain_breaks
        or duplicate_operations
        or any(
            op["kind"] in ("APPROVED_TOPUP_MISSING_LEDGER", "VERIFIED_PAYMENT_MISSING_LEDGER")
            for op in incomplete_operations
        )
    )
    recon = FinancialReconciliation.objects.create(
        run_date=timezone.localdate(),
        total_credits_iqd=total_credits,
        total_debits_iqd=total_debits,
        discrepancy_iqd=discrepancy,
        status=(
            FinancialReconciliation.Status.MISMATCH
            if has_critical_anomaly
            else FinancialReconciliation.Status.BALANCED
        ),
        report_json={
            "wallets_checked": len(wallets),
            "mismatches": mismatches,
            "ledger_chain_breaks": ledger_chain_breaks,
            "duplicate_operations": duplicate_operations,
            "incomplete_operations": incomplete_operations,
            "summary": {
                "mismatch_count": len(mismatches),
                "ledger_chain_break_count": len(ledger_chain_breaks),
                "duplicate_operation_count": len(duplicate_operations),
                "incomplete_operation_count": len(incomplete_operations),
            },
        },
    )
    if actor is not None:
        record_audit_log(
            actor=actor,
            action="FINANCIAL_RECONCILIATION_RUN",
            entity_type="FinancialReconciliation",
            entity_id=str(recon.id),
            after={
                "status": recon.status,
                "discrepancy_iqd": discrepancy,
                "duplicate_count": len(duplicate_operations),
                "incomplete_count": len(incomplete_operations),
            },
            request=request,
        )
    return recon
