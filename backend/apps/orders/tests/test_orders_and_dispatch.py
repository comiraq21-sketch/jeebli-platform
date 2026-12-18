"""Tests for 3-track Orders, Pricing Snapshot, Idempotency, State Machine, Atomic Dispatch, and IDOR."""

import pytest
from django.core.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.catalog.models import Category, Product
from apps.merchants.models import City, MerchantStore, StoreBranch
from apps.orders.models import Order, OrderStatusHistory, PricingRule


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_three_order_tracks_idempotency_state_machine_and_atomic_dispatch():
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")
    PricingRule.objects.create(
        name="قاعدة بغداد", city=city, order_type=Order.OrderType.PARTNER_STORE, base_fee_iqd=2000
    )

    cust1 = User.objects.create_user(phone="+9647703330001", full_name="عميل 1")
    ensure_role_profile(cust1, RoleCode.CUSTOMER)
    cust2 = User.objects.create_user(phone="+9647703330002", full_name="عميل 2")
    ensure_role_profile(cust2, RoleCode.CUSTOMER)

    merch = User.objects.create_user(phone="+9647703330003", full_name="تاجر")
    ensure_role_profile(merch, RoleCode.MERCHANT_OWNER, full_name="تاجر")
    store = MerchantStore.objects.create(merchant=merch.merchant_profile, name_ar="مطعم دجلة")
    branch = StoreBranch.objects.create(
        store=store, city=city, name="فرع المنصور", address_text="المنصور", lat="33.31", lng="44.34",
        min_order_iqd=5000, delivery_fee_iqd=2000,
    )
    cat = Category.objects.create(store=store, name_ar="مشويات")
    prod = Product.objects.create(store=store, category=cat, name_ar="كباب", base_price_iqd=10000)

    rider1 = User.objects.create_user(phone="+9647703330004", full_name="مندوب 1")
    ensure_role_profile(rider1, RoleCode.RIDER)
    rider1.rider_profile.status = RiderProfile.Status.ACTIVE
    rider1.rider_profile.save()

    rider2 = User.objects.create_user(phone="+9647703330005", full_name="مندوب 2")
    ensure_role_profile(rider2, RoleCode.RIDER)
    rider2.rider_profile.status = RiderProfile.Status.ACTIVE
    rider2.rider_profile.save()

    c1 = auth_client(cust1)
    c2 = auth_client(cust2)
    m1 = auth_client(merch)
    r1 = auth_client(rider1)
    r2 = auth_client(rider2)

    # Track A: Partner store order with Idempotency-Key deduplication
    res1 = c1.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(branch.id),
            "items": [{"product": str(prod.id), "quantity": 1}],
            "dropoff_address_snapshot": {"address": "الجادرية"},
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="idem-order-1",
    )
    assert res1.status_code == 201
    order_id = res1.json()["data"]["id"]
    assert res1.json()["data"]["total_iqd"] == 12000
    assert res1.json()["data"]["pricing_rule_snapshot"]["applied_delivery_fee_iqd"] == 2000

    # Duplicate idempotency key returns existing order without duplicating
    res_dup = c1.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(branch.id),
            "items": [{"product": str(prod.id), "quantity": 1}],
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="idem-order-1",
    )
    assert res_dup.status_code == 200
    assert res_dup.json()["data"]["id"] == order_id
    assert Order.objects.count() == 1

    # IDOR: Customer 2 cannot read Customer 1's order
    assert c2.get(f"/api/v1/orders/{order_id}/").status_code == 404

    # Merchant cannot jump to rider-only DELIVERED status (403) nor skip state machine to READY_FOR_PICKUP (400)
    assert m1.post(f"/api/v1/orders/{order_id}/transition/", {"status": "DELIVERED"}, format="json").status_code == 403
    bad_tr = m1.post(f"/api/v1/orders/{order_id}/transition/", {"status": "READY_FOR_PICKUP"}, format="json")
    assert bad_tr.status_code == 400

    # Merchant moves order: MERCHANT_ACCEPTED -> PREPARING -> READY_FOR_PICKUP
    assert m1.post(f"/api/v1/orders/{order_id}/transition/", {"status": "MERCHANT_ACCEPTED"}, format="json").status_code == 200
    assert m1.post(f"/api/v1/orders/{order_id}/transition/", {"status": "PREPARING"}, format="json").status_code == 200
    assert m1.post(f"/api/v1/orders/{order_id}/transition/", {"status": "READY_FOR_PICKUP"}, format="json").status_code == 200

    # Rider 1 accepts atomically; Rider 2 is blocked from double-accepting
    acc1 = r1.post(f"/api/v1/dispatch/orders/{order_id}/accept/")
    assert acc1.status_code == 200
    assert acc1.json()["data"]["order"]["status"] == "RIDER_ASSIGNED"

    acc2 = r2.post(f"/api/v1/dispatch/orders/{order_id}/accept/")
    assert acc2.status_code == 400

    # Track B & C creation
    priv_res = c1.post(
        "/api/v1/orders/",
        {
            "order_type": "PRIVATE_RIDER",
            "task_description": "توصيل أوراق مستعجلة",
            "pickup_address_snapshot": {"address": "الكرادة"},
            "dropoff_address_snapshot": {"address": "زيونة"},
        },
        format="json",
    )
    assert priv_res.status_code == 201
    assert priv_res.json()["data"]["status"] == "SEARCHING_RIDER"

    shop_res = c1.post(
        "/api/v1/orders/",
        {
            "order_type": "NON_PARTNER_PURCHASE",
            "task_description": "شراء أغراض من صيدلية",
            "estimated_budget_iqd": 15000,
            "items": [{"item_name_snapshot": "فيتامين سي", "quantity": 2, "unit_price_iqd": 5000}],
        },
        format="json",
    )
    assert shop_res.status_code == 201
    assert shop_res.json()["data"]["items"][0]["is_shopping_list_item"] is True

    # OrderStatusHistory cannot be deleted
    hist = OrderStatusHistory.objects.first()
    with pytest.raises(PermissionDenied):
        hist.delete()
