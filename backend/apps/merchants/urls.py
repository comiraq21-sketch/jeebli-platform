"""URL routes for regions and merchants."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.merchants.admin_views import (
    AdminBranchHoursBulkView,
    AdminMerchantBulkStatusView,
    AdminMerchantExportView,
    AdminMerchantNotifyView,
    AdminMerchantResetPasswordView,
    AdminMerchantRevokeSessionsView,
    AdminMerchantStaffCreateView,
    AdminMerchantStatsView,
    AdminMerchantStoreDetailView,
    AdminMerchantStoreListCreateView,
    AdminMerchantStoreLogoView,
    AdminMerchantToggleAccountView,
    AdminMerchantWalletAdjustView,
)
from apps.merchants.restaurant_portal_views import (
    RestaurantPortalBranchDetailView,
    RestaurantPortalBranchListCreateView,
    RestaurantPortalCategoryDeleteView,
    RestaurantPortalCategoryListCreateView,
    RestaurantPortalDashboardView,
    RestaurantPortalLoginView,
    RestaurantPortalMediaUploadView,
    RestaurantPortalOrderStatusView,
    RestaurantPortalProductCreateView,
    RestaurantPortalProductDetailView,
    RestaurantPortalResolveMapLinkView,
    RestaurantPortalSlidesView,
    RestaurantPortalStoreUpdateView,
)
from apps.merchants.views import (
    AddressViewSet,
    CityViewSet,
    DistrictViewSet,
    GeofenceViewSet,
    MerchantStaffViewSet,
    MerchantStoreViewSet,
    SavedLocationViewSet,
    ServiceAreaViewSet,
    StoreBranchViewSet,
    StoreHourViewSet,
)

regions_router = DefaultRouter()
regions_router.register("cities", CityViewSet, basename="city")
regions_router.register("districts", DistrictViewSet, basename="district")
regions_router.register("geofences", GeofenceViewSet, basename="geofence")
regions_router.register("addresses", AddressViewSet, basename="address")
regions_router.register("saved-locations", SavedLocationViewSet, basename="saved-location")

merchants_router = DefaultRouter()
merchants_router.register("stores", MerchantStoreViewSet, basename="store")
merchants_router.register("branches", StoreBranchViewSet, basename="branch")
merchants_router.register("hours", StoreHourViewSet, basename="store-hour")
merchants_router.register("service-areas", ServiceAreaViewSet, basename="service-area")
merchants_router.register("staff", MerchantStaffViewSet, basename="merchant-staff")

urlpatterns = [
    path("regions/", include(regions_router.urls)),
    path("merchants/admin/stores/", AdminMerchantStoreListCreateView.as_view(), name="admin-stores-list"),
    path("merchants/admin/stores/stats/", AdminMerchantStatsView.as_view(), name="admin-stores-stats"),
    path("merchants/admin/stores/export/", AdminMerchantExportView.as_view(), name="admin-stores-export"),
    path("merchants/admin/stores/bulk-status/", AdminMerchantBulkStatusView.as_view(), name="admin-stores-bulk-status"),
    path("merchants/admin/stores/<uuid:pk>/", AdminMerchantStoreDetailView.as_view(), name="admin-store-detail"),
    path("merchants/admin/stores/<uuid:pk>/logo/", AdminMerchantStoreLogoView.as_view(), name="admin-store-logo"),
    path("merchants/admin/stores/<uuid:pk>/toggle-active/", AdminMerchantToggleAccountView.as_view(), name="admin-store-toggle-active"),
    path("merchants/admin/stores/<uuid:pk>/reset-password/", AdminMerchantResetPasswordView.as_view(), name="admin-store-reset-password"),
    path("merchants/admin/stores/<uuid:pk>/wallet-adjust/", AdminMerchantWalletAdjustView.as_view(), name="admin-store-wallet-adjust"),
    path("merchants/admin/stores/<uuid:pk>/send-notification/", AdminMerchantNotifyView.as_view(), name="admin-store-notify"),
    path("merchants/admin/stores/<uuid:pk>/revoke-sessions/", AdminMerchantRevokeSessionsView.as_view(), name="admin-store-revoke-sessions"),
    path("merchants/admin/stores/<uuid:pk>/staff/", AdminMerchantStaffCreateView.as_view(), name="admin-store-staff-create"),
    path("merchants/admin/branches/<uuid:branch_id>/hours/", AdminBranchHoursBulkView.as_view(), name="admin-branch-hours-bulk"),
    path("merchants/portal/login/", RestaurantPortalLoginView.as_view(), name="restaurant-portal-login"),
    path("merchants/portal/dashboard/", RestaurantPortalDashboardView.as_view(), name="restaurant-portal-dashboard"),
    path("merchants/portal/store/", RestaurantPortalStoreUpdateView.as_view(), name="restaurant-portal-store"),
    path("merchants/portal/media/", RestaurantPortalMediaUploadView.as_view(), name="restaurant-portal-media"),
    path("merchants/portal/categories/", RestaurantPortalCategoryListCreateView.as_view(), name="restaurant-portal-categories"),
    path("merchants/portal/categories/<uuid:pk>/", RestaurantPortalCategoryDeleteView.as_view(), name="restaurant-portal-category-delete"),
    path("merchants/portal/products/", RestaurantPortalProductCreateView.as_view(), name="restaurant-portal-products"),
    path("merchants/portal/products/<uuid:pk>/", RestaurantPortalProductDetailView.as_view(), name="restaurant-portal-product-detail"),
    path("merchants/portal/slides/", RestaurantPortalSlidesView.as_view(), name="restaurant-portal-slides"),
    path("merchants/portal/orders/<uuid:pk>/status/", RestaurantPortalOrderStatusView.as_view(), name="restaurant-portal-order-status"),
    path("merchants/portal/branches/", RestaurantPortalBranchListCreateView.as_view(), name="restaurant-portal-branches"),
    path("merchants/portal/branches/<uuid:pk>/", RestaurantPortalBranchDetailView.as_view(), name="restaurant-portal-branch-detail"),
    path("merchants/portal/resolve-map-link/", RestaurantPortalResolveMapLinkView.as_view(), name="restaurant-portal-resolve-map-link"),
    path("merchants/", include(merchants_router.urls)),
]
