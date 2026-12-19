"""Settlement Hub APIs: Rider Cash-in-Hand (COD) Dues, Deposit Channels (ZainCash/WhatsApp/Office),
Rider Pay Modes (Per-Order / Monthly Salary / Hybrid), and Merchant Weekly/Monthly Payouts."""

from __future__ import annotations

import uuid
from typing import Any

from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RiderProfile
from apps.accounts.permissions import IsPlatformAdmin, require_admin_permission
from apps.accounts.rbac import mask_phone_number
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.merchants.models import MerchantStore
from apps.notifications.services import send_notification
from apps.orders.models import Order
from apps.support.models import SystemSetting

CONFIG_KEY = "settlement_channels_config"
RIDER_PAYROLL_KEY = "rider_payroll_overrides"
RIDER_DEPOSITS_KEY = "rider_cash_deposits_log"
MERCHANT_PAYOUTS_KEY = "merchant_settlement_payouts_log"

DEFAULT_SETTLEMENT_CONFIG: dict[str, Any] = {
    "settlement_cycle": "WEEKLY",  # WEEKLY | MONTHLY
    "rider_cash_limit_iqd": 150000,
    "auto_block_on_cash_limit": True,
    "default_merchant_cycle": "WEEKLY",  # WEEKLY | MONTHLY
    "office": {
        "enabled": True,
        "address": "بغداد — مكتب منصة جيبلي",
        "working_hours": "9:00 صباحاً — 9:00 مساءً (يومياً)",
        "phone": "",
    },
    "whatsapp": {
        "enabled": False,
        "phone": "",
        "message_template": "مرحباً فريق مالية جيبلي، أنا المندوب {name} ({phone}) وأرغب بتوريد المبلغ المستحق ({amount} د.ع).",
    },
    "zaincash": {
        "enabled": False,
        "mode": "MANUAL_RECEIPT",  # MANUAL_RECEIPT | API_AUTO
        "wallet_number": "",
        "wallet_holder_name": "منصة جيبلي للتوصيل السريع",
        "merchant_id": "",
        "is_live": False,
        "min_deposit_iqd": 5000,
        "max_deposit_iqd": 2000000,
    },
}


def get_settlement_config() -> dict[str, Any]:
    setting = SystemSetting.objects.filter(key=CONFIG_KEY).first()
    cfg = {
        **DEFAULT_SETTLEMENT_CONFIG,
        "office": dict(DEFAULT_SETTLEMENT_CONFIG["office"]),
        "whatsapp": dict(DEFAULT_SETTLEMENT_CONFIG["whatsapp"]),
        "zaincash": dict(DEFAULT_SETTLEMENT_CONFIG["zaincash"]),
    }
    if setting and isinstance(setting.value_json, dict):
        raw = setting.value_json
        for k in ("settlement_cycle", "rider_cash_limit_iqd", "auto_block_on_cash_limit", "default_merchant_cycle"):
            if k in raw:
                cfg[k] = raw[k]
        for sub in ("office", "whatsapp", "zaincash"):
            if isinstance(raw.get(sub), dict):
                cfg[sub] = {**cfg[sub], **raw[sub]}
    return cfg


