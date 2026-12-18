"""ViewSets and endpoints for Catalog, Inventory, and CSV/XLSX Import/Export."""

from django.db.models import F
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.services import record_audit_log
from apps.catalog.models import (
    Category,
    Inventory,
    Product,
    ProductImage,
    ProductOption,
    ProductVariant,
    StockMovement,
)
from apps.catalog.serializers import (
    CategorySerializer,
    InventorySerializer,
    ProductImageSerializer,
    ProductImportSerializer,
    ProductOptionSerializer,
    ProductSerializer,
    ProductVariantSerializer,
    StockAdjustSerializer,
    StockMovementSerializer,
)
from apps.catalog.services import adjust_inventory, export_store_products, import_store_products
from apps.common.responses import api_success
from apps.merchants.models import MerchantStaff, MerchantStore
from apps.merchants.permissions import is_platform_admin, is_store_member, user_managed_store_ids

CATALOG_EDITOR_ROLES = {
    MerchantStaff.StaffRole.MANAGER,
    MerchantStaff.StaffRole.CATALOG_EDITOR,
}


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    filterset_fields = ["store", "parent", "is_active"]
    search_fields = ["name_ar", "name_en"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        from apps.support.customer_app_views import is_test_caller

        qs = Category.objects.select_related("store").all()
        if is_platform_admin(self.request.user):
            return qs
        if self.action in {"list", "retrieve"}:
            if not is_test_caller(self.request):
                qs = (
                    qs.filter(is_active=True)
                    .exclude(name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(name_en__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(store__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                )
            return qs
        return qs.filter(store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        store = serializer.validated_data.get("store")
        if store is None:
            if not is_platform_admin(self.request.user):
                raise PermissionDenied("التصنيفات العامة تُنشأ من إدارة المنصة فقط.")
        elif not is_store_member(self.request.user, store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية إضافة تصنيفات لهذا المتجر.")
        serializer.save()

    def perform_update(self, serializer):
        store = serializer.instance.store
        if store is None:
            if not is_platform_admin(self.request.user):
                raise PermissionDenied("لا تملك صلاحية تعديل تصنيف عام.")
        elif not is_store_member(self.request.user, store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل تصنيفات هذا المتجر.")
        serializer.save()


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    filterset_fields = ["store", "category", "is_available"]
    search_fields = ["name_ar", "name_en", "sku", "barcode"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = (
            Product.objects.select_related("store", "category")
            .prefetch_related("images", "variants", "options")
            .all()
        )
        if is_platform_admin(self.request.user):
            return qs
        if self.action in {"list", "retrieve"}:
            from apps.support.customer_app_views import is_test_caller

            public_qs = qs.filter(store__is_active=True)
            if not is_test_caller(self.request):
                public_qs = (
                    public_qs.exclude(name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(name_en__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(store__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(category__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                )
            return public_qs
        return qs.filter(store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        store = serializer.validated_data["store"]
        if not is_store_member(self.request.user, store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية إضافة منتجات لهذا المتجر.")
        product = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="PRODUCT_CREATED",
            entity_type="Product",
            entity_id=str(product.id),
            after={"name_ar": product.name_ar, "base_price_iqd": product.base_price_iqd},
            request=self.request,
        )

    def perform_update(self, serializer):
        product = serializer.instance
        if not is_store_member(self.request.user, product.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل منتجات هذا المتجر.")
        before = {
            "base_price_iqd": product.base_price_iqd,
            "sale_price_iqd": product.sale_price_iqd,
            "is_available": product.is_available,
        }
        updated = serializer.save()
        after = {
            "base_price_iqd": updated.base_price_iqd,
            "sale_price_iqd": updated.sale_price_iqd,
            "is_available": updated.is_available,
        }
        if before != after:
            record_audit_log(
                actor=self.request.user,
                action="PRODUCT_UPDATED",
                entity_type="Product",
                entity_id=str(updated.id),
                before=before,
                after=after,
                request=self.request,
            )

    def perform_destroy(self, instance):
        if not is_store_member(self.request.user, instance.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية حذف منتجات هذا المتجر.")
        instance.delete()


class ProductVariantViewSet(viewsets.ModelViewSet):
    serializer_class = ProductVariantSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["product", "is_available"]

    def get_queryset(self):
        qs = ProductVariant.objects.select_related("product__store").all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(product__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        product = serializer.validated_data["product"]
        if not is_store_member(self.request.user, product.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل متغيرات هذا المنتج.")
        serializer.save()


class ProductOptionViewSet(viewsets.ModelViewSet):
    serializer_class = ProductOptionSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["product", "is_available"]

    def get_queryset(self):
        qs = ProductOption.objects.select_related("product__store").all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(product__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        product = serializer.validated_data["product"]
        if not is_store_member(self.request.user, product.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل خيارات هذا المنتج.")
        serializer.save()


class ProductImageViewSet(viewsets.ModelViewSet):
    serializer_class = ProductImageSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["product"]

    def get_queryset(self):
        qs = ProductImage.objects.select_related("product__store").all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(product__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        product = serializer.validated_data["product"]
        if not is_store_member(self.request.user, product.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل صور هذا المنتج.")
        serializer.save()


class InventoryViewSet(viewsets.ModelViewSet):
    serializer_class = InventorySerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["branch", "product"]

    def get_queryset(self):
        qs = Inventory.objects.select_related("branch__store", "product").all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(branch__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        branch = serializer.validated_data["branch"]
        if not is_store_member(self.request.user, branch.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية إدارة مخزون هذا الفرع.")
        serializer.save()

    @action(detail=True, methods=["post"], url_path="adjust")
    def adjust(self, request, pk=None):
        inventory = self.get_object()
        if not is_store_member(request.user, inventory.branch.store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تعديل مخزون هذا الفرع.")
        serializer = StockAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated, movement = adjust_inventory(
            inventory_id=inventory.id,
            delta=serializer.validated_data["delta"],
            reason=serializer.validated_data["reason"],
            actor=request.user,
            reference_id=serializer.validated_data["reference_id"],
            note=serializer.validated_data["note"],
        )
        return api_success(
            {
                "inventory": InventorySerializer(updated).data,
                "movement": StockMovementSerializer(movement).data,
            }
        )

    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        qs = self.get_queryset().filter(
            track_inventory=True,
            quantity_on_hand__lte=F("low_stock_threshold"),
        )
        branch_id = request.query_params.get("branch")
        if branch_id:
            qs = qs.filter(branch_id=branch_id)
        return api_success(InventorySerializer(qs, many=True).data)


class StoreProductsExportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, store_id):
        store = get_object_or_404(MerchantStore, id=store_id)
        if not is_store_member(request.user, store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية تصدير منتجات هذا المتجر.")
        export_format = request.query_params.get("export_format", "csv").lower()
        payload, content_type, filename = export_store_products(store, export_format=export_format)
        response = HttpResponse(payload, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


class StoreProductsImportView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, store_id):
        store = get_object_or_404(MerchantStore, id=store_id)
        if not is_store_member(request.user, store, allowed_staff_roles=CATALOG_EDITOR_ROLES):
            raise PermissionDenied("لا تملك صلاحية استيراد منتجات لهذا المتجر.")
        serializer = ProductImportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        summary = import_store_products(
            store=store,
            uploaded_file=serializer.validated_data["file"],
            actor=request.user,
            request=request,
        )
        return api_success(summary, status_code=status.HTTP_200_OK)
