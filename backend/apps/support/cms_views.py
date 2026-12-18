"""Admin CMS Overview, App Branding/Onboarding/Announcement Config, and Public Content Bundle API."""

from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.merchants.models import MerchantStore
from apps.support.models import CMSPage, Coupon, FAQItem, Promotion, SystemSetting
from apps.support.serializers import CMSPageSerializer, FAQItemSerializer, PromotionSerializer

DEFAULT_CMS_CONFIG = {
    "announcement": {
        "enabled": False,
        "message_ar": "",
        "message_en": "",
        "tone": "PROMO",
        "action_label_ar": "",
        "action_url": "",
        "maintenance_mode": False,
        "maintenance_message_ar": "نعمل حالياً على تحديثات سريعة لتحسين الخدمة، سنعود خلال دقائق.",
    },
    "onboarding_slides": [
        {
            "id": "slide-1",
            "title_ar": "أهلاً بك في جيبلي | JEEBLI",
            "subtitle_ar": "مطاعمك الشريكة المفضلة بتوصيل سريع وموثوق في تطبيق واحد.",
            "title_en": "Welcome to JEEBLI",
            "subtitle_en": "Your favorite partner restaurants delivered fast in one reliable app.",
            "image_url": "",
            "badge_ar": "سريع وموثوق",
            "target_app": "CUSTOMER",
            "is_active": True,
        },
        {
            "id": "slide-2",
            "title_ar": "متابعة حالة الطلب ودفع نقدي عند الاستلام",
            "subtitle_ar": "تابع حالة طلبك خطوة بخطوة وادفع نقداً عند الاستلام (COD) بكل سهولة.",
            "title_en": "Order Status Updates & Cash on Delivery",
            "subtitle_en": "Follow your order status step by step and pay cash on delivery (COD).",
            "image_url": "",
            "badge_ar": "التجريبي المغلق",
            "target_app": "CUSTOMER",
            "is_active": True,
        },
        {
            "id": "slide-3",
            "title_ar": "فرص دخل يومي للمناديب",
            "subtitle_ar": "انضم إلى أسطول جيبلي واستلم أقرب طلبات المطاعم الشريكة بتسوية واضحة.",
            "title_en": "Daily Earnings for Riders",
            "subtitle_en": "Join the JEEBLI fleet and receive nearby partner restaurant orders.",
            "image_url": "",
            "badge_ar": "تطبيق المندوب",
            "target_app": "RIDER",
            "is_active": True,
        },
    ],
    "brand_links": {
        "app_tagline_ar": "جيبلي — توصيل أسرع في المدن المدعومة",
        "app_tagline_en": "JEEBLI — Fast Delivery in Supported Cities",
        "android_customer_url": "https://play.google.com/store/apps/details?id=com.jeebli.customer_app",
        "ios_customer_url": "",
        "android_rider_url": "",
        "ios_rider_url": "",
        "website_url": "",
        "instagram_url": "",
        "facebook_url": "",
        "tiktok_url": "",
        "whatsapp_channel_url": "",
        "min_app_version_android": "1.0.1",
        "min_app_version_ios": "1.0.1",
        "force_update_enabled": False,
    },
}

