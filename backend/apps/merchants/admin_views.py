"""Admin CRM views for full Merchants, Stores, Branches, Hours, Staff, Wallet & Security management."""

import csv
import uuid
from decimal import Decimal

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import BigIntegerField, Count, IntegerField, OuterRef, ProtectedError, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import MerchantProfile, RoleCode, User, UserSession
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.serializers import UserSessionSerializer
from apps.accounts.services import ensure_role, ensure_role_profile, record_audit_log
from apps.catalog.models import Category, Product
from apps.catalog.serializers import CategorySerializer, ProductSerializer
from apps.common.pagination import paginate_queryset_response
from apps.common.responses import api_success
from apps.merchants.admin_serializers import (
    AdminBranchHoursBulkSerializer,
    AdminMerchantBulkStatusSerializer,
    AdminMerchantNotifySerializer,
    AdminMerchantPasswordResetSerializer,
    AdminMerchantStaffCreateSerializer,
    AdminMerchantStoreSerializer,
    AdminMerchantStoreWriteSerializer,
    AdminMerchantWalletAdjustSerializer,
)
from apps.merchants.models import City, MerchantStaff, MerchantStore, StoreBranch, StoreHour
from apps.merchants.serializers import MerchantStaffSerializer, StoreHourSerializer
from apps.notifications.models import Notification
from apps.notifications.services import send_notification
from apps.orders.models import Order
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry

ORDER_DONE_STATUSES = [Order.Status.DELIVERED, Order.Status.COMPLETED]


