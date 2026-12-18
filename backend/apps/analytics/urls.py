"""URL routes for Admin Analytics & Reports."""

from django.urls import path

from apps.analytics.views import (
    AdminDashboardAnalyticsView,
    AdminReportsView,
    PlatformExpenseDetailView,
    PlatformExpenseListCreateView,
)

urlpatterns = [
    path("dashboard/", AdminDashboardAnalyticsView.as_view(), name="analytics-dashboard"),
    path("reports/", AdminReportsView.as_view(), name="analytics-reports"),
    path("expenses/", PlatformExpenseListCreateView.as_view(), name="analytics-expenses"),
    path("expenses/<uuid:pk>/", PlatformExpenseDetailView.as_view(), name="analytics-expense-detail"),
]
