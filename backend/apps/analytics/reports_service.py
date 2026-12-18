"""Comprehensive Financial P&L, Operational Analytics, and CSV Export Engine."""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import date, timedelta
from typing import Any

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import Abs
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date

from apps.accounts.models import RiderProfile
from apps.analytics.models import PlatformExpense
from apps.billing.models import CommissionEntry, CommissionRule, Subscription, SubscriptionPayment
from apps.merchants.models import City, MerchantStore
from apps.orders.models import Cancellation, Order
from apps.support.models import Complaint, Dispute, Rating, SupportTicket
from apps.wallets.models import FinancialReconciliation, MerchantPayout, Settlement, TopUpRequest, Wallet, WalletLedger

ORDER_TYPE_LABELS: dict[str, str] = {
    Order.OrderType.PARTNER_STORE: "طلب من متجر",
    Order.OrderType.PRIVATE_RIDER: "طلب مندوب خاص",
    Order.OrderType.NON_PARTNER_PURCHASE: "شراء من متجر غير مشترك",
}

STORE_TYPE_LABELS: dict[str, str] = {
    MerchantStore.StoreType.RESTAURANT: "مطعم",
    MerchantStore.StoreType.SUPERMARKET: "سوبر ماركت",
    MerchantStore.StoreType.MARKET: "سوق / أسواق",
    MerchantStore.StoreType.GROCERY: "بقالة",
    MerchantStore.StoreType.OTHER: "أخرى",
}

PAYMENT_METHOD_LABELS: dict[str, str] = {
    Order.PaymentMethod.COD: "نقداً عند الاستلام",
    Order.PaymentMethod.WALLET: "المحفظة",
    Order.PaymentMethod.ONLINE: "دفع إلكتروني",
}

TOPUP_METHOD_LABELS: dict[str, str] = dict(TopUpRequest.Method.choices)
TOPUP_CHANNEL_LABELS: dict[str, str] = dict(TopUpRequest.ChannelSource.choices)
WALLET_TYPE_LABELS: dict[str, str] = dict(Wallet.WalletType.choices)
EXPENSE_CATEGORY_LABELS: dict[str, str] = dict(PlatformExpense.Category.choices)
EXPENSE_CHANNEL_LABELS: dict[str, str] = dict(PlatformExpense.PaymentChannel.choices)
ORDER_STATUS_LABELS: dict[str, str] = dict(Order.Status.choices)

CANCELLATION_ROLE_LABELS: dict[str, str] = {
    "CUSTOMER": "العميل",
    "MERCHANT": "المتجر",
    "RIDER": "المندوب",
    "ADMIN": "الإدارة",
    "SYSTEM": "النظام",
}

CANCELLATION_REASON_LABELS: dict[str, str] = {
    "CUSTOMER_CHANGED_MIND": "تراجع العميل عن الطلب",
    "MERCHANT_BUSY": "انشغال أو إغلاق المتجر",
    "NO_RIDER": "عدم توفر مندوب",
    "RIDER_DELAY": "تأخر المندوب",
    "OUT_OF_STOCK": "نفاد الأصناف",
    "ADMIN_CANCELLED": "إلغاء إداري",
    "PAYMENT_FAILED": "فشل الدفع",
    "OTHER": "أخرى",
}

SUCCESS_STATUSES = {Order.Status.COMPLETED, Order.Status.DELIVERED}
TERMINAL_STATUSES = {Order.Status.COMPLETED, Order.Status.DELIVERED, Order.Status.CANCELLED, Order.Status.FAILED}


def _safe_date(raw: str | None) -> date | None:
    if not raw:
        return None
    return parse_date(raw.strip())


def _safe_pct(numerator: float | int, denominator: float | int) -> float:
    if not denominator:
        return 0.0
    return round((float(numerator) / float(denominator)) * 100.0, 1)


def _delta_pct(current: int | float, previous: int | float) -> float | None:
    if previous == 0:
        if current == 0:
            return 0.0
        return 100.0 if current > 0 else -100.0
    return round(((float(current) - float(previous)) / abs(float(previous))) * 100.0, 1)


def _date_q(field: str, d_from: date | None, d_to: date | None) -> Q:
    q = Q()
    if d_from:
        q &= Q(**{f"{field}__gte": d_from})
    if d_to:
        q &= Q(**{f"{field}__lte": d_to})
    return q


def _paid_date_q(d_from: date | None, d_to: date | None) -> Q:
    if not d_from and not d_to:
        return Q()
    q_paid = Q(paid_at__isnull=False) & _date_q("paid_at__date", d_from, d_to)
    q_fallback = Q(paid_at__isnull=True) & _date_q("created_at__date", d_from, d_to)
    return q_paid | q_fallback


def _filter_orders(
    d_from: date | None,
    d_to: date | None,
    order_type: str | None,
    order_status: str | None,
    payment_method: str | None,
    city: City | None,
):
    qs = Order.objects.select_related(
        "customer",
        "customer__customer_profile",
        "branch",
        "branch__store",
        "branch__city",
        "rider",
        "rider__user",
    ).all()
    if d_from:
        qs = qs.filter(created_at__date__gte=d_from)
    if d_to:
        qs = qs.filter(created_at__date__lte=d_to)
    if order_type:
        qs = qs.filter(order_type=order_type)
    if order_status:
        qs = qs.filter(status=order_status)
    if payment_method:
        qs = qs.filter(payment_method=payment_method)
    if city:
        qs = qs.filter(
            Q(branch__city_id=city.id)
            | Q(branch__isnull=True, customer__customer_profile__city_name=city.name_ar)
        )
    return qs


