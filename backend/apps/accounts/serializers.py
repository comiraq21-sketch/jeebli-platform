"""Serializers for accounts, auth, sessions, rider onboarding, document archive, and audit logs."""

import os

import re

from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import (
    AdminAuditLog,
    CustomerProfile,
    OTPRequest,
    RiderDocument,
    RiderProfile,
    RoleCode,
    User,
    UserSession,
)
from apps.accounts.rbac import mask_phone_for_viewer
from apps.accounts.services import get_tier_progress
from apps.notifications.models import NotificationTemplate
from apps.orders.models import Order
from apps.wallets.models import Wallet


class OTPRequestSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)
    purpose = serializers.ChoiceField(
        choices=OTPRequest.Purpose.choices,
        default=OTPRequest.Purpose.LOGIN,
    )
    language = serializers.ChoiceField(choices=[("ar", "ar"), ("en", "en")], default="ar")


class OTPVerifySerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)
    code = serializers.CharField(max_length=10)
    purpose = serializers.ChoiceField(
        choices=OTPRequest.Purpose.choices,
        default=OTPRequest.Purpose.LOGIN,
    )
    role = serializers.ChoiceField(
        choices=[
            (RoleCode.CUSTOMER, "Customer"),
            (RoleCode.RIDER, "Rider"),
            (RoleCode.MERCHANT_OWNER, "Merchant Owner"),
        ],
        default=RoleCode.CUSTOMER,
    )
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    device_id = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    device_platform = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")


class TokenRefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class LogoutSerializer(serializers.Serializer):
    all_devices = serializers.BooleanField(default=False, required=False)


class AdminLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True)
    totp_code = serializers.CharField(max_length=10, required=False, allow_blank=True, default="")
    device_id = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")


class UserMeSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    rider_status = serializers.SerializerMethodField()
    merchant_status = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "email",
            "full_name",
            "preferred_language",
            "is_superuser",
            "is_platform_owner",
            "mfa_enabled",
            "roles",
            "permissions",
            "rider_status",
            "merchant_status",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "phone",
            "is_superuser",
            "is_platform_owner",
            "mfa_enabled",
            "roles",
            "permissions",
            "rider_status",
            "merchant_status",
            "created_at",
        ]

    def get_roles(self, obj: User) -> list[str]:
        return sorted(obj.role_codes)

    def get_permissions(self, obj: User) -> list[str]:
        if not (obj.is_superuser or obj.is_platform_admin):
            return []
        from apps.accounts.rbac import get_user_effective_permissions

        return get_user_effective_permissions(obj)

    def get_rider_status(self, obj: User) -> str | None:
        profile = getattr(obj, "rider_profile", None)
        return profile.status if profile else None

    def get_merchant_status(self, obj: User) -> str | None:
        profile = getattr(obj, "merchant_profile", None)
        return profile.status if profile else None


def _mask_ip_address(ip: str | None) -> str:
    raw = str(ip or "").strip()
    if not raw:
        return "—"
    if "." in raw:
        parts = raw.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.•••.•••"
    if ":" in raw:
        parts = raw.split(":")
        return f"{parts[0]}:••••:••••"
    return "•••.•••.•••.•••"


def _mask_device_id(device_id: str | None) -> str:
    raw = str(device_id or "").strip()
    if not raw:
        return "—"
    if len(raw) <= 4:
        return "••••"
    return f"••••{raw[-4:]}"


class UserSessionSerializer(serializers.ModelSerializer):
    is_valid = serializers.BooleanField(read_only=True)
    device_id = serializers.SerializerMethodField()
    ip_address = serializers.SerializerMethodField()

    def get_device_id(self, obj: UserSession) -> str:
        return _mask_device_id(obj.device_id)

    def get_ip_address(self, obj: UserSession) -> str:
        return _mask_ip_address(obj.ip_address)

    class Meta:
        model = UserSession
        fields = [
            "id",
            "device_id",
            "device_platform",
            "ip_address",
            "revoked_at",
            "expires_at",
            "is_valid",
            "created_at",
        ]


class RiderRegisterSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True)

    class Meta:
        model = RiderProfile
        fields = [
            "id",
            "full_name",
            "vehicle_type",
            "plate_number",
            "city_name",
            "working_areas",
            "status",
            "rejection_reason",
            "appeal_note",
        ]
        read_only_fields = ["id", "status", "rejection_reason", "appeal_note"]


class RiderAppealSerializer(serializers.Serializer):
    appeal_note = serializers.CharField(min_length=5, max_length=1000)


class AdminRiderStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=RiderProfile.Status.choices)
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default="")


_PHONE_VALUE_RE = re.compile(r"(\+?9647\d{8,9}|07\d{9})")
_EMAIL_VALUE_RE = re.compile(r"([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})")


def _mask_email(email: str) -> str:
    raw = str(email or "").strip()
    if "@" not in raw:
        return "••••"
    local, domain = raw.split("@", 1)
    prefix = local[:2] if len(local) > 2 else local[:1]
    return f"{prefix}•••@{domain}"


def _redact_phones_in_json(value):
    from apps.accounts.rbac import mask_phone_number

    if isinstance(value, dict):
        out = {}
        for k, v in value.items():
            kl = str(k).lower()
            if any(tok in kl for tok in ("phone", "whatsapp", "mobile")) and isinstance(v, str) and v.strip():
                out[k] = mask_phone_number(v)
            elif "email" in kl and isinstance(v, str) and "@" in v:
                out[k] = _mask_email(v)
            elif any(tok in kl for tok in ("password", "secret", "token", "api_key", "otp", "totp")):
                out[k] = "••••••••"
            elif kl in ("ip", "ip_address", "client_ip") and isinstance(v, str) and v.strip():
                out[k] = _mask_ip_address(v)
            elif kl in ("device_id", "fcm_token", "app_id") and isinstance(v, str) and v.strip():
                out[k] = _mask_device_id(v)
            else:
                out[k] = _redact_phones_in_json(v)
        return out
    if isinstance(value, list):
        return [_redact_phones_in_json(item) for item in value]
    if isinstance(value, str):
        masked = _PHONE_VALUE_RE.sub(lambda m: mask_phone_number(m.group(0)), value)
        masked = _EMAIL_VALUE_RE.sub(lambda m: _mask_email(m.group(0)), masked)
        return masked
    return value


class AdminAuditLogSerializer(serializers.ModelSerializer):
    actor_phone = serializers.SerializerMethodField()
    before_json = serializers.SerializerMethodField()
    after_json = serializers.SerializerMethodField()
    ip_address = serializers.SerializerMethodField()

    def get_actor_phone(self, obj: AdminAuditLog) -> str | None:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.actor.phone) if obj.actor else None

    def get_before_json(self, obj: AdminAuditLog):
        return _redact_phones_in_json(obj.before_json)

    def get_after_json(self, obj: AdminAuditLog):
        return _redact_phones_in_json(obj.after_json)

    def get_ip_address(self, obj: AdminAuditLog) -> str:
        return _mask_ip_address(obj.ip_address)

    class Meta:
        model = AdminAuditLog
        fields = [
            "id",
            "actor",
            "actor_phone",
            "action",
            "entity_type",
            "entity_id",
            "before_json",
            "after_json",
            "ip_address",
            "created_at",
        ]


class AdminUserListSerializer(serializers.ModelSerializer):
    phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()

    def get_phone(self, obj: User) -> str:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.phone)

    def get_email(self, obj: User) -> str | None:
        from apps.accounts.rbac import mask_email_address

        return mask_email_address(obj.email) if obj.email else None

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "email",
            "full_name",
            "preferred_language",
            "is_active",
            "roles",
            "created_at",
        ]

    def get_roles(self, obj: User) -> list[str]:
        return sorted(obj.role_codes)


