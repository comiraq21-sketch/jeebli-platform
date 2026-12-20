"""Comprehensive verification for Platform Owner protection, Rider App Settings API, TEST Data Seed/Purge, and Live Chat two-way messaging."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RoleCode, User, UserSession
from apps.accounts.services import ensure_role, issue_session_tokens
from apps.messaging.models import LiveChatMessage, LiveChatThread


def _auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_platform_owner_ironclad_invisibility_and_403_protection():
    # Primary Platform Owner
    owner = User.objects.create_superuser(
        phone="+9647844112111",
        password="OwnerPassword!123",
        full_name="JEEBLI Platform Owner",
        is_platform_owner=True,
    )
    owner.user_roles.get_or_create(role=ensure_role(RoleCode.ADMIN_SUPER))
    owner_session = UserSession.objects.create(
        user=owner,
        jti="owner-jti-001",
        device_id="owner-mac",
        device_platform="web",
        ip_address="198.51.100.1",
        expires_at=timezone.now() + timedelta(days=7),
    )

    # Second ADMIN_SUPER employee (NOT platform owner!)
    other_super = User.objects.create_user(
        phone="+9647000099001",
        password="OtherSuperPassword!123",
        full_name="مدير عام موظف",
        is_staff=True,
        is_superuser=False,
        is_platform_owner=False,
    )
    other_super.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    owner_client = _auth_client(owner)
    emp_client = _auth_client(other_super)

    # 1. Owner sees their own account in staff list
    owner_list = owner_client.get("/api/v1/accounts/admin/staff/")
    assert owner_list.status_code == 200
    owner_ids_visible = {u["id"] for u in owner_list.json()["data"]}
    assert str(owner.id) in owner_ids_visible
    assert str(other_super.id) in owner_ids_visible

    # 2. Employee with full ADMIN_SUPER permissions CANNOT see Owner in staff list, search, or global sessions
    emp_list = emp_client.get("/api/v1/accounts/admin/staff/")
    assert emp_list.status_code == 200
    emp_ids_visible = {u["id"] for u in emp_list.json()["data"]}
    assert str(owner.id) not in emp_ids_visible
    assert str(other_super.id) in emp_ids_visible

    emp_search = emp_client.get("/api/v1/accounts/admin/staff/?search=7844112111")
    assert emp_search.status_code == 200
    assert len(emp_search.json()["data"]) == 0

    emp_sessions = emp_client.get("/api/v1/accounts/admin/sessions/")
    assert emp_sessions.status_code == 200
    sess_user_ids = {s["user_id"] for s in emp_sessions.json()["data"]}
    assert str(owner.id) not in sess_user_ids

    # 3. Direct API attempts against Owner return 403 and log OWNER_ACCESS_ATTEMPT_BLOCKED invisibly
    assert emp_client.get(f"/api/v1/accounts/admin/staff/{owner.id}/").status_code == 403
    assert emp_client.patch(f"/api/v1/accounts/admin/staff/{owner.id}/", {"is_active": False}, format="json").status_code == 403
    assert emp_client.delete(f"/api/v1/accounts/admin/staff/{owner.id}/").status_code == 403
    assert emp_client.post(f"/api/v1/accounts/admin/staff/{owner.id}/reset-password/", {"new_password": "Hacked!12345"}, format="json").status_code == 403
    assert emp_client.post(f"/api/v1/accounts/admin/staff/{owner.id}/revoke-sessions/", {}, format="json").status_code == 403
    assert emp_client.get(f"/api/v1/accounts/admin/staff/{owner.id}/permissions/").status_code == 403
    assert emp_client.put(f"/api/v1/accounts/admin/staff/{owner.id}/permissions/", {"permission_codes": []}, format="json").status_code == 403
    assert emp_client.post(f"/api/v1/accounts/admin/sessions/{owner_session.id}/revoke/", {}, format="json").status_code == 403

    # Owner sees the blocked-access security audit alerts, employee does NOT
    assert AdminAuditLog.objects.filter(action="OWNER_ACCESS_ATTEMPT_BLOCKED").count() >= 5
    emp_audit = emp_client.get("/api/v1/accounts/admin/audit-logs/")
    assert emp_audit.status_code == 200
    emp_audit_actions = {l["action"] for l in emp_audit.json()["data"]}
    assert "OWNER_ACCESS_ATTEMPT_BLOCKED" not in emp_audit_actions


@pytest.mark.django_db
def test_rider_app_settings_live_sync_and_test_data_seed_chat_and_purge():
    owner = User.objects.create_superuser(
        phone="+9647844112999",
        password="OwnerPassword!123",
        full_name="Owner",
        is_platform_owner=True,
    )
    owner.user_roles.get_or_create(role=ensure_role(RoleCode.ADMIN_SUPER))
    client = _auth_client(owner)

    # 1. Update Rider App settings and verify live public endpoint reflects changes immediately
    upd = client.put(
        "/api/v1/support/rider-app/config/",
        {
            "config": {
                "offers_timeouts": {"offer_accept_timeout_sec": 60, "offer_radius_km": 12},
                "cash_settlement": {"rider_cash_limit_iqd": 200000},
                "version_maintenance": {"min_android_version": "1.2.0"},
            }
        },
        format="json",
    )
    assert upd.status_code == 200

    anon = APIClient()
    pub = anon.get("/api/v1/support/public/rider-app-config/")
    assert pub.status_code == 200
    pdata = pub.json()["data"]
    assert pdata["offers_timeouts"]["offer_accept_timeout_sec"] == 60
    assert pdata["cash_settlement"]["rider_cash_limit_iqd"] == 200000
    assert pdata["version_maintenance"]["min_android_version"] == "1.2.0"

    # 2. Seed TEST platform data including Live Chat threads
    seed_res = client.post("/api/v1/support/test-data/seed/", {}, format="json")
    assert seed_res.status_code == 201
    counts = seed_res.json()["data"]["counts"]
    assert counts["customers"] == 10
    assert counts["riders"] == 8
    assert counts["merchants"] == 8
    assert counts["orders"] == 8
    assert counts["staff"] == 6
    assert counts["chat_threads"] == 3
    assert counts["zones"] == 3

    # Verify TEST zones appear in Pricing & Zones API
    zones_res = client.get("/api/v1/dispatch/admin/pricing-and-zones/")
    assert zones_res.status_code == 200
    zone_ids = {z["id"] for z in zones_res.json()["data"]["zones"]}
    assert "test-zone-karada" in zone_ids and "test-zone-mansour" in zone_ids

    # 3. Verify two-way Live Chat messaging on a TEST thread
    thread = LiveChatThread.objects.filter(subject__startswith="[TEST]").first()
    assert thread is not None
    assert thread.messages.count() >= 3

    send_res = client.post(
        f"/api/v1/messaging/live-chat/threads/{thread.id}/messages/",
        {"body": "رد تجريبي من لوحة الإدارة لتأكيد عمل مركز الدردشة"},
        format="json",
    )
    assert send_res.status_code in {200, 201}
    assert LiveChatMessage.objects.filter(
        thread=thread, body__contains="رد تجريبي من لوحة الإدارة"
    ).exists()

    # Verify two-way reply from the TEST participant back to Admin!
    participant_client = _auth_client(thread.user)
    reply_res = participant_client.post(
        f"/api/v1/messaging/live-chat/threads/{thread.id}/messages/",
        {"body": "رد متبادل من الحساب التجريبي لتأكيد الاستلام"},
        format="json",
    )
    assert reply_res.status_code in {200, 201}
    assert LiveChatMessage.objects.filter(
        thread=thread, body__contains="رد متبادل من الحساب التجريبي"
    ).exists()

    # 4. Safe purge removes ALL TEST data without touching Owner
    purge_res = client.post("/api/v1/support/test-data/purge/", {}, format="json")
    assert purge_res.status_code == 200
    assert User.objects.filter(id=owner.id, is_platform_owner=True).exists()
    assert LiveChatThread.objects.filter(subject__startswith="[TEST]").count() == 0
    assert User.objects.filter(email__iendswith="@example.invalid").count() == 0


@pytest.mark.django_db
def test_customer_password_reset_rbac_reauth_pagination_all_and_phone_masking():
    from apps.accounts.rbac import mask_phone_for_viewer
    from apps.accounts.services import ensure_role_profile

    owner = User.objects.create_superuser(
        phone="+9647844112888",
        password="OwnerPassword!123",
        full_name="Owner",
        is_platform_owner=True,
    )
    owner.user_roles.get_or_create(role=ensure_role(RoleCode.ADMIN_SUPER))

    support_emp = User.objects.create_user(
        phone="+9647000088001",
        password="SupportPassword!123",
        full_name="موظف دعم",
        is_staff=True,
    )
    support_emp.user_roles.get_or_create(role=ensure_role(RoleCode.ADMIN_SUPPORT))

    test_cust = User.objects.create_user(
        phone="+9647000088002",
        password="OldCustomerPass!123",
        full_name="TEST - عميل لإعادة التعيين",
        email="test.reset@example.invalid",
    )
    ensure_role_profile(test_cust, RoleCode.CUSTOMER)

    owner_client = _auth_client(owner)
    support_client = _auth_client(support_emp)

    # 1. Phone masking: Default masked for ALL viewers in directory/detail; full phone only on explicit audited reveal
    assert "•••••" in mask_phone_for_viewer("+9647844112111", owner)
    assert mask_phone_for_viewer("+9647844112111", owner, default_masked=False) == "+9647844112111"
    assert "•••••" in mask_phone_for_viewer("+9647844112111", support_emp)

    # 2. Unauthorized staff gets 403 on customer password reset
    assert support_client.post(
        f"/api/v1/accounts/admin/customers/{test_cust.id}/reset-password/",
        {"admin_password": "SupportPassword!123"},
        format="json",
    ).status_code == 403

    # 3. Wrong admin password rejected with 400
    assert owner_client.post(
        f"/api/v1/accounts/admin/customers/{test_cust.id}/reset-password/",
        {"admin_password": "WrongPassword!"},
        format="json",
    ).status_code == 400

    # 4. Valid re-auth resets customer password, revokes sessions, logs audit, returns one-time temp password
    ok_res = owner_client.post(
        f"/api/v1/accounts/admin/customers/{test_cust.id}/reset-password/",
        {"admin_password": "OwnerPassword!123"},
        format="json",
    )
    assert ok_res.status_code == 200
    rdata = ok_res.json()["data"]
    assert rdata["reset"] is True
    assert len(rdata["temporary_password"]) >= 10
    test_cust.refresh_from_db()
    assert test_cust.check_password(rdata["temporary_password"])
    assert AdminAuditLog.objects.filter(action="CUSTOMER_PASSWORD_RESET", entity_id=str(test_cust.id)).exists()

    # 5. Pagination 'all' mode works cleanly with safe 500 cap
    all_res = owner_client.get("/api/v1/accounts/admin/customers/?page_size=all")
    assert all_res.status_code == 200
    pag = all_res.json()["meta"]["pagination"]
    assert pag["is_all_mode"] is True
    assert pag["page_size"] == 500

    # 6. Server-side API phone masking across Customers list, Customer detail & Staff list
    from apps.accounts.models import Permission, UserPermissionOverride
    from apps.accounts.rbac import ensure_default_rbac

    ensure_default_rbac()
    restricted_super = User.objects.create_user(
        phone="+9647000088009",
        password="SuperPassword!123",
        full_name="TEST - مدير عام بدون رؤية الهاتف",
        is_staff=True,
        is_superuser=False,
        is_platform_owner=False,
    )
    restricted_super.user_roles.get_or_create(role=ensure_role(RoleCode.ADMIN_SUPER))
    view_phone_perm = Permission.objects.get(code="customers.view_phone")
    UserPermissionOverride.objects.create(user=restricted_super, permission=view_phone_perm, is_granted=False)
    restricted_client = _auth_client(restricted_super)

    # Customers list & detail return masked phone from API for restricted ADMIN_SUPER
    cust_list = restricted_client.get("/api/v1/accounts/admin/customers/")
    assert cust_list.status_code == 200
    matched = [c for c in cust_list.json()["data"] if c["id"] == str(test_cust.id)]
    assert matched and "•••••" in matched[0]["phone"]

    cust_detail = restricted_client.get(f"/api/v1/accounts/admin/customers/{test_cust.id}/")
    assert cust_detail.status_code == 200
    assert "•••••" in cust_detail.json()["data"]["phone"]

    # Staff list masks other staff phones for restricted ADMIN_SUPER & hides Platform Owner
    staff_list = restricted_client.get("/api/v1/accounts/admin/staff/")
    assert staff_list.status_code == 200
    staff_rows = staff_list.json()["data"]
    assert all(s["id"] != str(owner.id) for s in staff_rows)
    sup_row = [s for s in staff_rows if s["id"] == str(support_emp.id)]
    assert sup_row and "•••••" in sup_row[0]["phone"]

    # Owner ALSO receives masked phone by default in detail API, and reveals intentionally with audit log!
    owner_detail = owner_client.get(f"/api/v1/accounts/admin/customers/{test_cust.id}/")
    assert owner_detail.status_code == 200
    assert "•••••" in owner_detail.json()["data"]["phone"]
    assert owner_detail.json()["data"]["push_devices_count"] == 0
    assert owner_detail.json()["data"]["push_status"] == "NO_DEVICE"

    # Restricted ADMIN_SUPER without customers.view_phone gets 403 on audited phone reveal
    assert restricted_client.post(
        f"/api/v1/accounts/admin/users/{test_cust.id}/reveal-phone/", {}, format="json"
    ).status_code == 403

    # Authorized Owner gets full phone via audited reveal AND records PHONE_REVEALED in audit log
    reveal_res = owner_client.post(
        f"/api/v1/accounts/admin/users/{test_cust.id}/reveal-phone/", {}, format="json"
    )
    assert reveal_res.status_code == 200
    assert reveal_res.json()["data"]["phone"] == "+9647000088002"
    assert AdminAuditLog.objects.filter(action="PHONE_REVEALED", entity_id=str(test_cust.id)).exists()

    # 7. Unified Push status: registering a DeviceToken updates customer push_devices_count & push_status
    from apps.notifications.models import DeviceToken

    DeviceToken.objects.create(
        user=test_cust,
        role=DeviceToken.Role.CUSTOMER,
        platform=DeviceToken.Platform.ANDROID,
        token="test-fcm-token-001",
        is_active=True,
    )
    owner_detail_2 = owner_client.get(f"/api/v1/accounts/admin/customers/{test_cust.id}/")
    assert owner_detail_2.status_code == 200
    assert owner_detail_2.json()["data"]["push_devices_count"] == 1
    assert owner_detail_2.json()["data"]["push_status"] in {"READY", "NEEDS_ACTION"}

    # 8. TEST session revoke & TEST direct IN_APP notification
    test_sess = UserSession.objects.create(
        user=test_cust,
        jti="test-cust-jti-001",
        device_id="test-phone",
        device_platform="android",
        ip_address="198.51.100.9",
        expires_at=timezone.now() + timedelta(days=2),
    )
    revoke_res = owner_client.post(f"/api/v1/accounts/admin/sessions/{test_sess.id}/revoke/", {}, format="json")
    assert revoke_res.status_code == 200
    test_sess.refresh_from_db()
    assert test_sess.revoked_at is not None

    notify_res = owner_client.post(
        f"/api/v1/accounts/admin/customers/{test_cust.id}/send-notification/",
        {"channel": "IN_APP", "title_ar": "TEST إشعار تجريبي", "body_ar": "اختبار إشعار داخل التطبيق فقط"},
        format="json",
    )
    assert notify_res.status_code == 201

    # 9. Verify email masking in Customer detail & Audit Log JSON
    assert "•••@" in (owner_detail.json()["data"]["email"] or "")
    audit_res = owner_client.get("/api/v1/accounts/admin/audit-logs/")
    assert audit_res.status_code == 200
    audit_text = str(audit_res.json())
    assert "+9647000088002" not in audit_text
    assert "test.reset@example.invalid" not in audit_text

    # 10. Maintenance Mode toggle ON & OFF while Admin Dashboard remains 200 OK
    maint_on = owner_client.put(
        "/api/v1/support/maintenance/admin/",
        {"is_enabled": True, "title_ar": "TEST صيانة", "message_ar": "اختبار وضع الصيانة الآمن"},
        format="json",
    )
    assert maint_on.status_code == 200
    assert owner_client.get("/api/v1/accounts/admin/customers/").status_code == 200
    maint_off = owner_client.put(
        "/api/v1/support/maintenance/admin/",
        {"is_enabled": False},
        format="json",
    )
    assert maint_off.status_code == 200
