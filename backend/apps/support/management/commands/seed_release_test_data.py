"""Idempotent, non-destructive local-dev-only release test data seeder (TEST-tagged)."""

from __future__ import annotations

import os
import secrets
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import (
    CustomerProfile,
    MerchantProfile,
    RiderProfile,
    Role,
    RoleCode,
    User,
    UserRole,
)
from apps.catalog.models import Category, Inventory, Product, ProductOption, ProductVariant
from apps.dispatch.pricing_zones import get_dispatch_zones, save_dispatch_zones
from apps.merchants.models import City, District, Geofence, MerchantStore, ServiceArea, StoreBranch
from apps.wallets.models import Wallet


TEST_ACCOUNTS = [
    {
        "env_key": "TEST_SUPER_ADMIN_PASSWORD",
        "username": "test_super_admin",
        "phone": "+9647709990001",
        "email": "test.super.admin@test.jeebli.local",
        "full_name": "TEST مدير نظام كامل",
        "role": RoleCode.ADMIN_SUPER,
        "is_staff": True,
        "is_superuser": True,
    },
    {
        "env_key": "TEST_LIMITED_STAFF_PASSWORD",
        "username": "test_limited_staff",
        "phone": "+9647709990002",
        "email": "test.limited.staff@test.jeebli.local",
        "full_name": "TEST موظف محدود الصلاحيات",
        "role": RoleCode.ADMIN_FINANCE,
        "is_staff": True,
        "is_superuser": False,
    },
    {
        "env_key": "TEST_MERCHANT_OWNER_PASSWORD",
        "username": "test_merchant_owner",
        "phone": "+9647709990003",
        "email": "test.merchant@test.jeebli.local",
        "full_name": "TEST مالك مطعم",
        "role": RoleCode.MERCHANT_OWNER,
        "is_staff": False,
        "is_superuser": False,
    },
    {
        "env_key": "TEST_RIDER_PASSWORD",
        "username": "test_rider",
        "phone": "+9647709990004",
        "email": "test.rider@test.jeebli.local",
        "full_name": "TEST مندوب توصيل",
        "role": RoleCode.RIDER,
        "is_staff": False,
        "is_superuser": False,
    },
    {
        "env_key": "TEST_CUSTOMER_PASSWORD",
        "username": "test_customer",
        "phone": "+9647709990005",
        "email": "test.customer@test.jeebli.local",
        "full_name": "TEST عميل تجريبي",
        "role": RoleCode.CUSTOMER,
        "is_staff": False,
        "is_superuser": False,
    },
]

TEST_ZONE_ID = "z-test-release-01"


def _load_or_create_local_env_passwords(env_path: Path) -> dict[str, str]:
    """Load passwords from untracked local env file or generate fresh random ones without printing them."""
    existing: dict[str, str] = {}
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            k, v = stripped.split("=", 1)
            existing[k.strip()] = v.strip()

    changed = False
    for acc in TEST_ACCOUNTS:
        key = acc["env_key"]
        if not existing.get(key):
            existing[key] = os.environ.get(key) or f"Test!{secrets.token_urlsafe(12)}"
            changed = True

    if changed or not env_path.exists():
        lines = [
            "# Local-only TEST release credentials (untracked via .env.* in .gitignore)",
            "# Never commit or share this file.",
        ]
        for acc in TEST_ACCOUNTS:
            lines.append(f"{acc['env_key']}={existing[acc['env_key']]}")
        env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    return existing