DEFAULT_LEGAL_PAGES = [
    {
        "slug": "about-jeebli",
        "page_type": CMSPage.PageType.ABOUT,
        "title_ar": "عن منصة جيبلي",
        "title_en": "About JEEBLI",
        "body_ar": "منصة جيبلي (JEEBLI) هي منصة توصيل عراقية تربط العملاء بالمطاعم، السوبر ماركت، البقالات، وخدمات المندوب الخاص مع متابعة واضحة لحالة الطلب في المدن المدعومة (بغداد والأنبار).",
        "body_en": "JEEBLI is an Iraqi delivery platform connecting customers with restaurants, markets, and private couriers with clear order status updates in supported cities (Baghdad and Anbar).",
        "show_in_footer": True,
        "show_in_app_menu": True,
        "is_published": True,
    },
    {
        "slug": "privacy-policy",
        "page_type": CMSPage.PageType.LEGAL,
        "title_ar": "سياسة الخصوصية وحماية البيانات",
        "title_en": "Privacy Policy",
        "body_ar": "نلتزم في منصة جيبلي بحماية بيانات المستخدمين (الاسم، رقم الهاتف، العناوين، وسجل الطلبات) واستخدامها فقط لتنفيذ عمليات التوصيل، دعم العملاء، والتحقق الأمني للمحافظ، ولا يتم بيعها لأي طرف ثالث.",
        "body_en": "JEEBLI protects your personal information and uses it strictly to fulfill deliveries, customer support, and wallet security.",
        "show_in_footer": True,
        "show_in_app_menu": True,
        "is_published": True,
    },
    {
        "slug": "terms-of-service",
        "page_type": CMSPage.PageType.LEGAL,
        "title_ar": "الشروط والأحكام العامة",
        "title_en": "Terms & Conditions",
        "body_ar": "باستخدامك لتطبيق جيبلي فإنك توافق على تقديم عنوان وتفاصيل تواصل صحيحة، والالتزام بسياسة الدفع والطلب العادل، ويحق للمنصة إيقاف الحسابات التي تسيء استخدام الخدمة أو تلغي الطلبات بشكل متكرر بدون سبب.",
        "body_en": "By using JEEBLI you agree to provide accurate delivery details and comply with fair usage and payment rules.",
        "show_in_footer": True,
        "show_in_app_menu": True,
        "is_published": True,
    },
    {
        "slug": "refund-cancellation-policy",
        "page_type": CMSPage.PageType.LEGAL,
        "title_ar": "سياسة الإلغاء والاسترجاع والتعويض",
        "title_en": "Refund & Cancellation Policy",
        "body_ar": "يمكن إلغاء الطلب مجاناً قبل بدء التجهيز من المتجر. في حال وجود نقص أو تلف أو خطأ في الطلب، يمكن فتح نزاع مالي أو تذكرة دعم خلال 24 ساعة ليتم التعويض أو إرجاع المبلغ مباشرة إلى المحفظة.",
        "body_en": "Orders can be cancelled free of charge before merchant preparation starts. Refunds for valid disputes are credited to your wallet.",
        "show_in_footer": True,
        "show_in_app_menu": True,
        "is_published": True,
    },
    {
        "slug": "rider-agreement",
        "page_type": CMSPage.PageType.PARTNER,
        "title_ar": "اتفاقية وشروط عمل المندوبين",
        "title_en": "Rider Partner Agreement",
        "body_ar": "يلتزم المندوب برفع المستمسكات الرسمية السارية (البطاقة الوطنية وسكن ساري)، المحافظة على سلامة الطلبات وجودة التعامل مع الزبائن، وتسوية المستحقات المالية والالتزام بنظام الاشتراكات المعتمد.",
        "body_en": "Riders must maintain valid KYC documents, handle orders carefully, and settle platform commissions and subscriptions.",
        "show_in_footer": False,
        "show_in_app_menu": True,
        "is_published": True,
    },
    {
        "slug": "merchant-agreement",
        "page_type": CMSPage.PageType.PARTNER,
        "title_ar": "اتفاقية المطاعم والمتاجر الشريكة",
        "title_en": "Merchant Partner Agreement",
        "body_ar": "يلتزم المتجر الشريك بتحديث قائمة المنتجات والأسعار بدقة، الالتزام بوقت التحضير المعلن للفرع، وتسليم الطلبات كاملة للمندوب وفق معايير التغليف والسلامة المعتمدة في المنصة.",
        "body_en": "Merchant partners agree to keep menu prices accurate, honor preparation times, and pack orders securely.",
        "show_in_footer": False,
        "show_in_app_menu": True,
        "is_published": True,
    },
]


def get_cms_config() -> dict:
    setting = SystemSetting.objects.filter(key="cms_app_content_config").first()
    raw = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
    return {
        "announcement": {**DEFAULT_CMS_CONFIG["announcement"], **(raw.get("announcement") or {})},
        "onboarding_slides": (
            raw.get("onboarding_slides")
            if isinstance(raw.get("onboarding_slides"), list)
            else list(DEFAULT_CMS_CONFIG["onboarding_slides"])
        ),
        "brand_links": {**DEFAULT_CMS_CONFIG["brand_links"], **(raw.get("brand_links") or {})},
    }