def _compute_period_financials(
    d_from: date | None,
    d_to: date | None,
    order_type: str | None,
    order_status: str | None,
    payment_method: str | None,
    city: City | None,
) -> dict[str, Any]:
    """Compute core order counts, P&L revenue/loss totals for any period."""
    orders_qs = _filter_orders(d_from, d_to, order_type, order_status, payment_method, city)
    total_orders = orders_qs.count()
    completed_orders = orders_qs.filter(status=Order.Status.COMPLETED).count()
    delivered_orders = orders_qs.filter(status=Order.Status.DELIVERED).count()
    successful_orders = completed_orders + delivered_orders
    cancelled_orders = orders_qs.filter(status=Order.Status.CANCELLED).count()
    failed_orders = orders_qs.filter(status=Order.Status.FAILED).count()
    disputed_orders = orders_qs.filter(status=Order.Status.DISPUTED).count()
    active_orders = orders_qs.exclude(status__in=list(TERMINAL_STATUSES)).count()

    order_aggs = orders_qs.aggregate(
        gross_sales=Sum("total_iqd"),
        subtotal_vol=Sum("subtotal_iqd"),
        delivery_vol=Sum("delivery_fee_iqd"),
        service_vol=Sum("service_fee_iqd"),
        discount_vol=Sum("discount_iqd"),
    )
    gross_sales_iqd = int(order_aggs["gross_sales"] or 0)
    subtotal_volume_iqd = int(order_aggs["subtotal_vol"] or 0)
    delivery_fee_volume_iqd = int(order_aggs["delivery_vol"] or 0)
    service_fee_volume_iqd = int(order_aggs["service_vol"] or 0)
    total_discounts_iqd = int(order_aggs["discount_vol"] or 0)

    successful_aggs = orders_qs.filter(status__in=list(SUCCESS_STATUSES)).aggregate(
        completed_gmv=Sum("total_iqd"),
        service_fees=Sum("service_fee_iqd"),
    )
    completed_gmv_iqd = int(successful_aggs["completed_gmv"] or 0)
    service_fees_iqd = int(successful_aggs["service_fees"] or 0)

    order_commissions_iqd = int(
        CommissionEntry.objects.filter(order__in=orders_qs).aggregate(s=Sum("commission_iqd"))["s"] or 0
    )
    cancellation_penalties_iqd = int(
        Cancellation.objects.filter(order__in=orders_qs).aggregate(s=Sum("penalty_iqd"))["s"] or 0
    )

    # Platform-wide ledger & subscription revenue (scoped by date filters)
    subscription_revenue_iqd = int(
        SubscriptionPayment.objects.filter(status=SubscriptionPayment.Status.PAID)
        .filter(_paid_date_q(d_from, d_to))
        .aggregate(s=Sum("amount_iqd"))["s"]
        or 0
    )
    other_platform_credits_iqd = int(
        WalletLedger.objects.filter(
            wallet__wallet_type=Wallet.WalletType.PLATFORM_REVENUE,
        )
        .filter(
            Q(entry_type=WalletLedger.EntryType.CREDIT, amount_iqd__gt=0)
            | Q(entry_type=WalletLedger.EntryType.ADJUSTMENT, amount_iqd__gt=0)
        )
        .filter(_date_q("created_at__date", d_from, d_to))
        .aggregate(s=Sum(Abs("amount_iqd")))["s"]
        or 0
    )

    total_revenues_iqd = (
        order_commissions_iqd
        + service_fees_iqd
        + subscription_revenue_iqd
        + cancellation_penalties_iqd
        + other_platform_credits_iqd
    )

    # Direct financial losses & deductions
    order_discounts_iqd = int(
        orders_qs.exclude(status=Order.Status.CANCELLED).aggregate(s=Sum("discount_iqd"))["s"] or 0
    )
    wallet_refunds_iqd = int(
        WalletLedger.objects.filter(entry_type=WalletLedger.EntryType.REFUND)
        .filter(_date_q("created_at__date", d_from, d_to))
        .aggregate(s=Sum(Abs("amount_iqd")))["s"]
        or 0
    )
    dispute_losses_iqd = int(
        Dispute.objects.filter(status=Dispute.Status.RESOLVED_REFUND)
        .filter(_date_q("created_at__date", d_from, d_to))
        .aggregate(s=Sum("disputed_amount_iqd"))["s"]
        or 0
    )
    platform_debit_adjustments_iqd = int(
        WalletLedger.objects.filter(
            wallet__wallet_type=Wallet.WalletType.PLATFORM_REVENUE,
        )
        .filter(
            Q(entry_type=WalletLedger.EntryType.DEBIT)
            | Q(entry_type=WalletLedger.EntryType.ADJUSTMENT, amount_iqd__lt=0)
        )
        .filter(_date_q("created_at__date", d_from, d_to))
        .aggregate(s=Sum(Abs("amount_iqd")))["s"]
        or 0
    )

    total_direct_losses_iqd = (
        order_discounts_iqd
        + wallet_refunds_iqd
        + dispute_losses_iqd
        + platform_debit_adjustments_iqd
    )

    operating_expenses_iqd = int(
        PlatformExpense.objects.filter(_date_q("expense_date", d_from, d_to)).aggregate(
            s=Sum("amount_iqd")
        )["s"]
        or 0
    )

    total_expenses_and_losses_iqd = total_direct_losses_iqd + operating_expenses_iqd
    gross_profit_iqd = total_revenues_iqd - total_direct_losses_iqd
    net_profit_iqd = total_revenues_iqd - total_expenses_and_losses_iqd

    return {
        "orders_qs": orders_qs,
        "total_orders": total_orders,
        "completed_orders": completed_orders,
        "delivered_orders": delivered_orders,
        "successful_orders": successful_orders,
        "active_orders": active_orders,
        "cancelled_orders": cancelled_orders,
        "failed_orders": failed_orders,
        "disputed_orders": disputed_orders,
        "gross_sales_iqd": gross_sales_iqd,
        "completed_gmv_iqd": completed_gmv_iqd,
        "subtotal_volume_iqd": subtotal_volume_iqd,
        "delivery_fee_volume_iqd": delivery_fee_volume_iqd,
        "service_fee_volume_iqd": service_fee_volume_iqd,
        "total_discounts_iqd": total_discounts_iqd,
        "order_commissions_iqd": order_commissions_iqd,
        "service_fees_iqd": service_fees_iqd,
        "subscription_revenue_iqd": subscription_revenue_iqd,
        "cancellation_penalties_iqd": cancellation_penalties_iqd,
        "other_platform_credits_iqd": other_platform_credits_iqd,
        "total_revenues_iqd": total_revenues_iqd,
        "order_discounts_iqd": order_discounts_iqd,
        "wallet_refunds_iqd": wallet_refunds_iqd,
        "dispute_losses_iqd": dispute_losses_iqd,
        "platform_debit_adjustments_iqd": platform_debit_adjustments_iqd,
        "total_direct_losses_iqd": total_direct_losses_iqd,
        "operating_expenses_iqd": operating_expenses_iqd,
        "total_expenses_and_losses_iqd": total_expenses_and_losses_iqd,
        "gross_profit_iqd": gross_profit_iqd,
        "net_profit_iqd": net_profit_iqd,
    }


