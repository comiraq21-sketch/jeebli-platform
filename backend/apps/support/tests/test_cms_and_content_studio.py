"""Tests for Comprehensive CMS Studio: Banners upload, Pages versioning/seeding, Audience FAQs, Config & Bundle API."""

from datetime import timedelta

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_cms_banners_pages_faqs_config_and_public_bundle():
    admin = User.objects.create_user(phone="+9647703210001", full_name="مدير المحتوى", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647703210002", full_name="عميل")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    a_client = _client(admin)
    c_client = _client(customer)

    # 1. Overview & Config RBAC + Update
    assert c_client.get("/api/v1/support/cms/overview/").status_code == 403
    assert a_client.get("/api/v1/support/cms/overview/").status_code == 200
    assert a_client.get("/api/v1/support/cms/config/").status_code == 200

    cfg_put = a_client.put(
        "/api/v1/support/cms/config/",
        {
            "announcement": {
                "enabled": True,
                "message_ar": "توصيل مجاني اليوم في بغداد!",
                "tone": "PROMO",
                "maintenance_mode": False,
            },
            "brand_links": {
                "app_tagline_ar": "جيبلي الأسرع دائماً",
                "website_url": "https://jeebli.iq",
            },
        },
        format="json",
    )
    assert cfg_put.status_code == 200
    assert cfg_put.json()["data"]["announcement"]["enabled"] is True

    # 2. Seed Default Legal Pages (idempotent) + Version Increment on Patch
    seed1 = a_client.post("/api/v1/support/cms-pages/seed-defaults/", {}, format="json")
    assert seed1.status_code == 200
    assert seed1.json()["data"]["created_count"] == 6
    assert seed1.json()["data"]["total_pages"] == 6

    seed2 = a_client.post("/api/v1/support/cms-pages/seed-defaults/", {}, format="json")
    assert seed2.status_code == 200
    assert seed2.json()["data"]["created_count"] == 0

    upd_page = a_client.patch(
        "/api/v1/support/cms-pages/privacy-policy/",
        {"title_ar": "سياسة الخصوصية المحدثة"},
        format="json",
    )
    assert upd_page.status_code == 200
    assert upd_page.json()["data"]["version"] == 2

    # 3. Create Promotion Banner with multipart image upload
    now = timezone.now()
    fake_png = SimpleUploadedFile(
        "promo.png",
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde",
        content_type="image/png",
    )
    banner_res = a_client.post(
        "/api/v1/support/promotions/",
        {
            "title_ar": "خصم 25% للمناديب الجدد",
            "subtitle_ar": "عرض لفترة محدودة",
            "banner_image": fake_png,
            "placement": "HOME_SLIDER",
            "target_audience": "RIDER",
            "action_type": "SCREEN",
            "action_value": "/subscriptions",
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=7)).isoformat(),
            "is_active": "true",
        },
        format="multipart",
    )
    assert banner_res.status_code == 201
    b_data = banner_res.json()["data"]
    assert b_data["is_live_now"] is True
    assert "promo" in b_data["banner_display_url"]

    # 4. Audience-scoped FAQs
    assert (
        a_client.post(
            "/api/v1/support/faqs/",
            {
                "category_ar": "المناديب",
                "target_audience": "RIDER",
                "question_ar": "كيف أفعل باقة الاشتراك؟",
                "answer_ar": "تواصل عبر واتساب أو اطلب التفعيل من الإدارة.",
                "is_published": True,
            },
            format="json",
        ).status_code
        == 201
    )
    assert (
        a_client.post(
            "/api/v1/support/faqs/",
            {
                "category_ar": "العملاء",
                "target_audience": "CUSTOMER",
                "question_ar": "سؤال خاص بالعملاء فقط",
                "answer_ar": "إجابة للعملاء فقط.",
                "is_published": True,
            },
            format="json",
        ).status_code
        == 201
    )

    # 5. Public Content Bundle filtered by audience=RIDER
    bundle_res = APIClient().get("/api/v1/support/public/content-bundle/?audience=RIDER")
    assert bundle_res.status_code == 200
    bundle = bundle_res.json()["data"]
    assert bundle["announcement"]["enabled"] is True
    assert bundle["brand_links"]["website_url"] == "https://jeebli.iq"
    assert len(bundle["active_banners"]) == 1
    assert len(bundle["pages"]) == 6
    assert len(bundle["faqs"]) == 1
    assert bundle["faqs"][0]["target_audience"] == "RIDER"
