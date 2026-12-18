"""Dedicated Restaurant Partner Portal APIs (Login, Dashboard, Menu CRUD, Slideshow, Orders & Settings).

100% database-backed and synced live with Admin Dashboard (MerchantsPage) and the Customer App.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
import os
import re
import urllib.parse
import urllib.request
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RoleCode, User
from apps.accounts.services import (
    ensure_role,
    find_user_by_identifier,
    get_client_ip,
    issue_session_tokens,
    record_audit_log,
)
from apps.catalog.models import Category, Product, ProductImage
from apps.common.responses import api_success
from apps.merchants.models import City, District, MerchantStaff, MerchantStore, StoreBranch
from apps.notifications.advanced_views import trigger_auto_notification
from apps.orders.models import Order
from apps.support.models import SystemSetting

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _get_user_restaurants(user: User):
    """Return queryset of RESTAURANT stores managed by this owner, branch manager, or superadmin."""
    qs = MerchantStore.objects.filter(store_type=MerchantStore.StoreType.RESTAURANT).select_related("merchant__user")
    if user.is_superuser or getattr(user, "is_platform_admin", False):
        return qs.order_by("-created_at")
    return (
        qs.filter(
            Q(merchant__user=user)
            | Q(staff_members__user=user, staff_members__is_active=True)
        )
        .distinct()
        .order_by("-created_at")
    )


def _resolve_store(request) -> MerchantStore:
    store_id = request.query_params.get("store_id") or (
        request.data.get("store_id") if isinstance(request.data, dict) else None
    )
    qs = _get_user_restaurants(request.user)
    if store_id:
        st = qs.filter(id=store_id).first()
        if not st:
            raise PermissionDenied("لا تملك صلاحية الوصول إلى هذا المطعم.")
        return st
    st = qs.first()
    if not st:
        raise PermissionDenied("لا يوجد مطعم مرتبط بهذا الحساب. يرجى التواصل مع إدارة المنصة.")
    return st


def _resolve_portal_context(request) -> tuple[MerchantStore, StoreBranch | None, bool]:
    """Return (store, assigned_branch, is_branch_manager).

    - Store owners & platform admins get (store, None, False) with full access to all branches.
    - Branch staff bound to a specific branch get (store, staff.branch, True) with branch-scoped access.
    """
    store = _resolve_store(request)
    user = request.user
    is_owner_or_admin = (
        user.is_superuser
        or getattr(user, "is_platform_admin", False)
        or (store.merchant and store.merchant.user_id == user.id)
    )
    if is_owner_or_admin:
        return store, None, False

    staff = (
        MerchantStaff.objects.select_related("branch", "branch__city", "branch__district")
        .filter(store=store, user=user, is_active=True)
        .first()
    )
    if not staff:
        raise PermissionDenied("لا تملك صلاحية الوصول إلى هذا المطعم.")
    if staff.branch_id:
        return store, staff.branch, True
    return store, None, False


def _require_owner(request) -> MerchantStore:
    store, _branch, is_branch_manager = _resolve_portal_context(request)
    if is_branch_manager:
        raise PermissionDenied("هذه الصلاحية مخصصة لمالك المطعم الرئيسي فقط.")
    return store


def _normalize_storage_phone(raw: str) -> str:
    """Normalize Iraqi 07xxxxxxxxx to +9647xxxxxxxxx while preserving other valid phone formats."""
    cleaned = re.sub(r"[\s\-().]+", "", (raw or "").strip())
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 11 and digits.startswith("07"):
        return f"+964{digits[1:]}"
    if len(digits) == 13 and digits.startswith("9647"):
        return f"+{digits}"
    if len(digits) == 15 and digits.startswith("009647"):
        return f"+964{digits[5:]}"
    return cleaned


def _serialize_branch(br: StoreBranch, *, orders_count: int = 0) -> dict:
    mgr = (
        MerchantStaff.objects.select_related("user")
        .filter(branch=br, is_active=True)
        .order_by("-created_at")
        .first()
    ) or (
        MerchantStaff.objects.select_related("user")
        .filter(branch=br)
        .order_by("-created_at")
        .first()
    )
    return {
        "id": str(br.id),
        "store_id": str(br.store_id),
        "name": br.name,
        "address_text": br.address_text or "",
        "city_id": str(br.city_id) if br.city_id else "",
        "city_name": br.city.name_ar if br.city else "",
        "district_id": str(br.district_id) if br.district_id else "",
        "district_name": br.district.name_ar if br.district else "",
        "lat": float(br.lat),
        "lng": float(br.lng),
        "prep_time_minutes": int(br.prep_time_minutes or 20),
        "min_order_iqd": int(br.min_order_iqd or 0),
        "delivery_fee_iqd": int(br.delivery_fee_iqd or 0),
        "is_paused": bool(br.is_paused),
        "orders_count": int(orders_count),
        "manager": (
            {
                "staff_id": str(mgr.id),
                "user_id": str(mgr.user_id),
                "full_name": mgr.user.full_name or "",
                "phone": "" if (mgr.user.phone or "").startswith("email:") else (mgr.user.phone or ""),
                "email": mgr.user.email or "",
                "is_active": bool(mgr.is_active and mgr.user.is_active),
            }
            if mgr and mgr.user
            else None
        ),
    }


def _upsert_branch_manager(
    store: MerchantStore,
    branch: StoreBranch,
    *,
    manager_name: str = "",
    manager_identifier: str = "",
    manager_password: str = "",
    manager_active: bool = True,
) -> MerchantStaff | None:
    ident = (manager_identifier or "").strip()
    pwd = (manager_password or "").strip()
    name = (manager_name or "").strip()

    if not ident and not pwd:
        return None

    existing_staff = (
        MerchantStaff.objects.select_related("user")
        .filter(store=store, branch=branch)
        .order_by("-created_at")
        .first()
    )

    if not ident and existing_staff:
        user = existing_staff.user
        if pwd:
            if len(pwd) < 6:
                raise ValidationError({"manager_password": "كلمة المرور يجب أن تكون 6 أحرف على الأقل."})
            user.set_password(pwd)
            user.save(update_fields=["password", "updated_at"])
        if name:
            user.full_name = name
            user.save(update_fields=["full_name", "updated_at"])
        existing_staff.is_active = manager_active
        existing_staff.save(update_fields=["is_active", "updated_at"])
        return existing_staff

    if not ident:
        raise ValidationError({"manager_identifier": "يرجى إدخال رقم الهاتف أو البريد الإلكتروني لحساب الفرع."})

    is_email = "@" in ident
    user = find_user_by_identifier(ident)

    if user and store.merchant and user.id == store.merchant.user_id:
        raise ValidationError(
            {"manager_identifier": "لا يمكن استخدام حساب المالك الرئيسي كحساب فرع منفصل. استخدم رقماً أو بريداً آخر."}
        )

    if user is None:
        if len(pwd) < 6:
            raise ValidationError({"manager_password": "يرجى إدخال كلمة مرور (6 أحرف على الأقل) لحساب الفرع الجديد."})
        phone_val = f"email:{ident.lower()}" if is_email else _normalize_storage_phone(ident)
        email_val = ident.lower() if is_email else None
        user = User.objects.create_user(
            phone=phone_val,
            email=email_val,
            password=pwd,
            full_name=name or f"مدير {branch.name}",
            is_active=True,
        )
    else:
        update_u = []
        if name and user.full_name != name:
            user.full_name = name
            update_u.append("full_name")
        if is_email and not user.email:
            user.email = ident.lower()
            update_u.append("email")
        if pwd:
            if len(pwd) < 6:
                raise ValidationError({"manager_password": "كلمة المرور يجب أن تكون 6 أحرف على الأقل."})
            user.set_password(pwd)
            update_u.append("password")
        if not user.is_active and manager_active:
            user.is_active = True
            update_u.append("is_active")
        if update_u:
            update_u.append("updated_at")
            user.save(update_fields=update_u)

    staff_role_obj = ensure_role(RoleCode.MERCHANT_STAFF)
    user.user_roles.get_or_create(role=staff_role_obj)

    try:
        staff, _ = MerchantStaff.objects.update_or_create(
            store=store,
            user=user,
            defaults={
                "branch": branch,
                "staff_role": MerchantStaff.StaffRole.MANAGER,
                "is_active": manager_active,
            },
        )
    except IntegrityError as exc:
        raise ValidationError({"manager_identifier": "تعذر ربط هذا الحساب بالفرع."}) from exc

    return staff


def _slides_key(store: MerchantStore) -> str:
    return f"restaurant_slides_{store.id}"


def _get_store_slides(store: MerchantStore) -> list[dict]:
    setting = SystemSetting.objects.filter(key=_slides_key(store)).first()
    if setting and isinstance(setting.value_json, list):
        return setting.value_json
    return []


def _serialize_store(st: MerchantStore, request) -> dict:
    logo = st.logo_url or (request.build_absolute_uri(st.logo.url) if st.logo else "")
    cover = st.cover_url or (request.build_absolute_uri(st.cover.url) if st.cover else "")
    first_branch = st.branches.select_related("city").first()
    city_name = first_branch.city.name_ar if (first_branch and first_branch.city) else "بغداد"
    return {
        "id": str(st.id),
        "name_ar": st.name_ar,
        "name_en": st.name_en or "",
        "description_ar": st.description_ar or "",
        "phone": st.phone or "",
        "store_type": st.store_type,
        "logo_url": logo,
        "cover_url": cover,
        "is_active": bool(st.is_active),
        "is_featured": bool(st.is_featured),
        "is_accepting_orders": bool(st.is_accepting_orders),
        "rating_avg": float(st.rating_avg or 0),
        "commission_rate_percent": float(st.commission_rate_percent) if st.commission_rate_percent is not None else None,
        "city": city_name,
        "owner_name": st.merchant.user.full_name if st.merchant and st.merchant.user else "",
        "owner_phone": st.merchant.user.phone if st.merchant and st.merchant.user else "",
        "owner_email": st.merchant.user.email or "" if st.merchant and st.merchant.user else "",
    }


def _serialize_product(p: Product) -> dict:
    first_img = p.images.first()
    return {
        "id": str(p.id),
        "category_id": str(p.category_id),
        "category_name_ar": p.category.name_ar if p.category else "عام",
        "name_ar": p.name_ar,
        "name_en": p.name_en or "",
        "description_ar": p.description_ar or "",
        "base_price_iqd": int(p.base_price_iqd or 0),
        "sale_price_iqd": int(p.sale_price_iqd) if p.sale_price_iqd is not None else None,
        "is_available": bool(p.is_available),
        "sort_order": int(p.sort_order or 0),
        "image_url": first_img.image_url if first_img else "",
    }


class RestaurantPortalLoginView(APIView):
    """Dedicated Restaurant Partner login by phone or email + password."""

    permission_classes = [AllowAny]

    def post(self, request):
        identifier = str(request.data.get("identifier") or request.data.get("phone") or request.data.get("email") or "").strip()
        password = str(request.data.get("password", "")).strip()

        if not identifier or not password:
            raise ValidationError({"detail": "يرجى إدخال رقم الهاتف أو البريد الإلكتروني وكلمة المرور."})

        user = find_user_by_identifier(identifier)
        if not user or not user.check_password(password):
            raise AuthenticationFailed("بيانات الدخول غير صحيحة. يرجى التأكد من الرقم/البريد وكلمة المرور.")
        if not user.is_active:
            raise AuthenticationFailed("هذا الحساب موقوف حالياً. يرجى التواصل مع إدارة المنصة.")

        restaurants = list(_get_user_restaurants(user))
        if not restaurants:
            raise PermissionDenied("هذا الحساب غير مرتبط بأي مطعم مسجّل في المنصة.")

        tokens = issue_session_tokens(
            user,
            device_id="",
            device_platform="restaurant-portal",
            ip_address=get_client_ip(request),
        )
        primary = restaurants[0]
        is_owner_or_admin = (
            user.is_superuser
            or getattr(user, "is_platform_admin", False)
            or (primary.merchant and primary.merchant.user_id == user.id)
        )
        assigned_branch = None
        if not is_owner_or_admin:
            staff = (
                MerchantStaff.objects.select_related("branch", "branch__city", "branch__district")
                .filter(store=primary, user=user, is_active=True)
                .first()
            )
            if staff and staff.branch_id:
                assigned_branch = staff.branch

        return api_success(
            {
                "tokens": tokens,
                "portal_role": "branch_manager" if assigned_branch else "owner",
                "branch": _serialize_branch(assigned_branch) if assigned_branch else None,
                "user": {
                    "id": str(user.id),
                    "full_name": user.full_name or "",
                    "phone": "" if (user.phone or "").startswith("email:") else (user.phone or ""),
                    "email": user.email or "",
                },
                "store": _serialize_store(primary, request),
                "stores": [_serialize_store(s, request) for s in restaurants],
            }
        )


class RestaurantPortalDashboardView(APIView):
    """Complete live restaurant dashboard payload: store info, branches, KPIs, categories, products, slides & orders."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        store, assigned_branch, is_branch_manager = _resolve_portal_context(request)
        all_stores = list(_get_user_restaurants(request.user))

        branches_qs = (
            StoreBranch.objects.filter(store=store)
            .select_related("city", "district")
            .annotate(orders_total=Count("orders"))
            .order_by("created_at")
        )
        if is_branch_manager and assigned_branch:
            branches_qs = branches_qs.filter(id=assigned_branch.id)
        branches_list = list(branches_qs)

        categories = list(
            Category.objects.filter(store=store).order_by("sort_order", "name_ar")
        )
        products = list(
            Product.objects.filter(store=store)
            .select_related("category")
            .prefetch_related("images")
            .order_by("sort_order", "-created_at")
        )
        slides = _get_store_slides(store)

        branch_filter_id = (
            str(assigned_branch.id)
            if (is_branch_manager and assigned_branch)
            else str(request.query_params.get("branch_id") or "").strip()
        )
        orders_qs = Order.objects.filter(branch__store=store).select_related("customer", "branch").order_by("-created_at")
        if branch_filter_id:
            orders_qs = orders_qs.filter(branch_id=branch_filter_id)

        today_start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
        total_orders = orders_qs.count()
        pending_orders = orders_qs.filter(
            status__in=[
                Order.Status.PENDING_MERCHANT,
                Order.Status.MERCHANT_ACCEPTED,
                Order.Status.PREPARING,
            ]
        ).count()
        total_revenue = int(
            orders_qs.exclude(status=Order.Status.CANCELLED).aggregate(s=Sum("total_iqd"))["s"] or 0
        )
        today_revenue = int(
            orders_qs.filter(created_at__gte=today_start)
            .exclude(status=Order.Status.CANCELLED)
            .aggregate(s=Sum("total_iqd"))["s"]
            or 0
        )

        recent_orders = []
        for o in orders_qs[:40]:
            recent_orders.append(
                {
                    "id": str(o.id),
                    "order_number": getattr(o, "order_number", str(o.id)[:8].upper()),
                    "branch_id": str(o.branch_id) if o.branch_id else "",
                    "branch_name": o.branch.name if o.branch else "",
                    "status": o.status,
                    "total_iqd": int(getattr(o, "total_iqd", 0) or 0),
                    "payment_method": getattr(o, "payment_method", "CASH"),
                    "customer_name": o.customer.full_name if o.customer else "عميل",
                    "customer_phone": (
                        ""
                        if (not o.customer or not o.customer.phone or o.customer.phone.startswith("email:"))
                        else o.customer.phone
                    ),
                    "created_at": o.created_at.isoformat() if o.created_at else None,
                    "items_count": o.items.count() if hasattr(o, "items") else 0,
                }
            )

        cities = list(City.objects.filter(is_active=True).order_by("name_ar").values("id", "name_ar", "name_en"))
        districts = list(
            District.objects.filter(is_active=True).order_by("name_ar").values("id", "city_id", "name_ar", "name_en")
        )

        return api_success(
            {
                "portal_role": "branch_manager" if is_branch_manager else "owner",
                "assigned_branch": _serialize_branch(assigned_branch) if (is_branch_manager and assigned_branch) else None,
                "store": _serialize_store(store, request),
                "stores": [_serialize_store(s, request) for s in all_stores],
                "branches": [
                    _serialize_branch(br, orders_count=getattr(br, "orders_total", 0))
                    for br in branches_list
                ],
                "cities": [
                    {"id": str(c["id"]), "name_ar": c["name_ar"], "name_en": c["name_en"] or ""}
                    for c in cities
                ],
                "districts": [
                    {
                        "id": str(d["id"]),
                        "city_id": str(d["city_id"]),
                        "name_ar": d["name_ar"],
                        "name_en": d["name_en"] or "",
                    }
                    for d in districts
                ],
                "stats": {
                    "total_products": len(products),
                    "available_products": sum(1 for p in products if p.is_available),
                    "total_categories": len(categories),
                    "total_slides": len(slides),
                    "active_slides": sum(1 for s in slides if s.get("active", True)),
                    "total_branches": len(branches_list),
                    "active_branches": sum(1 for br in branches_list if not br.is_paused),
                    "total_orders": total_orders,
                    "pending_orders": pending_orders,
                    "today_revenue_iqd": today_revenue,
                    "total_revenue_iqd": total_revenue,
                },
                "categories": [
                    {
                        "id": str(c.id),
                        "name_ar": c.name_ar,
                        "name_en": c.name_en or "",
                        "sort_order": int(c.sort_order or 0),
                        "is_active": bool(c.is_active),
                        "products_count": sum(1 for p in products if p.category_id == c.id),
                    }
                    for c in categories
                ],
                "products": [_serialize_product(p) for p in products],
                "slides": slides,
                "recent_orders": recent_orders,
            }
        )


