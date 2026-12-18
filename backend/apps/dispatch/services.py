"""Atomic rider dispatch and assignment service preventing double assignment."""

from __future__ import annotations

import math
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status as drf_status
from rest_framework.exceptions import APIException, ValidationError


class OrderAlreadyAcceptedConflict(APIException):
    status_code = drf_status.HTTP_409_CONFLICT
    default_code = "ORDER_ALREADY_ACCEPTED"
    default_detail = "تم قبول هذا الطلب مسبقاً من قبل مندوب آخر."

from apps.accounts.models import RiderProfile
from apps.accounts.services import record_audit_log
from apps.dispatch.models import LocationUpdate, OrderAssignment
from apps.orders.models import Order, OrderStatusHistory


def assign_rider_atomically(
    *,
    order_id,
    rider_id,
    actor,
    is_admin_override: bool = False,
    request=None,
) -> tuple[Order, OrderAssignment]:
    """Atomically lock Order and assign a single active rider without race-condition double assignment."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(id=order_id)
        rider = RiderProfile.objects.select_related("user").get(id=rider_id)

        if rider.status != RiderProfile.Status.ACTIVE:
            raise ValidationError({"rider": "لا يمكن تعيين مندوب غير فعال."})

        if not is_admin_override:
            from apps.dispatch.escalation import get_rider_cod_summary

            cod_summary = get_rider_cod_summary(rider)
            if cod_summary["at_cash_limit"]:
                raise ValidationError(
                    {
                        "cash_limit": (
                            f"تم بلوغ حد النقد المحتجز ({cod_summary['held_cash_iqd']:,} / "
                            f"{cod_summary['cash_limit_iqd']:,} د.ع)؛ يرجى توريد النقد للإدارة قبل قبول طلبات جديدة."
                        )
                    }
                )

        if order.status in {Order.Status.COMPLETED, Order.Status.CANCELLED, Order.Status.FAILED}:
            raise ValidationError({"order": "لا يمكن تعيين مندوب لطلب منتهٍ أو ملغي."})

        existing_accepted = OrderAssignment.objects.filter(
            order=order, status=OrderAssignment.Status.ACCEPTED
        ).first()

        if existing_accepted is not None:
            if not is_admin_override:
                raise OrderAlreadyAcceptedConflict()
            existing_accepted.status = OrderAssignment.Status.REASSIGNED
            existing_accepted.save(update_fields=["status", "updated_at"])

        try:
            assignment = OrderAssignment.objects.create(
                order=order,
                rider=rider,
                status=OrderAssignment.Status.ACCEPTED,
                responded_at=timezone.now(),
            )
        except IntegrityError as exc:
            raise OrderAlreadyAcceptedConflict() from exc

        from_status = order.status
        order.rider = rider
        if order.status in {
            Order.Status.CREATED,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.SEARCHING_RIDER,
        }:
            order.status = Order.Status.RIDER_ASSIGNED
        order.save(update_fields=["rider", "status", "updated_at"])

        OrderStatusHistory.objects.create(
            order=order,
            from_status=from_status,
            to_status=order.status,
            actor=actor,
            actor_role="ADMIN" if is_admin_override else "RIDER",
            note=f"تعيين المندوب: {rider.user.full_name or rider.user.phone}",
        )

        if is_admin_override:
            record_audit_log(
                actor=actor,
                action="ORDER_RIDER_ASSIGNED",
                entity_type="Order",
                entity_id=str(order.id),
                after={"rider_id": str(rider.id), "rider_phone": rider.user.phone},
                request=request,
            )

        return order, assignment


CITY_FALLBACK_COORDS: dict[str, tuple[float, float]] = {
    "بغداد": (33.3152, 44.3661),
    "Baghdad": (33.3152, 44.3661),
    "البصرة": (30.5085, 47.7804),
    "Basra": (30.5085, 47.7804),
    "أربيل": (36.1911, 44.0092),
    "Erbil": (36.1911, 44.0092),
    "الموصل": (36.3489, 43.1577),
    "Mosul": (36.3489, 43.1577),
    "النجف": (32.0000, 44.3360),
    "Najaf": (32.0000, 44.3360),
    "كربلاء": (32.6160, 44.0249),
    "Karbala": (32.6160, 44.0249),
    "كركوك": (35.4681, 44.3922),
    "Kirkuk": (35.4681, 44.3922),
    "السليمانية": (35.5650, 45.4329),
    "Sulaymaniyah": (35.5650, 45.4329),
}

ACTIVE_RIDER_ORDER_STATUSES = [
    Order.Status.RIDER_ASSIGNED,
    Order.Status.EN_ROUTE_TO_PICKUP,
    Order.Status.ARRIVED_AT_PICKUP,
    Order.Status.PICKED_UP,
    Order.Status.EN_ROUTE_TO_CUSTOMER,
]


def _compute_bearing(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return initial compass bearing in degrees [0, 360) from point 1 to point 2."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dlmb = math.radians(lng2 - lng1)
    if abs(lat2 - lat1) < 1e-9 and abs(lng2 - lng1) < 1e-9:
        return 0.0
    x = math.sin(dlmb) * math.cos(phi2)
    y = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlmb)
    bearing = math.degrees(math.atan2(x, y))
    return (bearing + 360.0) % 360.0


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Approximate great-circle distance in kilometers."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return r * c


def build_live_rider_markers(*, limit: int = 60, rider_ids=None) -> list[dict]:
    """Build enriched rider map markers with live GPS coordinates, heading, speed, and movement trails."""
    qs = RiderProfile.objects.select_related("user").all().order_by("-is_online", "-created_at")
    if rider_ids is not None:
        qs = qs.filter(id__in=rider_ids)
    riders = list(qs[:limit])
    if not riders:
        return []

    ids = [r.id for r in riders]
    locations_by_rider: dict = {rid: [] for rid in ids}
    for loc in LocationUpdate.objects.filter(rider_id__in=ids).order_by("-recorded_at"):
        bucket = locations_by_rider[loc.rider_id]
        if len(bucket) < 12:
            bucket.append(loc)

    active_order_by_rider: dict = {}
    for ord_obj in (
        Order.objects.filter(rider_id__in=ids, status__in=ACTIVE_RIDER_ORDER_STATUSES)
        .order_by("-created_at")
    ):
        if ord_obj.rider_id not in active_order_by_rider:
            active_order_by_rider[ord_obj.rider_id] = ord_obj

    markers: list[dict] = []
    for r in riders:
        pts = locations_by_rider.get(r.id, [])
        active_ord = active_order_by_rider.get(r.id)
        is_busy = active_ord is not None

        if pts:
            latest = pts[0]
            lat = float(latest.lat)
            lng = float(latest.lng)
            has_live_gps = True
            last_updated_at = latest.recorded_at.isoformat()
            trail = [[float(p.lat), float(p.lng)] for p in reversed(pts)]
            if len(pts) >= 2:
                prev = pts[1]
                heading = round(
                    _compute_bearing(float(prev.lat), float(prev.lng), lat, lng),
                    1,
                )
                dist_km = _haversine_km(float(prev.lat), float(prev.lng), lat, lng)
                elapsed_s = max((latest.recorded_at - prev.recorded_at).total_seconds(), 1.0)
                speed_kmh = round(min(dist_km / (elapsed_s / 3600.0), 120.0), 1)
            else:
                heading = float(r.id.int % 360)
                speed_kmh = 0.0
        else:
            base_lat, base_lng = CITY_FALLBACK_COORDS.get(
                (r.city_name or "").strip(), (33.3152, 44.3661)
            )
            lat_off = (((r.id.int % 997) / 997.0) - 0.5) * 0.032
            lng_off = ((((r.id.int // 997) % 997) / 997.0) - 0.5) * 0.032
            lat = round(base_lat + lat_off, 6)
            lng = round(base_lng + lng_off, 6)
            has_live_gps = False
            heading = float(r.id.int % 360)
            speed_kmh = 0.0
            last_updated_at = r.last_seen_at.isoformat() if r.last_seen_at else None
            trail = [[lat, lng]]

        markers.append(
            {
                "id": str(r.id),
                "kind": "rider",
                "name": r.user.full_name or r.user.phone,
                "phone": r.user.phone,
                "status": r.status,
                "is_online": r.is_online,
                "is_busy": is_busy,
                "city_name": r.city_name,
                "vehicle_type": r.vehicle_type,
                "plate_number": r.plate_number,
                "rating_avg": float(r.rating_avg or 0),
                "lat": lat,
                "lng": lng,
                "has_live_gps": has_live_gps,
                "heading": heading,
                "speed_kmh": speed_kmh,
                "last_updated_at": last_updated_at,
                "active_order_number": active_ord.order_number if active_ord else None,
                "active_order_status": active_ord.status if active_ord else None,
                "trail": trail,
            }
        )
    return markers


def simulate_riders_movement_step(*, rider_ids: list | None = None) -> list[dict]:
    """Advance riders one GPS step for live operations testing/demo and record LocationUpdate rows."""
    qs = RiderProfile.objects.all()
    if rider_ids:
        qs = qs.filter(id__in=rider_ids)
    else:
        online = qs.filter(is_online=True)
        qs = online if online.exists() else qs.filter(status=RiderProfile.Status.ACTIVE)
        if not qs.exists():
            qs = RiderProfile.objects.all()

    selected = list(qs[:25])
    if not selected:
        return []

    current_markers = {m["id"]: m for m in build_live_rider_markers(rider_ids=[r.id for r in selected])}
    now = timezone.now()
    step_deg = 0.0022

    with transaction.atomic():
        for idx, rider in enumerate(selected):
            marker = current_markers.get(str(rider.id))
            if not marker:
                continue
            prev_heading = float(marker["heading"] or (rider.id.int % 360))
            drift = ((idx % 5) - 2) * 14.0
            next_heading = (prev_heading + drift + 360.0) % 360.0
            rad = math.radians(next_heading)

            new_lat = round(float(marker["lat"]) + step_deg * math.cos(rad), 6)
            new_lng = round(float(marker["lng"]) + step_deg * math.sin(rad), 6)

            LocationUpdate.objects.create(
                rider=rider,
                lat=Decimal(f"{new_lat:.6f}"),
                lng=Decimal(f"{new_lng:.6f}"),
                accuracy_m=8.0,
                recorded_at=now,
            )
            rider.last_seen_at = now
            rider.save(update_fields=["last_seen_at", "updated_at"])

    return build_live_rider_markers(limit=60)
