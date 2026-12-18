"""End-to-end automated release readiness API test suite (local/test isolated, no secrets)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.merchants.models import MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.support.models import Complaint, Coupon, FAQItem, SystemSetting
from apps.wallets.models import TopUpRequest, Wallet, WalletLedger


def _client_for(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def release_env(db):
    """Seed idempotent TEST release data inside the isolated test database."""
    with override_settings(
        DEBUG=True,
        PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    ):
        call_command("seed_release_test_data")
    super_admin = User.objects.get(phone="+9647709990001")
    limited_staff = User.objects.get(phone="+9647709990002")
    merchant_owner = User.objects.get(phone="+9647709990003")
    rider_user = User.objects.get(phone="+9647709990004")
    customer_user = User.objects.get(phone="+9647709990005")
    store = MerchantStore.objects.get(name_ar="TEST مطعم الاختبار")
    branch = StoreBranch.objects.get(store=store, name="TEST الفرع الرئيسي")
    rider_profile = RiderProfile.objects.get(user=rider_user)
    return {
        "super_admin": super_admin,
        "limited_staff": limited_staff,
        "merchant_owner": merchant_owner,
        "rider_user": rider_user,
        "rider_profile": rider_profile,
        "customer_user": customer_user,
        "store": store,
        "branch": branch,
    }


@pytest.mark.django_db
def test_release_seeder_is_idempotent(release_env):
    """Running seed_release_test_data twice never duplicates TEST users, stores, products, or wallets."""
    before_users = User.objects.filter(email__endswith="@test.jeebli.local").count()
    before_stores = MerchantStore.objects.filter(name_ar="TEST مطعم الاختبار").count()
    before_wallets = Wallet.objects.filter(owner_user=release_env["customer_user"]).count()

    with override_settings(DEBUG=True):
        call_command("seed_release_test_data")

    assert User.objects.filter(email__endswith="@test.jeebli.local").count() == before_users == 5
    assert MerchantStore.objects.filter(name_ar="TEST مطعم الاختبار").count() == before_stores == 1
    assert Wallet.objects.filter(owner_user=release_env["customer_user"]).count() == before_wallets == 1


@pytest.mark.django_db
def test_release_limited_staff_403_read_and_write(release_env):
    """Limited staff without explicit permissions receives 403 on unauthorized reads and writes."""
    client = _client_for(release_env["limited_staff"])
    assert client.get("/api/v1/support/customer-app-config/").status_code == 403
    assert client.put("/api/v1/support/customer-app-config/", {"config": {}}, format="json").status_code == 403
    assert client.get("/api/v1/support/system/config/").status_code == 403
    assert client.put("/api/v1/support/system/config/", {"general": {"platform_name": "X"}}, format="json").status_code == 403


@pytest.mark.django_db
def test_release_rider_assignment(release_env):
    """Admin can assign a TEST rider atomically to an order."""
    admin_client = _client_for(release_env["super_admin"])
    cust_client = _client_for(release_env["customer_user"])

    create_res = cust_client.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(release_env["branch"].id),
            "payment_method": "COD",
            "dropoff_address_snapshot": {"address_text": "TEST حي الاختبار"},
            "items": [{"item_name_snapshot": "TEST برغر كلاسيك", "quantity": 1, "unit_price_iqd": 8000}],
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-assign-order-1",
    )
    assert create_res.status_code in (200, 201)
    order_id = create_res.json()["data"]["id"]

    assign_res = admin_client.post(
        f"/api/v1/orders/{order_id}/assign-rider/",
        {"rider_id": str(release_env["rider_profile"].id)},
        format="json",
    )
    assert assign_res.status_code == 200
    assert str(assign_res.json()["data"]["rider"]) == str(release_env["rider_profile"].id)


@pytest.mark.django_db
def test_release_full_order_lifecycle_create_to_delivered(release_env):
    """Full order lifecycle from creation -> merchant prep -> rider pickup -> delivered -> completed."""
    admin_client = _client_for(release_env["super_admin"])
    cust_client = _client_for(release_env["customer_user"])

    res = cust_client.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(release_env["branch"].id),
            "payment_method": "COD",
            "dropoff_address_snapshot": {"address_text": "TEST عنوان التسليم"},
            "items": [{"item_name_snapshot": "TEST برغر كلاسيك", "quantity": 2, "unit_price_iqd": 8000}],
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-lifecycle-1",
    )
    assert res.status_code in (200, 201)
    order_id = res.json()["data"]["id"]

    assign_res = admin_client.post(
        f"/api/v1/orders/{order_id}/assign-rider/",
        {"rider_id": str(release_env["rider_profile"].id)},
        format="json",
    )
    assert assign_res.status_code == 200

    for next_status in (
        Order.Status.MERCHANT_ACCEPTED,
        Order.Status.PREPARING,
        Order.Status.READY_FOR_PICKUP,
        Order.Status.RIDER_ASSIGNED,
        Order.Status.EN_ROUTE_TO_PICKUP,
        Order.Status.ARRIVED_AT_PICKUP,
        Order.Status.PICKED_UP,
        Order.Status.EN_ROUTE_TO_CUSTOMER,
        Order.Status.DELIVERED,
        Order.Status.COMPLETED,
    ):
        tr = admin_client.post(
            f"/api/v1/orders/{order_id}/transition/",
            {"status": next_status, "note": f"TEST transition {next_status}"},
            format="json",
        )
        assert tr.status_code == 200, f"Failed transition to {next_status}: {tr.content}"
        assert tr.json()["data"]["status"] == next_status


@pytest.mark.django_db
def test_release_order_cancel_and_refund(release_env):
    """Cancelling a WALLET-paid order sets status=CANCELLED and refunds the customer wallet."""
    cust_client = _client_for(release_env["customer_user"])
    wallet = Wallet.objects.get(owner_user=release_env["customer_user"], wallet_type=Wallet.WalletType.CUSTOMER)
    initial_bal = int(wallet.available_balance_iqd)

    res = cust_client.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(release_env["branch"].id),
            "payment_method": "WALLET",
            "dropoff_address_snapshot": {"address_text": "TEST عنوان إلغاء"},
            "items": [{"item_name_snapshot": "TEST عصير برتقال", "quantity": 2, "unit_price_iqd": 3000}],
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-cancel-order-1",
    )
    assert res.status_code in (200, 201)
    order_id = res.json()["data"]["id"]

    cancel_res = cust_client.post(
        f"/api/v1/orders/{order_id}/cancel/",
        {"reason_code": "CUSTOMER_CHANGED_MIND", "reason_text": "TEST cancellation"},
        format="json",
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["data"]["status"] == Order.Status.CANCELLED
    wallet.refresh_from_db()
    assert int(wallet.available_balance_iqd) == initial_bal


@pytest.mark.django_db
def test_release_financial_flows_topup_payout_settlement_compensation(release_env):
    """Covers top-up approval, merchant payout, rider deposit settlement, and complaint compensation."""
    admin_client = _client_for(release_env["super_admin"])
    cust_wallet = Wallet.objects.get(owner_user=release_env["customer_user"], wallet_type=Wallet.WalletType.CUSTOMER)
    store_wallet = Wallet.objects.get(owner_store=release_env["store"], wallet_type=Wallet.WalletType.MERCHANT)
    rider_wallet = Wallet.objects.get(owner_user=release_env["rider_user"], wallet_type=Wallet.WalletType.RIDER)

    # 1. Top-Up approval
    topup = TopUpRequest.objects.create(
        wallet=cust_wallet,
        amount_iqd=10_000,
        method=TopUpRequest.Method.ZAIN_CASH,
        transfer_reference="TEST-TOPUP-01",
    )
    tu_res = admin_client.post(
        f"/api/v1/wallets/topups/{topup.id}/approve/",
        {"admin_note": "TEST approved"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-topup-approve-1",
    )
    assert tu_res.status_code == 200

    # 2. Merchant payout
    pay_res = admin_client.post(
        "/api/v1/billing/admin/merchant-payouts/",
        {
            "store_id": str(release_env["store"].id),
            "amount_iqd": 5_000,
            "method": "CASH_OFFICE",
            "transfer_reference": "TEST-PAYOUT-01",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-merchant-payout-1",
    )
    assert pay_res.status_code in (200, 201)
    assert pay_res.json()["success"] is True

    # 3. Rider deposit settlement
    dep_res = admin_client.post(
        "/api/v1/billing/admin/rider-deposits/",
        {
            "rider_id": str(release_env["rider_profile"].id),
            "amount_iqd": 15_000,
            "method": "CASH_OFFICE",
            "transfer_reference": "TEST-DEPOSIT-01",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-rider-deposit-1",
    )
    assert dep_res.status_code in (200, 201)
    rider_wallet.refresh_from_db()
    assert int(rider_wallet.available_balance_iqd) >= 50_000

    # 4. Complaint compensation
    complaint = Complaint.objects.create(
        complainant=release_env["customer_user"],
        against_type=Complaint.AgainstType.MERCHANT,
        description="TEST وصف شكوى تعويض",
    )
    comp_res = admin_client.post(
        f"/api/v1/support/complaints/{complaint.id}/resolve/",
        {
            "status": Complaint.Status.RESOLVED,
            "resolution_note": "TEST compensated",
            "compensation_iqd": 2_000,
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-comp-resolve-1",
    )
    assert comp_res.status_code == 200


@pytest.mark.django_db
def test_release_financial_idempotency_no_duplicate_ledger(release_env):
    """Replaying a financial mutation with the same Idempotency-Key does not duplicate ledger entries."""
    admin_client = _client_for(release_env["super_admin"])
    cust_wallet = Wallet.objects.get(owner_user=release_env["customer_user"], wallet_type=Wallet.WalletType.CUSTOMER)
    before_bal = int(cust_wallet.available_balance_iqd)
    before_count = WalletLedger.objects.filter(wallet=cust_wallet).count()

    payload = {"entry_type": "CREDIT", "amount_iqd": 4_000, "description": "TEST idempotent credit"}
    r1 = admin_client.post(
        f"/api/v1/accounts/admin/customers/{release_env['customer_user'].id}/wallet-adjust/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-idem-wallet-99",
    )
    r2 = admin_client.post(
        f"/api/v1/accounts/admin/customers/{release_env['customer_user'].id}/wallet-adjust/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="rel-idem-wallet-99",
    )
    assert r1.status_code == 200 and r2.status_code == 200
    cust_wallet.refresh_from_db()
    assert int(cust_wallet.available_balance_iqd) == before_bal + 4_000
    assert WalletLedger.objects.filter(wallet=cust_wallet).count() == before_count + 1


@pytest.mark.django_db
def test_release_settings_optimistic_concurrency_409(release_env):
    """Saving settings with a stale expected_updated_at returns 409 Conflict."""
    admin_client = _client_for(release_env["super_admin"])
    res = admin_client.put(
        "/api/v1/support/customer-app-config/",
        {"config": {"branding": {"appNameAr": "TEST"}}, "expected_updated_at": "2020-01-01T00:00:00+00:00"},
        format="json",
    )
    assert res.status_code == 409


@pytest.mark.django_db
def test_release_customer_app_secrets_masked_and_preserved(release_env):
    """Customer app config masks secrets on GET and preserves existing secrets on PUT when masked/empty."""
    admin_client = _client_for(release_env["super_admin"])
    SystemSetting.objects.update_or_create(
        key="customer_app_full_config",
        defaults={"is_public": False, "value_json": {"integrations": {"geminiApiKey": "dummy-test-key-value"}}},
    )
    get_res = admin_client.get("/api/v1/support/customer-app-config/")
    assert get_res.status_code == 200
    masked = get_res.json()["data"]["config"]["integrations"]["geminiApiKey"]
    assert masked == "••••••••"

    put_res = admin_client.put(
        "/api/v1/support/customer-app-config/",
        {"config": {"integrations": {"geminiApiKey": masked}}},
        format="json",
    )
    assert put_res.status_code == 200
    setting = SystemSetting.objects.get(key="customer_app_full_config")
    assert setting.value_json["integrations"]["geminiApiKey"] == "dummy-test-key-value"


@pytest.mark.django_db
def test_release_rider_simulation_blocked_outside_dev(release_env):
    """Rider movement simulation is rejected when DEBUG=False or for non-super-admin."""
    admin_client = _client_for(release_env["super_admin"])
    with override_settings(DEBUG=False, ENABLE_DEV_RIDER_SIMULATION=False):
        res_prod = admin_client.post("/api/v1/dispatch/live-riders/simulate-step/", {}, format="json")
        assert res_prod.status_code == 403

    limited_client = _client_for(release_env["limited_staff"])
    with override_settings(DEBUG=True, ENABLE_DEV_RIDER_SIMULATION=True):
        res_lim = limited_client.post("/api/v1/dispatch/live-riders/simulate-step/", {}, format="json")
        assert res_lim.status_code == 403


@pytest.mark.django_db
def test_release_cms_coupon_and_faq_appear_in_content_bundle(release_env):
    """A TEST coupon and TEST FAQ created via CMS appear live in /api/v1/support/public/content-bundle/."""
    admin_client = _client_for(release_env["super_admin"])
    now = timezone.now()

    cpn_res = admin_client.post(
        "/api/v1/support/coupons/",
        {
            "code": "TESTBUNDLE15",
            "discount_type": "PERCENT",
            "discount_value": 15,
            "min_order_iqd": 5000,
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=30)).isoformat(),
            "is_active": True,
        },
        format="json",
    )
    assert cpn_res.status_code in (200, 201)

    faq_res = admin_client.post(
        "/api/v1/support/faqs/",
        {
            "category_ar": "TEST عام",
            "target_audience": "CUSTOMER",
            "question_ar": "TEST كيف أستخدم كود الخصم؟",
            "answer_ar": "TEST أدخل الكود في صفحة السلة.",
            "is_published": True,
        },
        format="json",
    )
    assert faq_res.status_code in (200, 201)

    # TEST customer sees TEST coupons & FAQs in content-bundle (anonymous public callers do not)
    test_client = _client_for(release_env["customer_user"])
    bundle_res = test_client.get("/api/v1/support/public/content-bundle/?audience=CUSTOMER")
    assert bundle_res.status_code == 200
    data = bundle_res.json()["data"]
    assert any(c.get("code") == "TESTBUNDLE15" for c in data.get("active_coupons", []))
    assert any(f.get("question_ar") == "TEST كيف أستخدم كود الخصم؟" for f in data.get("faqs", []))


@pytest.mark.django_db
def test_phase1_address_cross_device_crud_and_default(release_env):
    """Address created on session/device 1 appears on session/device 2, updates, sets default, and deletes."""
    cust = release_env["customer_user"]
    device1 = _client_for(cust)
    device2 = _client_for(cust)

    create_res = device1.post(
        "/api/v1/regions/addresses/",
        {
            "label": "TEST منزل الجهاز 1",
            "street": "TEST شارع 14 رمضان",
            "building": "بناية 7",
            "floor": "2",
            "lat": "33.315200",
            "lng": "44.366100",
            "is_default": True,
        },
        format="json",
    )
    assert create_res.status_code in (200, 201)
    created = create_res.json().get("data", create_res.json())
    addr_id = created["id"]

    # Device 2 fetches the same account's addresses from server
    list_res = device2.get("/api/v1/regions/addresses/")
    assert list_res.status_code == 200
    rows = list_res.json().get("data", list_res.json())
    if isinstance(rows, dict):
        rows = rows.get("results", [])
    assert any(r["id"] == addr_id and r["label"] == "TEST منزل الجهاز 1" for r in rows)

    # Update + set default on device 2
    patch_res = device2.patch(
        f"/api/v1/regions/addresses/{addr_id}/",
        {"label": "TEST مكتب محدث", "is_default": True},
        format="json",
    )
    assert patch_res.status_code == 200
    patched = patch_res.json().get("data", patch_res.json())
    assert patched["label"] == "TEST مكتب محدث"
    assert patched["is_default"] is True

    # Delete on device 1
    del_res = device1.delete(f"/api/v1/regions/addresses/{addr_id}/")
    assert del_res.status_code in (200, 204)


@pytest.mark.django_db
def test_phase1_self_delete_account_revokes_sessions_and_audits(release_env):
    """POST /api/v1/accounts/me/delete/ disables account, revokes sessions, and logs AuditLog."""
    from apps.accounts.models import AdminAuditLog, User, UserSession
    from apps.accounts.services import issue_session_tokens

    temp_user = User.objects.create_user(
        phone="+9647709998877",
        password="TestDeletePass99!",
        full_name="TEST حذف حساب",
    )
    issue_session_tokens(temp_user, device_id="dev-1", device_platform="web")
    assert UserSession.objects.filter(user=temp_user, revoked_at__isnull=True).count() >= 1

    client = _client_for(temp_user)
    res = client.post("/api/v1/accounts/me/delete/", {"confirm": True, "reason": "TEST audit"}, format="json")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["deleted"] is True
    assert data["revoked_sessions"] >= 1

    temp_user.refresh_from_db()
    assert temp_user.is_active is False
    assert UserSession.objects.filter(user=temp_user, revoked_at__isnull=True).count() == 0
    assert AdminAuditLog.objects.filter(action="ACCOUNT_SELF_DELETED", entity_id=str(temp_user.id)).exists()


@pytest.mark.django_db
def test_phase1_unified_public_config_and_test_data_hidden(release_env):
    """Public configs share one source of truth, hide internal details, and exclude TEST data for anonymous users."""
    pub = APIClient()
    r_boot = pub.get("/api/v1/support/public/customer-app-config/")
    r_mob = pub.get("/api/v1/support/public/mobile-config/")
    assert r_boot.status_code == 200
    assert r_mob.status_code == 200

    boot = r_boot.json()["data"]
    mob = r_mob.json()["data"]
    boot_cfg = boot["config"]

    assert boot_cfg["source_of_truth"] == mob["source_of_truth"] == "unified_platform_config_v1"
    assert boot_cfg["operations_public"] == mob["operations_public"]
    assert boot_cfg["otp"] == mob["otp"]
    assert boot_cfg["app_versions"] == mob["app_versions"]
    assert boot_cfg["feature_flags"] == mob["feature_flags"]
    assert boot_cfg["feature_flags"]["push_enabled"] is False
    assert boot_cfg["feature_flags"]["otp_sms_enabled"] is False
    assert boot_cfg["feature_flags"]["online_payment_enabled"] is False
    assert boot_cfg["feature_flags"]["social_oauth_enabled"] is False

    # No internal sections or dummy phone numbers
    assert "notifications" not in boot_cfg
    assert "oauth" not in boot_cfg
    assert "integrations" not in boot_cfg
    assert "+9647700000000" not in str(boot)

    # TEST stores, products & cities hidden from anonymous public callers
    assert not any("TEST" in (s.get("name_ar") or "").upper() for s in boot["stores"])
    assert not any("TEST" in str(c).upper() for c in boot["cities"])

    r_prods = pub.get("/api/v1/catalog/products/")
    assert r_prods.status_code == 200
    prods_data = r_prods.json().get("data", r_prods.json())
    prods_rows = prods_data.get("results", prods_data) if isinstance(prods_data, dict) else prods_data
    assert not any("TEST" in (p.get("name_ar") or "").upper() for p in (prods_rows or []))

    r_cities = pub.get("/api/v1/regions/cities/")
    assert r_cities.status_code == 200
    cities_data = r_cities.json().get("data", r_cities.json())
    cities_rows = cities_data.get("results", cities_data) if isinstance(cities_data, dict) else cities_data
    assert not any("TEST" in (c.get("name_ar") or "").upper() for c in (cities_rows or []))

    r_help = pub.get("/api/v1/support/help-contact/")
    assert r_help.status_code == 200
    help_data = r_help.json()["data"]
    assert help_data["support_email"] == boot_cfg["support"]["supportEmail"]
    assert help_data["working_hours_ar"] == boot_cfg["support"]["workingHoursAr"]
    assert "+9647700000000" not in str(help_data)
    assert "6008" not in str(help_data)

    # TEST customer still sees TEST stores/cities
    test_client = _client_for(release_env["customer_user"])
    r_test_boot = test_client.get("/api/v1/support/public/customer-app-config/")
    assert r_test_boot.status_code == 200
    test_boot = r_test_boot.json()["data"]
    assert any("TEST" in (s.get("name_ar") or "").upper() for s in test_boot["stores"])
    for st in test_boot["stores"]:
        for key in ("logo_url", "cover_url"):
            val = st.get(key) or ""
            if val:
                assert val.startswith("http://") or val.startswith("https://")
                assert "127.0.0.1" not in val


@pytest.mark.django_db
def test_phase1_admin_financial_idempotency_required_and_replay_safe(release_env):
    """Admin financial ops require Idempotency-Key and never duplicate ledger/balance on retry."""
    admin = _client_for(release_env["super_admin"])
    cust = release_env["customer_user"]
    wallet = Wallet.objects.filter(owner_user=cust).first()
    assert wallet is not None
    bal_before = wallet.available_balance_iqd
    ledger_before = WalletLedger.objects.filter(wallet=wallet).count()

    # Missing Idempotency-Key rejected with 400
    missing_res = admin.post(
        "/api/v1/wallets/admin/manual-topup/",
        {"customer_id": str(cust.id), "amount_iqd": 5000, "method": "CASH_OFFICE"},
        format="json",
    )
    assert missing_res.status_code == 400

    # Retrying quick manual top-up with identical Idempotency-Key after dropped response returns idempotent_replay without duplication
    topup_idem = "phase1-quick-topup-retry-001"
    topup_payload = {"customer_id": str(cust.id), "amount_iqd": 3000, "method": "CASH_OFFICE", "reference_note": "TEST quick topup"}
    t1 = admin.post("/api/v1/wallets/admin/manual-topup/", topup_payload, format="json", HTTP_IDEMPOTENCY_KEY=topup_idem)
    t2 = admin.post("/api/v1/wallets/admin/manual-topup/", topup_payload, format="json", HTTP_IDEMPOTENCY_KEY=topup_idem)
    assert t1.status_code in (200, 201)
    assert t2.status_code == 200
    assert t2.json()["data"].get("idempotent_replay") is True
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == bal_before + 3000
    assert WalletLedger.objects.filter(wallet=wallet).count() == ledger_before + 1
    bal_before = wallet.available_balance_iqd
    ledger_before = WalletLedger.objects.filter(wallet=wallet).count()

    # Retrying wallet adjust with identical Idempotency-Key after simulated dropped response does NOT duplicate
    idem_key = "phase1-admin-wallet-adj-retry-001"
    payload = {"entry_type": "CREDIT", "amount_iqd": 1500, "description": "TEST phase1 retry safety"}
    r1 = admin.post(f"/api/v1/wallets/{wallet.id}/adjust/", payload, format="json", HTTP_IDEMPOTENCY_KEY=idem_key)
    r2 = admin.post(f"/api/v1/wallets/{wallet.id}/adjust/", payload, format="json", HTTP_IDEMPOTENCY_KEY=idem_key)
    assert r1.status_code in (200, 201)
    assert r2.status_code == 200

    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == bal_before + 1500
    assert WalletLedger.objects.filter(wallet=wallet).count() == ledger_before + 1
