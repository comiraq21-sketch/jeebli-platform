"""Views for Orders (object-scoped for Customer/Merchant/Rider/Admin) and PricingRules."""

import uuid

from django.db.models import Count, IntegerField, OuterRef, Q, Subquery, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import RiderProfile, RoleCode
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.dispatch.services import ACTIVE_RIDER_ORDER_STATUSES, assign_rider_atomically
from apps.merchants.models import StoreBranch
from apps.merchants.permissions import IsAdminOrReadOnly, is_platform_admin, user_managed_store_ids
from apps.messaging.models import Chat, Message
from apps.notifications.services import send_notification
from apps.orders.models import Order, OrderStatusHistory, PricingRule
from apps.orders.serializers import (
    OrderAssignRiderSerializer,
    OrderCancelSerializer,
    OrderCreateSerializer,
    OrderMediateSerializer,
    OrderReassignRiderSerializer,
    OrderSerializer,
    OrderTransitionSerializer,
    PricingRuleSerializer,
)
from apps.orders.services import cancel_order, compute_order_monitor_meta, create_order, transition_order_status


class PricingRuleViewSet(viewsets.ModelViewSet):
    queryset = PricingRule.objects.select_related("city").all()
    serializer_class = PricingRuleSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["order_type", "city", "is_active"]


class OrderViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["order_type", "status", "payment_method"]
    search_fields = [
        "order_number",
        "customer__phone",
        "customer__full_name",
        "branch__store__name_ar",
        "rider__user__full_name",
        "rider__user__phone",
        "task_description",
    ]

    def get_queryset(self):
        qs = (
            Order.objects.select_related(
                "customer",
                "branch__store__merchant__user",
                "rider__user",
            )
            .prefetch_related(
                "items",
                "status_history__actor",
                "cancellation",
                "disputes",
                "complaints",
            )
            .all()
        )
        user = self.request.user
        if is_platform_admin(user):
            return qs

        filters = Q(customer=user)
        managed_store_ids = user_managed_store_ids(user)
        if managed_store_ids:
            filters |= Q(branch__store_id__in=managed_store_ids)
        if hasattr(user, "rider_profile"):
            filters |= Q(rider=user.rider_profile)
        return qs.filter(filters).distinct()

    def create(self, request):
        from apps.accounts.models import User

        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        target_customer = request.user
        if data.get("customer") and is_platform_admin(request.user):
            target_customer = get_object_or_404(User, id=data["customer"])
        branch = (
            get_object_or_404(StoreBranch, id=data["branch"])
            if data.get("branch")
            else None
        )
        idem_key = request.headers.get("Idempotency-Key", "").strip()
        order, created = create_order(
            customer=target_customer,
            order_type=data["order_type"],
            branch=branch,
            items_data=data.get("items", []),
            pickup_address_snapshot=data.get("pickup_address_snapshot", {}),
            dropoff_address_snapshot=data.get("dropoff_address_snapshot", {}),
            task_description=data.get("task_description", ""),
            estimated_budget_iqd=data.get("estimated_budget_iqd"),
            payment_method=data["payment_method"],
            scheduled_for=data.get("scheduled_for"),
            idempotency_key=idem_key,
        )
        return api_success(
            OrderSerializer(order).data,
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        import csv
        import io
        from django.http import HttpResponse

        if not is_platform_admin(request.user):
            raise PermissionDenied("تصدير الطلبات متاح لإدارة المنصة فقط.")

        qs = self.filter_queryset(self.get_queryset())
        buf = io.StringIO()
        buf.write("\ufeff")
        writer = csv.writer(buf)
        writer.writerow([
            "order_number",
            "order_type",
            "status",
            "customer_name",
            "customer_phone",
            "store_name",
            "rider_name",
            "payment_method",
            "subtotal_iqd",
            "delivery_fee_iqd",
            "discount_iqd",
            "total_iqd",
            "created_at",
        ])
        for o in qs.iterator(chunk_size=500):
            writer.writerow([
                o.order_number,
                o.order_type,
                o.status,
                getattr(o.customer, "full_name", "") or "",
                getattr(o.customer, "phone", "") or "",
                o.branch.store.name_ar if (o.branch_id and o.branch.store_id) else "",
                o.rider.user.full_name if (o.rider_id and o.rider.user_id) else "",
                o.payment_method,
                o.subtotal_iqd,
                o.delivery_fee_iqd,
                o.discount_iqd,
                o.total_iqd,
                o.created_at.isoformat() if o.created_at else "",
            ])
        resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="jeebli-orders.csv"'
        return resp

    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        order = self.get_object()
        serializer = OrderTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        to_status = serializer.validated_data["status"]
        note = serializer.validated_data.get("note", "")

        user = request.user
        admin = is_platform_admin(user)
        if admin:
            actor_role = "ADMIN"
        elif order.branch_id and order.branch.store_id in user_managed_store_ids(user):
            if to_status not in {
                Order.Status.MERCHANT_ACCEPTED,
                Order.Status.PREPARING,
                Order.Status.READY_FOR_PICKUP,
                Order.Status.CANCELLED,
            }:
                raise PermissionDenied("صلاحية التاجر تقتصر على مراحل تجهيز الطلب.")
            actor_role = "MERCHANT"
        elif order.rider_id and hasattr(user, "rider_profile") and order.rider_id == user.rider_profile.id:
            if to_status not in {
                Order.Status.EN_ROUTE_TO_PICKUP,
                Order.Status.ARRIVED_AT_PICKUP,
                Order.Status.PICKED_UP,
                Order.Status.EN_ROUTE_TO_CUSTOMER,
                Order.Status.DELIVERED,
                Order.Status.COMPLETED,
                Order.Status.FAILED,
            }:
                raise PermissionDenied("صلاحية المندوب تقتصر على مراحل الاستلام والتوصيل.")
            actor_role = "RIDER"
        else:
            raise PermissionDenied("لا تملك صلاحية تغيير حالة هذا الطلب.")

        updated = transition_order_status(
            order_id=order.id,
            to_status=to_status,
            actor=user,
            actor_role=actor_role,
            note=note,
            is_admin_override=admin,
            request=request,
        )
        return api_success(OrderSerializer(updated).data)

    @action(detail=True, methods=["post"], url_path="assign-rider")
    def assign_rider(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("التعيين الإداري للمندوب يتطلب صلاحية إدارة المنصة.")
        order = self.get_object()
        serializer = OrderAssignRiderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated, _ = assign_rider_atomically(
            order_id=order.id,
            rider_id=serializer.validated_data["rider_id"],
            actor=request.user,
            is_admin_override=True,
            request=request,
        )
        return api_success(OrderSerializer(updated).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        order = self.get_object()
        serializer = OrderCancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        admin = is_platform_admin(user)
        if admin:
            actor_role = "ADMIN"
        elif order.customer_id == user.id:
            if order.status not in {
                Order.Status.CREATED,
                Order.Status.PENDING_MERCHANT,
                Order.Status.SEARCHING_RIDER,
            }:
                raise PermissionDenied("لا يمكن للعميل إلغاء الطلب بعد بدء التجهيز أو التوصيل.")
            actor_role = RoleCode.CUSTOMER
        elif order.branch_id and order.branch.store_id in user_managed_store_ids(user):
            if order.status != Order.Status.PENDING_MERCHANT:
                raise PermissionDenied("يمكن للتاجر رفض الطلب قبل بدء التجهيز فقط.")
            actor_role = "MERCHANT"
        else:
            raise PermissionDenied("لا تملك صلاحية إلغاء هذا الطلب.")

        updated = cancel_order(
            order_id=order.id,
            actor=user,
            actor_role=actor_role,
            reason_code=serializer.validated_data["reason_code"],
            reason_text=serializer.validated_data.get("reason_text", ""),
            is_admin_override=admin,
            request=request,
        )
        return api_success(OrderSerializer(updated).data)

    @action(detail=False, methods=["get"], url_path="monitor-summary")
    def monitor_summary(self, request):
        if not is_platform_admin(request.user):
            raise PermissionDenied("ملخص مراقبة الطلبات مخصص لإدارة المنصة.")
        recent_orders = list(self.get_queryset()[:200])
        active_auto_count = 0
        delayed_count = 0
        problems_count = 0
        cancelled_count = 0
        completed_count = 0
        needs_rider_reassign_count = 0

        for ord_obj in recent_orders:
            meta = compute_order_monitor_meta(ord_obj)
            s = ord_obj.status
            if s == Order.Status.CANCELLED:
                cancelled_count += 1
            elif s == Order.Status.COMPLETED:
                completed_count += 1
            else:
                active_auto_count += 1

            if meta["alert_code"] in {
                "MERCHANT_ACCEPT_DELAY",
                "PREP_DELAY",
                "RIDER_ACCEPT_DELAY",
                "RIDER_PICKUP_DELAY",
                "DELIVERY_DELAY",
            }:
                delayed_count += 1

            if meta["needs_attention"] and s != Order.Status.CANCELLED:
                problems_count += 1

            if meta["can_reassign_rider"] and meta["alert_code"] in {
                "RIDER_ACCEPT_DELAY",
                "RIDER_PICKUP_DELAY",
                "DELIVERY_DELAY",
            }:
                needs_rider_reassign_count += 1

        return api_success(
            {
                "total_orders": len(recent_orders),
                "active_auto_count": active_auto_count,
                "delayed_count": delayed_count,
                "problems_count": problems_count,
                "cancelled_count": cancelled_count,
                "completed_count": completed_count,
                "needs_rider_reassign_count": needs_rider_reassign_count,
            }
        )

    @action(detail=True, methods=["get"], url_path="monitor-detail")
    def monitor_detail(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("تفاصيل المراقبة والوساطة مخصصة لإدارة المنصة.")
        order = self.get_object()

        chat_messages = []
        chat = getattr(order, "chat", None)
        if chat is not None:
            for m in (
                Message.objects.filter(chat=chat)
                .select_related("sender")
                .prefetch_related("sender__user_roles__role")
                .order_by("-created_at")[:40]
            )[::-1]:
                roles = sorted(m.sender.role_codes)
                chat_messages.append(
                    {
                        "id": str(m.id),
                        "sender_name": m.sender.full_name or m.sender.phone,
                        "sender_phone": m.sender.phone,
                        "sender_role": roles[0] if roles else "USER",
                        "message_type": m.message_type,
                        "body": m.body,
                        "created_at": m.created_at,
                    }
                )

        disputes = [
            {
                "id": str(d.id),
                "status": d.status,
                "disputed_amount_iqd": int(d.disputed_amount_iqd or 0),
                "decision": d.decision,
                "created_at": d.created_at,
            }
            for d in order.disputes.all()
        ]
        complaints = [
            {
                "id": str(c.id),
                "against_type": c.against_type,
                "description": c.description,
                "status": c.status,
                "resolution_note": c.resolution_note,
                "created_at": c.created_at,
            }
            for c in order.complaints.all()
        ]

        active_orders_sq = (
            Order.objects.filter(rider=OuterRef("pk"), status__in=ACTIVE_RIDER_ORDER_STATUSES)
            .values("rider")
            .annotate(c=Count("id"))
            .values("c")[:1]
        )
        riders_qs = (
            RiderProfile.objects.filter(status=RiderProfile.Status.ACTIVE)
            .select_related("user")
            .annotate(
                active_orders_count=Coalesce(
                    Subquery(active_orders_sq, output_field=IntegerField()),
                    Value(0),
                )
            )
            .order_by("-is_online", "-rating_avg")[:50]
        )
        available_riders = [
            {
                "id": str(r.id),
                "name": r.user.full_name or r.user.phone,
                "phone": r.user.phone,
                "city_name": r.city_name,
                "vehicle_type": r.vehicle_type,
                "plate_number": r.plate_number,
                "is_online": r.is_online,
                "rating_avg": float(r.rating_avg or 0),
                "active_orders_count": int(r.active_orders_count),
            }
            for r in riders_qs
        ]

        return api_success(
            {
                "order": OrderSerializer(order).data,
                "chat_messages": chat_messages,
                "disputes": disputes,
                "complaints": complaints,
                "available_riders": available_riders,
            }
        )

    @action(detail=True, methods=["post"], url_path="reassign-rider")
    def reassign_rider(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("تحويل الطلبية إلى مندوب آخر مخصص لإدارة المنصة.")
        order = self.get_object()
        serializer = OrderReassignRiderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_rider_id = serializer.validated_data["rider_id"]
        reason = (serializer.validated_data.get("reason") or "تأخر المندوب في الاستلام / تحويل إداري").strip()

        previous_rider = order.rider
        updated, _ = assign_rider_atomically(
            order_id=order.id,
            rider_id=new_rider_id,
            actor=request.user,
            is_admin_override=True,
            request=request,
        )
        updated = self.get_queryset().get(pk=updated.pk)
        new_rider = updated.rider

        OrderStatusHistory.objects.create(
            order=updated,
            from_status=order.status,
            to_status=updated.status,
            actor=request.user,
            actor_role="ADMIN",
            note=f"تحويل المندوب ({reason})",
        )

        chat, _ = Chat.objects.get_or_create(order=updated)
        new_rider_name = new_rider.user.full_name or new_rider.user.phone if new_rider else ""
        Message.objects.create(
            chat=chat,
            sender=request.user,
            message_type=Message.MessageType.SYSTEM,
            body=f"[تحويل المندوب عن بُعد] تم تحويل الطلبية #{updated.order_number} إلى المندوب {new_rider_name}. السبب: {reason}",
        )

        if previous_rider and str(previous_rider.id) != str(new_rider_id):
            send_notification(
                user=previous_rider.user,
                channel="PUSH",
                event_type="ORDER_REASSIGNED_FROM_YOU",
                dedup_key=f"reassign-old:{updated.id}:{uuid.uuid4().hex}",
                title_ar=f"تم تحويل الطلب #{updated.order_number}",
                body_ar=f"تم تحويل الطلبية إلى مندوب آخر من قبل الإدارة. السبب: {reason}",
            )

        if new_rider:
            send_notification(
                user=new_rider.user,
                channel="PUSH",
                event_type="ORDER_REASSIGNED_TO_YOU",
                dedup_key=f"reassign-new:{updated.id}:{uuid.uuid4().hex}",
                title_ar=f"طلب محوّل إليك #{updated.order_number}",
                body_ar="تم تحويل هذه الطلبية إليك الآن — يرجى التحرك والاستلام فوراً.",
            )

        send_notification(
            user=updated.customer,
            channel="PUSH",
            event_type="ORDER_RIDER_CHANGED",
            dedup_key=f"reassign-cust:{updated.id}:{uuid.uuid4().hex}",
            title_ar=f"تحديث مندوب التوصيل #{updated.order_number}",
            body_ar=f"تم تحويل طلبك إلى مندوب بديل ({new_rider_name}) لضمان سرعة التوصيل.",
        )

        record_audit_log(
            actor=request.user,
            action="ORDER_RIDER_REASSIGNED",
            entity_type="Order",
            entity_id=str(updated.id),
            before={"rider_id": str(previous_rider.id) if previous_rider else None},
            after={"rider_id": str(new_rider_id), "reason": reason},
            request=request,
        )
        updated = self.get_queryset().get(pk=updated.pk)
        return api_success(OrderSerializer(updated).data)

    @action(detail=True, methods=["post"], url_path="mediate")
    def mediate(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("إرسال رسائل الوساطة مخصص لإدارة المنصة.")
        order = self.get_object()
        serializer = OrderMediateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        target_party = data["target_party"]
        channel = data["channel"]
        title_ar = data["title_ar"].strip()
        message_ar = data["message_ar"].strip()
        post_to_chat = data.get("post_to_order_chat", True)

        recipients: list[tuple[str, object]] = []
        if target_party in {"CUSTOMER", "ALL"}:
            recipients.append(("العميل", order.customer))
        if target_party in {"RIDER", "ALL"}:
            if order.rider_id:
                recipients.append(("المندوب", order.rider.user))
            elif target_party == "RIDER":
                raise ValidationError({"target_party": "لا يوجد مندوب معيّن على هذا الطلب حالياً."})
        if target_party in {"MERCHANT", "ALL"}:
            if order.branch_id and order.branch.store_id and order.branch.store.merchant_id:
                recipients.append(("المتجر/المطعم", order.branch.store.merchant.user))
            elif target_party == "MERCHANT":
                raise ValidationError({"target_party": "هذا الطلب غير مرتبط بمتجر مشترك."})

        seen_user_ids = set()
        sent_targets: list[str] = []
        for label, target_user in recipients:
            if target_user.id in seen_user_ids:
                continue
            seen_user_ids.add(target_user.id)
            sent_targets.append(label)
            send_notification(
                user=target_user,
                channel=channel,
                event_type="ADMIN_ORDER_MEDIATION",
                dedup_key=f"order-mediate:{order.id}:{uuid.uuid4().hex}",
                title_ar=f"[{order.order_number}] {title_ar}",
                body_ar=message_ar,
            )

        message_posted = False
        if post_to_chat:
            chat, _ = Chat.objects.get_or_create(order=order)
            party_label = "الجميع" if target_party == "ALL" else "، ".join(sent_targets)
            Message.objects.create(
                chat=chat,
                sender=request.user,
                message_type=Message.MessageType.SYSTEM,
                body=f"[وساطة الإدارة ⇐ {party_label}] {title_ar}: {message_ar}",
            )
            message_posted = True

        record_audit_log(
            actor=request.user,
            action="ORDER_ADMIN_MEDIATION",
            entity_type="Order",
            entity_id=str(order.id),
            after={
                "target_party": target_party,
                "targets": sent_targets,
                "channel": channel,
                "title_ar": title_ar,
            },
            request=request,
        )
        return api_success(
            {
                "notified_count": len(sent_targets),
                "targets": sent_targets,
                "message_posted": message_posted,
            },
            status_code=status.HTTP_201_CREATED,
        )
