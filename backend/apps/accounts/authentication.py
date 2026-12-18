"""Session-bound JWT authentication verifying active UserSession records."""

from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.accounts.models import UserSession


class SessionBoundJWTAuthentication(JWTAuthentication):
    """Validates JWT tokens and ensures the bound UserSession has not been revoked."""

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, validated_token = result
        sid = validated_token.get("sid")
        if not sid:
            raise AuthenticationFailed("الجلسة غير صالحة أو مفقودة.", code="invalid_session")

        active_session = UserSession.objects.filter(
            id=sid,
            user=user,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).exists()
        if not active_session:
            raise AuthenticationFailed("تم إنهاء هذه الجلسة أو انتهت صلاحيتها.", code="session_revoked")

        request.session_id = str(sid)
        return user, validated_token