class RiderDocumentSerializer(serializers.ModelSerializer):
    rider_id = serializers.UUIDField(source="rider.id", read_only=True)
    rider_name = serializers.SerializerMethodField()
    rider_phone = serializers.SerializerMethodField()
    rider_status = serializers.CharField(source="rider.status", read_only=True)

    def get_rider_phone(self, obj: RiderDocument) -> str:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.rider.user.phone) if obj.rider and obj.rider.user else ""
    doc_type_ar = serializers.CharField(source="get_doc_type_display", read_only=True)
    status_ar = serializers.CharField(source="get_status_display", read_only=True)
    file_url = serializers.SerializerMethodField()
    file_name = serializers.SerializerMethodField()
    is_image = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = RiderDocument
        fields = [
            "id",
            "rider_id",
            "rider_name",
            "rider_phone",
            "rider_status",
            "doc_type",
            "doc_type_ar",
            "title",
            "file_url",
            "file_name",
            "is_image",
            "document_number",
            "expires_at",
            "status",
            "status_ar",
            "review_note",
            "reviewed_by_name",
            "reviewed_at",
            "uploaded_by_app",
            "is_archived",
            "created_at",
            "updated_at",
        ]

    def get_rider_name(self, obj: RiderDocument) -> str:
        return obj.rider.user.full_name or obj.rider.user.phone

    def get_file_url(self, obj: RiderDocument) -> str:
        if obj.file:
            try:
                return obj.file.url
            except Exception:
                return ""
        return obj.external_url or ""

    def get_file_name(self, obj: RiderDocument) -> str:
        if obj.file and obj.file.name:
            return os.path.basename(obj.file.name)
        return ""

    def get_is_image(self, obj: RiderDocument) -> bool:
        target = (obj.file.name if obj.file else "") or obj.external_url or ""
        clean = target.split("?")[0].lower()
        return clean.endswith((".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".svg"))

    def get_reviewed_by_name(self, obj: RiderDocument) -> str:
        if not obj.reviewed_by:
            return ""
        return obj.reviewed_by.full_name or obj.reviewed_by.phone


class RiderDocumentUploadSerializer(serializers.Serializer):
    rider_id = serializers.UUIDField(required=False)
    doc_type = serializers.ChoiceField(
        choices=RiderDocument.DocumentType.choices,
        required=False,
        default=RiderDocument.DocumentType.OTHER,
    )
    title = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    file = serializers.FileField(required=False, allow_null=True)
    external_url = serializers.URLField(required=False, allow_blank=True, default="")
    document_number = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    expires_at = serializers.DateField(required=False, allow_null=True)
    status = serializers.ChoiceField(choices=RiderDocument.Status.choices, required=False)
    review_note = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        has_files = bool(self.context.get("has_files"))
        if not has_files and not attrs.get("file") and not (attrs.get("external_url") or "").strip():
            raise serializers.ValidationError({"file": "يرجى إرفاق ملف المستند أو إدخال رابط المستند."})
        return attrs


class AdminRiderDocumentReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=RiderDocument.Status.choices, required=False)
    review_note = serializers.CharField(required=False, allow_blank=True)
    title = serializers.CharField(max_length=150, required=False, allow_blank=True)
    doc_type = serializers.ChoiceField(choices=RiderDocument.DocumentType.choices, required=False)
    document_number = serializers.CharField(max_length=80, required=False, allow_blank=True)
    expires_at = serializers.DateField(required=False, allow_null=True)
    file = serializers.FileField(required=False, allow_null=True)
    external_url = serializers.URLField(required=False, allow_blank=True)


class AdminRiderListSerializer(serializers.ModelSerializer):
    user_id = serializers.UUIDField(source="user.id", read_only=True)
    phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    user_is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    avatar_url = serializers.SerializerMethodField()
    deliveries_count = serializers.SerializerMethodField()
    completed_deliveries_count = serializers.SerializerMethodField()
    active_deliveries_count = serializers.SerializerMethodField()
    wallet_id = serializers.SerializerMethodField()
    wallet_balance_iqd = serializers.SerializerMethodField()
    documents_count = serializers.SerializerMethodField()
    approved_documents_count = serializers.SerializerMethodField()
    pending_documents_count = serializers.SerializerMethodField()
    rejected_documents_count = serializers.SerializerMethodField()
    active_sessions_count = serializers.SerializerMethodField()

    class Meta:
        model = RiderProfile
        fields = [
            "id",
            "user_id",
            "phone",
            "email",
            "full_name",
            "user_is_active",
            "status",
            "vehicle_type",
            "plate_number",
            "city_name",
            "working_areas",
            "working_zone_ids",
            "national_id_number",
            "admin_notes",
            "avatar_url",
            "is_online",
            "rating_avg",
            "last_seen_at",
            "rejection_reason",
            "appeal_note",
            "deliveries_count",
            "completed_deliveries_count",
            "active_deliveries_count",
            "wallet_id",
            "wallet_balance_iqd",
            "documents_count",
            "approved_documents_count",
            "pending_documents_count",
            "rejected_documents_count",
            "active_sessions_count",
            "created_at",
            "updated_at",
        ]

    def get_phone(self, obj: RiderProfile) -> str:
        req = self.context.get("request")
        viewer = getattr(req, "user", None) if req is not None else None
        return mask_phone_for_viewer(obj.user.phone, viewer)

    def get_email(self, obj: RiderProfile) -> str | None:
        from apps.accounts.rbac import mask_email_address

        return mask_email_address(obj.user.email) if obj.user.email else None

    def get_avatar_url(self, obj: RiderProfile) -> str:
        if obj.avatar:
            try:
                return obj.avatar.url
            except Exception:
                return ""
        return ""

    def _get_rider_wallet(self, obj: RiderProfile) -> Wallet | None:
        for w in obj.user.wallets.all():
            if w.wallet_type == Wallet.WalletType.RIDER:
                return w
        return None

    def get_deliveries_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "deliveries_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.assigned_orders.count()

    def get_completed_deliveries_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "completed_deliveries_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.assigned_orders.filter(
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED]
        ).count()

    def get_active_deliveries_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "active_deliveries_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.assigned_orders.filter(
            status__in=[
                Order.Status.RIDER_ASSIGNED,
                Order.Status.EN_ROUTE_TO_PICKUP,
                Order.Status.ARRIVED_AT_PICKUP,
                Order.Status.PICKED_UP,
                Order.Status.EN_ROUTE_TO_CUSTOMER,
            ]
        ).count()

    def get_wallet_id(self, obj: RiderProfile) -> str | None:
        wallet = self._get_rider_wallet(obj)
        return str(wallet.id) if wallet else None

    def get_wallet_balance_iqd(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "wallet_balance_iqd_ann", None)
        if ann is not None:
            return int(ann)
        wallet = self._get_rider_wallet(obj)
        return int(wallet.available_balance_iqd) if wallet else 0

    def get_documents_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "documents_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.documents.count()

    def get_approved_documents_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "approved_documents_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.documents.filter(status=RiderDocument.Status.APPROVED).count()

    def get_pending_documents_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "pending_documents_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.documents.filter(status=RiderDocument.Status.PENDING).count()

    def get_rejected_documents_count(self, obj: RiderProfile) -> int:
        ann = getattr(obj, "rejected_documents_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.documents.filter(status=RiderDocument.Status.REJECTED).count()

    def get_active_sessions_count(self, obj: RiderProfile) -> int:
        now = timezone.now()
        return sum(
            1
            for s in obj.user.sessions.all()
            if s.revoked_at is None and s.expires_at > now
        )


class AdminRiderWriteSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    password = serializers.CharField(min_length=8, max_length=128, required=False, allow_blank=True)
    vehicle_type = serializers.CharField(max_length=40, required=False, allow_blank=True)
    plate_number = serializers.CharField(max_length=40, required=False, allow_blank=True)
    city_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    working_areas = serializers.ListField(
        child=serializers.CharField(max_length=80), required=False
    )
    working_zone_ids = serializers.ListField(
        child=serializers.CharField(max_length=80), required=False
    )
    national_id_number = serializers.CharField(max_length=50, required=False, allow_blank=True)
    admin_notes = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=RiderProfile.Status.choices, required=False)
    rejection_reason = serializers.CharField(required=False, allow_blank=True)
    is_online = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)

    def validate(self, attrs):
        is_create = self.instance is None
        exclude_user_pk = self.instance.user_id if self.instance is not None else None

        if is_create:
            if not (attrs.get("full_name") or "").strip():
                raise serializers.ValidationError({"full_name": "اسم المندوب مطلوب."})
            if not (attrs.get("phone") or "").strip():
                raise serializers.ValidationError({"phone": "رقم الهاتف مطلوب."})

        if "full_name" in attrs:
            full_name = attrs["full_name"].strip()
            if not full_name:
                raise serializers.ValidationError({"full_name": "اسم المندوب لا يمكن أن يكون فارغاً."})
            attrs["full_name"] = full_name

        if "phone" in attrs:
            phone = attrs["phone"].strip()
            if not phone:
                raise serializers.ValidationError({"phone": "رقم الهاتف لا يمكن أن يكون فارغاً."})
            qs = User.objects.filter(phone=phone)
            if exclude_user_pk:
                qs = qs.exclude(pk=exclude_user_pk)
            if qs.exists():
                raise serializers.ValidationError({"phone": "رقم الهاتف مستخدم مسبقاً لحساب آخر."})
            attrs["phone"] = phone

        if "email" in attrs:
            raw_email = (attrs.get("email") or "").strip()
            email_val = raw_email if raw_email else None
            if email_val:
                qs = User.objects.filter(email__iexact=email_val)
                if exclude_user_pk:
                    qs = qs.exclude(pk=exclude_user_pk)
                if qs.exists():
                    raise serializers.ValidationError({"email": "البريد الإلكتروني مستخدم مسبقاً لحساب آخر."})
            attrs["email"] = email_val

        return attrs


