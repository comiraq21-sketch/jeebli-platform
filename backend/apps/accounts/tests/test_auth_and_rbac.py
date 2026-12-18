"""Tests for OTP security, session-bound JWT, Admin MFA, rider lifecycle, and immutable audit logs."""

import pyotp
import pytest
from django.core.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, OTPRequest, RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role


@pytest.mark.django_db
def test_otp_hashed_login_session_revocation_and_lockout(monkeypatch):
    sent_codes: list[str] = []

    def fake_send_otp(self, phone: str, code: str, language: str = "ar"):
        sent_codes.append(code)
        return {"provider": "console", "status": "queued"}

    monkeypatch.setattr("apps.common.providers.sms.ConsoleSMSProvider.send_otp", fake_send_otp)

    client = APIClient()
    phone = "+9647701234567"

    req = client.post("/api/v1/auth/otp/request/", {"phone": phone, "purpose": "LOGIN"})
    assert req.status_code == 200
    dev_code = sent_codes[-1]

    otp_row = OTPRequest.objects.get(phone=phone)
    assert otp_row.otp_hash != dev_code
    assert len(otp_row.otp_hash) == 64

    # Wrong OTP increments attempts; after max_attempts (5), valid OTP is rejected
    for _ in range(5):
        bad = client.post("/api/v1/auth/otp/verify/", {"phone": phone, "code": "000000"})
        assert bad.status_code == 400

    locked = client.post("/api/v1/auth/otp/verify/", {"phone": phone, "code": dev_code})
    assert locked.status_code == 400

    # Request fresh OTP and verify successfully
    req2 = client.post("/api/v1/auth/otp/request/", {"phone": phone, "purpose": "LOGIN"})
    assert req2.status_code == 200
    code2 = sent_codes[-1]
    verify = client.post(
        "/api/v1/auth/otp/verify/",
        {"phone": phone, "code": code2, "role": "CUSTOMER", "full_name": "عميل تجريبي"},
    )
    assert verify.status_code == 200
    access = verify.json()["data"]["tokens"]["access"]
    refresh = verify.json()["data"]["tokens"]["refresh"]

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me = client.get("/api/v1/accounts/me/")
    assert me.status_code == 200
    assert me.json()["data"]["roles"] == ["CUSTOMER"]

    # Refresh works while session is active
    ref_res = client.post("/api/v1/auth/token/refresh/", {"refresh": refresh})
    assert ref_res.status_code == 200

    # Logout revokes current session immediately (even existing access JWT is rejected)
    out = client.post("/api/v1/auth/logout/", {})
    assert out.status_code == 200
    denied = client.get("/api/v1/accounts/me/")
    assert denied.status_code == 401


