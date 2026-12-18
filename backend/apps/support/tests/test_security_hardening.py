"""Security regression tests for system-settings, public config sanitization, OpenAPI, and portal."""

from __future__ import annotations

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.models import RoleCode, User
from apps.accounts.services import ensure_role_profile
from apps.support.customer_app_views import CUSTOMER_APP_CONFIG_KEY
from apps.support.models import SystemSetting


def _create_user_with_role(phone: str, role_code: str, *, is_staff: bool = False) -> User:
    user = User.objects.create_user(phone=phone, full_name=f"User {role_code}", is_staff=is_staff)
    ensure_role_profile(user, role_code)
    return user


def _collect_all_keys(obj) -> set[str]:
    keys: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys.add(str(k))
            keys.update(_collect_all_keys(v))
    elif isinstance(obj, list):
        for item in obj:
            keys.update(_collect_all_keys(item))
    return keys


@pytest.mark.django_db
def test_system_settings_requires_platform_admin():
    SystemSetting.objects.create(
        key="internal_gateway",
        value_json={"apiKey": "redacted-test-value", "secret": "redacted-test-value"},
        is_public=True,
    )

    anon_client = APIClient()
    anon_res = anon_client.get("/api/v1/support/system-settings/")
    assert anon_res.status_code == 401

    customer = _create_user_with_role("+9647709911001", RoleCode.CUSTOMER)
    customer_client = APIClient()
    customer_client.force_authenticate(user=customer)
    cust_res = customer_client.get("/api/v1/support/system-settings/")
    assert cust_res.status_code == 403

    admin = _create_user_with_role("+9647709911002", RoleCode.ADMIN_SUPER, is_staff=True)
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin)
    admin_res = admin_client.get("/api/v1/support/system-settings/")
    assert admin_res.status_code == 200


@pytest.mark.django_db
def test_public_customer_app_config_strips_all_secret_fields():
    SystemSetting.objects.update_or_create(
        key=CUSTOMER_APP_CONFIG_KEY,
        defaults={
            "is_public": False,
            "value_json": {
                "branding": {"appName": "جيبلي", "primaryColor": "#FFC700"},
                "oauth": {
                    "googleEnabled": True,
                    "facebookAppSecret": "redacted",
                    "facebookClientToken": "redacted",
                    "whatsappAccessToken": "redacted",
                },
                "integrations": {
                    "mapsEnabled": True,
                    "geminiApiKey": "redacted",
                    "zainCashSecretKey": "redacted",
                    "nested": {"customSecret": "redacted", "extraApiKey": "redacted"},
                },
                "notifications": {
                    "enabled": True,
                    "serverKeyOrToken": "redacted",
                    "oneSignalApiKey": "redacted",
                },
            },
        },
    )

    client = APIClient()
    res = client.get("/api/v1/support/public/customer-app-config/")
    assert res.status_code == 200

    config = res.json()["data"]["config"]
    assert config["branding"]["appName"] == "جيبلي"
    assert config["oauth"]["googleEnabled"] is True

    returned_keys = {k.lower() for k in _collect_all_keys(config)}
    forbidden_substrings = ("secret", "apikey", "api_key", "accesstoken", "access_token", "serverkey", "clienttoken")
    for key in returned_keys:
        for bad in forbidden_substrings:
            assert bad not in key, f"Sensitive key leaked in public customer-app-config: {key}"


