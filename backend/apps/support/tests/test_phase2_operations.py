"""Phase 2 Acceptance Tests: Live Restaurant + Rider Loop, Atomic Accept, Timeouts/Escalation,
Push Device Registry, Strict Role Isolation (403), COD Cash Cap, Pilot Flags & Health Ready."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, MerchantProfile, RiderProfile, Role, RoleCode, User, UserRole
from apps.dispatch.escalation import run_timeouts_and_escalations_sweep
from apps.dispatch.models import DeliveryProof, OrderAssignment
from apps.merchants.models import MerchantStore, StoreBranch
from apps.notifications.fcm_service import is_fcm_configured, send_role_push
from apps.notifications.models import DeviceToken, Notification
from apps.orders.models import Order, OrderStatusHistory
from apps.support.models import SystemSetting
from apps.wallets.models import Wallet, WalletLedger


def _auth(user: User) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.fixture
def phase2_env(db):
    with override_settings(
        DEBUG=True,
        PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    ):
        call_command("seed_release_test_data")
    super_admin = User.objects.get(phone="+9647709990001")
    merchant_owner = User.objects.get(phone="+9647709990003")
    rider1_user = User.objects.get(phone="+9647709990004")
    customer1 = User.objects.get(phone="+9647709990005")
    store1 = MerchantStore.objects.get(name_ar="TEST مطعم الاختبار")
    branch1 = StoreBranch.objects.get(store=store1, name="TEST الفرع الرئيسي")
    rider1 = RiderProfile.objects.get(user=rider1_user)
    rider1.status = RiderProfile.Status.ACTIVE
    rider1.is_online = True
    rider1.save(update_fields=["status", "is_online", "updated_at"])

    # Create a second TEST rider for race & reassignment tests
    rider2_user, _ = User.objects.get_or_create(
        phone="+9647709990006",
        defaults={"full_name": "TEST مندوب ثاني", "email": "test.rider2@test.jeebli.local", "is_active": True},
    )
    rider_role, _ = Role.objects.get_or_create(code=RoleCode.RIDER, defaults={"name_ar": "مندوب", "name_en": "Rider"})
    UserRole.objects.get_or_create(user=rider2_user, role=rider_role)
    rider2, _ = RiderProfile.objects.get_or_create(
        user=rider2_user,
        defaults={"status": RiderProfile.Status.ACTIVE, "is_online": True, "vehicle_type": "MOTORCYCLE"},
    )
    rider2.status = RiderProfile.Status.ACTIVE
    rider2.is_online = True
    rider2.save(update_fields=["status", "is_online", "updated_at"])
    Wallet.objects.get_or_create(
        owner_user=rider2_user,
        wallet_type=Wallet.WalletType.RIDER,
        defaults={"available_balance_iqd": 0, "credit_limit_iqd": 150_000, "currency": "IQD"},
    )

    return {
        "admin": super_admin,
        "merchant": merchant_owner,
        "rider1_user": rider1_user,
        "rider1": rider1,
        "rider2_user": rider2_user,
        "rider2": rider2,
        "customer1": customer1,
        "store1": store1,
        "branch1": branch1,
    }


def _create_partner_order(customer_client: APIClient, branch: StoreBranch, idem: str) -> dict:
    res = customer_client.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(branch.id),
            "items": [{"item_name_snapshot": "TEST برغر كلاسيك", "quantity": 1, "unit_price_iqd": 8000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST المنصور"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY=idem,
    )
    assert res.status_code in (200, 201), res.json()
    return res.json()["data"]


@pytest.mark.django_db
def test_phase2_full_live_loop_customer_merchant_rider_proof(phase2_env):
    """Full TEST loop: customer orders -> merchant accepts w/ prep time -> prepares -> ready -> rider accepts -> picks up -> delivers w/ proof."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    rider_c = _auth(phase2_env["rider1_user"])
    store_id = phase2_env["store1"].id

    ord_data = _create_partner_order(cust_c, phase2_env["branch1"], "p2-full-loop-1")
    oid = ord_data["id"]

    # Reject unknown extra fields on merchant portal order status (strict contract)
    extra_res = merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "MERCHANT_ACCEPTED", "prep_time_minutes": 25, "unexpected_field": "hack"},
        format="json",
    )
    assert extra_res.status_code == 400

    # Merchant accepts with prep time 25 min
    r_acc = merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "MERCHANT_ACCEPTED", "prep_time_minutes": 25},
        format="json",
    )
    assert r_acc.status_code == 200
    assert r_acc.json()["data"]["prep_time_minutes"] == 25

    # Merchant prepares -> ready
    assert merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "PREPARING"},
        format="json",
    ).status_code == 200
    assert merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "READY_FOR_PICKUP"},
        format="json",
    ).status_code == 200

    # Rider accepts atomically -> transitions -> delivery proof -> delivered
    assert rider_c.post(f"/api/v1/dispatch/orders/{oid}/accept/", {}, format="json").status_code == 200
    for st in ("EN_ROUTE_TO_PICKUP", "PICKED_UP", "EN_ROUTE_TO_CUSTOMER"):
        assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": st}, format="json").status_code == 200

    proof_res = rider_c.post(
        f"/api/v1/dispatch/orders/{oid}/proof/",
        {"task_type": "DROPOFF", "proof_type": "SIGNATURE", "address_text": "TEST المنصور"},
        format="json",
    )
    assert proof_res.status_code in (200, 201)
    assert DeliveryProof.objects.filter(delivery_task__order_id=oid).exists()

    assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "DELIVERED", "note": "تم التسليم بإثبات"}, format="json").status_code == 200

    # Customer sees final DELIVERED status
    c_view = cust_c.get(f"/api/v1/orders/{oid}/")
    assert c_view.status_code == 200
    assert c_view.json()["data"]["status"] == "DELIVERED"


