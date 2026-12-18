"""SupportTickets, Complaints, Disputes, Coupons, Promotions, Loyalty, Ratings, CMS, FAQs, FeatureFlags, SystemSettings."""

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel
from apps.merchants.models import MerchantStore
from apps.orders.models import Order


class SupportTicket(UUIDTimeStampedModel):
    class Priority(models.TextChoices):
        LOW = "LOW", "منخفضة"
        MEDIUM = "MEDIUM", "متوسطة"
        HIGH = "HIGH", "عالية"
        URGENT = "URGENT", "عاجلة"

    class Status(models.TextChoices):
        OPEN = "OPEN", "مفتوحة"
        IN_PROGRESS = "IN_PROGRESS", "قيد المعالجة"
        RESOLVED = "RESOLVED", "تم الحل"
        CLOSED = "CLOSED", "مغلقة"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="support_tickets")
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="support_tickets")
    category = models.CharField(max_length=60, default="GENERAL")
    subject = models.CharField(max_length=160)
    description = models.TextField()
    priority = models.CharField(max_length=16, choices=Priority.choices, default=Priority.MEDIUM)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    assigned_admin = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_tickets"
    )
    resolution_note = models.TextField(blank=True)

    class Meta:
        db_table = "support_tickets"
        ordering = ["-created_at"]


class SupportTicketMessage(UUIDTimeStampedModel):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="support_ticket_messages",
    )
    body = models.TextField()
    is_internal_note = models.BooleanField(default=False)

    class Meta:
        db_table = "support_ticket_messages"
        ordering = ["created_at"]


class Complaint(UUIDTimeStampedModel):
    class AgainstType(models.TextChoices):
        RIDER = "RIDER", "مندوب"
        MERCHANT = "MERCHANT", "متجر"
        CUSTOMER = "CUSTOMER", "عميل"
        PLATFORM = "PLATFORM", "المنصة"

    class Status(models.TextChoices):
        OPEN = "OPEN", "مفتوحة"
        INVESTIGATING = "INVESTIGATING", "قيد التحقيق"
        RESOLVED = "RESOLVED", "محلولة"
        DISMISSED = "DISMISSED", "مرفوضة"

    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="complaints")
    complainant = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="filed_complaints"
    )
    against_type = models.CharField(max_length=16, choices=AgainstType.choices, default=AgainstType.PLATFORM)
    description = models.TextField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    resolution_note = models.TextField(blank=True)

    class Meta:
        db_table = "support_complaints"
        ordering = ["-created_at"]


class Dispute(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "OPEN", "مفتوح"
        UNDER_REVIEW = "UNDER_REVIEW", "قيد المراجعة"
        RESOLVED_REFUND = "RESOLVED_REFUND", "تم الحل باسترداد"
        RESOLVED_REJECTED = "RESOLVED_REJECTED", "مغلق بدون استرداد"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="disputes")
    opened_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="opened_disputes"
    )
    disputed_amount_iqd = models.BigIntegerField(default=0)
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.OPEN)
    decision = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="resolved_disputes"
    )
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "support_disputes"
        ordering = ["-created_at"]


class Coupon(UUIDTimeStampedModel):
    class DiscountType(models.TextChoices):
        PERCENT = "PERCENT", "نسبة مئوية"
        FIXED = "FIXED", "مبلغ ثابت"

    code = models.CharField(max_length=40, unique=True)
    store = models.ForeignKey(
        MerchantStore, on_delete=models.CASCADE, null=True, blank=True, related_name="coupons"
    )
    discount_type = models.CharField(max_length=16, choices=DiscountType.choices, default=DiscountType.PERCENT)
    discount_value = models.BigIntegerField()
    max_discount_iqd = models.BigIntegerField(null=True, blank=True)
    min_order_iqd = models.BigIntegerField(default=0)
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    used_count = models.PositiveIntegerField(default=0)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "support_coupons"
        ordering = ["-created_at"]