class AdminRiderPasswordResetSerializer(serializers.Serializer):
    new_password = serializers.CharField(min_length=8, max_length=128)
    revoke_sessions = serializers.BooleanField(default=True, required=False)


class AdminRiderBulkStatusSerializer(serializers.Serializer):
    rider_ids = serializers.ListField(child=serializers.UUIDField(), min_length=1)
    status = serializers.ChoiceField(
        choices=[
            RiderProfile.Status.ACTIVE,
            RiderProfile.Status.SUSPENDED,
            RiderProfile.Status.REJECTED,
        ]
    )
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default="")


class AdminMFAToggleSerializer(serializers.Serializer):
    enabled = serializers.BooleanField()


class AdminCustomerSerializer(serializers.ModelSerializer):
    phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()
    loyalty_tier = serializers.SerializerMethodField()
    marketing_opt_in = serializers.SerializerMethodField()
    city_name = serializers.SerializerMethodField()
    default_address = serializers.SerializerMethodField()
    default_lat = serializers.SerializerMethodField()
    default_lng = serializers.SerializerMethodField()
    has_location = serializers.SerializerMethodField()
    admin_notes = serializers.SerializerMethodField()
    is_verified = serializers.SerializerMethodField()
    orders_count = serializers.SerializerMethodField()
    valid_orders_count = serializers.SerializerMethodField()
    completed_orders_count = serializers.SerializerMethodField()
    cancelled_orders_count = serializers.SerializerMethodField()
    total_spent_iqd = serializers.SerializerMethodField()
    last_order_at = serializers.SerializerMethodField()
    tier_promoted_at = serializers.SerializerMethodField()
    tier_discount_percent = serializers.SerializerMethodField()
    tier_discount_expires_at = serializers.SerializerMethodField()
    has_active_tier_discount = serializers.SerializerMethodField()
    tier_discount_remaining_hours = serializers.SerializerMethodField()
    tier_progress = serializers.SerializerMethodField()
    wallet_id = serializers.SerializerMethodField()
    wallet_balance_iqd = serializers.SerializerMethodField()
    loyalty_points = serializers.SerializerMethodField()
    open_tickets_count = serializers.SerializerMethodField()
    active_sessions_count = serializers.SerializerMethodField()
    push_devices_count = serializers.SerializerMethodField()
    push_status = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "email",
            "full_name",
            "preferred_language",
            "is_active",
            "roles",
            "loyalty_tier",
            "marketing_opt_in",
            "city_name",
            "default_address",
            "default_lat",
            "default_lng",
            "has_location",
            "admin_notes",
            "is_verified",
            "orders_count",
            "valid_orders_count",
            "completed_orders_count",
            "cancelled_orders_count",
            "total_spent_iqd",
            "last_order_at",
            "tier_promoted_at",
            "tier_discount_percent",
            "tier_discount_expires_at",
            "has_active_tier_discount",
            "tier_discount_remaining_hours",
            "tier_progress",
            "wallet_id",
            "wallet_balance_iqd",
            "loyalty_points",
            "open_tickets_count",
            "active_sessions_count",
            "push_devices_count",
            "push_status",
            "created_at",
            "updated_at",
        ]

    def get_phone(self, obj: User) -> str:
        req = self.context.get("request")
        viewer = getattr(req, "user", None) if req is not None else None
        return mask_phone_for_viewer(obj.phone, viewer)

    def get_email(self, obj: User) -> str | None:
        from apps.accounts.rbac import mask_email_address

        return mask_email_address(obj.email) if obj.email else None

    def get_push_devices_count(self, obj: User) -> int:
        return obj.device_tokens.filter(is_active=True, revoked_at__isnull=True).count()

    def get_push_status(self, obj: User) -> str:
        count = obj.device_tokens.filter(is_active=True, revoked_at__isnull=True).count()
        if count <= 0:
            return "NO_DEVICE"
        from apps.support.models import FeatureFlag

        flag = FeatureFlag.objects.filter(key__in=["push_notifications_enabled", "enable_push_notifications"]).first()
        if flag is not None and not flag.is_enabled:
            return "NEEDS_ACTION"
        return "READY"

    def _get_profile(self, obj: User) -> CustomerProfile | None:
        return getattr(obj, "customer_profile", None)

    def _get_customer_wallet(self, obj: User) -> Wallet | None:
        for wallet in obj.wallets.all():
            if wallet.wallet_type == Wallet.WalletType.CUSTOMER:
                return wallet
        return None

    def get_roles(self, obj: User) -> list[str]:
        return sorted(obj.role_codes)

    def get_loyalty_tier(self, obj: User) -> str:
        profile = self._get_profile(obj)
        return profile.loyalty_tier if profile else CustomerProfile.LoyaltyTier.STANDARD

    def get_marketing_opt_in(self, obj: User) -> bool:
        profile = self._get_profile(obj)
        return profile.marketing_opt_in if profile else True

    def get_city_name(self, obj: User) -> str:
        profile = self._get_profile(obj)
        return profile.city_name if profile else ""

    def get_default_address(self, obj: User) -> str:
        profile = self._get_profile(obj)
        return profile.default_address if profile else ""

    def get_default_lat(self, obj: User) -> float | None:
        profile = self._get_profile(obj)
        if profile and profile.default_lat is not None:
            return float(profile.default_lat)
        return None

    def get_default_lng(self, obj: User) -> float | None:
        profile = self._get_profile(obj)
        if profile and profile.default_lng is not None:
            return float(profile.default_lng)
        return None

    def get_has_location(self, obj: User) -> bool:
        profile = self._get_profile(obj)
        return bool(
            profile and profile.default_lat is not None and profile.default_lng is not None
        )

    def get_admin_notes(self, obj: User) -> str:
        profile = self._get_profile(obj)
        return profile.admin_notes if profile else ""

    def get_is_verified(self, obj: User) -> bool:
        profile = self._get_profile(obj)
        return profile.is_verified if profile else True

    def get_orders_count(self, obj: User) -> int:
        ann = getattr(obj, "orders_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.customer_orders.count()

    def get_valid_orders_count(self, obj: User) -> int:
        return max(0, self.get_orders_count(obj) - self.get_cancelled_orders_count(obj))

    def get_tier_promoted_at(self, obj: User):
        profile = self._get_profile(obj)
        return profile.tier_promoted_at if profile else None

    def get_has_active_tier_discount(self, obj: User) -> bool:
        profile = self._get_profile(obj)
        return profile.has_active_tier_discount if profile else False

    def get_tier_discount_percent(self, obj: User) -> int:
        profile = self._get_profile(obj)
        if profile and profile.has_active_tier_discount:
            return int(profile.tier_discount_percent)
        return 0

    def get_tier_discount_expires_at(self, obj: User):
        profile = self._get_profile(obj)
        if profile and profile.has_active_tier_discount:
            return profile.tier_discount_expires_at
        return None

    def get_tier_discount_remaining_hours(self, obj: User) -> float:
        profile = self._get_profile(obj)
        if profile and profile.has_active_tier_discount and profile.tier_discount_expires_at:
            remaining_s = max(
                0.0, (profile.tier_discount_expires_at - timezone.now()).total_seconds()
            )
            return round(remaining_s / 3600.0, 1)
        return 0.0

    def get_tier_progress(self, obj: User) -> dict:
        return get_tier_progress(self.get_valid_orders_count(obj), self.get_loyalty_tier(obj))

    def get_completed_orders_count(self, obj: User) -> int:
        ann = getattr(obj, "completed_orders_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.customer_orders.filter(
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED]
        ).count()

    def get_cancelled_orders_count(self, obj: User) -> int:
        ann = getattr(obj, "cancelled_orders_count_ann", None)
        if ann is not None:
            return int(ann)
        return obj.customer_orders.filter(
            status__in=[Order.Status.CANCELLED, Order.Status.FAILED]
        ).count()

    def get_total_spent_iqd(self, obj: User) -> int:
        ann = getattr(obj, "total_spent_iqd_ann", None)
        if ann is not None:
            return int(ann)
        total = 0
        for order in obj.customer_orders.all():
            if order.status not in {Order.Status.CANCELLED, Order.Status.FAILED}:
                total += int(order.total_iqd or 0)
        return total

    def get_last_order_at(self, obj: User):
        ann = getattr(obj, "last_order_at_ann", None)
        if ann is not None:
            return ann
        latest = obj.customer_orders.order_by("-created_at").values_list("created_at", flat=True).first()
        return latest

    def get_wallet_id(self, obj: User) -> str | None:
        wallet = self._get_customer_wallet(obj)
        return str(wallet.id) if wallet else None

    def get_wallet_balance_iqd(self, obj: User) -> int:
        ann = getattr(obj, "wallet_balance_iqd_ann", None)
        if ann is not None:
            return int(ann)
        wallet = self._get_customer_wallet(obj)
        return int(wallet.available_balance_iqd) if wallet else 0

    def get_loyalty_points(self, obj: User) -> int:
        loyalty = getattr(obj, "loyalty_account", None)
        return int(loyalty.points_balance) if loyalty else 0

    def get_open_tickets_count(self, obj: User) -> int:
        return sum(
            1 for ticket in obj.support_tickets.all() if ticket.status in {"OPEN", "IN_PROGRESS"}
        )

    def get_active_sessions_count(self, obj: User) -> int:
        now = timezone.now()
        return sum(
            1
            for session in obj.sessions.all()
            if session.revoked_at is None and session.expires_at > now
        )


class AdminCustomerWriteSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    preferred_language = serializers.ChoiceField(choices=User.Language.choices, required=False)
    is_active = serializers.BooleanField(required=False)
    loyalty_tier = serializers.ChoiceField(choices=CustomerProfile.LoyaltyTier.choices, required=False)
    marketing_opt_in = serializers.BooleanField(required=False)
    city_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    default_address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    default_lat = serializers.FloatField(required=False, allow_null=True, min_value=-90.0, max_value=90.0)
    default_lng = serializers.FloatField(required=False, allow_null=True, min_value=-180.0, max_value=180.0)
    admin_notes = serializers.CharField(required=False, allow_blank=True)
    is_verified = serializers.BooleanField(required=False)

    def validate(self, attrs):
        is_create = self.instance is None
        exclude_pk = self.instance.pk if self.instance is not None else None

        if is_create:
            if not (attrs.get("full_name") or "").strip():
                raise serializers.ValidationError({"full_name": "اسم العميل مطلوب."})
            if not (attrs.get("phone") or "").strip():
                raise serializers.ValidationError({"phone": "رقم الهاتف مطلوب."})

        if "full_name" in attrs:
            full_name = attrs["full_name"].strip()
            if not full_name:
                raise serializers.ValidationError({"full_name": "اسم العميل لا يمكن أن يكون فارغاً."})
            attrs["full_name"] = full_name

        if "phone" in attrs:
            phone = attrs["phone"].strip()
            if not phone:
                raise serializers.ValidationError({"phone": "رقم الهاتف لا يمكن أن يكون فارغاً."})
            qs = User.objects.filter(phone=phone)
            if exclude_pk:
                qs = qs.exclude(pk=exclude_pk)
            if qs.exists():
                raise serializers.ValidationError({"phone": "رقم الهاتف مستخدم مسبقاً لحساب آخر."})
            attrs["phone"] = phone

        if "email" in attrs:
            raw_email = (attrs.get("email") or "").strip()
            email_val = raw_email if raw_email else None
            if email_val:
                qs = User.objects.filter(email__iexact=email_val)
                if exclude_pk:
                    qs = qs.exclude(pk=exclude_pk)
                if qs.exists():
                    raise serializers.ValidationError({"email": "البريد الإلكتروني مستخدم مسبقاً لحساب آخر."})
            attrs["email"] = email_val

        return attrs


