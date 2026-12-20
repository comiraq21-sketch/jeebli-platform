"""TEST / Staging Synthetic Data Seeder & Safe One-Click Purge (includes Live Chat threads & two-way messages)."""

from __future__ import annotations

import secrets
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import CustomerProfile, RiderProfile, RoleCode, User, UserSession
from apps.accounts.permissions import require_admin_permission
from apps.accounts.services import ensure_role, ensure_role_profile, record_audit_log
from apps.catalog.models import Category, Product
from apps.common.responses import api_success
from apps.merchants.models import City, MerchantProfile, MerchantStore, StoreBranch
from apps.messaging.models import LiveChatMessage, LiveChatThread
from apps.orders.models import Order, OrderItem
from apps.support.models import Promotion, SupportTicket, SystemSetting
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet

TEST_REGISTRY_KEY = "jeebli_test_data_registry"


def _get_registry() -> dict:
    obj = SystemSetting.objects.filter(key=TEST_REGISTRY_KEY).first()
    if obj and isinstance(obj.value_json, dict):
        return dict(obj.value_json)
    return {}


def _save_registry(data: dict) -> None:
    obj, _ = SystemSetting.objects.get_or_create(
        key=TEST_REGISTRY_KEY,
        defaults={
            "is_public": False,
            "description": "سجل البيانات الافتراضية التجريبية (TEST) للحذف الآمن دفعة واحدة",
        },
    )
    obj.value_json = data
    obj.save(update_fields=["value_json", "updated_at"])