class Promotion(UUIDTimeStampedModel):
    class Placement(models.TextChoices):
        HOME_SLIDER = "HOME_SLIDER", "السلايدر الرئيسي"
        STORES_TOP = "STORES_TOP", "أعلى صفحة المتاجر"
        POPUP_MODAL = "POPUP_MODAL", "نافذة منبثقة"
        CHECKOUT_PROMO = "CHECKOUT_PROMO", "صفحة السلة والدفع"

    class TargetAudience(models.TextChoices):
        ALL = "ALL", "الجميع"
        CUSTOMER = "CUSTOMER", "العملاء"
        RIDER = "RIDER", "المندوبون"
        MERCHANT = "MERCHANT", "المتاجر"

    class ActionType(models.TextChoices):
        NONE = "NONE", "عرض فقط"
        STORE = "STORE", "فتح متجر محدد"
        COUPON = "COUPON", "تطبيق كوبون"
        SCREEN = "SCREEN", "صفحة داخل التطبيق"
        EXTERNAL_URL = "EXTERNAL_URL", "رابط خارجي"

    title_ar = models.CharField(max_length=160)
    title_en = models.CharField(max_length=160, blank=True)
    subtitle_ar = models.CharField(max_length=255, blank=True, default="")
    store = models.ForeignKey(
        MerchantStore, on_delete=models.CASCADE, null=True, blank=True, related_name="promotions"
    )
    banner_image = models.FileField(upload_to="promotions/%Y/%m/", null=True, blank=True)
    banner_url = models.URLField(blank=True)
    placement = models.CharField(
        max_length=24, choices=Placement.choices, default=Placement.HOME_SLIDER
    )
    target_audience = models.CharField(
        max_length=20, choices=TargetAudience.choices, default=TargetAudience.ALL
    )
    action_type = models.CharField(
        max_length=24, choices=ActionType.choices, default=ActionType.NONE
    )
    action_value = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    views_count = models.PositiveIntegerField(default=0)
    clicks_count = models.PositiveIntegerField(default=0)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "support_promotions"
        ordering = ["sort_order", "-created_at"]


class LoyaltyAccount(UUIDTimeStampedModel):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="loyalty_account"
    )
    points_balance = models.IntegerField(default=0)
    lifetime_points = models.IntegerField(default=0)

    class Meta:
        db_table = "support_loyalty_accounts"


class LoyaltyTransaction(UUIDTimeStampedModel):
    loyalty_account = models.ForeignKey(
        LoyaltyAccount, on_delete=models.CASCADE, related_name="transactions"
    )
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True)
    points_delta = models.IntegerField()
    reason = models.CharField(max_length=120)

    class Meta:
        db_table = "support_loyalty_transactions"
        ordering = ["-created_at"]


class Rating(UUIDTimeStampedModel):
    class TargetType(models.TextChoices):
        STORE = "STORE", "متجر"
        RIDER = "RIDER", "مندوب"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="ratings")
    rater = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="given_ratings")
    target_type = models.CharField(max_length=16, choices=TargetType.choices)
    target_id = models.CharField(max_length=64)
    score = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "support_ratings"
        constraints = [
            models.UniqueConstraint(
                fields=["order", "rater", "target_type"], name="uniq_rating_order_rater_target"
            )
        ]


class Review(UUIDTimeStampedModel):
    rating = models.OneToOneField(Rating, on_delete=models.CASCADE, related_name="review")
    comment = models.TextField(blank=True)
    is_visible = models.BooleanField(default=True)

    class Meta:
        db_table = "support_reviews"


