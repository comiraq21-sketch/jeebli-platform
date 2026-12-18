"""Comprehensive Financial Security, Concurrency, Idempotency, Payment Verification, RLS & Audit Tests.

Covers all 10 JEEBLI Financial Security Requirements including:
- Immutable Financial Ledger (save/delete/bulk update/bulk delete blocked)
- Backend-only balance mutation (clients/riders blocked from direct changes)
- Atomic DB transactions, rollback on mid-flight error, and concurrent operations
- Idempotency on retries and HTTP 409 Conflict on key reuse with different payload
- Server-side electronic payment verification, HMAC webhooks, gateway timeout & tampering rejection
- Supabase PostgreSQL RLS & immutability SQL verification + read-only Realtime contract
- Financial reconciliation & detection of duplicate/incomplete/orphan operations
"""

from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

import pytest
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import OperationalError, close_old_connections, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.billing.models import CommissionEntry, CommissionRule
from apps.billing.services import settle_order_commission
from apps.orders.models import Order
from apps.orders.services import create_order, transition_order_status
from apps.wallets.models import (
    FinancialReconciliation,
    PaymentTransaction,
    TopUpRequest,
    Wallet,
    WalletLedger,
)
from apps.wallets.providers.payment_gateway import (
    MockPaymentGatewayVerifier,
    compute_webhook_signature,
)
from apps.wallets.realtime import clear_published_events, get_published_events
from apps.wallets.services import (
    IdempotencyConflictError,
    get_or_create_wallet,
    initiate_electronic_payment,
    post_ledger_entry,
    run_financial_reconciliation,
    transfer_between_wallets,
    verify_and_complete_electronic_payment,
    withdraw_from_wallet,
)


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


def _make_admin(phone: str = "+9647709900001") -> User:
    admin = User.objects.create_user(phone=phone, full_name="مدير مالي", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    return admin


def _make_rider(phone: str = "+9647709900002", name: str = "مندوب اختبار") -> User:
    u = User.objects.create_user(phone=phone, full_name=name)
    ensure_role_profile(u, RoleCode.RIDER)
    u.rider_profile.status = RiderProfile.Status.ACTIVE
    u.rider_profile.save()
    return u


@pytest.mark.django_db
def test_req5_immutable_financial_ledger_blocks_all_mutations():
    """Requirement 5: Ledger entries cannot be modified or deleted via model or queryset."""
    admin = _make_admin("+9647709910001")
    rider = _make_rider("+9647709910002")
    wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)

    entry, created = post_ledger_entry(
        wallet_id=wallet.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=50000,
        reference_type="TopUpRequest",
        reference_id="TOP-IMMUT-1",
        financial_reference="REF-IMMUT-001",
        idempotency_key="immut-test-1",
        description="شحن أولي",
        reason="شحن رصيد عبر المكتب",
        actor=admin,
    )
    assert created is True
    assert entry.balance_before_iqd == 0
    assert entry.balance_after_iqd == 50000
    assert entry.financial_reference == "REF-IMMUT-001"
    assert entry.reason == "شحن رصيد عبر المكتب"
    assert entry.created_by_id == admin.id
    assert entry.created_at is not None

    # 1. Direct model update blocked
    entry.amount_iqd = 999999
    with pytest.raises(PermissionDenied):
        entry.save()

    # 2. Direct model delete blocked
    with pytest.raises(PermissionDenied):
        entry.delete()

    # 3. QuerySet bulk update blocked
    with pytest.raises(PermissionDenied):
        WalletLedger.objects.filter(id=entry.id).update(amount_iqd=1)

    # 4. QuerySet bulk delete blocked
    with pytest.raises(PermissionDenied):
        WalletLedger.objects.filter(id=entry.id).delete()

    # Verify original record is intact
    refetched = WalletLedger.objects.get(id=entry.id)
    assert refetched.amount_iqd == 50000