def seed_platform_test_data(*, actor=None, request=None) -> dict:
    """Idempotently seed tagged TEST customers, riders, merchants, orders, staff, tickets, banners & live chat threads."""
    now = timezone.now()
    reg = _get_registry()
    user_ids: set[str] = set(reg.get("user_ids") or [])
    store_ids: set[str] = set(reg.get("store_ids") or [])
    order_ids: set[str] = set(reg.get("order_ids") or [])
    thread_ids: set[str] = set(reg.get("thread_ids") or [])
    ticket_ids: set[str] = set(reg.get("ticket_ids") or [])
    banner_ids: set[str] = set(reg.get("banner_ids") or [])

    with transaction.atomic():
        # 1. 10 TEST Customers (Baghdad & Anbar, example.invalid, non-routable phones)
        customers: list[User] = []
        cust_names = [
            ("TEST - أحمد الكرادي (تجريبي)", "بغداد", "الكرادة الداخلية", True),
            ("TEST - زينب المنصور (تجريبي)", "بغداد", "المنصور شارع 14 رمضان", True),
            ("TEST - مصطفى الرمادي (تجريبي)", "الأنبار", "الرمادي حي التأميم", True),
            ("TEST - نور الفلوجة (تجريبي)", "الأنبار", "الفلوجة حي نزال", True),
            ("TEST - علي الجادرية (تجريبي)", "بغداد", "الجادرية قرب الجامعة", True),
            ("TEST - سارة الأعظمية (تجريبي)", "بغداد", "الأعظمية شارع عمر", True),
            ("TEST - حسين زيونة (تجريبي)", "بغداد", "زيونة شارع الربيعي", True),
            ("TEST - مريم العامرية (تجريبي)", "بغداد", "العامرية شارع العمل", False),
            ("TEST - كرار الدورة (تجريبي)", "بغداد", "الدورة حي الميكانيك", True),
            ("TEST - فاطمة حديثة (تجريبي)", "الأنبار", "حديثة المركز", True),
        ]
        for idx, (fname, city, addr, active) in enumerate(cust_names, start=1):
            phone = f"+96470000010{idx:02d}"
            u, created = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "full_name": fname,
                    "email": f"test.customer.{idx}@example.invalid",
                    "is_active": active,
                    "is_platform_owner": False,
                },
            )
            if created:
                u.set_password(secrets.token_urlsafe(16))
                u.save(update_fields=["password"])
            ensure_role_profile(u, RoleCode.CUSTOMER)
            cp = CustomerProfile.objects.filter(user=u).first()
            if cp:
                cp.city_name = city
                cp.default_address = f"[TEST] {addr}"
                cp.save(update_fields=["city_name", "default_address", "updated_at"])
            w = get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=u)
            if w.available_balance_iqd == 0:
                w.available_balance_iqd = 15000 * idx
                w.save(update_fields=["available_balance_iqd", "updated_at"])
            user_ids.add(str(u.id))
            customers.append(u)

        # 2. 8 TEST Riders
        riders: list[User] = []
        rider_specs = [
            ("TEST - مندوب حيدر السريع", "ACTIVE", True, "MOTORCYCLE", "بغداد", 33.3152, 44.3661),
            ("TEST - مندوب سجاد المنصور", "ACTIVE", True, "MOTORCYCLE", "بغداد", 33.3128, 44.3412),
            ("TEST - مندوب ياسر الكرادة", "ACTIVE", False, "MOTORCYCLE", "بغداد", 33.3015, 44.4210),
            ("TEST - مندوب عمر الرمادي", "ACTIVE", True, "CAR", "الأنبار", 33.4258, 43.2992),
            ("TEST - مندوب بلال الفلوجة", "PENDING_REVIEW", False, "MOTORCYCLE", "الأنبار", 33.3491, 43.7860),
            ("TEST - مندوب طارق زيونة", "SUSPENDED", False, "MOTORCYCLE", "بغداد", 33.3260, 44.4470),
            ("TEST - مندوب عباس الجادرية", "ACTIVE", True, "BICYCLE", "بغداد", 33.2775, 44.3821),
            ("TEST - مندوب زيد العامرية", "ACTIVE", False, "MOTORCYCLE", "بغداد", 33.3082, 44.2890),
        ]
        for idx, (fname, rstatus, online, vtype, city, lat, lng) in enumerate(rider_specs, start=1):
            phone = f"+96470000020{idx:02d}"
            u, created = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "full_name": fname,
                    "email": f"test.rider.{idx}@example.invalid",
                    "is_active": rstatus != "SUSPENDED",
                    "is_platform_owner": False,
                },
            )
            if created:
                u.set_password(secrets.token_urlsafe(16))
                u.save(update_fields=["password"])
            ensure_role_profile(u, RoleCode.RIDER)
            rp = RiderProfile.objects.filter(user=u).first()
            if rp:
                rp.status = rstatus
                rp.is_online = online
                rp.vehicle_type = vtype
                rp.plate_number = f"TEST-{idx:04d}"
                rp.city_name = city
                rp.current_lat = Decimal(str(lat))
                rp.current_lng = Decimal(str(lng))
                rp.admin_notes = "[TEST] سجل مندوب افتراضي تجريبي"
                rp.save()
            get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=u)
            user_ids.add(str(u.id))
            riders.append(u)

        # 3. 8 TEST Merchants / Restaurants + Branches + Products
        baghdad_city, _ = City.objects.get_or_create(name_ar="بغداد", defaults={"name_en": "Baghdad", "is_active": True})
        anbar_city, _ = City.objects.get_or_create(name_ar="الأنبار", defaults={"name_en": "Anbar", "is_active": True})
        stores: list[tuple[MerchantStore, StoreBranch, Product, User]] = []
        merchant_specs = [
            ("TEST - مطعم بغداد الأصيل", "RESTAURANT", "بغداد - الكرادة", True, 33.304, 44.423),
            ("TEST - شاورما المنصور الذهبي", "RESTAURANT", "بغداد - المنصور", True, 33.314, 44.346),
            ("TEST - بيتزا الفلوجة إكسبرس", "RESTAURANT", "الأنبار - الفلوجة", True, 33.350, 43.783),
            ("TEST - مشويات الرمادي", "RESTAURANT", "الأنبار - الرمادي", True, 33.427, 43.301),
            ("TEST - سوبرماركت النخيل", "SUPERMARKET", "بغداد - زيونة", True, 33.329, 44.449),
            ("TEST - حلويات الجادرية", "RESTAURANT", "بغداد - الجادرية", True, 33.279, 44.384),
            ("TEST - برغر دجلة", "RESTAURANT", "بغداد - الأعظمية", False, 33.372, 44.357),
            ("TEST - مخبز ومعجنات الرافدين", "BAKERY", "بغداد - العامرية", True, 33.309, 44.291),
        ]
        for idx, (sname, stype, addr, active, lat, lng) in enumerate(merchant_specs, start=1):
            phone = f"+96470000030{idx:02d}"
            owner_u, created = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "full_name": f"TEST - مالك {sname.replace('TEST - ', '')}",
                    "email": f"test.merchant.{idx}@example.invalid",
                    "is_active": True,
                    "is_platform_owner": False,
                },
            )
            if created:
                owner_u.set_password(secrets.token_urlsafe(16))
                owner_u.save(update_fields=["password"])
            ensure_role_profile(owner_u, RoleCode.MERCHANT_OWNER)
            mp, _ = MerchantProfile.objects.get_or_create(
                user=owner_u,
                defaults={"status": MerchantProfile.Status.ACTIVE},
            )
            if mp.status != MerchantProfile.Status.ACTIVE:
                mp.status = MerchantProfile.Status.ACTIVE
                mp.save(update_fields=["status", "updated_at"])
            store, _ = MerchantStore.objects.get_or_create(
                merchant=mp,
                name_ar=sname,
                defaults={
                    "name_en": f"TEST Store {idx}",
                    "store_type": stype,
                    "phone": phone,
                    "is_active": active,
                    "is_accepting_orders": active,
                    "description_ar": "[TEST] متجر افتراضي تجريبي لفحص المنصة",
                },
            )
            branch, _ = StoreBranch.objects.get_or_create(
                store=store,
                name="الفرع الرئيسي (تجريبي)",
                defaults={
                    "city": anbar_city if "الأنبار" in addr else baghdad_city,
                    "address_text": addr,
                    "lat": Decimal(str(lat)),
                    "lng": Decimal(str(lng)),
                    "is_paused": not active,
                },
            )
            cat, _ = Category.objects.get_or_create(
                store=store,
                name_ar="الأكثر طلباً (تجريبي)",
                defaults={"name_en": "TEST Popular", "sort_order": 1, "is_active": True},
            )
            prod, _ = Product.objects.get_or_create(
                store=store,
                category=cat,
                name_ar=f"وجبة تجريبية #{idx}",
                defaults={
                    "name_en": f"TEST Meal #{idx}",
                    "base_price_iqd": 8000 + (idx * 1500),
                    "is_available": True,
                    "description_ar": "[TEST] صنف تجريبي لاختبار الطلبات",
                },
            )
            user_ids.add(str(owner_u.id))
            store_ids.add(str(store.id))
            stores.append((store, branch, prod, owner_u))

        # 4. 8 TEST Orders across all lifecycle statuses
        orders: list[Order] = []
        order_statuses = [
            Order.Status.CREATED,
            Order.Status.MERCHANT_ACCEPTED,
            Order.Status.PREPARING,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.PICKED_UP,
            Order.Status.DELIVERED,
            Order.Status.CANCELLED,
            Order.Status.FAILED,
        ]
        for idx, st in enumerate(order_statuses, start=1):
            order_num = f"TEST-JB-2026-{idx:04d}"
            cust = customers[idx % len(customers)]
            rider_user = riders[idx % len(riders)]
            rider_profile = RiderProfile.objects.filter(user=rider_user).first()
            store, branch, prod, _ = stores[idx % len(stores)]
            subtotal = prod.base_price_iqd * 2
            delivery_fee = 3000
            order, created = Order.objects.get_or_create(
                order_number=order_num,
                defaults={
                    "customer": cust,
                    "branch": branch,
                    "rider": rider_profile if st not in {Order.Status.CREATED, Order.Status.CANCELLED} else None,
                    "order_type": Order.OrderType.PARTNER_STORE,
                    "status": st,
                    "payment_method": Order.PaymentMethod.COD,
                    "subtotal_iqd": subtotal,
                    "delivery_fee_iqd": delivery_fee,
                    "total_iqd": subtotal + delivery_fee,
                    "pickup_address_snapshot": {"address": branch.address_text, "lat": float(branch.lat or 33.315), "lng": float(branch.lng or 44.366)},
                    "dropoff_address_snapshot": {"address": f"[TEST] بغداد - عنوان تجريبي رقم {idx}", "lat": 33.3152, "lng": 44.3661},
                    "task_description": "[TEST] طلب افتراضي تجريبي للفحص",
                },
            )
            if created:
                OrderItem.objects.create(
                    order=order,
                    product=prod,
                    item_name_snapshot=prod.name_ar,
                    quantity=2,
                    unit_price_iqd=prod.base_price_iqd,
                )
            order_ids.add(str(order.id))
            orders.append(order)

        # 5. 6 TEST Staff Users across roles (NEVER is_platform_owner!)
        staff_specs = [
            ("TEST - مدير عام تجريبي (ثانٍ)", RoleCode.ADMIN_SUPER),
            ("TEST - مشرف عمليات تجريبي", RoleCode.ADMIN_OPS),
            ("TEST - موظف دعم تجريبي", RoleCode.ADMIN_SUPPORT),
            ("TEST - موظف مالية تجريبي", RoleCode.ADMIN_FINANCE),
            ("TEST - موظف محتوى وسيو تجريبي", RoleCode.ADMIN_SUPPORT),
            ("TEST - مراقب قراءة فقط تجريبي", RoleCode.ADMIN_OPS),
        ]
        for idx, (fname, rcode) in enumerate(staff_specs, start=1):
            phone = f"+96470000040{idx:02d}"
            su, created = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "full_name": fname,
                    "email": f"test.staff.{idx}@example.invalid",
                    "is_active": True,
                    "is_staff": True,
                    "is_superuser": False,
                    "is_platform_owner": False,
                },
            )
            if created:
                su.set_password(secrets.token_urlsafe(18))
                su.save(update_fields=["password"])
            role = ensure_role(rcode)
            su.user_roles.get_or_create(role=role)
            if not UserSession.objects.filter(user=su, revoked_at__isnull=True).exists():
                UserSession.objects.create(
                    user=su,
                    jti=f"test-jti-{secrets.token_hex(8)}",
                    device_id=f"test-device-{idx}",
                    device_platform="web",
                    ip_address="198.51.100.10",
                    expires_at=now + timedelta(days=7),
                )
            user_ids.add(str(su.id))

        # 6. TEST Support Tickets & Promotion Banner
        for idx in range(1, 4):
            t, _ = SupportTicket.objects.get_or_create(
                subject=f"[TEST] تذكرة دعم تجريبية رقم {idx}",
                defaults={
                    "user": customers[idx - 1],
                    "order": orders[idx - 1],
                    "category": "DELIVERY",
                    "description": "[TEST] وصف تجريبي لتذكرة دعم لاختبار لوحة الدعم دون بيانات حقيقية.",
                    "priority": "HIGH" if idx == 1 else "NORMAL",
                    "status": "OPEN" if idx < 3 else "RESOLVED",
                },
            )
            ticket_ids.add(str(t.id))

        banner, _ = Promotion.objects.get_or_create(
            title_ar="[TEST] عرض تجريبي للمعاينة",
            defaults={
                "subtitle_ar": "بنر تجريبي يظهر للتحقق فقط ويُحذف مع البيانات التجريبية",
                "is_active": False,
                "sort_order": 99,
                "starts_at": now,
                "ends_at": now + timedelta(days=30),
            },
        )
        banner_ids.add(str(banner.id))

        # 7. Step 7: Seed TEST Live Chat Threads & Realistic Two-Way Arabic Messages!
        chat_specs = [
            (
                customers[0],
                "CUSTOMER",
                None,
                orders[2],
                "[TEST] استفسار عميل تجريبي حول حالة الطلب",
                [
                    ("USER", "السلام عليكم، أين وصل طلبي التجريبي رقم TEST-JB-2026-0003؟"),
                    ("ADMIN", "أهلاً بك في دعم جيبلي! الطلب حالياً قيد التحضير في المطعم وسيخرج خلال دقائق."),
                    ("USER", "شكراً جزيلاً، يرجى إبلاغ المندوب بالاتصال عند الوصول."),
                ],
            ),
            (
                riders[0],
                "RIDER",
                None,
                orders[4],
                "[TEST] تواصل مندوب تجريبي حول موقع التسليم",
                [
                    ("USER", "مرحباً فريق العمليات، استلمت الطلب التجريبي TEST-JB-2026-0005 وأنا في الطريق."),
                    ("ADMIN", "ممتاز، تم تحديث المسار على الخريطة الحية. بالتوفيق!"),
                    ("USER", "هل يمكن تأكيد مبلغ الدفع عند الاستلام؟"),
                ],
            ),
            (
                stores[0][3],
                "RESTAURANT",
                stores[0][0],
                orders[1],
                "[TEST] تنسيق مطعم تجريبي حول تجهيز الطلب",
                [
                    ("USER", "مرحباً إدارة جيبلي، الطلب التجريبي TEST-JB-2026-0002 جاهز للتسليم للمندوب."),
                    ("ADMIN", "تم استلام الإشعار وتوجيه أقرب مندوب متاح لاستلام الطلب فوراً."),
                    ("USER", "ممتاز، بانتظار وصول المندوب."),
                ],
            ),
        ]
        for participant_user, ptype, pstore, porder, subj, msgs in chat_specs:
            thread, created = LiveChatThread.objects.get_or_create(
                user=participant_user,
                subject=subj,
                defaults={
                    "participant_type": ptype,
                    "store": pstore,
                    "order": porder,
                    "status": "OPEN",
                    "priority": "NORMAL",
                    "unread_admin_count": 1,
                    "last_message_preview": msgs[-1][1][:120],
                    "last_message_at": now,
                    "tags_json": ["TEST"],
                },
            )
            if created or not thread.messages.exists():
                for m_idx, (side, body) in enumerate(msgs):
                    LiveChatMessage.objects.create(
                        thread=thread,
                        sender=participant_user if side == "USER" else actor,
                        sender_side=side,
                        message_type="TEXT",
                        body=body,
                        read_at=None if m_idx == len(msgs) - 1 else now - timedelta(minutes=5 - m_idx),
                    )
                thread.unread_admin_count = 1
                thread.last_message_preview = msgs[-1][1][:120]
                thread.last_message_at = now
                thread.save(update_fields=["unread_admin_count", "last_message_preview", "last_message_at", "updated_at"])
            thread_ids.add(str(thread.id))

        # 8. Seed 2 tagged TEST Delivery Zones + unify Districts, Geofences, ServiceAreas, and Riders from ONE source of truth (get_dispatch_zones)
        from apps.dispatch.pricing_zones import get_dispatch_zones, save_dispatch_zones
        from apps.merchants.models import District, Geofence, ServiceArea

        existing_zones = [
            z for z in get_dispatch_zones() if not str(z.get("id", "")).startswith("test-zone-")
        ]
        test_zones = [
            {
                "id": "test-zone-karada",
                "name_ar": "[TEST] الكرادة — بغداد",
                "city_name": "بغداد",
                "color": "#FFC700",
                "shape": "circle",
                "center_lat": 33.3065,
                "center_lng": 44.4215,
                "radius_km": 4.5,
                "is_active": True,
            },
            {
                "id": "test-zone-mansour",
                "name_ar": "[TEST] المنصور — بغداد",
                "city_name": "بغداد",
                "color": "#38BDF8",
                "shape": "circle",
                "center_lat": 33.3152,
                "center_lng": 44.3490,
                "radius_km": 4.0,
                "is_active": True,
            },
            {
                "id": "test-zone-fallujah",
                "name_ar": "[TEST] الفلوجة — الأنبار",
                "city_name": "الأنبار",
                "color": "#10B981",
                "shape": "circle",
                "center_lat": 33.3490,
                "center_lng": 43.7860,
                "radius_km": 4.5,
                "is_active": True,
            },
        ]
        save_dispatch_zones(existing_zones + test_zones)

        # Synchronize Districts, Geofences, and ServiceAreas 1-to-1 with all active dispatch zones
        all_zones = [z for z in get_dispatch_zones() if z.get("id") and z.get("is_active", True)]
        synced_geofences: list[Geofence] = []
        for z in all_zones:
            z_name = str(z.get("name_ar") or z.get("id")).strip()
            z_city_name = str(z.get("city_name") or "بغداد").strip()
            z_city = anbar_city if "أنبار" in z_city_name or "الانبار" in z_city_name else baghdad_city
            z_lat = float(z.get("center_lat") or 33.3152)
            z_lng = float(z.get("center_lng") or 44.3661)

            dist_obj, _ = District.objects.get_or_create(
                city=z_city,
                name_ar=z_name,
                defaults={"name_en": str(z.get("id")), "is_active": True},
            )
            gf_obj, _ = Geofence.objects.get_or_create(
                city=z_city,
                district=dist_obj,
                name=z_name,
                defaults={
                    "polygon_geojson": {"type": "Point", "coordinates": [z_lng, z_lat]},
                    "is_active": True,
                },
            )
            synced_geofences.append(gf_obj)

        # Assign TEST riders evenly across ALL active zones (both working_zone_ids AND working_areas)
        if all_zones:
            # Ensure every zone has at least 1 TEST rider assigned, and every TEST rider has district coverage
            rider_profiles = [
                rp
                for r_user in riders
                for rp in [RiderProfile.objects.filter(user=r_user).first()]
                if rp is not None
            ]
            if rider_profiles:
                # Clear stale TEST zone assignments first so distribution is clean
                zone_buckets: dict[int, list[dict]] = {i: [] for i in range(len(rider_profiles))}
                for z_idx, z in enumerate(all_zones):
                    zone_buckets[z_idx % len(rider_profiles)].append(z)
                for r_idx, rp in enumerate(rider_profiles):
                    assigned = zone_buckets[r_idx] or [all_zones[r_idx % len(all_zones)]]
                    rp.working_zone_ids = [str(z["id"]) for z in assigned]
                    rp.working_areas = [str(z.get("name_ar") or z["id"]) for z in assigned]
                    rp.city_name = str(assigned[0].get("city_name") or "بغداد")
                    rp.save(update_fields=["working_zone_ids", "working_areas", "city_name", "updated_at"])

        # Link ServiceAreas for ALL active store branches so Service Areas never shows 0 for any selected store
        all_branches = list(StoreBranch.objects.all()[:15])
        for br in all_branches:
            for gf in synced_geofences:
                ServiceArea.objects.get_or_create(
                    branch=br,
                    geofence=gf,
                    defaults={"is_active": True},
                )

        # Seed TEST Addresses & Saved Locations so Regions Management never displays 0/0
        from apps.merchants.models import Address, SavedLocation

        synced_districts = list(District.objects.filter(is_active=True)[:7])
        for c_idx, c_user in enumerate(customers[:5]):
            dist_for_c = synced_districts[c_idx % len(synced_districts)] if synced_districts else None
            city_for_c = dist_for_c.city if dist_for_c else baghdad_city
            Address.objects.get_or_create(
                user=c_user,
                label=f"[TEST] عنوان {c_idx + 1}",
                defaults={
                    "city": city_for_c,
                    "district": dist_for_c,
                    "street": f"شارع {dist_for_c.name_ar if dist_for_c else 'الكرادة'} التجريبي",
                    "building": f"بناية {c_idx + 10}",
                    "lat": Decimal("33.315200") + Decimal(str(c_idx * 0.004)),
                    "lng": Decimal("44.366100") + Decimal(str(c_idx * 0.004)),
                    "is_default": True,
                },
            )
            SavedLocation.objects.get_or_create(
                user=c_user,
                title=f"[TEST] موقع محفوظ {c_idx + 1}",
                defaults={
                    "formatted_address": f"{city_for_c.name_ar} — {dist_for_c.name_ar if dist_for_c else 'المركز'}",
                    "lat": Decimal("33.315200") + Decimal(str(c_idx * 0.004)),
                    "lng": Decimal("44.366100") + Decimal(str(c_idx * 0.004)),
                },
            )

        # 9. Seed 3 TEST Notification Templates (never empty in Notification Studio)
        from apps.notifications.models import NotificationTemplate

        test_templates = [
            (
                "test_order_accepted",
                "ORDER_ACCEPTED",
                NotificationTemplate.Channel.IN_APP,
                "[TEST] تم قبول طلبك",
                "بدأ المطعم بتجهيز طلبك التجريبي في جيبلي، سنبلغك فور خروج المندوب.",
            ),
            (
                "test_rider_arrived",
                "RIDER_ARRIVED",
                NotificationTemplate.Channel.IN_APP,
                "[TEST] وصل المندوب إلى موقعك",
                "مندوب جيبلي التجريبي وصل إلى العنوان المحدد لتسليم طلبك.",
            ),
            (
                "test_welcome_offer",
                "WELCOME_OFFER",
                NotificationTemplate.Channel.IN_APP,
                "[TEST] أهلاً بك في منصة جيبلي",
                "استمتع بتجربة توصيل سريعة وآمنة مع الدفع عند الاستلام.",
            ),
        ]
        for code, evt, ch, t_ar, b_ar in test_templates:
            NotificationTemplate.objects.get_or_create(
                code=code,
                defaults={
                    "event_type": evt,
                    "channel": ch,
                    "title_ar": t_ar,
                    "body_ar": b_ar,
                    "is_active": True,
                },
            )

        registry_payload = {
            "active": True,
            "seeded_at": now.isoformat(),
            "user_ids": sorted(user_ids),
            "store_ids": sorted(store_ids),
            "order_ids": sorted(order_ids),
            "thread_ids": sorted(thread_ids),
            "ticket_ids": sorted(ticket_ids),
            "banner_ids": sorted(banner_ids),
            "counts": {
                "customers": len(customers),
                "riders": len(riders),
                "merchants": len(stores),
                "orders": len(orders),
                "staff": len(staff_specs),
                "tickets": len(ticket_ids),
                "chat_threads": len(thread_ids),
                "zones": len(test_zones),
            },
        }
        _save_registry(registry_payload)

        if actor:
            record_audit_log(
                actor=actor,
                action="TEST_DATA_SEEDED",
                entity_type="SystemSetting",
                entity_id=TEST_REGISTRY_KEY,
                after=registry_payload["counts"],
                request=request,
            )
        return registry_payload


