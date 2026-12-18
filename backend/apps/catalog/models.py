"""Catalog, Variants, Options, Inventory, and Immutable Stock Movements models."""

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models
from django.db.models import Q

from apps.common.models import UUIDTimeStampedModel
from apps.merchants.models import MerchantStore, StoreBranch


class Category(UUIDTimeStampedModel):
    store = models.ForeignKey(
        MerchantStore, on_delete=models.CASCADE, null=True, blank=True, related_name="categories"
    )
    parent = models.ForeignKey(
        "self", on_delete=models.CASCADE, null=True, blank=True, related_name="children"
    )
    name_ar = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "catalog_categories"
        ordering = ["sort_order", "name_ar"]

    def __str__(self) -> str:
        return self.name_ar


class Product(UUIDTimeStampedModel):
    store = models.ForeignKey(MerchantStore, on_delete=models.CASCADE, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name_ar = models.CharField(max_length=160)
    name_en = models.CharField(max_length=160, blank=True)
    description_ar = models.TextField(blank=True)
    sku = models.CharField(max_length=80, blank=True, db_index=True)
    barcode = models.CharField(max_length=80, blank=True, db_index=True)
    base_price_iqd = models.BigIntegerField()
    sale_price_iqd = models.BigIntegerField(null=True, blank=True)
    is_available = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "catalog_products"
        ordering = ["sort_order", "name_ar"]
        constraints = [
            models.CheckConstraint(
                condition=Q(base_price_iqd__gte=0),
                name="chk_product_base_price_non_neg",
            ),
            models.CheckConstraint(
                condition=Q(sale_price_iqd__isnull=True) | Q(sale_price_iqd__gte=0),
                name="chk_product_sale_price_non_neg",
            ),
        ]
        indexes = [
            models.Index(fields=["store", "category", "is_available"], name="idx_prod_store_cat")
        ]

    def __str__(self) -> str:
        return self.name_ar


class ProductImage(UUIDTimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    image_url = models.URLField()
    is_primary = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "catalog_product_images"
        ordering = ["-is_primary", "sort_order"]


class ProductVariant(UUIDTimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    name_ar = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120, blank=True)
    sku = models.CharField(max_length=80, blank=True)
    price_delta_iqd = models.BigIntegerField(default=0)
    is_available = models.BooleanField(default=True)

    class Meta:
        db_table = "catalog_product_variants"


class ProductOption(UUIDTimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="options")
    group_name_ar = models.CharField(max_length=120)
    option_name_ar = models.CharField(max_length=120)
    is_required = models.BooleanField(default=False)
    max_select = models.PositiveSmallIntegerField(default=1)
    price_delta_iqd = models.BigIntegerField(default=0)
    is_available = models.BooleanField(default=True)

    class Meta:
        db_table = "catalog_product_options"


class Inventory(UUIDTimeStampedModel):
    branch = models.ForeignKey(StoreBranch, on_delete=models.CASCADE, related_name="inventory_items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="inventory_items")
    variant = models.ForeignKey(
        ProductVariant, on_delete=models.CASCADE, null=True, blank=True, related_name="inventory_items"
    )
    quantity_on_hand = models.IntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)
    track_inventory = models.BooleanField(default=True)

    class Meta:
        db_table = "catalog_inventory"
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "product", "variant"],
                name="uniq_inventory_branch_prod_var",
            )
        ]

    @property
    def is_low_stock(self) -> bool:
        return self.track_inventory and self.quantity_on_hand <= self.low_stock_threshold


class StockMovement(UUIDTimeStampedModel):
    class Reason(models.TextChoices):
        ORDER = "ORDER", "طلب"
        ADJUSTMENT = "ADJUSTMENT", "تعديل مخزون"
        IMPORT = "IMPORT", "استيراد"
        RETURN = "RETURN", "مرتجع"

    inventory = models.ForeignKey(Inventory, on_delete=models.CASCADE, related_name="movements")
    delta = models.IntegerField()
    reason = models.CharField(max_length=20, choices=Reason.choices, default=Reason.ADJUSTMENT)
    reference_id = models.CharField(max_length=80, blank=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="stock_movements"
    )
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        db_table = "catalog_stock_movements"
        ordering = ["-created_at"]

    def delete(self, *args, **kwargs):
        raise PermissionDenied("سجل حركات المخزون غير قابل للحذف.")
