from django.contrib import admin

from apps.orders.models import Cancellation, Order, OrderItem, OrderStatusHistory, PricingRule

admin.site.register([PricingRule, Order, OrderItem, OrderStatusHistory, Cancellation])
