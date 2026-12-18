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
