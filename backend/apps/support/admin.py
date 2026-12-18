from django.contrib import admin

from apps.support.models import (
    CMSPage,
    Complaint,
    Coupon,
    Dispute,
    FAQItem,
    FeatureFlag,
    LoyaltyAccount,
    LoyaltyTransaction,
    Promotion,
    Rating,
    Review,
    SupportTicket,
    SupportTicketMessage,
    SystemSetting,
)

admin.site.register(
    [
        SupportTicket,
        SupportTicketMessage,
        Complaint,
        Dispute,
        Coupon,
        Promotion,
        LoyaltyAccount,
        LoyaltyTransaction,
        Rating,
        Review,
        CMSPage,
        FAQItem,
        FeatureFlag,
        SystemSetting,
    ]
)