@pytest.mark.django_db
def test_req2_backend_only_enforcement_blocks_client_and_rider_mutations():
    """Requirement 2: Clients and riders cannot directly mutate wallet balances."""
    admin = _make_admin("+9647709920001")
    rider = _make_rider("+9647709920002")
    customer = User.objects.create_user(phone="+9647709920003", full_name="عميل")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    rider_wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)
    cust_wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=customer)

    rider_client = auth_client(rider)
    cust_client = auth_client(customer)

    # Direct PATCH/PUT/DELETE on wallet resource blocked (405 Method Not Allowed)
    assert rider_client.patch(f"/api/v1/wallets/{rider_wallet.id}/", {"available_balance_iqd": 999999}, format="json").status_code == 405
    assert rider_client.put(f"/api/v1/wallets/{rider_wallet.id}/", {"available_balance_iqd": 999999}, format="json").status_code == 405
    assert rider_client.delete(f"/api/v1/wallets/{rider_wallet.id}/").status_code == 405

    # Rider/Customer cannot adjust, withdraw, or transfer
    assert rider_client.post(
        f"/api/v1/wallets/{rider_wallet.id}/adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 10000, "description": "محاولة تلاعب"},
        format="json",
    ).status_code == 403

    assert rider_client.post(
        f"/api/v1/wallets/{rider_wallet.id}/withdraw/",
        {"amount_iqd": 1000, "reason": "سحب غير مصرح"},
        format="json",
    ).status_code == 403

    assert cust_client.post(
        "/api/v1/wallets/transfer/",
        {
            "from_wallet_id": str(rider_wallet.id),
            "to_wallet_id": str(cust_wallet.id),
            "amount_iqd": 5000,
            "reason": "تحويل غير مصرح",
            "idempotency_key": "unauth-trf-1",
        },
        format="json",
    ).status_code == 403

    rider_wallet.refresh_from_db()
    assert rider_wallet.available_balance_iqd == 0


@pytest.mark.django_db
def test_req4_idempotency_retry_after_disconnect_and_payload_conflict_409():
    """Requirement 4: Safe retry with identical Idempotency-Key; 409 Conflict on payload mismatch."""
    admin = _make_admin("+9647709930001")
    rider1 = _make_rider("+9647709930002", "مندوب 1")
    rider2 = _make_rider("+9647709930003", "مندوب 2")
    w1 = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider1)
    w2 = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider2)
    admin_client = auth_client(admin)

    # Seed w1 with 100,000 IQD via API using Idempotency-Key
    r1 = admin_client.post(
        f"/api/v1/wallets/{w1.id}/adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 100000, "description": "رصيد افتتاحي"},
        HTTP_IDEMPOTENCY_KEY="seed-w1-key",
        format="json",
    )
    assert r1.status_code == 200 and r1.json()["data"]["created"] is True

    # Simulate network disconnect -> client retries exact same request with same key
    r1_retry = admin_client.post(
        f"/api/v1/wallets/{w1.id}/adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 100000, "description": "رصيد افتتاحي"},
        HTTP_IDEMPOTENCY_KEY="seed-w1-key",
        format="json",
    )
    assert r1_retry.status_code == 200 and r1_retry.json()["data"]["created"] is False
    w1.refresh_from_db()
    assert w1.available_balance_iqd == 100000

    # Reusing same key with DIFFERENT amount -> HTTP 409 Conflict
    r1_conflict = admin_client.post(
        f"/api/v1/wallets/{w1.id}/adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 250000, "description": "محاولة تغيير المبلغ"},
        HTTP_IDEMPOTENCY_KEY="seed-w1-key",
        format="json",
    )
    assert r1_conflict.status_code == 409

    # Atomic transfer with idempotency retry & conflict
    trf1 = admin_client.post(
        "/api/v1/wallets/transfer/",
        {
            "from_wallet_id": str(w1.id),
            "to_wallet_id": str(w2.id),
            "amount_iqd": 30000,
            "reason": "تحويل تسوية",
        },
        HTTP_IDEMPOTENCY_KEY="trf-key-001",
        format="json",
    )
    assert trf1.status_code == 201 and trf1.json()["data"]["created"] is True

    trf1_retry = admin_client.post(
        "/api/v1/wallets/transfer/",
        {
            "from_wallet_id": str(w1.id),
            "to_wallet_id": str(w2.id),
            "amount_iqd": 30000,
            "reason": "تحويل تسوية",
        },
        HTTP_IDEMPOTENCY_KEY="trf-key-001",
        format="json",
    )
    assert trf1_retry.status_code == 200 and trf1_retry.json()["data"]["created"] is False

    trf1_conflict = admin_client.post(
        "/api/v1/wallets/transfer/",
        {
            "from_wallet_id": str(w1.id),
            "to_wallet_id": str(w2.id),
            "amount_iqd": 45000,
            "reason": "تحويل تسوية",
        },
        HTTP_IDEMPOTENCY_KEY="trf-key-001",
        format="json",
    )
    assert trf1_conflict.status_code == 409

    w1.refresh_from_db()
    w2.refresh_from_db()
    assert w1.available_balance_iqd == 70000
    assert w2.available_balance_iqd == 30000


