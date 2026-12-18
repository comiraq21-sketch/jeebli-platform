"""Views and URLs for Dispatch (rider available orders, atomic accept, delivery proofs)."""

from decimal import Decimal

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RiderProfile, RoleCode
from apps.accounts.permissions import IsPlatformAdmin, IsRider, require_admin_permission
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.dispatch.models import DeliveryProof, DeliveryTask, LocationUpdate
from apps.dispatch.pricing_zones import (
    calculate_distance_delivery_fee,
    get_delivery_pricing_config,
    get_dispatch_zones,
    match_zone_for_point,
    save_delivery_pricing_config,
    save_dispatch_zones,
)
from apps.dispatch.services import (
    assign_rider_atomically,
    build_live_rider_markers,
    simulate_riders_movement_step,
)
from apps.merchants.models import StoreBranch
from apps.merchants.permissions import is_platform_admin
from apps.orders.models import Order
from apps.orders.serializers import OrderSerializer


class DeliveryProofCreateSerializer(serializers.Serializer):
    task_type = serializers.ChoiceField(choices=DeliveryTask.TaskType.choices, default=DeliveryTask.TaskType.DROPOFF)
    address_text = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    proof_type = serializers.ChoiceField(choices=DeliveryProof.ProofType.choices)
    otp_verified = serializers.BooleanField(default=False)
    file_url = serializers.URLField(required=False, allow_blank=True, default="")


class RiderAvailableOrdersView(APIView):
    permission_classes = [IsAuthenticated, IsRider]

    def get(self, request):
        from apps.dispatch.escalation import get_rider_cod_summary

        rider = request.user.rider_profile
        cod_summary = get_rider_cod_summary(rider)
        if cod_summary["at_cash_limit"] or not rider.is_online:
            return api_success([])
        rider_zones = {
            str(a).strip().lower()
            for a in (getattr(rider, "working_areas", None) or [])
            if str(a).strip()
        }
        orders = list(
            Order.objects.filter(
                status__in=[Order.Status.READY_FOR_PICKUP, Order.Status.SEARCHING_RIDER],
                rider__isnull=True,
            )
            .select_related("branch__store", "branch__city", "branch__district", "customer")[:50]
        )

        if rider_zones:
            zones_cfg = get_dispatch_zones()
            matched: list[Order] = []
            for o in orders:
                order_zone_names: set[str] = set()
                if isinstance(o.pricing_rule_snapshot, dict):
                    oz = str(o.pricing_rule_snapshot.get("origin_zone") or "").strip().lower()
                    dz = str(o.pricing_rule_snapshot.get("dest_zone") or "").strip().lower()
                    if oz:
                        order_zone_names.add(oz)
                    if dz:
                        order_zone_names.add(dz)
                if o.branch:
                    if o.branch.district and o.branch.district.name_ar:
                        order_zone_names.add(o.branch.district.name_ar.strip().lower())
                    if o.branch.city and o.branch.city.name_ar:
                        order_zone_names.add(o.branch.city.name_ar.strip().lower())
                    if o.branch.lat is not None and o.branch.lng is not None:
                        z = match_zone_for_point(float(o.branch.lat), float(o.branch.lng), zones_cfg)
                        if z:
                            order_zone_names.add(str(z["name_ar"]).strip().lower())
                if not order_zone_names or (order_zone_names & rider_zones):
                    matched.append(o)
            orders = matched[:30]
        else:
            orders = orders[:30]

        serialized = []
        for o in orders:
            row = dict(OrderSerializer(o).data)
            # Privacy-safe offer preview BEFORE acceptance (no raw customer phone or exact street!)
            row.pop("customer_phone", None)
            pickup_snap = o.pickup_address_snapshot if isinstance(o.pickup_address_snapshot, dict) else {}
            dropoff_snap = o.dropoff_address_snapshot if isinstance(o.dropoff_address_snapshot, dict) else {}
            store_name = (
                o.branch.store.name_ar
                if o.branch and o.branch.store
                else str(pickup_snap.get("store_name") or "طلب توصيل")
            )
            pickup_text = (
                o.branch.address_text
                if o.branch and o.branch.address_text
                else str(pickup_snap.get("address_text") or "نقطة الاستلام")
            )
            p_lat = float(o.branch.lat) if (o.branch and o.branch.lat is not None) else float(pickup_snap.get("lat") or 33.3152)
            p_lng = float(o.branch.lng) if (o.branch and o.branch.lng is not None) else float(pickup_snap.get("lng") or 44.3661)
            raw_drop = str(dropoff_snap.get("district") or dropoff_snap.get("area") or dropoff_snap.get("address_text") or "منطقة التسليم")
            # Mask exact street/house details before acceptance (keep general area/first segment only)
            dropoff_area = raw_drop.split("-")[0].split("،")[0].strip()[:48] or "منطقة التسليم"
            d_lat = round(float(dropoff_snap.get("lat") or 33.3050), 3)
            d_lng = round(float(dropoff_snap.get("lng") or 44.3550), 3)
            row.update(
                {
                    "store_name": store_name,
                    "pickup_address_text": pickup_text,
                    "pickup_lat": p_lat,
                    "pickup_lng": p_lng,
                    "dropoff_area": dropoff_area,
                    "dropoff_lat": d_lat,
                    "dropoff_lng": d_lng,
                    "rider_earning_iqd": max(1000, int(o.delivery_fee_iqd or 0)),
                    "prep_time_minutes": int(getattr(o.branch, "prep_time_minutes", 15) or 15),
                }
            )
            # Redact exact dropoff snapshot text before acceptance
            row["dropoff_address_snapshot"] = {"area": dropoff_area, "lat": d_lat, "lng": d_lng}
            serialized.append(row)

        return api_success(serialized)


