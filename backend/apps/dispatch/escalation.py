"""Timeouts, escalations, rider rejection & automatic reassignment engine."""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import RiderProfile, User
from apps.accounts.services import record_audit_log
from apps.dispatch.models import OrderAssignment
from apps.notifications.fcm_service import send_role_push
from apps.notifications.models import DeviceToken
from apps.orders.models import Order, OrderStatusHistory
from apps.support.models import SystemSetting
from apps.wallets.models import Wallet, WalletLedger

WATCHDOG_HEARTBEAT_KEY = "dispatch_watchdog_heartbeat"
DEFAULT_RIDER_CASH_LIMIT_IQD = 150_000


def get_rider_cod_summary(rider: RiderProfile) -> dict:
    """Compute held COD cash, earnings, and cash cap strictly from server Wallet & Ledger."""
    wallet = Wallet.objects.filter(
        owner_user=rider.user, wallet_type=Wallet.WalletType.RIDER
    ).first()
    cash_limit_iqd = int(getattr(wallet, "credit_limit_iqd", 0) or 0)
    if cash_limit_iqd <= 0:
        cash_limit_iqd = DEFAULT_RIDER_CASH_LIMIT_IQD

    if wallet is not None:
        held_from_wallet = max(0, int(wallet.held_balance_iqd or 0))
        # Negative available balance also represents cash owed to platform
        owed_from_negative = max(0, -int(wallet.available_balance_iqd or 0))
        held_cash_iqd = max(held_from_wallet, owed_from_negative)
        earnings_iqd = int(
            WalletLedger.objects.filter(
                wallet=wallet,
                entry_type__in=[WalletLedger.EntryType.CREDIT, WalletLedger.EntryType.COMMISSION],
                amount_iqd__gt=0,
            ).aggregate(total=Sum("amount_iqd"))["total"]
            or 0
        )
    else:
        held_cash_iqd = 0
        earnings_iqd = 0

    return {
        "held_cash_iqd": held_cash_iqd,
        "cash_limit_iqd": cash_limit_iqd,
        "earnings_iqd": earnings_iqd,
        "at_cash_limit": held_cash_iqd >= cash_limit_iqd,
    }


def _find_next_eligible_rider(order: Order, exclude_rider_ids: set) -> RiderProfile | None:
    """Select next online, active rider below COD cash limit who hasn't rejected/expired this order."""
    candidates = (
        RiderProfile.objects.select_related("user")
        .filter(status=RiderProfile.Status.ACTIVE, is_online=True, user__is_active=True)
        .exclude(id__in=exclude_rider_ids)
        .order_by("created_at")[:25]
    )
    for cand in candidates:
        summary = get_rider_cod_summary(cand)
        if not summary["at_cash_limit"]:
            return cand
    return None


def _notify_admins(*, event_type: str, title_ar: str, body_ar: str, order: Order, dedup_key: str) -> None:
    admins = User.objects.filter(is_active=True, is_staff=True)[:10]
    for adm in admins:
        send_role_push(
            user=adm,
            role=DeviceToken.Role.ADMIN,
            event_type=event_type,
            title_ar=title_ar,
            body_ar=body_ar,
            order_id=str(order.id),
            dedup_key=f"{dedup_key}:{adm.id}",
        )


