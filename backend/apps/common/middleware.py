"""Production security headers middleware (HSTS, CSP, Permissions-Policy)."""

from __future__ import annotations

from django.conf import settings


class SecurityHeadersMiddleware:
    """Attach strict CSP, Permissions-Policy, and HSTS headers to every response."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        csp = getattr(
            settings,
            "CONTENT_SECURITY_POLICY",
            "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; "
            "script-src 'self'; font-src 'self' data:; connect-src 'self' https://api.jeebli.iq; "
            "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        )
        permissions_policy = getattr(
            settings,
            "PERMISSIONS_POLICY",
            "geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()",
        )

        response.setdefault("Content-Security-Policy", csp)
        response.setdefault("Permissions-Policy", permissions_policy)
        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")

        if not settings.DEBUG or getattr(settings, "APP_ENV", "development") == "production":
            hsts_seconds = int(getattr(settings, "SECURE_HSTS_SECONDS", 31536000) or 31536000)
            response.setdefault(
                "Strict-Transport-Security",
                f"max-age={hsts_seconds}; includeSubDomains; preload",
            )

        return response


class MaintenanceModeMiddleware:
    """Enforce global JEEBLI Maintenance Mode with HTTP 503 + Retry-After while keeping Admin accessible."""

    ALWAYS_ALLOWED_PREFIXES = (
        "/health/",
        "/static/",
        "/media/",
        "/robots.txt",
        "/sitemap.xml",
        "/public-ssr/",
        "/api/v1/support/public/maintenance/",
        "/api/v1/support/public/landing/",
        "/api/v1/support/public/customer-app-config/",
        "/api/v1/support/public/mobile-config/",
        "/api/v1/support/maintenance/admin/",
        "/api/v1/auth/admin/login/",
        "/api/v1/auth/token/refresh/",
        "/api/v1/auth/logout/",
        "/api/v1/accounts/me/",
    )

    def __init__(self, get_response):
        self.get_response = get_response

    def _is_authenticated_platform_admin(self, request) -> bool:
        user = getattr(request, "user", None)
        if user and getattr(user, "is_authenticated", False):
            if getattr(user, "is_superuser", False) or getattr(user, "is_platform_admin", False):
                return True
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if auth_header.startswith("Bearer "):
            try:
                from apps.accounts.authentication import SessionBoundJWTAuthentication

                auth_res = SessionBoundJWTAuthentication().authenticate(request)
                if auth_res:
                    jwt_user = auth_res[0]
                    if getattr(jwt_user, "is_superuser", False) or getattr(jwt_user, "is_platform_admin", False):
                        return True
            except Exception:
                return False
        return False

    def __call__(self, request):
        path = request.path or "/"
        # Allow core probes, maintenance endpoints, and admin login paths
        if any(path.startswith(prefix) for prefix in self.ALWAYS_ALLOWED_PREFIXES):
            # Block public contact form submission during maintenance so visitors get 503 cleanly
            if path.startswith("/api/v1/support/public/landing/contact/"):
                pass
            else:
                return self.get_response(request)

        from apps.support.maintenance import build_public_maintenance_payload, get_effective_maintenance_state

        try:
            state = get_effective_maintenance_state()
        except Exception:
            return self.get_response(request)

        if not state["is_active"]:
            return self.get_response(request)

        # Keep full Admin Dashboard working for authenticated Platform Admins (never lock out admins!)
        if self._is_authenticated_platform_admin(request):
            return self.get_response(request)

        from django.http import JsonResponse

        payload = build_public_maintenance_payload(state)
        resp = JsonResponse(
            {
                "success": False,
                "error": {
                    "code": "SYSTEM_MAINTENANCE",
                    "message": payload["message"],
                    "details": {"maintenance": payload},
                },
            },
            status=503,
            json_dumps_params={"ensure_ascii": False},
        )
        resp["Retry-After"] = str(payload["retry_after_seconds"])
        resp["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        resp["Cache-Control"] = "no-store, no-cache, must-revalidate"
        return resp
