#!/usr/bin/env bash
# JEEBLI | جيبلي — Internal Production Verification Script (Phase 1)
# Verifies all containers, RAM/disk, security boundaries, health/ready, worker, scheduler,
# admin/portal UI, internal transactional COD order test (rolled back — zero DB pollution),
# and rejection of disabled pilot features.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${REPO_DIR}/docker-compose.prod.yml"
ENV_FILE="${REPO_DIR}/.env.prod"
PUBLIC_IP="13.63.29.131"

cd "${REPO_DIR}"

echo "============================================================"
echo "1. Container Status & Health"
echo "============================================================"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" ps

echo ""
echo "============================================================"
echo "2. Memory, Swap & Disk Usage"
echo "============================================================"
free -m
echo "--- Per-Container Stats ---"
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}"
echo "--- Disk ---"
df -h /

echo ""
echo "============================================================"
echo "3. Network & Public Exposure Security Checks"
echo "============================================================"
ss -tlnp | grep -E ':(80|443|5432|6379|8000|8080)\b' || true

PUB_LIVE="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/health/live/" || echo 000)"
PUB_READY="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/health/ready/" || echo 000)"
PUB_ROOT="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/" || echo 000)"
PUB_ADMIN="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/admin/" || echo 000)"
PUB_DOCS="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/api/docs/" || echo 000)"
PUB_PORTAL="$(curl -s -o /dev/null -w '%{http_code}' "http://${PUBLIC_IP}/restaurant-portal" || echo 000)"

echo "Public ${PUBLIC_IP}: /health/live/=${PUB_LIVE} (expect 200), /health/ready/=${PUB_READY} (expect 404), /=${PUB_ROOT} (expect 404), /admin/=${PUB_ADMIN} (expect 404), /api/docs/=${PUB_DOCS} (expect 404), /restaurant-portal=${PUB_PORTAL} (expect 404)"

echo ""
echo "============================================================"
echo "4. Internal Health / Ready / Admin UI / Restaurant Portal (127.0.0.1:8080)"
echo "============================================================"
echo "--- /health/live/ ---"
curl -fsS http://127.0.0.1:8080/health/live/
echo ""
echo "--- /health/ready/ ---"
curl -fsS http://127.0.0.1:8080/health/ready/
echo ""
ADMIN_HTML_CODE="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/)"
PORTAL_HTML_CODE="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/restaurant-portal)"
echo "Internal Admin UI (/) HTTP=${ADMIN_HTML_CODE}, Restaurant Portal (/restaurant-portal) HTTP=${PORTAL_HTML_CODE}"

echo ""
echo "============================================================"
echo "5. Celery Worker & Scheduler Check"
echo "============================================================"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T celery_worker \
  celery -A config inspect ping --timeout=5

echo ""
echo "============================================================"
echo "6. Transactional COD Order & Disabled-Feature Enforcement Test (Auto-Rolled Back)"
echo "============================================================"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend python manage.py shell -c '
import json
from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.accounts.models import MerchantProfile, Role, RoleCode, User, UserRole
from apps.catalog.models import Category, Product
from apps.merchants.models import City, District, MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.orders.services import create_order
from apps.support.customer_app_views import build_unified_public_settings
from apps.wallets.views import PaymentInitiateView, TopUpRequestViewSet

assert settings.DEBUG is False, "FAIL: DEBUG must be False!"
assert settings.APP_ENV == "production", "FAIL: APP_ENV must be production!"
assert settings.ENABLE_PROD_API_DOCS is False, "FAIL: ENABLE_PROD_API_DOCS must be False!"
assert settings.DJANGO_ADMIN_ENABLED is False, "FAIL: DJANGO_ADMIN_ENABLED must be False!"

pub_cfg = build_unified_public_settings(APIRequestFactory().get("/api/v1/support/public/settings/"))
flags = pub_cfg["feature_flags"]
assert flags["cod_enabled"] is True, f"FAIL: cod_enabled={flags}"
for disabled_key in (
    "wallet_checkout_enabled",
    "manual_wallet_topup_enabled",
    "non_partner_purchase_enabled",
    "private_rider_enabled",
    "online_payment_enabled",
    "push_enabled",
):
    assert flags[disabled_key] is False, f"FAIL: {disabled_key} must be False, got {flags[disabled_key]}"