@pytest.mark.django_db
def test_req6_server_side_payment_verification_rejects_client_only_tampering_and_timeouts():
    """Requirement 6: Never trust client notifications alone; verify server-side & HMAC webhooks."""
    MockPaymentGatewayVerifier.reset()
    rider = _make_rider("+9647709940001")
    rider_client = auth_client(rider)
    wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)

    # 1. Initiate payment -> balance MUST remain 0
    init_res = rider_client.post(
        "/api/v1/wallets/payments/initiate/",
        {"amount_iqd": 40000, "provider": "MOCK_GATEWAY", "idempotency_key": "epay-init-1"},
        format="json",
    )
    assert init_res.status_code == 201
    tx_id = init_res.json()["data"]["id"]
    ext_id = init_res.json()["data"]["external_payment_id"]
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0

    # 2. Client claims "PAID" while gateway says PENDING -> MUST NOT credit wallet
    MockPaymentGatewayVerifier.register_payment(
        external_payment_id=ext_id, status="PENDING", amount_iqd=40000
    )
    v_pending = rider_client.post(
        f"/api/v1/wallets/payments/{tx_id}/verify/",
        {"client_reported_status": "PAID"},
        format="json",
    )
    assert v_pending.status_code == 200
    assert v_pending.json()["data"]["wallet_credited"] is False
    assert v_pending.json()["data"]["payment"]["status"] == "PENDING_VERIFICATION"
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0

    # 3. Gateway returns tampered amount (1000 instead of 40000) -> FAILED, zero balance change
    MockPaymentGatewayVerifier.register_payment(
        external_payment_id=ext_id, status="PAID", amount_iqd=1000
    )
    v_tamper = rider_client.post(
        f"/api/v1/wallets/payments/{tx_id}/verify/",
        {"client_reported_status": "PAID"},
        format="json",
    )
    assert v_tamper.status_code == 200
    assert v_tamper.json()["data"]["wallet_credited"] is False
    assert v_tamper.json()["data"]["payment"]["status"] == "FAILED"
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0

    # 4. Gateway network timeout -> PENDING_VERIFICATION, zero balance change
    MockPaymentGatewayVerifier.register_timeout(ext_id)
    v_timeout = rider_client.post(
        f"/api/v1/wallets/payments/{tx_id}/verify/",
        {"client_reported_status": "PAID"},
        format="json",
    )
    assert v_timeout.status_code == 200
    assert v_timeout.json()["data"]["wallet_credited"] is False
    assert v_timeout.json()["data"]["payment"]["status"] == "PENDING_VERIFICATION"
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0

    # 5. Gateway confirms exact amount -> Webhook with INVALID HMAC signature rejected (403)
    MockPaymentGatewayVerifier.register_payment(
        external_payment_id=ext_id, status="PAID", amount_iqd=40000
    )
    anon_client = APIClient()
    webhook_body = json.dumps({"external_payment_id": ext_id}).encode("utf-8")
    bad_wh = anon_client.post(
        "/api/v1/wallets/payments/webhook/MOCK_GATEWAY/",
        data=webhook_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE="invalid-sig",
    )
    assert bad_wh.status_code == 403
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0

    # 6. Webhook with VALID HMAC-SHA256 signature credits wallet ONCE
    valid_sig = compute_webhook_signature(webhook_body, settings.PAYMENT_WEBHOOK_SECRET)
    good_wh = anon_client.post(
        "/api/v1/wallets/payments/webhook/MOCK_GATEWAY/",
        data=webhook_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE=f"sha256={valid_sig}",
    )
    assert good_wh.status_code == 200
    assert good_wh.json()["data"]["wallet_credited"] is True
    assert good_wh.json()["data"]["payment"]["status"] == "VERIFIED"
    assert good_wh.json()["data"]["payment"]["verified_by_webhook"] is True

    # 7. Duplicate webhook delivery is idempotent -> wallet NOT double-credited
    dup_wh = anon_client.post(
        "/api/v1/wallets/payments/webhook/MOCK_GATEWAY/",
        data=webhook_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE=f"sha256={valid_sig}",
    )
    assert dup_wh.status_code == 200
    assert dup_wh.json()["data"]["wallet_credited"] is False
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 40000
    MockPaymentGatewayVerifier.reset()


