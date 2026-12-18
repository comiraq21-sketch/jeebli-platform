"""Tests for Admin Dashboard Analytics, Admin Users/Riders listing, and RBAC."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.catalog.models import Category, Product
from apps.merchants.models import City, MerchantStore, StoreBranch


def auth_client_for(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_admin_dashboard_analytics_and_user_management_permissions():
    admin = User.objects.create_user(phone="+9647705550001", full_name="مدير المنصة", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647705550002", full_name="عميل 1")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    rider = User.objects.create_user(phone="+9647705550003", full_name="مندوب 1")
    ensure_role_profile(rider, RoleCode.RIDER)
    rider.rider_profile.status = RiderProfile.Status.ACTIVE
    rider.rider_profile.is_online = True
    rider.rider_profile.save()

    merchant = User.objects.create_user(phone="+9647705550004", full_name="تاجر 1")
    ensure_role_profile(merchant, RoleCode.MERCHANT_OWNER, full_name="متجر دجلة")
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")
    store = MerchantStore.objects.create(
        merchant=merchant.merchant_profile,
        store_type=MerchantStore.StoreType.RESTAURANT,
        name_ar="مطعم دجلة",
        is_featured=True,
    )
    StoreBranch.objects.create(
        store=store, city=city, name="فرع 1", address_text="المنصور", lat="33.315", lng="44.346"
    )
    cat = Category.objects.create(store=store, name_ar="مشويات")
    Product.objects.create(store=store, category=cat, name_ar="كباب", base_price_iqd=10000)

    # Non-admin blocked from admin endpoints
    cust_client = auth_client_for(customer)
    assert cust_client.get("/api/v1/analytics/dashboard/").status_code == 403
    assert cust_client.get("/api/v1/accounts/admin/users/").status_code == 403
    assert cust_client.get("/api/v1/accounts/admin/riders/").status_code == 403

    # Admin accesses dashboard analytics
    admin_client = auth_client_for(admin)
    dash = admin_client.get("/api/v1/analytics/dashboard/")
    assert dash.status_code == 200
    payload = dash.json()["data"]
    assert payload["kpis"]["total_users"] == 4
    assert payload["kpis"]["active_riders"] == 1
    assert payload["kpis"]["active_stores"] == 1
    assert payload["kpis"]["total_products"] == 1
    assert payload["platform_health"]["database_connected"] is True
    assert len(payload["map_markers"]["branches"]) == 1
    assert len(payload["top_stores"]) == 1

    # Admin lists users filtered by role and toggles customer active flag
    users_res = admin_client.get("/api/v1/accounts/admin/users/?role=CUSTOMER")
    assert users_res.status_code == 200
    assert len(users_res.json()["data"]) == 1

    tog = admin_client.post(f"/api/v1/accounts/admin/users/{customer.id}/toggle-active/")
    assert tog.status_code == 200
    assert tog.json()["data"]["is_active"] is False
    assert AdminAuditLog.objects.filter(action="USER_ACTIVE_TOGGLED", entity_id=str(customer.id)).exists()

    riders_res = admin_client.get("/api/v1/accounts/admin/riders/")
    assert riders_res.status_code == 200
    assert len(riders_res.json()["data"]) == 1