@pytest.mark.django_db
def test_openapi_schema_has_bearer_scheme_and_error_responses_in_dev():
    with override_settings(DEBUG=True, APP_ENV="development"):
        client = APIClient()
        schema_res = client.get("/api/schema/?format=json")
        assert schema_res.status_code == 200
        schema = schema_res.json()

        schemes = schema.get("components", {}).get("securitySchemes", {})
        assert "BearerAuth" in schemes
        assert schemes["BearerAuth"]["type"] == "http"
        assert schemes["BearerAuth"]["scheme"] == "bearer"

        checked_prefixes = set()
        for path_str, path_item in schema.get("paths", {}).items():
            for prefix in ("/api/v1/auth/", "/api/v1/accounts/", "/api/v1/orders/", "/api/v1/wallets/"):
                if path_str.startswith(prefix):
                    checked_prefixes.add(prefix)
                    for method, op in path_item.items():
                        if method.lower() in {"get", "post", "put", "patch", "delete"}:
                            responses = op.get("responses", {})
                            assert "400" in responses, f"Missing 400 on {method} {path_str}"
                            assert "401" in responses, f"Missing 401 on {method} {path_str}"
                            assert "403" in responses, f"Missing 403 on {method} {path_str}"

        assert checked_prefixes == {"/api/v1/auth/", "/api/v1/accounts/", "/api/v1/orders/", "/api/v1/wallets/"}

        # Verify 409 Conflict + expected_updated_at documented on settings PUT endpoints
        for cfg_path in ("/api/v1/support/system/config/", "/api/v1/support/customer-app-config/"):
            put_op = schema["paths"][cfg_path]["put"]
            assert "409" in put_op["responses"], f"Missing 409 on PUT {cfg_path}"
            props = put_op["requestBody"]["content"]["application/json"]["schema"]["properties"]
            assert "expected_updated_at" in props, f"Missing expected_updated_at on PUT {cfg_path}"

        # Verify Idempotency-Key header documented on financial mutation endpoints
        for fin_path in ("/api/v1/wallets/admin/manual-topup/", "/api/v1/billing/admin/merchant-payouts/"):
            post_op = schema["paths"][fin_path]["post"]
            header_names = {p.get("name") for p in post_op.get("parameters", []) if p.get("in") == "header"}
            assert "Idempotency-Key" in header_names, f"Missing Idempotency-Key header on POST {fin_path}"


@pytest.mark.django_db
def test_swagger_and_schema_protected_in_production():
    with override_settings(DEBUG=False, APP_ENV="production"):
        anon_client = APIClient()
        assert anon_client.get("/api/schema/").status_code == 401
        assert anon_client.get("/api/docs/").status_code == 401

        customer = _create_user_with_role("+9647709911003", RoleCode.CUSTOMER)
        customer_client = APIClient()
        customer_client.force_authenticate(user=customer)
        assert customer_client.get("/api/schema/").status_code == 403
        assert customer_client.get("/api/docs/").status_code == 403

        admin = _create_user_with_role("+9647709911004", RoleCode.ADMIN_SUPER, is_staff=True)
        admin_client = APIClient()
        admin_client.force_authenticate(user=admin)
        assert admin_client.get("/api/schema/").status_code == 200
        assert admin_client.get("/api/docs/").status_code == 200


@pytest.mark.django_db
def test_django_portal_has_no_hardcoded_localhost_urls():
    client = APIClient()
    res = client.get("/")
    assert res.status_code == 200
    body = res.content.decode("utf-8")
    assert "127.0.0.1" not in body
    assert "localhost" not in body


@pytest.mark.django_db
def test_limited_admin_gets_403_for_unauthorized_reads_and_writes():
    from apps.accounts.models import Permission, UserPermissionOverride
    from apps.accounts.rbac import ensure_default_rbac

    ensure_default_rbac()
    limited_admin = _create_user_with_role("+9647709911010", RoleCode.ADMIN_SUPPORT, is_staff=True)
    # Explicitly revoke live_chat.view so this admin only has support permissions
    for code in ("customer_app.view", "customer_app.manage", "map.view", "map.manage", "settings.view", "settings.manage", "live_chat.view"):
        perm = Permission.objects.filter(code=code).first()
        if perm:
            UserPermissionOverride.objects.update_or_create(
                user=limited_admin, permission=perm, defaults={"is_granted": False}
            )

    client = APIClient()
    client.force_authenticate(user=limited_admin)

    assert client.get("/api/v1/support/customer-app-config/").status_code == 403
    assert client.put("/api/v1/support/customer-app-config/", {"config": {}}, format="json").status_code == 403
    assert client.get("/api/v1/support/system/config/").status_code == 403
    assert client.put("/api/v1/support/system/config/", {"general": {}}, format="json").status_code == 403
    assert client.get("/api/v1/dispatch/live-riders/").status_code == 403
    assert client.get("/api/v1/dispatch/admin/pricing-and-zones/").status_code == 403
    assert client.put("/api/v1/dispatch/admin/pricing-and-zones/", {"zones": []}, format="json").status_code == 403
    assert client.get("/api/v1/messaging/live-chat/admin/summary/").status_code == 403


