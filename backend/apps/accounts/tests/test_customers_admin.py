"""Comprehensive tests for Admin Customer CRM endpoints (CRUD, 360 detail, wallet/loyalty, notify, bulk, CSV)."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, CustomerProfile, RoleCode, User, UserSession
from apps.accounts.services import ensure_role, ensure_role_profile
from apps.notifications.models import Notification
from apps.orders.models import Order


def _create_admin() -> User:
    admin_user = User.objects.create_user(
        phone="+9647709990055",
        password="StrongPassword!123",
        full_name="مدير العملاء",
        mfa_enabled=False,
    )
    admin_user.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    return admin_user


def _auth_admin_client(admin_user: User) -> APIClient:
    client = APIClient()
    res = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": admin_user.phone, "password": "StrongPassword!123"},
    )
    assert res.status_code == 200
    token = res.json()["data"]["tokens"]["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client


@pytest.mark.django_db
def test_customer_crm_rbac_and_full_lifecycle():
    admin_user = _create_admin()
    admin_client = _auth_admin_client(admin_user)

    # Non-admin customer gets 403
    non_admin_user = User.objects.create_user(phone="+9647701112233", full_name="عميل عادي")
    ensure_role_profile(non_admin_user, RoleCode.CUSTOMER, full_name="عميل عادي")
    non_admin_client = APIClient()
    non_admin_client.force_authenticate(user=non_admin_user)
    forbidden = non_admin_client.get("/api/v1/accounts/admin/customers/")
    assert forbidden.status_code == 403

    # Create customer with blank email (normalized to None -> no unique crash on second blank) & coordinates
    create1 = admin_client.post(
        "/api/v1/accounts/admin/customers/",
        {
            "full_name": "علي حسن بغداد",
            "phone": "+9647710001111",
            "email": "",
            "city_name": "بغداد",
            "default_address": "المنصور - شارع 14 رمضان",
            "default_lat": 33.3145,
            "default_lng": 44.3428,
            "loyalty_tier": "VIP",
            "admin_notes": "عميل مميز",
        },
        format="json",
    )
    assert create1.status_code == 201
    c1 = create1.json()["data"]
    assert c1["loyalty_tier"] == "VIP"
    assert c1["email"] is None
    assert c1["has_location"] is True
    assert abs(c1["default_lat"] - 33.3145) < 1e-4
    assert abs(c1["default_lng"] - 44.3428) < 1e-4
    assert c1["wallet_balance_iqd"] == 0
    assert AdminAuditLog.objects.filter(action="CUSTOMER_CREATED", entity_id=c1["id"]).exists()

    # Dashboard map markers & map search include pinned customer
    dash_map = admin_client.get("/api/v1/analytics/dashboard/")
    assert dash_map.status_code == 200
    assert any(cm["id"] == c1["id"] for cm in dash_map.json()["data"]["map_markers"]["customers"])

    cust_search = admin_client.get("/api/v1/support/maps-search/?q=علي%20حسن&scope=customers")
    assert cust_search.status_code == 200
    assert any(cm["id"] == c1["id"] for cm in cust_search.json()["data"]["customers"])

    # Clearing coordinates removes customer from dashboard map markers
    clear_loc = admin_client.patch(
        f"/api/v1/accounts/admin/customers/{c1['id']}/",
        {"default_lat": None, "default_lng": None},
        format="json",
    )
    assert clear_loc.status_code == 200
    assert clear_loc.json()["data"]["has_location"] is False
    dash_map_after = admin_client.get("/api/v1/analytics/dashboard/")
    assert not any(
        cm["id"] == c1["id"] for cm in dash_map_after.json()["data"]["map_markers"]["customers"]
    )
    # Re-pin coordinates
    admin_client.patch(
        f"/api/v1/accounts/admin/customers/{c1['id']}/",
        {"default_lat": 33.3145, "default_lng": 44.3428},
        format="json",
    )

    # Duplicate phone fails with 400
    dup = admin_client.post(
        "/api/v1/accounts/admin/customers/",
        {"full_name": "مكرر", "phone": "+9647710001111", "email": ""},
        format="json",
    )
    assert dup.status_code == 400

    # Create second customer with blank email too
    create2 = admin_client.post(
        "/api/v1/accounts/admin/customers/",
        {
            "full_name": "سارة كربلاء",
            "phone": "+9647710002222",
            "email": "  ",
            "city_name": "كربلاء",
            "loyalty_tier": "GOLD",
        },
        format="json",
    )
    assert create2.status_code == 201
    c2 = create2.json()["data"]

    # List, search & loyalty_tier filter
    filtered = admin_client.get("/api/v1/accounts/admin/customers/?search=بغداد&loyalty_tier=VIP")
    assert filtered.status_code == 200
    rows = filtered.json()["data"]
    assert any(r["id"] == c1["id"] for r in rows)
    assert all(r["id"] != c2["id"] for r in rows)

    # Stats endpoint
    stats_res = admin_client.get("/api/v1/accounts/admin/customers/stats/")
    assert stats_res.status_code == 200
    stats = stats_res.json()["data"]
    assert stats["total_customers"] >= 3
    assert stats["vip_gold_customers"] >= 2

    # CSV Export
    csv_res = admin_client.get("/api/v1/accounts/admin/customers/export/")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]
    csv_text = csv_res.content.decode("utf-8-sig")
    assert "علي حسن بغداد" in csv_text
    assert "+9647710001111" in csv_text

    # Wallet adjust: CREDIT 25000 then DEBIT 5000
    credit = admin_client.post(
        f"/api/v1/accounts/admin/customers/{c1['id']}/wallet-adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 25000, "description": "تعويض رصيد"},
        format="json",
    )
    assert credit.status_code == 200
    assert credit.json()["data"]["available_balance_iqd"] == 25000

    debit = admin_client.post(
        f"/api/v1/accounts/admin/customers/{c1['id']}/wallet-adjust/",
        {"entry_type": "DEBIT", "amount_iqd": 5000, "description": "خصم تصحيحي"},
        format="json",
    )
    assert debit.status_code == 200
    assert debit.json()["data"]["available_balance_iqd"] == 20000

    # Loyalty adjust: +250 then -50
    l_add = admin_client.post(
        f"/api/v1/accounts/admin/customers/{c1['id']}/loyalty-adjust/",
        {"points_delta": 250, "reason": "مكافأة"},
        format="json",
    )
    assert l_add.status_code == 200
    assert l_add.json()["data"]["points_balance"] == 250

    l_sub = admin_client.post(
        f"/api/v1/accounts/admin/customers/{c1['id']}/loyalty-adjust/",
        {"points_delta": -50, "reason": "استبدال"},
        format="json",
    )
    assert l_sub.status_code == 200
    assert l_sub.json()["data"]["points_balance"] == 200

    # Direct notification
    notif_res = admin_client.post(
        f"/api/v1/accounts/admin/customers/{c1['id']}/send-notification/",
        {"channel": "PUSH", "title_ar": "خصم خاص", "body_ar": "لك خصم 20% اليوم"},
        format="json",
    )
    assert notif_res.status_code == 201
    assert Notification.objects.filter(user_id=c1["id"], title_ar="خصم خاص").exists()

    # Active session creation & PATCH deactivation revokes sessions
    UserSession.objects.create(
        user_id=c1["id"],
        jti="cust-test-jti-1",
        device_id="iphone-test",
        device_platform="ios",
        expires_at=timezone.now() + timedelta(days=3),
    )
    patch_res = admin_client.patch(
        f"/api/v1/accounts/admin/customers/{c1['id']}/",
        {"full_name": "علي حسن المعدل", "is_active": False, "admin_notes": "تم الإيقاف مؤقتاً"},
        format="json",
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["full_name"] == "علي حسن المعدل"
    assert patch_res.json()["data"]["is_active"] is False
    assert patch_res.json()["data"]["active_sessions_count"] == 0
    assert AdminAuditLog.objects.filter(action="CUSTOMER_UPDATED", entity_id=c1["id"]).exists()

    # Re-enable + create session + explicit revoke-sessions endpoint
    admin_client.patch(
        f"/api/v1/accounts/admin/customers/{c1['id']}/",
        {"is_active": True},
        format="json",
    )
    UserSession.objects.create(
        user_id=c1["id"],
        jti="cust-test-jti-2",
        device_id="android-test",
        device_platform="android",
        expires_at=timezone.now() + timedelta(days=3),
    )
    rev_res = admin_client.post(f"/api/v1/accounts/admin/customers/{c1['id']}/revoke-sessions/", {})
    assert rev_res.status_code == 200
    assert rev_res.json()["data"]["revoked_count"] == 1

    # 360° Detail endpoint
    detail_res = admin_client.get(f"/api/v1/accounts/admin/customers/{c1['id']}/")
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]
    assert detail["wallet"]["available_balance_iqd"] == 20000
    assert len(detail["wallet"]["recent_ledger"]) == 2
    assert detail["loyalty"]["points_balance"] == 200
    assert len(detail["notifications"]) == 1

    # Bulk status update
    bulk_res = admin_client.post(
        "/api/v1/accounts/admin/customers/bulk-status/",
        {"customer_ids": [c2["id"], str(non_admin_user.id)], "is_active": False},
        format="json",
    )
    assert bulk_res.status_code == 200
    assert bulk_res.json()["data"]["updated_count"] == 2

    # Hard delete customer without orders/ledger
    del2 = admin_client.delete(f"/api/v1/accounts/admin/customers/{c2['id']}/")
    assert del2.status_code == 200
    assert del2.json()["data"]["mode"] == "hard_delete"
    assert not User.objects.filter(id=c2["id"]).exists()

    # Archive/anonymize delete customer who has an Order (or WalletLedger)
    Order.objects.create(
        order_number="ORD-CUST-CRM-1",
        order_type=Order.OrderType.PRIVATE_RIDER,
        customer_id=c1["id"],
        total_iqd=15000,
    )
    del1 = admin_client.delete(f"/api/v1/accounts/admin/customers/{c1['id']}/")
    assert del1.status_code == 200
    assert del1.json()["data"]["mode"] == "archived_anonymized"
    assert Order.objects.filter(order_number="ORD-CUST-CRM-1").exists()
    archived_u = User.objects.get(id=c1["id"])
    assert archived_u.is_active is False
    assert not archived_u.has_role(RoleCode.CUSTOMER)
    assert not CustomerProfile.objects.filter(user_id=c1["id"]).exists()
    assert archived_u.phone != "+9647710001111"
    assert AdminAuditLog.objects.filter(action="CUSTOMER_DELETED", entity_id=c1["id"]).exists()

    # Attempting to delete admin user returns 400
    del_admin = admin_client.delete(f"/api/v1/accounts/admin/customers/{admin_user.id}/")
    assert del_admin.status_code == 400


@pytest.mark.django_db
def test_automatic_loyalty_tier_progression_and_two_day_discount():
    from apps.accounts.services import evaluate_customer_tier_progression
    from apps.orders.services import create_order

    admin_user = _create_admin()
    admin_client = _auth_admin_client(admin_user)

    cust = User.objects.create_user(phone="+9647719998877", full_name="عميل الترقية التلقائية")
    ensure_role_profile(cust, RoleCode.CUSTOMER, full_name="عميل الترقية التلقائية")
    profile = cust.customer_profile
    assert profile.loyalty_tier == CustomerProfile.LoyaltyTier.STANDARD
    assert profile.tier_discount_percent == 0
    assert profile.has_active_tier_discount is False

    # Seed 24 valid orders -> still STANDARD
    Order.objects.bulk_create(
        [
            Order(
                order_number=f"ORD-TIER-{i}",
                order_type=Order.OrderType.PRIVATE_RIDER,
                customer=cust,
                status=Order.Status.COMPLETED,
                subtotal_iqd=0,
                delivery_fee_iqd=2000,
                total_iqd=2000,
            )
            for i in range(24)
        ]
    )
    _, promoted_24 = evaluate_customer_tier_progression(cust)
    profile.refresh_from_db()
    assert promoted_24 is False
    assert profile.loyalty_tier == CustomerProfile.LoyaltyTier.STANDARD

    # Submitting the 25th real order triggers automatic SILVER promotion + 2-day 10% discount
    ord_25, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        items_data=[{"item_name_snapshot": "توصيل سريع", "quantity": 1, "unit_price_iqd": 8000}],
    )
    profile.refresh_from_db()
    assert profile.loyalty_tier == CustomerProfile.LoyaltyTier.SILVER
    assert profile.tier_discount_percent == 10
    assert profile.has_active_tier_discount is True
    delta_hours = (profile.tier_discount_expires_at - profile.tier_promoted_at).total_seconds() / 3600.0
    assert 47.9 <= delta_hours <= 48.1
    assert AdminAuditLog.objects.filter(action="CUSTOMER_TIER_PROMOTED", entity_id=str(cust.id)).exists()
    assert ord_25.discount_iqd == 0  # promoted by this order; applies to subsequent orders for 2 days

    # Submitting the 26th order within 2 days automatically applies 10% discount!
    ord_26, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        items_data=[{"item_name_snapshot": "طلب مع خصم فضي", "quantity": 1, "unit_price_iqd": 7500}],
    )
    # 7500 subtotal + 2500 default delivery = 10000 gross -> 10% = 1000 discount -> 9000 total
    assert ord_26.discount_iqd == 1000
    assert ord_26.total_iqd == 9000
    assert ord_26.pricing_rule_snapshot["loyalty_tier_discount"]["percent"] == 10

    # After 2 days expire, no discount is applied
    profile.tier_discount_expires_at = timezone.now() - timedelta(minutes=5)
    profile.save(update_fields=["tier_discount_expires_at"])
    ord_27, _ = create_order(
        customer=cust,
        order_type=Order.OrderType.PRIVATE_RIDER,
        items_data=[{"item_name_snapshot": "بعد انتهاء الخصم", "quantity": 1, "unit_price_iqd": 7500}],
    )
    assert ord_27.discount_iqd == 0
    assert ord_27.total_iqd == 10000

    # Reach 50 orders -> promoted to GOLD (15% for 2 days)
    Order.objects.bulk_create(
        [
            Order(
                order_number=f"ORD-TIER-G-{i}",
                order_type=Order.OrderType.PRIVATE_RIDER,
                customer=cust,
                status=Order.Status.COMPLETED,
                total_iqd=2000,
            )
            for i in range(23)
        ]
    )
    _, promoted_50 = evaluate_customer_tier_progression(cust)
    profile.refresh_from_db()
    assert promoted_50 is True
    assert profile.loyalty_tier == CustomerProfile.LoyaltyTier.GOLD
    assert profile.tier_discount_percent == 15

    # Reach 100 orders -> promoted to VIP (25% for 2 days)
    Order.objects.bulk_create(
        [
            Order(
                order_number=f"ORD-TIER-V-{i}",
                order_type=Order.OrderType.PRIVATE_RIDER,
                customer=cust,
                status=Order.Status.COMPLETED,
                total_iqd=2000,
            )
            for i in range(50)
        ]
    )
    _, promoted_100 = evaluate_customer_tier_progression(cust)
    profile.refresh_from_db()
    assert promoted_100 is True
    assert profile.loyalty_tier == CustomerProfile.LoyaltyTier.VIP
    assert profile.tier_discount_percent == 25

    # API exposes tier_progress, active discount metadata, and tier_rules
    list_res = admin_client.get(f"/api/v1/accounts/admin/customers/?search={cust.phone}")
    assert list_res.status_code == 200
    row = list_res.json()["data"][0]
    assert row["loyalty_tier"] == "VIP"
    assert row["has_active_tier_discount"] is True
    assert row["tier_discount_percent"] == 25
    assert row["tier_progress"]["range_max"] == 250

    stats_res = admin_client.get("/api/v1/accounts/admin/customers/stats/")
    assert stats_res.status_code == 200
    assert stats_res.json()["data"]["active_discount_customers"] >= 1
    assert len(stats_res.json()["data"]["tier_rules"]) == 4