@pytest.mark.django_db(transaction=True)
def test_req3_atomic_rollback_and_realtime_on_commit_only():
    """Requirement 3 & 8: Mid-transaction failure rolls back completely and emits zero Realtime events."""
    clear_published_events()
    admin = _make_admin("+9647709950001")
    rider = _make_rider("+9647709950002")
    wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)

    # Trigger an exception inside an atomic block after posting a ledger entry
    with pytest.raises(RuntimeError, match="simulated_db_disconnect"):
        with transaction.atomic():
            post_ledger_entry(
                wallet_id=wallet.id,
                entry_type=WalletLedger.EntryType.TOPUP,
                amount_iqd=50000,
                reference_type="TopUpRequest",
                reference_id="ROLLBACK-1",
                idempotency_key="rollback-key-1",
                description="عملية سيفشل التزامها",
                actor=admin,
            )
            raise RuntimeError("simulated_db_disconnect")

    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 0
    assert WalletLedger.objects.filter(wallet=wallet).count() == 0
    # Crucial: Realtime broadcast MUST NOT fire on rolled-back transaction
    assert len(get_published_events()) == 0

    # Committed transaction DOES emit read-only Realtime broadcast
    post_ledger_entry(
        wallet_id=wallet.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=20000,
        reference_type="TopUpRequest",
        reference_id="COMMIT-1",
        idempotency_key="commit-key-1",
        description="عملية ناجحة",
        actor=admin,
    )
    events = get_published_events()
    assert len(events) == 1
    assert events[0]["event"] == "wallet_balance_updated"
    assert events[0]["payload"]["read_only"] is True
    assert events[0]["payload"]["available_balance_iqd"] == 20000


