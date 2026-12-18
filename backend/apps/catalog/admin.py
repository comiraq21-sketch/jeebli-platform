from django.contrib import admin

from apps.catalog.models import (
    Category,
    Inventory,
    Product,
    ProductImage,
    ProductOption,
    ProductVariant,
    StockMovement,
)

admin.site.register([Category, Product, ProductImage, ProductVariant, ProductOption, Inventory, StockMovement])