class Command(BaseCommand):
    help = "Idempotently seed TEST-tagged local-dev release test data without deleting existing records."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Refusing to seed TEST release data when DEBUG=False (local development only).")

        env_path = Path(settings.BASE_DIR) / ".env.release_test.local"
        passwords = _load_or_create_local_env_passwords(env_path)

        with transaction.atomic():
            # 1. Roles & TEST Users
            users_by_username: dict[str, User] = {}
            for acc in TEST_ACCOUNTS:
                role_obj, _ = Role.objects.get_or_create(
                    code=acc["role"],
                    defaults={"name_ar": acc["role"]},
                )
                user, created = User.objects.get_or_create(
                    phone=acc["phone"],
                    defaults={
                        "email": acc["email"],
                        "full_name": acc["full_name"],
                        "is_active": True,
                        "is_staff": acc["is_staff"],
                        "is_superuser": acc["is_superuser"],
                    },
                )
                if not created:
                    user.email = acc["email"]
                    user.full_name = acc["full_name"]
                    user.is_active = True
                    user.is_staff = acc["is_staff"]
                    user.is_superuser = acc["is_superuser"]
                user.set_password(passwords[acc["env_key"]])
                user.save()
                UserRole.objects.get_or_create(user=user, role=role_obj)
                users_by_username[acc["username"]] = user

            # 2. Geography: City, District, Geofence, Dispatch Zone
            city, _ = City.objects.get_or_create(
                name_ar="TEST مدينة اختبار",
                defaults={
                    "name_en": "TEST City",
                    "governorate_ar": "TEST محافظة",
                    "is_active": True,
                },
            )
            district, _ = District.objects.get_or_create(
                city=city,
                name_ar="TEST قضاء اختبار",
                defaults={"name_en": "TEST District", "is_active": True},
            )
            geofence, _ = Geofence.objects.get_or_create(
                city=city,
                district=district,
                name="TEST نطاق خدمة اختبار",
                defaults={
                    "polygon_geojson": {
                        "type": "Polygon",
                        "coordinates": [
                            [
                                [44.34, 33.30],
                                [44.38, 33.30],
                                [44.38, 33.34],
                                [44.34, 33.34],
                                [44.34, 33.30],
                            ]
                        ],
                    },
                    "is_active": True,
                },
            )

            existing_zones = get_dispatch_zones()
            if not any(str(z.get("id")) == TEST_ZONE_ID for z in existing_zones):
                existing_zones.append(
                    {
                        "id": TEST_ZONE_ID,
                        "name_ar": "TEST زون اختبار",
                        "city_name": city.name_ar,
                        "city_id": str(city.id),
                        "district_id": str(district.id),
                        "geofence_id": str(geofence.id),
                        "center_lat": 33.32,
                        "center_lng": 44.36,
                        "radius_km": 3.0,
                        "is_active": True,
                    }
                )
                save_dispatch_zones(existing_zones)

            # 3. Profiles (Customer, Rider linked by working_zone_ids, Merchant)
            customer_user = users_by_username["test_customer"]
            CustomerProfile.objects.get_or_create(user=customer_user)

            rider_user = users_by_username["test_rider"]
            rider_profile, _ = RiderProfile.objects.get_or_create(
                user=rider_user,
                defaults={
                    "status": RiderProfile.Status.ACTIVE,
                    "vehicle_type": RiderProfile.VehicleType.MOTORCYCLE,
                    "plate_number": "TEST-1001",
                    "city_name": city.name_ar,
                    "working_zone_ids": [TEST_ZONE_ID],
                    "working_areas": ["TEST زون اختبار"],
                    "is_online": True,
                },
            )
            if TEST_ZONE_ID not in (rider_profile.working_zone_ids or []):
                rider_profile.working_zone_ids = [TEST_ZONE_ID]
                rider_profile.working_areas = ["TEST زون اختبار"]
                rider_profile.status = RiderProfile.Status.ACTIVE
                rider_profile.is_online = True
                rider_profile.save(update_fields=["working_zone_ids", "working_areas", "status", "is_online", "updated_at"])

            merchant_user = users_by_username["test_merchant_owner"]
            merchant_profile, _ = MerchantProfile.objects.get_or_create(
                user=merchant_user,
                defaults={"business_name": "TEST مجموعة الاختبار", "status": MerchantProfile.Status.ACTIVE},
            )

            # 4. Store, Branch, ServiceArea, Categories, Products, Options, Variants, Inventory
            store, _ = MerchantStore.objects.get_or_create(
                merchant=merchant_profile,
                name_ar="TEST مطعم الاختبار",
                defaults={
                    "name_en": "TEST Restaurant",
                    "store_type": MerchantStore.StoreType.RESTAURANT,
                    "description_ar": "متجر اختبار محلي معزول للتحقق قبل الإطلاق.",
                    "is_active": True,
                    "is_featured": True,
                },
            )
            branch, _ = StoreBranch.objects.get_or_create(
                store=store,
                name="TEST الفرع الرئيسي",
                defaults={
                    "city": city,
                    "district": district,
                    "address_text": "TEST شارع الاختبار الرئيسي",
                    "lat": Decimal("33.320000"),
                    "lng": Decimal("44.360000"),
                    "delivery_fee_iqd": 2500,
                    "min_order_iqd": 5000,
                    "prep_time_minutes": 15,
                    "is_paused": False,
                },
            )
            ServiceArea.objects.get_or_create(
                branch=branch,
                geofence=geofence,
                defaults={"delivery_fee_override_iqd": 2500, "is_active": True},
            )

            cat_main, _ = Category.objects.get_or_create(
                store=store,
                name_ar="TEST وجبات رئيسية",
                defaults={"name_en": "TEST Main Dishes", "sort_order": 1, "is_active": True},
            )
            cat_drinks, _ = Category.objects.get_or_create(
                store=store,
                name_ar="TEST مشروبات",
                defaults={"name_en": "TEST Drinks", "sort_order": 2, "is_active": True},
            )

            prod_burger, _ = Product.objects.get_or_create(
                store=store,
                sku="TEST-BRG-01",
                defaults={
                    "category": cat_main,
                    "name_ar": "TEST برغر كلاسيك",
                    "name_en": "TEST Classic Burger",
                    "base_price_iqd": 8000,
                    "is_available": True,
                    "sort_order": 1,
                },
            )
            prod_juice, _ = Product.objects.get_or_create(
                store=store,
                sku="TEST-JUC-01",
                defaults={
                    "category": cat_drinks,
                    "name_ar": "TEST عصير برتقال",
                    "name_en": "TEST Orange Juice",
                    "base_price_iqd": 3000,
                    "is_available": True,
                    "sort_order": 2,
                },
            )

            ProductVariant.objects.get_or_create(
                product=prod_burger,
                name_ar="TEST حجم كبير",
                defaults={"name_en": "TEST Large", "sku": "TEST-BRG-01-L", "price_delta_iqd": 2000, "is_available": True},
            )
            ProductOption.objects.get_or_create(
                product=prod_burger,
                group_name_ar="TEST إضافات",
                option_name_ar="TEST جبن إضافي",
                defaults={"is_required": False, "max_select": 2, "price_delta_iqd": 1000, "is_available": True},
            )

            Inventory.objects.get_or_create(
                branch=branch,
                product=prod_burger,
                variant=None,
                defaults={"quantity_on_hand": 50, "low_stock_threshold": 5, "track_inventory": True},
            )
            Inventory.objects.get_or_create(
                branch=branch,
                product=prod_juice,
                variant=None,
                defaults={"quantity_on_hand": 40, "low_stock_threshold": 5, "track_inventory": True},
            )

            # 5. Wallets with TEST balances (created idempotently)
            Wallet.objects.get_or_create(
                owner_user=customer_user,
                wallet_type=Wallet.WalletType.CUSTOMER,
                defaults={"available_balance_iqd": 100_000},
            )
            Wallet.objects.get_or_create(
                owner_user=rider_user,
                wallet_type=Wallet.WalletType.RIDER,
                defaults={"available_balance_iqd": 50_000},
            )
            Wallet.objects.get_or_create(
                owner_store=store,
                wallet_type=Wallet.WalletType.MERCHANT,
                defaults={"available_balance_iqd": 75_000},
            )

        self.stdout.write(
            self.style.SUCCESS(
                "TEST release scenario seeded idempotently (credentials stored locally in .env.release_test.local; no secrets printed)."
            )
        )
