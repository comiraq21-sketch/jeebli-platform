"""Tests for Catalog, Price Audit Logging, Atomic Inventory, IDOR, and CSV/XLSX Import/Export."""

import io

import pytest
from django.core.exceptions import PermissionDenied
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RoleCode, User
from apps.accounts.services import ensure_role_profile, issue_session_tokens
from apps.catalog.models import StockMovement
from apps.merchants.models import City, MerchantStore, StoreBranch


def auth_client_for(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_catalog_inventory_audit_idor_and_csv_xlsx():
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad")

    m1_user = User.objects.create_user(phone="+9647702220001")
    ensure_role_profile(m1_user, RoleCode.MERCHANT_OWNER, full_name="تاجر أ")
    m2_user = User.objects.create_user(phone="+9647702220002")
    ensure_role_profile(m2_user, RoleCode.MERCHANT_OWNER, full_name="تاجر ب")

    store1 = MerchantStore.objects.create(
        merchant=m1_user.merchant_profile, store_type="SUPERMARKET", name_ar="سوق الخير"
    )
    branch1 = StoreBranch.objects.create(
        store=store1, city=city, name="فرع 1", address_text="بغداد", lat="33.30", lng="44.40"
    )

    c1 = auth_client_for(m1_user)
    c2 = auth_client_for(m2_user)

    cat_res = c1.post("/api/v1/catalog/categories/", {"store": str(store1.id), "name_ar": "مشروبات"}, format="json")
    assert cat_res.status_code == 201
    cat_id = cat_res.json()["data"]["id"]

    prod_res = c1.post(
        "/api/v1/catalog/products/",
        {
            "store": str(store1.id),
            "category": cat_id,
            "name_ar": "عصير برتقال",
            "sku": "DRK-10",
            "base_price_iqd": 1500,
        },
        format="json",
    )
    assert prod_res.status_code == 201
    prod_id = prod_res.json()["data"]["id"]

    # Price change creates AdminAuditLog
    upd = c1.patch(f"/api/v1/catalog/products/{prod_id}/", {"base_price_iqd": 2000}, format="json")
    assert upd.status_code == 200
    assert AdminAuditLog.objects.filter(entity_type="Product", entity_id=prod_id, action="PRODUCT_UPDATED").exists()

    # Cross-merchant modification blocked
    assert c2.patch(f"/api/v1/catalog/products/{prod_id}/", {"base_price_iqd": 500}, format="json").status_code == 404

    # Inventory adjustment & low-stock detection + immutable StockMovement
    inv_res = c1.post(
        "/api/v1/catalog/inventory/",
        {"branch": str(branch1.id), "product": prod_id, "quantity_on_hand": 10, "low_stock_threshold": 5},
        format="json",
    )
    assert inv_res.status_code == 201
    inv_id = inv_res.json()["data"]["id"]

    adj = c1.post(
        f"/api/v1/catalog/inventory/{inv_id}/adjust/",
        {"delta": -6, "reason": "ORDER", "reference_id": "ORD-1"},
        format="json",
    )
    assert adj.status_code == 200
    assert adj.json()["data"]["inventory"]["quantity_on_hand"] == 4
    assert adj.json()["data"]["inventory"]["is_low_stock"] is True

    low = c1.get(f"/api/v1/catalog/inventory/low-stock/?branch={branch1.id}")
    assert low.status_code == 200
    assert len(low.json()["data"]) == 1

    movement = StockMovement.objects.first()
    with pytest.raises(PermissionDenied):
        movement.delete()

    # Export CSV & XLSX, then bulk import CSV
    csv_exp = c1.get(f"/api/v1/catalog/stores/{store1.id}/products/export/?export_format=csv")
    assert csv_exp.status_code == 200
    assert "DRK-10" in csv_exp.content.decode("utf-8-sig")

    xlsx_exp = c1.get(f"/api/v1/catalog/stores/{store1.id}/products/export/?export_format=xlsx")
    assert xlsx_exp.status_code == 200
    assert len(xlsx_exp.content) > 100

    csv_upload = SimpleUploadedFile(
        "products.csv",
        (
            "sku,barcode,category_ar,category_en,name_ar,name_en,description_ar,base_price_iqd,sale_price_iqd,is_available\n"
            "DRK-11,123456,مشروبات,Drinks,مياه معدنية,Water,,500,,1\n"
        ).encode("utf-8"),
        content_type="text/csv",
    )
    imp_res = c1.post(
        f"/api/v1/catalog/stores/{store1.id}/products/import/",
        {"file": csv_upload},
        format="multipart",
    )
    assert imp_res.status_code == 200
    assert imp_res.json()["data"]["created"] == 1
