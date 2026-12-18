"""Tests for Immutable WalletLedger, Negative Balance Guard, Idempotency, Commissions, Plans & Reconciliation."""

import pytest
from django.core.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.billing.models import CommissionEntry, CommissionRule, SubscriptionPlan
from apps.orders.models import Order
from apps.orders.services import create_order, transition_order_status
from apps.wallets.models import TopUpRequest, Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_wallet_ledger_immutability_negative_guard_topups_commission_and_reconciliation():
    admin = User.objects.create_user(phone="+9647704440001", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    admin_client = auth_client(admin)

    rider_user = User.objects.create_user(phone="+9647704440002", full_name="مندوب مالي")
    ensure_role_profile(rider_user, RoleCode.RIDER)
    rider_user.rider_profile.status = RiderProfile.Status.ACTIVE
    rider_user.rider_profile.save()
    rider_client = auth_client(rider_user)

    rider_wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider_user)

    # Negative balance blocked when allow_credit is False
    bad_debit = admin_client.post(
        f"/api/v1/wallets/{rider_wallet.id}/adjust/",
        {"entry_type": "DEBIT", "amount_iqd": -5000, "description": "سحب غير مغطى"},
        format="json",
    )
    assert bad_debit.status_code == 400

    # Rider requests top-up; admin approves ONCE even if called twice
    topup_res = rider_client.post(
        "/api/v1/wallets/topups/",
        {"amount_iqd": 25000, "method": "MANUAL_RECEIPT", "reference_note": "إيصال 101"},
        format="json",
    )
    assert topup_res.status_code == 201
    topup_id = topup_res.json()["data"]["id"]

    # Rider cannot self-approve
    assert rider_client.post(f"/api/v1/wallets/topups/{topup_id}/approve/").status_code == 403

    assert admin_client.post(f"/api/v1/wallets/topups/{topup_id}/approve/").status_code == 200
    assert admin_client.post(f"/api/v1/wallets/topups/{topup_id}/approve/").status_code == 400

    rider_wallet.refresh_from_db()
    assert rider_wallet.available_balance_iqd == 25000

    # Idempotent ledger posting does not duplicate
    e1, c1 = post_ledger_entry(
        wallet_id=rider_wallet.id,
        entry_type=WalletLedger.EntryType.CREDIT,
        amount_iqd=5000,
        reference_type="Bonus",
        reference_id="B-1",
        idempotency_key="bonus:b1",
        description="مكافأة",
        actor=admin,
    )
    e2, c2 = post_ledger_entry(
        wallet_id=rider_wallet.id,
        entry_type=WalletLedger.EntryType.CREDIT,
        amount_iqd=5000,
        reference_type="Bonus",
        reference_id="B-1",
        idempotency_key="bonus:b1",
        description="مكافأة",
        actor=admin,
    )
    assert c1 is True and c2 is False and e1.id == e2.id
    rider_wallet.refresh_from_db()
    assert rider_wallet.available_balance_iqd == 30000

    # Ledger entries cannot be deleted
    with pytest.raises(PermissionDenied):
        e1.delete()

    # SubscriptionPlan independent flags (Section 8)
    plan_res = admin_client.post(
        "/api/v1/billing/plans/",
        {
            "code": "PLAN_75K_TEST",
            "name_ar": "الباقة الثالثة",
            "name_en": "Plan 3",
            "price_iqd": 75000,
            "duration_days": 30,
            "requires_wallet_topup": False,
            "charges_order_commission": True,
        },
        format="json",
    )
    assert plan_res.status_code == 201
    assert plan_res.json()["data"]["requires_wallet_topup"] is False
    assert plan_res.json()["data"]["charges_order_commission"] is True

    # Completed order settles platform commission ONCE
    CommissionRule.objects.create(
        name="عمولة 10%",
        order_type=Order.OrderType.PRIVATE_RIDER,
        fee_type=CommissionRule.FeeType.PERCENT,
        percent_rate="10.00",
    )
    cust = User.objects.create_user(phone="+9647704440003")
    order, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        task_description="مهمة اختبار",
        items_data=[{"item_name_snapshot": "غرض", "quantity": 1, "unit_price_iqd": 7500}],
    )
    # 7500 + 2500 fallback delivery = 10000 total -> 10% = 1000 IQD commission
    for st in (
        Order.Status.RIDER_ASSIGNED,
        Order.Status.EN_ROUTE_TO_PICKUP,
        Order.Status.PICKED_UP,
        Order.Status.DELIVERED,
        Order.Status.COMPLETED,
    ):
        transition_order_status(order_id=order.id, to_status=st, actor=admin, actor_role="ADMIN")
    assert CommissionEntry.objects.filter(order=order).count() == 1
    assert CommissionEntry.objects.get(order=order).commission_iqd == 1000

    # Reconciliation reports BALANCED with 0 discrepancy
    recon_res = admin_client.post("/api/v1/wallets/reconcile/")
    assert recon_res.status_code == 201
    assert recon_res.json()["data"]["status"] == "BALANCED"
    assert recon_res.json()["data"]["discrepancy_iqd"] == 0
