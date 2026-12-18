"""URL routes for Support, Complaints, Disputes, Coupons, Promotions, CMS, FAQs, Flags & Settings."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.support.admin_views import (
    AdminSupportExportView,
    AdminSupportSettingsView,
    AdminSupportStatsView,
    PublicHelpContactView,
)
from apps.support.cms_views import (
    AdminCmsConfigView,
    AdminCmsMigrateFromCustomerAppView,
    AdminCmsOverviewView,
    PublicContentBundleView,
)
from apps.support.customer_app_views import (
    AdminCustomerAppConfigView,
    AdminCustomerAppMediaUploadView,
    CustomerMembershipSubscribeView,
    PublicAiAssistantProxyView,
    PublicCustomerAppBootstrapView,
    PublicCustomerLoginView,
    PublicCustomerRegisterView,
)
from apps.support.landing_views import (
    AdminLandingConfigView,
    AdminLandingContactMessageDetailView,
    AdminLandingContactMessagesView,
    AdminLandingMediaUploadView,
    AdminLandingPublishView,
    AdminLandingRollbackView,
    PublicLandingConfigView,
    PublicLandingContactSubmitView,
)
from apps.support.maintenance import (
    AdminMaintenanceView,
    PublicMaintenanceGateView,
    PublicMaintenanceStatusView,
)
from apps.support.rider_app_views import (
    AdminRiderAppConfigView,
    PublicRiderAppConfigView,
)
from apps.support.test_data_views import (
    AdminTestDataPurgeView,
    AdminTestDataSeedView,
    AdminTestDataStatusView,
)
from apps.support.seo_views import (
    AdminPublicPageDetailView,
    AdminPublicPagePublishView,
    AdminPublicPageRollbackView,
    AdminPublicPagesView,
    AdminSeoAuditView,
    AdminSeoConfigView,
    AdminSeoNotFoundLogActionView,
    AdminSeoNotFoundLogsView,
    AdminSeoPublishView,
    AdminSeoRedirectDetailView,
    AdminSeoRedirectsView,
    AdminSeoRollbackView,
    AdminSeoSitemapView,
    PublicPageDetailView,
    PublicPagesListView,
    PublicSeoMetaView,
)
from apps.support.system_settings_views import (
    AdminBackupDeleteView,
    AdminBackupDownloadView,
    AdminBackupsListCreateView,
    AdminConnectionTestView,
    AdminInvoiceLogoUploadView,
    AdminServerStatusView,
    AdminSystemConfigView,
    PublicMobileConfigView,
)
from apps.support.views import (
    AdminMapsConfigView,
    AdminMapsReverseGeocodeView,
    AdminMapsSearchView,
    CMSPageViewSet,
    ComplaintViewSet,
    CouponViewSet,
    DisputeViewSet,
    FAQItemViewSet,
    FeatureFlagViewSet,
    PromotionViewSet,
    SupportTicketViewSet,
    SystemSettingViewSet,
)

router = DefaultRouter()
router.register("tickets", SupportTicketViewSet, basename="support-ticket")
router.register("complaints", ComplaintViewSet, basename="complaint")
router.register("disputes", DisputeViewSet, basename="dispute")
router.register("coupons", CouponViewSet, basename="coupon")
router.register("promotions", PromotionViewSet, basename="promotion")
router.register("cms-pages", CMSPageViewSet, basename="cms-page")
router.register("faqs", FAQItemViewSet, basename="faq-item")
router.register("feature-flags", FeatureFlagViewSet, basename="feature-flag")
router.register("system-settings", SystemSettingViewSet, basename="system-setting")

urlpatterns = [
    path("admin/stats/", AdminSupportStatsView.as_view(), name="admin-support-stats"),
    path("admin/settings/", AdminSupportSettingsView.as_view(), name="admin-support-settings"),
    path("admin/export/", AdminSupportExportView.as_view(), name="admin-support-export"),
    path("help-contact/", PublicHelpContactView.as_view(), name="public-help-contact"),
    path("cms/overview/", AdminCmsOverviewView.as_view(), name="admin-cms-overview"),
    path("cms/config/", AdminCmsConfigView.as_view(), name="admin-cms-config"),
    path("cms/migrate-from-customer-app/", AdminCmsMigrateFromCustomerAppView.as_view(), name="admin-cms-migrate"),
    path("public/content-bundle/", PublicContentBundleView.as_view(), name="public-content-bundle"),
    path("public/landing/", PublicLandingConfigView.as_view(), name="public-landing-config"),
    path("public/landing/contact/", PublicLandingContactSubmitView.as_view(), name="public-landing-contact"),
    path("public/maintenance/", PublicMaintenanceStatusView.as_view(), name="public-maintenance-status"),
    path("public/maintenance/gate/", PublicMaintenanceGateView.as_view(), name="public-maintenance-gate"),
    path("maintenance/admin/", AdminMaintenanceView.as_view(), name="admin-maintenance-config"),
    path("landing/admin/config/", AdminLandingConfigView.as_view(), name="admin-landing-config"),
    path("landing/admin/publish/", AdminLandingPublishView.as_view(), name="admin-landing-publish"),
    path("landing/admin/rollback/", AdminLandingRollbackView.as_view(), name="admin-landing-rollback"),
    path("landing/admin/upload/", AdminLandingMediaUploadView.as_view(), name="admin-landing-upload"),
    path("landing/admin/messages/", AdminLandingContactMessagesView.as_view(), name="admin-landing-messages"),
    path("landing/admin/messages/<uuid:pk>/", AdminLandingContactMessageDetailView.as_view(), name="admin-landing-message-detail"),
    path("public/pages/", PublicPagesListView.as_view(), name="public-pages-list"),
    path("public/pages/<slug:slug>/", PublicPageDetailView.as_view(), name="public-page-detail"),
    path("public/seo/meta/", PublicSeoMetaView.as_view(), name="public-seo-meta"),
    path("pages/admin/", AdminPublicPagesView.as_view(), name="admin-public-pages"),
    path("pages/admin/<uuid:pk>/", AdminPublicPageDetailView.as_view(), name="admin-public-page-detail"),
    path("pages/admin/<uuid:pk>/publish/", AdminPublicPagePublishView.as_view(), name="admin-public-page-publish"),
    path("pages/admin/<uuid:pk>/rollback/", AdminPublicPageRollbackView.as_view(), name="admin-public-page-rollback"),
    path("seo/admin/config/", AdminSeoConfigView.as_view(), name="admin-seo-config"),
    path("seo/admin/publish/", AdminSeoPublishView.as_view(), name="admin-seo-publish"),
    path("seo/admin/rollback/", AdminSeoRollbackView.as_view(), name="admin-seo-rollback"),
    path("seo/admin/audit/", AdminSeoAuditView.as_view(), name="admin-seo-audit"),
    path("seo/admin/sitemap/", AdminSeoSitemapView.as_view(), name="admin-seo-sitemap"),
    path("seo/admin/redirects/", AdminSeoRedirectsView.as_view(), name="admin-seo-redirects"),
    path("seo/admin/redirects/<uuid:pk>/", AdminSeoRedirectDetailView.as_view(), name="admin-seo-redirect-detail"),
    path("seo/admin/not-found-logs/", AdminSeoNotFoundLogsView.as_view(), name="admin-seo-404-logs"),
    path("seo/admin/not-found-logs/<uuid:pk>/", AdminSeoNotFoundLogActionView.as_view(), name="admin-seo-404-action"),
    path("system/config/", AdminSystemConfigView.as_view(), name="admin-system-config"),
    path("system/invoice-logo/", AdminInvoiceLogoUploadView.as_view(), name="admin-invoice-logo"),
    path("system/server-status/", AdminServerStatusView.as_view(), name="admin-server-status"),
    path("system/connection-test/", AdminConnectionTestView.as_view(), name="admin-connection-test"),
    path("system/backups/", AdminBackupsListCreateView.as_view(), name="admin-system-backups"),
    path("system/backups/<str:filename>/download/", AdminBackupDownloadView.as_view(), name="admin-system-backup-download"),
    path("system/backups/<str:filename>/", AdminBackupDeleteView.as_view(), name="admin-system-backup-delete"),
    path("public/mobile-config/", PublicMobileConfigView.as_view(), name="public-mobile-config"),
    path("customer-app-config/", AdminCustomerAppConfigView.as_view(), name="admin-customer-app-config"),
    path("customer-app-media/", AdminCustomerAppMediaUploadView.as_view(), name="admin-customer-app-media"),
    path("public/customer-app-config/", PublicCustomerAppBootstrapView.as_view(), name="public-customer-app-config"),
    path("rider-app/config/", AdminRiderAppConfigView.as_view(), name="admin-rider-app-config"),
    path("public/rider-app-config/", PublicRiderAppConfigView.as_view(), name="public-rider-app-config"),
    path("test-data/status/", AdminTestDataStatusView.as_view(), name="admin-test-data-status"),
    path("test-data/seed/", AdminTestDataSeedView.as_view(), name="admin-test-data-seed"),
    path("test-data/purge/", AdminTestDataPurgeView.as_view(), name="admin-test-data-purge"),
    path("public/customer-register/", PublicCustomerRegisterView.as_view(), name="public-customer-register"),
    path("public/customer-login/", PublicCustomerLoginView.as_view(), name="public-customer-login"),
    path("public/ai-assistant/", PublicAiAssistantProxyView.as_view(), name="public-ai-assistant"),
    path("customer-membership/subscribe/", CustomerMembershipSubscribeView.as_view(), name="customer-membership-subscribe"),
    path("maps-config/", AdminMapsConfigView.as_view(), name="admin-maps-config"),
    path("maps-search/", AdminMapsSearchView.as_view(), name="admin-maps-search"),
    path("maps-reverse/", AdminMapsReverseGeocodeView.as_view(), name="admin-maps-reverse"),
    path("", include(router.urls)),
]
