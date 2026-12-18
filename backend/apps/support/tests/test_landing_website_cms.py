"""Tests for Public Landing Website CMS, Download Modal QR, Contact Messages, Upload, Rollback, and RBAC 403."""

from __future__ import annotations

import io

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RoleCode, User
from apps.accounts.services import ensure_role, issue_session_tokens
from apps.support.models import LandingContactMessage


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    tokens = issue_session_tokens(user, device_platform="test")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


@pytest.mark.django_db
def test_landing_cms_draft_publish_rollback_qr_upload_and_403():
    cache.clear()

    # 1) Create Super Admin and a Limited Admin (without cms.view / cms.manage)
    super_admin = User.objects.create_superuser(
        phone="+9647708880001",
        password="SuperStrongPassword!2026",
        full_name="المدير العام",
    )
    limited_admin = User.objects.create_user(
        phone="+9647708880002",
        password="LimitedStrongPassword!2026",
        full_name="مشرف مالي محدود",
    )
    limited_admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_FINANCE))

    anon = APIClient()
    admin_client = _auth_client(super_admin)
    limited_client = _auth_client(limited_admin)

    # 2) Limited admin gets 403 on landing management endpoints
    assert limited_client.get("/api/v1/support/landing/admin/config/").status_code == 403
    assert limited_client.put("/api/v1/support/landing/admin/config/", {}, format="json").status_code == 403
    assert limited_client.post("/api/v1/support/landing/admin/publish/", {}, format="json").status_code == 403
    assert limited_client.post("/api/v1/support/landing/admin/rollback/", {}, format="json").status_code == 403
    assert limited_client.get("/api/v1/support/landing/admin/messages/").status_code == 403

    # 3) Public endpoint works without auth and returns default config
    pub0 = anon.get("/api/v1/support/public/landing/")
    assert pub0.status_code == 200
    assert pub0.json()["data"]["config"]["brand"]["name_ar"] == "جيبلي"

    # 4) Reject dangerous javascript: URL in draft
    bad_url = admin_client.put(
        "/api/v1/support/landing/admin/config/",
        {"config": {"contact": {"map_url": "javascript:alert(1)"}}},
        format="json",
    )
    assert bad_url.status_code == 400

    # 5) Save draft v1 with real download link -> QR auto-generated, then publish
    draft1 = {
        "hero": {"title": "عنوان جيبلي الإصدار الأول"},
        "download_modal": {
            "customer_app": {
                "links": {
                    "apk": {"url": "https://jeebli.duckdns.org/downloads/customer.apk", "enabled": True}
                }
            }
        },
    }
    res_draft1 = admin_client.put("/api/v1/support/landing/admin/config/", {"config": draft1}, format="json")
    assert res_draft1.status_code == 200
    assert res_draft1.json()["data"]["draft"]["download_modal"]["customer_app"]["qr_svg_data_uri"].startswith(
        "data:image/svg+xml;base64,"
    )

    pub1_res = admin_client.post("/api/v1/support/landing/admin/publish/", {"note": "إطلاق أول"}, format="json")
    assert pub1_res.status_code == 200
    assert pub1_res.json()["data"]["version_number"] == 1

    # Public endpoint immediately reflects v1 (cache invalidated)
    pub_check1 = anon.get("/api/v1/support/public/landing/").json()["data"]
    assert pub_check1["config"]["hero"]["title"] == "عنوان جيبلي الإصدار الأول"
    assert pub_check1["config"]["download_modal"]["customer_app"]["qr_svg_data_uri"].startswith(
        "data:image/svg+xml;base64,"
    )

    # 6) Publish v2 with updated title, then rollback to v1
    draft2 = {"hero": {"title": "عنوان جيبلي الإصدار الثاني"}}
    admin_client.put("/api/v1/support/landing/admin/config/", {"config": draft2}, format="json")
    pub2_res = admin_client.post("/api/v1/support/landing/admin/publish/", {"note": "تعديل ثاني"}, format="json")
    assert pub2_res.status_code == 200
    assert pub2_res.json()["data"]["version_number"] == 2
    assert anon.get("/api/v1/support/public/landing/").json()["data"]["config"]["hero"]["title"] == "عنوان جيبلي الإصدار الثاني"

    rb_res = admin_client.post("/api/v1/support/landing/admin/rollback/", {}, format="json")
    assert rb_res.status_code == 200
    assert rb_res.json()["data"]["restored_from_version"] == 1
    assert anon.get("/api/v1/support/public/landing/").json()["data"]["config"]["hero"]["title"] == "عنوان جيبلي الإصدار الأول"

    # 7) Secure media upload: valid PNG compressed to WebP; executable rejected
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(255, 199, 0)).save(buf, format="PNG")
    good_img = SimpleUploadedFile("hero.png", buf.getvalue(), content_type="image/png")
    up_ok = admin_client.post("/api/v1/support/landing/admin/upload/", {"file": good_img}, format="multipart")
    assert up_ok.status_code == 200
    assert up_ok.json()["data"]["url"].endswith(".webp")

    bad_exe = SimpleUploadedFile("evil.exe", b"MZ\x90\x00notanimage", content_type="application/octet-stream")
    up_bad = admin_client.post("/api/v1/support/landing/admin/upload/", {"file": bad_exe}, format="multipart")
    assert up_bad.status_code == 400

    # 8) Public contact message submission + honeypot + admin status update
    honeypot_res = anon.post(
        "/api/v1/support/public/landing/contact/",
        {
            "full_name": "Bot",
            "contact_value": "bot@spam.test",
            "subject": "Spam",
            "message": "Spam message content here",
            "website": "http://spam.example",
        },
        format="json",
    )
    assert honeypot_res.status_code == 200
    assert LandingContactMessage.objects.count() == 0

    contact_res = anon.post(
        "/api/v1/support/public/landing/contact/",
        {
            "full_name": "أحمد علي",
            "contact_value": "ahmed@example.com",
            "subject": "استفسار شراكة مطعم",
            "message": "نرغب بالانضمام إلى منصة جيبلي كمطعم شريك في بغداد.",
        },
        format="json",
    )
    assert contact_res.status_code == 201
    msg_id = contact_res.json()["data"]["id"]

    msgs_list = admin_client.get("/api/v1/support/landing/admin/messages/").json()["data"]
    assert msgs_list["counts"]["new"] == 1
    assert msgs_list["items"][0]["id"] == msg_id

    patch_msg = admin_client.patch(
        f"/api/v1/support/landing/admin/messages/{msg_id}/",
        {"status": "REPLIED", "admin_note": "تم التواصل مع المطعم"},
        format="json",
    )
    assert patch_msg.status_code == 200
    assert patch_msg.json()["data"]["status"] == "REPLIED"
    assert AdminAuditLog.objects.filter(action="LANDING_PUBLISHED").exists()
    assert AdminAuditLog.objects.filter(action="LANDING_ROLLBACK").exists()