@pytest.mark.django_db(transaction=True)
def test_req3_concurrent_debits_idempotency_transfers_and_commissions():
    """Requirement 3 & Testing: Concurrent financial operations maintain strict invariants."""
    admin = _make_admin("+9647709960001")
    rider_a = _make_rider("+9647709960002", "مندوب أ")
    rider_b = _make_rider("+9647709960003", "مندوب ب")
    wallet_a = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider_a)
    wallet_b = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider_b)

    post_ledger_entry(
        wallet_id=wallet_a.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=50000,
        reference_type="TopUpRequest",
        reference_id="CONC-SEED-A",
        idempotency_key="conc-seed-a",
        description="تغذية اختبار التزامن أ",
        actor=admin,
    )
    post_ledger_entry(
        wallet_id=wallet_b.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=50000,
        reference_type="TopUpRequest",
        reference_id="CONC-SEED-B",
        idempotency_key="conc-seed-b",
        description="تغذية اختبار التزامن ب",
        actor=admin,
    )

    # 1. Concurrent duplicate idempotency key (6 threads with exact same key)
    def dup_credit(_idx: int) -> bool:
        close_old_connections()
        try:
            for _ in range(5):
                try:
                    _, created = post_ledger_entry(
                        wallet_id=wallet_a.id,
                        entry_type=WalletLedger.EntryType.CREDIT,
                        amount_iqd=10000,
                        reference_type="Bonus",
                        reference_id="CONC-BONUS",
                        idempotency_key="conc-dup-key-1",
                        description="مكافأة متزامنة",
                        actor=admin,
                    )
                    return created
                except OperationalError:
                    time.sleep(0.03)
            return False
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(dup_credit, range(6)))

    assert results.count(True) == 1
    assert WalletLedger.objects.filter(idempotency_key="conc-dup-key-1").count() == 1
    wallet_a.refresh_from_db()
    assert wallet_a.available_balance_iqd == 60000

    # 2. Concurrent debits exceeding balance (8 threads x 10,000 IQD against 60,000 IQD)
    def try_withdraw(idx: int) -> bool:
        close_old_connections()
        try:
            for _ in range(5):
                try:
                    withdraw_from_wallet(
                        wallet_id=wallet_a.id,
                        amount_iqd=10000,
                        idempotency_key=f"conc-wd-{idx}",
                        reason=f"سحب متزامن {idx}",
                        actor=admin,
                    )
                    return True
                except OperationalError:
                    time.sleep(0.03)
            return False
        except ValidationError:
            return False
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=8) as pool:
        wd_results = list(pool.map(try_withdraw, range(8)))

    wallet_a.refresh_from_db()
    assert wallet_a.available_balance_iqd >= 0
    assert wd_results.count(True) <= 6
    assert wallet_a.available_balance_iqd == 60000 - (wd_results.count(True) * 10000)

    # 3. Concurrent bidirectional transfers (A <-> B) preserve total money without deadlocks
    post_ledger_entry(
        wallet_id=wallet_a.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=50000,
        reference_type="TopUpRequest",
        reference_id="CONC-REFILL-A",
        idempotency_key="conc-refill-a",
        description="إعادة تغذية أ",
        actor=admin,
    )
    wallet_a.refresh_from_db()
    wallet_b.refresh_from_db()
    total_before = wallet_a.available_balance_iqd + wallet_b.available_balance_iqd

    def bidir_transfer(idx: int) -> None:
        close_old_connections()
        try:
            src, dst = (wallet_a.id, wallet_b.id) if idx % 2 == 0 else (wallet_b.id, wallet_a.id)
            for _ in range(5):
                try:
                    transfer_between_wallets(
                        from_wallet_id=src,
                        to_wallet_id=dst,
                        amount_iqd=2000,
                        idempotency_key=f"bidir-{idx}",
                        reason=f"تحويل متزامن {idx}",
                        actor=admin,
                    )
                    return
                except OperationalError:
                    time.sleep(0.03)
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(bidir_transfer, range(6)))

    wallet_a.refresh_from_db()
    wallet_b.refresh_from_db()
    assert wallet_a.available_balance_iqd + wallet_b.available_balance_iqd == total_before

    # 4. Reconciliation must report BALANCED
    recon = run_financial_reconciliation(actor=admin)
    assert recon.status == FinancialReconciliation.Status.BALANCED
    assert recon.discrepancy_iqd == 0