def _build_timeline_series(
    orders_qs,
    d_from: date | None,
    d_to: date | None,
) -> list[dict[str, Any]]:
    """Build daily (or monthly if >45 days) P&L & order timeline safely in Python (SQLite TZ-safe)."""
    today = timezone.localdate()
    start_d = d_from
    end_d = d_to

    if not start_d or not end_d:
        first_dt = orders_qs.order_by("created_at").values_list("created_at", flat=True).first()
        last_dt = orders_qs.order_by("-created_at").values_list("created_at", flat=True).first()
        if not end_d:
            end_d = max(today, timezone.localtime(last_dt).date()) if last_dt else today
        if not start_d:
            default_start = end_d - timedelta(days=13)
            if first_dt:
                first_local = timezone.localtime(first_dt).date()
                start_d = max(default_start, min(first_local, end_d - timedelta(days=6)))
            else:
                start_d = default_start
    if start_d > end_d:
        start_d, end_d = end_d, start_d

    use_monthly = (end_d - start_d).days > 45

    def _bucket_key(d: date) -> str:
        return d.strftime("%Y-%m") if use_monthly else d.isoformat()

    def _bucket_label(d: date) -> str:
        return d.strftime("%m/%Y") if use_monthly else d.strftime("%m/%d")

    buckets: dict[str, dict[str, Any]] = {}
    if use_monthly:
        cursor = start_d.replace(day=1)
        while cursor <= end_d:
            k = _bucket_key(cursor)
            buckets[k] = {
                "date": k,
                "label": _bucket_label(cursor),
                "orders": 0,
                "completed_orders": 0,
                "cancelled_orders": 0,
                "gmv_iqd": 0,
                "revenues_iqd": 0,
                "losses_iqd": 0,
                "expenses_iqd": 0,
                "net_profit_iqd": 0,
            }
            if cursor.month == 12:
                cursor = cursor.replace(year=cursor.year + 1, month=1, day=1)
            else:
                cursor = cursor.replace(month=cursor.month + 1, day=1)
    else:
        cursor = start_d
        while cursor <= end_d:
            k = _bucket_key(cursor)
            buckets[k] = {
                "date": k,
                "label": _bucket_label(cursor),
                "orders": 0,
                "completed_orders": 0,
                "cancelled_orders": 0,
                "gmv_iqd": 0,
                "revenues_iqd": 0,
                "losses_iqd": 0,
                "expenses_iqd": 0,
                "net_profit_iqd": 0,
            }
            cursor += timedelta(days=1)

    order_rows = orders_qs.filter(created_at__date__gte=start_d, created_at__date__lte=end_d).values_list(
        "id",
        "created_at",
        "status",
        "total_iqd",
        "service_fee_iqd",
        "discount_iqd",
    )
    commission_by_order = dict(
        CommissionEntry.objects.filter(
            order__in=orders_qs.filter(created_at__date__gte=start_d, created_at__date__lte=end_d)
        ).values_list("order_id", "commission_iqd")
    )
    penalty_by_order = dict(
        Cancellation.objects.filter(
            order__in=orders_qs.filter(created_at__date__gte=start_d, created_at__date__lte=end_d)
        ).values_list("order_id", "penalty_iqd")
    )

    for oid, created_at, st, total_iqd, service_fee_iqd, discount_iqd in order_rows:
        local_d = timezone.localtime(created_at).date()
        k = _bucket_key(local_d)
        if k not in buckets:
            continue
        b = buckets[k]
        b["orders"] += 1
        b["gmv_iqd"] += int(total_iqd or 0)
        if st in SUCCESS_STATUSES:
            b["completed_orders"] += 1
            b["revenues_iqd"] += int(service_fee_iqd or 0)
        if st == Order.Status.CANCELLED:
            b["cancelled_orders"] += 1
        else:
            b["losses_iqd"] += int(discount_iqd or 0)
        b["revenues_iqd"] += int(commission_by_order.get(oid, 0) or 0)
        b["revenues_iqd"] += int(penalty_by_order.get(oid, 0) or 0)

    for paid_at, created_at, amt in SubscriptionPayment.objects.filter(
        status=SubscriptionPayment.Status.PAID
    ).filter(_paid_date_q(start_d, end_d)).values_list("paid_at", "created_at", "amount_iqd"):
        dt = paid_at or created_at
        local_d = timezone.localtime(dt).date()
        k = _bucket_key(local_d)
        if k in buckets:
            buckets[k]["revenues_iqd"] += int(amt or 0)

    for created_at, amt in WalletLedger.objects.filter(
        entry_type=WalletLedger.EntryType.REFUND,
        created_at__date__gte=start_d,
        created_at__date__lte=end_d,
    ).values_list("created_at", "amount_iqd"):
        k = _bucket_key(timezone.localtime(created_at).date())
        if k in buckets:
            buckets[k]["losses_iqd"] += abs(int(amt or 0))

    for created_at, amt in Dispute.objects.filter(
        status=Dispute.Status.RESOLVED_REFUND,
        created_at__date__gte=start_d,
        created_at__date__lte=end_d,
    ).values_list("created_at", "disputed_amount_iqd"):
        k = _bucket_key(timezone.localtime(created_at).date())
        if k in buckets:
            buckets[k]["losses_iqd"] += abs(int(amt or 0))

    for exp_date, amt in PlatformExpense.objects.filter(
        expense_date__gte=start_d, expense_date__lte=end_d
    ).values_list("expense_date", "amount_iqd"):
        k = _bucket_key(exp_date)
        if k in buckets:
            buckets[k]["expenses_iqd"] += int(amt or 0)

    series = list(buckets.values())
    for item in series:
        item["net_profit_iqd"] = item["revenues_iqd"] - item["losses_iqd"] - item["expenses_iqd"]
    return series


