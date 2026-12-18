"""Tests for Comprehensive Executive Reports, P&L Statement, Operating Expenses CRUD, and Multi-CSV Exports."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.billing.models import (
    CommissionEntry,
    CommissionRule,
    Subscription,
    SubscriptionPayment,
    SubscriptionPlan,
)
from apps.merchants.models import City, MerchantStore, StoreBranch
from apps.orders.models import Cancellation, Order
from apps.support.models import Dispute
from apps.wallets.models import TopUpRequest, Wallet, WalletLedger


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_comprehensive_pnl_reports_expenses_and_csv_exports():
    admin = User.objects.create_user(phone="+9647708880001", full_name="مدير التقارير", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647708880002", full_name="سجاد علي")
    ensure_role_profile(customer, RoleCode.CUSTOMER)
    customer.customer_profile.city_name = "بغداد"
    customer.customer_profile.save()

    rider = User.objects.create_user(phone="+9647708880003", full_name="مصطفى كريم")
    ensure_role_profile(rider, RoleCode.RIDER)
    rider.rider_profile.status = RiderProfile.Status.ACTIVE
    rider.rider_profile.save()

    merchant = User.objects.create_user(phone="+9647708880004", full_name="تاجر النخيل")
    ensure_role_profile(merchant, RoleCode.MERCHANT_OWNER, full_name="مطعم النخيل")
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")
    store = MerchantStore.objects.create(
        merchant=merchant.merchant_profile,
        store_type=MerchantStore.StoreType.RESTAURANT,
        name_ar="مطعم النخيل",
    )
    branch = StoreBranch.objects.create(
        store=store, city=city, name="فرع الكرادة", address_text="الكرادة", lat="33.30", lng="44.42"
    )

    # Commission rule for estimated lost commission calculation
    rule = CommissionRule.objects.create(
        name="عمولة المطاعم",
        order_type=Order.OrderType.PARTNER_STORE,
        percent_rate=10,
        is_active=True,
    )

    # 1. Completed order: total 25,000 IQD, discount 2,000, service_fee 1,000, commission 2,500
    completed_order = Order.objects.create(
        order_number="ORD-PNL-1",
        order_type=Order.OrderType.PARTNER_STORE,
        customer=customer,
        branch=branch,
        rider=rider.rider_profile,
        status=Order.Status.COMPLETED,
        subtotal_iqd=23000,
        delivery_fee_iqd=3000,
        discount_iqd=2000,
        service_fee_iqd=1000,
        total_iqd=25000,
        payment_method=Order.PaymentMethod.WALLET,
    )
    CommissionEntry.objects.create(
        order=completed_order,
        rule=rule,
        gross_amount_iqd=25000,
        commission_iqd=2500,
        idempotency_key="comm-pnl-1",
    )

    # 2. Cancelled order: total 15,000 IQD, penalty 500
    cancelled_order = Order.objects.create(
        order_number="ORD-PNL-2",
        order_type=Order.OrderType.PARTNER_STORE,
        customer=customer,
        branch=branch,
        rider=rider.rider_profile,
        status=Order.Status.CANCELLED,
        subtotal_iqd=13000,
        delivery_fee_iqd=2000,
        total_iqd=15000,
        payment_method=Order.PaymentMethod.COD,
    )
    Cancellation.objects.create(
        order=cancelled_order,
        cancelled_by=customer,
        cancelled_by_role="CUSTOMER",
        reason_code="CUSTOMER_CHANGED_MIND",
        stage_at_cancellation=Order.Status.PREPARING,
        penalty_iqd=500,
        refund_iqd=0,
    )

    # 3. Paid Rider Subscription: 25,000 IQD
    plan = SubscriptionPlan.objects.create(
        code="MONTHLY_PRO", name_ar="الباقة الشهرية", name_en="Monthly", price_iqd=25000
    )
    now = timezone.now()
    sub = Subscription.objects.create(
        rider=rider.rider_profile,
        plan=plan,
        status=Subscription.Status.ACTIVE,
        starts_at=now - timedelta(days=1),
        ends_at=now + timedelta(days=29),
    )
    SubscriptionPayment.objects.create(
        subscription=sub,
        amount_iqd=25000,
        method="ZAIN_CASH",
        channel_source="WHATSAPP",
        status=SubscriptionPayment.Status.PAID,
        idempotency_key="sub-pay-pnl-1",
        paid_at=now,
    )

    # 4. Top-up + Refund ledger + Resolved refund dispute
    cust_wallet = Wallet.objects.create(
        owner_user=customer, wallet_type=Wallet.WalletType.CUSTOMER, available_balance_iqd=40000
    )
    TopUpRequest.objects.create(
        wallet=cust_wallet,
        amount_iqd=50000,
        method=TopUpRequest.Method.ZAIN_CASH,
        channel_source=TopUpRequest.ChannelSource.WHATSAPP,
        status=TopUpRequest.Status.APPROVED,
        idempotency_key="topup-pnl-1",
    )
    WalletLedger.objects.create(
        wallet=cust_wallet,
        entry_type=WalletLedger.EntryType.REFUND,
        amount_iqd=1500,
        balance_after_iqd=41500,
        reference_type="Order",
        reference_id=str(cancelled_order.id),
        idempotency_key="refund-pnl-1",
        description="استرداد جزئي",
    )
    Dispute.objects.create(
        order=completed_order,
        opened_by=customer,
        disputed_amount_iqd=1000,
        status=Dispute.Status.RESOLVED_REFUND,
    )

    client = _client(admin)
    cust_client = _client(customer)

    # Non-admin blocked from expenses & reports
    assert cust_client.get("/api/v1/analytics/expenses/").status_code == 403
    assert cust_client.get("/api/v1/analytics/reports/").status_code == 403

    # Operating expense validation & CRUD
    bad_exp = client.post(
        "/api/v1/analytics/expenses/",
        {"title": "مصروف غير صالح", "category": "MARKETING", "amount_iqd": 0},
        format="json",
    )
    assert bad_exp.status_code == 400

    today_str = timezone.localdate().isoformat()
    exp1 = client.post(
        "/api/v1/analytics/expenses/",
        {
            "title": "حملة إعلانية ممولة",
            "category": "MARKETING",
            "amount_iqd": 6000,
            "expense_date": today_str,
            "payment_channel": "ZAIN_CASH",
            "reference_no": "ADS-101",
        },
        format="json",
    )
    assert exp1.status_code == 201
    exp1_id = exp1.json()["data"]["id"]

    exp2 = client.post(
        "/api/v1/analytics/expenses/",
        {
            "title": "تجربة مصروف مؤقت",
            "category": "OTHER",
            "amount_iqd": 2000,
            "expense_date": today_str,
        },
        format="json",
    )
    assert exp2.status_code == 201
    exp2_id = exp2.json()["data"]["id"]

    # Update & delete second expense
    assert (
        client.patch(f"/api/v1/analytics/expenses/{exp1_id}/", {"amount_iqd": 5000}, format="json").status_code
        == 200
    )
    assert client.delete(f"/api/v1/analytics/expenses/{exp2_id}/").status_code == 200

    # Comprehensive P&L report verification (filtered by today..today for period comparison too)
    rep = client.get(f"/api/v1/analytics/reports/?date_from={today_str}&date_to={today_str}")
    assert rep.status_code == 200
    data = rep.json()["data"]

    # Revenues = 2,500 (commission) + 1,000 (service fee) + 25,000 (sub) + 500 (penalty) = 29,000
    assert data["pnl"]["revenues"]["order_commissions_iqd"] == 2500
    assert data["pnl"]["revenues"]["service_fees_iqd"] == 1000
    assert data["pnl"]["revenues"]["subscription_revenue_iqd"] == 25000
    assert data["pnl"]["revenues"]["cancellation_penalties_iqd"] == 500
    assert data["pnl"]["revenues"]["total_revenues_iqd"] == 29000

    # Direct losses = 2,000 (discount) + 1,500 (refund) + 1,000 (dispute) = 4,500
    assert data["pnl"]["losses"]["order_discounts_iqd"] == 2000
    assert data["pnl"]["losses"]["wallet_refunds_iqd"] == 1500
    assert data["pnl"]["losses"]["dispute_losses_iqd"] == 1000
    assert data["pnl"]["losses"]["total_direct_losses_iqd"] == 4500
    # Operating expenses = 5,000 -> total expenses & losses = 9,500
    assert data["pnl"]["losses"]["operating_expenses_iqd"] == 5000
    assert data["pnl"]["losses"]["total_expenses_and_losses_iqd"] == 9500
    # Net Profit = 29,000 - 9,500 = 19,500
    assert data["pnl"]["net"]["gross_profit_iqd"] == 24500
    assert data["pnl"]["net"]["net_profit_iqd"] == 19500
    assert data["pnl"]["net"]["is_profitable"] is True

    # Opportunity losses (cancelled GMV 15,000 -> 10% est = 1,500)
    assert data["pnl"]["opportunity_losses"]["cancelled_gmv_iqd"] == 15000
    assert data["pnl"]["opportunity_losses"]["estimated_lost_commission_iqd"] == 1500

    # Comparison present when date_from & date_to passed
    assert data["comparison"]["has_comparison"] is True
    assert len(data["daily_series"]) >= 1
    assert data["cashflow"]["topups_approved_iqd"] == 50000
    assert len(data["top_stores"]) == 1
    assert data["top_stores"][0]["name_ar"] == "مطعم النخيل"
    assert len(data["top_riders"]) == 1
    assert data["top_riders"][0]["has_active_subscription"] is True
    assert len(data["by_governorate"]) == 1
    assert data["by_governorate"][0]["city_name"] == "بغداد"
    assert len(data["cancellation_reasons"]) == 1
    assert len(data["expenses"]) == 1

    # Verify all 6 CSV export sections
    for section in ["orders", "pnl", "stores", "riders", "governorates", "expenses"]:
        csv_resp = client.get(f"/api/v1/analytics/reports/?export_format=csv&report_section={section}")
        assert csv_resp.status_code == 200
        assert "text/csv" in csv_resp["Content-Type"]
        assert len(csv_resp.content.decode("utf-8-sig").strip().splitlines()) >= 2
