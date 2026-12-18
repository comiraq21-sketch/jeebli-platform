"""Business services for OTP hashing/verification, JWT sessions, MFA, and audit logging."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from datetime import timedelta

import pyotp
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import (
    AdminAuditLog,
    CustomerProfile,
    MerchantProfile,
    OTPRequest,
    RiderProfile,
    Role,
    RoleCode,
    User,
    UserRole,
    UserSession,
)
from apps.common.providers.sms import get_sms_provider

ROLE_LABELS = {
    RoleCode.CUSTOMER: ("عميل", "Customer"),
    RoleCode.RIDER: ("مندوب", "Rider"),
    RoleCode.MERCHANT_OWNER: ("مالك متجر", "Merchant Owner"),
    RoleCode.MERCHANT_STAFF: ("موظف متجر", "Merchant Staff"),
    RoleCode.ADMIN_SUPER: ("مدير عام", "Super Admin"),
    RoleCode.ADMIN_OPS: ("مشرف عمليات", "Operations Admin"),
    RoleCode.ADMIN_FINANCE: ("مشرف مالي", "Finance Admin"),
    RoleCode.ADMIN_SUPPORT: ("مشرف دعم", "Support Admin"),
}


ARABIC_DIGITS_TABLE = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def build_phone_lookup_candidates(raw_identifier: str) -> list[str]:
    """Build equivalent Iraqi/international phone variants so users can log in with 07... or +9647..."""
    ident = (raw_identifier or "").strip()
    if not ident or "@" in ident:
        return []

    translated = ident.translate(ARABIC_DIGITS_TABLE)
    cleaned = re.sub(r"[\s\-().]+", "", translated)
    candidates: list[str] = []

    def _add(val: str) -> None:
        if val and val not in candidates:
            candidates.append(val)

    _add(ident)
    _add(translated)
    _add(cleaned)

    digits = re.sub(r"\D", "", cleaned)
    national_10 = ""
    if cleaned.startswith("+964") and len(digits) == 13 and digits.startswith("9647"):
        national_10 = digits[3:]
    elif cleaned.startswith("00964") and len(digits) == 15 and digits.startswith("009647"):
        national_10 = digits[5:]
    elif len(digits) == 13 and digits.startswith("9647"):
        national_10 = digits[3:]
    elif len(digits) == 11 and digits.startswith("07"):
        national_10 = digits[1:]
    elif len(digits) == 10 and digits.startswith("7"):
        national_10 = digits

    if national_10:
        _add(f"+964{national_10}")
        _add(f"0{national_10}")
        _add(f"964{national_10}")
        _add(f"00964{national_10}")
        _add(national_10)

    return candidates


def find_user_by_identifier(identifier: str) -> User | None:
    """Resolve a User by phone (supporting local 07... and +9647... formats) or email."""
    ident = (identifier or "").strip()
    if not ident:
        return None
    if "@" in ident:
        return User.objects.filter(email__iexact=ident).first()

    candidates = build_phone_lookup_candidates(ident)
    if candidates:
        user = User.objects.filter(phone__in=candidates).first()
        if user is not None:
            return user
    return User.objects.filter(email__iexact=ident).first()


def hash_otp(phone: str, purpose: str, code: str) -> str:
    """Compute an HMAC-SHA256 digest of an OTP code."""
    payload = f"{phone.strip()}:{purpose}:{code.strip()}".encode("utf-8")
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def ensure_role(role_code: str) -> Role:
    name_ar, name_en = ROLE_LABELS.get(role_code, (role_code, role_code))
    role, _ = Role.objects.get_or_create(
        code=role_code,
        defaults={"name_ar": name_ar, "name_en": name_en},
    )
    return role


def ensure_role_profile(user: User, role_code: str, full_name: str = "") -> None:
    role = ensure_role(role_code)
    UserRole.objects.get_or_create(user=user, role=role)
    if role_code == RoleCode.CUSTOMER:
        CustomerProfile.objects.get_or_create(user=user)
    elif role_code == RoleCode.RIDER:
        RiderProfile.objects.get_or_create(user=user)
    elif role_code == RoleCode.MERCHANT_OWNER:
        MerchantProfile.objects.get_or_create(
            user=user,
            defaults={"business_name": full_name or user.full_name or user.phone},
        )


def issue_session_tokens(
    user: User,
    *,
    device_id: str = "",
    device_platform: str = "",
    ip_address: str | None = None,
) -> dict:
    """Create a tracked UserSession and bind Access/Refresh JWTs to its session ID."""
    refresh = RefreshToken.for_user(user)
    expires_at = timezone.now() + settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]
    session = UserSession.objects.create(
        user=user,
        jti=str(refresh["jti"]),
        refresh_token_hash=hash_refresh_token(str(refresh)),
        device_id=device_id,
        device_platform=device_platform,
        ip_address=ip_address,
        expires_at=expires_at,
    )
    refresh["sid"] = str(session.id)
    access = refresh.access_token
    access["sid"] = str(session.id)
    return {
        "access": str(access),
        "refresh": str(refresh),
        "session_id": str(session.id),
        "expires_in_seconds": int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
    }


def create_otp_request(phone: str, purpose: str = OTPRequest.Purpose.LOGIN, language: str = "ar") -> dict:
    """Generate a 6-digit OTP, store only its HMAC hash, and dispatch via configured SMS provider."""
    normalized_phone = phone.strip()
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = timezone.now() + timedelta(seconds=settings.OTP_EXPIRY_SECONDS)
    otp_req = OTPRequest.objects.create(
        phone=normalized_phone,
        purpose=purpose,
        otp_hash=hash_otp(normalized_phone, purpose, code),
        max_attempts=settings.OTP_MAX_ATTEMPTS,
        expires_at=expires_at,
    )
    provider_result = get_sms_provider().send_otp(normalized_phone, code, language=language)
    result = {
        "request_id": str(otp_req.id),
        "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
        "provider": provider_result,
    }
    if settings.APP_ENV == "development" and settings.DEBUG:
        result["dev_otp_code"] = code
    return result


def verify_otp_and_create_session(
    *,
    phone: str,
    code: str,
    purpose: str = OTPRequest.Purpose.LOGIN,
    role_code: str = RoleCode.CUSTOMER,
    full_name: str = "",
    device_id: str = "",
    device_platform: str = "",
    ip_address: str | None = None,
) -> tuple[User, dict]:
    """Verify OTP against stored HMAC digest, assign role/profile, and create JWT session."""
    if role_code not in {RoleCode.CUSTOMER, RoleCode.RIDER, RoleCode.MERCHANT_OWNER}:
        raise ValidationError({"role": "الدور المطلوب غير مسموح للتسجيل عبر OTP."})

    normalized_phone = phone.strip()
    invalid_attempt = False

    with transaction.atomic():
        otp_req = (
            OTPRequest.objects.select_for_update()
            .filter(phone=normalized_phone, purpose=purpose, verified_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if otp_req is None:
            raise ValidationError({"code": "لا يوجد رمز تحقق صالح لهذا الرقم."})

        if otp_req.expires_at <= timezone.now():
            raise ValidationError({"code": "انتهت صلاحية رمز التحقق."})

        if otp_req.attempts >= otp_req.max_attempts:
            raise ValidationError({"code": "تم تجاوز الحد الأقصى لمحاولات التحقق."})

        expected_hash = hash_otp(normalized_phone, purpose, code)
        if not hmac.compare_digest(otp_req.otp_hash, expected_hash):
            otp_req.attempts += 1
            otp_req.save(update_fields=["attempts", "updated_at"])
            invalid_attempt = True
        else:
            otp_req.verified_at = timezone.now()
            otp_req.save(update_fields=["verified_at", "updated_at"])

            user, created = User.objects.get_or_create(
                phone=normalized_phone,
                defaults={"full_name": full_name.strip()},
            )
            if not created and full_name.strip() and not user.full_name:
                user.full_name = full_name.strip()
                user.save(update_fields=["full_name", "updated_at"])

            if not user.is_active:
                raise AuthenticationFailed("تم إيقاف هذا الحساب.")

            ensure_role_profile(user, role_code, full_name=full_name)
            tokens = issue_session_tokens(
                user,
                device_id=device_id,
                device_platform=device_platform,
                ip_address=ip_address,
            )

    if invalid_attempt:
        raise ValidationError({"code": "رمز التحقق غير صحيح."})

    return user, tokens


def _build_totp_setup_payload(user: User) -> dict:
    """Generate an offline QR SVG data URI and manual secret for unconfirmed admin MFA setup."""
    import base64
    import io

    import segno

    issuer = "JEEBLI Admin"
    account_label = user.phone or user.email or str(user.id)
    totp_uri = pyotp.TOTP(user.mfa_secret).provisioning_uri(name=account_label, issuer_name=issuer)

    qr = segno.make(totp_uri, error="m")
    buf = io.BytesIO()
    qr.save(buf, kind="svg", scale=6, border=2, xmldecl=False)
    qr_svg_data_uri = "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    return {
        "mfa_setup_required": True,
        "issuer": issuer,
        "account_label": account_label,
        "totp_secret": user.mfa_secret,
        "totp_uri": totp_uri,
        "qr_svg_data_uri": qr_svg_data_uri,
    }


def authenticate_admin_with_mfa(
    *,
    identifier: str,
    password: str,
    totp_code: str = "",
    device_id: str = "",
    ip_address: str | None = None,
) -> tuple[User, dict | None, dict | None]:
    """Authenticate an admin user with mandatory TOTP MFA and first-login enrollment confirmation.

    Returns:
        (user, tokens, mfa_setup_payload)
        - When MFA is not yet confirmed and no valid TOTP code is supplied, returns (user, None, mfa_setup_payload)
          without issuing any JWT session tokens.
        - When MFA is confirmed (or confirmed during this request), returns (user, tokens, None).
    """
    ident = identifier.strip()
    user = find_user_by_identifier(ident)
    if user is None or not user.check_password(password):
        raise AuthenticationFailed("بيانات الدخول غير صحيحة.")
    if not user.is_active:
        raise AuthenticationFailed("الحساب غير فعال.")
    if not (user.is_superuser or user.is_platform_admin):
        raise AuthenticationFailed("هذا المسار مخصص لمشرفي المنصة فقط.")

    mfa_required = bool(getattr(settings, "ADMIN_MFA_REQUIRED", True))
    code_clean = (totp_code or "").strip().replace(" ", "")

    if mfa_required or user.mfa_enabled:
        if not user.mfa_enabled:
            # First-time MFA enrollment: generate pending secret (mfa_enabled remains False until confirmed)
            if not user.mfa_secret:
                user.mfa_secret = pyotp.random_base32()
                user.save(update_fields=["mfa_secret", "updated_at"])

            if not code_clean:
                return user, None, _build_totp_setup_payload(user)

            if not pyotp.TOTP(user.mfa_secret).verify(code_clean, valid_window=1):
                raise AuthenticationFailed(
                    "رمز المصادقة الثنائية غير صحيح. يرجى مسح رمز QR وإدخال الرمز المكوّن من 6 أرقام.",
                    code="mfa_invalid",
                )

            # Owner confirmed a valid TOTP code -> permanently activate MFA for this account
            user.mfa_enabled = True
            user.save(update_fields=["mfa_enabled", "updated_at"])
            record_audit_log(
                actor=user,
                action="ADMIN_MFA_CONFIRMED",
                entity_type="User",
                entity_id=str(user.id),
                after={"mfa_enabled": True},
            )
        else:
            # MFA already confirmed: NEVER expose secret/QR again; require valid TOTP code only
            if not user.mfa_secret:
                raise AuthenticationFailed("يجب إعادة إعداد المصادقة متعددة العوامل MFA لهذا الحساب.")
            if not code_clean:
                raise AuthenticationFailed(
                    "يرجى إدخال رمز المصادقة الثنائية (6 أرقام).",
                    code="mfa_required",
                )
            if not pyotp.TOTP(user.mfa_secret).verify(code_clean, valid_window=1):
                raise AuthenticationFailed("رمز المصادقة الثنائية MFA غير صحيح.", code="mfa_invalid")

    tokens = issue_session_tokens(
        user,
        device_id=device_id,
        device_platform="admin-web",
        ip_address=ip_address,
    )
    return user, tokens, None


def record_audit_log(
    *,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: str,
    before: dict | None = None,
    after: dict | None = None,
    request=None,
) -> AdminAuditLog:
    """Create an immutable AdminAuditLog entry."""
    return AdminAuditLog.objects.create(
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        before_json=before or {},
        after_json=after or {},
        ip_address=get_client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:255] if request else ""),
    )


TIER_ORDER = [
    CustomerProfile.LoyaltyTier.STANDARD,
    CustomerProfile.LoyaltyTier.SILVER,
    CustomerProfile.LoyaltyTier.GOLD,
    CustomerProfile.LoyaltyTier.VIP,
]

TIER_DISCOUNT_PERCENT: dict[str, int] = {
    CustomerProfile.LoyaltyTier.STANDARD: 0,
    CustomerProfile.LoyaltyTier.SILVER: 10,
    CustomerProfile.LoyaltyTier.GOLD: 15,
    CustomerProfile.LoyaltyTier.VIP: 25,
}

TIER_LABELS_AR: dict[str, str] = {
    CustomerProfile.LoyaltyTier.STANDARD: "عادي",
    CustomerProfile.LoyaltyTier.SILVER: "فضي",
    CustomerProfile.LoyaltyTier.GOLD: "ذهبي",
    CustomerProfile.LoyaltyTier.VIP: "VIP",
}

LOYALTY_TIER_RULES = [
    {
        "code": CustomerProfile.LoyaltyTier.STANDARD,
        "label_ar": "عادي",
        "min_orders": 0,
        "max_orders": 25,
        "discount_percent": 0,
        "discount_days": 0,
    },
    {
        "code": CustomerProfile.LoyaltyTier.SILVER,
        "label_ar": "فضي",
        "min_orders": 25,
        "max_orders": 50,
        "discount_percent": 10,
        "discount_days": 2,
    },
    {
        "code": CustomerProfile.LoyaltyTier.GOLD,
        "label_ar": "ذهبي",
        "min_orders": 50,
        "max_orders": 100,
        "discount_percent": 15,
        "discount_days": 2,
    },
    {
        "code": CustomerProfile.LoyaltyTier.VIP,
        "label_ar": "VIP",
        "min_orders": 100,
        "max_orders": 250,
        "discount_percent": 25,
        "discount_days": 2,
    },
]


def resolve_tier_for_order_count(order_count: int) -> str:
    """Resolve loyalty tier from valid cumulative order count."""
    if order_count >= 100:
        return CustomerProfile.LoyaltyTier.VIP
    if order_count >= 50:
        return CustomerProfile.LoyaltyTier.GOLD
    if order_count >= 25:
        return CustomerProfile.LoyaltyTier.SILVER
    return CustomerProfile.LoyaltyTier.STANDARD


def get_tier_progress(order_count: int, current_tier: str) -> dict:
    """Compute customer progress bar data toward the next membership tier."""
    if current_tier == CustomerProfile.LoyaltyTier.VIP:
        range_min, range_max = 100, 250
        next_tier = None
    elif current_tier == CustomerProfile.LoyaltyTier.GOLD:
        range_min, range_max = 50, 100
        next_tier = CustomerProfile.LoyaltyTier.VIP
    elif current_tier == CustomerProfile.LoyaltyTier.SILVER:
        range_min, range_max = 25, 50
        next_tier = CustomerProfile.LoyaltyTier.GOLD
    else:
        range_min, range_max = 0, 25
        next_tier = CustomerProfile.LoyaltyTier.SILVER

    span = max(range_max - range_min, 1)
    clamped = max(0, min(order_count - range_min, span))
    progress_percent = min(100, int(round((clamped / span) * 100)))
    orders_remaining = max(0, range_max - order_count) if next_tier else 0
    return {
        "current_tier": current_tier,
        "next_tier": next_tier,
        "next_tier_label_ar": TIER_LABELS_AR[next_tier] if next_tier else None,
        "range_min": range_min,
        "range_max": range_max,
        "orders_count": int(order_count),
        "orders_remaining": int(orders_remaining),
        "progress_percent": progress_percent,
    }


def grant_tier_promotion_discount(
    profile: CustomerProfile,
    new_tier: str,
    *,
    actor: User | None = None,
    request=None,
    notify: bool = True,
) -> bool:
    """Promote profile strictly upward and grant a 2-day (48h) upgrade discount window."""
    try:
        old_idx = TIER_ORDER.index(profile.loyalty_tier)
    except ValueError:
        old_idx = 0
    try:
        new_idx = TIER_ORDER.index(new_tier)
    except ValueError:
        return False

    if new_idx <= old_idx:
        return False

    now = timezone.now()
    old_tier = profile.loyalty_tier
    discount_pct = TIER_DISCOUNT_PERCENT.get(new_tier, 0)
    expires_at = (now + timedelta(days=2)) if discount_pct > 0 else None

    profile.loyalty_tier = new_tier
    profile.tier_promoted_at = now
    profile.tier_discount_percent = discount_pct
    profile.tier_discount_expires_at = expires_at
    profile.save(
        update_fields=[
            "loyalty_tier",
            "tier_promoted_at",
            "tier_discount_percent",
            "tier_discount_expires_at",
            "updated_at",
        ]
    )

    record_audit_log(
        actor=actor,
        action="CUSTOMER_TIER_PROMOTED",
        entity_type="User",
        entity_id=str(profile.user_id),
        before={"loyalty_tier": old_tier},
        after={
            "loyalty_tier": new_tier,
            "discount_percent": discount_pct,
            "expires_at": expires_at.isoformat() if expires_at else None,
        },
        request=request,
    )

    if notify and discount_pct > 0:
        from apps.notifications.services import send_notification

        label_ar = TIER_LABELS_AR.get(new_tier, new_tier)
        send_notification(
            user=profile.user,
            channel="PUSH",
            event_type="TIER_PROMOTED",
            dedup_key=f"tier-promo:{profile.user_id}:{new_tier}:{now.strftime('%Y%m%d%H%M%S')}",
            title_ar=f"ترقية عضويتك إلى {label_ar}!",
            body_ar=f"مبارك! ارتقت عضويتك إلى {label_ar} وحصلت على خصم {discount_pct}% على طلباتك لمدة يومين.",
        )

    return True


def evaluate_customer_tier_progression(
    customer: User,
    *,
    actor: User | None = None,
) -> tuple[CustomerProfile, bool]:
    """Recompute customer's valid order count and trigger tier upgrade + 2-day discount if earned."""
    from apps.orders.models import Order

    profile, _ = CustomerProfile.objects.get_or_create(user=customer)
    valid_orders = (
        Order.objects.filter(customer=customer)
        .exclude(status__in=[Order.Status.CANCELLED, Order.Status.FAILED])
        .count()
    )
    target_tier = resolve_tier_for_order_count(valid_orders)
    promoted = grant_tier_promotion_discount(profile, target_tier, actor=actor)
    return profile, promoted
