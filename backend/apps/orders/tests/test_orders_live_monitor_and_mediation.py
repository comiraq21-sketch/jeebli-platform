"""Tests for automatic live order SLA monitoring, 3-party mediation, and remote rider reassignment."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.catalog.models import Category, Product
from apps.merchants.models import City, MerchantStore, StoreBranch
from apps.messaging.models import Chat, Message
from apps.notifications.models import Notification
from apps.orders.models import Order, OrderStatusHistory
from apps.orders.services import create_order


def _make_admin() -> User:
    u = User.objects.create_user(
        phone="+9647709998822",
        password="StrongPassword!123",
        full_name="مراقب الطلبات",
        mfa_enabled=False,
    )
    u.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    return u


def _login_admin(client: APIClient, user: User) -> None:
    tokens = issue_session_tokens(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")


@pytest.mark.django_db
def test_orders_automatic_sla_monitor_mediation_and_rider_reassignment():
    admin_user = _make_admin()
    admin_client = APIClient()
    _login_admin(admin_client, admin_user)

    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")
    cust = User.objects.create_user(phone="+9647701001001", full_name="عميل الطلب")
    ensure_role_profile(cust, RoleCode.CUSTOMER, full_name="عميل الطلب")

    merch = User.objects.create_user(phone="+9647702002002", full_name="مطعم السندباد")
    ensure_role_profile(merch, RoleCode.MERCHANT_OWNER, full_name="مطعم السندباد")
    store = MerchantStore.objects.create(merchant=merch.merchant_profile, name_ar="مطعم السندباد")
    branch = StoreBranch.objects.create(
        store=store, city=city, name="فرع الكرادة", address_text="الكرادة", lat="33.30", lng="44.42",
        delivery_fee_iqd=2000, min_order_iqd=5000,
    )
    cat = Category.objects.create(store=store, name_ar="وجبات")
    prod = Product.objects.create(store=store, category=cat, name_ar="بركر", base_price_iqd=9000)

    r1_user = User.objects.create_user(phone="+9647703003001", full_name="مندوب متأخر")
    ensure_role_profile(r1_user, RoleCode.RIDER, full_name="مندوب متأخر")
    r1_user.rider_profile.status = RiderProfile.Status.ACTIVE
    r1_user.rider_profile.is_online = True
    r1_user.rider_profile.save()

    r2_user = User.objects.create_user(phone="+9647703003002", full_name="مندوب بديل سريع")
    ensure_role_profile(r2_user, RoleCode.RIDER, full_name="مندوب بديل سريع")
    r2_user.rider_profile.status = RiderProfile.Status.ACTIVE
    r2_user.rider_profile.is_online = True
    r2_user.rider_profile.save()

    # Non-admin customer gets 403 on monitor/mediate/reassign endpoints
    cust_client = APIClient()
    cust_client.force_authenticate(user=cust)
    assert cust_client.get("/api/v1/orders/monitor-summary/").status_code == 403

    # Create Partner Store order & simulate merchant accept delay (9 minutes old)
    delayed_merch_order, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PARTNER_STORE,
        branch=branch,
        items_data=[{"product": str(prod.id), "quantity": 1}],
    )
    old_time = timezone.now() - timedelta(minutes=9)
    Order.objects.filter(id=delayed_merch_order.id).update(created_at=old_time)
    OrderStatusHistory.objects.filter(order=delayed_merch_order).update(created_at=old_time)

    # Create Private Rider order assigned to r1_user & simulate 16-minute pickup delay
    delayed_rider_order, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        items_data=[],
        task_description="توصيل طرد",
    )
    Order.objects.filter(id=delayed_rider_order.id).update(
        rider=r1_user.rider_profile,
        status=Order.Status.RIDER_ASSIGNED,
        created_at=timezone.now() - timedelta(minutes=20),
    )
    rider_hist_time = timezone.now() - timedelta(minutes=16)
    OrderStatusHistory.objects.create(
        order=delayed_rider_order,
        from_status=Order.Status.SEARCHING_RIDER,
        to_status=Order.Status.RIDER_ASSIGNED,
        actor=r1_user,
        actor_role="RIDER",
        note="تعيين",
    )
    OrderStatusHistory.objects.filter(order=delayed_rider_order).update(created_at=rider_hist_time)

    assert cust_client.get(f"/api/v1/orders/{delayed_rider_order.id}/monitor-detail/").status_code == 403
    assert cust_client.post(f"/api/v1/orders/{delayed_rider_order.id}/mediate/", {}, format="json").status_code == 403
    assert cust_client.post(f"/api/v1/orders/{delayed_rider_order.id}/reassign-rider/", {}, format="json").status_code == 403

    # 1) Summary detects both delays automatically
    sum_res = admin_client.get("/api/v1/orders/monitor-summary/")
    assert sum_res.status_code == 200
    sdata = sum_res.json()["data"]
    assert sdata["delayed_count"] == 2
    assert sdata["needs_rider_reassign_count"] == 1

    # 2) Order monitor payload flags exact SLA alert codes
    detail_res = admin_client.get(f"/api/v1/orders/{delayed_merch_order.id}/monitor-detail/")
    assert detail_res.status_code == 200
    assert detail_res.json()["data"]["order"]["monitor"]["alert_code"] == "MERCHANT_ACCEPT_DELAY"
    assert len(detail_res.json()["data"]["available_riders"]) == 2

    # 3) Admin sends 3-party mediation to Customer + Merchant (via ALL) & verifies Chat + Notifications
    med_res = admin_client.post(
        f"/api/v1/orders/{delayed_merch_order.id}/mediate/",
        {
            "target_party": "ALL",
            "channel": "PUSH",
            "title_ar": "متابعة تأخر التجهيز",
            "message_ar": "يرجى من المطعم تأكيد التجهيز وتطمين العميل.",
            "post_to_order_chat": True,
        },
        format="json",
    )
    assert med_res.status_code == 201
    assert med_res.json()["data"]["notified_count"] == 2
    assert med_res.json()["data"]["message_posted"] is True
    assert Chat.objects.filter(order=delayed_merch_order).exists() is True
    assert Message.objects.filter(chat__order=delayed_merch_order, message_type=Message.MessageType.SYSTEM).count() == 1
    assert Notification.objects.filter(user=cust).exists() is True
    assert Notification.objects.filter(user=merch).exists() is True

    # 4) Admin reassigns delayed rider -> r2_user & verifies notifications to old rider, new rider & customer
    re_res = admin_client.post(
        f"/api/v1/orders/{delayed_rider_order.id}/reassign-rider/",
        {
            "rider_id": str(r2_user.rider_profile.id),
            "reason": "تأخر المندوب في استلام الطلبية",
        },
        format="json",
    )
    assert re_res.status_code == 200
    assert re_res.json()["data"]["rider"] == str(r2_user.rider_profile.id)
    assert re_res.json()["data"]["rider_name"] == "مندوب بديل سريع"
    assert Notification.objects.filter(user=r1_user, event_type="ORDER_REASSIGNED_FROM_YOU").exists() is True
    assert Notification.objects.filter(user=r2_user, event_type="ORDER_REASSIGNED_TO_YOU").exists() is True
    assert Notification.objects.filter(user=cust, event_type="ORDER_RIDER_CHANGED").exists() is True