class AdminCustomerWalletAdjustSerializer(serializers.Serializer):
    entry_type = serializers.ChoiceField(
        choices=["CREDIT", "DEBIT", "TOPUP", "REFUND", "ADJUSTMENT"]
    )
    amount_iqd = serializers.IntegerField()
    description = serializers.CharField(max_length=255)

    def validate(self, attrs):
        amount = attrs["amount_iqd"]
        entry_type = attrs["entry_type"]
        if amount == 0:
            raise serializers.ValidationError({"amount_iqd": "المبلغ يجب ألا يساوي صفراً."})
        if entry_type == "DEBIT":
            attrs["amount_iqd"] = -abs(amount)
        elif entry_type in {"CREDIT", "TOPUP", "REFUND"}:
            attrs["amount_iqd"] = abs(amount)
        return attrs


class AdminCustomerLoyaltyAdjustSerializer(serializers.Serializer):
    points_delta = serializers.IntegerField()
    reason = serializers.CharField(max_length=120)

    def validate_points_delta(self, value: int) -> int:
        if value == 0:
            raise serializers.ValidationError("عدد النقاط يجب ألا يساوي صفراً.")
        return value


class AdminCustomerNotifySerializer(serializers.Serializer):
    channel = serializers.ChoiceField(
        choices=NotificationTemplate.Channel.choices,
        default=NotificationTemplate.Channel.PUSH,
    )
    title_ar = serializers.CharField(max_length=160)
    body_ar = serializers.CharField()


class AdminCustomerBulkStatusSerializer(serializers.Serializer):
    customer_ids = serializers.ListField(child=serializers.UUIDField(), min_length=1)
    is_active = serializers.BooleanField()
