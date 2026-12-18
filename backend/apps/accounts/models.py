"""Accounts, RBAC, Sessions, OTP, Profiles, and Immutable Audit Log models."""

from __future__ import annotations

import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.core.exceptions import PermissionDenied
from django.db import models
from django.utils import timezone

from apps.common.models import UUIDTimeStampedModel


class RoleCode(models.TextChoices):
    CUSTOMER = "CUSTOMER", "عميل / Customer"
    RIDER = "RIDER", "مندوب / Rider"
    MERCHANT_OWNER = "MERCHANT_OWNER", "مالك متجر / Merchant Owner"
    MERCHANT_STAFF = "MERCHANT_STAFF", "موظف متجر / Merchant Staff"
    ADMIN_SUPER = "ADMIN_SUPER", "مدير عام / Super Admin"
    ADMIN_OPS = "ADMIN_OPS", "مشرف عمليات / Operations Admin"
    ADMIN_FINANCE = "ADMIN_FINANCE", "مشرف مالي / Finance Admin"
    ADMIN_SUPPORT = "ADMIN_SUPPORT", "مشرف دعم / Support Admin"


PLATFORM_ADMIN_ROLES = {
    RoleCode.ADMIN_SUPER,
    RoleCode.ADMIN_OPS,
    RoleCode.ADMIN_FINANCE,
    RoleCode.ADMIN_SUPPORT,
}


class UserManager(BaseUserManager):
    """Custom manager using phone as the primary unique identifier."""

    def create_user(self, phone: str, password: str | None = None, **extra_fields):
        if not phone:
            raise ValueError("Phone number is required.")
        phone = phone.strip()
        user = self.model(phone=phone, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, phone: str, password: str, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        user = self.create_user(phone=phone, password=password, **extra_fields)
        super_role, _ = Role.objects.get_or_create(
            code=RoleCode.ADMIN_SUPER,
            defaults={"name_ar": "مدير عام", "name_en": "Super Admin"},
        )
        UserRole.objects.get_or_create(user=user, role=super_role)
        return user


class User(AbstractBaseUser, PermissionsMixin, UUIDTimeStampedModel):
    """Core JEEBLI user identity shared across all apps."""

    class Language(models.TextChoices):
        AR = "ar", "العربية"
        EN = "en", "English"

    phone = models.CharField(max_length=20, unique=True, db_index=True)
    email = models.EmailField(null=True, blank=True, unique=True)
    full_name = models.CharField(max_length=150, blank=True)
    preferred_language = models.CharField(
        max_length=5,
        choices=Language.choices,
        default=Language.AR,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    is_platform_owner = models.BooleanField(default=False, db_index=True)
    mfa_enabled = models.BooleanField(default=False)
    mfa_secret = models.CharField(max_length=64, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = []

    class Meta:
        db_table = "accounts_users"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.full_name or self.phone} ({self.phone})"

    @property
    def role_codes(self) -> set[str]:
        return set(self.user_roles.values_list("role__code", flat=True))

    def has_role(self, role_code: str) -> bool:
        return self.user_roles.filter(role__code=role_code).exists()

    @property
    def is_platform_admin(self) -> bool:
        return bool(self.role_codes.intersection(PLATFORM_ADMIN_ROLES))


class Role(UUIDTimeStampedModel):
    code = models.CharField(max_length=32, unique=True, choices=RoleCode.choices)
    name_ar = models.CharField(max_length=100)
    name_en = models.CharField(max_length=100)

    class Meta:
        db_table = "accounts_roles"

    def __str__(self) -> str:
        return self.code


class Permission(UUIDTimeStampedModel):
    code = models.CharField(max_length=80, unique=True)
    module = models.CharField(max_length=50)
    description_ar = models.CharField(max_length=255)
    description_en = models.CharField(max_length=255)

    class Meta:
        db_table = "accounts_permissions"

    def __str__(self) -> str:
        return self.code


class RolePermission(UUIDTimeStampedModel):
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="role_permissions")
    permission = models.ForeignKey(Permission, on_delete=models.CASCADE, related_name="role_permissions")

    class Meta:
        db_table = "accounts_role_permissions"
        constraints = [
            models.UniqueConstraint(fields=["role", "permission"], name="uniq_role_permission")
        ]


class UserRole(UUIDTimeStampedModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_roles")
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="user_roles")

    class Meta:
        db_table = "accounts_user_roles"
        constraints = [
            models.UniqueConstraint(fields=["user", "role"], name="uniq_user_role")
        ]


class UserPermissionOverride(UUIDTimeStampedModel):
    """Per-user explicit permission grant or revocation overriding role defaults."""

    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="permission_overrides"
    )
    permission = models.ForeignKey(
        Permission, on_delete=models.CASCADE, related_name="user_overrides"
    )
    is_granted = models.BooleanField(default=True)

    class Meta:
        db_table = "accounts_user_permission_overrides"
        constraints = [
            models.UniqueConstraint(fields=["user", "permission"], name="uniq_user_perm_override")
        ]