def build_comprehensive_report(query_params) -> dict[str, Any]:
    """Assemble full financial P&L, cashflow, geographic, store, rider, and order report."""
    d_from = _safe_date(query_params.get("date_from"))
    d_to = _safe_date(query_params.get("date_to"))
    order_type = (query_params.get("order_type") or "").strip() or None
    order_status = (query_params.get("status") or "").strip() or None
    payment_method = (query_params.get("payment_method") or "").strip() or None
    city_id = (query_params.get("city_id") or "").strip() or None

    city_obj = None
    if city_id:
        city_obj = City.objects.filter(id=city_id).first()

    core = _compute_period_financials(d_from, d_to, order_type, order_status, payment_method, city_obj)
    orders_qs = core["orders_qs"]

    total_orders = core["total_orders"]
    completed_orders = core["completed_orders"]
    successful_orders = core["successful_orders"]
    cancelled_orders = core["cancelled_orders"]
    failed_orders = core["failed_orders"]
    completed_gmv_iqd = core["completed_gmv_iqd"]
    total_revenues_iqd = core["total_revenues_iqd"]
    net_profit_iqd = core["net_profit_iqd"]

    average_order_value_iqd = round(core["gross_sales_iqd"] / total_orders) if total_orders else 0
    completion_rate_percent = _safe_pct(successful_orders, total_orders)
    cancellation_rate_percent = _safe_pct(cancelled_orders, total_orders)
    failure_rate_percent = _safe_pct(failed_orders, total_orders)
    if total_revenues_iqd > 0:
        profit_margin_percent = round((net_profit_iqd / total_revenues_iqd) * 100.0, 1)
    elif net_profit_iqd < 0:
        profit_margin_percent = -100.0
    else:
        profit_margin_percent = 0.0
    take_rate_percent = _safe_pct(total_revenues_iqd, completed_gmv_iqd)

    # Opportunity losses (cancelled & failed GMV + open dispute exposure)
    cancelled_gmv_iqd = int(
        orders_qs.filter(status=Order.Status.CANCELLED).aggregate(s=Sum("total_iqd"))["s"] or 0
    )
    failed_gmv_iqd = int(
        orders_qs.filter(status=Order.Status.FAILED).aggregate(s=Sum("total_iqd"))["s"] or 0
    )
    total_lost_gmv_iqd = cancelled_gmv_iqd + failed_gmv_iqd
    avg_commission_pct = float(
        CommissionRule.objects.filter(is_active=True).aggregate(avg=Avg("percent_rate"))["avg"] or 0
    )
    estimated_lost_commission_iqd = round(total_lost_gmv_iqd * avg_commission_pct / 100.0)

    open_disputes_qs = Dispute.objects.filter(
        status__in=[Dispute.Status.OPEN, Dispute.Status.UNDER_REVIEW]
    ).filter(_date_q("created_at__date", d_from, d_to))
    open_disputes_count = open_disputes_qs.count()
    open_disputes_exposure_iqd = int(open_disputes_qs.aggregate(s=Sum("disputed_amount_iqd"))["s"] or 0)

    # Period-over-period comparison
    comparison: dict[str, Any] = {"has_comparison": False}
    if d_from and d_to and d_from <= d_to:
        span_days = (d_to - d_from).days + 1
        prev_to = d_from - timedelta(days=1)
        prev_from = prev_to - timedelta(days=span_days - 1)
        prev = _compute_period_financials(prev_from, prev_to, order_type, order_status, payment_method, city_obj)
        comparison = {
            "has_comparison": True,
            "prev_date_from": prev_from.isoformat(),
            "prev_date_to": prev_to.isoformat(),
            "prev_orders": prev["total_orders"],
            "prev_gmv_iqd": prev["gross_sales_iqd"],
            "prev_revenues_iqd": prev["total_revenues_iqd"],
            "prev_losses_iqd": prev["total_expenses_and_losses_iqd"],
            "prev_net_profit_iqd": prev["net_profit_iqd"],
            "orders_delta_pct": _delta_pct(total_orders, prev["total_orders"]),
            "gmv_delta_pct": _delta_pct(core["gross_sales_iqd"], prev["gross_sales_iqd"]),
            "revenues_delta_pct": _delta_pct(total_revenues_iqd, prev["total_revenues_iqd"]),
            "losses_delta_pct": _delta_pct(
                core["total_expenses_and_losses_iqd"], prev["total_expenses_and_losses_iqd"]
            ),
            "net_profit_delta_pct": _delta_pct(net_profit_iqd, prev["net_profit_iqd"]),
        }

    # Timeline chart
    daily_series = _build_timeline_series(orders_qs, d_from, d_to)

    # Breakdown: by_type, by_status, by_payment_method
    comm_by_type_map: dict[str, int] = defaultdict(int)
    for otype, comm in CommissionEntry.objects.filter(order__in=orders_qs).values_list(
        "order__order_type", "commission_iqd"
    ):
        comm_by_type_map[otype] += int(comm or 0)

    type_rows_raw = list(
        orders_qs.values("order_type").annotate(
            count=Count("id"),
            total_iqd=Sum("total_iqd"),
            completed=Count("id", filter=Q(status__in=list(SUCCESS_STATUSES))),
            cancelled=Count("id", filter=Q(status=Order.Status.CANCELLED)),
        )
    )
    by_type = [
        {
            "order_type": row["order_type"],
            "label_ar": ORDER_TYPE_LABELS.get(row["order_type"], row["order_type"]),
            "count": int(row["count"] or 0),
            "total_iqd": int(row["total_iqd"] or 0),
            "completed": int(row["completed"] or 0),
            "cancelled": int(row["cancelled"] or 0),
            "commissions_iqd": comm_by_type_map.get(row["order_type"], 0),
            "percent": _safe_pct(row["count"] or 0, total_orders),
        }
        for row in type_rows_raw
    ]

    status_rows_raw = list(
        orders_qs.values("status").annotate(count=Count("id"), total_iqd=Sum("total_iqd"))
    )
    by_status = [
        {
            "status": row["status"],
            "label_ar": ORDER_STATUS_LABELS.get(row["status"], row["status"]),
            "count": int(row["count"] or 0),
            "total_iqd": int(row["total_iqd"] or 0),
            "percent": _safe_pct(row["count"] or 0, total_orders),
        }
        for row in status_rows_raw
    ]

    payment_rows_raw = list(
        orders_qs.values("payment_method").annotate(count=Count("id"), total_iqd=Sum("total_iqd"))
    )
    by_payment_method = [
        {
            "payment_method": row["payment_method"],
            "label_ar": PAYMENT_METHOD_LABELS.get(row["payment_method"], row["payment_method"]),
            "count": int(row["count"] or 0),
            "total_iqd": int(row["total_iqd"] or 0),
            "percent": _safe_pct(row["count"] or 0, total_orders),
        }
        for row in payment_rows_raw
    ]

    # Single-pass aggregation for governorates, stores, riders, and customers
    commission_lookup = dict(
        CommissionEntry.objects.filter(order__in=orders_qs).values_list("order_id", "commission_iqd")
    )

    store_wallets = {
        str(w["owner_store_id"]): int(w["available_balance_iqd"] or 0)
        for w in Wallet.objects.filter(
            wallet_type=Wallet.WalletType.MERCHANT, owner_store_id__isnull=False
        ).values("owner_store_id", "available_balance_iqd")
    }
    rider_wallets = {
        str(w["owner_user_id"]): int(w["available_balance_iqd"] or 0)
        for w in Wallet.objects.filter(
            wallet_type=Wallet.WalletType.RIDER, owner_user_id__isnull=False
        ).values("owner_user_id", "available_balance_iqd")
    }
    active_sub_rider_ids = set(
        str(rid)
        for rid in Subscription.objects.filter(
            status=Subscription.Status.ACTIVE, ends_at__gte=timezone.now()
        ).values_list("rider_id", flat=True)
    )

    gov_acc: dict[str, dict[str, Any]] = {}
    store_acc: dict[str, dict[str, Any]] = {}
    rider_acc: dict[str, dict[str, Any]] = {}
    customer_acc: dict[str, dict[str, Any]] = {}

    order_list = list(orders_qs)
    for o in order_list:
        comm_iqd = int(commission_lookup.get(o.id, 0) or 0)
        is_success = o.status in SUCCESS_STATUSES
        is_cancel = o.status == Order.Status.CANCELLED
        city_name = (
            o.branch.city.name_ar
            if o.branch and o.branch.city
            else (
                getattr(getattr(o.customer, "customer_profile", None), "city_name", "") or "غير محدد"
            )
        )

        # Governorate bucket
        g = gov_acc.setdefault(
            city_name,
            {
                "city_name": city_name,
                "orders_count": 0,
                "completed_count": 0,
                "cancelled_count": 0,
                "gmv_iqd": 0,
                "delivery_fees_iqd": 0,
                "commissions_iqd": 0,
            },
        )
        g["orders_count"] += 1
        if is_success:
            g["completed_count"] += 1
        if is_cancel:
            g["cancelled_count"] += 1
        g["gmv_iqd"] += int(o.total_iqd or 0)
        g["delivery_fees_iqd"] += int(o.delivery_fee_iqd or 0)
        g["commissions_iqd"] += comm_iqd

        # Store bucket
        if o.branch and o.branch.store:
            st = o.branch.store
            sid = str(st.id)
            sb = store_acc.setdefault(
                sid,
                {
                    "store_id": sid,
                    "name_ar": st.name_ar,
                    "store_type": st.store_type,
                    "store_type_ar": STORE_TYPE_LABELS.get(st.store_type, st.store_type),
                    "city": o.branch.city.name_ar if o.branch.city else "—",
                    "orders_count": 0,
                    "completed_count": 0,
                    "cancelled_count": 0,
                    "gross_sales_iqd": 0,
                    "commissions_iqd": 0,
                    "discounts_iqd": 0,
                    "rating_avg": round(float(st.rating_avg or 0), 1),
                    "wallet_balance_iqd": store_wallets.get(sid, 0),
                },
            )
            sb["orders_count"] += 1
            if is_success:
                sb["completed_count"] += 1
            if is_cancel:
                sb["cancelled_count"] += 1
            sb["gross_sales_iqd"] += int(o.total_iqd or 0)
            sb["commissions_iqd"] += comm_iqd
            if not is_cancel:
                sb["discounts_iqd"] += int(o.discount_iqd or 0)

        # Rider bucket
        if o.rider:
            rd = o.rider
            rid = str(rd.id)
            rb = rider_acc.setdefault(
                rid,
                {
                    "rider_id": rid,
                    "full_name": rd.user.full_name or rd.user.phone,
                    "phone": rd.user.phone,
                    "vehicle_type": rd.vehicle_type,
                    "orders_count": 0,
                    "completed_count": 0,
                    "cancelled_count": 0,
                    "delivery_fees_iqd": 0,
                    "gross_handled_iqd": 0,
                    "rating_avg": round(float(rd.rating_avg or 0), 1),
                    "wallet_balance_iqd": rider_wallets.get(str(rd.user_id), 0),
                    "has_active_subscription": rid in active_sub_rider_ids,
                },
            )
            rb["orders_count"] += 1
            if is_success:
                rb["completed_count"] += 1
                rb["delivery_fees_iqd"] += int(o.delivery_fee_iqd or 0)
            if is_cancel:
                rb["cancelled_count"] += 1
            rb["gross_handled_iqd"] += int(o.total_iqd or 0)

        # Customer bucket
        cu = o.customer
        cid = str(cu.id)
        cprof = getattr(cu, "customer_profile", None)
        cb = customer_acc.setdefault(
            cid,
            {
                "customer_id": cid,
                "full_name": cu.full_name or cu.phone,
                "phone": cu.phone,
                "loyalty_tier": getattr(cprof, "loyalty_tier", "STANDARD"),
                "orders_count": 0,
                "completed_count": 0,
                "cancelled_count": 0,
                "total_spent_iqd": 0,
            },
        )
        cb["orders_count"] += 1
        if is_success:
            cb["completed_count"] += 1
        if is_cancel:
            cb["cancelled_count"] += 1
        else:
            cb["total_spent_iqd"] += int(o.total_iqd or 0)

    by_governorate = sorted(
        [
            {
                **row,
                "completion_rate": _safe_pct(row["completed_count"], row["orders_count"]),
            }
            for row in gov_acc.values()
        ],
        key=lambda x: (-x["gmv_iqd"], -x["orders_count"]),
    )

    top_stores = sorted(
        [
            {
                **row,
                "completion_rate": _safe_pct(row["completed_count"], row["orders_count"]),
            }
            for row in store_acc.values()
        ],
        key=lambda x: (-x["gross_sales_iqd"], -x["orders_count"]),
    )[:25]

    top_riders = sorted(
        [
            {
                **row,
                "completion_rate": _safe_pct(row["completed_count"], row["orders_count"]),
            }
            for row in rider_acc.values()
        ],
        key=lambda x: (-x["completed_count"], -x["delivery_fees_iqd"], -x["orders_count"]),
    )[:25]

    top_customers = sorted(
        [
            {
                **row,
                "avg_order_iqd": round(row["total_spent_iqd"] / row["orders_count"])
                if row["orders_count"]
                else 0,
            }
            for row in customer_acc.values()
        ],
        key=lambda x: (-x["total_spent_iqd"], -x["orders_count"]),
    )[:20]

    # Cancellation reasons breakdown
    cancel_raw = list(
        Cancellation.objects.filter(order__in=orders_qs)
        .values("reason_code", "cancelled_by_role")
        .annotate(count=Count("id"), refund_iqd=Sum("refund_iqd"), penalty_iqd=Sum("penalty_iqd"))
        .order_by("-count")
    )
    cancellation_reasons = [
        {
            "reason_code": r["reason_code"],
            "reason_ar": CANCELLATION_REASON_LABELS.get(r["reason_code"], r["reason_code"]),
            "cancelled_by_role": r["cancelled_by_role"],
            "role_ar": CANCELLATION_ROLE_LABELS.get(r["cancelled_by_role"], r["cancelled_by_role"]),
            "count": int(r["count"] or 0),
            "refund_iqd": int(r["refund_iqd"] or 0),
            "penalty_iqd": int(r["penalty_iqd"] or 0),
        }
        for r in cancel_raw
    ]

    # Cashflow, Topups, Subscriptions, Wallet Balances, Settlements
    approved_topups = TopUpRequest.objects.filter(status=TopUpRequest.Status.APPROVED).filter(
        _date_q("created_at__date", d_from, d_to)
    )
    pending_topups = TopUpRequest.objects.filter(status=TopUpRequest.Status.PENDING).filter(
        _date_q("created_at__date", d_from, d_to)
    )
    topups_by_method = [
        {
            "method": r["method"],
            "label_ar": TOPUP_METHOD_LABELS.get(r["method"], r["method"]),
            "count": int(r["count"] or 0),
            "amount_iqd": int(r["amount_iqd"] or 0),
        }
        for r in approved_topups.values("method")
        .annotate(count=Count("id"), amount_iqd=Sum("amount_iqd"))
        .order_by("-amount_iqd")
    ]
    topups_by_channel = [
        {
            "channel_source": r["channel_source"],
            "label_ar": TOPUP_CHANNEL_LABELS.get(r["channel_source"], r["channel_source"]),
            "count": int(r["count"] or 0),
            "amount_iqd": int(r["amount_iqd"] or 0),
        }
        for r in approved_topups.values("channel_source")
        .annotate(count=Count("id"), amount_iqd=Sum("amount_iqd"))
        .order_by("-amount_iqd")
    ]

    paid_subs_qs = SubscriptionPayment.objects.filter(status=SubscriptionPayment.Status.PAID).filter(
        _paid_date_q(d_from, d_to)
    )
    subscriptions_by_method = [
        {
            "method": r["method"],
            "label_ar": TOPUP_METHOD_LABELS.get(r["method"], r["method"]),
            "count": int(r["count"] or 0),
            "amount_iqd": int(r["amount_iqd"] or 0),
        }
        for r in paid_subs_qs.values("method")
        .annotate(count=Count("id"), amount_iqd=Sum("amount_iqd"))
        .order_by("-amount_iqd")
    ]

    wallet_by_type_raw = {
        r["wallet_type"]: r
        for r in Wallet.objects.values("wallet_type").annotate(
            count=Count("id"),
            available_iqd=Sum("available_balance_iqd"),
            held_iqd=Sum("held_balance_iqd"),
        )
    }
    wallet_balances_by_type = [
        {
            "wallet_type": wtype,
            "label_ar": WALLET_TYPE_LABELS.get(wtype, wtype),
            "count": int((wallet_by_type_raw.get(wtype) or {}).get("count") or 0),
            "available_iqd": int((wallet_by_type_raw.get(wtype) or {}).get("available_iqd") or 0),
            "held_iqd": int((wallet_by_type_raw.get(wtype) or {}).get("held_iqd") or 0),
        }
        for wtype, _ in Wallet.WalletType.choices
    ]

    latest_recon = FinancialReconciliation.objects.order_by("-run_date", "-created_at").first()
    cashflow = {
        "topups_approved_count": approved_topups.count(),
        "topups_approved_iqd": int(approved_topups.aggregate(s=Sum("amount_iqd"))["s"] or 0),
        "topups_pending_count": pending_topups.count(),
        "topups_pending_iqd": int(pending_topups.aggregate(s=Sum("amount_iqd"))["s"] or 0),
        "topups_by_method": topups_by_method,
        "topups_by_channel": topups_by_channel,
        "subscriptions_paid_count": paid_subs_qs.count(),
        "subscriptions_paid_iqd": core["subscription_revenue_iqd"],
        "subscriptions_active_count": Subscription.objects.filter(
            status=Subscription.Status.ACTIVE, ends_at__gte=timezone.now()
        ).count(),
        "subscriptions_by_method": subscriptions_by_method,
        "settlements_completed_iqd": int(
            Settlement.objects.filter(status=Settlement.Status.COMPLETED)
            .filter(_date_q("created_at__date", d_from, d_to))
            .aggregate(s=Sum("total_iqd"))["s"]
            or 0
        ),
        "settlements_pending_iqd": int(
            Settlement.objects.filter(status=Settlement.Status.PENDING)
            .filter(_date_q("created_at__date", d_from, d_to))
            .aggregate(s=Sum("total_iqd"))["s"]
            or 0
        ),
        "merchant_payouts_paid_iqd": int(
            MerchantPayout.objects.filter(status=MerchantPayout.Status.PAID)
            .filter(_date_q("created_at__date", d_from, d_to))
            .aggregate(s=Sum("amount_iqd"))["s"]
            or 0
        ),
        "merchant_payouts_pending_iqd": int(
            MerchantPayout.objects.filter(status=MerchantPayout.Status.PENDING)
            .filter(_date_q("created_at__date", d_from, d_to))
            .aggregate(s=Sum("amount_iqd"))["s"]
            or 0
        ),
        "wallet_balances_by_type": wallet_balances_by_type,
        "latest_reconciliation": (
            {
                "run_date": latest_recon.run_date.isoformat(),
                "status": latest_recon.status,
                "status_ar": latest_recon.get_status_display(),
                "total_credits_iqd": int(latest_recon.total_credits_iqd),
                "total_debits_iqd": int(latest_recon.total_debits_iqd),
                "discrepancy_iqd": int(latest_recon.discrepancy_iqd),
            }
            if latest_recon
            else None
        ),
    }

    # Support & Risk snapshot
    support_risk = {
        "open_complaints": Complaint.objects.filter(
            status__in=[Complaint.Status.OPEN, Complaint.Status.INVESTIGATING]
        ).count(),
        "open_tickets": SupportTicket.objects.filter(
            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS]
        ).count(),
        "open_disputes": open_disputes_count,
        "open_disputes_exposure_iqd": open_disputes_exposure_iqd,
        "avg_rating": round(float(Rating.objects.aggregate(avg=Avg("score"))["avg"] or 0), 1),
        "total_ratings": Rating.objects.count(),
    }

    # Operating Expenses (date-filtered)
    expenses_qs = PlatformExpense.objects.select_related("created_by").filter(
        _date_q("expense_date", d_from, d_to)
    )
    total_exp = core["operating_expenses_iqd"]
    expenses_by_category = [
        {
            "category": r["category"],
            "label_ar": EXPENSE_CATEGORY_LABELS.get(r["category"], r["category"]),
            "count": int(r["count"] or 0),
            "amount_iqd": int(r["amount_iqd"] or 0),
            "percent": _safe_pct(r["amount_iqd"] or 0, total_exp),
        }
        for r in expenses_qs.values("category")
        .annotate(count=Count("id"), amount_iqd=Sum("amount_iqd"))
        .order_by("-amount_iqd")
    ]
    expenses = [serialize_expense(exp) for exp in expenses_qs[:200]]

    # Detailed order rows (up to 200)
    rows = []
    for o in order_list[:200]:
        city_label = (
            o.branch.city.name_ar
            if o.branch and o.branch.city
            else (getattr(getattr(o.customer, "customer_profile", None), "city_name", "") or "—")
        )
        rows.append(
            {
                "order_number": o.order_number,
                "order_type": o.order_type,
                "order_type_ar": ORDER_TYPE_LABELS.get(o.order_type, o.order_type),
                "status": o.status,
                "status_ar": ORDER_STATUS_LABELS.get(o.status, o.status),
                "customer": o.customer.full_name or o.customer.phone,
                "store": o.branch.store.name_ar if o.branch else "—",
                "rider": (o.rider.user.full_name or o.rider.user.phone) if o.rider else "—",
                "subtotal_iqd": int(o.subtotal_iqd or 0),
                "delivery_fee_iqd": int(o.delivery_fee_iqd or 0),
                "discount_iqd": int(o.discount_iqd or 0),
                "service_fee_iqd": int(o.service_fee_iqd or 0),
                "commission_iqd": int(commission_lookup.get(o.id, 0) or 0),
                "total_iqd": int(o.total_iqd or 0),
                "payment_method": o.payment_method,
                "payment_method_ar": PAYMENT_METHOD_LABELS.get(o.payment_method, o.payment_method),
                "city": city_label,
                "created_at": o.created_at.isoformat(),
            }
        )

    scoped_warning = bool(order_type or order_status or payment_method or city_obj)

    return {
        "summary": {
            # Backward-compatible keys
            "total_orders": total_orders,
            "completed_orders": completed_orders,
            "cancelled_orders": cancelled_orders,
            "gross_sales_iqd": core["gross_sales_iqd"],
            "total_commissions_iqd": core["order_commissions_iqd"],
            # Extended KPIs
            "delivered_orders": core["delivered_orders"],
            "successful_orders": successful_orders,
            "active_orders": core["active_orders"],
            "failed_orders": failed_orders,
            "disputed_orders": core["disputed_orders"],
            "completed_gmv_iqd": completed_gmv_iqd,
            "subtotal_volume_iqd": core["subtotal_volume_iqd"],
            "delivery_fee_volume_iqd": core["delivery_fee_volume_iqd"],
            "service_fee_volume_iqd": core["service_fee_volume_iqd"],
            "total_discounts_iqd": core["total_discounts_iqd"],
            "average_order_value_iqd": average_order_value_iqd,
            "completion_rate_percent": completion_rate_percent,
            "cancellation_rate_percent": cancellation_rate_percent,
            "failure_rate_percent": failure_rate_percent,
            "total_revenues_iqd": total_revenues_iqd,
            "total_direct_losses_iqd": core["total_direct_losses_iqd"],
            "total_operating_expenses_iqd": core["operating_expenses_iqd"],
            "total_expenses_and_losses_iqd": core["total_expenses_and_losses_iqd"],
            "gross_profit_iqd": core["gross_profit_iqd"],
            "net_profit_iqd": net_profit_iqd,
            "profit_margin_percent": profit_margin_percent,
            "take_rate_percent": take_rate_percent,
            "is_profitable": net_profit_iqd >= 0,
        },
        "pnl": {
            "revenues": {
                "order_commissions_iqd": core["order_commissions_iqd"],
                "service_fees_iqd": core["service_fees_iqd"],
                "subscription_revenue_iqd": core["subscription_revenue_iqd"],
                "cancellation_penalties_iqd": core["cancellation_penalties_iqd"],
                "other_platform_credits_iqd": core["other_platform_credits_iqd"],
                "total_revenues_iqd": total_revenues_iqd,
            },
            "losses": {
                "order_discounts_iqd": core["order_discounts_iqd"],
                "wallet_refunds_iqd": core["wallet_refunds_iqd"],
                "dispute_losses_iqd": core["dispute_losses_iqd"],
                "platform_debit_adjustments_iqd": core["platform_debit_adjustments_iqd"],
                "total_direct_losses_iqd": core["total_direct_losses_iqd"],
                "operating_expenses_iqd": core["operating_expenses_iqd"],
                "total_expenses_and_losses_iqd": core["total_expenses_and_losses_iqd"],
            },
            "opportunity_losses": {
                "cancelled_gmv_iqd": cancelled_gmv_iqd,
                "failed_gmv_iqd": failed_gmv_iqd,
                "total_lost_gmv_iqd": total_lost_gmv_iqd,
                "avg_commission_rate_percent": round(avg_commission_pct, 1),
                "estimated_lost_commission_iqd": estimated_lost_commission_iqd,
                "open_disputes_count": open_disputes_count,
                "open_disputes_exposure_iqd": open_disputes_exposure_iqd,
            },
            "net": {
                "gross_profit_iqd": core["gross_profit_iqd"],
                "net_profit_iqd": net_profit_iqd,
                "profit_margin_percent": profit_margin_percent,
                "take_rate_percent": take_rate_percent,
                "is_profitable": net_profit_iqd >= 0,
            },
        },
        "comparison": comparison,
        "daily_series": daily_series,
        "cashflow": cashflow,
        "by_type": by_type,
        "by_status": by_status,
        "by_payment_method": by_payment_method,
        "by_governorate": by_governorate,
        "top_stores": top_stores,
        "top_riders": top_riders,
        "top_customers": top_customers,
        "cancellation_reasons": cancellation_reasons,
        "support_risk": support_risk,
        "expenses_by_category": expenses_by_category,
        "expenses": expenses,
        "rows": rows,
        "filters_applied": {
            "date_from": d_from.isoformat() if d_from else "",
            "date_to": d_to.isoformat() if d_to else "",
            "order_type": order_type or "",
            "status": order_status or "",
            "payment_method": payment_method or "",
            "city_id": city_id or "",
            "city_name": city_obj.name_ar if city_obj else "",
            "scoped_warning": scoped_warning,
        },
    }


