"""URL routes for Catalog and Inventory."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.catalog.views import (
    CategoryViewSet,
    InventoryViewSet,
    ProductImageViewSet,
    ProductOptionViewSet,
    ProductVariantViewSet,
    ProductViewSet,
    StoreProductsExportView,
    StoreProductsImportView,
)

router = DefaultRouter()
router.register("categories", CategoryViewSet, basename="category")
router.register("products", ProductViewSet, basename="product")
router.register("variants", ProductVariantViewSet, basename="product-variant")
router.register("options", ProductOptionViewSet, basename="product-option")
router.register("images", ProductImageViewSet, basename="product-image")
router.register("inventory", InventoryViewSet, basename="inventory")

urlpatterns = [
    path("", include(router.urls)),
    path(
        "stores/<uuid:store_id>/products/export/",
        StoreProductsExportView.as_view(),
        name="store-products-export",
    ),
    path(
        "stores/<uuid:store_id>/products/import/",
        StoreProductsImportView.as_view(),
        name="store-products-import",
    ),
]
