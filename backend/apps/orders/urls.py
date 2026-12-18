"""URL routes for Orders and PricingRules."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.orders.views import OrderViewSet, PricingRuleViewSet

router = DefaultRouter()
router.register("pricing-rules", PricingRuleViewSet, basename="pricing-rule")
router.register("", OrderViewSet, basename="order")

urlpatterns = [
    path("", include(router.urls)),
]