class RestaurantPortalStoreUpdateView(APIView):
    """Update restaurant profile, cover/logo URLs, phone, description & open/closed status."""

    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def patch(self, request):
        store = _require_owner(request)
        data = request.data
        update_fields = []

        for field in ("name_ar", "name_en", "description_ar", "phone", "logo_url", "cover_url"):
            if field in data:
                setattr(store, field, str(data.get(field) or "").strip())
                update_fields.append(field)

        if "is_accepting_orders" in data:
            val = data.get("is_accepting_orders")
            store.is_accepting_orders = val in (True, "true", "True", "1", 1)
            update_fields.append("is_accepting_orders")

        if update_fields:
            update_fields.append("updated_at")
            store.save(update_fields=update_fields)
            record_audit_log(
                actor=request.user,
                action="RESTAURANT_PORTAL_STORE_UPDATED",
                entity_type="MerchantStore",
                entity_id=str(store.id),
                after={"fields": update_fields},
                request=request,
            )

        return api_success({"store": _serialize_store(store, request)})


class RestaurantPortalMediaUploadView(APIView):
    """Upload real product, slideshow, logo, or cover images for this restaurant."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        store = _resolve_store(request)
        file_obj = request.FILES.get("file") or request.FILES.get("image")
        if not file_obj:
            raise ValidationError({"file": "يرجى اختيار صورة للرفع."})
        if file_obj.size > MAX_IMAGE_BYTES:
            raise ValidationError({"file": "حجم الصورة يتجاوز 5 ميجابايت."})

        _, ext = os.path.splitext(file_obj.name or "")
        ext = ext.lower() if ext else ".jpg"
        if ext not in ALLOWED_IMAGE_EXTS:
            raise ValidationError({"file": "صيغة الملف غير مدعومة (JPG, PNG, WEBP, GIF)."})

        filename = f"restaurant_portal/{store.id}/{uuid.uuid4().hex}{ext}"
        saved_path = default_storage.save(filename, file_obj)
        media_url = f"{settings.MEDIA_URL.rstrip('/')}/{saved_path.lstrip('/')}"
        return api_success({"url": request.build_absolute_uri(media_url), "path": saved_path})


class RestaurantPortalCategoryListCreateView(APIView):
    """Create a new menu category for this restaurant."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        store = _require_owner(request)
        name_ar = str(request.data.get("name_ar", "")).strip()
        if not name_ar:
            raise ValidationError({"name_ar": "يرجى إدخال اسم القسم بالعربية."})
        cat = Category.objects.create(
            store=store,
            name_ar=name_ar,
            name_en=str(request.data.get("name_en", "")).strip(),
            sort_order=int(request.data.get("sort_order") or 0),
            is_active=True,
        )
        return api_success(
            {
                "id": str(cat.id),
                "name_ar": cat.name_ar,
                "name_en": cat.name_en,
                "sort_order": cat.sort_order,
                "is_active": cat.is_active,
                "products_count": 0,
            }
        )


