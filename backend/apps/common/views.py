"""Health check and root portal views."""

from django.conf import settings
from django.db import connection
from django.views.generic import TemplateView
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class RootPortalView(TemplateView):
    """Serves the JEEBLI system portal on GET /."""

    template_name = "common/portal.html"

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context.update(
            {
                "environment": settings.APP_ENV,
                "currency": settings.DEFAULT_CURRENCY,
                "timezone": settings.TIME_ZONE,
                "admin_web_url": getattr(settings, "ADMIN_WEB_URL", "") or "/",
                "show_api_docs": bool(settings.DEBUG and settings.APP_ENV != "production"),
            }
        )
        return context


class HealthLiveView(APIView):
    """Lightweight liveness probe."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(
            {
                "success": True,
                "data": {
                    "status": "alive",
                    "app": "JEEBLI",
                    "environment": settings.APP_ENV,
                    "currency": settings.DEFAULT_CURRENCY,
                    "timezone": settings.TIME_ZONE,
                },
            }
        )


class HealthReadyView(APIView):
    """Readiness probe verifying database, cache/queue backend, and dispatch scheduler health."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        from django.core.cache import cache
        from apps.notifications.fcm_service import is_fcm_configured
        from apps.support.models import SystemSetting

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok = True
        except Exception:
            db_ok = False

        try:
            cache.set("jeebli:health:ping", "ok", timeout=15)
            queue_ok = cache.get("jeebli:health:ping") == "ok"
        except Exception:
            queue_ok = False

        from datetime import datetime, timedelta, timezone as dt_tz
        from apps.orders.models import Order

        hb = SystemSetting.objects.filter(key="dispatch_watchdog_heartbeat").first()
        scheduler_last_run = (hb.value_json or {}).get("ran_at") if (hb and isinstance(hb.value_json, dict)) else None
        scheduler_stale = True
        if scheduler_last_run:
            try:
                parsed = datetime.fromisoformat(str(scheduler_last_run).replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=dt_tz.utc)
                scheduler_stale = (datetime.now(dt_tz.utc) - parsed) > timedelta(seconds=180)
            except Exception:
                scheduler_stale = True

        stuck_cutoff = datetime.now(dt_tz.utc) - timedelta(minutes=30)
        stuck_orders_count = Order.objects.filter(
            status__in=[
                Order.Status.PENDING_MERCHANT,
                Order.Status.READY_FOR_PICKUP,
                Order.Status.RIDER_ASSIGNED,
            ],
            updated_at__lt=stuck_cutoff,
        ).count()

        overall_ok = db_ok and queue_ok
        http_code = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(
            {
                "success": overall_ok,
                "data": {
                    "status": "ready" if overall_ok else "unavailable",
                    "environment": settings.APP_ENV,
                    "database": "connected" if db_ok else "error",
                    "queue_cache": "connected" if queue_ok else "error",
                    "scheduler_last_run_at": scheduler_last_run,
                    "scheduler_stale": scheduler_stale,
                    "stuck_orders_count": stuck_orders_count,
                    "fcm_configured": is_fcm_configured(),
                    "currency": settings.DEFAULT_CURRENCY,
                    "timezone": settings.TIME_ZONE,
                },
            },
            status=http_code,
        )
