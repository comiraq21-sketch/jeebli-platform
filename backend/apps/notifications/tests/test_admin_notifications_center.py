"""Tests for Admin Notification Studio: stats, smart audience segmentation, campaigns, logs & settings."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.notifications.models import Notification, NotificationCampaign, NotificationTemplate


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_admin_notification_studio_lifecycle():
    admin = User.objects.create_user(phone="+9647707770001", full_name="مدير", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    a_client = auth_client(admin)

    cust = User.objects.create_user(phone="+9647707770002", full_name="زبون بغداد")
    ensure_role_profile(cust, RoleCode.CUSTOMER)
    cust.customer_profile.city_name = "بغداد"
    cust.customer_profile.loyalty_tier = "VIP"
    cust.customer_profile.save()

    rider_online = User.objects.create_user(phone="+9647707770003", full_name="مندوب متصل")
    ensure_role_profile(rider_online, RoleCode.RIDER)
    rider_online.rider_profile.status = RiderProfile.Status.ACTIVE
    rider_online.rider_profile.is_online = True
    rider_online.rider_profile.city_name = "البصرة"
    rider_online.rider_profile.save()

    rider_offline = User.objects.create_user(phone="+9647707770004", full_name="مندوب غير متصل")
    ensure_role_profile(rider_offline, RoleCode.RIDER)
    rider_offline.rider_profile.status = RiderProfile.Status.ACTIVE
    rider_offline.rider_profile.is_online = False
    rider_offline.rider_profile.city_name = "بغداد"
    rider_offline.rider_profile.save()

    # 1. Audience targeting: ONLINE_RIDER sends only to online rider
    bc_online = a_client.post(
        "/api/v1/notifications/items/broadcast/",
        {
            "audience_segment": "ONLINE_RIDER",
            "channel": "PUSH",
            "priority": "URGENT",
            "action_url": "/orders",
            "title_ar": "ذروة طلبات الآن",
            "body_ar": "مكافأة إضافية للمندوبين المتصلين",
        },
        format="json",
    )
    assert bc_online.status_code == 201
    assert bc_online.json()["data"]["sent_count"] == 1
    camp_id = bc_online.json()["data"]["campaign_id"]

    # 2. Direct user targeting + city filter test
    bc_direct = a_client.post(
        "/api/v1/notifications/items/broadcast/",
        {
            "audience_segment": "DIRECT_USERS",
            "user_ids": [str(cust.id), str(rider_offline.id)],
            "channel": "IN_APP",
            "priority": "HIGH",
            "title_ar": "تنبيه خاص",
            "body_ar": "رسالة موجهة لمستخدمين محددين",
        },
        format="json",
    )
    assert bc_direct.status_code == 201
    assert bc_direct.json()["data"]["sent_count"] == 2

    # 3. Stats, Campaigns list & Resend, Recipients search
    stats_res = a_client.get("/api/v1/notifications/admin/stats/")
    assert stats_res.status_code == 200
    assert stats_res.json()["data"]["total_notifications"] == 3
    assert stats_res.json()["data"]["audience_counts"]["ONLINE_RIDER"] == 1
    assert stats_res.json()["data"]["audience_counts"]["VIP_CUSTOMER"] == 1

    camps_res = a_client.get("/api/v1/notifications/admin/campaigns/")
    assert camps_res.status_code == 200
    assert len(camps_res.json()["data"]) == 2

    resend_res = a_client.post(f"/api/v1/notifications/admin/campaigns/{camp_id}/resend/")
    assert resend_res.status_code == 201
    assert resend_res.json()["data"]["sent_count"] == 1
    assert NotificationCampaign.objects.count() == 3

    rec_res = a_client.get("/api/v1/notifications/admin/recipients/?search=مندوب")
    assert rec_res.status_code == 200
    assert len(rec_res.json()["data"]) == 2

    # 4. Retry failed, Mark all read, Export CSV & Delete
    n_fail = Notification.objects.first()
    n_fail.status = Notification.Status.FAILED
    n_fail.save(update_fields=["status"])
    retry_res = a_client.post(f"/api/v1/notifications/admin/items/{n_fail.id}/retry/")
    assert retry_res.status_code == 200
    assert retry_res.json()["data"]["status"] == "SENT"

    mark_all = a_client.post("/api/v1/notifications/admin/items/mark-all-read/")
    assert mark_all.status_code == 200
    assert mark_all.json()["data"]["marked_count"] >= 1

    csv_res = a_client.get("/api/v1/notifications/admin/items/export/")
    assert csv_res.status_code == 200
    assert "ذروة طلبات الآن" in csv_res.content.decode("utf-8-sig")

    del_res = a_client.delete(f"/api/v1/notifications/admin/items/{n_fail.id}/")
    assert del_res.status_code == 200

    # 5. Template CRUD & Settings GET/PUT
    tpl = a_client.post(
        "/api/v1/notifications/templates/",
        {
            "code": "VIP_WELCOME",
            "event_type": "VIP_PROMO",
            "channel": "PUSH",
            "title_ar": "مرحباً بك في VIP",
            "body_ar": "استمتع بتوصيل مجاني",
        },
        format="json",
    )
    assert tpl.status_code == 201
    tpl_id = tpl.json()["data"]["id"]
    assert a_client.patch(f"/api/v1/notifications/templates/{tpl_id}/", {"is_active": False}, format="json").status_code == 200
    assert a_client.delete(f"/api/v1/notifications/templates/{tpl_id}/").status_code == 204

    cfg_put = a_client.put(
        "/api/v1/notifications/admin/settings/",
        {"sms_sender_id": "JEEBLI_IQ", "quiet_hours_enabled": True},
        format="json",
    )
    assert cfg_put.status_code == 200
    assert cfg_put.json()["data"]["sms_sender_id"] == "JEEBLI_IQ"
    assert cfg_put.json()["data"]["quiet_hours_enabled"] is True
