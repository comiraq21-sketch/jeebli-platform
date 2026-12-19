"""Live analytics and operational dashboard views for JEEBLI Admin."""

from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.db.models import Avg, Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AdminAuditLog, RiderProfile, RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin
from apps.analytics.models import PlatformExpense
from apps.analytics.reports_service import (
    build_comprehensive_report,
    export_report_csv,
    serialize_expense,
)
from apps.billing.models import CommissionEntry, CommissionRule
from apps.catalog.models import Product
from apps.common.responses import api_success
from apps.dispatch.services import build_live_rider_markers
from apps.merchants.models import MerchantStore, StoreBranch
from apps.orders.models import Order
from apps.support.models import Complaint, SupportTicket
from apps.wallets.models import Wallet


class AdminDashboardAnalyticsView(APIView):
    """Returns real-time operational KPIs, store distribution, map markers, and system health."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        total_users = User.objects.count()
        total_customers = User.objects.filter(user_roles__role__code=RoleCode.CUSTOMER).distinct().count()
        total_riders = RiderProfile.objects.count()
        active_riders = RiderProfile.objects.filter(status=RiderProfile.Status.ACTIVE).count()
        online_riders = RiderProfile.objects.filter(
            status=RiderProfile.Status.ACTIVE, is_online=True
        ).count()
        pending_riders = RiderProfile.objects.filter(
            status=RiderProfile.Status.PENDING_REVIEW
        ).count()

        active_stores = MerchantStore.objects.filter(is_active=True).count()
        total_branches = StoreBranch.objects.count()
        total_products = Product.objects.count()

        total_orders = Order.objects.count()
        total_revenue_iqd = (
            CommissionEntry.objects.aggregate(total=Sum("commission_iqd"))["total"] or 0
        )
        wallet_balance_iqd = (
            Wallet.objects.aggregate(total=Sum("available_balance_iqd"))["total"] or 0
        )
        avg_commission_pct = (
            CommissionRule.objects.filter(is_active=True).aggregate(avg=Avg("percent_rate"))["avg"]
            or 0
        )

        avg_store_rating = MerchantStore.objects.filter(is_active=True).aggregate(
            avg=Avg("rating_avg")
        )["avg"]
        avg_rating = round(float(avg_store_rating or 0), 1)

        # Daily commission revenue for last 6 days
        today = timezone.localdate()
        daily_revenue = []
        for offset in range(5, -1, -1):
            day = today - timedelta(days=offset)
            day_sum = (
                CommissionEntry.objects.filter(created_at__date=day).aggregate(
                    s=Sum("commission_iqd")
                )["s"]
                or 0
            )
            daily_revenue.append({"date": day.isoformat(), "label": day.strftime("%m/%d"), "amount_iqd": day_sum})

        # Store distribution by store_type
        type_labels = {
            MerchantStore.StoreType.RESTAURANT: "مطاعم",
            MerchantStore.StoreType.SUPERMARKET: "سوبر ماركت",
            MerchantStore.StoreType.MARKET: "أسواق",
            MerchantStore.StoreType.GROCERY: "بقالات",
            MerchantStore.StoreType.OTHER: "أخرى",
        }
        grouped_stores = (
            MerchantStore.objects.filter(is_active=True)
            .values("store_type")
            .annotate(count=Count("id"))
        )
        store_distribution = []
        for item in grouped_stores:
            cnt = item["count"]
            pct = round((cnt / active_stores) * 100) if active_stores else 0
            store_distribution.append(
                {
                    "store_type": item["store_type"],
                    "label_ar": type_labels.get(item["store_type"], item["store_type"]),
                    "count": cnt,
                    "percent": pct,
                }
            )

        # Top active stores
        top_stores_qs = (
            MerchantStore.objects.filter(is_active=True)
            .annotate(
                branch_count=Count("branches", distinct=True),
                product_count=Count("products", distinct=True),
            )
            .order_by("-is_featured", "-rating_avg", "-product_count")[:6]
        )
        top_stores = [
            {
                "id": str(s.id),
                "name_ar": s.name_ar,
                "name_en": s.name_en,
                "store_type": s.store_type,
                "store_type_ar": type_labels.get(s.store_type, s.store_type),
                "rating_avg": float(s.rating_avg),
                "branch_count": s.branch_count,
                "product_count": s.product_count,
                "is_featured": s.is_featured,
            }
            for s in top_stores_qs
        ]

        # Real recent orders
        order_type_labels = {
            Order.OrderType.PARTNER_STORE: "طلب من متجر",
            Order.OrderType.PRIVATE_RIDER: "طلب مندوب خاص",
            Order.OrderType.NON_PARTNER_PURCHASE: "شراء من متجر غير مشترك",
        }
        from apps.accounts.rbac import mask_phone_number
        from apps.accounts.staff_views import _visible_audit_logs_queryset

        recent_orders = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "customer_name": o.customer.full_name or mask_phone_number(o.customer.phone),
                "order_type": o.order_type,
                "order_type_ar": order_type_labels.get(o.order_type, o.order_type),
                "status": o.status,
                "status_ar": o.get_status_display(),
                "total_iqd": o.total_iqd,
                "created_at": o.created_at.isoformat(),
            }
            for o in Order.objects.select_related("customer").all()[:6]
        ]

        # Real map markers
        branch_markers = [
            {
                "id": str(b.id),
                "store_id": str(b.store_id),
                "kind": "store_branch",
                "name": f"{b.store.name_ar} — {b.name}",
                "branch_name": b.name,
                "store_name": b.store.name_ar,
                "store_name_en": b.store.name_en,
                "store_type": b.store.store_type,
                "store_type_ar": type_labels.get(b.store.store_type, b.store.store_type),
                "city_id": str(b.city_id),
                "city": b.city.name_ar,
                "district_id": str(b.district_id) if b.district_id else None,
                "district": b.district.name_ar if b.district else None,
                "address": b.address_text,
                "lat": float(b.lat),
                "lng": float(b.lng),
                "delivery_fee_iqd": b.delivery_fee_iqd,
                "min_order_iqd": b.min_order_iqd,
                "prep_time_minutes": b.prep_time_minutes,
                "is_paused": b.is_paused,
                "is_active": b.store.is_active,
            }
            for b in StoreBranch.objects.select_related("store", "city", "district").all()[:200]
        ]

        rider_markers = build_live_rider_markers(limit=60)

        customer_markers = [
            {
                "id": str(u.id),
                "kind": "customer",
                "name": u.full_name or mask_phone_number(u.phone),
                "phone": mask_phone_number(u.phone),
                "city_name": u.customer_profile.city_name,
                "address": u.customer_profile.default_address,
                "loyalty_tier": u.customer_profile.loyalty_tier,
                "is_active": u.is_active,
                "is_verified": u.customer_profile.is_verified,
                "lat": float(u.customer_profile.default_lat),
                "lng": float(u.customer_profile.default_lng),
            }
            for u in User.objects.filter(
                user_roles__role__code=RoleCode.CUSTOMER,
                customer_profile__default_lat__isnull=False,
                customer_profile__default_lng__isnull=False,
            )
            .select_related("customer_profile")
            .distinct()[:200]
        ]

        recent_logs = [
            {
                "id": str(log.id),
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "actor": (log.actor.full_name or mask_phone_number(log.actor.phone)) if log.actor else "النظام",
                "created_at": log.created_at.isoformat(),
            }
            for log in _visible_audit_logs_queryset(request.user)[:8]
        ]

        db_ok = False
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok = True
        except Exception:
            db_ok = False

        return api_success(
            {
                "kpis": {
                    "total_users": total_users,
                    "total_customers": total_customers,
                    "total_riders": total_riders,
                    "active_riders": active_riders,
                    "online_riders": online_riders,
                    "pending_riders": pending_riders,
                    "active_stores": active_stores,
                    "total_branches": total_branches,
                    "total_products": total_products,
                    "total_orders": total_orders,
                    "total_revenue_iqd": total_revenue_iqd,
                    "wallet_balance_iqd": wallet_balance_iqd,
                    "open_complaints": (
                        Complaint.objects.filter(
                            status__in=[Complaint.Status.OPEN, Complaint.Status.INVESTIGATING]
                        ).count()
                        + SupportTicket.objects.filter(
                            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS]
                        ).count()
                    ),
                    "commission_rate_percent": round(float(avg_commission_pct), 1),
                    "avg_rating": avg_rating,
                },
                "daily_revenue": daily_revenue,
                "store_distribution": store_distribution,
                "top_stores": top_stores,
                "recent_orders": recent_orders,
                "map_markers": {
                    "branches": branch_markers,
                    "riders": rider_markers,
                    "customers": customer_markers,
                },
                "recent_activity": recent_logs,
                "platform_health": {
                    "status": "healthy" if db_ok else "degraded",
                    "uptime_percent": 100.0 if db_ok else 0.0,
                    "database_connected": db_ok,
                    "environment": settings.APP_ENV,
                    "currency": settings.DEFAULT_CURRENCY,
                    "timezone": settings.TIME_ZONE,
                },
            }
        )


class AdminReportsView(APIView):
    """Comprehensive financial P&L, operational analytics & multi-section CSV reports."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        data = build_comprehensive_report(request.query_params)
        if request.query_params.get("export_format", "").lower() == "csv":
            section = request.query_params.get("report_section", "orders")
            return export_report_csv(data, section=section)
        return api_success(data)


