"""Subscription & single-idempotent Commission settlement services."""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.billing.models import CommissionEntry, CommissionRule, Subscription
from apps.orders.models import Order
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


@transaction.atomic
def settle_order_commission(*, order: Order, actor=None) -> CommissionEntry | None:
    """Calculate and post platform commission ONCE per completed order under row lock."""
    order = Order.objects.select_for_update().get(id=order.id)
    if order.status != Order.Status.COMPLETED:
        return None

    existing = CommissionEntry.objects.filter(order=order).first()
    if existing is not None:
        return existing

    # Respect rider subscription charges_order_commission flag if rider has an active subscription
    if order.rider_id is not None:
        active_sub = (
            Subscription.objects.select_related("plan")
            .filter(
                rider_id=order.rider_id,
                status=Subscription.Status.ACTIVE,
                ends_at__gt=timezone.now(),
            )
            .order_by("-ends_at")
            .first()
        )
        if active_sub is not None and not active_sub.plan.charges_order_commission:
            try:
                with transaction.atomic():
                    return CommissionEntry.objects.create(
                        order=order,
                        rule=None,
                        gross_amount_iqd=order.total_iqd,
                        commission_iqd=0,
                        ledger_entry=None,
                        idempotency_key=f"commission:{order.id}",
                    )
            except IntegrityError:
                return CommissionEntry.objects.get(order=order)

    store_type = order.branch.store.store_type if order.branch_id else ""
    rule = (
        CommissionRule.objects.filter(is_active=True, order_type=order.order_type, store_type=store_type).first()
        or CommissionRule.objects.filter(is_active=True, order_type=order.order_type, store_type="").first()
    )
    if rule is None:
        return None

    gross = order.total_iqd
    commission_iqd = 0
    if rule.fee_type in {CommissionRule.FeeType.PERCENT, CommissionRule.FeeType.HYBRID}:
        pct_val = (Decimal(gross) * rule.percent_rate / Decimal("100")).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        commission_iqd += int(pct_val)
    if rule.fee_type in {CommissionRule.FeeType.FIXED, CommissionRule.FeeType.HYBRID}:
        commission_iqd += rule.fixed_iqd

    ledger_entry = None
    if commission_iqd > 0:
        revenue_wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.PLATFORM_REVENUE)
        ledger_entry, _ = post_ledger_entry(
            wallet_id=revenue_wallet.id,
            entry_type=WalletLedger.EntryType.COMMISSION,
            amount_iqd=commission_iqd,
            reference_type="Order",
            reference_id=str(order.id),
            financial_reference=f"COM-{order.order_number}",
            idempotency_key=f"commission:{order.id}",
            description=f"عمولة المنصة للطلب {order.order_number}",
            reason=f"عمولة طلب مكتمل ({rule.name})",
            metadata={"order_number": order.order_number, "rule_id": str(rule.id)},
            actor=actor,
        )

    try:
        with transaction.atomic():
            return CommissionEntry.objects.create(
                order=order,
                rule=rule,
                gross_amount_iqd=gross,
                commission_iqd=commission_iqd,
                ledger_entry=ledger_entry,
                idempotency_key=f"commission:{order.id}",
            )
    except IntegrityError:
        return CommissionEntry.objects.get(order=order)
