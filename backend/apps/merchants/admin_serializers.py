"""Admin CRM serializers for managing Merchant Stores, Branches, Owners, Hours & Staff."""

from rest_framework import serializers

from apps.accounts.models import MerchantProfile
from apps.merchants.models import MerchantStaff, MerchantStore, StoreBranch
from apps.merchants.serializers import StoreBranchSerializer, StoreHourSerializer


class AdminStoreBranchDetailSerializer(StoreBranchSerializer):
    """Store branch serializer enriched with 7-day working hours."""

    hours = StoreHourSerializer(many=True, read_only=True)

    class Meta(StoreBranchSerializer.Meta):
        fields = StoreBranchSerializer.Meta.fields + ["hours"]


class AdminMerchantStoreSerializer(serializers.ModelSerializer):
    """Enriched store serializer for admin CRM list & detail endpoints."""

    logo_display_url = serializers.SerializerMethodField()
    cover_display_url = serializers.SerializerMethodField()
    owner_user_id = serializers.UUIDField(source="merchant.user.id", read_only=True)
    owner_name = serializers.CharField(source="merchant.user.full_name", read_only=True)
    owner_phone = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField()
    owner_email = serializers.SerializerMethodField()
    owner_is_active = serializers.BooleanField(source="merchant.user.is_active", read_only=True)
    merchant_status = serializers.CharField(source="merchant.status", read_only=True)
    license_ref = serializers.CharField(source="merchant.license_ref", read_only=True)
    verified_at = serializers.DateTimeField(source="merchant.verified_at", read_only=True)

    branches_count = serializers.IntegerField(read_only=True, default=0)
    active_branches_count = serializers.IntegerField(read_only=True, default=0)
    products_count = serializers.IntegerField(read_only=True, default=0)
    orders_count = serializers.IntegerField(read_only=True, default=0)
    completed_orders_count = serializers.IntegerField(read_only=True, default=0)
    total_sales_iqd = serializers.IntegerField(read_only=True, default=0)
    wallet_balance_iqd = serializers.IntegerField(read_only=True, default=0)
    staff_count = serializers.IntegerField(read_only=True, default=0)
    branches = AdminStoreBranchDetailSerializer(many=True, read_only=True)

    class Meta:
        model = MerchantStore
        fields = [
            "id",
            "merchant",
            "store_type",
            "section_key",
            "name_ar",
            "name_en",
            "description_ar",
            "phone",
            "logo_url",
            "cover_url",
            "logo_display_url",
            "cover_display_url",
            "commission_rate_percent",
            "sales_markup_enabled",
            "sales_markup_percent",
            "is_active",
            "is_featured",
            "is_accepting_orders",
            "admin_notes",
            "suspension_reason",
            "rating_avg",
            "owner_user_id",
            "owner_name",
            "owner_phone",
            "owner_email",
            "owner_is_active",
            "merchant_status",
            "license_ref",
            "verified_at",
            "branches_count",
            "active_branches_count",
            "products_count",
            "orders_count",
            "completed_orders_count",
            "total_sales_iqd",
            "wallet_balance_iqd",
            "staff_count",
            "branches",
            "created_at",
            "updated_at",
        ]

    def get_owner_phone(self, obj: MerchantStore) -> str:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.merchant.user.phone) if obj.merchant and obj.merchant.user else ""

    def get_phone(self, obj: MerchantStore) -> str:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.phone)

    def get_owner_email(self, obj: MerchantStore) -> str | None:
        from apps.accounts.rbac import mask_email_address

        return mask_email_address(obj.merchant.user.email) if obj.merchant and obj.merchant.user and obj.merchant.user.email else None

    def get_logo_display_url(self, obj: MerchantStore) -> str:
        if obj.logo:
            try:
                return obj.logo.url
            except ValueError:
                pass
        return obj.logo_url or ""

    def get_cover_display_url(self, obj: MerchantStore) -> str:
        if obj.cover:
            try:
                return obj.cover.url
            except ValueError:
                pass
        return obj.cover_url or ""