class RestaurantPortalCategoryDeleteView(APIView):
    """Delete an empty menu category for this restaurant."""

    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        store = _resolve_store(request)
        cat = Category.objects.filter(id=pk, store=store).first()
        if not cat:
            raise ValidationError({"detail": "القسم غير موجود."})
        if Product.objects.filter(category=cat).exists():
            raise ValidationError({"detail": "لا يمكن حذف القسم لأنه يحتوي على منتجات. قم بنقل المنتجات أو حذفها أولاً."})
        cat.delete()
        return api_success({"deleted": True})


class RestaurantPortalProductCreateView(APIView):
    """Create a real menu product (with optional primary image) synced to Admin & Customer App."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        store = _require_owner(request)
        name_ar = str(request.data.get("name_ar", "")).strip()
        if not name_ar:
            raise ValidationError({"name_ar": "يرجى إدخال اسم الوجبة أو المنتج."})

        base_price = int(request.data.get("base_price_iqd") or 0)
        if base_price < 0:
            raise ValidationError({"base_price_iqd": "السعر لا يمكن أن يكون سالباً."})

        sale_raw = request.data.get("sale_price_iqd")
        sale_price = int(sale_raw) if (sale_raw not in (None, "", 0, "0")) else None

        cat_id = request.data.get("category_id")
        category = Category.objects.filter(id=cat_id, store=store).first() if cat_id else None
        if not category:
            category, _ = Category.objects.get_or_create(
                store=store,
                name_ar="القائمة الرئيسية",
                defaults={"name_en": "Main Menu", "sort_order": 0},
            )

        with transaction.atomic():
            product = Product.objects.create(
                store=store,
                category=category,
                name_ar=name_ar,
                name_en=str(request.data.get("name_en", "")).strip(),
                description_ar=str(request.data.get("description_ar", "")).strip(),
                base_price_iqd=base_price,
                sale_price_iqd=sale_price,
                is_available=bool(request.data.get("is_available", True)),
                sort_order=int(request.data.get("sort_order") or 0),
            )
            img_url = str(request.data.get("image_url", "")).strip()
            if img_url:
                ProductImage.objects.create(product=product, image_url=img_url, is_primary=True, sort_order=0)

        return api_success({"product": _serialize_product(product)})


class RestaurantPortalProductDetailView(APIView):
    """Update or delete a restaurant product."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        store = _resolve_store(request)
        product = Product.objects.filter(id=pk, store=store).select_related("category").first()
        if not product:
            raise ValidationError({"detail": "المنتج غير موجود."})

        data = request.data
        with transaction.atomic():
            if "name_ar" in data:
                product.name_ar = str(data.get("name_ar") or "").strip() or product.name_ar
            if "name_en" in data:
                product.name_en = str(data.get("name_en") or "").strip()
            if "description_ar" in data:
                product.description_ar = str(data.get("description_ar") or "").strip()
            if "base_price_iqd" in data:
                product.base_price_iqd = max(0, int(data.get("base_price_iqd") or 0))
            if "sale_price_iqd" in data:
                raw = data.get("sale_price_iqd")
                product.sale_price_iqd = int(raw) if raw not in (None, "", 0, "0") else None
            if "is_available" in data:
                product.is_available = bool(data.get("is_available"))
            if "sort_order" in data:
                product.sort_order = int(data.get("sort_order") or 0)
            if "category_id" in data and data.get("category_id"):
                cat = Category.objects.filter(id=data.get("category_id"), store=store).first()
                if cat:
                    product.category = cat
            product.save()

            if "image_url" in data:
                img_url = str(data.get("image_url") or "").strip()
                product.images.all().delete()
                if img_url:
                    ProductImage.objects.create(product=product, image_url=img_url, is_primary=True, sort_order=0)

        product.refresh_from_db()
        return api_success({"product": _serialize_product(product)})

    def delete(self, request, pk):
        store = _require_owner(request)
        product = Product.objects.filter(id=pk, store=store).first()
        if not product:
            raise ValidationError({"detail": "المنتج غير موجود."})
        product.delete()
        return api_success({"deleted": True})