@pytest.mark.django_db
def test_customer_app_config_masks_secrets_on_read_and_preserves_on_write():
    admin = _create_user_with_role("+9647709911011", RoleCode.ADMIN_SUPER, is_staff=True)
    client = APIClient()
    client.force_authenticate(user=admin)

    initial_payload = {
        "branding": {"appName": "جيبلي"},
        "integrations": {"geminiApiKey": "initial-key-value", "mapsEnabled": True},
        "oauth": {"facebookAppSecret": "initial-fb-val", "googleEnabled": True},
    }
    put_res = client.put("/api/v1/support/customer-app-config/", {"config": initial_payload}, format="json")
    assert put_res.status_code == 200
    assert put_res.json()["data"]["config"]["integrations"]["geminiApiKey"] == "••••••••"
    assert put_res.json()["data"]["config"]["oauth"]["facebookAppSecret"] == "••••••••"

    get_res = client.get("/api/v1/support/customer-app-config/")
    assert get_res.status_code == 200
    assert get_res.json()["data"]["config"]["integrations"]["geminiApiKey"] == "••••••••"
    assert get_res.json()["data"]["config"]["oauth"]["facebookAppSecret"] == "••••••••"

    # Re-saving with masked placeholders must preserve original stored secrets
    update_res = client.put(
        "/api/v1/support/customer-app-config/",
        {
            "config": {
                "branding": {"appName": "جيبلي المحدّث"},
                "integrations": {"geminiApiKey": "••••••••", "mapsEnabled": False},
                "oauth": {"facebookAppSecret": "", "googleEnabled": True},
            }
        },
        format="json",
    )
    assert update_res.status_code == 200
    stored = SystemSetting.objects.get(key=CUSTOMER_APP_CONFIG_KEY).value_json
    assert stored["branding"]["appName"] == "جيبلي المحدّث"
    assert stored["integrations"]["geminiApiKey"] == "initial-key-value"
    assert stored["oauth"]["facebookAppSecret"] == "initial-fb-val"

    # Explicitly providing a new secret value replaces it
    rotate_res = client.put(
        "/api/v1/support/customer-app-config/",
        {
            "config": {
                "branding": {"appName": "جيبلي المحدّث"},
                "integrations": {"geminiApiKey": "rotated-key-value", "mapsEnabled": False},
                "oauth": {"facebookAppSecret": "••••••••", "googleEnabled": True},
            }
        },
        format="json",
    )
    assert rotate_res.status_code == 200
    stored_after = SystemSetting.objects.get(key=CUSTOMER_APP_CONFIG_KEY).value_json
    assert stored_after["integrations"]["geminiApiKey"] == "rotated-key-value"
    assert stored_after["oauth"]["facebookAppSecret"] == "initial-fb-val"


@pytest.mark.django_db
def test_rider_simulation_blocked_in_production_and_for_non_super_admin():
    super_admin = _create_user_with_role("+9647709911012", RoleCode.ADMIN_SUPER, is_staff=True)
    ops_admin = _create_user_with_role("+9647709911013", RoleCode.ADMIN_OPS, is_staff=True)

    super_client = APIClient()
    super_client.force_authenticate(user=super_admin)

    with override_settings(DEBUG=False, APP_ENV="production", ENABLE_DEV_RIDER_SIMULATION=False):
        res = super_client.post("/api/v1/dispatch/live-riders/simulate-step/", {}, format="json")
        assert res.status_code == 403

    ops_client = APIClient()
    ops_client.force_authenticate(user=ops_admin)
    with override_settings(DEBUG=True, APP_ENV="development", ENABLE_DEV_RIDER_SIMULATION=True):
        res_ops = ops_client.post("/api/v1/dispatch/live-riders/simulate-step/", {}, format="json")
        assert res_ops.status_code == 403


@pytest.mark.django_db
def test_customer_wallet_adjust_is_idempotent_with_key():
    admin = _create_user_with_role("+9647709911014", RoleCode.ADMIN_SUPER, is_staff=True)
    customer = _create_user_with_role("+9647709911015", RoleCode.CUSTOMER)

    client = APIClient()
    client.force_authenticate(user=admin)

    payload = {"entry_type": "CREDIT", "amount_iqd": 15000, "description": "تعويض تجريبي"}
    r1 = client.post(
        f"/api/v1/accounts/admin/customers/{customer.id}/wallet-adjust/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="idem-test-001",
    )
    assert r1.status_code == 200
    assert r1.json()["data"]["available_balance_iqd"] == 15000

    # Retrying with the exact same Idempotency-Key must NOT double-credit
    r2 = client.post(
        f"/api/v1/accounts/admin/customers/{customer.id}/wallet-adjust/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="idem-test-001",
    )
    assert r2.status_code == 200
    assert r2.json()["data"]["available_balance_iqd"] == 15000
    assert r1.json()["data"]["entry"]["id"] == r2.json()["data"]["entry"]["id"]


