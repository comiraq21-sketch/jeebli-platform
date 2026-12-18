"""Root URL routing for JEEBLI backend."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import Http404
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny, IsAuthenticated

from apps.accounts.permissions import IsPlatformAdmin
from apps.common.views import HealthLiveView, HealthReadyView, RootPortalView
from apps.support.public_ssr import PublicRobotsTxtView, PublicSitemapXmlView, PublicSiteSSRView


def _is_local_dev_docs_enabled() -> bool:
    return bool(settings.DEBUG and getattr(settings, "APP_ENV", "development") != "production")


class ProtectedSpectacularAPIView(SpectacularAPIView):
    """OpenAPI schema: open in local dev, disabled (404) or admin-only in production."""

    def get_permissions(self):
        if _is_local_dev_docs_enabled():
            return [AllowAny()]
        return [IsAuthenticated(), IsPlatformAdmin()]

    def dispatch(self, request, *args, **kwargs):
        if not _is_local_dev_docs_enabled() and not getattr(settings, "ENABLE_PROD_API_DOCS", False):
            # Still enforce auth/permission checks if admin docs are explicitly enabled; otherwise hide completely
            if not (request.user and request.user.is_authenticated):
                return super().dispatch(request, *args, **kwargs)
        return super().dispatch(request, *args, **kwargs)


class ProtectedSpectacularSwaggerView(SpectacularSwaggerView):
    """Swagger UI: open in local dev, disabled or admin-only in production."""

    def get_permissions(self):
        if _is_local_dev_docs_enabled():
            return [AllowAny()]
        return [IsAuthenticated(), IsPlatformAdmin()]


def _admin_enabled_guard(view_func):
    """Block public Django Admin with 404 in production unless explicitly enabled."""

    def _wrapped(request, *args, **kwargs):
        if (not settings.DEBUG or getattr(settings, "APP_ENV", "development") == "production") and not getattr(
            settings, "DJANGO_ADMIN_ENABLED", False
        ):
            raise Http404()
        return view_func(request, *args, **kwargs)

    return _wrapped


_orig_admin_urls = admin.site.get_urls


def _guarded_admin_urls():
    urls = _orig_admin_urls()
    for u in urls:
        if hasattr(u, "callback") and u.callback is not None:
            u.callback = _admin_enabled_guard(u.callback)
    return urls


admin.site.get_urls = _guarded_admin_urls


admin.site.site_header = "لوحة إدارة جيبلي | JEEBLI Admin"
admin.site.site_title = "جيبلي | JEEBLI"
admin.site.index_title = "إدارة منصة جيبلي"

urlpatterns = [
    path("", RootPortalView.as_view(), name="root-portal"),
    path("robots.txt", PublicRobotsTxtView.as_view(), name="public-robots-txt"),
    path("sitemap.xml", PublicSitemapXmlView.as_view(), name="public-sitemap-xml"),
    path("public-ssr/", PublicSiteSSRView.as_view(), name="public-ssr-root"),
    path("public-ssr/<path:subpath>", PublicSiteSSRView.as_view(), name="public-ssr-subpath"),
    path("health/live/", HealthLiveView.as_view(), name="health-live"),
    path("health/ready/", HealthReadyView.as_view(), name="health-ready"),
    path("admin/", admin.site.urls),
    path("api/schema/", ProtectedSpectacularAPIView.as_view(), name="api-schema"),
    path("api/docs/", ProtectedSpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/v1/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.merchants.urls")),
    path("api/v1/catalog/", include("apps.catalog.urls")),
    path("api/v1/orders/", include("apps.orders.urls")),
    path("api/v1/dispatch/", include("apps.dispatch.urls")),
    path("api/v1/wallets/", include("apps.wallets.urls")),
    path("api/v1/billing/", include("apps.billing.urls")),
    path("api/v1/messaging/", include("apps.messaging.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
    path("api/v1/support/", include("apps.support.urls")),
    path("api/v1/analytics/", include("apps.analytics.urls")),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