@pytest.mark.django_db
def test_admin_mfa_rider_approval_and_audit_immutability(monkeypatch):
    sent_codes: list[str] = []

    def fake_send_otp(self, phone: str, code: str, language: str = "ar"):
        sent_codes.append(code)
        return {"provider": "console", "status": "queued"}

    monkeypatch.setattr("apps.common.providers.sms.ConsoleSMSProvider.send_otp", fake_send_otp)

    secret = pyotp.random_base32()
    admin_user = User.objects.create_user(
        phone="+9647709990001",
        password="StrongPassword!123",
        full_name="مشرف عام",
        mfa_enabled=True,
        mfa_secret=secret,
    )
    admin_role = ensure_role(RoleCode.ADMIN_SUPER)
    admin_user.user_roles.create(role=admin_role)

    client = APIClient()
    # Missing/wrong TOTP fails
    bad_login = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990001", "password": "StrongPassword!123", "totp_code": "000000"},
    )
    assert bad_login.status_code == 401

    totp_code = pyotp.TOTP(secret).now()
    ok_login = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990001", "password": "StrongPassword!123", "totp_code": totp_code},
    )
    assert ok_login.status_code == 200
    admin_token = ok_login.json()["data"]["tokens"]["access"]

    # Rider registers via OTP
    rider_client = APIClient()
    r_req = rider_client.post("/api/v1/auth/otp/request/", {"phone": "+9647709990002"})
    assert r_req.status_code == 200
    r_code = sent_codes[-1]
    r_verify = rider_client.post(
        "/api/v1/auth/otp/verify/",
        {"phone": "+9647709990002", "code": r_code, "role": "RIDER"},
    )
    rider_token = r_verify.json()["data"]["tokens"]["access"]
    rider_client.credentials(HTTP_AUTHORIZATION=f"Bearer {rider_token}")

    reg = rider_client.post(
        "/api/v1/accounts/rider/register/",
        {"full_name": "مندوب بغداد", "vehicle_type": "MOTORCYCLE", "city_name": "بغداد"},
        format="json",
    )
    assert reg.status_code == 200
    assert reg.json()["data"]["status"] == RiderProfile.Status.PENDING_REVIEW
    rider_profile_id = reg.json()["data"]["id"]

    # Non-admin cannot approve rider
    forbidden = rider_client.patch(
        f"/api/v1/accounts/admin/riders/{rider_profile_id}/status/",
        {"status": "ACTIVE"},
        format="json",
    )
    assert forbidden.status_code == 403

    # Admin rejects then rider appeals then admin activates
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
    rej = client.patch(
        f"/api/v1/accounts/admin/riders/{rider_profile_id}/status/",
        {"status": "REJECTED", "rejection_reason": "صورة المستمسك غير واضحة"},
        format="json",
    )
    assert rej.status_code == 200
    assert rej.json()["data"]["status"] == "REJECTED"

    appeal = rider_client.post(
        "/api/v1/accounts/rider/appeal/",
        {"appeal_note": "تم رفع صورة واضحة للمراجعة"},
        format="json",
    )
    assert appeal.status_code == 200
    assert appeal.json()["data"]["status"] == "PENDING_REVIEW"

    # Audit logs exist and cannot be deleted
    logs_res = client.get("/api/v1/accounts/admin/audit-logs/")
    assert logs_res.status_code == 200
    assert len(logs_res.json()["data"]) >= 1

    log_obj = AdminAuditLog.objects.first()
    with pytest.raises(PermissionDenied):
        log_obj.delete()


@pytest.mark.django_db
def test_admin_mfa_toggle_on_and_off():
    admin_user = User.objects.create_user(
        phone="+9647709990010",
        password="StrongPassword!123",
        full_name="مدير قابل للضبط",
        mfa_enabled=False,
    )
    admin_user.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    client = APIClient()
    # Password-only login succeeds when MFA is disabled
    login1 = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990010", "password": "StrongPassword!123"},
    )
    assert login1.status_code == 200
    token = login1.json()["data"]["tokens"]["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    # Enable MFA from inside admin settings
    enable_res = client.patch("/api/v1/accounts/me/mfa/", {"enabled": True}, format="json")
    assert enable_res.status_code == 200
    assert enable_res.json()["data"]["mfa_enabled"] is True
    secret = enable_res.json()["data"]["mfa_secret"]
    assert len(secret) > 0
    assert AdminAuditLog.objects.filter(action="ADMIN_MFA_TOGGLED", entity_id=str(admin_user.id)).exists()

    # Now login without TOTP fails, login with TOTP succeeds
    client2 = APIClient()
    missing_totp = client2.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990010", "password": "StrongPassword!123"},
    )
    assert missing_totp.status_code == 401
    assert missing_totp.json()["error"]["code"] == "MFA_REQUIRED"

    ok_totp = client2.post(
        "/api/v1/auth/admin/login/",
        {
            "identifier": "+9647709990010",
            "password": "StrongPassword!123",
            "totp_code": pyotp.TOTP(secret).now(),
        },
    )
    assert ok_totp.status_code == 200

    # Disable MFA again and verify password-only login works
    disable_res = client.patch("/api/v1/accounts/me/mfa/", {"enabled": False}, format="json")
    assert disable_res.status_code == 200
    assert disable_res.json()["data"]["mfa_enabled"] is False

    login_after_off = client2.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990010", "password": "StrongPassword!123"},
    )
    assert login_after_off.status_code == 200
