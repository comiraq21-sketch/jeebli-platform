from django.contrib import admin

from apps.billing.models import (
    CommissionEntry,
    CommissionRule,
    Subscription,
    SubscriptionPayment,
    SubscriptionPlan,
)

admin.site.register([SubscriptionPlan, Subscription, SubscriptionPayment, CommissionRule, CommissionEntry])