@pytest.mark.django_db
def test_phase2_merchant_timeout_triggers_escalation_and_admin_alert(phase2_env):
    """Merchant not responding within deadline triggers audited escalation and admin alert."""
    cust_c = _auth(phase2_env["customer1"])
    ord_data = _create_partner_order(cust_c, phase2_env["branch1"], "p2-merch-timeout-1")
    oid = ord_data["id"]

    # Backdate created_at beyond 5-min merchant deadline
    Order.objects.filter(id=oid).update(created_at=timezone.now() - timedelta(minutes=10))
    summary = run_timeouts_and_escalations_sweep(merchant_timeout_min=5)
    assert ord_data["order_number"] in summary["merchant_escalated"]
    assert AdminAuditLog.objects.filter(action="ORDER_MERCHANT_TIMEOUT_ESCALATED", entity_id=str(oid)).exists()
    assert Notification.objects.filter(event_type="MERCHANT_TIMEOUT_ESCALATION", action_url=f"jeebli://orders/{oid}").exists()

    # Stuck order in PREPARING > 20 min also triggers admin alert & audit
    Order.objects.filter(id=oid).update(status=Order.Status.PREPARING, updated_at=timezone.now() - timedelta(minutes=30))
    stuck_summary = run_timeouts_and_escalations_sweep(stuck_stage_min=20)
    assert ord_data["order_number"] in stuck_summary["stuck_escalated"]
    assert AdminAuditLog.objects.filter(action="ORDER_STUCK_ESCALATED", entity_id=str(oid)).exists()
    assert Notification.objects.filter(event_type="ORDER_STUCK_ESCALATION", action_url=f"jeebli://orders/{oid}").exists()