@pytest.mark.django_db
def test_settings_optimistic_concurrency_returns_409_on_stale_version():
    admin = _create_user_with_role("+9647709911016", RoleCode.ADMIN_SUPER, is_staff=True)
    client = APIClient()
    client.force_authenticate(user=admin)

    # 1. General platform system config
    g1 = client.get("/api/v1/support/system/config/")
    assert g1.status_code == 200
    v1 = g1.json()["data"]["updated_at"]

    p1 = client.put(
        "/api/v1/support/system/config/",
        {"general": {"platform_name_ar": "جيبلي 1"}, "expected_updated_at": v1},
        format="json",
    )
    assert p1.status_code == 200
    v2 = p1.json()["data"]["updated_at"]
    assert v2

    # Saving again with stale v1 (or any outdated timestamp) must fail with 409
    stale_res = client.put(
        "/api/v1/support/system/config/",
        {"general": {"platform_name_ar": "جيبلي قديم"}, "expected_updated_at": "2020-01-01T00:00:00+00:00"},
        format="json",
    )
    assert stale_res.status_code == 409
    assert stale_res.json()["error"]["code"] == "CONFLICT"

    # 2. Customer App config
    c_put = client.put(
        "/api/v1/support/customer-app-config/",
        {"config": {"branding": {"appName": "جيبلي 1"}}},
        format="json",
    )
    assert c_put.status_code == 200

    c_stale = client.put(
        "/api/v1/support/customer-app-config/",
        {
            "config": {"branding": {"appName": "جيبلي قديم"}},
            "expected_updated_at": "2020-01-01T00:00:00+00:00",
        },
        format="json",
    )
    assert c_stale.status_code == 409
    assert c_stale.json()["error"]["code"] == "CONFLICT"


@pytest.mark.django_db
def test_manual_topup_and_payout_idempotency_prevents_duplicates():
    from apps.merchants.models import MerchantProfile, MerchantStore
    from apps.wallets.models import TopUpRequest, Wallet
    from apps.wallets.services import get_or_create_wallet

    admin = _create_user_with_role("+9647709911017", RoleCode.ADMIN_SUPER, is_staff=True)
    customer = _create_user_with_role("+9647709911018", RoleCode.CUSTOMER)
    wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=customer)

    client = APIClient()
    client.force_authenticate(user=admin)

    # 1. Manual top-up replay with same Idempotency-Key must NOT double-credit
    topup_payload = {
        "wallet_id": str(wallet.id),
        "amount_iqd": 25000,
        "method": "CASH_OFFICE",
        "channel_source": "ADMIN_MANUAL",
        "reference_note": "شحن اختباري",
        "send_notification": False,
        "submit_as_pending": False,
    }
    t1 = client.post(
        "/api/v1/wallets/admin/manual-topup/",
        topup_payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="topup-idem-xyz",
    )
    assert t1.status_code in (200, 201)
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 25000

    t2 = client.post(
        "/api/v1/wallets/admin/manual-topup/",
        topup_payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="topup-idem-xyz",
    )
    assert t2.status_code == 200
    assert t2.json()["data"].get("idempotent_replay") is True
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 25000
    assert TopUpRequest.objects.filter(wallet=wallet).count() == 1

    # 2. Merchant payout replay with same Idempotency-Key must NOT duplicate payout record
    merchant_user = _create_user_with_role("+9647709911019", RoleCode.MERCHANT_OWNER)
    merchant_profile, _ = MerchantProfile.objects.get_or_create(
        user=merchant_user, defaults={"business_name": "مطعم اختبار"}
    )
    store = MerchantStore.objects.create(
        merchant=merchant_profile,
        name_ar="مطعم اختبار",
        name_en="Test Store",
        store_type="RESTAURANT",
    )
    payout_payload = {
        "store_id": str(store.id),
        "amount_iqd": 50000,
        "method": "CASH_OFFICE",
        "reference": "REF-100",
        "note": "صرف اختباري",
    }
    p1 = client.post(
        "/api/v1/billing/admin/merchant-payouts/",
        payout_payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="payout-idem-xyz",
    )
    assert p1.status_code == 201
    p2 = client.post(
        "/api/v1/billing/admin/merchant-payouts/",
        payout_payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY="payout-idem-xyz",
    )
    assert p2.status_code == 200
    assert p2.json()["data"].get("idempotent_replay") is True
    assert p1.json()["data"]["payout"]["id"] == p2.json()["data"]["payout"]["id"]