class RestaurantPortalSlidesView(APIView):
    """Save restaurant-specific promotional slideshow banners."""

    permission_classes = [IsAuthenticated]

    def put(self, request):
        store = _require_owner(request)
        slides = request.data.get("slides")
        if not isinstance(slides, list):
            raise ValidationError({"slides": "Expected a list of slideshow items."})

        setting, _ = SystemSetting.objects.get_or_create(
            key=_slides_key(store),
            defaults={
                "value_json": slides,
                "is_public": True,
                "description": f"Promotional slideshow banners for restaurant {store.name_ar}",
            },
        )
        setting.value_json = slides
        setting.is_public = True
        setting.save(update_fields=["value_json", "is_public", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="RESTAURANT_PORTAL_SLIDES_UPDATED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after={"slides_count": len(slides)},
            request=request,
        )
        return api_success({"slides": slides})


class RestaurantPortalOrderStatusView(APIView):
    """Allow restaurant owner or assigned branch manager to accept/prepare/complete incoming orders."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        from rest_framework.exceptions import PermissionDenied
        from apps.accounts.services import record_audit_log
        from apps.notifications.fcm_service import send_role_push
        from apps.notifications.models import DeviceToken
        from apps.orders.models import OrderStatusHistory

        store, assigned_branch, is_branch_manager = _resolve_portal_context(request)
        order_any = Order.objects.select_related("branch__store", "customer").filter(id=pk).first()
        if not order_any:
            raise ValidationError({"detail": "الطلب غير موجود."})
        if not order_any.branch_id or order_any.branch.store_id != store.id:
            raise PermissionDenied("لا تملك صلاحية الوصول إلى طلبات متجر آخر.")
        if is_branch_manager and assigned_branch and order_any.branch_id != assigned_branch.id:
            raise PermissionDenied("لا تملك صلاحية الوصول إلى طلبات فرع آخر.")
        order = order_any

        allowed_keys = {"status", "prep_time_minutes", "reason", "note"}
        extra_keys = set(request.data.keys()) - allowed_keys if isinstance(request.data, dict) else set()
        if extra_keys:
            raise ValidationError({"detail": f"حقول غير مسموحة في الطلب: {', '.join(sorted(extra_keys))}"})

        new_status = str(request.data.get("status", "")).strip().upper()
        allowed = {
            Order.Status.MERCHANT_ACCEPTED,
            Order.Status.PREPARING,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.CANCELLED,
        }
        if new_status not in allowed:
            raise ValidationError({"status": "الحالة المختارة غير صالحة."})

        reason = str(request.data.get("reason") or request.data.get("note") or "").strip()
        if new_status == Order.Status.CANCELLED and not reason:
            raise ValidationError({"reason": "يرجى إدخال سبب رفض الطلب."})

        prep_time_minutes = request.data.get("prep_time_minutes")
        if new_status == Order.Status.MERCHANT_ACCEPTED and prep_time_minutes not in (None, ""):
            try:
                prep_val = int(prep_time_minutes)
            except (TypeError, ValueError) as exc:
                raise ValidationError({"prep_time_minutes": "وقت التحضير يجب أن يكون رقماً صحيحاً."}) from exc
            if prep_val < 5 or prep_val > 180:
                raise ValidationError({"prep_time_minutes": "وقت التحضير يجب أن يكون بين 5 و180 دقيقة."})
        else:
            prep_val = None

        # Idempotent retry guard: if already in target status, do not duplicate history/audit
        if order.status == new_status:
            return api_success(
                {
                    "id": str(order.id),
                    "order_number": order.order_number,
                    "status": order.status,
                    "prep_time_minutes": (order.pricing_rule_snapshot or {}).get("prep_time_minutes"),
                    "idempotent_replay": True,
                }
            )

        from_status = order.status
        order.status = new_status
        update_fields = ["status", "updated_at"]
        if prep_val is not None:
            snap = dict(order.pricing_rule_snapshot or {})
            snap["prep_time_minutes"] = prep_val
            order.pricing_rule_snapshot = snap
            update_fields.append("pricing_rule_snapshot")
        order.save(update_fields=update_fields)

        note_parts = []
        if prep_val is not None:
            note_parts.append(f"وقت التحضير: {prep_val} دقيقة")
        if reason:
            note_parts.append(reason[:200])
        OrderStatusHistory.objects.create(
            order=order,
            from_status=from_status,
            to_status=new_status,
            actor=request.user,
            actor_role="MERCHANT",
            note=" — ".join(note_parts) or f"تحديث حالة الطلب من المطعم إلى {new_status}",
        )
        record_audit_log(
            actor=request.user,
            action="MERCHANT_ORDER_STATUS_UPDATED",
            entity_type="Order",
            entity_id=str(order.id),
            before={"status": from_status},
            after={"status": new_status, "prep_time_minutes": prep_val, "reason": reason[:200]},
            request=request,
        )

        trigger_map = {
            Order.Status.MERCHANT_ACCEPTED: "order_accepted",
            Order.Status.PREPARING: "order_preparing",
            Order.Status.READY_FOR_PICKUP: "order_ready",
        }
        trigger_key = trigger_map.get(new_status)
        if order.customer:
            if trigger_key:
                try:
                    trigger_auto_notification(
                        trigger_key,
                        order.customer,
                        context={
                            "order_number": str(getattr(order, "order_number", "") or str(order.id)[:8]),
                            "store_name": store.name_ar or store.name_en or "المطعم",
                            "customer_name": order.customer.full_name or "عميل جيبلي",
                        },
                    )
                except Exception:
                    pass
            try:
                send_role_push(
                    user=order.customer,
                    role=DeviceToken.Role.CUSTOMER,
                    event_type=f"ORDER_{new_status}",
                    title_ar=f"تحديث الطلب #{order.order_number}",
                    body_ar=f"أصبح طلبك من {store.name_ar} في حالة: {order.get_status_display()}",
                    order_id=str(order.id),
                    dedup_key=f"ord-status:{order.id}:{new_status}",
                )
            except Exception:
                pass

        return api_success(
            {
                "id": str(order.id),
                "order_number": order.order_number,
                "status": order.status,
                "prep_time_minutes": (order.pricing_rule_snapshot or {}).get("prep_time_minutes"),
            }
        )


def _parse_coord(raw_val, field_name: str, default_val: str) -> Decimal:
    val = str(raw_val if raw_val not in (None, "") else default_val).strip()
    try:
        dec = Decimal(val)
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError({field_name: "إحداثيات الموقع غير صالحة."}) from exc
    return dec.quantize(Decimal("0.000001"))


def _resolve_or_create_district(city: City, *, district_id: str = "", district_name: str = "") -> District | None:
    d_id = (district_id or "").strip()
    if d_id:
        found = District.objects.filter(id=d_id, city=city).first()
        if found:
            return found
    d_name = (district_name or "").strip()[:100]
    if not d_name:
        return None
    found = District.objects.filter(city=city).filter(
        Q(name_ar__iexact=d_name) | Q(name_en__iexact=d_name)
    ).first()
    if found:
        return found
    try:
        return District.objects.create(city=city, name_ar=d_name, name_en=d_name, is_active=True)
    except IntegrityError:
        return District.objects.filter(city=city).filter(
            Q(name_ar__iexact=d_name) | Q(name_en__iexact=d_name)
        ).first()


class RestaurantPortalBranchListCreateView(APIView):
    """List branches for the restaurant, or create a new branch inheriting the unified menu + optional login."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        store, assigned_branch, is_branch_manager = _resolve_portal_context(request)
        qs = (
            StoreBranch.objects.filter(store=store)
            .select_related("city", "district")
            .annotate(orders_total=Count("orders"))
            .order_by("created_at")
        )
        if is_branch_manager and assigned_branch:
            qs = qs.filter(id=assigned_branch.id)
        return api_success(
            {
                "branches": [
                    _serialize_branch(br, orders_count=getattr(br, "orders_total", 0))
                    for br in qs
                ]
            }
        )

    def post(self, request):
        store = _require_owner(request)
        data = request.data
        name = str(data.get("name") or "").strip()
        if not name:
            raise ValidationError({"name": "يرجى إدخال اسم الفرع (مثلاً: فرع حي الجامعة)."})

        city_id = str(data.get("city_id") or "").strip()
        city = City.objects.filter(id=city_id, is_active=True).first() if city_id else City.objects.filter(is_active=True).first()
        if not city:
            raise ValidationError({"city_id": "يرجى اختيار المدينة / المحافظة."})

        district = _resolve_or_create_district(
            city,
            district_id=str(data.get("district_id") or ""),
            district_name=str(data.get("district_name") or ""),
        )

        address_text = str(data.get("address_text") or "").strip() or name
        lat = _parse_coord(data.get("lat"), "lat", "33.315200")
        lng = _parse_coord(data.get("lng"), "lng", "44.366100")

        prep_time = max(5, int(data.get("prep_time_minutes") or 20))
        min_order = max(0, int(data.get("min_order_iqd") or 0))
        delivery_fee = max(0, int(data.get("delivery_fee_iqd") or 2000))

        manager_name = str(data.get("manager_name") or "").strip()
        manager_identifier = str(data.get("manager_identifier") or "").strip()
        manager_password = str(data.get("manager_password") or "").strip()

        with transaction.atomic():
            branch = StoreBranch.objects.create(
                store=store,
                city=city,
                district=district,
                name=name,
                address_text=address_text,
                lat=lat,
                lng=lng,
                prep_time_minutes=prep_time,
                min_order_iqd=min_order,
                delivery_fee_iqd=delivery_fee,
                is_paused=False,
            )
            if manager_identifier or manager_password:
                _upsert_branch_manager(
                    store,
                    branch,
                    manager_name=manager_name,
                    manager_identifier=manager_identifier,
                    manager_password=manager_password,
                    manager_active=True,
                )
            record_audit_log(
                actor=request.user,
                action="RESTAURANT_PORTAL_BRANCH_CREATED",
                entity_type="StoreBranch",
                entity_id=str(branch.id),
                after={
                    "store": str(store.id),
                    "name": branch.name,
                    "lat": str(branch.lat),
                    "lng": str(branch.lng),
                    "has_manager": bool(manager_identifier),
                },
                request=request,
            )

        branch = StoreBranch.objects.select_related("city", "district").get(id=branch.id)
        return api_success({"branch": _serialize_branch(branch, orders_count=0)}, status_code=201)


class RestaurantPortalBranchDetailView(APIView):
    """Update branch details, map coordinates, pause state, or branch manager login credentials."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        store, assigned_branch, is_branch_manager = _resolve_portal_context(request)
        branch = StoreBranch.objects.select_related("city", "district").filter(id=pk, store=store).first()
        if not branch:
            raise ValidationError({"detail": "الفرع غير موجود."})

        if is_branch_manager:
            if not assigned_branch or branch.id != assigned_branch.id:
                raise PermissionDenied("يمكنك تعديل حالة فرعك المخصّص فقط.")
            data = request.data
            update_fields = []
            if "is_paused" in data:
                branch.is_paused = data.get("is_paused") in (True, "true", "True", "1", 1)
                update_fields.append("is_paused")
            if "prep_time_minutes" in data and data.get("prep_time_minutes") not in (None, ""):
                branch.prep_time_minutes = max(5, int(data.get("prep_time_minutes")))
                update_fields.append("prep_time_minutes")
            if update_fields:
                update_fields.append("updated_at")
                branch.save(update_fields=update_fields)
            orders_cnt = Order.objects.filter(branch=branch).count()
            return api_success({"branch": _serialize_branch(branch, orders_count=orders_cnt)})

        data = request.data
        with transaction.atomic():
            if "name" in data and str(data.get("name") or "").strip():
                branch.name = str(data.get("name")).strip()
            if "address_text" in data:
                branch.address_text = str(data.get("address_text") or "").strip() or branch.name
            if "city_id" in data and data.get("city_id"):
                city = City.objects.filter(id=data.get("city_id"), is_active=True).first()
                if city:
                    branch.city = city
            if "district_name" in data or "district_id" in data:
                branch.district = _resolve_or_create_district(
                    branch.city,
                    district_id=str(data.get("district_id") or ""),
                    district_name=str(data.get("district_name") or ""),
                )
            if "lat" in data and data.get("lat") not in (None, ""):
                branch.lat = _parse_coord(data.get("lat"), "lat", str(branch.lat))
            if "lng" in data and data.get("lng") not in (None, ""):
                branch.lng = _parse_coord(data.get("lng"), "lng", str(branch.lng))
            if "prep_time_minutes" in data and data.get("prep_time_minutes") not in (None, ""):
                branch.prep_time_minutes = max(5, int(data.get("prep_time_minutes")))
            if "min_order_iqd" in data and data.get("min_order_iqd") not in (None, ""):
                branch.min_order_iqd = max(0, int(data.get("min_order_iqd")))
            if "delivery_fee_iqd" in data and data.get("delivery_fee_iqd") not in (None, ""):
                branch.delivery_fee_iqd = max(0, int(data.get("delivery_fee_iqd")))
            if "is_paused" in data:
                branch.is_paused = data.get("is_paused") in (True, "true", "True", "1", 1)
            branch.save()

            manager_identifier = str(data.get("manager_identifier") or "").strip()
            manager_password = str(data.get("manager_password") or "").strip()
            manager_name = str(data.get("manager_name") or "").strip()
            manager_active_raw = data.get("manager_active", True)
            manager_active = manager_active_raw in (True, "true", "True", "1", 1)

            if manager_identifier or manager_password or "manager_active" in data:
                if manager_identifier or manager_password:
                    _upsert_branch_manager(
                        store,
                        branch,
                        manager_name=manager_name,
                        manager_identifier=manager_identifier,
                        manager_password=manager_password,
                        manager_active=manager_active,
                    )
                elif "manager_active" in data:
                    MerchantStaff.objects.filter(store=store, branch=branch).update(is_active=manager_active)

            record_audit_log(
                actor=request.user,
                action="RESTAURANT_PORTAL_BRANCH_UPDATED",
                entity_type="StoreBranch",
                entity_id=str(branch.id),
                after={"name": branch.name, "is_paused": branch.is_paused, "lat": str(branch.lat), "lng": str(branch.lng)},
                request=request,
            )

        branch = StoreBranch.objects.select_related("city", "district").get(id=branch.id)
        orders_cnt = Order.objects.filter(branch=branch).count()
        return api_success({"branch": _serialize_branch(branch, orders_count=orders_cnt)})

    def delete(self, request, pk):
        store = _require_owner(request)
        branch = StoreBranch.objects.filter(id=pk, store=store).first()
        if not branch:
            raise ValidationError({"detail": "الفرع غير موجود."})
        if Order.objects.filter(branch=branch).exists():
            branch.is_paused = True
            branch.save(update_fields=["is_paused", "updated_at"])
            return api_success(
                {
                    "deleted": False,
                    "paused": True,
                    "message": "يحتوي هذا الفرع على طلبات سابقة، لذا تم إيقافه مؤقتاً للحفاظ على السجل المالي.",
                }
            )
        branch.delete()
        return api_success({"deleted": True, "paused": False})


_MAP_LINK_ALLOWED_HOSTS = {
    "maps.app.goo.gl",
    "goo.gl",
    "maps.google.com",
    "www.google.com",
    "google.com",
    "g.co",
    "share.google",
    "maps.apple.com",
    "www.openstreetmap.org",
    "openstreetmap.org",
    "osm.org",
}


def _extract_coords_from_text(text: str) -> tuple[float, float] | None:
    if not text:
        return None
    patterns = [
        r"!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)",
        r"@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)",
        r"[?&](?:q|ll|query|destination|center|sll)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)",
        r"mlat=(-?\d{1,2}\.\d+).*?mlon=(-?\d{1,3}\.\d+)",
        r"#map=\d+/(-?\d{1,2}\.\d+)/(-?\d{1,3}\.\d+)",
        r"/search/(-?\d{1,2}\.\d+),\+?(-?\d{1,3}\.\d+)",
        r"(-?\d{1,2}\.\d{4,})\s*[,،\s]\s*(-?\d{1,3}\.\d{4,})",
    ]
    for pat in patterns:
        m = re.search(pat, text)
        if m:
            lat, lng = float(m.group(1)), float(m.group(2))
            if -90 <= lat <= 90 and -180 <= lng <= 180:
                return round(lat, 6), round(lng, 6)
    return None


class RestaurantPortalResolveMapLinkView(APIView):
    """Resolve Google Maps / short map URLs into exact (lat, lng) coordinates."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_url = str(request.data.get("url") or "").strip()
        if not raw_url:
            raise ValidationError({"url": "يرجى لصق رابط الخريطة."})

        direct = _extract_coords_from_text(raw_url)
        if direct:
            return api_success({"lat": direct[0], "lng": direct[1], "resolved_url": raw_url})

        parsed = urllib.parse.urlparse(raw_url)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in _MAP_LINK_ALLOWED_HOSTS:
            raise ValidationError({"url": "يرجى إدخال رابط خريطة صالح من Google Maps أو OpenStreetMap."})

        try:
            req = urllib.request.Request(
                raw_url,
                headers={"User-Agent": "Mozilla/5.0 (compatible; JEEBLI-Portal/1.0)"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                final_url = resp.geturl() or raw_url
                coords = _extract_coords_from_text(urllib.parse.unquote(final_url))
                if not coords:
                    body_snippet = resp.read(65536).decode("utf-8", errors="ignore")
                    coords = _extract_coords_from_text(body_snippet)
        except Exception as exc:
            raise ValidationError({"url": "تعذر فتح رابط الخريطة المختصر. يرجى نسخ الرابط الكامل أو تحديد الموقع يدوياً."}) from exc

        if not coords:
            raise ValidationError({"url": "لم يتم العثور على إحداثيات داخل هذا الرابط. جرّب نسخ رابط الموقع من Google Maps."})

        return api_success({"lat": coords[0], "lng": coords[1], "resolved_url": final_url})