class AdminMerchantStoreWriteSerializer(serializers.Serializer):
    """Validates admin creation and update payloads for store, owner, and optional main branch."""

    store_type = serializers.ChoiceField(
        choices=MerchantStore.StoreType.choices,
        default=MerchantStore.StoreType.RESTAURANT,
        required=False,
    )
    section_key = serializers.CharField(max_length=120, required=False, allow_blank=True)
    name_ar = serializers.CharField(max_length=150, required=False)
    name_en = serializers.CharField(max_length=150, required=False, allow_blank=True)
    description_ar = serializers.CharField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=24, required=False, allow_blank=True)
    commission_rate_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    sales_markup_enabled = serializers.BooleanField(required=False, default=False)
    sales_markup_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=0,
        max_value=500,
    )
    is_active = serializers.BooleanField(required=False)
    is_featured = serializers.BooleanField(required=False)
    is_accepting_orders = serializers.BooleanField(required=False)
    admin_notes = serializers.CharField(required=False, allow_blank=True)
    suspension_reason = serializers.CharField(required=False, allow_blank=True)

    # Owner / Merchant Account fields
    owner_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    owner_phone = serializers.CharField(max_length=20, required=False)
    owner_email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    owner_password = serializers.CharField(
        max_length=128, required=False, allow_blank=True, write_only=True
    )
    owner_is_active = serializers.BooleanField(required=False)
    license_ref = serializers.CharField(max_length=100, required=False, allow_blank=True)
    merchant_status = serializers.ChoiceField(
        choices=MerchantProfile.Status.choices, required=False
    )

    # Optional initial main branch fields on create
    branch_city = serializers.UUIDField(required=False, allow_null=True)
    branch_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    branch_address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    branch_lat = serializers.DecimalField(max_digits=9, decimal_places=6, required=False)
    branch_lng = serializers.DecimalField(max_digits=9, decimal_places=6, required=False)
    branch_delivery_fee_iqd = serializers.IntegerField(min_value=0, required=False)
    branch_min_order_iqd = serializers.IntegerField(min_value=0, required=False)
    branch_prep_time_minutes = serializers.IntegerField(min_value=1, max_value=240, required=False)

    def validate(self, attrs):
        if self.instance is None:
            if not (attrs.get("name_ar") or "").strip():
                raise serializers.ValidationError({"name_ar": "اسم المطعم أو المتجر مطلوب."})
            if not (attrs.get("owner_phone") or "").strip():
                raise serializers.ValidationError({"owner_phone": "رقم هاتف مالك المتجر مطلوب."})
        return attrs


class AdminMerchantPasswordResetSerializer(serializers.Serializer):
    new_password = serializers.CharField(min_length=8, max_length=128)
    revoke_sessions = serializers.BooleanField(default=True)


class AdminMerchantBulkStatusSerializer(serializers.Serializer):
    ACTION_CHOICES = [
        ("ACTIVATE", "تفعيل"),
        ("SUSPEND", "إيقاف"),
        ("FEATURE", "تمييز"),
        ("UNFEATURE", "إلغاء التمييز"),
        ("OPEN_ORDERS", "فتح استقبال الطلبات"),
        ("CLOSE_ORDERS", "إغلاق استقبال الطلبات"),
    ]
    store_ids = serializers.ListField(
        child=serializers.UUIDField(),
        min_length=1,
    )
    action = serializers.ChoiceField(choices=ACTION_CHOICES)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class AdminMerchantWalletAdjustSerializer(serializers.Serializer):
    ENTRY_CHOICES = [
        ("CREDIT", "إيداع"),
        ("DEBIT", "خصم"),
        ("TOPUP", "شحن"),
        ("SETTLEMENT", "تسوية"),
        ("ADJUSTMENT", "تعديل إداري"),
    ]
    entry_type = serializers.ChoiceField(choices=ENTRY_CHOICES)
    amount_iqd = serializers.IntegerField(min_value=1)
    description = serializers.CharField(max_length=255)


class AdminMerchantNotifySerializer(serializers.Serializer):
    channel = serializers.ChoiceField(choices=["PUSH", "SMS", "EMAIL"], default="PUSH")
    title_ar = serializers.CharField(max_length=180)
    body_ar = serializers.CharField(max_length=1000)


class AdminMerchantStaffCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(max_length=128, required=False, allow_blank=True)
    staff_role = serializers.ChoiceField(
        choices=MerchantStaff.StaffRole.choices,
        default=MerchantStaff.StaffRole.MANAGER,
    )
    branch = serializers.UUIDField(required=False, allow_null=True)


class AdminBranchHourItemSerializer(serializers.Serializer):
    day_of_week = serializers.IntegerField(min_value=0, max_value=6)
    open_time = serializers.TimeField()
    close_time = serializers.TimeField()
    is_closed = serializers.BooleanField(default=False)


class AdminBranchHoursBulkSerializer(serializers.Serializer):
    hours = AdminBranchHourItemSerializer(many=True, min_length=1, max_length=7)