class RiderAcceptOrderView(APIView):
    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request, order_id):
        rider = request.user.rider_profile
        order, assignment = assign_rider_atomically(
            order_id=order_id,
            rider_id=rider.id,
            actor=request.user,
            is_admin_override=False,
            request=request,
        )
        return api_success({"order": OrderSerializer(order).data, "assignment_id": str(assignment.id)})


class RiderRejectOrderView(APIView):
    """Rider rejects an offered/assigned order with a mandatory reason; triggers auto-reassignment."""

    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request, order_id):
        from apps.dispatch.escalation import reject_rider_offer

        rider = request.user.rider_profile
        reason = str(request.data.get("reason") or "").strip()
        result = reject_rider_offer(order_id=order_id, rider=rider, reason=reason, request=request)
        return api_success(result)


class RiderOperationsSummaryView(APIView):
    """Rider dashboard summary: online state, working zones, COD held cash, limit, earnings & active order."""

    permission_classes = [IsAuthenticated, IsRider]

    def get(self, request):
        from apps.dispatch.escalation import get_rider_cod_summary
        from apps.dispatch.services import ACTIVE_RIDER_ORDER_STATUSES

        rider = request.user.rider_profile
        cod = get_rider_cod_summary(rider)
        active_order = (
            Order.objects.filter(rider=rider, status__in=ACTIVE_RIDER_ORDER_STATUSES)
            .select_related("branch__store", "customer")
            .order_by("-created_at")
            .first()
        )
        active_payload = None
        if active_order is not None:
            active_payload = dict(OrderSerializer(active_order).data)
            pickup_snap = active_order.pickup_address_snapshot if isinstance(active_order.pickup_address_snapshot, dict) else {}
            dropoff_snap = active_order.dropoff_address_snapshot if isinstance(active_order.dropoff_address_snapshot, dict) else {}
            store_name = (
                active_order.branch.store.name_ar
                if active_order.branch and active_order.branch.store
                else str(pickup_snap.get("store_name") or "نقطة الاستلام")
            )
            pickup_text = (
                active_order.branch.address_text
                if active_order.branch and active_order.branch.address_text
                else str(pickup_snap.get("address_text") or "نقطة الاستلام")
            )
            p_lat = float(active_order.branch.lat) if (active_order.branch and active_order.branch.lat is not None) else float(pickup_snap.get("lat") or 33.3152)
            p_lng = float(active_order.branch.lng) if (active_order.branch and active_order.branch.lng is not None) else float(pickup_snap.get("lng") or 44.3661)
            d_lat = float(dropoff_snap.get("lat") or 33.3050)
            d_lng = float(dropoff_snap.get("lng") or 44.3550)
            active_payload.update(
                {
                    "store_name": store_name,
                    "pickup_address_text": pickup_text,
                    "pickup_lat": p_lat,
                    "pickup_lng": p_lng,
                    "dropoff_lat": d_lat,
                    "dropoff_lng": d_lng,
                    "rider_earning_iqd": max(1000, int(active_order.delivery_fee_iqd or 0)),
                }
            )

        return api_success(
            {
                "rider_id": str(rider.id),
                "full_name": request.user.full_name or request.user.phone,
                "status": rider.status,
                "is_online": bool(rider.is_online),
                "working_areas": list(getattr(rider, "working_areas", None) or []),
                "held_cash_iqd": cod["held_cash_iqd"],
                "cash_limit_iqd": cod["cash_limit_iqd"],
                "earnings_iqd": cod["earnings_iqd"],
                "at_cash_limit": cod["at_cash_limit"],
                "rider_last_lat": float(getattr(rider, "current_lat", None) or getattr(rider, "last_lat", None) or 33.3128),
                "rider_last_lng": float(getattr(rider, "current_lng", None) or getattr(rider, "last_lng", None) or 44.3615),
                "active_order": active_payload,
            }
        )