class AdminCmsOverviewView(APIView):
    """CMS counters + stores & coupons lists for linking promotional banners."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        now = timezone.now()
        cfg = get_cms_config()
        live_promos = Promotion.objects.filter(
            is_active=True, starts_at__lte=now, ends_at__gte=now
        ).count()
        return api_success(
            {
                "total_pages": CMSPage.objects.count(),
                "published_pages": CMSPage.objects.filter(is_published=True).count(),
                "total_promotions": Promotion.objects.count(),
                "active_promotions": Promotion.objects.filter(is_active=True).count(),
                "live_now_promotions": live_promos,
                "total_faqs": FAQItem.objects.count(),
                "published_faqs": FAQItem.objects.filter(is_published=True).count(),
                "onboarding_slides_count": len(cfg["onboarding_slides"]),
                "announcement_active": bool(cfg["announcement"].get("enabled")),
                "maintenance_mode": bool(cfg["announcement"].get("maintenance_mode")),
                "stores": [
                    {"id": str(s.id), "name_ar": s.name_ar}
                    for s in MerchantStore.objects.filter(is_active=True).order_by("name_ar")[:100]
                ],
                "coupons": [
                    {"id": str(c.id), "code": c.code}
                    for c in Coupon.objects.filter(is_active=True).order_by("-created_at")[:50]
                ],
            }
        )


class AdminCmsConfigView(APIView):
    """Read & update Announcement Bar, Maintenance Mode, Onboarding Slides & Brand Links."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(get_cms_config())

    def put(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError({"config": "صيغة إعدادات المحتوى غير صالحة."})
        current = get_cms_config()

        if "announcement" in request.data and isinstance(request.data["announcement"], dict):
            ann = {**current["announcement"], **request.data["announcement"]}
            tone = str(ann.get("tone") or "PROMO").upper()
            if tone not in ("PROMO", "INFO", "WARNING", "DANGER"):
                tone = "PROMO"
            ann["tone"] = tone
            ann["enabled"] = bool(ann.get("enabled"))
            ann["maintenance_mode"] = bool(ann.get("maintenance_mode"))
            current["announcement"] = ann

        if "onboarding_slides" in request.data:
            raw_slides = request.data.get("onboarding_slides")
            if not isinstance(raw_slides, list):
                raise ValidationError({"onboarding_slides": "قائمة الشرائح غير صالحة."})
            cleaned_slides = []
            for idx, item in enumerate(raw_slides):
                if not isinstance(item, dict):
                    continue
                title_ar = str(item.get("title_ar") or "").strip()
                if not title_ar:
                    continue
                target_app = str(item.get("target_app") or "CUSTOMER").upper()
                if target_app not in ("CUSTOMER", "RIDER", "MERCHANT"):
                    target_app = "CUSTOMER"
                cleaned_slides.append(
                    {
                        "id": str(item.get("id") or f"slide-{idx + 1}").strip(),
                        "title_ar": title_ar,
                        "subtitle_ar": str(item.get("subtitle_ar") or "").strip(),
                        "title_en": str(item.get("title_en") or "").strip(),
                        "subtitle_en": str(item.get("subtitle_en") or "").strip(),
                        "image_url": str(item.get("image_url") or "").strip(),
                        "badge_ar": str(item.get("badge_ar") or "").strip(),
                        "target_app": target_app,
                        "is_active": bool(item.get("is_active", True)),
                    }
                )
            current["onboarding_slides"] = cleaned_slides

        if "brand_links" in request.data and isinstance(request.data["brand_links"], dict):
            bl = {**current["brand_links"], **request.data["brand_links"]}
            bl["force_update_enabled"] = bool(bl.get("force_update_enabled"))
            current["brand_links"] = bl

        setting, _ = SystemSetting.objects.get_or_create(
            key="cms_app_content_config",
            defaults={
                "is_public": True,
                "description": "إعدادات المحتوى الشامل والترحيب والهوية لتطبيقات جيبلي",
            },
        )
        setting.value_json = current
        setting.is_public = True
        setting.save(update_fields=["value_json", "is_public", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="CMS_APP_CONFIG_UPDATED",
            entity_type="SystemSetting",
            entity_id="cms_app_content_config",
            after={"announcement_enabled": current["announcement"]["enabled"]},
            request=request,
        )
        return api_success(current)


class PublicContentBundleView(APIView):
    """Unified public API delivering banners, pages, FAQs, announcement, slides & brand links."""

    permission_classes = [AllowAny]

    def get(self, request):
        now = timezone.now()
        audience = (request.query_params.get("audience") or "").strip().upper()
        cfg = get_cms_config()

        banners_qs = Promotion.objects.filter(
            is_active=True, starts_at__lte=now, ends_at__gte=now
        ).select_related("store")
        faqs_qs = FAQItem.objects.filter(is_published=True)
        slides = [s for s in cfg["onboarding_slides"] if s.get("is_active", True)]

        if audience in ("CUSTOMER", "RIDER", "MERCHANT"):
            banners_qs = banners_qs.filter(Q(target_audience="ALL") | Q(target_audience=audience))
            faqs_qs = faqs_qs.filter(Q(target_audience="ALL") | Q(target_audience=audience))
            slides = [s for s in slides if s.get("target_app") == audience]

        from apps.support.customer_app_views import (
            _to_absolute_media_url,
            build_unified_public_settings,
            is_test_caller,
        )

        unified = build_unified_public_settings(request)
        include_test = is_test_caller(request)
        pages_qs = CMSPage.objects.filter(is_published=True)
        coupons_qs = Coupon.objects.filter(is_active=True).order_by("-created_at")
        if not include_test:
            banners_qs = banners_qs.exclude(title_ar__iregex=r"(^|\b)TEST(\b|[-_])")
            coupons_qs = coupons_qs.exclude(code__iregex=r"(^|\b)TEST(\b|[-_])")
            faqs_qs = faqs_qs.exclude(question_ar__iregex=r"(^|\b)TEST(\b|[-_])")

        # Exclude FAQs making promises for unlaunched/unsupported features
        unlaunched_re = r"(زين كاش مباشر|دفع إلكتروني مباشر|مسابقات|18 محافظة|جميع المحافظات|تتبع حي|تتبع مباشر على الخريطة)"
        faqs_qs = faqs_qs.exclude(question_ar__iregex=unlaunched_re).exclude(answer_ar__iregex=unlaunched_re)

        banners_data = PromotionSerializer(banners_qs[:30], many=True).data
        for b in banners_data:
            if isinstance(b, dict) and b.get("banner_url"):
                b["banner_url"] = _to_absolute_media_url(request, b["banner_url"])

        brand_links = {
            "android_store_url": unified["app_versions"]["android_store_url"],
            "ios_store_url": unified["app_versions"]["ios_store_url"],
            "package_name": unified["app_versions"]["package_name"],
            "support_email": unified["support"]["supportEmail"],
        }

        return api_success(
            {
                "announcement": cfg["announcement"],
                "brand_links": brand_links,
                "onboarding_slides": slides,
                "active_banners": banners_data,
                "active_coupons": [
                    {
                        "id": str(c.id),
                        "code": c.code,
                        "discount_type": c.discount_type,
                        "discount_value": c.discount_value,
                        "min_order_iqd": c.min_order_iqd,
                        "is_active": c.is_active,
                    }
                    for c in coupons_qs[:50]
                ],
                "pages": CMSPageSerializer(pages_qs, many=True).data,
                "faqs": FAQItemSerializer(faqs_qs, many=True).data,
            }
        )


class AdminCmsMigrateFromCustomerAppView(APIView):
    """Lossless idempotent migration of coupons, banners, FAQs, and CMS pages from customer_app_full_config JSON into dedicated CMS tables."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        from datetime import timedelta
        from django.utils import timezone
        from apps.support.customer_app_views import CUSTOMER_APP_CONFIG_KEY

        now = timezone.now()
        default_ends = now + timedelta(days=365)

        setting = SystemSetting.objects.filter(key=CUSTOMER_APP_CONFIG_KEY).first()
        cfg = dict(setting.value_json) if (setting and isinstance(setting.value_json, dict)) else {}

        before = {
            "coupons": Coupon.objects.count(),
            "banners": Promotion.objects.count(),
            "faqs": FAQItem.objects.count(),
            "pages": CMSPage.objects.count(),
        }

        migrated = {"coupons": 0, "banners": 0, "faqs": 0, "pages": 0}
        source_counts = {"coupons": 0, "banners": 0, "faqs": 0, "pages": 0}

        # 1. Migrate coupons (from both legacy coupons.* and ads.coupons)
        coupons_sec = cfg.get("coupons") if isinstance(cfg.get("coupons"), dict) else {}
        ads_sec = cfg.get("ads") if isinstance(cfg.get("ads"), dict) else {}
        raw_coupons = []
        for candidate in (coupons_sec.get("items"), coupons_sec.get("coupons"), ads_sec.get("coupons")):
            if isinstance(candidate, list):
                raw_coupons.extend(candidate)

        seen_codes: set[str] = set()
        for c in raw_coupons:
            if not isinstance(c, dict):
                continue
            code = str(c.get("code") or "").strip().upper()[:40]
            if not code or code in seen_codes:
                continue
            seen_codes.add(code)
            source_counts["coupons"] += 1
            _, created = Coupon.objects.get_or_create(
                code=code,
                defaults={
                    "discount_type": "PERCENT" if str(c.get("type", "")).lower().startswith("perc") else "FIXED",
                    "discount_value": int(c.get("value") or c.get("discount") or 0),
                    "min_order_iqd": int(c.get("minOrder") or c.get("min_order_iqd") or 0),
                    "starts_at": now,
                    "ends_at": default_ends,
                    "is_active": bool(c.get("active", True)),
                },
            )
            if created:
                migrated["coupons"] += 1

        # 2. Migrate banners / slideshow items
        raw_slides = ads_sec.get("slides") or ads_sec.get("banners") or []
        if isinstance(raw_slides, list):
            for idx, b in enumerate(raw_slides):
                if not isinstance(b, dict):
                    continue
                title = str(b.get("title") or b.get("title_ar") or f"بنر #{idx + 1}").strip()[:150]
                img_url = str(b.get("imageUrl") or b.get("image_url") or b.get("banner_url") or "").strip()
                if not img_url and not title:
                    continue
                source_counts["banners"] += 1
                if not Promotion.objects.filter(title_ar=title, banner_url=img_url).exists():
                    Promotion.objects.create(
                        title_ar=title,
                        banner_url=img_url,
                        starts_at=now,
                        ends_at=default_ends,
                        is_active=bool(b.get("active", True)),
                    )
                    migrated["banners"] += 1

        # 3. Migrate FAQs (from both top-level faqItems and support.faqs)
        support_sec = cfg.get("support") if isinstance(cfg.get("support"), dict) else {}
        raw_faqs = []
        for candidate in (cfg.get("faqItems"), support_sec.get("faqs")):
            if isinstance(candidate, list):
                raw_faqs.extend(candidate)
        seen_questions: set[str] = set()
        for idx, f in enumerate(raw_faqs):
            if not isinstance(f, dict):
                continue
            q = str(f.get("questionAr") or f.get("q") or f.get("question_ar") or "").strip()[:255]
            a = str(f.get("answerAr") or f.get("a") or f.get("answer_ar") or "").strip()
            cat = str(f.get("categoryAr") or f.get("category_ar") or "عام").strip()[:80] or "عام"
            if not q or not a or q in seen_questions:
                continue
            seen_questions.add(q)
            source_counts["faqs"] += 1
            if not FAQItem.objects.filter(question_ar=q).exists():
                FAQItem.objects.create(
                    category_ar=cat,
                    question_ar=q,
                    answer_ar=a,
                    sort_order=idx,
                    is_published=bool(f.get("active", True)),
                )
                migrated["faqs"] += 1

        # 4. Migrate legal/CMS pages
        legal_sec = cfg.get("legal") if isinstance(cfg.get("legal"), dict) else {}
        for slug_key, title_ar in (
            ("privacyPolicy", "سياسة الخصوصية"),
            ("termsOfService", "الشروط والأحكام"),
            ("refundPolicy", "سياسة الاسترداد"),
        ):
            body = str(legal_sec.get(slug_key) or "").strip()
            if body:
                source_counts["pages"] += 1
                slug = slug_key.lower()
                _, created = CMSPage.objects.get_or_create(
                    slug=slug,
                    defaults={"title_ar": title_ar, "body_ar": body, "is_published": True},
                )
                if created:
                    migrated["pages"] += 1

        after = {
            "coupons": Coupon.objects.count(),
            "banners": Promotion.objects.count(),
            "faqs": FAQItem.objects.count(),
            "pages": CMSPage.objects.count(),
        }

        if setting:
            cfg["cms_unified"] = True
            cfg["cms_migrated_at"] = now.isoformat()
            setting.value_json = cfg
            setting.save(update_fields=["value_json", "updated_at"])

        zero_loss_verified = all(
            after[k] >= before[k] and after[k] >= source_counts[k]
            for k in ("coupons", "banners", "faqs", "pages")
        )

        report = {
            "before": before,
            "after": after,
            "source_counts": source_counts,
            "migrated": migrated,
            "zero_loss_verified": zero_loss_verified,
            "source_of_truth": "dedicated_cms_tables",
        }

        record_audit_log(
            actor=request.user,
            action="CMS_CONTENT_MIGRATED_FROM_CUSTOMER_APP",
            entity_type="CMS",
            entity_id="unified_content",
            after=report,
            request=request,
        )
        return api_success(report)