@pytest.mark.django_db
def test_server_pagination_envelope_and_openapi_list_documentation():
    admin = _create_user_with_role("+9647709911020", RoleCode.ADMIN_SUPER, is_staff=True)
    for idx in range(5):
        _create_user_with_role(f"+96477099111{idx:02d}", RoleCode.CUSTOMER)

    client = APIClient()
    client.force_authenticate(user=admin)

    # Verify page & page_size pagination metadata (count, next, previous, page, total_pages)
    res_p1 = client.get("/api/v1/accounts/admin/customers/?page=1&page_size=2")
    assert res_p1.status_code == 200
    body_p1 = res_p1.json()
    assert len(body_p1["data"]) == 2
    pg = body_p1["meta"]["pagination"]
    assert pg["count"] >= 5
    assert pg["total_items"] == pg["count"]
    assert pg["page"] == 1
    assert pg["page_size"] == 2
    assert pg["total_pages"] >= 3
    assert pg["next"] is not None
    assert pg["previous"] is None

    # Verify paginated APIView endpoints (stores, ledger, campaigns) also return full pagination metadata
    for ep in (
        "/api/v1/merchants/admin/stores/?page=1&page_size=10",
        "/api/v1/wallets/admin/ledger/?page=1&page_size=10",
        "/api/v1/notifications/admin/campaigns/?page=1&page_size=10",
        "/api/v1/accounts/admin/audit-logs/?page=1&page_size=10",
        "/api/v1/orders/?page=1&page_size=10",
        "/api/v1/support/tickets/?page=1&page_size=10",
    ):
        r = client.get(ep)
        assert r.status_code == 200, f"Unexpected status on {ep}: {r.status_code}"
        pmeta = r.json()["meta"]["pagination"]
        for key in ("count", "next", "previous", "page", "page_size", "total_items", "total_pages"):
            assert key in pmeta, f"Missing {key} in pagination meta for {ep}"

    # Verify OpenAPI schema documents page/page_size/search + PaginatedListResponse + 14+ financial Idempotency-Key endpoints
    with override_settings(DEBUG=True, APP_ENV="development"):
        schema_res = client.get("/api/schema/?format=json")
        assert schema_res.status_code == 200
        schema = schema_res.json()

        assert "PaginatedListResponse" in schema["components"]["schemas"]
        pag_props = schema["components"]["schemas"]["PaginatedListResponse"]["properties"]
        for k in ("count", "next", "previous", "results"):
            assert k in pag_props

        for list_path in (
            "/api/v1/orders/",
            "/api/v1/accounts/admin/customers/",
            "/api/v1/accounts/admin/riders/",
            "/api/v1/merchants/admin/stores/",
            "/api/v1/wallets/admin/ledger/",
            "/api/v1/support/tickets/",
            "/api/v1/accounts/admin/audit-logs/",
            "/api/v1/notifications/admin/campaigns/",
        ):
            get_op = schema["paths"][list_path]["get"]
            qnames = {p.get("name") for p in get_op.get("parameters", []) if p.get("in") == "query"}
            assert {"page", "page_size", "search"}.issubset(qnames), f"Missing pagination params on {list_path}"

        idempotent_ops = 0
        for p_str, p_item in schema["paths"].items():
            post_op = p_item.get("post") if isinstance(p_item, dict) else None
            if isinstance(post_op, dict):
                headers = {p.get("name") for p in post_op.get("parameters", []) if p.get("in") == "header"}
                if "Idempotency-Key" in headers:
                    idempotent_ops += 1
        assert idempotent_ops >= 14, f"Expected >= 14 financial endpoints with Idempotency-Key, found {idempotent_ops}"


