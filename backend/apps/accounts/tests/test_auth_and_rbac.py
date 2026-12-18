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

    # 1. GET /accounts/me/mfa/ NEVER returns mfa_secret
    get_res = client.get("/api/v1/accounts/me/mfa/")
    assert get_res.status_code == 200
    assert "mfa_secret" not in get_res.json()["data"]

    # 2. Start rotation rejects wrong password
    bad_start = client.post(
        "/api/v1/accounts/me/mfa/",
        {"action": "start_rotation", "current_password": "WrongPassword!"},
        format="json",
    )
    assert bad_start.status_code == 400

    # 3. Valid password starts rotation and returns one-time QR + secret without mutating DB yet
    start_res = client.post(
        "/api/v1/accounts/me/mfa/",
        {"action": "start_rotation", "current_password": "StrongPassword!123"},
        format="json",
    )
    assert start_res.status_code == 200
    secret = start_res.json()["data"]["totp_secret"]
    assert len(secret) > 0
    assert start_res.json()["data"]["qr_svg_data_uri"].startswith("data:image/svg+xml")

    # 4. Confirm rotation with valid new TOTP enables MFA and NEVER returns secret again
    confirm_res = client.post(
        "/api/v1/accounts/me/mfa/",
        {"action": "confirm_rotation", "new_totp_code": pyotp.TOTP(secret).now()},
        format="json",
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["data"]["mfa_enabled"] is True
    assert "mfa_secret" not in confirm_res.json()["data"]
    assert AdminAuditLog.objects.filter(action="ADMIN_MFA_ROTATED", entity_id=str(admin_user.id)).exists()

    # Subsequent GET still NEVER leaks mfa_secret
    get_after = client.get("/api/v1/accounts/me/mfa/")
    assert get_after.status_code == 200
    assert get_after.json()["data"]["mfa_enabled"] is True
    assert "mfa_secret" not in get_after.json()["data"]

    # Non-admin user gets 403
    from apps.accounts.services import ensure_role_profile, issue_session_tokens

    cust = User.objects.create_user(phone="+9647709990011", password="CustomerPass!123")
    ensure_role_profile(cust, RoleCode.CUSTOMER)
    cust_tokens = issue_session_tokens(cust)
    cust_client = APIClient()
    cust_client.credentials(HTTP_AUTHORIZATION=f"Bearer {cust_tokens['access']}")
    assert cust_client.get("/api/v1/accounts/me/mfa/").status_code == 403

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

    # Disable MFA again (when ADMIN_MFA_REQUIRED=False in test) and verify password-only login works
    disable_res = client.patch("/api/v1/accounts/me/mfa/", {"enabled": False}, format="json")
    assert disable_res.status_code == 200
    assert disable_res.json()["data"]["mfa_enabled"] is False
    assert "mfa_secret" not in disable_res.json()["data"]

    login_after_off = client2.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990010", "password": "StrongPassword!123"},
    )
    assert login_after_off.status_code == 200


@pytest.mark.django_db
def test_admin_first_login_mfa_enrollment_and_confirmation(settings):
    """Verify full first-login MFA QR setup, confirmation, and subsequent TOTP-only login."""
    from django.core.cache import cache

    cache.clear()
    settings.ADMIN_MFA_REQUIRED = True

    admin_user = User.objects.create_superuser(
        phone="+9647709990055",
        password="VeryStrongAdminPass!2026",
        full_name="مدير الإنتاج الأول",
        mfa_enabled=False,
        mfa_secret="",
    )
    client = APIClient()

    # 1) Wrong password MUST NOT expose QR or secret
    wrong_pw = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990055", "password": "WrongPassword!999"},
    )
    assert wrong_pw.status_code == 401
    assert "qr_svg_data_uri" not in str(wrong_pw.json())
    assert "totp_secret" not in str(wrong_pw.json())
    assert "mfa_setup_required" not in str(wrong_pw.json())

    # 2) Correct password before MFA confirmation returns QR + manual secret, NO tokens, mfa_enabled stays False
    setup_res = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990055", "password": "VeryStrongAdminPass!2026"},
    )
    assert setup_res.status_code == 200
    setup_data = setup_res.json()["data"]
    assert setup_data["mfa_setup_required"] is True
    assert setup_data["qr_svg_data_uri"].startswith("data:image/svg+xml;base64,")
    assert len(setup_data["totp_secret"]) >= 16
    assert "tokens" not in setup_data
    admin_user.refresh_from_db()
    assert admin_user.mfa_enabled is False

    # 3) Wrong TOTP code during activation is rejected and keeps mfa_enabled=False
    bad_totp = client.post(
        "/api/v1/auth/admin/login/",
        {
            "identifier": "+9647709990055",
            "password": "VeryStrongAdminPass!2026",
            "totp_code": "000000",
        },
    )
    assert bad_totp.status_code == 401
    admin_user.refresh_from_db()
    assert admin_user.mfa_enabled is False

    # 4) Valid TOTP code confirms MFA permanently and completes login with JWT tokens
    valid_code = pyotp.TOTP(setup_data["totp_secret"]).now()
    confirm_res = client.post(
        "/api/v1/auth/admin/login/",
        {
            "identifier": "+9647709990055",
            "password": "VeryStrongAdminPass!2026",
            "totp_code": valid_code,
        },
    )
    assert confirm_res.status_code == 200
    confirm_data = confirm_res.json()["data"]
    assert "tokens" in confirm_data and confirm_data["tokens"]["access"]
    assert "totp_secret" not in confirm_data
    assert "qr_svg_data_uri" not in confirm_data
    admin_user.refresh_from_db()
    assert admin_user.mfa_enabled is True
    assert AdminAuditLog.objects.filter(action="ADMIN_MFA_CONFIRMED", entity_id=str(admin_user.id)).exists()

    # 5) Subsequent login asks for TOTP code ONLY and NEVER exposes secret or QR again
    next_login_no_code = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": "+9647709990055", "password": "VeryStrongAdminPass!2026"},
    )
    assert next_login_no_code.status_code == 401
    assert next_login_no_code.json()["error"]["code"] == "MFA_REQUIRED"
    assert "qr_svg_data_uri" not in str(next_login_no_code.json())
    assert "totp_secret" not in str(next_login_no_code.json())

    next_login_ok = client.post(
        "/api/v1/auth/admin/login/",
        {
            "identifier": "+9647709990055",
            "password": "VeryStrongAdminPass!2026",
            "totp_code": pyotp.TOTP(setup_data["totp_secret"]).now(),
        },
    )
    assert next_login_ok.status_code == 200
    assert next_login_ok.json()["data"]["tokens"]["access"]