def api_error(code: str, message: str, status_code: int = status.HTTP_400_BAD_REQUEST) -> Response:
    return Response(
        {"success": False, "error": {"code": code, "message": message}},
        status=status_code,
    )


class PlatformExpenseListCreateView(APIView):
    """List or record platform operating expenses for Profit & Loss accounting."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = PlatformExpense.objects.select_related("created_by").all()
        d_from = parse_date((request.query_params.get("date_from") or "").strip())
        d_to = parse_date((request.query_params.get("date_to") or "").strip())
        category = (request.query_params.get("category") or "").strip()
        if d_from:
            qs = qs.filter(expense_date__gte=d_from)
        if d_to:
            qs = qs.filter(expense_date__lte=d_to)
        if category:
            qs = qs.filter(category=category)
        return api_success([serialize_expense(item) for item in qs[:300]])

    def post(self, request):
        title = str(request.data.get("title") or "").strip()
        category = str(request.data.get("category") or PlatformExpense.Category.OTHER).strip()
        payment_channel = str(
            request.data.get("payment_channel") or PlatformExpense.PaymentChannel.CASH
        ).strip()
        reference_no = str(request.data.get("reference_no") or "").strip()
        notes = str(request.data.get("notes") or "").strip()
        raw_date = str(request.data.get("expense_date") or "").strip()

        if not title:
            return api_error("INVALID_INPUT", "يرجى إدخال عنوان المصروف.", status_code=status.HTTP_400_BAD_REQUEST)
        if category not in PlatformExpense.Category.values:
            return api_error("INVALID_INPUT", "تصنيف المصروف غير صالح.", status_code=status.HTTP_400_BAD_REQUEST)
        if payment_channel not in PlatformExpense.PaymentChannel.values:
            return api_error("INVALID_INPUT", "قناة الدفع غير صالحة.", status_code=status.HTTP_400_BAD_REQUEST)

        try:
            amount_iqd = int(request.data.get("amount_iqd") or 0)
        except (TypeError, ValueError):
            amount_iqd = 0
        if amount_iqd <= 0:
            return api_error(
                "INVALID_INPUT",
                "يجب أن يكون مبلغ المصروف أكبر من صفر.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        expense_date = parse_date(raw_date) if raw_date else timezone.localdate()
        if not expense_date:
            return api_error("INVALID_INPUT", "تاريخ المصروف غير صالح.", status_code=status.HTTP_400_BAD_REQUEST)

        expense = PlatformExpense.objects.create(
            title=title,
            category=category,
            amount_iqd=amount_iqd,
            expense_date=expense_date,
            payment_channel=payment_channel,
            reference_no=reference_no,
            notes=notes,
            created_by=request.user,
        )
        AdminAuditLog.objects.create(
            actor=request.user,
            action="CREATE_PLATFORM_EXPENSE",
            entity_type="PlatformExpense",
            entity_id=str(expense.id),
            after_json={"title": expense.title, "category": expense.category, "amount_iqd": expense.amount_iqd},
        )
        return api_success(serialize_expense(expense), status_code=status.HTTP_201_CREATED)


class PlatformExpenseDetailView(APIView):
    """Update or delete a platform operating expense entry."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def patch(self, request, pk):
        expense = get_object_or_404(PlatformExpense, pk=pk)
        if "title" in request.data:
            title = str(request.data.get("title") or "").strip()
            if not title:
                return api_error("INVALID_INPUT", "عنوان المصروف مطلوب.", status_code=status.HTTP_400_BAD_REQUEST)
            expense.title = title
        if "category" in request.data:
            cat = str(request.data.get("category") or "").strip()
            if cat not in PlatformExpense.Category.values:
                return api_error("INVALID_INPUT", "تصنيف المصروف غير صالح.", status_code=status.HTTP_400_BAD_REQUEST)
            expense.category = cat
        if "payment_channel" in request.data:
            ch = str(request.data.get("payment_channel") or "").strip()
            if ch not in PlatformExpense.PaymentChannel.values:
                return api_error("INVALID_INPUT", "قناة الدفع غير صالحة.", status_code=status.HTTP_400_BAD_REQUEST)
            expense.payment_channel = ch
        if "amount_iqd" in request.data:
            try:
                amt = int(request.data.get("amount_iqd") or 0)
            except (TypeError, ValueError):
                amt = 0
            if amt <= 0:
                return api_error(
                    "INVALID_INPUT",
                    "يجب أن يكون مبلغ المصروف أكبر من صفر.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            expense.amount_iqd = amt
        if "expense_date" in request.data:
            parsed = parse_date(str(request.data.get("expense_date") or "").strip())
            if not parsed:
                return api_error("INVALID_INPUT", "تاريخ المصروف غير صالح.", status_code=status.HTTP_400_BAD_REQUEST)
            expense.expense_date = parsed
        if "reference_no" in request.data:
            expense.reference_no = str(request.data.get("reference_no") or "").strip()
        if "notes" in request.data:
            expense.notes = str(request.data.get("notes") or "").strip()

        expense.save()
        AdminAuditLog.objects.create(
            actor=request.user,
            action="UPDATE_PLATFORM_EXPENSE",
            entity_type="PlatformExpense",
            entity_id=str(expense.id),
            after_json={"title": expense.title, "category": expense.category, "amount_iqd": expense.amount_iqd},
        )
        return api_success(serialize_expense(expense))

    def delete(self, request, pk):
        expense = get_object_or_404(PlatformExpense, pk=pk)
        exp_id = str(expense.id)
        before = {"title": expense.title, "category": expense.category, "amount_iqd": expense.amount_iqd}
        expense.delete()
        AdminAuditLog.objects.create(
            actor=request.user,
            action="DELETE_PLATFORM_EXPENSE",
            entity_type="PlatformExpense",
            entity_id=exp_id,
            before_json=before,
        )
        return api_success({"deleted": True, "id": exp_id})