@pytest.mark.django_db
def test_phase2_atomic_rider_accept_only_one_wins(phase2_env):
    """Two riders accepting the same order: exactly one wins, loser receives 400 without mutating order."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    r1_c = _auth(phase2_env["rider1_user"])
    r2_c = _auth(phase2_env["rider2_user"])
    store_id = phase2_env["store1"].id

    ord_data = _create_partner_order(cust_c, phase2_env["branch1"], "p2-atomic-race-1")
    oid = ord_data["id"]
    merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}", {"status": "READY_FOR_PICKUP"}, format="json")

    res1 = r1_c.post(f"/api/v1/dispatch/orders/{oid}/accept/", {}, format="json")
    res2 = r2_c.post(f"/api/v1/dispatch/orders/{oid}/accept/", {}, format="json")
    assert res1.status_code == 200
    assert res2.status_code == 409
    assert OrderAssignment.objects.filter(order_id=oid, status=OrderAssignment.Status.ACCEPTED).count() == 1
    assert Order.objects.get(id=oid).rider_id == phase2_env["rider1"].id


@pytest.mark.django_db
def test_phase2_rider_reject_and_offer_timeout_auto_reassign(phase2_env):
    """Rider rejection (mandatory reason) and offer timeout automatically re-offer to next eligible rider."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    r1_c = _auth(phase2_env["rider1_user"])
    store_id = phase2_env["store1"].id

    ord_data = _create_partner_order(cust_c, phase2_env["branch1"], "p2-reject-reassign-1")
    oid = ord_data["id"]
    merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}", {"status": "READY_FOR_PICKUP"}, format="json")

    # Reject without reason -> 400
    assert r1_c.post(f"/api/v1/dispatch/orders/{oid}/reject/", {"reason": ""}, format="json").status_code == 400

    # Reject with reason -> auto-reoffers to rider2
    rej_res = r1_c.post(f"/api/v1/dispatch/orders/{oid}/reject/", {"reason": "ازدحام شديد"}, format="json")
    assert rej_res.status_code == 200
    assert rej_res.json()["data"]["reoffered_to_rider_id"] == str(phase2_env["rider2"].id)
    assert AdminAuditLog.objects.filter(action="RIDER_REJECTED_AUTO_REASSIGNED", entity_id=str(oid)).exists()

    # Expire rider2's offer -> watchdog marks EXPIRED and audits
    offer2 = OrderAssignment.objects.get(id=rej_res.json()["data"]["next_offer_id"])
    OrderAssignment.objects.filter(id=offer2.id).update(offered_at=timezone.now() - timedelta(minutes=10))
    sweep = run_timeouts_and_escalations_sweep(rider_timeout_min=3)
    assert ord_data["order_number"] in sweep["rider_reassigned"]
    offer2.refresh_from_db()
    assert offer2.status == OrderAssignment.Status.EXPIRED


@pytest.mark.django_db
def test_phase2_strict_role_isolation_403(phase2_env):
    """Another merchant, another rider, and another customer are strictly blocked (403/404) from foreign orders."""
    cust1_c = _auth(phase2_env["customer1"])
    ord_data = _create_partner_order(cust1_c, phase2_env["branch1"], "p2-isolation-1")
    oid = ord_data["id"]

    # Create a second merchant + store
    other_merch = User.objects.create_user(phone="+9647709990091", password="TestOtherPass99!", full_name="TEST تاجر آخر")
    m_role, _ = Role.objects.get_or_create(code=RoleCode.MERCHANT_OWNER, defaults={"name_ar": "تاجر", "name_en": "Merchant"})
    UserRole.objects.get_or_create(user=other_merch, role=m_role)
    mp, _ = MerchantProfile.objects.get_or_create(user=other_merch, defaults={"business_name": "TEST متجر آخر"})
    other_store = MerchantStore.objects.create(merchant=mp, name_ar="TEST متجر آخر", name_en="TEST Other Store")
    other_merch_c = _auth(other_merch)

    # Other merchant cannot touch store1's order -> 403
    r_m = other_merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={other_store.id}",
        {"status": "MERCHANT_ACCEPTED"},
        format="json",
    )
    assert r_m.status_code == 403

    # Other rider cannot transition unassigned/foreign order -> 403/404
    r_r = _auth(phase2_env["rider2_user"]).post(
        f"/api/v1/orders/{oid}/transition/", {"status": "PICKED_UP"}, format="json"
    )
    assert r_r.status_code in (403, 404)

    # Other customer cannot read customer1's order -> 403/404
    other_cust = User.objects.create_user(phone="+9647709990092", password="TestOtherPass99!", full_name="TEST عميل آخر")
    r_c = _auth(other_cust).get(f"/api/v1/orders/{oid}/")
    assert r_c.status_code in (403, 404)


