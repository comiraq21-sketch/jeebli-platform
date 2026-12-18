"""URL routes for Dispatch."""

from django.urls import path

from apps.dispatch.views import (
    AdminDeliveryPricingAndZonesView,
    AdminLiveRidersView,
    AdminRunDispatchWatchdogView,
    AdminSimulateRiderMovementView,
    DispatchRouteView,
    PublicDeliveryFeeQuoteView,
    RiderAcceptOrderView,
    RiderAvailabilityToggleView,
    RiderAvailableOrdersView,
    RiderDeliveryProofView,
    RiderLocationUpdateView,
    RiderMaskedContactView,
    RiderOperationsSummaryView,
    RiderRejectOrderView,
)

urlpatterns = [
    path("available-orders/", RiderAvailableOrdersView.as_view(), name="dispatch-available-orders"),
    path("rider/summary/", RiderOperationsSummaryView.as_view(), name="dispatch-rider-summary"),
    path("rider/availability/", RiderAvailabilityToggleView.as_view(), name="dispatch-rider-availability"),
    path("orders/<uuid:order_id>/accept/", RiderAcceptOrderView.as_view(), name="dispatch-accept-order"),
    path("orders/<uuid:order_id>/reject/", RiderRejectOrderView.as_view(), name="dispatch-reject-order"),
    path("orders/<uuid:order_id>/proof/", RiderDeliveryProofView.as_view(), name="dispatch-proof"),
    path("orders/<uuid:order_id>/contact/", RiderMaskedContactView.as_view(), name="dispatch-masked-contact"),
    path("admin/run-watchdog/", AdminRunDispatchWatchdogView.as_view(), name="dispatch-admin-run-watchdog"),
    path("live-riders/", AdminLiveRidersView.as_view(), name="dispatch-live-riders"),
    path("live-riders/simulate-step/", AdminSimulateRiderMovementView.as_view(), name="dispatch-live-riders-simulate"),
    path("riders/<uuid:rider_id>/location/", RiderLocationUpdateView.as_view(), name="dispatch-rider-location"),
    path("route/", DispatchRouteView.as_view(), name="dispatch-route"),
    path("admin/pricing-and-zones/", AdminDeliveryPricingAndZonesView.as_view(), name="dispatch-admin-pricing-zones"),
    path("public/delivery-fee/", PublicDeliveryFeeQuoteView.as_view(), name="dispatch-public-delivery-fee"),
]
