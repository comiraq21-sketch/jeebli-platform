"""Development-only data seeder for JEEBLI."""

import datetime

from datetime import timedelta

import pyotp
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile
from apps.billing.models import CommissionRule, SubscriptionPlan
from apps.catalog.models import Category, Inventory, Product, ProductOption, ProductVariant
from apps.dispatch.services import assign_rider_atomically
from apps.merchants.models import City, District, MerchantStore, StoreBranch, StoreHour
from apps.notifications.models import NotificationTemplate
from apps.orders.models import Order, PricingRule
from apps.orders.services import create_order, transition_order_status
from apps.support.models import CMSPage, Complaint, Coupon, FAQItem, FeatureFlag, SupportTicket, SystemSetting
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


class Command(BaseCommand):
    help = "Seed development data for JEEBLI (blocked in production)."

    def handle(self, *args, **options):
        if settings.APP_ENV == "production":
            raise CommandError("لا يمكن تشغيل بيانات التطوير الوهمية في بيئة الإنتاج!")

        for code in RoleCode.values:
            ensure_role(code)

        baghdad, _ = City.objects.get_or_create(
            name_en="Baghdad",
            defaults={"name_ar": "بغداد", "governorate_ar": "بغداد"},
        )
        City.objects.get_or_create(
            name_en="Basra",
            defaults={"name_ar": "البصرة", "governorate_ar": "البصرة"},
        )
        City.objects.get_or_create(
            name_en="Erbil",
            defaults={"name_ar": "أربيل", "governorate_ar": "أربيل"},
        )

        mansour, _ = District.objects.get_or_create(
            city=baghdad, name_en="Al-Mansour", defaults={"name_ar": "المنصور"}
        )
        karrada, _ = District.objects.get_or_create(
            city=baghdad, name_en="Al-Karrada", defaults={"name_ar": "الكرادة"}
        )
        District.objects.get_or_create(
            city=baghdad, name_en="Al-Jadriya", defaults={"name_ar": "الجادرية"}
        )

        admin_user, created = User.objects.get_or_create(
            phone="+9647700000001",
            defaults={
                "email": "admin@jeebli.local",
                "full_name": "مدير النظام",
                "is_staff": True,
                "is_superuser": True,
                "mfa_enabled": False,
                "mfa_secret": pyotp.random_base32(),
            },
        )
        if created:
            admin_user.set_password("JeebliAdmin!2026")
            admin_user.save()
        ensure_role_profile(admin_user, RoleCode.ADMIN_SUPER)

        customer_user, _ = User.objects.get_or_create(
            phone="+9647700000002", defaults={"full_name": "أحمد علي"}
        )
        ensure_role_profile(customer_user, RoleCode.CUSTOMER)

        rider_user, _ = User.objects.get_or_create(
            phone="+9647700000003", defaults={"full_name": "حسين كريم"}
        )
        ensure_role_profile(rider_user, RoleCode.RIDER)
        rider_user.rider_profile.status = RiderProfile.Status.ACTIVE
        rider_user.rider_profile.city_name = "بغداد"
        rider_user.rider_profile.working_areas = ["المنصور", "الكرادة"]
        rider_user.rider_profile.save()

        merchant_user, _ = User.objects.get_or_create(
            phone="+9647700000004", defaults={"full_name": "تاجر النخيل"}
        )
        ensure_role_profile(merchant_user, RoleCode.MERCHANT_OWNER, full_name="مجموعة النخيل")
        merchant_profile = merchant_user.merchant_profile

        nakheel, _ = MerchantStore.objects.get_or_create(
            merchant=merchant_profile,
            name_ar="مطعم النخيل",
            defaults={
                "store_type": MerchantStore.StoreType.RESTAURANT,
                "name_en": "Al-Nakheel Restaurant",
                "description_ar": "مأكولات عراقية ومشويات طازجة",
                "is_featured": True,
            },
        )
        nakheel_branch, _ = StoreBranch.objects.get_or_create(
            store=nakheel,
            name="فرع المنصور",
            defaults={
                "city": baghdad,
                "district": mansour,
                "address_text": "شارع 14 رمضان، المنصور، بغداد",
                "lat": "33.315200",
                "lng": "44.346100",
                "prep_time_minutes": 25,
                "min_order_iqd": 5000,
                "delivery_fee_iqd": 2000,
            },
        )
        for day in range(7):
            StoreHour.objects.get_or_create(
                branch=nakheel_branch,
                day_of_week=day,
                defaults={
                    "open_time": datetime.time(9, 0),
                    "close_time": datetime.time(23, 59),
                },
            )

        grills_cat, _ = Category.objects.get_or_create(
            store=nakheel, name_ar="مشويات", defaults={"name_en": "Grills"}
        )
        kebab, _ = Product.objects.get_or_create(
            store=nakheel,
            sku="NKH-001",
            defaults={
                "category": grills_cat,
                "name_ar": "كباب عراقي مشوي",
                "name_en": "Iraqi Grilled Kebab",
                "base_price_iqd": 12000,
            },
        )
        ProductVariant.objects.get_or_create(
            product=kebab, name_ar="نفر كامل", defaults={"name_en": "Full", "price_delta_iqd": 0}
        )
        ProductOption.objects.get_or_create(
            product=kebab,
            group_name_ar="إضافات",
            option_name_ar="صمون إضافي",
            defaults={"price_delta_iqd": 500},
        )
        Inventory.objects.get_or_create(
            branch=nakheel_branch, product=kebab, variant=None, defaults={"quantity_on_hand": 50}
        )

        rafidain, _ = MerchantStore.objects.get_or_create(
            merchant=merchant_profile,
            name_ar="أسواق الرافدين",
            defaults={
                "store_type": MerchantStore.StoreType.SUPERMARKET,
                "name_en": "Al-Rafidain Market",
                "description_ar": "مواد غذائية واحتياجات يومية",
                "is_featured": True,
            },
        )
        StoreBranch.objects.get_or_create(
            store=rafidain,
            name="فرع الكرادة",
            defaults={
                "city": baghdad,
                "district": karrada,
                "address_text": "الكرادة داخل، بغداد",
                "lat": "33.301900",
                "lng": "44.426500",
                "prep_time_minutes": 15,
                "min_order_iqd": 3000,
                "delivery_fee_iqd": 1500,
            },
        )

        # Section 8 initial Subscription Plans (25k / 50k / 75k IQD)
        SubscriptionPlan.objects.get_or_create(
            code="PLAN_25K",
            defaults={
                "name_ar": "الباقة الأولى (أساسية)",
                "name_en": "Basic Plan (25k IQD)",
                "price_iqd": 25000,
                "duration_days": 30,
                "requires_wallet_topup": True,
                "charges_order_commission": True,
                "max_concurrent_orders": 2,
                "benefits_json": ["استقبال الطلبات في المنطقة", "تتطلب شحن محفظة المنصة"],
            },
        )
        SubscriptionPlan.objects.get_or_create(
            code="PLAN_50K",
            defaults={
                "name_ar": "الباقة الثانية (متقدمة)",
                "name_en": "Pro Plan (50k IQD)",
                "price_iqd": 50000,
                "duration_days": 30,
                "requires_wallet_topup": True,
                "charges_order_commission": True,
                "max_concurrent_orders": 4,
                "benefits_json": ["أولوية عروض الطلبات", "حد استقبال أعلى", "تتطلب شحن محفظة المنصة"],
            },
        )
        SubscriptionPlan.objects.get_or_create(
            code="PLAN_75K",
            defaults={
                "name_ar": "الباقة الثالثة (VIP)",
                "name_en": "VIP Plan (75k IQD)",
                "price_iqd": 75000,
                "duration_days": 30,
                "requires_wallet_topup": False,
                "charges_order_commission": True,
                "max_concurrent_orders": 6,
                "benefits_json": ["لا تتطلب شحناً مسبقاً", "أولوية قصوى", "إعداد العمولة مستقل للاعتماد"],
            },
        )

        # Pricing & Commission Rules
        PricingRule.objects.get_or_create(
            name="التعرفة الافتراضية لبغداد - متاجر",
            defaults={"city": baghdad, "order_type": Order.OrderType.PARTNER_STORE, "base_fee_iqd": 2000},
        )
        PricingRule.objects.get_or_create(
            name="التعرفة الافتراضية - مندوب خاص",
            defaults={"city": baghdad, "order_type": Order.OrderType.PRIVATE_RIDER, "base_fee_iqd": 3500},
        )
        CommissionRule.objects.get_or_create(
            name="عمولة طلبات المتاجر 10%",
            defaults={
                "order_type": Order.OrderType.PARTNER_STORE,
                "fee_type": CommissionRule.FeeType.PERCENT,
                "percent_rate": "10.00",
            },
        )
        CommissionRule.objects.get_or_create(
            name="عمولة المندوب الخاص 15%",
            defaults={
                "order_type": Order.OrderType.PRIVATE_RIDER,
                "fee_type": CommissionRule.FeeType.PERCENT,
                "percent_rate": "15.00",
            },
        )

        # Dev Wallets & Ledger
        get_or_create_wallet(wallet_type=Wallet.WalletType.PLATFORM_REVENUE)
        rider_wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=rider_user)
        post_ledger_entry(
            wallet_id=rider_wallet.id,
            entry_type=WalletLedger.EntryType.TOPUP,
            amount_iqd=50000,
            reference_type="SeedTopUp",
            reference_id="SEED-TOPUP-1",
            idempotency_key="seed:rider:topup:1",
            description="رصيد تطويري أولي للمندوب",
            actor=admin_user,
        )

        # Dev Orders (only if none exist yet)
        if not Order.objects.exists():
            o1, _ = create_order(
                customer=customer_user,
                order_type=Order.OrderType.PARTNER_STORE,
                branch=nakheel_branch,
                items_data=[{"product": str(kebab.id), "quantity": 2}],
                dropoff_address_snapshot={"address": "المنصور، بغداد"},
                idempotency_key="seed:order:1",
            )
            for next_st in (Order.Status.MERCHANT_ACCEPTED, Order.Status.PREPARING, Order.Status.READY_FOR_PICKUP):
                transition_order_status(order_id=o1.id, to_status=next_st, actor=merchant_user, actor_role="MERCHANT")
            assign_rider_atomically(order_id=o1.id, rider_id=rider_user.rider_profile.id, actor=rider_user)
            for next_st in (Order.Status.EN_ROUTE_TO_PICKUP, Order.Status.PICKED_UP, Order.Status.DELIVERED, Order.Status.COMPLETED):
                transition_order_status(order_id=o1.id, to_status=next_st, actor=rider_user, actor_role="RIDER")

            create_order(
                customer=customer_user,
                order_type=Order.OrderType.PRIVATE_RIDER,
                task_description="استلام طرد من الكرادة وتوصيله إلى الجادرية",
                pickup_address_snapshot={"address": "الكرادة داخل"},
                dropoff_address_snapshot={"address": "الجادرية"},
                idempotency_key="seed:order:2",
            )

        # Notification Templates, CMS, FAQs, Coupons, FeatureFlags, SystemSettings
        NotificationTemplate.objects.get_or_create(
            code="ORDER_CREATED",
            defaults={
                "event_type": "ORDER_CREATED",
                "channel": NotificationTemplate.Channel.PUSH,
                "title_ar": "تم استلام طلبك",
                "body_ar": "شكراً لاستخدامك جيبلي، يتم الآن معالجة طلبك.",
            },
        )
        NotificationTemplate.objects.get_or_create(
            code="ORDER_ASSIGNED",
            defaults={
                "event_type": "ORDER_ASSIGNED",
                "channel": NotificationTemplate.Channel.PUSH,
                "title_ar": "تم تعيين مندوب",
                "body_ar": "المندوب في طريقه لاستلام طلبك.",
            },
        )
        CMSPage.objects.get_or_create(
            slug="privacy-policy",
            defaults={
                "title_ar": "سياسة الخصوصية",
                "body_ar": "تلتزم منصة جيبلي (JEEBLI) بحماية بيانات العملاء والمندوبين والتجار وعدم مشاركة الموقع إلا أثناء الطلب النشط.",
            },
        )
        CMSPage.objects.get_or_create(
            slug="terms-of-service",
            defaults={
                "title_ar": "شروط الاستخدام",
                "body_ar": "توضح هذه الوثيقة ضوابط استخدام منصة جيبلي وسياسات الإلغاء والاسترداد وفق القانون العراقي.",
            },
        )
        FAQItem.objects.get_or_create(
            question_ar="كيف أطلب مندوباً من متجر غير مشترك؟",
            defaults={
                "category_ar": "الطلبات",
                "answer_ar": "من الصفحة الرئيسية اختر «اطلب مندوب» ثم أضف قائمة المشتريات والموقعين وسيقوم المندوب بشرائها وإرفاق الإيصال.",
            },
        )
        now = timezone.now()
        Coupon.objects.get_or_create(
            code="JEEBLI10",
            defaults={
                "discount_type": Coupon.DiscountType.PERCENT,
                "discount_value": 10,
                "max_discount_iqd": 5000,
                "min_order_iqd": 5000,
                "starts_at": now,
                "ends_at": now + timedelta(days=90),
            },
        )
        FeatureFlag.objects.get_or_create(
            key="ledger_integrity_enforced",
            defaults={
                "is_enabled": True,
                "is_security_protected": True,
                "description": "حماية دفتر القيود المالية ومنع الرصيد السالب (محمي أمنياً)",
            },
        )
        FeatureFlag.objects.get_or_create(
            key="loyalty_points_enabled",
            defaults={
                "is_enabled": True,
                "is_security_protected": False,
                "description": "تفعيل نظام النقاط والولاء للعملاء",
            },
        )
        FeatureFlag.objects.get_or_create(
            key="scheduled_orders_enabled",
            defaults={
                "is_enabled": True,
                "is_security_protected": False,
                "description": "السماح بجدولة الطلبات لوقت لاحق",
            },
        )
        SystemSetting.objects.get_or_create(
            key="default_currency",
            defaults={"value_json": {"code": "IQD", "symbol_ar": "د.ع"}, "is_public": True, "description": "العملة الافتراضية"},
        )
        SystemSetting.objects.get_or_create(
            key="default_timezone",
            defaults={"value_json": {"tz": "Asia/Baghdad"}, "is_public": True, "description": "التوقيت الافتراضي"},
        )
        if not SupportTicket.objects.exists():
            SupportTicket.objects.create(
                user=customer_user,
                subject="استفسار عن وقت التوصيل",
                description="أرغب بمعرفة أوقات الذروة في منطقة المنصور.",
                priority=SupportTicket.Priority.MEDIUM,
            )
        if not Complaint.objects.exists():
            Complaint.objects.create(
                complainant=customer_user,
                against_type=Complaint.AgainstType.PLATFORM,
                description="تجربة شكوى تطويرية للمراجعة في لوحة الدعم.",
            )

        self.stdout.write(self.style.SUCCESS("JEEBLI development seed data applied successfully."))
        if admin_user.mfa_enabled and admin_user.mfa_secret:
            live_totp = pyotp.TOTP(admin_user.mfa_secret).now()
            self.stdout.write(
                f"Dev Admin -> Phone: {admin_user.phone} | Password: JeebliAdmin!2026 | "
                f"MFA: Enabled | Current TOTP: {live_totp}"
            )
        else:
            self.stdout.write(
                f"Dev Admin -> Phone: {admin_user.phone} | Password: JeebliAdmin!2026 | "
                f"MFA: Disabled (can be enabled inside Admin Settings)"
            )