@pytest.mark.django_db
def test_phase2_push_device_registry_revocation_and_fcm_honesty(phase2_env):
    """Device registration works per role, logout revokes token, and Push remains publicly false without Firebase env."""
    cust_c = _auth(phase2_env["customer1"])
    reg = cust_c.post(
        "/api/v1/notifications/devices/register/",
        {"token": "fcm_test_token_device_1234567890", "role": "CUSTOMER", "platform": "ANDROID", "device_id": "dev-a"},
        format="json",
    )
    assert reg.status_code in (200, 201)
    assert DeviceToken.objects.filter(user=phase2_env["customer1"], is_active=True).exists()

    # Push creates auditable in-app Notification even when FCM env is not configured
    notif = send_role_push(
        user=phase2_env["customer1"],
        role=DeviceToken.Role.CUSTOMER,
        event_type="TEST_PUSH_AUDIT",
        title_ar="اختبار إشعار",
        body_ar="رسالة اختبار",
    )
    assert notif.provider_response.get("in_app_fallback") is True
    assert is_fcm_configured() is False

    # Logout revokes registered device tokens
    assert cust_c.post("/api/v1/auth/logout/", {"all_devices": False}, format="json").status_code == 200
    assert not DeviceToken.objects.filter(user=phase2_env["customer1"], is_active=True).exists()