def purge_platform_test_data(*, actor=None, request=None) -> dict:
    """Safely delete ONLY tagged TEST records without touching any real user, order, or Platform Owner."""
    reg = _get_registry()
    deleted = {}
    with transaction.atomic():
        thread_ids = reg.get("thread_ids") or []
        order_ids = reg.get("order_ids") or []
        ticket_ids = reg.get("ticket_ids") or []
        banner_ids = reg.get("banner_ids") or []
        store_ids = reg.get("store_ids") or []
        user_ids = reg.get("user_ids") or []

        deleted["chat_threads"] = LiveChatThread.objects.filter(id__in=thread_ids).delete()[0]
        deleted["tickets"] = SupportTicket.objects.filter(id__in=ticket_ids).delete()[0]
        deleted["banners"] = Promotion.objects.filter(id__in=banner_ids).delete()[0]
        deleted["orders"] = Order.objects.filter(id__in=order_ids, order_number__startswith="TEST-").delete()[0]
        test_stores_qs = MerchantStore.objects.filter(id__in=store_ids, name_ar__startswith="TEST")
        test_store_pks = list(test_stores_qs.values_list("id", flat=True))
        Product.objects.filter(store_id__in=test_store_pks).delete()
        Category.objects.filter(store_id__in=test_store_pks).delete()
        StoreBranch.objects.filter(store_id__in=test_store_pks).delete()
        deleted["stores"] = test_stores_qs.delete()[0]
        # Never delete any platform owner or superuser
        test_users_qs = User.objects.filter(id__in=user_ids, is_platform_owner=False, is_superuser=False).filter(
            email__iendswith="@example.invalid"
        )
        Wallet.objects.filter(owner_user__in=test_users_qs).delete()
        deleted["users"] = test_users_qs.delete()[0]

        from apps.dispatch.pricing_zones import get_dispatch_zones, save_dispatch_zones

        remaining_zones = [
            z for z in get_dispatch_zones() if not str(z.get("id", "")).startswith("test-zone-")
        ]
        save_dispatch_zones(remaining_zones)

        from apps.notifications.models import NotificationTemplate
        from apps.merchants.models import Geofence

        NotificationTemplate.objects.filter(code__startswith="test_").delete()
        Geofence.objects.filter(name__startswith="[TEST]").delete()

        _save_registry({"active": False, "purged_at": timezone.now().isoformat(), "counts": {}})
        if actor:
            record_audit_log(
                actor=actor,
                action="TEST_DATA_PURGED",
                entity_type="SystemSetting",
                entity_id=TEST_REGISTRY_KEY,
                after=deleted,
                request=request,
            )
    return deleted


class AdminTestDataStatusView(APIView):
    permission_classes = [IsAuthenticated, require_admin_permission("settings.view", "settings.manage")]

    def get(self, request):
        reg = _get_registry()
        return api_success(
            {
                "active": bool(reg.get("active")),
                "seeded_at": reg.get("seeded_at"),
                "purged_at": reg.get("purged_at"),
                "counts": reg.get("counts") or {},
            }
        )


class AdminTestDataSeedView(APIView):
    permission_classes = [IsAuthenticated, require_admin_permission("settings.manage")]

    def post(self, request):
        res = seed_platform_test_data(actor=request.user, request=request)
        return api_success(res, status_code=201)


class AdminTestDataPurgeView(APIView):
    permission_classes = [IsAuthenticated, require_admin_permission("settings.manage")]

    def post(self, request):
        res = purge_platform_test_data(actor=request.user, request=request)
        return api_success({"purged": True, "deleted": res})