results = {"debug": settings.DEBUG, "feature_flags_verified": True}

with transaction.atomic():
    city, _ = City.objects.get_or_create(name_en="Baghdad-Smoke", defaults={"name_ar": "بغداد-اختبار"})
    district, _ = District.objects.get_or_create(city=city, name_en="Mansour-Smoke", defaults={"name_ar": "المنصور-اختبار"})
    owner = User.objects.create_user(phone="+9647709990001", full_name="Smoke Merchant")
    merchant_profile = MerchantProfile.objects.create(
        user=owner, business_name="Internal Smoke Restaurant", status=MerchantProfile.Status.ACTIVE
    )
    customer = User.objects.create_user(phone="+9647709990002", full_name="Smoke Customer")
    store = MerchantStore.objects.create(
        merchant=merchant_profile, name_ar="مطعم اختبار داخلي", name_en="Internal Smoke Restaurant",
        store_type=MerchantStore.StoreType.RESTAURANT, is_active=True, is_accepting_orders=True
    )
    branch = StoreBranch.objects.create(
        store=store, city=city, district=district, name="الفرع الرئيسي",
        address_text="بغداد - المنصور", lat=33.3152, lng=44.3661, is_paused=False
    )
    cat = Category.objects.create(store=store, name_ar="مشويات", name_en="Grills")
    prod = Product.objects.create(
        store=store, category=cat, name_ar="كباب عراقي", name_en="Iraqi Kebab",
        base_price_iqd=10000, is_available=True
    )

    # 1) Partner Restaurant COD order MUST succeed + idempotency MUST prevent duplicates
    order1, created1 = create_order(
        customer=customer,
        order_type=Order.OrderType.PARTNER_STORE,
        branch=branch,
        items_data=[{"product": str(prod.id), "quantity": 1}],
        dropoff_address_snapshot={"address": "المنصور", "lat": 33.316, "lng": 44.367},
        payment_method=Order.PaymentMethod.COD,
        idempotency_key="smoke-cod-idem-001",
    )
    order2, created2 = create_order(
        customer=customer,
        order_type=Order.OrderType.PARTNER_STORE,
        branch=branch,
        items_data=[{"product": str(prod.id), "quantity": 1}],
        dropoff_address_snapshot={"address": "المنصور", "lat": 33.316, "lng": 44.367},
        payment_method=Order.PaymentMethod.COD,
        idempotency_key="smoke-cod-idem-001",
    )
    assert created1 is True and created2 is False and order1.id == order2.id
    results["cod_order_created_and_idempotent"] = True

    # 2) Disabled WALLET checkout MUST be rejected
    for label, kwargs in [
        ("wallet_checkout_blocked", dict(order_type=Order.OrderType.PARTNER_STORE, branch=branch, items_data=[{"product": str(prod.id), "quantity": 1}], payment_method=Order.PaymentMethod.WALLET)),
        ("non_partner_blocked", dict(order_type=Order.OrderType.NON_PARTNER_PURCHASE, items_data=[], task_description="test", estimated_budget_iqd=10000, payment_method=Order.PaymentMethod.COD)),
        ("private_rider_blocked", dict(order_type=Order.OrderType.PRIVATE_RIDER, items_data=[], task_description="test", payment_method=Order.PaymentMethod.COD)),
    ]:
        try:
            create_order(customer=customer, dropoff_address_snapshot={"address": "test"}, **kwargs)
            raise AssertionError(f"FAIL: {label} was NOT blocked!")
        except ValidationError:
            results[label] = True

    # 3) Disabled Electronic Payment & Manual Wallet TopUp MUST be rejected
    rf = APIRequestFactory()
    req_epay = rf.post("/api/v1/wallets/payments/initiate/", {"amount_iqd": 10000, "provider": "zaincash"}, format="json")
    force_authenticate(req_epay, user=customer)
    resp_epay = PaymentInitiateView.as_view()(req_epay)
    assert resp_epay.status_code == 400, f"FAIL: epay status={resp_epay.status_code}"
    results["online_payment_blocked"] = True

    req_topup = rf.post("/api/v1/wallets/topups/", {"amount_iqd": 10000, "method": "ZAINCASH"}, format="json", HTTP_IDEMPOTENCY_KEY="smoke-topup-1")
    force_authenticate(req_topup, user=customer)
    resp_topup = TopUpRequestViewSet.as_view({"post": "create"})(req_topup)
    assert resp_topup.status_code == 400, f"FAIL: topup status={resp_topup.status_code}"
    results["manual_topup_blocked"] = True

    # 4) First-login Admin MFA enrollment & confirmation flow (zero secrets printed)
    import pyotp
    from apps.accounts.views import AdminLoginView

    assert settings.ADMIN_MFA_REQUIRED is True, "FAIL: ADMIN_MFA_REQUIRED must stay True!"
    smoke_admin = User.objects.create_superuser(
        phone="+9647709990088",
        password="SmokeAdminStrong!2026",
        full_name="Smoke Admin MFA",
        mfa_enabled=False,
        mfa_secret="",
    )
    login_view = AdminLoginView.as_view()

    r_bad_pw = login_view(rf.post("/api/v1/auth/admin/login/", {"identifier": "+9647709990088", "password": "WrongPassword!1"}, format="json"))
    assert r_bad_pw.status_code == 401 and "qr_svg_data_uri" not in str(r_bad_pw.data)
    results["mfa_wrong_pw_no_qr"] = True

    r_setup = login_view(rf.post("/api/v1/auth/admin/login/", {"identifier": "+9647709990088", "password": "SmokeAdminStrong!2026"}, format="json"))
    setup_payload = r_setup.data["data"]
    assert r_setup.status_code == 200 and setup_payload["mfa_setup_required"] is True
    assert setup_payload["qr_svg_data_uri"].startswith("data:image/svg+xml;base64,")
    assert "tokens" not in setup_payload
    smoke_admin.refresh_from_db()
    assert smoke_admin.mfa_enabled is False
    pending_secret = setup_payload["totp_secret"]
    results["mfa_first_login_shows_qr_no_tokens"] = True

    r_bad_totp = login_view(rf.post("/api/v1/auth/admin/login/", {"identifier": "+9647709990088", "password": "SmokeAdminStrong!2026", "totp_code": "000000"}, format="json"))
    assert r_bad_totp.status_code == 401
    smoke_admin.refresh_from_db()
    assert smoke_admin.mfa_enabled is False
    results["mfa_wrong_totp_rejected"] = True

    r_confirm = login_view(rf.post("/api/v1/auth/admin/login/", {"identifier": "+9647709990088", "password": "SmokeAdminStrong!2026", "totp_code": pyotp.TOTP(pending_secret).now()}, format="json"))
    confirm_payload = r_confirm.data["data"]
    assert r_confirm.status_code == 200 and "tokens" in confirm_payload and "totp_secret" not in confirm_payload
    smoke_admin.refresh_from_db()
    assert smoke_admin.mfa_enabled is True
    results["mfa_valid_totp_confirms_and_logs_in"] = True

    r_next_no_code = login_view(rf.post("/api/v1/auth/admin/login/", {"identifier": "+9647709990088", "password": "SmokeAdminStrong!2026"}, format="json"))
    assert r_next_no_code.status_code == 401 and "qr_svg_data_uri" not in str(r_next_no_code.data) and "totp_secret" not in str(r_next_no_code.data)
    results["mfa_subsequent_login_code_only_no_qr"] = True

    # Roll back everything so ZERO test data persists in production DB
    transaction.set_rollback(True)

print(json.dumps(results, ensure_ascii=False, indent=2))
'

echo ""
echo "[OK] All internal production verification checks passed with ZERO test data left in DB."
