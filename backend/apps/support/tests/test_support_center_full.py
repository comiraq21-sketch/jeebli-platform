"""Comprehensive tests for Support Desk, Ticket Replies, Atomic Wallet Refunds/Compensations, FAQs, Settings & CSV."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.notifications.models import Notification
from apps.orders.models import Order
from apps.support.models import Complaint, Dispute
from apps.wallets.models import Wallet, WalletLedger


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_support_desk_conversations_refunds_settings_and_exports():
    admin = User.objects.create_user(phone="+9647701230001", full_name="مشرف الدعم", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    cust = User.objects.create_user(phone="+9647701230002", full_name="حسين العميل")
    ensure_role_profile(cust, RoleCode.CUSTOMER)

    rider = User.objects.create_user(phone="+9647701230003", full_name="عمر المندوب")
    ensure_role_profile(rider, RoleCode.RIDER)
    rider.rider_profile.status = RiderProfile.Status.ACTIVE
    rider.rider_profile.save()

    order = Order.objects.create(
        order_number="ORD-SUP-99",
        order_type=Order.OrderType.PRIVATE_RIDER,
        customer=cust,
        rider=rider.rider_profile,
        status=Order.Status.DISPUTED,
        total_iqd=28000,
    )

    a_client = _client(admin)
    c_client = _client(cust)

    # 1. Admin stats, settings & public help contact
    assert c_client.get("/api/v1/support/admin/stats/").status_code == 403
    assert a_client.get("/api/v1/support/admin/stats/").status_code == 200
    assert a_client.get("/api/v1/support/admin/settings/").status_code == 200
    upd_cfg = a_client.put(
        "/api/v1/support/admin/settings/",
        {"support_whatsapp": "+9647711112222", "sla_urgent_minutes": 20},
        format="json",
    )
    assert upd_cfg.status_code == 200
    pub_help = APIClient().get("/api/v1/support/help-contact/")
    assert pub_help.status_code == 200
    assert pub_help.json()["data"]["support_whatsapp"] == "+9647711112222"

    # 2. Admin creates ticket on behalf of customer & posts internal note + public reply
    t_res = a_client.post(
        "/api/v1/support/tickets/",
        {
            "user_id": str(cust.id),
            "order": str(order.id),
            "category": "ORDER_DELAY",
            "priority": "URGENT",
            "subject": "تأخر استلام الطلب",
            "description": "لم يصل المندوب بعد مرور ساعة",
        },
        format="json",
    )
    assert t_res.status_code == 201
    ticket_id = t_res.json()["data"]["id"]
    assert t_res.json()["data"]["order_number"] == "ORD-SUP-99"

    # Internal note (must stay hidden from customer)
    note_res = a_client.post(
        f"/api/v1/support/tickets/{ticket_id}/reply/",
        {"body": "جاري التحقق الداخلي مع المندوب", "is_internal_note": True},
        format="json",
    )
    assert note_res.status_code == 201
    assert len(c_client.get(f"/api/v1/support/tickets/{ticket_id}/messages/").json()["data"]) == 0

    # Public reply resolving ticket + sending notification
    pub_res = a_client.post(
        f"/api/v1/support/tickets/{ticket_id}/reply/",
        {"body": "تمت متابعة طلبك وحل المشكلة", "status": "RESOLVED", "notify_user": True},
        format="json",
    )
    assert pub_res.status_code == 201
    assert pub_res.json()["data"]["ticket"]["status"] == "RESOLVED"
    assert len(c_client.get(f"/api/v1/support/tickets/{ticket_id}/messages/").json()["data"]) == 1
    assert Notification.objects.filter(user=cust, event_type="SUPPORT_TICKET_REPLY").exists()

    # 3. Complaint resolve with atomic wallet compensation + idempotency
    comp = Complaint.objects.create(
        order=order,
        complainant=cust,
        against_type=Complaint.AgainstType.RIDER,
        description="تأخر واضح",
    )
    comp_res = a_client.post(
        f"/api/v1/support/complaints/{comp.id}/resolve/",
        {
            "status": "RESOLVED",
            "resolution_note": "نعتذر عن التأخير، تم تعويضك",
            "compensation_iqd": 5000,
            "notify_complainant": True,
        },
        format="json",
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["data"]["wallet_credited_iqd"] == 5000
    assert Notification.objects.filter(user=cust, event_type="COMPLAINT_UPDATED").exists()

    # Re-calling resolve does NOT double-credit due to idempotency_key
    comp_res_2 = a_client.post(
        f"/api/v1/support/complaints/{comp.id}/resolve/",
        {"status": "RESOLVED", "compensation_iqd": 5000},
        format="json",
    )
    assert comp_res_2.status_code == 200
    assert comp_res_2.json()["data"]["wallet_credited_iqd"] == 0

    # 4. Dispute resolve with atomic wallet refund + idempotency
    disp = Dispute.objects.create(
        order=order,
        opened_by=cust,
        disputed_amount_iqd=12000,
    )
    disp_res = a_client.post(
        f"/api/v1/support/disputes/{disp.id}/resolve/",
        {
            "status": "RESOLVED_REFUND",
            "decision": "موافقة على الاسترداد الجزئي",
            "refund_amount_iqd": 12000,
            "execute_wallet_refund": True,
            "notify_user": True,
        },
        format="json",
    )
    assert disp_res.status_code == 200
    assert disp_res.json()["data"]["wallet_refunded_iqd"] == 12000
    assert disp_res.json()["data"]["refund_created"] is True
    assert disp_res.json()["data"]["wallet_balance_after_iqd"] == 17000

    cust_wallet = Wallet.objects.get(owner_user=cust, wallet_type=Wallet.WalletType.CUSTOMER)
    assert cust_wallet.available_balance_iqd == 17000
    assert WalletLedger.objects.filter(wallet=cust_wallet, entry_type=WalletLedger.EntryType.REFUND).count() == 2
    assert Notification.objects.filter(user=cust, event_type="DISPUTE_RESOLVED").exists()

    # 5. CSV Exports
    for sec in ("tickets", "complaints", "disputes"):
        csv_resp = a_client.get(f"/api/v1/support/admin/export/?section={sec}")
        assert csv_resp.status_code == 200
        assert "text/csv" in csv_resp["Content-Type"]
