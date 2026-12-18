"""Tests for Regions, Customer Address isolation, and Merchant Store/Branch/Staff permissions."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import RoleCode, User
from apps.accounts.services import issue_session_tokens
from apps.accounts.services import ensure_role, ensure_role_profile
from apps.merchants.models import City, District


def auth_client_for(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_regions_customer_address_idor_and_merchant_isolation():
    admin = User.objects.create_user(phone="+9647701110001", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    admin_client = auth_client_for(admin)

    city_res = admin_client.post(
        "/api/v1/regions/cities/",
        {"name_ar": "بغداد", "name_en": "Baghdad", "governorate_ar": "بغداد"},
        format="json",
    )
    assert city_res.status_code == 201
    city_id = city_res.json()["data"]["id"]

    dist_res = admin_client.post(
        "/api/v1/regions/districts/",
        {"city": city_id, "name_ar": "المنصور", "name_en": "Al-Mansour"},
        format="json",
    )
    assert dist_res.status_code == 201
    district_id = dist_res.json()["data"]["id"]

    # Customer 1 creates address; Customer 2 cannot read or modify it
    cust1 = User.objects.create_user(phone="+9647701110002")
    ensure_role_profile(cust1, RoleCode.CUSTOMER)
    cust2 = User.objects.create_user(phone="+9647701110003")
    ensure_role_profile(cust2, RoleCode.CUSTOMER)

    c1 = auth_client_for(cust1)
    c2 = auth_client_for(cust2)

    addr_res = c1.post(
        "/api/v1/regions/addresses/",
        {
            "city": city_id,
            "district": district_id,
            "label": "المنزل",
            "street": "شارع الأميرات",
            "lat": "33.315200",
            "lng": "44.346100",
            "is_default": True,
        },
        format="json",
    )
    assert addr_res.status_code == 201
    addr_id = addr_res.json()["data"]["id"]
    assert c2.get(f"/api/v1/regions/addresses/{addr_id}/").status_code == 404

    # Merchant 1 creates store & branch; Merchant 2 cannot edit or pause it
    merch1 = User.objects.create_user(phone="+9647701110004")
    ensure_role_profile(merch1, RoleCode.MERCHANT_OWNER, full_name="تاجر 1")
    merch2 = User.objects.create_user(phone="+9647701110005")
    ensure_role_profile(merch2, RoleCode.MERCHANT_OWNER, full_name="تاجر 2")

    m1 = auth_client_for(merch1)
    m2 = auth_client_for(merch2)

    store_res = m1.post(
        "/api/v1/merchants/stores/",
        {"store_type": "RESTAURANT", "name_ar": "مطعم دجلة", "name_en": "Dijlah"},
        format="json",
    )
    assert store_res.status_code == 201
    store_id = store_res.json()["data"]["id"]

    branch_res = m1.post(
        "/api/v1/merchants/branches/",
        {
            "store": store_id,
            "city": city_id,
            "district": district_id,
            "name": "الفرع الرئيسي",
            "address_text": "المنصور",
            "lat": "33.315000",
            "lng": "44.346000",
            "min_order_iqd": 5000,
            "delivery_fee_iqd": 2000,
        },
        format="json",
    )
    assert branch_res.status_code == 201
    branch_id = branch_res.json()["data"]["id"]

    # Cross-merchant edit & pause blocked
    assert m2.patch(f"/api/v1/merchants/stores/{store_id}/", {"name_ar": "اختراق"}, format="json").status_code == 404
    assert m2.post(f"/api/v1/merchants/branches/{branch_id}/toggle-pause/").status_code == 404

    # Owner toggles pause successfully
    toggled = m1.post(f"/api/v1/merchants/branches/{branch_id}/toggle-pause/")
    assert toggled.status_code == 200
    assert toggled.json()["data"]["is_paused"] is True

    # Admin updates branch coordinates & deletes branch with audit trail, plus manages maps-config
    from apps.accounts.models import AdminAuditLog

    moved = admin_client.patch(
        f"/api/v1/merchants/branches/{branch_id}/",
        {"lat": "33.321000", "lng": "44.355000", "name": "فرع محدث"},
        format="json",
    )
    assert moved.status_code == 200
    assert moved.json()["data"]["name"] == "فرع محدث"
    assert moved.json()["data"]["store_name_ar"] == "مطعم دجلة"
    assert AdminAuditLog.objects.filter(action="BRANCH_UPDATED", entity_id=branch_id).exists()

    # Non-admin cannot access maps-config
    assert c1.get("/api/v1/support/maps-config/").status_code == 403
    cfg = admin_client.get("/api/v1/support/maps-config/")
    assert cfg.status_code == 200
    assert cfg.json()["data"]["provider"] in {"google", "leaflet_satellite"}

    cfg_upd = admin_client.patch(
        "/api/v1/support/maps-config/",
        {"provider": "leaflet_satellite", "google_api_key": ""},
        format="json",
    )
    assert cfg_upd.status_code == 200

    deleted = admin_client.delete(f"/api/v1/merchants/branches/{branch_id}/")
    assert deleted.status_code == 204
    assert AdminAuditLog.objects.filter(action="BRANCH_DELETED", entity_id=branch_id).exists()