class CMSPage(UUIDTimeStampedModel):
    class PageType(models.TextChoices):
        LEGAL = "LEGAL", "قانوني وسياسات"
        GUIDE = "GUIDE", "دليل استخدام"
        ABOUT = "ABOUT", "عن المنصة"
        PARTNER = "PARTNER", "شروط الشركاء والمناديب"
        CUSTOM = "CUSTOM", "صفحة مخصصة"

    slug = models.SlugField(max_length=80, unique=True)
    page_type = models.CharField(max_length=24, choices=PageType.choices, default=PageType.LEGAL)
    title_ar = models.CharField(max_length=160)
    title_en = models.CharField(max_length=160, blank=True)
    body_ar = models.TextField()
    body_en = models.TextField(blank=True)
    show_in_footer = models.BooleanField(default=True)
    show_in_app_menu = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=1)
    is_published = models.BooleanField(default=True)

    class Meta:
        db_table = "support_cms_pages"
        ordering = ["slug"]


class FAQItem(UUIDTimeStampedModel):
    class TargetAudience(models.TextChoices):
        ALL = "ALL", "الجميع"
        CUSTOMER = "CUSTOMER", "العملاء"
        RIDER = "RIDER", "المندوبون"
        MERCHANT = "MERCHANT", "المتاجر"

    category_ar = models.CharField(max_length=80, default="عام")
    target_audience = models.CharField(
        max_length=20, choices=TargetAudience.choices, default=TargetAudience.ALL
    )
    question_ar = models.CharField(max_length=255)
    answer_ar = models.TextField()
    sort_order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)

    class Meta:
        db_table = "support_faqs"
        ordering = ["sort_order", "-created_at"]


class FeatureFlag(UUIDTimeStampedModel):
    key = models.CharField(max_length=80, unique=True)
    is_enabled = models.BooleanField(default=False)
    description = models.CharField(max_length=255, blank=True)
    is_security_protected = models.BooleanField(default=False)

    class Meta:
        db_table = "support_feature_flags"
        ordering = ["key"]


class SystemSetting(UUIDTimeStampedModel):
    key = models.CharField(max_length=80, unique=True)
    value_json = models.JSONField(default=dict)
    description = models.CharField(max_length=255, blank=True)
    is_public = models.BooleanField(default=False)

    class Meta:
        db_table = "support_system_settings"
        ordering = ["key"]


