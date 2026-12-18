"""Tests for Messaging isolation, Notification deduplication, Support/Disputes, FeatureFlags, CMS, and CSV Reports."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.notifications.services import send_notification
from apps.orders.models import Order
from apps.orders.services import create_order
from apps.support.models import Coupon, FeatureFlag


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_messaging_notifications_support_feature_flags_and_reports():
    admin = User.objects.create_user(phone="+9647706660001", full_name="مدير", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    cust = User.objects.create_user(phone="+9647706660002", full_name="عميل")
    ensure_role_profile(cust, RoleCode.CUSTOMER)
    outsider = User.objects.create_user(phone="+9647706660003", full_name="دخيل")
    ensure_role_profile(outsider, RoleCode.CUSTOMER)
    rider = User.objects.create_user(phone="+9647706660004", full_name="مندوب")
    ensure_role_profile(rider, RoleCode.RIDER)
    rider.rider_profile.status = RiderProfile.Status.ACTIVE
    rider.rider_profile.save()

    order, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        task_description="توصيل طرد",
        items_data=[],
    )
    order.rider = rider.rider_profile
    order.save(update_fields=["rider"])

    c_client = auth_client(cust)
    o_client = auth_client(outsider)
    r_client = auth_client(rider)
    a_client = auth_client(admin)

    # Messaging isolation: outsider receives 403, customer & rider can chat with client_msg_id dedup
    assert o_client.get(f"/api/v1/messaging/orders/{order.id}/messages/").status_code == 403
    m1 = c_client.post(
        f"/api/v1/messaging/orders/{order.id}/messages/",
        {"body": "مرحباً أين وصلت؟", "client_msg_id": "msg-1"},
        format="json",
    )
    assert m1.status_code == 201
    m1_dup = c_client.post(
        f"/api/v1/messaging/orders/{order.id}/messages/",
        {"body": "مرحباً أين وصلت؟", "client_msg_id": "msg-1"},
        format="json",
    )
    assert m1_dup.status_code == 200
    assert len(r_client.get(f"/api/v1/messaging/orders/{order.id}/messages/").json()["data"]["messages"]) == 1

    # Notification deduplication + Admin broadcast
    n1, created1 = send_notification(
        user=cust, channel="PUSH", event_type="ORDER", dedup_key="ord-1-created", title_ar="تم", body_ar="تم إنشاء الطلب"
    )
    n2, created2 = send_notification(
        user=cust, channel="PUSH", event_type="ORDER", dedup_key="ord-1-created", title_ar="تم", body_ar="تم إنشاء الطلب"
    )
    assert created1 is True and created2 is False and n1.id == n2.id

    bc = a_client.post(
        "/api/v1/notifications/items/broadcast/",
        {"target_role": "CUSTOMER", "channel": "IN_APP", "title_ar": "عرض جديد", "body_ar": "خصم اليوم"},
        format="json",
    )
    assert bc.status_code == 201
    assert bc.json()["data"]["sent_count"] == 2

    # Support ticket creation & admin resolution
    t_res = c_client.post(
        "/api/v1/support/tickets/",
        {"subject": "تأخر الطلب", "description": "الطلب متأخر", "priority": "HIGH"},
        format="json",
    )
    assert t_res.status_code == 201
    ticket_id = t_res.json()["data"]["id"]
    assert c_client.patch(f"/api/v1/support/tickets/{ticket_id}/", {"status": "RESOLVED"}, format="json").status_code == 403
    assert a_client.patch(
        f"/api/v1/support/tickets/{ticket_id}/",
        {"status": "RESOLVED", "resolution_note": "تم التعويض"},
        format="json",
    ).status_code == 200

    # Coupons & CMS
    now = timezone.now()
    Coupon.objects.create(
        code="TEST10", discount_type="PERCENT", discount_value=10, starts_at=now, ends_at=now + timedelta(days=7)
    )
    assert len(a_client.get("/api/v1/support/coupons/").json()["data"]) == 1

    cms = a_client.post(
        "/api/v1/support/cms-pages/",
        {"slug": "privacy", "title_ar": "الخصوصية", "body_ar": "سياسة الخصوصية"},
        format="json",
    )
    assert cms.status_code == 201

    # Security-protected FeatureFlag cannot be disabled; regular flag can be toggled
    sec_flag = FeatureFlag.objects.create(key="ledger_guard", is_enabled=True, is_security_protected=True)
    opt_flag = FeatureFlag.objects.create(key="loyalty_ui", is_enabled=False, is_security_protected=False)

    assert a_client.patch(
        f"/api/v1/support/feature-flags/{sec_flag.id}/", {"is_enabled": False}, format="json"
    ).status_code == 400
    assert a_client.patch(
        f"/api/v1/support/feature-flags/{opt_flag.id}/", {"is_enabled": True}, format="json"
    ).status_code == 200

    # Reports JSON & CSV export
    rep_json = a_client.get("/api/v1/analytics/reports/")
    assert rep_json.status_code == 200
    assert rep_json.json()["data"]["summary"]["total_orders"] == 1

    rep_csv = a_client.get("/api/v1/analytics/reports/?export_format=csv")
    assert rep_csv.status_code == 200
    assert "order_number" in rep_csv.content.decode("utf-8-sig")
