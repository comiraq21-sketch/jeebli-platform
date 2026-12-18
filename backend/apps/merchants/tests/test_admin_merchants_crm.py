"""Tests for Admin Merchants & Stores CRM APIs."""

import io

import pytest
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, CustomerProfile, RoleCode, User, UserSession
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.catalog.models import Category, Product
from apps.merchants.models import City, MerchantStaff, MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.wallets.models import Wallet


def auth_client_for(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


@pytest.mark.django_db
def test_admin_merchants_full_crm_lifecycle():
    admin = User.objects.create_user(phone="+9647709990001", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    admin_client = auth_client_for(admin)

    city = City.objects.create(name_ar="بغداد", name_en="Baghdad", governorate_ar="بغداد")

    # 1. Create store + owner + initial branch
    create_res = admin_client.post(
        "/api/v1/merchants/admin/stores/",
        {
            "store_type": "RESTAURANT",
            "name_ar": "مطعم السندباد",
            "name_en": "Sindbad Grill",
            "description_ar": "أشهى المشويات العراقية",
            "phone": "+9647708880001",
            "commission_rate_percent": "12.50",
            "owner_name": "علي السندباد",
            "owner_phone": "+9647708880001",
            "owner_email": "sindbad@example.com",
            "owner_password": "StrongPassword!123",
            "license_ref": "LIC-2026-88",
            "merchant_status": "ACTIVE",
            "branch_city": str(city.id),
            "branch_name": "فرع الكرادة",
            "branch_address": "الكرادة داخل",
            "branch_delivery_fee_iqd": 2500,
            "branch_min_order_iqd": 5000,
            "branch_prep_time_minutes": 25,
        },
        format="json",
    )
    assert create_res.status_code == 201
    store_data = create_res.json()["data"]
    store_id = store_data["id"]
    branch_id = store_data["branches"][0]["id"]
    assert store_data["name_ar"] == "مطعم السندباد"
    assert store_data["owner_phone"] == "+9647708880001"
    assert store_data["branches_count"] == 1

    # 2. Stats & filter & CSV export
    stats_res = admin_client.get("/api/v1/merchants/admin/stores/stats/")
    assert stats_res.status_code == 200
    assert stats_res.json()["data"]["total_stores"] == 1
    assert stats_res.json()["data"]["by_type"]["RESTAURANT"] == 1

    list_res = admin_client.get(f"/api/v1/merchants/admin/stores/?search=السندباد&city={city.id}")
    assert list_res.status_code == 200
    assert len(list_res.json()["data"]) == 1

    csv_res = admin_client.get("/api/v1/merchants/admin/stores/export/")
    assert csv_res.status_code == 200
    assert "مطعم السندباد" in csv_res.content.decode("utf-8-sig")

    # 3. Upload & remove store logo
    img_io = io.BytesIO()
    Image.new("RGB", (60, 60), color=(255, 199, 0)).save(img_io, format="PNG")
    img_io.seek(0)
    img_io.name = "logo.png"
    logo_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/logo/",
        {"logo": img_io},
        format="multipart",
    )
    assert logo_res.status_code == 200
    assert logo_res.json()["data"]["logo_display_url"]

    del_logo_res = admin_client.delete(f"/api/v1/merchants/admin/stores/{store_id}/logo/")
    assert del_logo_res.status_code == 200
    assert del_logo_res.json()["data"]["logo_display_url"] == ""

    # 4. Update store & owner details
    patch_res = admin_client.patch(
        f"/api/v1/merchants/admin/stores/{store_id}/",
        {
            "name_ar": "مطعم السندباد الملكي",
            "is_featured": True,
            "owner_name": "علي السندباد المحدث",
        },
        format="json",
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["name_ar"] == "مطعم السندباد الملكي"
    assert patch_res.json()["data"]["is_featured"] is True

    # 5. Password reset + session revocation
    owner = User.objects.get(phone="+9647708880001")
    issue_session_tokens(owner)
    assert UserSession.objects.filter(user=owner, revoked_at__isnull=True).exists()

    pwd_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/reset-password/",
        {"new_password": "NewOwnerPass!789", "revoke_sessions": True},
        format="json",
    )
    assert pwd_res.status_code == 200
    assert pwd_res.json()["data"]["revoked_sessions"] >= 1
    owner.refresh_from_db()
    assert owner.check_password("NewOwnerPass!789")

    # 6. Branch 7-day hours bulk save
    hours_res = admin_client.put(
        f"/api/v1/merchants/admin/branches/{branch_id}/hours/",
        {
            "hours": [
                {"day_of_week": d, "open_time": "10:00:00", "close_time": "23:00:00", "is_closed": d == 4}
                for d in range(7)
            ]
        },
        format="json",
    )
    assert hours_res.status_code == 200
    assert len(hours_res.json()["data"]) == 7

    # 7. Store Staff attach
    staff_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/staff/",
        {
            "full_name": "حسين المشغل",
            "phone": "+9647708880099",
            "staff_role": MerchantStaff.StaffRole.ORDER_OPERATOR,
            "branch": branch_id,
        },
        format="json",
    )
    assert staff_res.status_code == 201
    assert MerchantStaff.objects.filter(store_id=store_id, user__phone="+9647708880099").exists()

    # 8. Wallet adjustment + notification
    wallet_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/wallet-adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 50000, "description": "مستحقات افتتاحية"},
        format="json",
    )
    assert wallet_res.status_code == 200
    assert wallet_res.json()["data"]["available_balance_iqd"] == 50000

    notif_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/send-notification/",
        {"channel": "PUSH", "title_ar": "تنبيه", "body_ar": "تم اعتماد حساب المتجر"},
        format="json",
    )
    assert notif_res.status_code == 200

    # 9. Toggle suspend + safe delete (with ledger -> archives)
    toggle_res = admin_client.post(
        f"/api/v1/merchants/admin/stores/{store_id}/toggle-active/",
        {"is_active": False, "reason": "مراجعة حسابات"},
        format="json",
    )
    assert toggle_res.status_code == 200
    assert toggle_res.json()["data"]["is_active"] is False
    assert toggle_res.json()["data"]["owner_is_active"] is False

    # Detail still accessible when suspended
    cat = Category.objects.create(store_id=store_id, name_ar="مشويات")
    Product.objects.create(store_id=store_id, category=cat, name_ar="كباب", base_price_iqd=12000)
    detail_res = admin_client.get(f"/api/v1/merchants/admin/stores/{store_id}/")
    assert detail_res.status_code == 200
    assert len(detail_res.json()["data"]["products"]) == 1
    assert detail_res.json()["data"]["wallet"]["available_balance_iqd"] == 50000

    # Safe delete with wallet ledger archives instead of dropping financial history
    del_archived = admin_client.delete(f"/api/v1/merchants/admin/stores/{store_id}/")
    assert del_archived.status_code == 200
    assert del_archived.json()["data"]["mode"] == "archived"

    # Hard delete for clean store without orders or wallet entries
    clean_store_res = admin_client.post(
        "/api/v1/merchants/admin/stores/",
        {
            "store_type": "GROCERY",
            "name_ar": "بقالة مؤقتة",
            "owner_name": "حسن",
            "owner_phone": "+9647708880055",
        },
        format="json",
    )
    assert clean_store_res.status_code == 201
    clean_id = clean_store_res.json()["data"]["id"]
    hard_del = admin_client.delete(f"/api/v1/merchants/admin/stores/{clean_id}/")
    assert hard_del.status_code == 200
    assert hard_del.json()["data"]["mode"] == "hard_deleted"
    assert not MerchantStore.objects.filter(id=clean_id).exists()
    assert AdminAuditLog.objects.filter(action="STORE_DELETED_BY_ADMIN", entity_id=clean_id).exists()