def serialize_expense(exp: PlatformExpense) -> dict[str, Any]:
    return {
        "id": str(exp.id),
        "title": exp.title,
        "category": exp.category,
        "category_ar": exp.get_category_display(),
        "amount_iqd": int(exp.amount_iqd),
        "expense_date": exp.expense_date.isoformat(),
        "payment_channel": exp.payment_channel,
        "payment_channel_ar": exp.get_payment_channel_display(),
        "reference_no": exp.reference_no,
        "notes": exp.notes,
        "created_by_name": (
            (exp.created_by.full_name or exp.created_by.phone) if exp.created_by else "النظام"
        ),
        "created_at": exp.created_at.isoformat(),
    }


def export_report_csv(report: dict[str, Any], section: str = "orders") -> HttpResponse:
    """Export the requested report section as UTF-8 BOM CSV."""
    sec = (section or "orders").strip().lower()
    buf = io.StringIO()
    writer = csv.writer(buf)

    if sec == "pnl":
        rev = report["pnl"]["revenues"]
        loss = report["pnl"]["losses"]
        opp = report["pnl"]["opportunity_losses"]
        net = report["pnl"]["net"]
        writer.writerow(["section", "item_ar", "amount_iqd", "notes"])
        writer.writerow(["الإيرادات", "عمولات الطلبات", rev["order_commissions_iqd"], "CommissionEntry"])
        writer.writerow(["الإيرادات", "رسوم الخدمة للطلبات الناجحة", rev["service_fees_iqd"], "service_fee_iqd"])
        writer.writerow(["الإيرادات", "إيرادات اشتراكات المناديب", rev["subscription_revenue_iqd"], "SubscriptionPayment PAID"])
        writer.writerow(["الإيرادات", "غرامات الإلغاء", rev["cancellation_penalties_iqd"], "Cancellation penalty_iqd"])
        writer.writerow(["الإيرادات", "إيرادات وتعديلات دائنة إضافية", rev["other_platform_credits_iqd"], "PLATFORM_REVENUE credits"])
        writer.writerow(["الإيرادات", "إجمالي الإيرادات", rev["total_revenues_iqd"], ""])
        writer.writerow(["الخسائر المباشرة", "خصومات الكوبونات والعروض", loss["order_discounts_iqd"], "Non-cancelled order discounts"])
        writer.writerow(["الخسائر المباشرة", "استردادات المحافظ للعملاء", loss["wallet_refunds_iqd"], "WalletLedger REFUND"])
        writer.writerow(["الخسائر المباشرة", "خسائر النزاعات المحسومة بالاسترداد", loss["dispute_losses_iqd"], "Dispute RESOLVED_REFUND"])
        writer.writerow(["الخسائر المباشرة", "خصومات وتعديلات مدينة على المنصة", loss["platform_debit_adjustments_iqd"], "PLATFORM_REVENUE debits"])
        writer.writerow(["الخسائر المباشرة", "إجمالي الخسائر المباشرة", loss["total_direct_losses_iqd"], ""])
        writer.writerow(["المصاريف التشغيلية", "إجمالي المصاريف التشغيلية المسجلة", loss["operating_expenses_iqd"], "PlatformExpense"])
        writer.writerow(["الصافي", "الربح الإجمالي (قبل المصاريف التشغيلية)", net["gross_profit_iqd"], ""])
        writer.writerow(["الصافي", "صافي الربح / الخسارة", net["net_profit_iqd"], f"هامش الربح {net['profit_margin_percent']}%"])
        writer.writerow(["مبيعات ضائعة (معلوماتي)", "قيمة الطلبات الملغاة (GMV)", opp["cancelled_gmv_iqd"], "لا يدخل في صافي الربح المحاسبي"])
        writer.writerow(["مبيعات ضائعة (معلوماتي)", "العمولة الضائعة المقدرة", opp["estimated_lost_commission_iqd"], f"متوسط العمولة {opp['avg_commission_rate_percent']}%"])
        filename = "jeebli-pnl-statement.csv"

    elif sec == "stores":
        writer.writerow([
            "store_id", "name_ar", "store_type_ar", "city", "orders_count",
            "completed_count", "cancelled_count", "completion_rate_pct",
            "gross_sales_iqd", "commissions_iqd", "discounts_iqd", "rating_avg", "wallet_balance_iqd",
        ])
        for s in report["top_stores"]:
            writer.writerow([
                s["store_id"], s["name_ar"], s["store_type_ar"], s["city"], s["orders_count"],
                s["completed_count"], s["cancelled_count"], s["completion_rate"],
                s["gross_sales_iqd"], s["commissions_iqd"], s["discounts_iqd"], s["rating_avg"], s["wallet_balance_iqd"],
            ])
        filename = "jeebli-stores-report.csv"

    elif sec == "riders":
        writer.writerow([
            "rider_id", "full_name", "phone", "vehicle_type", "orders_count",
            "completed_count", "cancelled_count", "completion_rate_pct",
            "delivery_fees_iqd", "gross_handled_iqd", "rating_avg", "wallet_balance_iqd", "has_active_subscription",
        ])
        for r in report["top_riders"]:
            writer.writerow([
                r["rider_id"], r["full_name"], r["phone"], r["vehicle_type"], r["orders_count"],
                r["completed_count"], r["cancelled_count"], r["completion_rate"],
                r["delivery_fees_iqd"], r["gross_handled_iqd"], r["rating_avg"],
                r["wallet_balance_iqd"], "نعم" if r["has_active_subscription"] else "لا",
            ])
        filename = "jeebli-riders-report.csv"

    elif sec == "governorates":
        writer.writerow([
            "city_name", "orders_count", "completed_count", "cancelled_count",
            "completion_rate_pct", "gmv_iqd", "delivery_fees_iqd", "commissions_iqd",
        ])
        for g in report["by_governorate"]:
            writer.writerow([
                g["city_name"], g["orders_count"], g["completed_count"], g["cancelled_count"],
                g["completion_rate"], g["gmv_iqd"], g["delivery_fees_iqd"], g["commissions_iqd"],
            ])
        filename = "jeebli-governorates-report.csv"

    elif sec == "expenses":
        writer.writerow([
            "title", "category_ar", "amount_iqd", "expense_date",
            "payment_channel_ar", "reference_no", "notes", "created_by_name",
        ])
        for e in report["expenses"]:
            writer.writerow([
                e["title"], e["category_ar"], e["amount_iqd"], e["expense_date"],
                e["payment_channel_ar"], e["reference_no"], e["notes"], e["created_by_name"],
            ])
        filename = "jeebli-expenses-report.csv"

    else:
        writer.writerow([
            "order_number", "order_type", "status", "customer", "store", "rider",
            "subtotal_iqd", "delivery_fee_iqd", "discount_iqd", "service_fee_iqd",
            "commission_iqd", "total_iqd", "payment_method", "city", "created_at",
        ])
        for r in report["rows"]:
            writer.writerow([
                r["order_number"], r["order_type"], r["status"], r["customer"], r["store"], r["rider"],
                r["subtotal_iqd"], r["delivery_fee_iqd"], r["discount_iqd"], r["service_fee_iqd"],
                r["commission_iqd"], r["total_iqd"], r["payment_method"], r["city"], r["created_at"],
            ])
        filename = "jeebli-orders-report.csv"

    resp = HttpResponse(buf.getvalue().encode("utf-8-sig"), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{filename}"'
    return resp
