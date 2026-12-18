"""Tests for Admin Finance Settings (ZainCash/MasterCard/WhatsApp), Manual Top-Ups, Subscriptions & Settlements."""

import io
from datetime import date

import pytest
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.billing.models import Subscription, SubscriptionPlan
from apps.notifications.models import Notification
from apps.wallets.models import Settlement, TopUpRequest, Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet


def auth_client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_admin_finance_center_zaincash_mastercard_whatsapp_and_subscriptions():
    admin = User.objects.create_user(phone="+9647705550001", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    admin_client = auth_client(admin)

    rider_user = User.objects.create_user(phone="+9647705550002", full_name="كرار المندوب")
    ensure_role_profile(rider_user, RoleCode.RIDER)
    rider_profile = rider_user.rider_profile
    rider_profile.status = RiderProfile.Status.ACTIVE
    rider_profile.save()
    rider_client = auth_client(rider_user)

    # 1. Finance settings GET & PUT (ZainCash, MasterCard, WhatsApp) + public payment-channels
    get_cfg = admin_client.get("/api/v1/wallets/admin/finance-settings/")
    assert get_cfg.status_code == 200
    assert get_cfg.json()["data"]["zaincash_enabled"] is True

    put_cfg = admin_client.put(
        "/api/v1/wallets/admin/finance-settings/",
        {
            "zaincash_wallet_number": "07801234567",
            "mastercard_card_number": "5392 1111 2222 3333",
            "whatsapp_finance_phone": "+9647801234567",
            "min_topup_iqd": 5000,
        },
        format="json",
    )
    assert put_cfg.status_code == 200
    assert put_cfg.json()["data"]["zaincash_wallet_number"] == "07801234567"

    pub_cfg = rider_client.get("/api/v1/wallets/payment-channels/")
    assert pub_cfg.status_code == 200
    assert pub_cfg.json()["data"]["zaincash"]["wallet_number"] == "07801234567"
    assert pub_cfg.json()["data"]["whatsapp"]["phone"] == "+9647801234567"

    # 2. Instant manual top-up via ZainCash + WhatsApp + receipt upload
    img_io = io.BytesIO()
    Image.new("RGB", (64, 64), color=(16, 185, 129)).save(img_io, format="PNG")
    img_io.seek(0)
    img_io.name = "zaincash_receipt.png"

    topup_res = admin_client.post(
        "/api/v1/wallets/admin/manual-topup/",
        {
            "rider_id": str(rider_profile.id),
            "amount_iqd": 50000,
            "method": "ZAIN_CASH",
            "channel_source": "WHATSAPP",
            "transfer_reference": "ZC-771122",
            "sender_phone_or_card": "07809998877",
            "reference_note": "اتفاق شحن عبر الواتساب",
            "receipt_file": img_io,
            "send_notification": "true",
        },
        format="multipart",
    )
    assert topup_res.status_code == 201
    topup_data = topup_res.json()["data"]
    assert topup_data["topup"]["status"] == "APPROVED"
    assert topup_data["topup"]["method"] == "ZAIN_CASH"
    assert topup_data["topup"]["channel_source"] == "WHATSAPP"
    assert topup_data["topup"]["receipt_display_url"]
    assert topup_data["wallet"]["available_balance_iqd"] == 50000
    assert Notification.objects.filter(user=rider_user, event_type="WALLET_TOPUP_CREDITED").exists()
    assert AdminAuditLog.objects.filter(action="MANUAL_TOPUP_COMPLETED").exists()

    wallet = Wallet.objects.get(owner_user=rider_user, wallet_type=Wallet.WalletType.RIDER)

    # 3. Wallet credit settings update
    cred_res = admin_client.patch(
        f"/api/v1/wallets/admin/wallets/{wallet.id}/settings/",
        {"allow_credit": True, "credit_limit_iqd": 30000},
        format="json",
    )
    assert cred_res.status_code == 200
    assert cred_res.json()["data"]["allow_credit"] is True
    assert cred_res.json()["data"]["credit_limit_iqd"] == 30000

    # 4. Manual Subscription Activation via MasterCard + WhatsApp AND via WALLET deduction
    plan = SubscriptionPlan.objects.create(
        code="GOLD_RIDER",
        name_ar="الباقة الذهبية الشهرية",
        name_en="Gold Monthly",
        price_iqd=25000,
        duration_days=30,
        requires_wallet_topup=False,
        charges_order_commission=False,
    )

    sub_mc = admin_client.post(
        "/api/v1/billing/subscriptions/manual-activate/",
        {
            "rider_id": str(rider_profile.id),
            "plan_id": str(plan.id),
            "method": "MASTERCARD",
            "channel_source": "WHATSAPP",
            "transfer_reference": "MC-8844",
            "reference_note": "دفع اشتراك بالماستر وتأكيده عبر الواتساب",
            "send_notification": "true",
        },
        format="json",
    )
    assert sub_mc.status_code == 201
    assert sub_mc.json()["data"]["status"] == "ACTIVE"
    assert sub_mc.json()["data"]["latest_payment"]["method"] == "MASTERCARD"
    assert sub_mc.json()["data"]["days_remaining"] >= 29

    # Activating via WALLET deducts from rider wallet and extends the same plan
    sub_wallet = admin_client.post(
        "/api/v1/billing/subscriptions/manual-activate/",
        {
            "rider_id": str(rider_profile.id),
            "plan_id": str(plan.id),
            "method": "WALLET",
            "channel_source": "ADMIN_MANUAL",
            "extend_if_active": True,
        },
        format="json",
    )
    assert sub_wallet.status_code == 201
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 25000  # 50000 - 25000
    assert sub_wallet.json()["data"]["days_remaining"] >= 59

    sub_list = admin_client.get(f"/api/v1/billing/subscriptions/?rider_id={rider_profile.id}")
    assert sub_list.status_code == 200
    assert len(sub_list.json()["data"]) == 2

    # 5. Settlements create & complete + global ledger + CSV + finance summary
    stl_create = admin_client.post(
        "/api/v1/wallets/admin/settlements/",
        {
            "wallet": str(wallet.id),
            "period_start": str(date.today()),
            "period_end": str(date.today()),
            "total_iqd": 10000,
            "reference_no": "STL-100",
        },
        format="json",
    )
    assert stl_create.status_code == 201
    stl_id = stl_create.json()["data"]["id"]

    stl_done = admin_client.post(f"/api/v1/wallets/admin/settlements/{stl_id}/complete/")
    assert stl_done.status_code == 200
    assert stl_done.json()["data"]["status"] == "COMPLETED"
    wallet.refresh_from_db()
    assert wallet.available_balance_iqd == 15000

    ledger_res = admin_client.get("/api/v1/wallets/admin/ledger/?entry_type=TOPUP")
    assert ledger_res.status_code == 200
    assert len(ledger_res.json()["data"]) == 1

    csv_res = admin_client.get("/api/v1/wallets/admin/ledger/export/")
    assert csv_res.status_code == 200
    assert "STL-100" in csv_res.content.decode("utf-8-sig")

    summary_res = admin_client.get("/api/v1/wallets/admin/summary/")
    assert summary_res.status_code == 200
    s_data = summary_res.json()["data"]
    assert s_data["total_riders_balance_iqd"] == 15000
    assert s_data["subscriptions_revenue_iqd"] == 50000
    assert s_data["platform_revenue_iqd"] == 50000