@pytest.mark.django_db
def test_phase2_merchant_accept_network_retry_idempotent_no_duplicate(phase2_env):
    """Retrying merchant accept after dropped response returns idempotent_replay=True without duplicating history."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    store_id = phase2_env["store1"].id

    ord_data = _create_partner_order(cust_c, phase2_env["branch1"], "p2-merch-retry-1")
    oid = ord_data["id"]

    r1 = merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "MERCHANT_ACCEPTED", "prep_time_minutes": 20},
        format="json",
    )
    hist_after_1 = OrderStatusHistory.objects.filter(order_id=oid, to_status="MERCHANT_ACCEPTED").count()
    r2 = merch_c.patch(
        f"/api/v1/merchants/portal/orders/{oid}/status/?store_id={store_id}",
        {"status": "MERCHANT_ACCEPTED", "prep_time_minutes": 20},
        format="json",
    )
    hist_after_2 = OrderStatusHistory.objects.filter(order_id=oid, to_status="MERCHANT_ACCEPTED").count()
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r2.json()["data"].get("idempotent_replay") is True
    assert hist_after_1 == hist_after_2 == 1


@pytest.mark.django_db
def test_phase2_rider_cod_cash_limit_blocks_new_orders_and_matches_ledger(phase2_env):
    """Rider at COD cash cap is blocked from new orders and earnings match WalletLedger."""
    rider1_user = phase2_env["rider1_user"]
    r_wallet = Wallet.objects.get(owner_user=rider1_user, wallet_type=Wallet.WalletType.RIDER)
    r_wallet.credit_limit_iqd = 100_000
    r_wallet.held_balance_iqd = 100_000
    r_wallet.save(update_fields=["credit_limit_iqd", "held_balance_iqd", "updated_at"])

    WalletLedger.objects.create(
        wallet=r_wallet,
        entry_type=WalletLedger.EntryType.CREDIT,
        amount_iqd=12_500,
        balance_after_iqd=r_wallet.available_balance_iqd + 12_500,
        idempotency_key="p2-rider-earn-ledger-1",
        description="TEST rider earnings",
    )

    r1_c = _auth(rider1_user)
    sum_res = r1_c.get("/api/v1/dispatch/rider/summary/")
    assert sum_res.status_code == 200
    sdata = sum_res.json()["data"]
    assert sdata["at_cash_limit"] is True
    assert sdata["held_cash_iqd"] == 100_000
    assert sdata["earnings_iqd"] >= 12_500

    # Available orders blocked
    avail = r1_c.get("/api/v1/dispatch/available-orders/")
    assert avail.status_code == 200
    assert avail.json()["data"] == []

    # Direct accept rejected with 400
    ord_data = _create_partner_order(_auth(phase2_env["customer1"]), phase2_env["branch1"], "p2-cod-cap-1")
    acc = r1_c.post(f"/api/v1/dispatch/orders/{ord_data['id']}/accept/", {}, format="json")
    assert acc.status_code == 400


@pytest.mark.django_db
def test_phase2_pilot_scope_flags_and_health_ready(phase2_env):
    """Pilot scope flags OFF -> reflected in config & rejected by API -> ON -> restored; StoreHour closed blocks orders; TEST branches hidden."""
    # 1. Verify TEST branches hidden from public /api/v1/merchants/branches/
    pub = APIClient()
    br_res = pub.get("/api/v1/merchants/branches/")
    assert br_res.status_code == 200
    br_data = br_res.json().get("data", br_res.json())
    br_rows = br_data.get("results", br_data) if isinstance(br_data, dict) else br_data
    assert not any("TEST" in (b.get("name") or "").upper() for b in (br_rows or []))

    # 2. Verify StoreHour closed-day via /api/v1/merchants/hours/ blocks new orders
    merch_c = _auth(phase2_env["merchant"])
    today_dow = timezone.localtime(timezone.now()).weekday()
    hr_res = merch_c.post(
        "/api/v1/merchants/hours/",
        {"branch": str(phase2_env["branch1"].id), "day_of_week": today_dow, "open_time": "09:00:00", "close_time": "23:00:00", "is_closed": True},
        format="json",
    )
    assert hr_res.status_code in (200, 201)
    hr_id = hr_res.json().get("data", hr_res.json())["id"]
    cust_c = _auth(phase2_env["customer1"])
    closed_ord = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(phase2_env["branch1"].id),
            "items": [{"item_name_snapshot": "TEST برغر", "quantity": 1, "unit_price_iqd": 8000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST المنصور"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-closed-hour-1",
    )
    assert closed_ord.status_code == 400
    # Also verify out-of-hours open/close window blocks orders even when is_closed=False
    now_local = timezone.localtime(timezone.now())
    closed_win_start = (now_local + timedelta(hours=2)).strftime("%H:%M:%S")
    closed_win_end = (now_local + timedelta(hours=3)).strftime("%H:%M:%S")
    assert merch_c.patch(
        f"/api/v1/merchants/hours/{hr_id}/",
        {"is_closed": False, "open_time": closed_win_start, "close_time": closed_win_end},
        format="json",
    ).status_code == 200
    out_of_hours_ord = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(phase2_env["branch1"].id),
            "items": [{"item_name_snapshot": "TEST برغر", "quantity": 1, "unit_price_iqd": 8000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST المنصور"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-outside-hours-1",
    )
    assert out_of_hours_ord.status_code == 400
    # Restore open 00:00..23:59
    assert merch_c.patch(
        f"/api/v1/merchants/hours/{hr_id}/",
        {"is_closed": False, "open_time": "00:00:00", "close_time": "23:59:59"},
        format="json",
    ).status_code == 200

    # 3. Pilot scope flags OFF -> reflected in config & blocked by API
    SystemSetting.objects.update_or_create(
        key="pilot_scope_flags",
        defaults={
            "value_json": {
                "wallet_checkout_enabled": False,
                "non_partner_purchase_enabled": False,
                "private_rider_enabled": False,
            },
            "is_public": False,
        },
    )
    cfg = pub.get("/api/v1/support/public/customer-app-config/").json()["data"]["config"]
    assert cfg["feature_flags"]["wallet_checkout_enabled"] is False
    assert cfg["feature_flags"]["non_partner_purchase_enabled"] is False
    assert cfg["feature_flags"]["private_rider_enabled"] is False

    r_priv_off = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PRIVATE_RIDER",
            "items": [{"item_name_snapshot": "TEST طرد", "quantity": 1, "unit_price_iqd": 5000}],
            "pickup_address_snapshot": {"address_text": "TEST A"},
            "dropoff_address_snapshot": {"address_text": "TEST B"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-pilot-blocked-1",
    )
    assert r_priv_off.status_code == 400

    # wallet_checkout_enabled=False -> WALLET checkout rejected even via direct API call
    r_wal_off = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(phase2_env["branch1"].id),
            "items": [{"item_name_snapshot": "TEST برغر", "quantity": 1, "unit_price_iqd": 5000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST B"},
            "payment_method": "WALLET",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-pilot-wal-blocked-1",
    )
    assert r_wal_off.status_code == 400

    # non_partner_purchase_enabled=False -> NON_PARTNER_PURCHASE rejected even via direct API call
    r_np_off = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "NON_PARTNER_PURCHASE",
            "items": [{"item_name_snapshot": "TEST مشتريات", "quantity": 1, "unit_price_iqd": 5000}],
            "pickup_address_snapshot": {"address_text": "TEST Store"},
            "dropoff_address_snapshot": {"address_text": "TEST B"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-pilot-np-blocked-1",
    )
    assert r_np_off.status_code == 400

    # 4. Pilot scope flags ON -> reflected in config & accepted again
    SystemSetting.objects.update_or_create(
        key="pilot_scope_flags",
        defaults={
            "value_json": {
                "wallet_checkout_enabled": True,
                "non_partner_purchase_enabled": True,
                "private_rider_enabled": True,
            },
            "is_public": False,
        },
    )
    cfg_on = pub.get("/api/v1/support/public/customer-app-config/").json()["data"]["config"]
    assert cfg_on["feature_flags"]["wallet_checkout_enabled"] is True
    assert cfg_on["feature_flags"]["non_partner_purchase_enabled"] is True
    assert cfg_on["feature_flags"]["private_rider_enabled"] is True
    r_priv_on = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PRIVATE_RIDER",
            "items": [{"item_name_snapshot": "TEST طرد", "quantity": 1, "unit_price_iqd": 5000}],
            "pickup_address_snapshot": {"address_text": "TEST A"},
            "dropoff_address_snapshot": {"address_text": "TEST B"},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-pilot-restored-1",
    )
    assert r_priv_on.status_code in (200, 201)

    # 5. /health/ready/ reports database + queue_cache + scheduler_last_run_at + fcm_configured
    run_timeouts_and_escalations_sweep()
    health = pub.get("/health/ready/")
    assert health.status_code == 200
    hdata = health.json()["data"]
    assert hdata["database"] == "connected"
    assert hdata["queue_cache"] == "connected"
    assert hdata["scheduler_last_run_at"] is not None
    assert hdata["fcm_configured"] is False


@pytest.mark.django_db
def test_phase2_webhook_strict_schema_hmac_and_idempotent_replay(settings, phase2_env):
    """Payment webhook enforces HMAC signature, rejects unexpected keys (400), and marks duplicates idempotent_replay=true."""
    import hashlib
    import hmac
    import json

    from apps.wallets.models import PaymentTransaction, Wallet
    from apps.wallets.providers.payment_gateway import MockPaymentGatewayVerifier

    settings.PAYMENT_WEBHOOK_SECRET = "test-only-hmac-key"
    MockPaymentGatewayVerifier.register_payment(
        external_payment_id="ext-test-wh-001",
        status="PAID",
        amount_iqd=10000,
        currency="IQD",
    )
    wallet, _ = Wallet.objects.get_or_create(
        owner_user=phase2_env["customer1"],
        wallet_type=Wallet.WalletType.CUSTOMER,
        defaults={"balance_iqd": 0},
    )
    tx = PaymentTransaction.objects.create(
        wallet=wallet,
        initiated_by=phase2_env["customer1"],
        provider=PaymentTransaction.Provider.MOCK_GATEWAY,
        amount_iqd=10000,
        status=PaymentTransaction.Status.PENDING_VERIFICATION,
        external_payment_id="ext-test-wh-001",
    )

    pub = APIClient()

    def _sign(body_bytes: bytes) -> str:
        return hmac.new(b"test-only-hmac-key", body_bytes, hashlib.sha256).hexdigest()

    # 1. Invalid HMAC signature -> 403
    bad_body = json.dumps({"external_payment_id": "ext-test-wh-001"}).encode("utf-8")
    r_bad_sig = pub.post(
        "/api/v1/wallets/payments/webhook/zaincash/",
        data=bad_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE="invalid-sig",
    )
    assert r_bad_sig.status_code == 403

    # 2. Valid HMAC but unexpected extra field -> 400 (strict contract)
    extra_body = json.dumps({"external_payment_id": "ext-test-wh-001", "injected_field": "nope"}).encode("utf-8")
    r_extra = pub.post(
        "/api/v1/wallets/payments/webhook/zaincash/",
        data=extra_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE=_sign(extra_body),
    )
    assert r_extra.status_code == 400

    # 3. Valid HMAC + allowed fields -> 200 and credits wallet once
    ok_body = json.dumps({"external_payment_id": "ext-test-wh-001", "status": "COMPLETED", "currency": "IQD"}).encode("utf-8")
    r_ok1 = pub.post(
        "/api/v1/wallets/payments/webhook/zaincash/",
        data=ok_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE=_sign(ok_body),
    )
    assert r_ok1.status_code == 200
    assert r_ok1.json()["data"]["idempotent_replay"] is False

    # 4. Duplicate webhook replay -> 200 with idempotent_replay=True and no double credit
    r_ok2 = pub.post(
        "/api/v1/wallets/payments/webhook/zaincash/",
        data=ok_body,
        content_type="application/json",
        HTTP_X_PAYMENT_SIGNATURE=_sign(ok_body),
    )
    assert r_ok2.status_code == 200
    assert r_ok2.json()["data"]["idempotent_replay"] is True
    assert r_ok2.json()["data"]["wallet_credited"] is False


@pytest.mark.django_db
def test_phase2_delivery_ledger_earnings_cod_and_strict_transitions(phase2_env):
    """DELIVERED posts rider delivery earning + COD held cash idempotently; skipping PICKED_UP->DELIVERED is rejected (400)."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    rider_c = _auth(phase2_env["rider1_user"])

    r_ord = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(phase2_env["branch1"].id),
            "items": [{"item_name_snapshot": "TEST وجبة COD", "quantity": 1, "unit_price_iqd": 12000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST الكرادة", "lat": 33.31, "lng": 44.36},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-cod-ledger-1",
    )
    assert r_ord.status_code in (200, 201)
    oid = r_ord.json()["data"]["id"]
    total_iqd = int(r_ord.json()["data"]["total_iqd"])

    assert merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/", {"status": "PREPARING", "prep_time_minutes": 10}, format="json").status_code == 200
    assert merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/", {"status": "READY_FOR_PICKUP"}, format="json").status_code == 200
    assert rider_c.post(f"/api/v1/dispatch/orders/{oid}/accept/").status_code == 200
    assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "EN_ROUTE_TO_PICKUP"}, format="json").status_code == 200
    assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "PICKED_UP"}, format="json").status_code == 200

    # Skipping EN_ROUTE_TO_CUSTOMER directly to DELIVERED -> rejected 400
    r_skip = rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "DELIVERED"}, format="json")
    assert r_skip.status_code == 400

    # Valid forward transition -> EN_ROUTE_TO_CUSTOMER -> proof -> DELIVERED
    assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "EN_ROUTE_TO_CUSTOMER"}, format="json").status_code == 200
    assert rider_c.post(
        f"/api/v1/dispatch/orders/{oid}/proof/",
        {"task_type": "DROPOFF", "proof_type": "SIGNATURE", "address_text": "TEST الكرادة"},
        format="json",
    ).status_code in (200, 201)
    assert rider_c.post(f"/api/v1/orders/{oid}/transition/", {"status": "DELIVERED", "note": "تم التسليم"}, format="json").status_code == 200

    # Summary reflects real rider earning & COD held cash
    summ = rider_c.get("/api/v1/dispatch/rider/summary/").json()["data"]
    assert summ["earnings_iqd"] >= 1000
    assert summ["held_cash_iqd"] >= total_iqd
    assert summ["active_order"] is None
    assert AdminAuditLog.objects.filter(action="ORDER_DELIVERED_SETTLED", entity_id=str(oid)).exists()