def save_settlement_config(raw: dict[str, Any]) -> dict[str, Any]:
    cur = get_settlement_config()

    def _b(v: Any, d: bool) -> bool:
        if isinstance(v, bool):
            return v
        if isinstance(v, str):
            return v.strip().lower() in {"1", "true", "yes", "on"}
        return bool(v) if v is not None else d

    cycle = str(raw.get("settlement_cycle", cur["settlement_cycle"])).upper()
    if cycle not in {"WEEKLY", "MONTHLY"}:
        cycle = "WEEKLY"
    m_cycle = str(raw.get("default_merchant_cycle", cur["default_merchant_cycle"])).upper()
    if m_cycle not in {"WEEKLY", "MONTHLY"}:
        m_cycle = "WEEKLY"

    office_in = raw.get("office") if isinstance(raw.get("office"), dict) else {}
    wa_in = raw.get("whatsapp") if isinstance(raw.get("whatsapp"), dict) else {}
    zc_in = raw.get("zaincash") if isinstance(raw.get("zaincash"), dict) else {}

    zc_mode = str(zc_in.get("mode", cur["zaincash"]["mode"])).upper()
    if zc_mode not in {"MANUAL_RECEIPT", "API_AUTO"}:
        zc_mode = "MANUAL_RECEIPT"

    updated = {
        "settlement_cycle": cycle,
        "rider_cash_limit_iqd": max(10000, int(float(raw.get("rider_cash_limit_iqd", cur["rider_cash_limit_iqd"])))),
        "auto_block_on_cash_limit": _b(raw.get("auto_block_on_cash_limit"), cur["auto_block_on_cash_limit"]),
        "default_merchant_cycle": m_cycle,
        "office": {
            "enabled": _b(office_in.get("enabled"), cur["office"]["enabled"]),
            "address": str(office_in.get("address", cur["office"]["address"]) or "").strip(),
            "working_hours": str(office_in.get("working_hours", cur["office"]["working_hours"]) or "").strip(),
            "phone": str(office_in.get("phone", cur["office"]["phone"]) or "").strip(),
        },
        "whatsapp": {
            "enabled": _b(wa_in.get("enabled"), cur["whatsapp"]["enabled"]),
            "phone": str(wa_in.get("phone", cur["whatsapp"]["phone"]) or "").strip(),
            "message_template": str(wa_in.get("message_template", cur["whatsapp"]["message_template"]) or "").strip(),
        },
        "zaincash": {
            "enabled": _b(zc_in.get("enabled"), cur["zaincash"]["enabled"]),
            "mode": zc_mode,
            "wallet_number": str(zc_in.get("wallet_number", cur["zaincash"]["wallet_number"]) or "").strip(),
            "wallet_holder_name": str(zc_in.get("wallet_holder_name", cur["zaincash"]["wallet_holder_name"]) or "").strip(),
            "merchant_id": str(zc_in.get("merchant_id", cur["zaincash"]["merchant_id"]) or "").strip(),
            "is_live": _b(zc_in.get("is_live"), cur["zaincash"]["is_live"]),
            "min_deposit_iqd": max(1000, int(float(zc_in.get("min_deposit_iqd", cur["zaincash"]["min_deposit_iqd"])))),
            "max_deposit_iqd": max(5000, int(float(zc_in.get("max_deposit_iqd", cur["zaincash"]["max_deposit_iqd"])))),
        },
    }

    setting, _ = SystemSetting.objects.get_or_create(
        key=CONFIG_KEY,
        defaults={
            "value_json": updated,
            "is_public": True,
            "description": "Rider cash settlement & deposit channels configuration",
        },
    )
    setting.value_json = updated
    setting.is_public = True
    setting.save(update_fields=["value_json", "is_public", "updated_at"])
    return updated


def _get_json_setting(key: str, default):
    s = SystemSetting.objects.filter(key=key).first()
    if s and isinstance(s.value_json, type(default)):
        return s.value_json
    return default


def _save_json_setting(key: str, value, description: str):
    s, _ = SystemSetting.objects.get_or_create(
        key=key,
        defaults={"value_json": value, "is_public": False, "description": description},
    )
    s.value_json = value
    s.save(update_fields=["value_json", "updated_at"])