class UserSession(UUIDTimeStampedModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    jti = models.CharField(max_length=64, unique=True, default=uuid.uuid4)
    refresh_token_hash = models.CharField(max_length=128, blank=True)
    device_id = models.CharField(max_length=120, blank=True)
    device_platform = models.CharField(max_length=40, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()

    class Meta:
        db_table = "accounts_user_sessions"
        indexes = [
            models.Index(fields=["user", "revoked_at"], name="idx_session_user_revoked")
        ]

    @property
    def is_valid(self) -> bool:
        return self.revoked_at is None and self.expires_at > timezone.now()


class OTPRequest(UUIDTimeStampedModel):
    """Stores HMAC-SHA256 hashed OTP codes only; never plaintext."""

    class Purpose(models.TextChoices):
        LOGIN = "LOGIN", "Login"
        REGISTER = "REGISTER", "Register"
        VERIFY_PHONE = "VERIFY_PHONE", "Verify Phone"
        DELIVERY = "DELIVERY", "Delivery Proof"

    phone = models.CharField(max_length=20, db_index=True)
    purpose = models.CharField(max_length=20, choices=Purpose.choices, default=Purpose.LOGIN)
    otp_hash = models.CharField(max_length=128)
    attempts = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    expires_at = models.DateTimeField()
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "accounts_otp_requests"
        indexes = [
            models.Index(fields=["phone", "created_at"], name="idx_otp_phone_created")
        ]


class CustomerProfile(UUIDTimeStampedModel):
    class LoyaltyTier(models.TextChoices):
        STANDARD = "STANDARD", "عادي"
        SILVER = "SILVER", "فضي"
        GOLD = "GOLD", "ذهبي"
        VIP = "VIP", "VIP"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="customer_profile")
    marketing_opt_in = models.BooleanField(default=True)
    loyalty_tier = models.CharField(
        max_length=32,
        choices=LoyaltyTier.choices,
        default=LoyaltyTier.STANDARD,
    )
    city_name = models.CharField(max_length=80, blank=True, default="")
    default_address = models.CharField(max_length=255, blank=True, default="")
    default_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    default_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    admin_notes = models.TextField(blank=True, default="")
    is_verified = models.BooleanField(default=True)
    tier_promoted_at = models.DateTimeField(null=True, blank=True)
    tier_discount_percent = models.PositiveSmallIntegerField(default=0)
    tier_discount_expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "accounts_customer_profiles"

    @property
    def has_active_tier_discount(self) -> bool:
        return bool(
            self.tier_discount_percent > 0
            and self.tier_discount_expires_at is not None
            and self.tier_discount_expires_at > timezone.now()
        )


class RiderProfile(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        NEW = "NEW", "جديد"
        PENDING_REVIEW = "PENDING_REVIEW", "بانتظار المراجعة"
        ACTIVE = "ACTIVE", "فعال"
        REJECTED = "REJECTED", "مرفوض"
        SUSPENDED = "SUSPENDED", "موقوف"

    class VehicleType(models.TextChoices):
        MOTORCYCLE = "MOTORCYCLE", "دراجة نارية"
        CAR = "CAR", "سيارة"
        BICYCLE = "BICYCLE", "دراجة هوائية"
        VAN = "VAN", "فان"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="rider_profile")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW)
    rejection_reason = models.TextField(blank=True)
    appeal_note = models.TextField(blank=True)
    vehicle_type = models.CharField(
        max_length=40,
        default=VehicleType.MOTORCYCLE,
    )
    plate_number = models.CharField(max_length=40, blank=True)
    city_name = models.CharField(max_length=80, blank=True)
    working_areas = models.JSONField(default=list)
    working_zone_ids = models.JSONField(default=list, blank=True)
    national_id_number = models.CharField(max_length=50, blank=True, default="")
    admin_notes = models.TextField(blank=True, default="")
    avatar = models.FileField(upload_to="rider_avatars/%Y/%m/", null=True, blank=True)
    is_online = models.BooleanField(default=False)
    rating_avg = models.DecimalField(max_digits=3, decimal_places=2, default=0)
    last_seen_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "accounts_rider_profiles"
        indexes = [
            models.Index(fields=["status", "is_online"], name="idx_rider_status_online")
        ]


