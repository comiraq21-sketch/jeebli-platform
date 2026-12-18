"""Serializers for Catalog, Variants, Options, Inventory, and Stock Movements."""

from rest_framework import serializers

from apps.catalog.models import (
    Category,
    Inventory,
    Product,
    ProductImage,
    ProductOption,
    ProductVariant,
    StockMovement,
)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "store", "parent", "name_ar", "name_en", "sort_order", "is_active"]


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "product", "image_url", "is_primary", "sort_order"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        from apps.support.customer_app_views import _to_absolute_media_url

        if data.get("image_url"):
            data["image_url"] = _to_absolute_media_url(self.context.get("request"), data["image_url"])
        return data


class ProductVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = ["id", "product", "name_ar", "name_en", "sku", "price_delta_iqd", "is_available"]


class ProductOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductOption
        fields = [
            "id",
            "product",
            "group_name_ar",
            "option_name_ar",
            "is_required",
            "max_select",
            "price_delta_iqd",
            "is_available",
        ]


class ProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    options = ProductOptionSerializer(many=True, read_only=True)
    category_name_ar = serializers.CharField(source="category.name_ar", read_only=True)
    customer_price_iqd = serializers.SerializerMethodField()
    customer_sale_price_iqd = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "store",
            "category",
            "category_name_ar",
            "name_ar",
            "name_en",
            "description_ar",
            "sku",
            "barcode",
            "base_price_iqd",
            "sale_price_iqd",
            "customer_price_iqd",
            "customer_sale_price_iqd",
            "is_available",
            "sort_order",
            "images",
            "variants",
            "options",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_customer_price_iqd(self, obj: Product) -> int:
        return obj.store.apply_sales_markup(obj.base_price_iqd) or 0

    def get_customer_sale_price_iqd(self, obj: Product) -> int | None:
        return obj.store.apply_sales_markup(obj.sale_price_iqd)

    def validate_base_price_iqd(self, value: int) -> int:
        if value < 0:
            raise serializers.ValidationError("السعر الأساسي يجب أن يكون غير سالب.")
        return value

    def validate_sale_price_iqd(self, value: int | None) -> int | None:
        if value is not None and value < 0:
            raise serializers.ValidationError("السعر المخفض يجب أن يكون غير سالب.")
        return value


class InventorySerializer(serializers.ModelSerializer):
    is_low_stock = serializers.BooleanField(read_only=True)
    product_name_ar = serializers.CharField(source="product.name_ar", read_only=True)

    class Meta:
        model = Inventory
        fields = [
            "id",
            "branch",
            "product",
            "product_name_ar",
            "variant",
            "quantity_on_hand",
            "low_stock_threshold",
            "track_inventory",
            "is_low_stock",
        ]


class StockAdjustSerializer(serializers.Serializer):
    delta = serializers.IntegerField()
    reason = serializers.ChoiceField(
        choices=StockMovement.Reason.choices,
        default=StockMovement.Reason.ADJUSTMENT,
    )
    reference_id = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class StockMovementSerializer(serializers.ModelSerializer):
    actor_phone = serializers.CharField(source="actor.phone", read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = ["id", "inventory", "delta", "reason", "reference_id", "actor", "actor_phone", "note", "created_at"]


class ProductImportSerializer(serializers.Serializer):
    file = serializers.FileField()