def _build_settlement_hub_payload() -> dict[str, Any]:
    cfg = get_settlement_config()
    payroll_overrides: dict[str, dict] = _get_json_setting(RIDER_PAYROLL_KEY, {})
    deposits_log: list[dict] = _get_json_setting(RIDER_DEPOSITS_KEY, [])
    payouts_log: list[dict] = _get_json_setting(MERCHANT_PAYOUTS_KEY, [])

    # Aggregate rider deposits by rider_id
    deposited_by_rider: dict[str, int] = {}
    for dep in deposits_log:
        rid = str(dep.get("rider_id") or "")
        if rid:
            deposited_by_rider[rid] = deposited_by_rider.get(rid, 0) + int(dep.get("amount_iqd") or 0)

    # Aggregate delivered COD orders by rider
    delivered_cod = (
        Order.objects.filter(
            status=Order.Status.DELIVERED,
            payment_method=Order.PaymentMethod.COD,
            rider__isnull=False,
        )
        .values("rider_id")
        .annotate(
            orders_cnt=Count("id"),
            total_cod=Sum("total_iqd"),
            total_deliv=Sum("delivery_fee_iqd"),
        )
    )
    cod_by_rider = {str(r["rider_id"]): r for r in delivered_cod}

    riders = list(RiderProfile.objects.select_related("user").order_by("-created_at")[:200])
    default_limit = int(cfg.get("rider_cash_limit_iqd", 150000))
    rider_dues: list[dict[str, Any]] = []

    for r in riders:
        rid = str(r.id)
        ov = payroll_overrides.get(rid, {})
        pay_mode = str(ov.get("pay_mode") or "PER_ORDER").upper()
        if pay_mode not in {"PER_ORDER", "MONTHLY_SALARY", "HYBRID"}:
            pay_mode = "PER_ORDER"
        monthly_salary = int(ov.get("monthly_salary_iqd") or 0)
        cash_limit = int(ov.get("cash_limit_iqd") or default_limit)

        agg = cod_by_rider.get(rid, {})
        cod_orders = int(agg.get("orders_cnt") or 0)
        cash_collected = int(agg.get("total_cod") or 0)
        deliv_fees = int(agg.get("total_deliv") or 0)

        # PER_ORDER & HYBRID keep their delivery fee from collected cash; MONTHLY_SALARY hands over all cash
        rider_earnings = 0 if pay_mode == "MONTHLY_SALARY" else deliv_fees
        gross_due = max(0, cash_collected - rider_earnings)
        deposited = deposited_by_rider.get(rid, 0)
        cash_due = max(0, gross_due - deposited)
        util_pct = min(100, int(round((cash_due / max(1, cash_limit)) * 100)))

        rider_dues.append(
            {
                "rider_id": rid,
                "full_name": r.user.full_name or mask_phone_number(r.user.phone),
                "phone": mask_phone_number(r.user.phone),
                "status": r.status,
                "pay_mode": pay_mode,
                "monthly_salary_iqd": monthly_salary,
                "cash_limit_iqd": cash_limit,
                "completed_cod_orders": cod_orders,
                "cash_collected_iqd": cash_collected,
                "rider_delivery_earnings_iqd": rider_earnings,
                "deposited_iqd": deposited,
                "cash_due_iqd": cash_due,
                "utilization_percent": util_pct,
                "limit_exceeded": cash_due >= cash_limit and cash_due > 0,
            }
        )

    rider_dues.sort(key=lambda x: (-x["cash_due_iqd"], x["full_name"]))

    # Aggregate merchant payouts by store_id
    paid_by_store: dict[str, int] = {}
    for po in payouts_log:
        sid = str(po.get("store_id") or "")
        if sid:
            paid_by_store[sid] = paid_by_store.get(sid, 0) + int(po.get("amount_iqd") or 0)

    delivered_by_store = (
        Order.objects.filter(status=Order.Status.DELIVERED, branch__isnull=False)
        .values("branch__store_id")
        .annotate(
            orders_cnt=Count("id"),
            gross_sub=Sum("subtotal_iqd"),
        )
    )
    sales_by_store = {str(x["branch__store_id"]): x for x in delivered_by_store}

    stores = list(MerchantStore.objects.select_related("merchant__user").order_by("-created_at")[:200])
    merchant_payables: list[dict[str, Any]] = []
    for st in stores:
        sid = str(st.id)
        agg = sales_by_store.get(sid, {})
        orders_cnt = int(agg.get("orders_cnt") or 0)
        gross_sales = int(agg.get("gross_sub") or 0)
        paid_out = paid_by_store.get(sid, 0)
        payable = max(0, gross_sales - paid_out)
        merchant_payables.append(
            {
                "store_id": sid,
                "name_ar": st.name_ar,
                "store_type": st.store_type,
                "owner_name": st.merchant.user.full_name if st.merchant and st.merchant.user else "",
                "owner_phone": mask_phone_number(st.merchant.user.phone) if st.merchant and st.merchant.user else "",
                "completed_orders": orders_cnt,
                "gross_sales_iqd": gross_sales,
                "paid_out_iqd": paid_out,
                "payable_balance_iqd": payable,
            }
        )
    merchant_payables.sort(key=lambda x: (-x["payable_balance_iqd"], x["name_ar"]))

    return {
        "config": cfg,
        "summary": {
            "total_rider_cash_due_iqd": sum(r["cash_due_iqd"] for r in rider_dues),
            "riders_over_limit_count": sum(1 for r in rider_dues if r["limit_exceeded"]),
            "total_rider_deposited_iqd": sum(r["deposited_iqd"] for r in rider_dues),
            "total_merchant_payable_iqd": sum(m["payable_balance_iqd"] for m in merchant_payables),
            "total_merchant_paid_iqd": sum(m["paid_out_iqd"] for m in merchant_payables),
        },
        "rider_dues": rider_dues,
        "merchant_payables": merchant_payables,
        "recent_deposits": list(reversed(deposits_log[-40:])),
        "recent_merchant_payouts": list(reversed(payouts_log[-40:])),
    }


