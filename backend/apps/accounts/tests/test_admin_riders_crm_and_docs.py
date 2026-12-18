"""Tests for comprehensive Riders CRM, password management, and permanent Document Archive."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.models import RiderDocument, RiderProfile, RoleCode, User, UserSession
from apps.accounts.services import ensure_role, ensure_role_profile
from apps.merchants.models import City
from apps.orders.models import Order


def _make_admin() -> User:
    u = User.objects.create_user(
        phone="+9647709997711",
        password="StrongPassword!123",
        full_name="مدير المندوبين",
        mfa_enabled=False,
    )
    u.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    return u


def _login_admin(client: APIClient, phone: str) -> None:
    res = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": phone, "password": "StrongPassword!123"},
    )
    assert res.status_code == 200
    token = res.json()["data"]["tokens"]["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")


@pytest.mark.django_db
def test_admin_riders_crud_password_toggle_delete_and_archive(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path

    admin_user = _make_admin()
    admin_client = APIClient()
    _login_admin(admin_client, admin_user.phone)

    # Non-admin customer is blocked from admin rider endpoints & document archive
    cust = User.objects.create_user(phone="+9647701239900", full_name="عميل عادي")
    ensure_role_profile(cust, RoleCode.CUSTOMER, full_name="عميل عادي")
    cust_client = APIClient()
    cust_client.force_authenticate(user=cust)
    assert cust_client.get("/api/v1/accounts/admin/riders/").status_code == 403
    assert cust_client.get("/api/v1/accounts/admin/riders/documents/").status_code == 403

    # 1) Create rider via admin endpoint
    create_res = admin_client.post(
        "/api/v1/accounts/admin/riders/",
        {
            "full_name": "كرار علي الدراجي",
            "phone": "+9647711112233",
            "email": "karrar@jeebli.iq",
            "password": "RiderInitial!123",
            "vehicle_type": "MOTORCYCLE",
            "plate_number": "بغداد 5510",
            "city_name": "بغداد",
            "working_areas": ["المنصور", "الكرادة"],
            "national_id_number": "199412345678",
        },
        format="json",
    )
    assert create_res.status_code == 201
    rider_data = create_res.json()["data"]
    rider_id = rider_data["id"]
    rider_user = User.objects.get(phone="+9647711112233")
    assert rider_user.check_password("RiderInitial!123") is True

    # 2) Edit rider
    patch_res = admin_client.patch(
        f"/api/v1/accounts/admin/riders/{rider_id}/",
        {"city_name": "البصرة", "plate_number": "بصرة 9900", "admin_notes": "مندوب متميز"},
        format="json",
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["city_name"] == "البصرة"
    assert patch_res.json()["data"]["plate_number"] == "بصرة 9900"

    # 3) Reset password + revoke active sessions
    UserSession.objects.create(
        user=rider_user,
        device_id="rider-app-1",
        device_platform="android",
        expires_at=rider_user.created_at.replace(year=2035),
    )
    pwd_res = admin_client.post(
        f"/api/v1/accounts/admin/riders/{rider_id}/reset-password/",
        {"new_password": "NewRiderPass!998", "revoke_sessions": True},
        format="json",
    )
    assert pwd_res.status_code == 200
    assert pwd_res.json()["data"]["revoked_sessions"] == 1
    rider_user.refresh_from_db()
    assert rider_user.check_password("NewRiderPass!998") is True

    # 4) Toggle account active (suspend + reactivate)
    tog_off = admin_client.post(f"/api/v1/accounts/admin/riders/{rider_id}/toggle-active/", {}, format="json")
    assert tog_off.status_code == 200
    assert tog_off.json()["data"]["user_is_active"] is False
    assert tog_off.json()["data"]["status"] == RiderProfile.Status.SUSPENDED

    tog_on = admin_client.post(f"/api/v1/accounts/admin/riders/{rider_id}/toggle-active/", {}, format="json")
    assert tog_on.status_code == 200
    assert tog_on.json()["data"]["user_is_active"] is True
    assert tog_on.json()["data"]["status"] == RiderProfile.Status.ACTIVE

    # 5) Wallet adjustment & notification
    w_res = admin_client.post(
        f"/api/v1/accounts/admin/riders/{rider_id}/wallet-adjust/",
        {"entry_type": "CREDIT", "amount_iqd": 25000, "description": "مكافأة التزام"},
        format="json",
    )
    assert w_res.status_code == 200
    assert w_res.json()["data"]["available_balance_iqd"] == 25000

    # 6) Rider uploads documents from the Rider app -> auto archived permanently
    rider_client = APIClient()
    rider_client.force_authenticate(user=rider_user)
    sample_img = SimpleUploadedFile("id_front.png", b"\x89PNG\r\n\x1a\nfakeimgdata", content_type="image/png")
    up_res = rider_client.post(
        "/api/v1/accounts/rider/documents/",
        {
            "doc_type": RiderDocument.DocumentType.NATIONAL_ID_FRONT,
            "document_number": "199412345678",
            "file": sample_img,
        },
        format="multipart",
    )
    assert up_res.status_code == 201
    doc_id = up_res.json()["data"]["id"]
    assert up_res.json()["data"]["uploaded_by_app"] is True
    assert up_res.json()["data"]["is_archived"] is True

    # Admin inspects Document Archive & approves all docs
    arch_res = admin_client.get(f"/api/v1/accounts/admin/riders/documents/?rider_id={rider_id}")
    assert arch_res.status_code == 200
    assert arch_res.json()["data"]["summary"]["pending"] == 1
    assert len(arch_res.json()["data"]["documents"]) == 1

    app_all = admin_client.post(
        f"/api/v1/accounts/admin/riders/{rider_id}/approve-all-documents/",
        {},
        format="json",
    )
    assert app_all.status_code == 200
    assert app_all.json()["data"]["approved_count"] == 1
    assert app_all.json()["data"]["rider"]["status"] == RiderProfile.Status.ACTIVE

    # Reject a doc with review note
    rev_res = admin_client.patch(
        f"/api/v1/accounts/admin/riders/documents/{doc_id}/",
        {"status": RiderDocument.Status.REJECTED, "review_note": "الصورة مقطوعة"},
        format="json",
    )
    assert rev_res.status_code == 200
    assert rev_res.json()["data"]["status"] == RiderDocument.Status.REJECTED

    # Admin uploads multiple files at once without specifying doc_type
    img_a = SimpleUploadedFile("residence.png", b"\x89PNG\r\n\x1a\nimga", content_type="image/png")
    img_b = SimpleUploadedFile("license.pdf", b"%PDF-1.4 fake", content_type="application/pdf")
    multi_up = admin_client.post(
        "/api/v1/accounts/admin/riders/documents/",
        {
            "rider_id": rider_id,
            "title": "بغداد - الكرادة",
            "document_number": "199412345678",
            "expires_at": "2030-01-01",
            "files": [img_a, img_b],
        },
        format="multipart",
    )
    assert multi_up.status_code == 201
    assert multi_up.json()["data"]["count"] == 2
    assert len(multi_up.json()["data"]["documents"]) == 2

    # Custom vehicle types CRUD & Rider Avatar upload/delete
    vt_res = admin_client.put(
        "/api/v1/accounts/admin/riders/vehicle-types/",
        {
            "items": [
                {"code": "MOTORCYCLE", "label_ar": "دراجة نارية"},
                {"code": "TUKTUK", "label_ar": "تكتك"},
            ]
        },
        format="json",
    )
    assert vt_res.status_code == 200
    assert any(v["code"] == "TUKTUK" for v in vt_res.json()["data"])

    avatar_img = SimpleUploadedFile("avatar.png", b"\x89PNG\r\n\x1a\navatar", content_type="image/png")
    av_res = admin_client.post(
        f"/api/v1/accounts/admin/riders/{rider_id}/avatar/",
        {"avatar": avatar_img},
        format="multipart",
    )
    assert av_res.status_code == 200
    assert av_res.json()["data"]["avatar_url"] != ""

    # 7) Stats & CSV export
    stats_res = admin_client.get("/api/v1/accounts/admin/riders/stats/")
    assert stats_res.status_code == 200
    assert stats_res.json()["data"]["total_documents"] == 3

    csv_res = admin_client.get("/api/v1/accounts/admin/riders/export/")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]

    # 8) Rider WITH order history uses soft suspend delete (preserving archive & orders)
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad", governorate_ar="بغداد")
    Order.objects.create(
        order_number="ORD-RIDER-DEL-1",
        order_type=Order.OrderType.PRIVATE_RIDER,
        customer=cust,
        rider_id=rider_id,
        status=Order.Status.COMPLETED,
        delivery_fee_iqd=3000,
        total_iqd=3000,
    )
    soft_del = admin_client.delete(f"/api/v1/accounts/admin/riders/{rider_id}/")
    assert soft_del.status_code == 200
    assert soft_del.json()["data"]["mode"] == "soft_suspended"
    assert RiderDocument.objects.filter(rider_id=rider_id).exists() is True

    # 9) Rider WITHOUT history is hard deleted cleanly
    r2 = admin_client.post(
        "/api/v1/accounts/admin/riders/",
        {"full_name": "مندوب مؤقت", "phone": "+9647799990011", "vehicle_type": "BICYCLE"},
        format="json",
    ).json()["data"]
    hard_del = admin_client.delete(f"/api/v1/accounts/admin/riders/{r2['id']}/")
    assert hard_del.status_code == 200
    assert hard_del.json()["data"]["mode"] == "hard_delete"
    assert RiderProfile.objects.filter(id=r2["id"]).exists() is False