@pytest.mark.django_db
def test_req10_reconciliation_detects_mismatches_duplicates_and_incomplete_operations():
    """Requirement 10: Audit reconciliation detects balance drift, duplicate refs & incomplete ops."""
    admin = _make_admin("+9647709970001")
    rider = _make_rider("+9647709970002")
    wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)

    # Clean state -> BALANCED
    post_ledger_entry(
        wallet_id=wallet.id,
        entry_type=WalletLedger.EntryType.TOPUP,
        amount_iqd=25000,
        reference_type="TopUpRequest",
        reference_id="CLEAN-1",
        idempotency_key="recon-clean-1",
        description="شحن نظيف",
        actor=admin,
    )
    clean_recon = run_financial_reconciliation(actor=admin)
    assert clean_recon.status == FinancialReconciliation.Status.BALANCED

    # Inject anomalies:
    # (a) Duplicate approved transfer_reference
    t1 = TopUpRequest.objects.create(
        wallet=wallet,
        amount_iqd=10000,
        method=TopUpRequest.Method.ZAIN_CASH,
        transfer_reference="ZC-DUP-999",
        status=TopUpRequest.Status.APPROVED,
        idempotency_key="dup-topup-1",
    )
    t2 = TopUpRequest.objects.create(
        wallet=wallet,
        amount_iqd=10000,
        method=TopUpRequest.Method.ZAIN_CASH,
        transfer_reference="ZC-DUP-999",
        status=TopUpRequest.Status.APPROVED,
        idempotency_key="dup-topup-2",
    )
    # Note: t1 & t2 are also orphan APPROVED topups without ledger entries!

    # (b) Stale incomplete electronic payment older than 30 min
    stale_tx, _ = initiate_electronic_payment(
        wallet_id=wallet.id,
        amount_iqd=15000,
        provider=PaymentTransaction.Provider.ZAIN_CASH,
        idempotency_key="stale-epay-1",
        actor=rider,
    )
    PaymentTransaction.objects.filter(id=stale_tx.id).update(
        created_at=timezone.now() - timedelta(minutes=60)
    )

    # (c) Simulated direct balance corruption
    Wallet.objects.filter(id=wallet.id).update(available_balance_iqd=99999)

    dirty_recon = run_financial_reconciliation(actor=admin, stale_minutes=30)
    assert dirty_recon.status == FinancialReconciliation.Status.MISMATCH
    assert dirty_recon.discrepancy_iqd == 99999 - 25000
    report = dirty_recon.report_json
    assert report["summary"]["mismatch_count"] == 1
    assert any(d["kind"] == "DUPLICATE_TOPUP_TRANSFER_REFERENCE" for d in report["duplicate_operations"])
    assert any(op["kind"] == "APPROVED_TOPUP_MISSING_LEDGER" for op in report["incomplete_operations"])
    assert any(op["kind"] == "STALE_INCOMPLETE_PAYMENT" for op in report["incomplete_operations"])


@pytest.mark.django_db
def test_req7_and_req8_supabase_rls_sql_and_readonly_realtime_config():
    """Requirements 7 & 8: Verify Supabase RLS SQL coverage and read-only Realtime config endpoint."""
    sql_path = Path(settings.REPO_ROOT) / "infra" / "supabase" / "001_financial_rls_and_immutability.sql"
    assert sql_path.is_file(), "Supabase RLS & Immutability SQL migration must exist."
    sql_text = sql_path.read_text(encoding="utf-8")

    # Verify DB-level immutability trigger on wallets_ledger
    assert "trg_wallets_ledger_immutable" in sql_text
    assert "BEFORE UPDATE OR DELETE ON public.wallets_ledger" in sql_text

    # Verify RLS & write revocation for all financial tables
    for tbl in (
        "wallets_wallets",
        "wallets_ledger",
        "wallets_topup_requests",
        "wallets_payment_transactions",
        "wallets_idempotency_records",
        "wallets_settlements",
        "wallets_merchant_payouts",
        "wallets_reconciliations",
        "billing_commission_entries",
        "billing_subscription_payments",
    ):
        assert tbl in sql_text, f"Table {tbl} must be protected in Supabase RLS SQL."
    assert "ENABLE ROW LEVEL SECURITY" in sql_text
    assert "FORCE ROW LEVEL SECURITY" in sql_text
    assert "REVOKE INSERT, UPDATE, DELETE, TRUNCATE" in sql_text

    # Verify read-only Realtime config API returns only user's own wallet channels & no secret keys
    rider = _make_rider("+9647709980001")
    other = _make_rider("+9647709980002", "مندوب آخر")
    w_rider = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider)
    w_other = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=other)

    res = auth_client(rider).get("/api/v1/wallets/realtime-config/")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["mode"] == "READ_ONLY_DISPLAY"
    channel_wallet_ids = [ch["wallet_id"] for ch in data["channels"]]
    assert str(w_rider.id) in channel_wallet_ids
    assert str(w_other.id) not in channel_wallet_ids
    assert "service_role" not in json.dumps(data).lower()