def _build_admin_store_queryset():
    branches_cnt = Subquery(
        StoreBranch.objects.filter(store=OuterRef("pk"))
        .values("store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    active_branches_cnt = Subquery(
        StoreBranch.objects.filter(store=OuterRef("pk"), is_paused=False)
        .values("store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    products_cnt = Subquery(
        Product.objects.filter(store=OuterRef("pk"))
        .values("store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    staff_cnt = Subquery(
        MerchantStaff.objects.filter(store=OuterRef("pk"), is_active=True)
        .values("store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    orders_cnt = Subquery(
        Order.objects.filter(branch__store=OuterRef("pk"))
        .values("branch__store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    completed_orders_cnt = Subquery(
        Order.objects.filter(branch__store=OuterRef("pk"), status__in=ORDER_DONE_STATUSES)
        .values("branch__store")
        .annotate(c=Count("id"))
        .values("c")[:1],
        output_field=IntegerField(),
    )
    sales_sum = Subquery(
        Order.objects.filter(branch__store=OuterRef("pk"), status__in=ORDER_DONE_STATUSES)
        .values("branch__store")
        .annotate(s=Sum("total_iqd"))
        .values("s")[:1],
        output_field=BigIntegerField(),
    )
    wallet_sum = Subquery(
        Wallet.objects.filter(
            owner_store=OuterRef("pk"), wallet_type=Wallet.WalletType.MERCHANT
        )
        .values("owner_store")
        .annotate(b=Sum("available_balance_iqd"))
        .values("b")[:1],
        output_field=BigIntegerField(),
    )

    return (
        MerchantStore.objects.select_related("merchant", "merchant__user")
        .prefetch_related("branches__city", "branches__district", "branches__hours")
        .annotate(
            branches_count=Coalesce(branches_cnt, Value(0), output_field=IntegerField()),
            active_branches_count=Coalesce(active_branches_cnt, Value(0), output_field=IntegerField()),
            products_count=Coalesce(products_cnt, Value(0), output_field=IntegerField()),
            staff_count=Coalesce(staff_cnt, Value(0), output_field=IntegerField()),
            orders_count=Coalesce(orders_cnt, Value(0), output_field=IntegerField()),
            completed_orders_count=Coalesce(completed_orders_cnt, Value(0), output_field=IntegerField()),
            total_sales_iqd=Coalesce(sales_sum, Value(0), output_field=BigIntegerField()),
            wallet_balance_iqd=Coalesce(wallet_sum, Value(0), output_field=BigIntegerField()),
        )
    )


def _filter_and_sort_stores(qs, query_params):
    search = (query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(name_ar__icontains=search)
            | Q(name_en__icontains=search)
            | Q(phone__icontains=search)
            | Q(description_ar__icontains=search)
            | Q(merchant__user__full_name__icontains=search)
            | Q(merchant__user__phone__icontains=search)
            | Q(merchant__license_ref__icontains=search)
            | Q(branches__name__icontains=search)
            | Q(branches__city__name_ar__icontains=search)
        ).distinct()

    store_type = (query_params.get("store_type") or "").strip()
    if store_type:
        qs = qs.filter(store_type=store_type)

    is_active_param = (query_params.get("is_active") or "").strip().lower()
    if is_active_param in {"true", "1", "yes"}:
        qs = qs.filter(is_active=True)
    elif is_active_param in {"false", "0", "no"}:
        qs = qs.filter(is_active=False)

    is_featured_param = (query_params.get("is_featured") or "").strip().lower()
    if is_featured_param in {"true", "1", "yes"}:
        qs = qs.filter(is_featured=True)

    merchant_status = (query_params.get("merchant_status") or "").strip()
    if merchant_status:
        qs = qs.filter(merchant__status=merchant_status)

    city_id = (query_params.get("city") or "").strip()
    if city_id:
        qs = qs.filter(branches__city_id=city_id).distinct()

    ordering = (query_params.get("ordering") or "newest").strip()
    order_map = {
        "newest": ("-created_at",),
        "orders": ("-orders_count", "-created_at"),
        "revenue": ("-total_sales_iqd", "-created_at"),
        "rating": ("-rating_avg", "-created_at"),
        "name": ("name_ar",),
    }
    return qs.order_by(*order_map.get(ordering, ("-created_at",)))


def _revoke_user_sessions(user: User) -> int:
    return UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=timezone.now()
    )


class AdminMerchantStoreListCreateView(APIView):
    """List stores with full metrics/filters or create a new Store + Owner + initial Branch."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [JSONParser]

    def get(self, request):
        qs = _filter_and_sort_stores(_build_admin_store_queryset(), request.query_params)
        return paginate_queryset_response(
            qs,
            request,
            lambda page: AdminMerchantStoreSerializer(page, many=True).data,
        )

    def post(self, request):
        serializer = AdminMerchantStoreWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        owner_phone = data["owner_phone"].strip()
        owner_name = (data.get("owner_name") or "").strip() or data["name_ar"].strip()
        owner_email = data.get("owner_email") or None
        raw_password = (data.get("owner_password") or "").strip()
        if raw_password:
            try:
                validate_password(raw_password)
            except DjangoValidationError as exc:
                raise ValidationError({"owner_password": " ".join(exc.messages)})

        branch_city_obj = None
        if data.get("branch_city"):
            branch_city_obj = City.objects.filter(id=data["branch_city"]).first()
            if branch_city_obj is None:
                raise ValidationError({"branch_city": "المحافظة المختارة غير موجودة."})

        requested_merchant_status = data.get("merchant_status", MerchantProfile.Status.ACTIVE)
        owner_is_active = data.get(
            "owner_is_active", requested_merchant_status != MerchantProfile.Status.SUSPENDED
        )

        with transaction.atomic():
            user = User.objects.filter(phone=owner_phone).first()
            if user is None:
                if owner_email and User.objects.filter(email__iexact=owner_email).exists():
                    raise ValidationError({"owner_email": "البريد الإلكتروني مستخدم لحساب آخر."})
                user = User.objects.create_user(
                    phone=owner_phone,
                    password=raw_password or None,
                    full_name=owner_name,
                    email=owner_email,
                    is_active=owner_is_active,
                )
            else:
                update_fields = ["updated_at"]
                if owner_name and not user.full_name:
                    user.full_name = owner_name
                    update_fields.append("full_name")
                if owner_email and user.email != owner_email:
                    if User.objects.filter(email__iexact=owner_email).exclude(id=user.id).exists():
                        raise ValidationError({"owner_email": "البريد الإلكتروني مستخدم لحساب آخر."})
                    user.email = owner_email
                    update_fields.append("email")
                if raw_password:
                    user.set_password(raw_password)
                    update_fields.append("password")
                if len(update_fields) > 1:
                    user.save(update_fields=update_fields)

            ensure_role_profile(user, RoleCode.MERCHANT_OWNER, full_name=user.full_name or owner_name)
            merchant_profile = MerchantProfile.objects.select_for_update().get(user=user)
            merchant_profile.business_name = data["name_ar"].strip()
            if "license_ref" in data:
                merchant_profile.license_ref = data.get("license_ref", "")
            merchant_profile.status = requested_merchant_status
            if requested_merchant_status == MerchantProfile.Status.ACTIVE and not merchant_profile.verified_at:
                merchant_profile.verified_at = timezone.now()
            merchant_profile.save()

            store = MerchantStore.objects.create(
                merchant=merchant_profile,
                store_type=data.get("store_type", MerchantStore.StoreType.RESTAURANT),
                section_key=(data.get("section_key") or "").strip(),
                name_ar=data["name_ar"].strip(),
                name_en=(data.get("name_en") or "").strip(),
                description_ar=(data.get("description_ar") or "").strip(),
                phone=(data.get("phone") or owner_phone).strip(),
                commission_rate_percent=data.get("commission_rate_percent"),
                sales_markup_enabled=bool(data.get("sales_markup_enabled", False)),
                sales_markup_percent=data.get("sales_markup_percent") or 0,
                is_active=data.get("is_active", True),
                is_featured=data.get("is_featured", False),
                is_accepting_orders=data.get("is_accepting_orders", True),
                admin_notes=(data.get("admin_notes") or "").strip(),
                suspension_reason=(data.get("suspension_reason") or "").strip(),
            )

            get_or_create_wallet(
                wallet_type=Wallet.WalletType.MERCHANT,
                owner_user=user,
                owner_store=store,
            )

            if branch_city_obj is not None:
                StoreBranch.objects.create(
                    store=store,
                    city=branch_city_obj,
                    name=(data.get("branch_name") or "الفرع الرئيسي").strip(),
                    address_text=(data.get("branch_address") or branch_city_obj.name_ar).strip(),
                    lat=data.get("branch_lat", Decimal("33.315200")),
                    lng=data.get("branch_lng", Decimal("44.366100")),
                    delivery_fee_iqd=data.get("branch_delivery_fee_iqd", 2000),
                    min_order_iqd=data.get("branch_min_order_iqd", 0),
                    prep_time_minutes=data.get("branch_prep_time_minutes", 20),
                )

            record_audit_log(
                actor=request.user,
                action="STORE_CREATED_BY_ADMIN",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={
                    "name_ar": store.name_ar,
                    "store_type": store.store_type,
                    "owner_phone": user.phone,
                    "is_active": store.is_active,
                },
                request=request,
            )

        fresh = _build_admin_store_queryset().get(pk=store.pk)
        return api_success(
            AdminMerchantStoreSerializer(fresh).data,
            status_code=status.HTTP_201_CREATED,
        )


class AdminMerchantStatsView(APIView):
    """Aggregate KPI statistics across all restaurants, markets, branches & wallets."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        total_stores = MerchantStore.objects.count()
        active_stores = MerchantStore.objects.filter(is_active=True).count()
        suspended_stores = MerchantStore.objects.filter(is_active=False).count()
        featured_stores = MerchantStore.objects.filter(is_featured=True).count()
        accepting_orders_stores = MerchantStore.objects.filter(
            is_active=True, is_accepting_orders=True
        ).count()
        pending_review_stores = MerchantStore.objects.filter(
            merchant__status=MerchantProfile.Status.PENDING_REVIEW
        ).count()

        total_branches = StoreBranch.objects.count()
        paused_branches = StoreBranch.objects.filter(is_paused=True).count()
        total_products = Product.objects.count()
        total_orders = Order.objects.filter(branch__isnull=False).count()
        total_sales_iqd = int(
            Order.objects.filter(
                branch__isnull=False, status__in=ORDER_DONE_STATUSES
            ).aggregate(s=Sum("total_iqd"))["s"]
            or 0
        )
        total_wallet_balance_iqd = int(
            Wallet.objects.filter(wallet_type=Wallet.WalletType.MERCHANT).aggregate(
                b=Sum("available_balance_iqd")
            )["b"]
            or 0
        )

        by_type = {
            row["store_type"]: row["cnt"]
            for row in MerchantStore.objects.values("store_type").annotate(cnt=Count("id"))
        }

        return api_success(
            {
                "total_stores": total_stores,
                "active_stores": active_stores,
                "suspended_stores": suspended_stores,
                "featured_stores": featured_stores,
                "pending_review_stores": pending_review_stores,
                "accepting_orders_stores": accepting_orders_stores,
                "total_branches": total_branches,
                "paused_branches": paused_branches,
                "total_products": total_products,
                "total_orders": total_orders,
                "total_sales_iqd": total_sales_iqd,
                "total_wallet_balance_iqd": total_wallet_balance_iqd,
                "by_type": by_type,
            }
        )


class AdminMerchantExportView(APIView):
    """Export filtered stores and merchants to UTF-8 BOM CSV."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _filter_and_sort_stores(_build_admin_store_queryset(), request.query_params)
        data = AdminMerchantStoreSerializer(qs, many=True).data

        response = HttpResponse(content_type="text/csv; charset=utf-8-sig")
        response["Content-Disposition"] = 'attachment; filename="jeebli-merchants.csv"'
        response.write("\ufeff")
        writer = csv.writer(response)
        writer.writerow(
            [
                "المتجر",
                "الاسم الإنجليزي",
                "التصنيف",
                "المالك",
                "هاتف المالك",
                "هاتف المتجر",
                "حالة المتجر",
                "حالة الاعتماد",
                "عدد الفروع",
                "عدد المنتجات",
                "عدد الطلبات",
                "إجمالي المبيعات (د.ع)",
                "رصيد المحفظة (د.ع)",
                "التقييم",
            ]
        )
        for row in data:
            writer.writerow(
                [
                    row["name_ar"],
                    row["name_en"],
                    row["store_type"],
                    row["owner_name"],
                    row["owner_phone"],
                    row["phone"],
                    "فعال" if row["is_active"] else "موقوف",
                    row["merchant_status"],
                    row["branches_count"],
                    row["products_count"],
                    row["orders_count"],
                    row["total_sales_iqd"],
                    row["wallet_balance_iqd"],
                    row["rating_avg"],
                ]
            )
        return response


class AdminMerchantBulkStatusView(APIView):
    """Apply bulk activate, suspend, feature, or order-acceptance actions across stores."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        serializer = AdminMerchantBulkStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        store_ids = serializer.validated_data["store_ids"]
        action_name = serializer.validated_data["action"]
        reason = serializer.validated_data.get("reason", "").strip()

        stores = list(MerchantStore.objects.filter(id__in=store_ids).select_related("merchant__user"))
        with transaction.atomic():
            if action_name == "ACTIVATE":
                MerchantStore.objects.filter(id__in=store_ids).update(
                    is_active=True, suspension_reason=""
                )
            elif action_name == "SUSPEND":
                MerchantStore.objects.filter(id__in=store_ids).update(
                    is_active=False,
                    is_accepting_orders=False,
                    suspension_reason=reason or "إيقاف جماعي من لوحة الإدارة",
                )
            elif action_name == "FEATURE":
                MerchantStore.objects.filter(id__in=store_ids).update(is_featured=True)
            elif action_name == "UNFEATURE":
                MerchantStore.objects.filter(id__in=store_ids).update(is_featured=False)
            elif action_name == "OPEN_ORDERS":
                MerchantStore.objects.filter(id__in=store_ids).update(is_accepting_orders=True)
            elif action_name == "CLOSE_ORDERS":
                MerchantStore.objects.filter(id__in=store_ids).update(is_accepting_orders=False)

            record_audit_log(
                actor=request.user,
                action="MERCHANT_BULK_ACTION",
                entity_type="MerchantStore",
                entity_id=",".join(str(s.id) for s in stores[:10]),
                after={"action": action_name, "count": len(stores), "reason": reason},
                request=request,
            )

        return api_success({"updated_count": len(stores), "action": action_name})


class AdminMerchantStoreDetailView(APIView):
    """Retrieve full store profile, edit store & owner info, or delete/archive safely."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [JSONParser]

    def get(self, request, pk):
        store = get_object_or_404(_build_admin_store_queryset(), pk=pk)
        base = AdminMerchantStoreSerializer(store).data
        owner_user = store.merchant.user

        products = (
            Product.objects.filter(store=store)
            .select_related("category")
            .prefetch_related("images", "variants", "options")
            .order_by("sort_order", "name_ar")
        )
        categories = Category.objects.filter(Q(store=store) | Q(store__isnull=True)).order_by(
            "sort_order", "name_ar"
        )
        staff = (
            MerchantStaff.objects.filter(store=store)
            .select_related("user", "branch")
            .order_by("-created_at")
        )

        wallet = get_or_create_wallet(
            wallet_type=Wallet.WalletType.MERCHANT,
            owner_user=owner_user,
            owner_store=store,
        )
        ledger = [
            {
                "id": str(e.id),
                "entry_type": e.entry_type,
                "amount_iqd": int(e.amount_iqd),
                "balance_after_iqd": int(e.balance_after_iqd),
                "description": e.description,
                "created_at": e.created_at,
            }
            for e in wallet.ledger_entries.all()[:25]
        ]

        recent_orders = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "status": o.status,
                "customer_name": o.customer.full_name or o.customer.phone,
                "branch_name": o.branch.name if o.branch else "",
                "rider_name": o.rider.user.full_name if o.rider and o.rider.user else None,
                "total_iqd": int(o.total_iqd or 0),
                "delivery_fee_iqd": int(o.delivery_fee_iqd or 0),
                "created_at": o.created_at,
            }
            for o in Order.objects.filter(branch__store=store)
            .select_related("customer", "branch", "rider__user")
            .order_by("-created_at")[:25]
        ]

        sessions = UserSessionSerializer(
            owner_user.sessions.all().order_by("-created_at")[:15], many=True
        ).data
        notifications = [
            {
                "id": str(n.id),
                "channel": n.channel,
                "event_type": n.event_type,
                "title_ar": n.title_ar,
                "body_ar": n.body_ar,
                "status": n.status,
                "created_at": n.created_at,
            }
            for n in Notification.objects.filter(user=owner_user).order_by("-created_at")[:15]
        ]

        return api_success(
            {
                **base,
                "products": ProductSerializer(products, many=True).data,
                "categories": CategorySerializer(categories, many=True).data,
                "staff": MerchantStaffSerializer(staff, many=True).data,
                "wallet": {
                    "id": str(wallet.id),
                    "available_balance_iqd": int(wallet.available_balance_iqd),
                    "held_balance_iqd": int(wallet.held_balance_iqd),
                    "recent_ledger": ledger,
                },
                "recent_orders": recent_orders,
                "sessions": sessions,
                "notifications": notifications,
            }
        )

    def patch(self, request, pk):
        store = get_object_or_404(
            MerchantStore.objects.select_related("merchant__user"), pk=pk
        )
        merchant_profile = store.merchant
        owner = merchant_profile.user

        serializer = AdminMerchantStoreWriteSerializer(
            instance=store, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        before = {
            "name_ar": store.name_ar,
            "store_type": store.store_type,
            "is_active": store.is_active,
            "is_featured": store.is_featured,
            "is_accepting_orders": store.is_accepting_orders,
            "owner_phone": owner.phone,
            "owner_is_active": owner.is_active,
            "merchant_status": merchant_profile.status,
        }

        with transaction.atomic():
            if "owner_phone" in data:
                new_phone = data["owner_phone"].strip()
                if new_phone and new_phone != owner.phone:
                    if User.objects.filter(phone=new_phone).exclude(id=owner.id).exists():
                        raise ValidationError({"owner_phone": "رقم الهاتف مستخدم لحساب آخر."})
                    owner.phone = new_phone
            if "owner_name" in data:
                owner.full_name = (data.get("owner_name") or "").strip()
            if "owner_email" in data:
                new_email = data.get("owner_email") or None
                if new_email and User.objects.filter(email__iexact=new_email).exclude(id=owner.id).exists():
                    raise ValidationError({"owner_email": "البريد الإلكتروني مستخدم لحساب آخر."})
                owner.email = new_email
            if "owner_is_active" in data:
                owner.is_active = bool(data["owner_is_active"])
                if not owner.is_active:
                    _revoke_user_sessions(owner)
            owner.save()

            if "merchant_status" in data:
                merchant_profile.status = data["merchant_status"]
                if data["merchant_status"] == MerchantProfile.Status.ACTIVE and not merchant_profile.verified_at:
                    merchant_profile.verified_at = timezone.now()
            if "license_ref" in data:
                merchant_profile.license_ref = data.get("license_ref", "")
            if "name_ar" in data and data["name_ar"].strip():
                merchant_profile.business_name = data["name_ar"].strip()
            merchant_profile.save()

            store_fields = ["updated_at"]
            for field_name in (
                "store_type",
                "section_key",
                "name_ar",
                "name_en",
                "description_ar",
                "phone",
                "commission_rate_percent",
                "sales_markup_enabled",
                "sales_markup_percent",
                "is_active",
                "is_featured",
                "is_accepting_orders",
                "admin_notes",
                "suspension_reason",
            ):
                if field_name in data:
                    val = data[field_name]
                    if isinstance(val, str):
                        val = val.strip()
                    setattr(store, field_name, val)
                    store_fields.append(field_name)

            if "is_active" in data and data["is_active"] is True and "suspension_reason" not in data:
                store.suspension_reason = ""
                if "suspension_reason" not in store_fields:
                    store_fields.append("suspension_reason")

            store.save(update_fields=store_fields)

            record_audit_log(
                actor=request.user,
                action="STORE_UPDATED_BY_ADMIN",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                before=before,
                after={
                    "name_ar": store.name_ar,
                    "store_type": store.store_type,
                    "is_active": store.is_active,
                    "is_featured": store.is_featured,
                    "is_accepting_orders": store.is_accepting_orders,
                    "owner_phone": owner.phone,
                    "owner_is_active": owner.is_active,
                    "merchant_status": merchant_profile.status,
                },
                request=request,
            )

        fresh = _build_admin_store_queryset().get(pk=store.pk)
        return api_success(AdminMerchantStoreSerializer(fresh).data)

    def delete(self, request, pk):
        store = get_object_or_404(MerchantStore, pk=pk)
        store_name = store.name_ar
        has_orders = Order.objects.filter(branch__store=store).exists()
        has_ledger = WalletLedger.objects.filter(wallet__owner_store=store).exists()

        if has_orders or has_ledger:
            store.is_active = False
            store.is_accepting_orders = False
            store.suspension_reason = "مؤرشف إدارياً لوجود سجل طلبات أو قيود مالية مرتبطة بالمتجر"
            store.save(update_fields=["is_active", "is_accepting_orders", "suspension_reason", "updated_at"])
            record_audit_log(
                actor=request.user,
                action="STORE_ARCHIVED_BY_ADMIN",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={"mode": "archived", "name_ar": store_name},
                request=request,
            )
            return api_success(
                {
                    "deleted": True,
                    "mode": "archived",
                    "message": f"تم إيقاف وأرشفة «{store_name}» حفاظاً على سجل الطلبات والقيود المالية.",
                }
            )

        store_id_str = str(store.id)
        try:
            store.delete()
        except ProtectedError:
            store.is_active = False
            store.is_accepting_orders = False
            store.suspension_reason = "مؤرشف إدارياً بسبب ارتباطه بسجلات محمية"
            store.save(update_fields=["is_active", "is_accepting_orders", "suspension_reason", "updated_at"])
            return api_success(
                {
                    "deleted": True,
                    "mode": "archived",
                    "message": f"تم إيقاف وأرشفة «{store_name}» لوجود سجلات مرتبطة به.",
                }
            )

        record_audit_log(
            actor=request.user,
            action="STORE_DELETED_BY_ADMIN",
            entity_type="MerchantStore",
            entity_id=store_id_str,
            before={"name_ar": store_name},
            request=request,
        )
        return api_success(
            {
                "deleted": True,
                "mode": "hard_deleted",
                "message": f"تم حذف «{store_name}» وفروعه من المنصة نهائياً.",
            }
        )


class AdminMerchantStoreLogoView(APIView):
    """Upload or remove logo/cover image for a MerchantStore."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore, pk=pk)
        logo_file = request.FILES.get("logo") or request.FILES.get("file")
        cover_file = request.FILES.get("cover")
        if not logo_file and not cover_file:
            raise ValidationError({"logo": "يرجى اختيار صورة الشعار أو الغلاف أولاً."})

        update_fields = ["updated_at"]
        if logo_file:
            if store.logo:
                store.logo.delete(save=False)
            store.logo = logo_file
            update_fields.append("logo")
        if cover_file:
            if store.cover:
                store.cover.delete(save=False)
            store.cover = cover_file
            update_fields.append("cover")
        store.save(update_fields=update_fields)

        record_audit_log(
            actor=request.user,
            action="STORE_MEDIA_UPDATED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after={"has_logo": bool(store.logo), "has_cover": bool(store.cover)},
            request=request,
        )
        fresh = _build_admin_store_queryset().get(pk=store.pk)
        return api_success(AdminMerchantStoreSerializer(fresh).data)

    def delete(self, request, pk):
        store = get_object_or_404(MerchantStore, pk=pk)
        kind = (request.query_params.get("kind") or "logo").strip().lower()
        update_fields = ["updated_at"]
        if kind == "cover":
            if store.cover:
                store.cover.delete(save=False)
                store.cover = None
                update_fields.append("cover")
            if store.cover_url:
                store.cover_url = ""
                update_fields.append("cover_url")
        else:
            if store.logo:
                store.logo.delete(save=False)
                store.logo = None
                update_fields.append("logo")
            if store.logo_url:
                store.logo_url = ""
                update_fields.append("logo_url")
        store.save(update_fields=update_fields)

        fresh = _build_admin_store_queryset().get(pk=store.pk)
        return api_success(AdminMerchantStoreSerializer(fresh).data)


class AdminMerchantToggleAccountView(APIView):
    """Toggle Store activation and/or Owner login account status."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), pk=pk)
        owner = store.merchant.user
        merchant_profile = store.merchant
        scope = str(request.data.get("scope") or "both").strip().lower()
        reason = str(request.data.get("reason") or "").strip()

        target_active = request.data.get("is_active")
        if target_active is None:
            new_active = not store.is_active
        else:
            new_active = bool(target_active)

        with transaction.atomic():
            if scope in {"store", "both"}:
                store.is_active = new_active
                if not new_active:
                    store.is_accepting_orders = False
                    store.suspension_reason = reason or "تم إيقاف المتجر من لوحة الإدارة"
                else:
                    store.is_accepting_orders = True
                    store.suspension_reason = ""
                store.save(
                    update_fields=[
                        "is_active",
                        "is_accepting_orders",
                        "suspension_reason",
                        "updated_at",
                    ]
                )

            if scope in {"account", "both"}:
                owner.is_active = new_active
                owner.save(update_fields=["is_active", "updated_at"])
                merchant_profile.status = (
                    MerchantProfile.Status.ACTIVE
                    if new_active
                    else MerchantProfile.Status.SUSPENDED
                )
                if new_active and not merchant_profile.verified_at:
                    merchant_profile.verified_at = timezone.now()
                merchant_profile.save(update_fields=["status", "verified_at", "updated_at"])
                if not new_active:
                    _revoke_user_sessions(owner)

            record_audit_log(
                actor=request.user,
                action="STORE_ACCOUNT_TOGGLED",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={
                    "scope": scope,
                    "store_is_active": store.is_active,
                    "owner_is_active": owner.is_active,
                    "reason": store.suspension_reason,
                },
                request=request,
            )

        fresh = _build_admin_store_queryset().get(pk=store.pk)
        return api_success(AdminMerchantStoreSerializer(fresh).data)


class AdminMerchantResetPasswordView(APIView):
    """Reset the store owner login password and optionally revoke active sessions."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), pk=pk)
        owner = store.merchant.user
        serializer = AdminMerchantPasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_password = serializer.validated_data["new_password"]
        revoke = serializer.validated_data.get("revoke_sessions", True)

        try:
            validate_password(new_password, user=owner)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": " ".join(exc.messages)})

        revoked_count = 0
        with transaction.atomic():
            owner.set_password(new_password)
            owner.save(update_fields=["password", "updated_at"])
            if revoke:
                revoked_count = _revoke_user_sessions(owner)
            record_audit_log(
                actor=request.user,
                action="MERCHANT_OWNER_PASSWORD_RESET",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={"owner_id": str(owner.id), "revoked_sessions": revoked_count},
                request=request,
            )

        return api_success(
            {
                "updated": True,
                "revoked_sessions": revoked_count,
                "message": f"تم تحديث كلمة مرور مالك «{store.name_ar}» بنجاح.",
            }
        )


class AdminMerchantWalletAdjustView(APIView):
    """Adjust MerchantStore wallet balance atomically via immutable WalletLedger."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), pk=pk)
        serializer = AdminMerchantWalletAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        wallet = get_or_create_wallet(
            wallet_type=Wallet.WalletType.MERCHANT,
            owner_user=store.merchant.user,
            owner_store=store,
        )
        signed_amount = (
            -data["amount_iqd"] if data["entry_type"] == "DEBIT" else data["amount_iqd"]
        )
        raw_idem = str(
            request.headers.get("Idempotency-Key")
            or request.data.get("idempotency_key")
            or ""
        ).strip()
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب للعمليات المالية."})
        idem_key = f"admin-store-adj:{store.id}:{raw_idem[:90]}"
        entry, created = post_ledger_entry(
            wallet_id=wallet.id,
            entry_type=data["entry_type"],
            amount_iqd=signed_amount,
            reference_type="ADMIN_MERCHANT_ADJUSTMENT",
            reference_id=str(store.id),
            idempotency_key=idem_key,
            description=data["description"],
            actor=request.user,
        )
        wallet.refresh_from_db()
        if created:
            record_audit_log(
                actor=request.user,
                action="STORE_WALLET_ADJUSTED",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={
                    "entry_type": data["entry_type"],
                    "amount_iqd": signed_amount,
                    "balance_after": wallet.available_balance_iqd,
                },
                request=request,
            )
        return api_success(
            {
                "wallet_id": str(wallet.id),
                "available_balance_iqd": int(wallet.available_balance_iqd),
                "entry": {
                    "id": str(entry.id),
                    "entry_type": entry.entry_type,
                    "amount_iqd": int(entry.amount_iqd),
                    "balance_after_iqd": int(entry.balance_after_iqd),
                    "description": entry.description,
                    "created_at": entry.created_at,
                },
            }
        )


class AdminMerchantNotifyView(APIView):
    """Send direct admin notification to the store owner."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), pk=pk)
        serializer = AdminMerchantNotifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        notif, _ = send_notification(
            user=store.merchant.user,
            channel=data["channel"],
            event_type="ADMIN_MERCHANT_NOTICE",
            dedup_key=f"admin-store-notif-{store.id}-{uuid.uuid4()}",
            title_ar=data["title_ar"],
            body_ar=data["body_ar"],
        )
        record_audit_log(
            actor=request.user,
            action="STORE_OWNER_NOTIFIED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after={"channel": notif.channel, "title_ar": notif.title_ar},
            request=request,
        )
        return api_success(
            {
                "id": str(notif.id),
                "channel": notif.channel,
                "event_type": notif.event_type,
                "title_ar": notif.title_ar,
                "body_ar": notif.body_ar,
                "status": notif.status,
                "created_at": notif.created_at,
            }
        )


class AdminMerchantRevokeSessionsView(APIView):
    """Revoke all active login sessions for the store owner."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore.objects.select_related("merchant__user"), pk=pk)
        count = _revoke_user_sessions(store.merchant.user)
        record_audit_log(
            actor=request.user,
            action="STORE_OWNER_SESSIONS_REVOKED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after={"revoked_count": count},
            request=request,
        )
        return api_success({"revoked_count": count})


class AdminMerchantStaffCreateView(APIView):
    """Create or attach a staff operator account by phone for a specific MerchantStore."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        store = get_object_or_404(MerchantStore, pk=pk)
        serializer = AdminMerchantStaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        phone = data["phone"].strip()
        full_name = data["full_name"].strip()
        raw_password = (data.get("password") or "").strip()
        branch_id = data.get("branch")
        branch_obj = None
        if branch_id:
            branch_obj = StoreBranch.objects.filter(id=branch_id, store=store).first()
            if branch_obj is None:
                raise ValidationError({"branch": "الفرع المحدد لا يتبع هذا المتجر."})

        if raw_password:
            try:
                validate_password(raw_password)
            except DjangoValidationError as exc:
                raise ValidationError({"password": " ".join(exc.messages)})

        with transaction.atomic():
            from apps.accounts.services import find_user_by_identifier
            from apps.merchants.restaurant_portal_views import _normalize_storage_phone

            user = find_user_by_identifier(phone)
            if user is None:
                user = User.objects.create_user(
                    phone=_normalize_storage_phone(phone),
                    password=raw_password or None,
                    full_name=full_name,
                    is_active=True,
                )
            else:
                if full_name and not user.full_name:
                    user.full_name = full_name
                    user.save(update_fields=["full_name", "updated_at"])
                if raw_password:
                    user.set_password(raw_password)
                    user.save(update_fields=["password", "updated_at"])

            staff_role_obj = ensure_role(RoleCode.MERCHANT_STAFF)
            user.user_roles.get_or_create(role=staff_role_obj)

            try:
                staff, _ = MerchantStaff.objects.update_or_create(
                    store=store,
                    user=user,
                    defaults={
                        "branch": branch_obj,
                        "staff_role": data["staff_role"],
                        "is_active": True,
                    },
                )
            except IntegrityError as exc:
                raise ValidationError({"phone": "تعذر ربط الموظف بالمتجر."}) from exc

            record_audit_log(
                actor=request.user,
                action="MERCHANT_STAFF_ADDED_BY_ADMIN",
                entity_type="MerchantStaff",
                entity_id=str(staff.id),
                after={"store": str(store.id), "phone": user.phone, "staff_role": staff.staff_role},
                request=request,
            )

        return api_success(
            MerchantStaffSerializer(staff).data,
            status_code=status.HTTP_201_CREATED,
        )


class AdminBranchHoursBulkView(APIView):
    """Bulk save 7-day working hours schedule for a StoreBranch."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def put(self, request, branch_id):
        branch = get_object_or_404(StoreBranch, pk=branch_id)
        serializer = AdminBranchHoursBulkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hours_data = serializer.validated_data["hours"]

        with transaction.atomic():
            saved = []
            for item in hours_data:
                hour_obj, _ = StoreHour.objects.update_or_create(
                    branch=branch,
                    day_of_week=item["day_of_week"],
                    defaults={
                        "open_time": item["open_time"],
                        "close_time": item["close_time"],
                        "is_closed": item["is_closed"],
                    },
                )
                saved.append(hour_obj)
            record_audit_log(
                actor=request.user,
                action="BRANCH_HOURS_UPDATED",
                entity_type="StoreBranch",
                entity_id=str(branch.id),
                after={"days_updated": len(saved)},
                request=request,
            )

        all_hours = StoreHour.objects.filter(branch=branch).order_by("day_of_week")
        return api_success(StoreHourSerializer(all_hours, many=True).data)