class AdminSettlementHubView(APIView):
    """Unified admin endpoint for COD rider cash dues, merchant payouts, rider pay modes, and deposit channels."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(_build_settlement_hub_payload())

    def put(self, request):
        data = request.data if isinstance(request.data, dict) else {}

        if isinstance(data.get("config"), dict):
            save_settlement_config(data["config"])
            record_audit_log(
                actor=request.user,
                action="SETTLEMENT_CHANNELS_CONFIG_UPDATED",
                entity_type="SystemSetting",
                entity_id=CONFIG_KEY,
                after={"settlement_cycle": data["config"].get("settlement_cycle")},
                request=request,
            )

        if isinstance(data.get("rider_override"), dict):
            ro = data["rider_override"]
            rid = str(ro.get("rider_id") or "").strip()
            if not rid:
                raise ValidationError({"rider_id": "معرّف المندوب مطلوب."})
            get_object_or_404(RiderProfile, id=rid)
            pay_mode = str(ro.get("pay_mode") or "PER_ORDER").upper()
            if pay_mode not in {"PER_ORDER", "MONTHLY_SALARY", "HYBRID"}:
                raise ValidationError({"pay_mode": "نظام الدفع غير صالح."})
            overrides = dict(_get_json_setting(RIDER_PAYROLL_KEY, {}))
            overrides[rid] = {
                "pay_mode": pay_mode,
                "monthly_salary_iqd": max(0, int(float(ro.get("monthly_salary_iqd") or 0))),
                "cash_limit_iqd": max(10000, int(float(ro.get("cash_limit_iqd") or 150000))),
            }
            _save_json_setting(RIDER_PAYROLL_KEY, overrides, "Per-rider pay mode and cash limit overrides")
            record_audit_log(
                actor=request.user,
                action="RIDER_PAY_MODE_UPDATED",
                entity_type="RiderProfile",
                entity_id=rid,
                after=overrides[rid],
                request=request,
            )

        return api_success(_build_settlement_hub_payload())


class AdminRiderDepositCreateView(APIView):
    """Record a cash deposit received from a rider via Office, WhatsApp, or ZainCash."""

    permission_classes = [IsAuthenticated, require_admin_permission("wallets.manage")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        rider_id = str(data.get("rider_id") or "").strip()
        method = str(data.get("method") or "CASH_OFFICE").upper()
        if method not in {"CASH_OFFICE", "WHATSAPP", "ZAIN_CASH", "BANK_TRANSFER"}:
            raise ValidationError({"method": "طريقة الإيداع غير صالحة."})
        try:
            amount_iqd = int(float(data.get("amount_iqd") or 0))
        except (TypeError, ValueError) as exc:
            raise ValidationError({"amount_iqd": "مبلغ الإيداع غير صالح."}) from exc
        if amount_iqd <= 0:
            raise ValidationError({"amount_iqd": "يجب أن يكون مبلغ الإيداع أكبر من صفر."})

        raw_idem = str(
            request.headers.get("Idempotency-Key") or data.get("idempotency_key") or ""
        ).strip()[:120]
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب لتسجيل إيداع المندوب."})
        deposits = list(_get_json_setting(RIDER_DEPOSITS_KEY, []))
        if raw_idem:
            existing = next((d for d in deposits if isinstance(d, dict) and d.get("idempotency_key") == raw_idem), None)
            if existing is not None:
                return api_success(
                    {"deposit": existing, "hub": _build_settlement_hub_payload(), "idempotent_replay": True},
                    status_code=status.HTTP_200_OK,
                )

        rider = get_object_or_404(RiderProfile.objects.select_related("user"), id=rider_id)
        now = timezone.now()
        entry = {
            "id": str(uuid.uuid4()),
            "idempotency_key": raw_idem or f"rider-dep-{uuid.uuid4().hex}",
            "rider_id": str(rider.id),
            "rider_name": rider.user.full_name or mask_phone_number(rider.user.phone),
            "rider_phone": mask_phone_number(rider.user.phone),
            "amount_iqd": amount_iqd,
            "method": method,
            "reference": str(data.get("reference") or "").strip(),
            "note": str(data.get("note") or "").strip(),
            "recorded_by": request.user.full_name or request.user.phone,
            "created_at": now.isoformat(),
        }

        deposits.append(entry)
        _save_json_setting(RIDER_DEPOSITS_KEY, deposits[-500:], "Rider cash deposits settlement log")

        record_audit_log(
            actor=request.user,
            action="RIDER_CASH_DEPOSIT_RECORDED",
            entity_type="RiderProfile",
            entity_id=str(rider.id),
            after=entry,
            request=request,
        )

        send_notification(
            user=rider.user,
            channel="PUSH",
            event_type="RIDER_DEPOSIT_CONFIRMED",
            dedup_key=f"rider-dep:{entry['id']}",
            title_ar="تم تأكيد استلام الإيداع النقدي",
            body_ar=f"تم تسجيل إيداعك بمبلغ {amount_iqd:,} د.ع بنجاح وتحديث ذمتك النقدية.",
        )

        return api_success(
            {"deposit": entry, "hub": _build_settlement_hub_payload()},
            status_code=status.HTTP_201_CREATED,
        )


class AdminMerchantPayoutCreateView(APIView):
    """Record a weekly or monthly settlement payout to a restaurant/store."""

    permission_classes = [IsAuthenticated, require_admin_permission("wallets.manage")]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        store_id = str(data.get("store_id") or "").strip()
        method = str(data.get("method") or "CASH_OFFICE").upper()
        if method not in {"CASH_OFFICE", "ZAIN_CASH", "BANK_TRANSFER", "WHATSAPP"}:
            raise ValidationError({"method": "طريقة الصرف غير صالحة."})
        try:
            amount_iqd = int(float(data.get("amount_iqd") or 0))
        except (TypeError, ValueError) as exc:
            raise ValidationError({"amount_iqd": "مبلغ التسوية غير صالح."}) from exc
        if amount_iqd <= 0:
            raise ValidationError({"amount_iqd": "يجب أن يكون مبلغ التسوية أكبر من صفر."})

        raw_idem = str(
            request.headers.get("Idempotency-Key") or data.get("idempotency_key") or ""
        ).strip()[:120]
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب لصرف مستحقات المتجر."})
        payouts = list(_get_json_setting(MERCHANT_PAYOUTS_KEY, []))
        if raw_idem:
            existing = next((p for p in payouts if isinstance(p, dict) and p.get("idempotency_key") == raw_idem), None)
            if existing is not None:
                return api_success(
                    {"payout": existing, "hub": _build_settlement_hub_payload(), "idempotent_replay": True},
                    status_code=status.HTTP_200_OK,
                )

        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), id=store_id)
        now = timezone.now()
        entry = {
            "id": str(uuid.uuid4()),
            "idempotency_key": raw_idem or f"merchant-payout-{uuid.uuid4().hex}",
            "store_id": str(store.id),
            "store_name": store.name_ar,
            "owner_phone": mask_phone_number(store.merchant.user.phone) if store.merchant and store.merchant.user else "",
            "amount_iqd": amount_iqd,
            "method": method,
            "reference": str(data.get("reference") or "").strip(),
            "note": str(data.get("note") or "").strip(),
            "recorded_by": request.user.full_name or request.user.phone,
            "created_at": now.isoformat(),
        }

        payouts.append(entry)
        _save_json_setting(MERCHANT_PAYOUTS_KEY, payouts[-500:], "Merchant settlement payouts log")

        record_audit_log(
            actor=request.user,
            action="MERCHANT_SETTLEMENT_PAYOUT_RECORDED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after=entry,
            request=request,
        )

        if store.merchant and store.merchant.user:
            send_notification(
                user=store.merchant.user,
                channel="PUSH",
                event_type="MERCHANT_PAYOUT_CONFIRMED",
                dedup_key=f"merch-pay:{entry['id']}",
                title_ar="تم صرف مستحقات المطعم",
                body_ar=f"تم تحويل/تسليم مستحقات «{store.name_ar}» بمبلغ {amount_iqd:,} د.ع.",
            )

        return api_success(
            {"payout": entry, "hub": _build_settlement_hub_payload()},
            status_code=status.HTTP_201_CREATED,
        )


class PublicRiderDepositChannelsView(APIView):
    """Public/Rider-App endpoint returning active deposit channels (ZainCash, WhatsApp, Office) & rules."""

    permission_classes = [AllowAny]

    def get(self, request):
        cfg = get_settlement_config()
        # Strip sensitive merchant_id if needed, return safe public config for the Rider App
        safe = {
            "settlement_cycle": cfg["settlement_cycle"],
            "rider_cash_limit_iqd": cfg["rider_cash_limit_iqd"],
            "auto_block_on_cash_limit": cfg["auto_block_on_cash_limit"],
            "office": cfg["office"],
            "whatsapp": cfg["whatsapp"],
            "zaincash": {
                "enabled": cfg["zaincash"]["enabled"],
                "mode": cfg["zaincash"]["mode"],
                "wallet_number": cfg["zaincash"]["wallet_number"],
                "wallet_holder_name": cfg["zaincash"]["wallet_holder_name"],
                "min_deposit_iqd": cfg["zaincash"]["min_deposit_iqd"],
                "max_deposit_iqd": cfg["zaincash"]["max_deposit_iqd"],
            },
        }
        return api_success(safe)