def reject_rider_offer(*, order_id, rider: RiderProfile, reason: str = "", request=None) -> dict:
    """Record rider rejection, release order, audit it, and auto-offer to next eligible rider."""
    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise ValidationError({"reason": "يرجى ذكر سبب رفض الطلب."})

    with transaction.atomic():
        order = Order.objects.select_for_update().get(id=order_id)
        if order.status in {Order.Status.DELIVERED, Order.Status.COMPLETED, Order.Status.CANCELLED, Order.Status.FAILED}:
            raise ValidationError({"order": "لا يمكن رفض طلب منتهٍ أو ملغي."})

        now = timezone.now()
        updated_existing = OrderAssignment.objects.filter(
            order=order,
            rider=rider,
            status__in=[OrderAssignment.Status.OFFERED, OrderAssignment.Status.ACCEPTED],
        ).update(status=OrderAssignment.Status.REJECTED, responded_at=now)
        if not updated_existing:
            OrderAssignment.objects.create(
                order=order,
                rider=rider,
                status=OrderAssignment.Status.REJECTED,
                responded_at=now,
            )

        from_status = order.status
        if order.rider_id == rider.id:
            order.rider = None
            order.status = Order.Status.SEARCHING_RIDER
            order.save(update_fields=["rider", "status", "updated_at"])

        OrderStatusHistory.objects.create(
            order=order,
            from_status=from_status,
            to_status=order.status,
            actor=rider.user,
            actor_role="RIDER",
            note=f"رفض المندوب الطلب: {clean_reason[:200]}",
        )

        excluded = set(
            OrderAssignment.objects.filter(
                order=order,
                status__in=[OrderAssignment.Status.REJECTED, OrderAssignment.Status.EXPIRED],
            ).values_list("rider_id", flat=True)
        )
        next_rider = _find_next_eligible_rider(order, excluded)
        next_offer_id = None
        if next_rider is not None:
            offer = OrderAssignment.objects.create(
                order=order,
                rider=next_rider,
                status=OrderAssignment.Status.OFFERED,
                expires_at=now + timedelta(minutes=3),
            )
            next_offer_id = str(offer.id)
            send_role_push(
                user=next_rider.user,
                role=DeviceToken.Role.RIDER,
                event_type="ORDER_OFFER_REASSIGNED",
                title_ar=f"طلب جديد #{order.order_number}",
                body_ar="لديك طلب جديد بانتظار القبول ضمن المهلة المحددة.",
                order_id=str(order.id),
                dedup_key=f"rider-offer:{order.id}:{next_rider.id}:{offer.id}",
            )

        record_audit_log(
            actor=rider.user,
            action="RIDER_REJECTED_AUTO_REASSIGNED",
            entity_type="Order",
            entity_id=str(order.id),
            after={
                "rejected_by_rider_id": str(rider.id),
                "reason": clean_reason[:200],
                "reoffered_to_rider_id": str(next_rider.id) if next_rider else None,
                "next_offer_id": next_offer_id,
            },
            request=request,
        )

    return {
        "order_id": str(order.id),
        "order_number": order.order_number,
        "status": order.status,
        "reoffered_to_rider_id": str(next_rider.id) if next_rider else None,
        "next_offer_id": next_offer_id,
    }


