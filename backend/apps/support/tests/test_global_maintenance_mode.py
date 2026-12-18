"""Comprehensive tests for Global System Maintenance Mode, RBAC `maintenance.manage`, HTTP 503 SEO gate,
active-order warning, order blocking, Admin bypass, scheduling, auto-disable, and audit logging."""

from __future__ import annotations

from datetime import timedelta
from zoneinfo import ZoneInfo

import pytest
from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import (
    AdminAuditLog,
    MerchantProfile,
    Permission,
    RoleCode,
    User,
    UserPermissionOverride,
)
from apps.accounts.rbac import ensure_default_rbac, get_user_effective_permissions
from apps.accounts.services import ensure_role, issue_session_tokens
from apps.catalog.models import Category, Product
from apps.merchants.models import City, District, MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.orders.services import create_order
from apps.support.maintenance import MAINTENANCE_CACHE_KEY


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    tokens = issue_session_tokens(user, device_platform="test")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


@pytest.mark.django_db
def test_global_maintenance_rbac_active_orders_503_schedule_and_restore():
    cache.clear()
    ensure_default_rbac()

    # 1) Super Admin vs Operations Admin (does NOT have maintenance.manage by default)
    super_admin = User.objects.create_superuser(
        phone="+9647707770001",
        password="SuperStrongPassword!2026",
        full_name="المدير العام",
    )
    ops_admin = User.objects.create_user(
        phone="+9647707770002",
        password="OpsStrongPassword!2026",
        full_name="مشرف عمليات",
    )
    ops_admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_OPS))

    customer = User.objects.create_user(phone="+9647707770003", full_name="عميل اختبار")
    customer.user_roles.create(role=ensure_role(RoleCode.CUSTOMER))

    assert "maintenance.manage" in get_user_effective_permissions(super_admin)
    assert "maintenance.manage" not in get_user_effective_permissions(ops_admin)

    super_client = _auth_client(super_admin)
    ops_client = _auth_client(ops_admin)
    cust_client = _auth_client(customer)
    anon_client = APIClient()

    # 2) Unauthorized employee & customer get 403 on maintenance admin API
    assert ops_client.get("/api/v1/support/maintenance/admin/").status_code == 403
    assert ops_client.put("/api/v1/support/maintenance/admin/", {"config": {"enabled": True}}, format="json").status_code == 403
    assert cust_client.get("/api/v1/support/maintenance/admin/").status_code == 403

    # 3) Grant maintenance.manage to ops_admin -> allowed; revoke -> 403 again
    perm_obj = Permission.objects.get(code="maintenance.manage")
    ov = UserPermissionOverride.objects.create(user=ops_admin, permission=perm_obj, is_granted=True)
    assert "maintenance.manage" in get_user_effective_permissions(ops_admin)
    assert ops_client.get("/api/v1/support/maintenance/admin/").status_code == 200

    ov.is_granted = False
    ov.save(update_fields=["is_granted"])
    assert "maintenance.manage" not in get_user_effective_permissions(ops_admin)
    assert ops_client.get("/api/v1/support/maintenance/admin/").status_code == 403

    # 4) Create an active order so we verify the active-orders warning & preservation
    city = City.objects.create(name_ar="بغداد", name_en="Baghdad-Maint")
    district = District.objects.create(city=city, name_ar="المنصور", name_en="Mansour-Maint")
    owner = User.objects.create_user(phone="+9647707770004", full_name="تاجر")
    mp = MerchantProfile.objects.create(user=owner, business_name="مطعم صيانة", status=MerchantProfile.Status.ACTIVE)
    store = MerchantStore.objects.create(merchant=mp, name_ar="مطعم صيانة", is_active=True, is_accepting_orders=True)
    branch = StoreBranch.objects.create(store=store, city=city, district=district, name="الرئيسي", address_text="المنصور", lat=33.31, lng=44.36)
    cat = Category.objects.create(store=store, name_ar="وجبات")
    prod = Product.objects.create(store=store, category=cat, name_ar="وجبة", base_price_iqd=8000, is_available=True)
    active_order, _ = create_order(
        customer=customer,
        order_type=Order.OrderType.PARTNER_STORE,
        branch=branch,
        items_data=[{"product": str(prod.id), "quantity": 1}],
        dropoff_address_snapshot={"address": "المنصور"},
        payment_method=Order.PaymentMethod.COD,
    )

    # Enabling without confirm_active_orders MUST return 400 with warning
    warn_res = super_client.put(
        "/api/v1/support/maintenance/admin/",
        {"config": {"enabled": True, "title": "صيانة مجدولة مهمة"}, "confirm_active_orders": False},
        format="json",
    )
    assert warn_res.status_code == 400

    # Enabling WITH explicit confirmation succeeds & preserves active order
    on_res = super_client.put(
        "/api/v1/support/maintenance/admin/",
        {
            "config": {
                "enabled": True,
                "title": "نطوّر تجربتكم الآن",
                "message": "جيبلي قيد الصيانة لتحسين الأداء.",
                "retry_after_seconds": 900,
            },
            "confirm_active_orders": True,
        },
        format="json",
    )
    assert on_res.status_code == 200
    assert on_res.json()["data"]["is_active"] is True
    active_order.refresh_from_db()
    assert active_order.status == Order.Status.PENDING_MERCHANT  # preserved intact

    # 5) Verify SEO HTTP 503 + Retry-After + X-Robots-Tag on public gate
    gate_503 = anon_client.get("/api/v1/support/public/maintenance/gate/")
    assert gate_503.status_code == 503
    assert int(gate_503["Retry-After"]) >= 60
    assert "noindex" in gate_503["X-Robots-Tag"]
    assert "نطوّر تجربتكم الآن" in gate_503.content.decode("utf-8")

    # Public status & customer-app-config still deliver the branded message cleanly
    pub_status = anon_client.get("/api/v1/support/public/maintenance/")
    assert pub_status.status_code == 200
    assert pub_status.json()["data"]["active"] is True

    cust_cfg = anon_client.get("/api/v1/support/public/customer-app-config/")
    assert cust_cfg.status_code == 200
    assert cust_cfg.json()["data"]["config"]["app_versions"]["maintenance_mode"] is True
    assert cust_cfg.json()["data"]["maintenance"]["active"] is True

    # Customer / Rider / Order APIs blocked with HTTP 503 SYSTEM_MAINTENANCE
    blocked_order = cust_client.post("/api/v1/orders/", {}, format="json")
    assert blocked_order.status_code == 503
    assert blocked_order.json()["error"]["code"] == "SYSTEM_MAINTENANCE"
    assert "Retry-After" in blocked_order

    blocked_stores = anon_client.get("/api/v1/merchants/stores/")
    assert blocked_stores.status_code == 503

    # Health probes & Authenticated Super Admin remain 100% accessible
    assert anon_client.get("/health/live/").status_code == 200
    assert super_client.get("/api/v1/accounts/me/").status_code == 200
    assert super_client.get("/api/v1/orders/").status_code == 200

    # 6) Manual disable immediately restores normal 200 responses
    off_res = super_client.put(
        "/api/v1/support/maintenance/admin/",
        {"config": {"enabled": False}},
        format="json",
    )
    assert off_res.status_code == 200
    assert off_res.json()["data"]["is_active"] is False
    assert anon_client.get("/api/v1/support/public/maintenance/gate/").status_code == 200
    assert anon_client.get("/api/v1/merchants/stores/").status_code == 200

    # 7) Schedule active window + auto-disable when end time has passed (Asia/Baghdad)
    now_bgd = timezone.now().astimezone(ZoneInfo("Asia/Baghdad"))
    sched_on = super_client.put(
        "/api/v1/support/maintenance/admin/",
        {
            "config": {
                "enabled": False,
                "schedule_enabled": True,
                "schedule_start_iso": (now_bgd - timedelta(minutes=5)).isoformat(),
                "schedule_end_iso": (now_bgd + timedelta(minutes=25)).isoformat(),
                "auto_disable_on_end": True,
            },
            "confirm_active_orders": True,
        },
        format="json",
    )
    assert sched_on.status_code == 200
    assert sched_on.json()["data"]["is_active"] is True
    assert anon_client.get("/api/v1/support/public/maintenance/gate/").status_code == 503

    # Past schedule end triggers auto-disable cleanly
    sched_expired = super_client.put(
        "/api/v1/support/maintenance/admin/",
        {
            "config": {
                "enabled": True,
                "schedule_enabled": True,
                "schedule_start_iso": (now_bgd - timedelta(minutes=30)).isoformat(),
                "schedule_end_iso": (now_bgd - timedelta(minutes=1)).isoformat(),
                "auto_disable_on_end": True,
            },
            "confirm_active_orders": True,
        },
        format="json",
    )
    assert sched_expired.status_code == 200
    cache.delete(MAINTENANCE_CACHE_KEY)
    assert anon_client.get("/api/v1/support/public/maintenance/gate/").status_code == 200
    assert AdminAuditLog.objects.filter(action="MAINTENANCE_ENABLED").exists()
    assert AdminAuditLog.objects.filter(action="MAINTENANCE_DISABLED").exists()
    assert AdminAuditLog.objects.filter(action="MAINTENANCE_AUTO_DISABLED").exists()