class RiderMaskedContactView(APIView):
    """Real masked in-app communication & arrival notice for active order without exposing raw phone numbers."""

    permission_classes = [IsAuthenticated, IsRider]

    ALLOWED_TARGETS = {"MERCHANT", "CUSTOMER"}
    ALLOWED_TYPES = {"ARRIVED_PICKUP", "ARRIVED_DROPOFF", "WAITING", "CUSTOM"}

    def get(self, request, order_id):
        from apps.accounts.models import AdminAuditLog

        rider = request.user.rider_profile
        order = get_object_or_404(Order, id=order_id)
        if order.rider_id != rider.id:
            raise PermissionDenied("لا يمكنك عرض سجل التواصل لطلب غير مسند إليك.")
        logs = (
            AdminAuditLog.objects.filter(action="RIDER_MASKED_CONTACT", entity_id=str(order.id))
            .order_by("-created_at")[:20]
        )
        items = [
            {
                "id": str(l.id),
                "target": (l.after_json or {}).get("target", ""),
                "message_type": (l.after_json or {}).get("message_type", ""),
                "message": (l.after_json or {}).get("message", ""),
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ]
        return api_success(items)

    def post(self, request, order_id):
        from apps.notifications.fcm_service import send_role_push
        from apps.notifications.models import DeviceToken

        rider = request.user.rider_profile
        order = get_object_or_404(Order.objects.select_related("branch__store__merchant__user", "customer"), id=order_id)
        if order.rider_id != rider.id:
            raise PermissionDenied("لا يمكنك التواصل بشأن طلب غير مسند إليك.")

        allowed_keys = {"target", "message_type", "message"}
        unexpected = set(request.data.keys()) - allowed_keys
        if unexpected:
            raise ValidationError({"unexpected_fields": f"حقول غير مسموح بها: {', '.join(sorted(unexpected))}"})

        target = str(request.data.get("target") or "").strip().upper()
        message_type = str(request.data.get("message_type") or "CUSTOM").strip().upper()
        if target not in self.ALLOWED_TARGETS:
            raise ValidationError({"target": "الوجهة يجب أن تكون MERCHANT أو CUSTOMER."})
        if message_type not in self.ALLOWED_TYPES:
            raise ValidationError({"message_type": "نوع الرسالة غير صالح."})

        default_msgs = {
            "ARRIVED_PICKUP": f"وصل المندوب إلى المطعم لاستلام الطلب #{order.order_number}.",
            "ARRIVED_DROPOFF": f"وصل المندوب إلى موقعك لتسليم الطلب #{order.order_number}.",
            "WAITING": f"المندوب بانتظارك بخصوص الطلب #{order.order_number}.",
            "CUSTOM": f"تحديث من المندوب حول الطلب #{order.order_number}.",
        }
        message = str(request.data.get("message") or "").strip()[:300] or default_msgs[message_type]

        recipient = None
        role_code = DeviceToken.Role.CUSTOMER
        if target == "MERCHANT" and order.branch and order.branch.store and getattr(order.branch.store, "merchant", None):
            recipient = order.branch.store.merchant.user
            role_code = DeviceToken.Role.MERCHANT
        elif target == "CUSTOMER" and order.customer:
            recipient = order.customer
            role_code = DeviceToken.Role.CUSTOMER

        if recipient is not None:
            send_role_push(
                user=recipient,
                role=role_code,
                event_type=f"RIDER_CONTACT_{message_type}",
                title_ar=f"إشعار من مندوب جيبلي — #{order.order_number}",
                body_ar=message,
                order_id=str(order.id),
                dedup_key=f"masked_contact:{order.id}:{target}:{message_type}:{timezone.now().strftime('%Y%m%d%H%M%S')}",
            )

        log_entry = record_audit_log(
            actor=request.user,
            action="RIDER_MASKED_CONTACT",
            entity_type="Order",
            entity_id=str(order.id),
            before={},
            after={"target": target, "message_type": message_type, "message": message, "masked_privacy": True},
            request=request,
        )
        return api_success(
            {
                "id": str(log_entry.id),
                "target": target,
                "message_type": message_type,
                "message": message,
                "delivered_in_app": recipient is not None,
                "masked_privacy": True,
                "created_at": log_entry.created_at.isoformat(),
            }
        )


class RiderAvailabilityToggleView(APIView):
    """Server-backed rider online/offline toggle."""

    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request):
        rider = request.user.rider_profile
        is_online = request.data.get("is_online")
        if not isinstance(is_online, bool):
            raise ValidationError({"is_online": "يجب إرسال قيمة منطقية (true/false)."})
        rider.is_online = is_online
        rider.save(update_fields=["is_online", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="RIDER_AVAILABILITY_CHANGED",
            entity_type="RiderProfile",
            entity_id=str(rider.id),
            after={"is_online": rider.is_online},
            request=request,
        )
        return api_success({"rider_id": str(rider.id), "is_online": rider.is_online})


class DispatchRouteView(APIView):
    """Server-side road routing contract (OSRM with honest approximate fallback) returning geometry, distance, ETA & steps."""

    permission_classes = [IsAuthenticated]

    ALLOWED_KEYS = frozenset({"origin_lat", "origin_lng", "dest_lat", "dest_lng"})

    def post(self, request):
        import json as _json
        import math as _math
        import urllib.request

        unexpected = set(request.data.keys()) - self.ALLOWED_KEYS
        if unexpected:
            raise ValidationError({"unexpected_fields": f"حقول غير مسموح بها: {', '.join(sorted(unexpected))}"})

        try:
            o_lat = float(request.data["origin_lat"])
            o_lng = float(request.data["origin_lng"])
            d_lat = float(request.data["dest_lat"])
            d_lng = float(request.data["dest_lng"])
        except (KeyError, TypeError, ValueError) as exc:
            raise ValidationError({"coordinates": "يجب إرسال origin_lat وorigin_lng وdest_lat وdest_lng كأرقام صالحة."}) from exc

        if not (-90 <= o_lat <= 90 and -180 <= o_lng <= 180 and -90 <= d_lat <= 90 and -180 <= d_lng <= 180):
            raise ValidationError({"coordinates": "إحداثيات خارج النطاق الجغرافي الصالح."})

        url = (
            f"https://router.project-osrm.org/route/v1/driving/"
            f"{o_lng},{o_lat};{d_lng},{d_lat}?overview=full&geometries=geojson&steps=true"
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "JeebliBackend/1.0 (+https://jeebli.iq)"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw = _json.loads(resp.read().decode("utf-8"))
            routes = raw.get("routes") or []
            if routes:
                r0 = routes[0]
                coords = (r0.get("geometry") or {}).get("coordinates") or []
                polyline = [[float(c[1]), float(c[0])] for c in coords if len(c) >= 2]
                dist_km = round(float(r0.get("distance") or 0) / 1000.0, 2)
                eta_min = max(1, _math.ceil(float(r0.get("duration") or 60) / 60.0))
                steps_out = []
                legs = r0.get("legs") or []
                if legs:
                    for st in (legs[0].get("steps") or [])[:25]:
                        man = st.get("maneuver") or {}
                        steps_out.append(
                            {
                                "type": str(man.get("type") or ""),
                                "modifier": str(man.get("modifier") or ""),
                                "road_name": str(st.get("name") or ""),
                                "distance_m": round(float(st.get("distance") or 0), 1),
                            }
                        )
                return api_success(
                    {
                        "provider": "osrm",
                        "is_road_route": True,
                        "distance_km": dist_km,
                        "eta_minutes": eta_min,
                        "polyline": polyline,
                        "steps": steps_out,
                    }
                )
        except Exception:
            pass

        # Honest approximate fallback when OSRM is unreachable
        r_earth = 6371.0
        p1, p2 = _math.radians(o_lat), _math.radians(d_lat)
        dp, dl = _math.radians(d_lat - o_lat), _math.radians(d_lng - o_lng)
        a = _math.sin(dp / 2) ** 2 + _math.cos(p1) * _math.cos(p2) * _math.sin(dl / 2) ** 2
        direct_km = round(2 * r_earth * _math.asin(_math.sqrt(a)), 2)
        return api_success(
            {
                "provider": "approximate_fallback",
                "is_road_route": False,
                "distance_km": direct_km,
                "eta_minutes": max(2, _math.ceil(direct_km / 26.0 * 60.0)),
                "polyline": [[o_lat, o_lng], [d_lat, d_lng]],
                "steps": [],
            }
        )


class AdminRunDispatchWatchdogView(APIView):
    """Admin-triggered sweep for merchant timeouts, rider offer timeouts & stuck orders."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        from apps.dispatch.escalation import run_timeouts_and_escalations_sweep

        result = run_timeouts_and_escalations_sweep(
            merchant_timeout_min=int(request.data.get("merchant_timeout_min") or 5),
            rider_timeout_min=int(request.data.get("rider_timeout_min") or 3),
            stuck_stage_min=int(request.data.get("stuck_stage_min") or 20),
        )
        return api_success(result)


class RiderDeliveryProofView(APIView):
    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request, order_id):
        order = get_object_or_404(Order, id=order_id, rider=request.user.rider_profile)
        serializer = DeliveryProofCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        task = DeliveryTask.objects.create(
            order=order,
            task_type=data["task_type"],
            address_text=data["address_text"] or "نقطة التسليم",
            status=DeliveryTask.Status.COMPLETED,
        )
        proof = DeliveryProof.objects.create(
            delivery_task=task,
            proof_type=data["proof_type"],
            otp_verified=data["otp_verified"],
            file_url=data["file_url"],
            captured_by=request.user,
        )
        return api_success({"proof_id": str(proof.id), "proof_type": proof.proof_type})


class RiderLocationUpdateSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    lng = serializers.FloatField(min_value=-180.0, max_value=180.0)
    accuracy_m = serializers.FloatField(required=False, allow_null=True, default=None)
    order_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    is_online = serializers.BooleanField(required=False, allow_null=True, default=None)


class AdminLiveRidersView(APIView):
    """Returns real-time rider GPS coordinates, headings, speeds, active orders, and trails."""

    permission_classes = [IsAuthenticated, require_admin_permission("map.view", "map.manage")]

    def get(self, request):
        return api_success(build_live_rider_markers(limit=60))


class RiderLocationUpdateView(APIView):
    """Records a rider GPS point (callable by the rider app or platform admin)."""

    permission_classes = [IsAuthenticated]

    def post(self, request, rider_id):
        rider = get_object_or_404(RiderProfile.objects.select_related("user"), id=rider_id)
        if request.user.id != rider.user_id and not is_platform_admin(request.user):
            raise PermissionDenied("ليس لديك صلاحية تحديث موقع هذا المندوب.")

        serializer = RiderLocationUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        order_obj = None
        if data.get("order_id"):
            order_obj = Order.objects.filter(id=data["order_id"], rider=rider).first()

        now = timezone.now()
        LocationUpdate.objects.create(
            rider=rider,
            order=order_obj,
            lat=Decimal(f"{data['lat']:.6f}"),
            lng=Decimal(f"{data['lng']:.6f}"),
            accuracy_m=data.get("accuracy_m"),
            recorded_at=now,
        )
        update_fields = ["last_seen_at", "updated_at"]
        rider.last_seen_at = now
        if data.get("is_online") is not None:
            rider.is_online = data["is_online"]
            update_fields.append("is_online")
        rider.save(update_fields=update_fields)

        markers = build_live_rider_markers(rider_ids=[rider.id])
        return api_success(markers[0] if markers else {})


class AdminSimulateRiderMovementView(APIView):
    """Advances riders one GPS movement step (strictly dev-only + Super Admin)."""

    permission_classes = [IsAuthenticated, require_admin_permission("map.manage")]

    def post(self, request):
        dev_sim_allowed = bool(
            settings.DEBUG
            and getattr(settings, "APP_ENV", "development") != "production"
            and getattr(settings, "ENABLE_DEV_RIDER_SIMULATION", False)
        )
        if not dev_sim_allowed:
            raise PermissionDenied("محاكاة حركة المندوبين معطّلة في بيئة الإنتاج.")
        if not (request.user.is_superuser or request.user.has_role(RoleCode.ADMIN_SUPER)):
            raise PermissionDenied("يتطلب تشغيل محاكاة الحركة صلاحية المدير العام.")
        rider_ids = request.data.get("rider_ids")
        if rider_ids is not None and not isinstance(rider_ids, list):
            raise ValidationError({"rider_ids": "يجب أن تكون قائمة معرفات صحيحة."})
        markers = simulate_riders_movement_step(rider_ids=rider_ids)
        return api_success(markers)


class AdminDeliveryPricingAndZonesView(APIView):
    """Admin API to manage distance-based delivery pricing rules and operational rider zones."""

    permission_classes = [IsAuthenticated, require_admin_permission("map.view", "map.manage")]

    def get(self, request):
        return api_success(
            {
                "pricing": get_delivery_pricing_config(),
                "zones": get_dispatch_zones(),
            }
        )

    def put(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        pricing = get_delivery_pricing_config()
        zones = get_dispatch_zones()

        if isinstance(data.get("pricing"), dict):
            pricing = save_delivery_pricing_config(data["pricing"])
        if isinstance(data.get("zones"), list):
            zones = save_dispatch_zones(data["zones"])

        record_audit_log(
            actor=request.user,
            action="DISPATCH_PRICING_ZONES_UPDATED",
            entity_type="SystemSetting",
            entity_id="delivery_pricing_and_zones",
            after={"pricing_enabled": pricing.get("enabled"), "zones_count": len(zones)},
            request=request,
        )
        return api_success({"pricing": pricing, "zones": zones})


class PublicDeliveryFeeQuoteView(APIView):
    """Calculate exact distance-based delivery fee between a branch/origin and customer coordinates."""

    permission_classes = [AllowAny]

    def get(self, request):
        branch_id = str(request.query_params.get("branch_id") or "").strip()
        origin_lat = request.query_params.get("origin_lat")
        origin_lng = request.query_params.get("origin_lng")
        dest_lat = request.query_params.get("lat") or request.query_params.get("dest_lat")
        dest_lng = request.query_params.get("lng") or request.query_params.get("dest_lng")

        fallback_fee = 2000
        if branch_id:
            branch = StoreBranch.objects.filter(id=branch_id).first()
            if not branch:
                raise ValidationError({"branch_id": "الفرع غير موجود."})
            origin_lat = float(branch.lat)
            origin_lng = float(branch.lng)
            fallback_fee = int(branch.delivery_fee_iqd or 2000)

        try:
            o_lat = float(origin_lat)
            o_lng = float(origin_lng)
            d_lat = float(dest_lat)
            d_lng = float(dest_lng)
        except (TypeError, ValueError) as exc:
            raise ValidationError({"coords": "يرجى تمرير إحداثيات الفرع والعميل بشكل صحيح."}) from exc

        quote = calculate_distance_delivery_fee(
            o_lat, o_lng, d_lat, d_lng, fallback_fee_iqd=fallback_fee
        )
        return api_success(quote)