@pytest.mark.django_db
def test_inbox_pagination_cms_migration_and_zone_city_id_linking():
    from apps.dispatch.pricing_zones import save_dispatch_zones
    from apps.merchants.models import City
    from apps.support.models import CMSPage, Coupon, FAQItem

    admin = _create_user_with_role("+9647709911030", RoleCode.ADMIN_SUPER, is_staff=True)
    client = APIClient()
    client.force_authenticate(user=admin)

    # 1. Platform inbox pagination (page & page_size, no silent limit=100)
    inbox_res = client.get("/api/v1/notifications/admin/inbox/?page=1&page_size=10")
    assert inbox_res.status_code == 200
    inbox_data = inbox_res.json()["data"]
    assert "pagination" in inbox_data
    for k in ("count", "next", "previous", "page", "page_size", "total_items", "total_pages"):
        assert k in inbox_data["pagination"]

    # 2. Lossless CMS migration from customer_app_full_config JSON
    SystemSetting.objects.update_or_create(
        key=CUSTOMER_APP_CONFIG_KEY,
        defaults={
            "is_public": False,
            "value_json": {
                "coupons": {"items": [{"code": "JEEBLI10", "type": "percent", "value": 10, "active": True}]},
                "support": {"faqs": [{"q": "كيف أطلب؟", "a": "اختر المتجر والمنتجات."}]},
                "legal": {"privacyPolicy": "سياسة الخصوصية الكاملة"},
            },
        },
    )
    mig_res = client.post("/api/v1/support/cms/migrate-from-customer-app/", {}, format="json")
    assert mig_res.status_code == 200
    mig_data = mig_res.json()["data"]
    assert mig_data["source_of_truth"] == "dedicated_cms_tables"
    assert mig_data["zero_loss_verified"] is True
    assert "before" in mig_data and "after" in mig_data and "migrated" in mig_data
    assert mig_data["after"]["coupons"] >= mig_data["before"]["coupons"] + 1
    assert Coupon.objects.filter(code="JEEBLI10").exists()
    assert FAQItem.objects.filter(question_ar="كيف أطلب؟").exists()
    assert CMSPage.objects.filter(slug="privacypolicy").exists()

    # 2b. Customer App config & public content-bundle read unified CMS tables as source of truth
    cfg_res = client.get("/api/v1/support/customer-app-config/")
    assert cfg_res.status_code == 200
    cfg_body = cfg_res.json()["data"]["config"]
    assert cfg_body.get("cms_source_of_truth") is True
    assert any(c.get("code") == "JEEBLI10" for c in cfg_body.get("cms", {}).get("coupons", []))

    bundle_res = client.get("/api/v1/support/public/content-bundle/?audience=CUSTOMER")
    assert bundle_res.status_code == 200
    bundle_data = bundle_res.json()["data"]
    assert any(c.get("code") == "JEEBLI10" for c in bundle_data.get("active_coupons", []))
    assert any(f.get("question_ar") == "كيف أطلب؟" for f in bundle_data.get("faqs", []))
    assert any(p.get("slug") == "privacypolicy" for p in bundle_data.get("pages", []))

    # 3. Zones auto-link city_id UUID from City table (not text-only)
    baghdad, _ = City.objects.get_or_create(name_ar="بغداد", defaults={"name_en": "Baghdad", "is_active": True})
    saved_zones = save_dispatch_zones(
        [{"id": "z-1", "name_ar": "المنصور", "city_name": "بغداد", "center_lat": 33.31, "center_lng": 44.34, "radius_km": 2.0}]
    )
    assert saved_zones[0]["city_id"] == str(baghdad.id)

    # 4. Orders server-side CSV export & OpenAPI write contracts (0 missing requestBody / 0 missing 2xx content)
    exp_res = client.get("/api/v1/orders/export/")
    assert exp_res.status_code == 200
    assert "text/csv" in exp_res.get("Content-Type", "")

    schema_res = client.get("/api/schema/?format=json")
    assert schema_res.status_code == 200
    paths = schema_res.json().get("paths", {})
    assert "requestBody" in paths["/api/v1/catalog/stores/{store_id}/products/import/"]["post"]
    assert "requestBody" in paths["/api/v1/billing/subscriptions/manual-activate/"]["post"]
    assert "200" in paths["/api/v1/support/cms/migrate-from-customer-app/"]["post"]["responses"]
    assert "requestBody" in paths["/api/v1/support/customer-app-config/"]["put"]
    missing_req = []
    missing_ok_content = []
    for p, item in paths.items():
        if not p.startswith("/api/v1/"):
            continue
        for m in ("post", "put", "patch"):
            op = item.get(m)
            if not isinstance(op, dict):
                continue
            if not op.get("requestBody", {}).get("content"):
                missing_req.append((m, p))
            resps = op.get("responses", {})
            ok_codes = [c for c in resps if c.startswith("2") and c != "204"]
            if not ok_codes or not any(resps[c].get("content") for c in ok_codes):
                missing_ok_content.append((m, p))
    assert missing_req == [], f"Write ops missing requestBody: {missing_req}"
    assert missing_ok_content == [], f"Write ops missing 2xx content: {missing_ok_content}"