class RiderDocument(UUIDTimeStampedModel):
    """Permanent KYC & onboarding document archive per rider."""

    class DocumentType(models.TextChoices):
        NATIONAL_ID_FRONT = "NATIONAL_ID_FRONT", "البطاقة الوطنية الموحدة (أمامي)"
        NATIONAL_ID_BACK = "NATIONAL_ID_BACK", "البطاقة الوطنية الموحدة (خلفي)"
        RESIDENCE_CARD = "RESIDENCE_CARD", "بطاقة السكن"
        DRIVING_LICENSE = "DRIVING_LICENSE", "إجازة السوق"
        VEHICLE_REGISTRATION = "VEHICLE_REGISTRATION", "سنوية المركبة"
        PERSONAL_PHOTO = "PERSONAL_PHOTO", "صورة شخصية للمندوب"
        OTHER = "OTHER", "مستند إضافي"

    class Status(models.TextChoices):
        PENDING = "PENDING", "قيد المراجعة"
        APPROVED = "APPROVED", "معتمد ومؤرشف"
        REJECTED = "REJECTED", "مرفوض — يتطلب إعادة رفع"

    rider = models.ForeignKey(
        RiderProfile,
        on_delete=models.CASCADE,
        related_name="documents",
    )
    doc_type = models.CharField(
        max_length=32,
        choices=DocumentType.choices,
        default=DocumentType.NATIONAL_ID_FRONT,
    )
    title = models.CharField(max_length=150, blank=True, default="")
    file = models.FileField(upload_to="rider_documents/%Y/%m/", null=True, blank=True)
    external_url = models.URLField(blank=True, default="")
    document_number = models.CharField(max_length=80, blank=True, default="")
    expires_at = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    review_note = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_rider_documents",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    uploaded_by_app = models.BooleanField(default=True)
    is_archived = models.BooleanField(default=True)

    class Meta:
        db_table = "accounts_rider_documents"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["rider", "doc_type"], name="idx_rider_doc_type"),
            models.Index(fields=["status"], name="idx_rider_doc_status"),
        ]

    def __str__(self) -> str:
        return f"{self.rider_id} — {self.doc_type} ({self.status})"


class MerchantProfile(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        PENDING_REVIEW = "PENDING_REVIEW", "بانتظار المراجعة"
        ACTIVE = "ACTIVE", "فعال"
        REJECTED = "REJECTED", "مرفوض"
        SUSPENDED = "SUSPENDED", "موقوف"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="merchant_profile")
    business_name = models.CharField(max_length=150)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING_REVIEW)
    license_ref = models.CharField(max_length=100, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "accounts_merchant_profiles"


class AdminAuditLog(UUIDTimeStampedModel):
    """Append-only audit log for sensitive administrative and merchant actions."""

    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=100, db_index=True)
    entity_type = models.CharField(max_length=80, db_index=True)
    entity_id = models.CharField(max_length=64, db_index=True)
    before_json = models.JSONField(default=dict)
    after_json = models.JSONField(default=dict)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = "accounts_admin_audit_logs"
        ordering = ["-created_at"]

    def delete(self, *args, **kwargs):
        raise PermissionDenied("سجل التدقيق محمي ولا يمكن حذفه.")
