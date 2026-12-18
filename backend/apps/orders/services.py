"""Order creation, pricing snapshot freezing, state machine transitions, and cancellation."""

from __future__ import annotations

import secrets
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import CustomerProfile
from apps.accounts.services import evaluate_customer_tier_progression, record_audit_log
from apps.catalog.models import Product
from apps.orders.models import Cancellation, Order, OrderItem, OrderStatusHistory, PricingRule

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    Order.Status.DRAFT: {Order.Status.CREATED, Order.Status.CANCELLED},
    Order.Status.CREATED: {
        Order.Status.PENDING_MERCHANT,
        Order.Status.SEARCHING_RIDER,
        Order.Status.CANCELLED,
    },
    Order.Status.PENDING_MERCHANT: {
        Order.Status.MERCHANT_ACCEPTED,
        Order.Status.CANCELLED,
    },
    Order.Status.MERCHANT_ACCEPTED: {Order.Status.PREPARING, Order.Status.CANCELLED},
    Order.Status.PREPARING: {Order.Status.READY_FOR_PICKUP, Order.Status.CANCELLED},
    Order.Status.READY_FOR_PICKUP: {
        Order.Status.SEARCHING_RIDER,
        Order.Status.RIDER_ASSIGNED,
        Order.Status.CANCELLED,
    },
    Order.Status.SEARCHING_RIDER: {
        Order.Status.RIDER_ASSIGNED,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.RIDER_ASSIGNED: {
        Order.Status.EN_ROUTE_TO_PICKUP,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.EN_ROUTE_TO_PICKUP: {
        Order.Status.ARRIVED_AT_PICKUP,
        Order.Status.PICKED_UP,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.ARRIVED_AT_PICKUP: {
        Order.Status.PICKED_UP,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.PICKED_UP: {
        Order.Status.EN_ROUTE_TO_CUSTOMER,
        Order.Status.FAILED,
    },
    Order.Status.EN_ROUTE_TO_CUSTOMER: {
        Order.Status.DELIVERED,
        Order.Status.FAILED,
    },
    Order.Status.DELIVERED: {
        Order.Status.COMPLETED,
        Order.Status.DISPUTED,
    },
    Order.Status.FAILED: {Order.Status.DISPUTED},
    Order.Status.DISPUTED: {Order.Status.COMPLETED, Order.Status.CANCELLED},
    Order.Status.COMPLETED: set(),
    Order.Status.CANCELLED: set(),
}


def generate_order_number() -> str:
    year = timezone.localdate().year
    token = secrets.token_hex(3).upper()
    return f"JB-{year}-{token}"


def _extract_lat_lng(snapshot: dict | None) -> tuple[float, float] | None:
    if not isinstance(snapshot, dict):
        return None
    raw_lat = snapshot.get("lat")
    raw_lng = snapshot.get("lng")
    if raw_lat in (None, "") or raw_lng in (None, ""):
        return None
    try:
        lat, lng = float(raw_lat), float(raw_lng)
        if -90 <= lat <= 90 and -180 <= lng <= 180:
            return lat, lng
    except (TypeError, ValueError):
        return None
    return None


def _resolve_pricing_snapshot(
    order_type: str,
    branch=None,
    pickup_snapshot: dict | None = None,
    dropoff_snapshot: dict | None = None,
) -> tuple[int, dict]:
    # 1. Dynamic distance-based delivery pricing when both origin & destination coordinates are present
    origin_coords = (
        (float(branch.lat), float(branch.lng))
        if (branch is not None and branch.lat is not None and branch.lng is not None)
        else _extract_lat_lng(pickup_snapshot)
    )
    dest_coords = _extract_lat_lng(dropoff_snapshot)
    fallback_fee = int(branch.delivery_fee_iqd) if (branch and branch.delivery_fee_iqd) else 2500

    if origin_coords and dest_coords:
        from apps.dispatch.pricing_zones import calculate_distance_delivery_fee

        quote = calculate_distance_delivery_fee(
            origin_coords[0],
            origin_coords[1],
            dest_coords[0],
            dest_coords[1],
            fallback_fee_iqd=fallback_fee,
        )
        if quote["enabled"]:
            if not quote["within_range"]:
                raise ValidationError(
                    {
                        "dropoff_address": (
                            f"عذراً، المسافة ({quote['road_distance_km']} كم) تتجاوز الحد الأقصى للتوصيل "
                            f"({quote['max_delivery_distance_km']} كم)."
                        )
                    }
                )
            return int(quote["delivery_fee_iqd"]), {
                "rule_id": None,
                "name": "Distance-Based Delivery Pricing",
                "applied_delivery_fee_iqd": int(quote["delivery_fee_iqd"]),
                **quote,
            }

    # 2. Fallback to static PricingRule or branch delivery fee
    city_id = branch.city_id if branch else None
    rule = (
        PricingRule.objects.filter(is_active=True, order_type=order_type, city_id=city_id).first()
        or PricingRule.objects.filter(is_active=True, order_type=order_type, city__isnull=True).first()
    )
    if rule:
        fee = max(rule.min_fee_iqd, min(rule.max_fee_iqd, int(Decimal(rule.base_fee_iqd) * rule.surge_multiplier)))
        if branch and order_type == Order.OrderType.PARTNER_STORE and branch.delivery_fee_iqd:
            fee = branch.delivery_fee_iqd
        snapshot = {
            "rule_id": str(rule.id),
            "name": rule.name,
            "base_fee_iqd": rule.base_fee_iqd,
            "per_km_fee_iqd": rule.per_km_fee_iqd,
            "surge_multiplier": str(rule.surge_multiplier),
            "applied_delivery_fee_iqd": fee,
        }
        return fee, snapshot

    fee = branch.delivery_fee_iqd if branch else 2500
    return fee, {
        "rule_id": None,
        "name": "Default Fallback",
        "applied_delivery_fee_iqd": fee,
    }


@transaction.atomic
def create_order(
    *,
    customer,
    order_type: str,
    branch=None,
    items_data: list[dict],
    pickup_address_snapshot: dict | None = None,
    dropoff_address_snapshot: dict | None = None,
    task_description: str = "",
    estimated_budget_iqd: int | None = None,
    payment_method: str = Order.PaymentMethod.COD,
    scheduled_for=None,
    idempotency_key: str = "",
) -> tuple[Order, bool]:
    """Create an order for any of the 3 tracks with idempotency and frozen pricing snapshot."""
    if idempotency_key:
        existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing, False

    # Enforce server-controlled pilot scope feature flags (COD-only / partner-only pilot toggles)
    from apps.support.models import SystemSetting

    pilot_setting = SystemSetting.objects.filter(key="pilot_scope_flags").first()
    pilot_cfg = pilot_setting.value_json if (pilot_setting and isinstance(pilot_setting.value_json, dict)) else {}
    if payment_method == Order.PaymentMethod.WALLET and pilot_cfg.get("wallet_checkout_enabled") is False:
        raise ValidationError({"payment_method": "الدفع عبر المحفظة متوقف مؤقتاً ضمن نطاق الإطلاق التجريبي (الدفع عند الاستلام فقط)."})
    if order_type == Order.OrderType.NON_PARTNER_PURCHASE and pilot_cfg.get("non_partner_purchase_enabled") is False:
        raise ValidationError({"order_type": "خدمة التسوق من غير الشركاء متوقفة مؤقتاً ضمن نطاق الإطلاق التجريبي."})
    if order_type == Order.OrderType.PRIVATE_RIDER and pilot_cfg.get("private_rider_enabled") is False:
        raise ValidationError({"order_type": "خدمة المندوب الخاص متوقفة مؤقتاً ضمن نطاق الإطلاق التجريبي."})

    if order_type == Order.OrderType.PARTNER_STORE:
        if branch is None:
            raise ValidationError({"branch": "يجب تحديد فرع المتجر لطلبات المتاجر المشتركة."})
        if branch.is_paused or not branch.store.is_active or not branch.store.is_accepting_orders:
            raise ValidationError({"branch": "هذا الفرع متوقف عن استقبال الطلبات حالياً."})
        from apps.merchants.models import StoreHour

        now_local = timezone.localtime(timezone.now())
        today_dow = now_local.weekday()
        today_hour = StoreHour.objects.filter(branch=branch, day_of_week=today_dow).first()
        if today_hour is not None:
            if today_hour.is_closed:
                raise ValidationError({"branch": "هذا الفرع مغلق حالياً حسب ساعات العمل المحددة."})
            now_t = now_local.time()
            if today_hour.open_time and today_hour.close_time:
                if today_hour.open_time <= today_hour.close_time:
                    outside = not (today_hour.open_time <= now_t <= today_hour.close_time)
                else:
                    # Overnight window (e.g. 18:00 -> 02:00)
                    outside = not (now_t >= today_hour.open_time or now_t <= today_hour.close_time)
                if outside:
                    raise ValidationError(
                        {
                            "branch": (
                                f"هذا الفرع خارج ساعات العمل حالياً "
                                f"({today_hour.open_time.strftime('%H:%M')} - {today_hour.close_time.strftime('%H:%M')})."
                            )
                        }
                    )
        if not items_data:
            raise ValidationError({"items": "يجب إضافة منتج واحد على الأقل لطلب المتجر."})

    delivery_fee_iqd, pricing_snapshot = _resolve_pricing_snapshot(
        order_type,
        branch=branch,
        pickup_snapshot=pickup_address_snapshot,
        dropoff_snapshot=dropoff_address_snapshot,
    )
    subtotal_iqd = 0
    prepared_items: list[dict] = []

    for item in items_data:
        qty = int(item.get("quantity", 1))
        if qty <= 0:
            raise ValidationError({"items": "الكمية يجب أن تكون 1 على الأقل."})
        product_id = item.get("product")
        if product_id:
            product = Product.objects.get(id=product_id)
            if branch and product.store_id != branch.store_id:
                raise ValidationError({"items": "لا يمكن خلط منتجات من متاجر مختلفة في طلب واحد."})
            if not product.is_available:
                raise ValidationError({"items": f"المنتج '{product.name_ar}' غير متوفر حالياً."})
            unit_price = product.sale_price_iqd if product.sale_price_iqd is not None else product.base_price_iqd
            name_snapshot = product.name_ar
            is_shopping = False
        else:
            product = None
            unit_price = int(item.get("unit_price_iqd", 0))
            name_snapshot = item.get("item_name_snapshot", "").strip()
            if not name_snapshot:
                raise ValidationError({"items": "اسم الصنف مطلوب لقائمة المشتريات."})
            is_shopping = True

        subtotal_iqd += unit_price * qty
        prepared_items.append(
            {
                "product": product,
                "item_name_snapshot": name_snapshot,
                "quantity": qty,
                "unit_price_iqd": unit_price,
                "options_snapshot": item.get("options_snapshot", []),
                "notes": item.get("notes", ""),
                "is_shopping_list_item": is_shopping,
            }
        )

    if order_type == Order.OrderType.PARTNER_STORE and branch and subtotal_iqd < branch.min_order_iqd:
        raise ValidationError(
            {"items": f"الحد الأدنى للطلب من هذا الفرع هو {branch.min_order_iqd:,} د.ع."}
        )

    initial_status = (
        Order.Status.PENDING_MERCHANT
        if order_type == Order.OrderType.PARTNER_STORE
        else Order.Status.SEARCHING_RIDER
    )

    discount_iqd = 0
    profile = CustomerProfile.objects.filter(user=customer).first()
    if profile and profile.has_active_tier_discount:
        gross_iqd = subtotal_iqd + delivery_fee_iqd
        discount_iqd = int((gross_iqd * profile.tier_discount_percent) // 100)
        pricing_snapshot["loyalty_tier_discount"] = {
            "tier": profile.loyalty_tier,
            "percent": profile.tier_discount_percent,
            "discount_iqd": discount_iqd,
            "expires_at": profile.tier_discount_expires_at.isoformat(),
        }

    total_iqd = max(0, subtotal_iqd + delivery_fee_iqd - discount_iqd)

    order = Order.objects.create(
        order_number=generate_order_number(),
        order_type=order_type,
        customer=customer,
        branch=branch,
        status=initial_status,
        scheduled_for=scheduled_for,
        pickup_address_snapshot=pickup_address_snapshot
        or ({"address": branch.address_text, "store": branch.store.name_ar} if branch else {}),
        dropoff_address_snapshot=dropoff_address_snapshot or {},
        task_description=task_description,
        estimated_budget_iqd=estimated_budget_iqd,
        subtotal_iqd=subtotal_iqd,
        delivery_fee_iqd=delivery_fee_iqd,
        discount_iqd=discount_iqd,
        total_iqd=total_iqd,
        payment_method=payment_method,
        pricing_rule_snapshot=pricing_snapshot,
        idempotency_key=idempotency_key,
    )

    OrderItem.objects.bulk_create([OrderItem(order=order, **pi) for pi in prepared_items])
    OrderStatusHistory.objects.create(
        order=order,
        from_status="",
        to_status=initial_status,
        actor=customer,
        actor_role="CUSTOMER",
        note="إنشاء الطلب",
    )
    evaluate_customer_tier_progression(customer, actor=customer)
    return order, True


@transaction.atomic
def transition_order_status(
    *,
    order_id,
    to_status: str,
    actor,
    actor_role: str,
    note: str = "",
    is_admin_override: bool = False,
    request=None,
) -> Order:
    """Validate and apply an order state transition with immutable history & commission settlement."""
    order = Order.objects.select_for_update().get(id=order_id)
    from_status = order.status
    allowed = ALLOWED_TRANSITIONS.get(from_status, set())

    if to_status not in allowed and not (
        is_admin_override and to_status in {Order.Status.CANCELLED, Order.Status.DISPUTED, Order.Status.COMPLETED}
    ):
        raise ValidationError(
            {"status": f"لا يمكن الانتقال بالطلب من حالة {from_status} إلى {to_status}."}
        )

    order.status = to_status
    order.save(update_fields=["status", "updated_at"])

    OrderStatusHistory.objects.create(
        order=order,
        from_status=from_status,
        to_status=to_status,
        actor=actor,
        actor_role=actor_role,
        note=note,
    )

    if is_admin_override:
        record_audit_log(
            actor=actor,
            action="ORDER_ADMIN_TRANSITION",
            entity_type="Order",
            entity_id=str(order.id),
            before={"status": from_status},
            after={"status": to_status, "note": note},
            request=request,
        )

    if to_status == Order.Status.DELIVERED and order.rider_id:
        _settle_rider_delivery_ledger(order=order, actor=actor, request=request)

    if to_status == Order.Status.FAILED:
        record_audit_log(
            actor=actor,
            action="ORDER_DELIVERY_FAILED_ESCALATED",
            entity_type="Order",
            entity_id=str(order.id),
            before={"status": from_status},
            after={"status": to_status, "note": note or "تعذر التسليم / إرجاع للمطعم"},
            request=request,
        )
        from apps.dispatch.escalation import _notify_admins

        _notify_admins(
            event_type="ORDER_DELIVERY_FAILED_ESCALATED",
            title_ar=f"تعذر تسليم الطلب #{order.order_number}",
            body_ar=note or "أبلغ المندوب عن تعذر التسليم أو الإرجاع للمطعم — يرجى المتابعة.",
            order=order,
            dedup_key=f"delivery_failed:{order.id}",
        )

    if to_status == Order.Status.COMPLETED:
        from apps.billing.services import settle_order_commission

        settle_order_commission(order=order, actor=actor)
        evaluate_customer_tier_progression(order.customer, actor=actor)

    return order


def _settle_rider_delivery_ledger(*, order: Order, actor=None, request=None) -> dict:
    """Idempotently post rider delivery earning (CREDIT) & COD cash held (HOLD) upon DELIVERED."""
    from apps.wallets.models import Wallet, WalletLedger

    rider_user = order.rider.user
    wallet, _ = Wallet.objects.select_for_update().get_or_create(
        owner_user=rider_user,
        wallet_type=Wallet.WalletType.RIDER,
        defaults={"available_balance_iqd": 0, "held_balance_iqd": 0, "credit_limit_iqd": 150_000},
    )

    earning_ref = f"rider-earning-{order.id}"
    cod_ref = f"rider-cod-{order.id}"
    posted_earning = 0
    posted_cod = 0

    if not WalletLedger.objects.filter(idempotency_key=earning_ref).exists():
        rider_earning_iqd = max(1000, int(order.delivery_fee_iqd or 0))
        before_avail = int(wallet.available_balance_iqd or 0)
        wallet.available_balance_iqd = before_avail + rider_earning_iqd
        WalletLedger.objects.create(
            wallet=wallet,
            entry_type=WalletLedger.EntryType.CREDIT,
            amount_iqd=rider_earning_iqd,
            balance_before_iqd=before_avail,
            balance_after_iqd=wallet.available_balance_iqd,
            reference_type="ORDER_DELIVERY_EARNING",
            reference_id=str(order.id),
            idempotency_key=earning_ref,
            description=f"أجرة توصيل الطلب #{order.order_number}",
            created_by=actor,
        )
        posted_earning = rider_earning_iqd

    if (
        order.payment_method == Order.PaymentMethod.COD
        and int(order.total_iqd or 0) > 0
        and not WalletLedger.objects.filter(idempotency_key=cod_ref).exists()
    ):
        cod_amount = int(order.total_iqd)
        before_avail = int(wallet.available_balance_iqd or 0)
        wallet.held_balance_iqd = int(wallet.held_balance_iqd or 0) + cod_amount
        WalletLedger.objects.create(
            wallet=wallet,
            entry_type=WalletLedger.EntryType.HOLD,
            amount_iqd=cod_amount,
            balance_before_iqd=before_avail,
            balance_after_iqd=before_avail,
            reference_type="ORDER_COD_COLLECTED",
            reference_id=str(order.id),
            idempotency_key=cod_ref,
            description=f"تحصيل نقدي (COD) للطلب #{order.order_number} — بانتظار التسوية",
            created_by=actor,
        )
        posted_cod = cod_amount
        if hasattr(order, "payment_status"):
            order.payment_status = Order.PaymentStatus.PAID
            order.save(update_fields=["payment_status", "updated_at"])

    if posted_earning or posted_cod:
        wallet.save(update_fields=["available_balance_iqd", "held_balance_iqd", "updated_at"])
        record_audit_log(
            actor=actor,
            action="ORDER_DELIVERED_SETTLED",
            entity_type="Order",
            entity_id=str(order.id),
            before={},
            after={
                "rider_earning_iqd": posted_earning,
                "cod_held_iqd": posted_cod,
                "settlement_status": "PENDING_SETTLEMENT" if posted_cod else "SETTLED",
            },
            request=request,
        )

    return {"rider_earning_iqd": posted_earning, "cod_held_iqd": posted_cod}


@transaction.atomic
def cancel_order(
    *,
    order_id,
    actor,
    actor_role: str,
    reason_code: str,
    reason_text: str = "",
    is_admin_override: bool = False,
    request=None,
) -> Order:
    order = Order.objects.select_for_update().get(id=order_id)
    if order.status in {Order.Status.COMPLETED, Order.Status.CANCELLED}:
        raise ValidationError({"status": "لا يمكن إلغاء طلب مكتمل أو ملغي مسبقاً."})

    stage = order.status
    order = transition_order_status(
        order_id=order.id,
        to_status=Order.Status.CANCELLED,
        actor=actor,
        actor_role=actor_role,
        note=reason_text or reason_code,
        is_admin_override=is_admin_override,
        request=request,
    )
    Cancellation.objects.create(
        order=order,
        cancelled_by=actor,
        cancelled_by_role=actor_role,
        reason_code=reason_code,
        reason_text=reason_text,
        stage_at_cancellation=stage,
    )
    return order


def compute_order_monitor_meta(order: Order) -> dict:
    """Compute real-time automatic SLA delay detection & intervention flags for live order monitoring."""
    now = timezone.now()
    total_elapsed_minutes = max(0, int((now - order.created_at).total_seconds() // 60))

    history_items = list(order.status_history.all())
    last_stage_dt = max((h.created_at for h in history_items), default=order.updated_at or order.created_at)
    stage_elapsed_minutes = max(0, int((now - last_stage_dt).total_seconds() // 60))

    open_disputes = sum(
        1 for d in order.disputes.all() if d.status in {"OPEN", "UNDER_REVIEW"}
    )
    open_complaints = sum(
        1 for c in order.complaints.all() if c.status in {"OPEN", "INVESTIGATING"}
    )

    severity = "NONE"
    alert_code = "ON_TRACK"
    alert_label_ar = "يسير تلقائياً بشكل طبيعي"

    s = order.status
    if s == Order.Status.CANCELLED:
        severity = "CRITICAL"
        alert_code = "CANCELLED"
        alert_label_ar = "طلب ملغي"
    elif s == Order.Status.FAILED:
        severity = "CRITICAL"
        alert_code = "DELIVERY_FAILED"
        alert_label_ar = "مشكلة في التوصيل / تعذر التسليم"
    elif s == Order.Status.DISPUTED:
        severity = "CRITICAL"
        alert_code = "DISPUTED"
        alert_label_ar = "نزاع مفتوح يتطلب التدخل"
    elif s == Order.Status.COMPLETED:
        severity = "NONE"
        alert_code = "COMPLETED"
        alert_label_ar = "مكتمل تلقائياً بنجاح"
    elif s == Order.Status.DELIVERED:
        severity = "NONE"
        alert_code = "DELIVERED"
        alert_label_ar = "تم التسليم للعميل"
    elif s == Order.Status.PENDING_MERCHANT and stage_elapsed_minutes > 5:
        severity = "CRITICAL"
        alert_code = "MERCHANT_ACCEPT_DELAY"
        alert_label_ar = "تأخر قبول المطعم / المتجر"
    elif s in {Order.Status.MERCHANT_ACCEPTED, Order.Status.PREPARING}:
        prep_limit = (order.branch.prep_time_minutes + 10) if order.branch_id else 25
        if stage_elapsed_minutes > prep_limit:
            severity = "WARNING"
            alert_code = "PREP_DELAY"
            alert_label_ar = "تأخر في تجهيز الطلب"
    elif s in {Order.Status.READY_FOR_PICKUP, Order.Status.SEARCHING_RIDER, Order.Status.CREATED} and stage_elapsed_minutes > 5:
        severity = "CRITICAL"
        alert_code = "RIDER_ACCEPT_DELAY"
        alert_label_ar = "تأخر قبول مندوب للطلبية"
    elif s in {Order.Status.RIDER_ASSIGNED, Order.Status.EN_ROUTE_TO_PICKUP, Order.Status.ARRIVED_AT_PICKUP} and stage_elapsed_minutes > 12:
        severity = "CRITICAL"
        alert_code = "RIDER_PICKUP_DELAY"
        alert_label_ar = "تأخر المندوب في استلام الطلبية"
    elif s in {Order.Status.PICKED_UP, Order.Status.EN_ROUTE_TO_CUSTOMER} and stage_elapsed_minutes > 25:
        severity = "WARNING"
        alert_code = "DELIVERY_DELAY"
        alert_label_ar = "تأخر في تسليم الطلب للعميل"

    if severity == "NONE" and (open_disputes > 0 or open_complaints > 0):
        severity = "CRITICAL"
        alert_code = "HAS_OPEN_ISSUE"
        alert_label_ar = "توجد شكوى أو نزاع مفتوح على الطلب"

    return {
        "stage_elapsed_minutes": stage_elapsed_minutes,
        "total_elapsed_minutes": total_elapsed_minutes,
        "severity": severity,
        "alert_code": alert_code,
        "alert_label_ar": alert_label_ar,
        "needs_attention": severity != "NONE",
        "can_reassign_rider": s
        not in {
            Order.Status.COMPLETED,
            Order.Status.CANCELLED,
            Order.Status.FAILED,
            Order.Status.DELIVERED,
        },
    }