@pytest.mark.django_db
def test_phase2_offer_privacy_and_masked_contact(phase2_env):
    """Unaccepted offers redact customer_phone & exact street; masked contact notifies recipient & blocks non-assigned riders (403)."""
    cust_c = _auth(phase2_env["customer1"])
    merch_c = _auth(phase2_env["merchant"])
    rider1_c = _auth(phase2_env["rider1_user"])
    rider2_c = _auth(phase2_env["rider2_user"])

    r_ord = cust_c.post(
        "/api/v1/orders/",
        {
            "order_type": "PARTNER_STORE",
            "branch": str(phase2_env["branch1"].id),
            "items": [{"item_name_snapshot": "TEST وجبة", "quantity": 1, "unit_price_iqd": 8000, "options_snapshot": []}],
            "dropoff_address_snapshot": {"address_text": "TEST المنصور - زقاق 12 دار 5", "lat": 33.315, "lng": 44.366},
            "payment_method": "COD",
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY="p2-privacy-contact-1",
    )
    assert r_ord.status_code in (200, 201)
    oid = r_ord.json()["data"]["id"]
    merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/", {"status": "PREPARING", "prep_time_minutes": 12}, format="json")
    merch_c.patch(f"/api/v1/merchants/portal/orders/{oid}/status/", {"status": "READY_FOR_PICKUP"}, format="json")

    # 1. Offer preview BEFORE acceptance redacts customer_phone and exact house/street
    offers = rider1_c.get("/api/v1/dispatch/available-orders/").json()["data"]
    matched = [o for o in offers if str(o["id"]) == str(oid)]
    assert len(matched) == 1
    assert "customer_phone" not in matched[0]
    assert "دار 5" not in str(matched[0].get("dropoff_area", ""))
    assert matched[0]["rider_earning_iqd"] >= 1000

    # 2. Rider 1 accepts -> unexpected key rejected (400) -> sends masked arrival notice to CUSTOMER
    assert rider1_c.post(f"/api/v1/dispatch/orders/{oid}/accept/").status_code == 200
    assert rider1_c.post(
        f"/api/v1/dispatch/orders/{oid}/contact/",
        {"target": "CUSTOMER", "message_type": "ARRIVED_DROPOFF", "extra_hack": "nope"},
        format="json",
    ).status_code == 400
    r_mc = rider1_c.post(
        f"/api/v1/dispatch/orders/{oid}/contact/",
        {"target": "CUSTOMER", "message_type": "ARRIVED_DROPOFF"},
        format="json",
    )
    assert r_mc.status_code == 200
    assert r_mc.json()["data"]["masked_privacy"] is True

    # 3. Masked contact log returns entry; Rider 2 gets 403
    logs = rider1_c.get(f"/api/v1/dispatch/orders/{oid}/contact/").json()["data"]
    assert len(logs) >= 1
    assert rider2_c.post(
        f"/api/v1/dispatch/orders/{oid}/contact/",
        {"target": "CUSTOMER", "message_type": "WAITING"},
        format="json",
    ).status_code == 403


@pytest.mark.django_db
def test_phase2_dispatch_route_contract(phase2_env):
    """POST /api/v1/dispatch/route/ enforces strict schema (400 on extra keys) and returns polyline, distance_km, eta_minutes & steps."""
    rider_c = _auth(phase2_env["rider1_user"])
    assert rider_c.post(
        "/api/v1/dispatch/route/",
        {"origin_lat": 33.3128, "origin_lng": 44.3615, "dest_lat": 33.3050, "dest_lng": 44.3550, "extra": 1},
        format="json",
    ).status_code == 400
    res = rider_c.post(
        "/api/v1/dispatch/route/",
        {"origin_lat": 33.3128, "origin_lng": 44.3615, "dest_lat": 33.3050, "dest_lng": 44.3550},
        format="json",
    )
    assert res.status_code == 200
    d = res.json()["data"]
    assert "polyline" in d and len(d["polyline"]) >= 2
    assert "distance_km" in d and "eta_minutes" in d and "steps" in d
