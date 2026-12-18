"""Tests for Live Platform Incoming Alerts Inbox, filtering, and read acknowledgements."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderDocument, RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.billing.models import Subscription, SubscriptionPayment, SubscriptionPlan
from apps.merchants.models import City, MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.support.models import Complaint, Dispute, SupportTicket
from apps.wallets.models import Settlement, TopUpRequest, Wallet


def _auth(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_platform_incoming_alerts_inbox_categories_and_mark_read():
    admin = User.objects.create_user(phone="+9647709990001", full_name="مدير المنصة", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647709990002", full_name="أحمد الزبون")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    rider = User.objects.create_user(phone="+9647709990003", full_name="كرار المندوب")
    ensure_role_profile(rider, RoleCode.RIDER)
    rider.rider_profile.status = RiderProfile.Status.PENDING_REVIEW
    rider.rider_profile.city_name = "بغداد"
    rider.rider_profile.save()

    RiderDocument.objects.create(
        rider=rider.rider_profile,
        title="البطاقة الوطنية",
        document_number="199512345678",
        status=RiderDocument.Status.PENDING,
    )

    merchant = User.objects.create_user(phone="+9647709990004", full_name="صاحب المطعم")
    ensure_role_profile(merchant, RoleCode.MERCHANT_OWNER, full_name="مطعم الرافدين")
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")
    store = MerchantStore.objects.create(
        merchant=merchant.merchant_profile,
        store_type=MerchantStore.StoreType.RESTAURANT,
        name_ar="مطعم الرافدين",
    )
    branch = StoreBranch.objects.create(
        store=store, city=city, name="فرع المنصور", address_text="المنصور", lat="33.31", lng="44.34"
    )

    # Order CREATED (action required)
    order = Order.objects.create(
        order_number="ORD-INBOX-1",
        order_type=Order.OrderType.PARTNER_STORE,
        customer=customer,
        branch=branch,
        rider=rider.rider_profile,
        status=Order.Status.CREATED,
        total_iqd=32000,
    )

    # REPORTS: Complaint, Urgent SupportTicket, Dispute
    Complaint.objects.create(
        order=order,
        complainant=customer,
        against_type=Complaint.AgainstType.MERCHANT,
        description="تأخر تحضير الطلب",
        status=Complaint.Status.OPEN,
    )
    SupportTicket.objects.create(
        user=customer,
        order=order,
        subject="بلاغ عاجل عن الطلب",
        description="لم يصل الطلب بعد",
        priority=SupportTicket.Priority.URGENT,
        status=SupportTicket.Status.OPEN,
    )
    Dispute.objects.create(
        order=order,
        opened_by=customer,
        disputed_amount_iqd=12000,
        status=Dispute.Status.OPEN,
    )

    # WALLETS: Pending ZainCash TopUp + Pending Settlement
    rider_wallet = Wallet.objects.create(
        owner_user=rider, wallet_type=Wallet.WalletType.RIDER, available_balance_iqd=10000
    )
    TopUpRequest.objects.create(
        wallet=rider_wallet,
        amount_iqd=50000,
        method=TopUpRequest.Method.ZAIN_CASH,
        channel_source=TopUpRequest.ChannelSource.WHATSAPP,
        transfer_reference="ZC-88991",
        status=TopUpRequest.Status.PENDING,
        idempotency_key="topup-inbox-1",
    )
    Settlement.objects.create(
        wallet=rider_wallet,
        period_start=timezone.localdate() - timedelta(days=7),
        period_end=timezone.localdate(),
        total_iqd=20000,
        reference_no="SET-INBOX-1",
        status=Settlement.Status.PENDING,
    )

    # SUBSCRIPTIONS: Pending subscription + Pending payment
    plan = SubscriptionPlan.objects.create(
        code="VIP_WEEKLY", name_ar="الباقة الأسبوعية", name_en="Weekly VIP", price_iqd=15000
    )
    now = timezone.now()
    sub = Subscription.objects.create(
        rider=rider.rider_profile,
        plan=plan,
        status=Subscription.Status.PENDING,
        starts_at=now,
        ends_at=now + timedelta(days=7),
    )
    SubscriptionPayment.objects.create(
        subscription=sub,
        amount_iqd=15000,
        method="ZAIN_CASH",
        status=SubscriptionPayment.Status.PENDING,
        idempotency_key="subpay-inbox-1",
    )

    # Non-admin blocked
    c_client = _auth(customer)
    assert c_client.get("/api/v1/notifications/admin/inbox/").status_code == 403

    # Admin loads inbox
    a_client = _auth(admin)
    res = a_client.get("/api/v1/notifications/admin/inbox/")
    assert res.status_code == 200
    data = res.json()["data"]
    summary = data["summary"]
    items = data["items"]

    assert summary["total_count"] >= 10
    assert summary["unread_count"] == summary["total_count"]
    assert summary["action_required_count"] >= 9
    assert summary["by_category"]["REPORTS"]["total"] == 3
    assert summary["by_category"]["ORDERS"]["total"] >= 1
    assert summary["by_category"]["WALLETS"]["total"] >= 2
    assert summary["by_category"]["SUBSCRIPTIONS"]["total"] >= 2
    assert summary["by_category"]["RIDERS"]["total"] >= 2

    # Category filter & search
    wallets_res = a_client.get("/api/v1/notifications/admin/inbox/?category=WALLETS&search=ZC-88991")
    assert wallets_res.status_code == 200
    assert len(wallets_res.json()["data"]["items"]) == 1
    assert wallets_res.json()["data"]["items"][0]["target_nav"] == "wallets"

    # Only action required filter
    act_res = a_client.get("/api/v1/notifications/admin/inbox/?only_action_required=true")
    assert act_res.status_code == 200
    assert all(i["requires_action"] for i in act_res.json()["data"]["items"])

    # Mark single item read
    first_key = items[0]["alert_key"]
    mark_one = a_client.post(
        "/api/v1/notifications/admin/inbox/mark-read/",
        {"alert_keys": [first_key]},
        format="json",
    )
    assert mark_one.status_code == 200
    assert mark_one.json()["data"]["unread_count"] == summary["total_count"] - 1

    # Mark all read
    mark_all = a_client.post("/api/v1/notifications/admin/inbox/mark-all-read/", {}, format="json")
    assert mark_all.status_code == 200
    assert mark_all.json()["data"]["unread_count"] == 0

    after_res = a_client.get("/api/v1/notifications/admin/inbox/")
    assert after_res.json()["data"]["summary"]["unread_count"] == 0
