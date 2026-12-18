"""Geography (Cities, Districts, Geofences, Addresses) and Merchant Store models."""

from django.conf import settings
from django.db import models

from apps.accounts.models import MerchantProfile
from apps.common.models import UUIDTimeStampedModel


class City(UUIDTimeStampedModel):
    name_ar = models.CharField(max_length=100)
    name_en = models.CharField(max_length=100, unique=True)
    governorate_ar = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "merchants_cities"
        ordering = ["name_en"]

    def __str__(self) -> str:
        return self.name_ar


class District(UUIDTimeStampedModel):
    city = models.ForeignKey(City, on_delete=models.CASCADE, related_name="districts")
    name_ar = models.CharField(max_length=100)
    name_en = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "merchants_districts"
        constraints = [
            models.UniqueConstraint(fields=["city", "name_en"], name="uniq_district_city_en")
        ]

    def __str__(self) -> str:
        return f"{self.city.name_ar} - {self.name_ar}"


class Geofence(UUIDTimeStampedModel):
    city = models.ForeignKey(City, on_delete=models.CASCADE, related_name="geofences")
    district = models.ForeignKey(
        District, on_delete=models.SET_NULL, null=True, blank=True, related_name="geofences"
    )
    name = models.CharField(max_length=120)
    polygon_geojson = models.JSONField(default=dict)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "merchants_geofences"


class Address(UUIDTimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="addresses"
    )
    city = models.ForeignKey(City, on_delete=models.PROTECT, related_name="addresses")
    district = models.ForeignKey(
        District, on_delete=models.SET_NULL, null=True, blank=True, related_name="addresses"
    )
    label = models.CharField(max_length=80)
    street = models.CharField(max_length=200)
    building = models.CharField(max_length=80, blank=True)
    floor = models.CharField(max_length=40, blank=True)
    notes = models.TextField(blank=True)
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)
    is_default = models.BooleanField(default=False)

    class Meta:
        db_table = "merchants_addresses"
        indexes = [models.Index(fields=["user", "is_default"], name="idx_addr_user_default")]


class SavedLocation(UUIDTimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_locations"
    )
    title = models.CharField(max_length=120)
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)
    formatted_address = models.CharField(max_length=255, blank=True)
    place_ref = models.CharField(max_length=120, blank=True)

    class Meta:
        db_table = "merchants_saved_locations"


class MerchantStore(UUIDTimeStampedModel):
    class StoreType(models.TextChoices):
        RESTAURANT = "RESTAURANT", "مطعم"
        MARKET = "MARKET", "سوق"
        SUPERMARKET = "SUPERMARKET", "سوبر ماركت"
        GROCERY = "GROCERY", "بقالة"
        OTHER = "OTHER", "أخرى"

    merchant = models.ForeignKey(MerchantProfile, on_delete=models.CASCADE, related_name="stores")
    store_type = models.CharField(max_length=20, choices=StoreType.choices, default=StoreType.RESTAURANT)
    section_key = models.CharField(max_length=120, blank=True, default="", db_index=True)
    name_ar = models.CharField(max_length=150)
    name_en = models.CharField(max_length=150, blank=True)
    description_ar = models.TextField(blank=True)
    phone = models.CharField(max_length=24, blank=True, default="")
    logo = models.FileField(upload_to="store_logos/%Y/%m/", null=True, blank=True)
    cover = models.FileField(upload_to="store_covers/%Y/%m/", null=True, blank=True)
    logo_url = models.URLField(blank=True)
    cover_url = models.URLField(blank=True)
    commission_rate_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    sales_markup_enabled = models.BooleanField(default=False)
    sales_markup_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    is_accepting_orders = models.BooleanField(default=True)
    admin_notes = models.TextField(blank=True, default="")
    suspension_reason = models.TextField(blank=True, default="")
    rating_avg = models.DecimalField(max_digits=3, decimal_places=2, default=0)

    def apply_sales_markup(self, price_iqd: int | None) -> int | None:
        """Apply platform sales markup percentage to a merchant base price when enabled."""
        if price_iqd is None:
            return None
        if not self.sales_markup_enabled or not self.sales_markup_percent or self.sales_markup_percent <= 0:
            return int(price_iqd)
        return int(round(float(price_iqd) * (1.0 + float(self.sales_markup_percent) / 100.0)))

    class Meta:
        db_table = "merchants_stores"
        indexes = [
            models.Index(fields=["store_type", "is_active", "is_featured"], name="idx_store_filter")
        ]

    def __str__(self) -> str:
        return self.name_ar


class StoreBranch(UUIDTimeStampedModel):
    store = models.ForeignKey(MerchantStore, on_delete=models.CASCADE, related_name="branches")
    city = models.ForeignKey(City, on_delete=models.PROTECT, related_name="store_branches")
    district = models.ForeignKey(
        District, on_delete=models.SET_NULL, null=True, blank=True, related_name="store_branches"
    )
    name = models.CharField(max_length=150)
    address_text = models.CharField(max_length=255)
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)
    prep_time_minutes = models.PositiveSmallIntegerField(default=20)
    min_order_iqd = models.BigIntegerField(default=0)
    delivery_fee_iqd = models.BigIntegerField(default=2000)
    is_paused = models.BooleanField(default=False)
    is_open_override = models.BooleanField(null=True, blank=True)

    class Meta:
        db_table = "merchants_store_branches"
        indexes = [
            models.Index(fields=["store", "city", "is_paused"], name="idx_branch_store_city")
        ]

    def __str__(self) -> str:
        return f"{self.store.name_ar} - {self.name}"


class StoreHour(UUIDTimeStampedModel):
    branch = models.ForeignKey(StoreBranch, on_delete=models.CASCADE, related_name="hours")
    day_of_week = models.PositiveSmallIntegerField()  # 0=Monday .. 6=Sunday
    open_time = models.TimeField()
    close_time = models.TimeField()
    is_closed = models.BooleanField(default=False)

    class Meta:
        db_table = "merchants_store_hours"
        constraints = [
            models.UniqueConstraint(fields=["branch", "day_of_week"], name="uniq_branch_day")
        ]


class ServiceArea(UUIDTimeStampedModel):
    branch = models.ForeignKey(StoreBranch, on_delete=models.CASCADE, related_name="service_areas")
    geofence = models.ForeignKey(Geofence, on_delete=models.CASCADE, related_name="service_areas")
    delivery_fee_override_iqd = models.BigIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "merchants_service_areas"


class MerchantStaff(UUIDTimeStampedModel):
    class StaffRole(models.TextChoices):
        MANAGER = "MANAGER", "مدير فرع/متجر"
        CATALOG_EDITOR = "CATALOG_EDITOR", "محرر كتالوج"
        ORDER_OPERATOR = "ORDER_OPERATOR", "مشغل طلبات"

    store = models.ForeignKey(MerchantStore, on_delete=models.CASCADE, related_name="staff_members")
    branch = models.ForeignKey(
        StoreBranch, on_delete=models.SET_NULL, null=True, blank=True, related_name="staff_members"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="merchant_employments"
    )
    staff_role = models.CharField(
        max_length=24, choices=StaffRole.choices, default=StaffRole.ORDER_OPERATOR
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "merchants_staff"
        constraints = [
            models.UniqueConstraint(fields=["store", "user"], name="uniq_merchant_store_staff")
        ]