class LandingPageVersion(UUIDTimeStampedModel):
    """Versioned snapshots for the public JEEBLI landing website (draft, published, rollback)."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "مسودة"
        PUBLISHED = "PUBLISHED", "منشور"
        ARCHIVED = "ARCHIVED", "مؤرشف"

    version_number = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PUBLISHED, db_index=True)
    config_json = models.JSONField(default=dict)
    note = models.CharField(max_length=255, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="landing_versions",
    )
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "support_landing_versions"
        ordering = ["-version_number", "-created_at"]


class LandingContactMessage(UUIDTimeStampedModel):
    """Contact messages submitted from the public /contact page."""

    class Status(models.TextChoices):
        NEW = "NEW", "جديدة"
        READ = "READ", "مقروءة"
        REPLIED = "REPLIED", "تم الرد"

    full_name = models.CharField(max_length=140)
    contact_value = models.CharField(max_length=160)
    subject = models.CharField(max_length=180)
    message = models.TextField(max_length=3000)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.NEW, db_index=True)
    admin_note = models.TextField(blank=True, default="")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="handled_landing_messages",
    )
    handled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "support_landing_contact_messages"
        ordering = ["-created_at"]


class PublicSitePage(UUIDTimeStampedModel):
    """Dynamic public website pages managed from Admin (Privacy Policy, Terms & Conditions, and Custom Pages)."""

    class PageKind(models.TextChoices):
        PRIVACY = "PRIVACY", "سياسة الخصوصية"
        TERMS = "TERMS", "الشروط والأحكام"
        CUSTOM = "CUSTOM", "صفحة مخصصة"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "مسودة"
        PUBLISHED = "PUBLISHED", "منشورة"

    page_kind = models.CharField(max_length=16, choices=PageKind.choices, default=PageKind.CUSTOM, db_index=True)
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True, db_index=True)
    h1_title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=320, blank=True, default="")
    body_html = models.TextField(blank=True, default="")
    cover_image_url = models.CharField(max_length=300, blank=True, default="")
    cover_image_alt = models.CharField(max_length=200, blank=True, default="")
    last_updated_label = models.CharField(max_length=80, blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_visible = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveIntegerField(default=100)

    # Dedicated per-page SEO controls
    seo_title = models.CharField(max_length=180, blank=True, default="")
    seo_description = models.CharField(max_length=360, blank=True, default="")
    seo_canonical = models.CharField(max_length=300, blank=True, default="")
    seo_og_image_url = models.CharField(max_length=300, blank=True, default="")
    seo_og_image_alt = models.CharField(max_length=200, blank=True, default="")
    seo_index = models.BooleanField(default=True)
    seo_follow = models.BooleanField(default=True)
    seo_schema_json = models.TextField(blank=True, default="")

    # Unpublished draft payload so admins can save drafts & preview before publishing
    draft_json = models.JSONField(default=dict, blank=True)
    version_number = models.PositiveIntegerField(default=1)
    published_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_public_site_pages",
    )

    class Meta:
        db_table = "support_public_site_pages"
        ordering = ["sort_order", "created_at"]


class PublicSitePageVersion(UUIDTimeStampedModel):
    """Published revision snapshots for PublicSitePage enabling instant rollback."""

    page = models.ForeignKey(PublicSitePage, on_delete=models.CASCADE, related_name="versions")
    version_number = models.PositiveIntegerField(default=1)
    snapshot_json = models.JSONField(default=dict)
    note = models.CharField(max_length=255, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="public_page_versions",
    )

    class Meta:
        db_table = "support_public_site_page_versions"
        ordering = ["-version_number", "-created_at"]


class SeoConfigVersion(UUIDTimeStampedModel):
    """Published revision snapshots for global SEO, robots.txt, verification & tracking settings."""

    class Status(models.TextChoices):
        PUBLISHED = "PUBLISHED", "منشور"
        ARCHIVED = "ARCHIVED", "مؤرشف"

    version_number = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PUBLISHED, db_index=True)
    config_json = models.JSONField(default=dict)
    note = models.CharField(max_length=255, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="seo_config_versions",
    )
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "support_seo_config_versions"
        ordering = ["-version_number", "-created_at"]


class SeoRedirect(UUIDTimeStampedModel):
    """Managed 301/302 URL redirects with loop prevention and hit tracking."""

    class StatusCode(models.IntegerChoices):
        PERMANENT_301 = 301, "301 تحويل دائم"
        TEMPORARY_302 = 302, "302 تحويل مؤقت"

    source_path = models.CharField(max_length=255, unique=True, db_index=True)
    target_url = models.CharField(max_length=500)
    status_code = models.PositiveSmallIntegerField(choices=StatusCode.choices, default=StatusCode.PERMANENT_301)
    is_active = models.BooleanField(default=True, db_index=True)
    hit_count = models.PositiveIntegerField(default=0)
    last_used_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=200, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="seo_redirects",
    )

    class Meta:
        db_table = "support_seo_redirects"
        ordering = ["-created_at"]


class SeoNotFoundLog(UUIDTimeStampedModel):
    """Tracks 404 crawl errors / broken URLs so admins can convert them into 301 redirects."""

    path = models.CharField(max_length=255, unique=True, db_index=True)
    hits = models.PositiveIntegerField(default=1)
    last_seen_at = models.DateTimeField(auto_now=True)
    last_referer = models.CharField(max_length=300, blank=True, default="")
    last_user_agent = models.CharField(max_length=200, blank=True, default="")
    resolved_redirect = models.ForeignKey(
        SeoRedirect,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_not_found_logs",
    )
    is_ignored = models.BooleanField(default=False, db_index=True)

    class Meta:
        db_table = "support_seo_not_found_logs"
        ordering = ["-hits", "-last_seen_at"]