def run_timeouts_and_escalations_sweep(
    *,
    merchant_timeout_min: int = 5,
    rider_timeout_min: int = 3,
    stuck_stage_min: int = 20,
) -> dict:
    """Periodic watchdog detecting merchant timeouts, rider offer timeouts, and stuck orders."""
    now = timezone.now()
    merchant_cutoff = now - timedelta(minutes=merchant_timeout_min)
    rider_cutoff = now - timedelta(minutes=rider_timeout_min)
    stuck_cutoff = now - timedelta(minutes=stuck_stage_min)

    merchant_escalated = []
    rider_reassigned = []
    stuck_escalated = []

    # 1. Merchant response timeout (PENDING_MERCHANT past deadline)
    timed_out_merchant_orders = Order.objects.filter(
        status=Order.Status.PENDING_MERCHANT,
        created_at__lte=merchant_cutoff,
    )[:50]
    for order in timed_out_merchant_orders:
        dedup = f"merchant-timeout:{order.id}"
        already = OrderStatusHistory.objects.filter(
            order=order, note__contains="[ESCALATION:MERCHANT_TIMEOUT]"
        ).exists()
        if already:
            continue
        OrderStatusHistory.objects.create(
            order=order,
            from_status=order.status,
            to_status=order.status,
            actor=None,
            actor_role="SYSTEM",
            note=f"[ESCALATION:MERCHANT_TIMEOUT] تجاوز المطعم مهلة الرد ({merchant_timeout_min} دقائق).",
        )
        record_audit_log(
            actor=None,
            action="ORDER_MERCHANT_TIMEOUT_ESCALATED",
            entity_type="Order",
            entity_id=str(order.id),
            after={"order_number": order.order_number, "timeout_min": merchant_timeout_min},
        )
        _notify_admins(
            event_type="MERCHANT_TIMEOUT_ESCALATION",
            title_ar=f"تصعيد: تأخر رد المطعم #{order.order_number}",
            body_ar=f"الطلب #{order.order_number} لم يقبل أو يرفض من المطعم خلال {merchant_timeout_min} دقائق.",
            order=order,
            dedup_key=dedup,
        )
        merchant_escalated.append(order.order_number)

    # 2. Rider offer / assignment timeout -> expire & auto-reoffer to next eligible rider
    expired_offers = OrderAssignment.objects.select_related("order", "rider__user").filter(
        status=OrderAssignment.Status.OFFERED,
        offered_at__lte=rider_cutoff,
    )[:50]
    for offer in expired_offers:
        with transaction.atomic():
            locked_offer = OrderAssignment.objects.select_for_update().get(id=offer.id)
            if locked_offer.status != OrderAssignment.Status.OFFERED:
                continue
            locked_offer.status = OrderAssignment.Status.EXPIRED
            locked_offer.responded_at = now
            locked_offer.save(update_fields=["status", "responded_at", "updated_at"])

            order = Order.objects.select_for_update().get(id=locked_offer.order_id)
            if order.rider_id is not None or order.status not in {
                Order.Status.READY_FOR_PICKUP,
                Order.Status.SEARCHING_RIDER,
                Order.Status.RIDER_ASSIGNED,
            }:
                continue

            excluded = set(
                OrderAssignment.objects.filter(
                    order=order,
                    status__in=[OrderAssignment.Status.REJECTED, OrderAssignment.Status.EXPIRED],
                ).values_list("rider_id", flat=True)
            )
            next_rider = _find_next_eligible_rider(order, excluded)
            next_offer_id = None
            if next_rider is not None:
                new_offer = OrderAssignment.objects.create(
                    order=order,
                    rider=next_rider,
                    status=OrderAssignment.Status.OFFERED,
                    expires_at=now + timedelta(minutes=rider_timeout_min),
                )
                next_offer_id = str(new_offer.id)
                send_role_push(
                    user=next_rider.user,
                    role=DeviceToken.Role.RIDER,
                    event_type="ORDER_OFFER_TIMEOUT_REASSIGNED",
                    title_ar=f"طلب جديد #{order.order_number}",
                    body_ar="تم تحويل الطلب إليك بعد انتهاء مهلة المندوب السابق.",
                    order_id=str(order.id),
                    dedup_key=f"rider-timeout-offer:{order.id}:{next_rider.id}:{new_offer.id}",
                )

            OrderStatusHistory.objects.create(
                order=order,
                from_status=order.status,
                to_status=order.status,
                actor=None,
                actor_role="SYSTEM",
                note=f"[ESCALATION:RIDER_TIMEOUT] انتهت مهلة قبول المندوب وأُعيد الإسناد تلقائياً.",
            )
            record_audit_log(
                actor=None,
                action="ORDER_RIDER_TIMEOUT_REASSIGNED",
                entity_type="Order",
                entity_id=str(order.id),
                after={
                    "expired_rider_id": str(locked_offer.rider_id),
                    "reoffered_to_rider_id": str(next_rider.id) if next_rider else None,
                    "next_offer_id": next_offer_id,
                },
            )
            _notify_admins(
                event_type="RIDER_TIMEOUT_REASSIGNED",
                title_ar=f"إعادة إسناد تلقائية للطلب #{order.order_number}",
                body_ar="انتهت مهلة قبول المندوب وتم تحويل العرض تلقائياً.",
                order=order,
                dedup_key=f"rider-timeout-adm:{order.id}:{locked_offer.id}",
            )
            rider_reassigned.append(order.order_number)

    # 3. Stuck orders in active stages
    stuck_orders = Order.objects.filter(
        status__in=[
            Order.Status.PREPARING,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.EN_ROUTE_TO_CUSTOMER,
        ],
        updated_at__lte=stuck_cutoff,
    )[:50]
    for order in stuck_orders:
        marker = f"[ESCALATION:STUCK:{order.status}]"
        if OrderStatusHistory.objects.filter(order=order, note__contains=marker).exists():
            continue
        OrderStatusHistory.objects.create(
            order=order,
            from_status=order.status,
            to_status=order.status,
            actor=None,
            actor_role="SYSTEM",
            note=f"{marker} الطلب عالق في مرحلة {order.status} لأكثر من {stuck_stage_min} دقيقة.",
        )
        record_audit_log(
            actor=None,
            action="ORDER_STUCK_ESCALATED",
            entity_type="Order",
            entity_id=str(order.id),
            after={"order_number": order.order_number, "status": order.status, "stuck_min": stuck_stage_min},
        )
        _notify_admins(
            event_type="ORDER_STUCK_ESCALATION",
            title_ar=f"طلب عالق #{order.order_number}",
            body_ar=f"الطلب #{order.order_number} متوقف في حالة {order.status} لأكثر من {stuck_stage_min} دقيقة.",
            order=order,
            dedup_key=f"stuck:{order.id}:{order.status}",
        )
        stuck_escalated.append(order.order_number)

    summary = {
        "ran_at": now.isoformat(),
        "merchant_escalated": merchant_escalated,
        "rider_reassigned": rider_reassigned,
        "stuck_escalated": stuck_escalated,
    }
    SystemSetting.objects.update_or_create(
        key=WATCHDOG_HEARTBEAT_KEY,
        defaults={
            "value_json": summary,
            "description": "Dispatch timeouts & escalation watchdog last run heartbeat",
            "is_public": False,
        },
    )
    return summary
