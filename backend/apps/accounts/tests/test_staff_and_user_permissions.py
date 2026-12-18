"""Tests for Staff Management, Granular User Permissions Overrides, Role RBAC Matrix, Sessions & Audit Export."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_staff_crud_user_permissions_roles_sessions_and_audit_export():
    admin = User.objects.create_user(phone="+9647704440001", full_name="المدير العام", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647704440002", full_name="زبون")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    a_client = _client(admin)
    c_client = _client(customer)

    # 1. RBAC blocks non-admin
    assert c_client.get("/api/v1/accounts/admin/staff/stats/").status_code == 403
    assert c_client.get("/api/v1/accounts/admin/staff/").status_code == 403

    # 2. Stats & Create Finance Staff User
    assert a_client.get("/api/v1/accounts/admin/staff/stats/").status_code == 200

    create_res = a_client.post(
        "/api/v1/accounts/admin/staff/",
        {
            "full_name": "زهراء المحاسبة",
            "phone": "+9647704440010",
            "email": "finance@jeebli.iq",
            "password": "StrongPass123!",
            "roles": ["ADMIN_FINANCE"],
        },
        format="json",
    )
    assert create_res.status_code == 201
    staff_id = create_res.json()["data"]["id"]
    staff_user = User.objects.get(id=staff_id)
    assert staff_user.is_staff is True

    # Verify baseline permissions via /accounts/me/
    s_client = _client(staff_user)
    me_res = s_client.get("/api/v1/accounts/me/")
    assert me_res.status_code == 200
    me_perms = me_res.json()["data"]["permissions"]
    assert "wallets.view" in me_perms
    assert "reports.expenses" in me_perms
    assert "cms.view" not in me_perms

    # 3. Per-user permission override: grant cms.view & revoke reports.expenses
    get_perms = a_client.get(f"/api/v1/accounts/admin/staff/{staff_id}/permissions/")
    assert get_perms.status_code == 200
    assert len(get_perms.json()["data"]["catalog"]) >= 10

    custom_codes = [c for c in me_perms if c != "reports.expenses"] + ["cms.view"]
    put_perms = a_client.put(
        f"/api/v1/accounts/admin/staff/{staff_id}/permissions/",
        {"permission_codes": custom_codes},
        format="json",
    )
    assert put_perms.status_code == 200
    eff = put_perms.json()["data"]["effective_permissions"]
    assert "cms.view" in eff
    assert "reports.expenses" not in eff

    # Confirm /accounts/me/ reflects customized overrides live
    me_res2 = s_client.get("/api/v1/accounts/me/")
    assert "cms.view" in me_res2.json()["data"]["permissions"]
    assert "reports.expenses" not in me_res2.json()["data"]["permissions"]

    # Reset to role defaults restores baseline
    rst_perms = a_client.put(
        f"/api/v1/accounts/admin/staff/{staff_id}/permissions/",
        {"reset_to_role_defaults": True},
        format="json",
    )
    assert rst_perms.status_code == 200
    assert "cms.view" not in rst_perms.json()["data"]["effective_permissions"]
    assert "reports.expenses" in rst_perms.json()["data"]["effective_permissions"]

    # 4. Role RBAC Matrix Update
    role_mat = a_client.get("/api/v1/accounts/admin/roles/permissions/")
    assert role_mat.status_code == 200
    upd_role = a_client.put(
        "/api/v1/accounts/admin/roles/permissions/",
        {"role_code": "ADMIN_SUPPORT", "permission_codes": ["dashboard.view", "support.view", "support.manage"]},
        format="json",
    )
    assert upd_role.status_code == 200
    sup_role = [r for r in upd_role.json()["data"]["roles"] if r["code"] == "ADMIN_SUPPORT"][0]
    assert set(sup_role["permission_codes"]) == {"dashboard.view", "support.view", "support.manage"}

    # 5. Reset Password, Global Sessions List & Revoke, Audit Logs Export, and Safe Delete
    pwd_res = a_client.post(
        f"/api/v1/accounts/admin/staff/{staff_id}/reset-password/",
        {"new_password": "NewStrongPass456!", "revoke_sessions": True},
        format="json",
    )
    assert pwd_res.status_code == 200
    assert pwd_res.json()["data"]["revoked_sessions"] >= 1

    # Admin global sessions & audit export
    sess_res = a_client.get("/api/v1/accounts/admin/sessions/")
    assert sess_res.status_code == 200
    assert len(sess_res.json()["data"]) >= 1

    csv_res = a_client.get("/api/v1/accounts/admin/audit-logs/export/")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]

    # Cannot delete self
    assert a_client.delete(f"/api/v1/accounts/admin/staff/{admin.id}/").status_code == 400
    # Can remove staff member
    del_res = a_client.delete(f"/api/v1/accounts/admin/staff/{staff_id}/")
    assert del_res.status_code == 200
    staff_user.refresh_from_db()
    assert staff_user.is_active is False and staff_user.is_staff is False
