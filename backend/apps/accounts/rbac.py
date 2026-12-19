"""Granular RBAC Permission Catalog, Role Baselines, and Per-User Permission Resolution."""

from __future__ import annotations

from apps.accounts.models import (
    PLATFORM_ADMIN_ROLES,
    Permission,
    Role,
    RoleCode,
    RolePermission,
    User,
    UserPermissionOverride,
)
from apps.accounts.services import ROLE_LABELS

MODULE_ORDER = [
    "dashboard",
    "map",
    "zones",
    "customers",
    "riders",
    "merchants",
    "orders",
    "wallets",
    "subscriptions",
    "notifications",
    "live_chat",
    "customer_app",
    "landing",
    "seo",
    "cms",
    "reports",
    "support",
    "staff",
    "settings",
]

MODULE_LABELS_AR: dict[str, str] = {
    "dashboard": "الرئيسية والإحصاءات",
    "map": "خريطة العمليات والتتبع الحي",
    "zones": "الزونات وأجور التوصيل والمناطق",
    "customers": "إدارة العملاء والولاء",
    "riders": "إدارة المندوبين والأرشيف",
    "merchants": "المطاعم والمتاجر والمنتجات",
    "orders": "الطلبات والتوزيع والوساطة",
    "wallets": "المحافظ والمالية والتسويات",
    "subscriptions": "الاشتراكات والباقات",
    "notifications": "الإشعارات والحملات",
    "live_chat": "مركز الدردشة المباشرة",
    "customer_app": "إعدادات تطبيق العميل",
    "landing": "إدارة الصفحة والموقع التعريفي",
    "seo": "إدارة السيو والأرشفة",
    "cms": "المحتوى والعروض والبنرات",
    "reports": "التقارير والأرباح والخسائر",
    "support": "الدعم والشكاوى والنزاعات",
    "staff": "إدارة الموظفين والصلاحيات والتدقيق",
    "settings": "الإعدادات العامة والنظام والصيانة",
}

DEFAULT_PERMISSIONS: list[tuple[str, str, str, str]] = [
    # 1. Dashboard
    ("dashboard.view", "dashboard", "عرض لوحة القيادة الرئيسية والإحصاءات التنفيذية", "View executive dashboard & KPIs"),
    # 2. Live Map
    ("map.view", "map", "الدخول إلى صفحة الخريطة والتتبع الحي المستقلة", "Access standalone Live Operations Map page"),
    ("map.manage", "map", "إدارة وتحديث مواقع الفروع والمندوبين على الخريطة", "Manage branches & rider locations on standalone map"),
    # 3. Zones & Delivery Pricing
    ("zones.view", "zones", "عرض الزونات الجغرافية وأجور التوصيل والمدن والأحياء", "View delivery zones, pricing & districts"),
    ("zones.manage", "zones", "إنشاء وتعديل وحذف الزونات وأجور التوصيل والمدن", "Create/edit/delete delivery zones & pricing"),
    # 4. Customers
    ("customers.view", "customers", "عرض العملاء وملفاتهم وسجل طلباتهم", "View customers list & details"),
    ("customers.view_phone", "customers", "عرض أرقام الهواتف الكاملة للعملاء والمندوبين", "View full unmasked phone numbers"),
    ("customers.reset_password", "customers", "إعادة تعيين كلمة مرور العميل (بإعادة مصادقة)", "Reset customer password with re-auth"),
    ("customers.manage", "customers", "إضافة وتعديل وإيقاف العملاء وإدارة نقاط الولاء", "Create/edit/suspend customers & loyalty"),
    # 5. Riders
    ("riders.view", "riders", "عرض المندوبين وحالاتهم وأرشيف المستمسكات", "View riders & documents archive"),
    ("riders.documents", "riders", "مراجعة واعتماد أو رفض مستمسكات ووثائق المندوبين", "Review & approve/reject rider documents"),
    ("riders.manage", "riders", "اعتماد وتعديل وإيقاف المندوبين وتعبئة المحفظة", "Approve/edit/suspend riders"),
    # 6. Merchants & Catalog
    ("merchants.view", "merchants", "عرض المطاعم والمتاجر والفروع والمنتجات", "View merchants, branches & catalog"),
    ("merchants.catalog", "merchants", "إدارة أقسام ومنتجات وأسعار المطاعم والمتاجر", "Manage store categories, products & prices"),
    ("merchants.portal_access", "merchants", "إدارة حسابات بوابة المطعم وكلمات مرور التجار والموظفين", "Manage restaurant portal accounts & passwords"),
    ("merchants.manage", "merchants", "إنشاء وتعديل واعتماد وإيقاف المتاجر والفروع", "Create, edit, approve & suspend stores"),
    # 7. Orders & Dispatch
    ("orders.view", "orders", "عرض الطلبات ومراقبة مراحل التوصيل المباشر", "View orders & live delivery monitor"),
    ("orders.dispatch", "orders", "توزيع وإعادة تعيين المندوبين وإدارة التوجيه الذكي", "Dispatch & reassign riders to orders"),
    ("orders.cancel", "orders", "إلغاء الطلبات وتطبيق الاسترداد أو الغرامات", "Cancel orders & apply refunds/penalties"),
    ("orders.manage", "orders", "إدارة الطلبات وتغيير الحالات والوساطة الكاملة", "Full order management & mediation"),
    # 8. Wallets & Finance
    ("wallets.view", "wallets", "عرض المحافظ وسجل القيود المالية والعمولات", "View wallets & financial ledger"),
    ("wallets.topups", "wallets", "مراجعة واعتماد أو رفض طلبات الشحن اليدوي للمحافظ", "Approve/reject manual wallet topups"),
    ("wallets.settlements", "wallets", "تنفيذ التسويات المالية للمطاعم والمندوبين وقنوات التحصيل", "Execute merchant & rider settlements"),
    ("wallets.commissions", "wallets", "إدارة قواعد العمولات ونسب المنصة والإعدادات المالية", "Manage commission rules & finance settings"),
    ("wallets.manage", "wallets", "صلاحية مالية شاملة (شحن، تسويات، قيود يدوية، وإعدادات)", "Full financial & wallet management"),
    # 9. Subscriptions
    ("subscriptions.view", "subscriptions", "عرض الباقات واشتراكات المناديب", "View subscription plans & riders"),
    ("subscriptions.manage", "subscriptions", "تفعيل وتجديد الاشتراكات وإنشاء وتعديل الباقات", "Activate/renew subscriptions & plans"),
    # 10. Notifications
    ("notifications.view", "notifications", "عرض الإشعارات الواردة وسجل الحملات", "View incoming alerts & campaigns"),
    ("notifications.manage", "notifications", "إرسال البث الجماعي وإدارة قوالب الإشعارات", "Broadcast notifications & edit templates"),
    # 11. Live Chat
    ("live_chat.view", "live_chat", "عرض مركز الدردشة المباشرة والمحادثات", "View live chat center & threads"),
    ("live_chat.reply", "live_chat", "الرد على العملاء والمندوبين والتجار وإرسال المرفقات", "Reply & send attachments in live chat"),
    ("live_chat.manage", "live_chat", "تعيين وإغلاق المحادثات وتعديل إعدادات الدردشة", "Assign/close chats & edit live chat config"),
    # 12. Customer App Settings
    ("customer_app.view", "customer_app", "الدخول إلى صفحة إعدادات تطبيق العميل المستقلة", "Access standalone Customer App Settings page"),
    ("customer_app.manage", "customer_app", "تعديل وحفظ إعدادات تطبيق العميل والهوية ووضع الصيانة", "Edit & save Customer App identity & maintenance"),
    ("customer_app.ads", "customer_app", "إدارة سلايد شو الرئيسية والإعلان المنبثق ورفع الصور", "Manage Home slideshow, promo popups & media"),
    ("customer_app.coupons", "customer_app", "إدارة الكوبونات وحملات الخصومات التلقائية", "Manage promo coupons & auto discounts"),
    ("customer_app.membership", "customer_app", "إدارة باقات جيبلي بلس VIP ونقاط الولاء", "Manage Jeebli Plus VIP & loyalty tiers"),
    ("customer_app.growth", "customer_app", "إدارة برنامج دعوة الأصدقاء والمسابقات والسحب الأسبوعي", "Manage referrals & grand weekly contests"),
    ("customer_app.courier", "customer_app", "إدارة تسعير خدمة طلب مندوب خاص والشراء من أي متجر", "Manage private courier & buy-anything pricing"),
    ("customer_app.jobs", "customer_app", "إدارة قسم الوظائف وفرص العمل (وظائف جيبلي)", "Manage Jeebli jobs & careers listings"),
    ("customer_app.push", "customer_app", "إدارة ربط بوابة الإشعارات الفورية وإرسال الإشعار التجريبي", "Manage push gateway & send instant test push"),
    ("customer_app.integrations", "customer_app", "إدارة مفاتيح API وتكاملات Google وFacebook وWhatsApp OTP وZainCash", "Manage OAuth, WhatsApp OTP & API keys"),
    # 13. Landing Page & Public Pages
    ("landing.view", "landing", "عرض إعدادات الصفحة الرئيسية التعريفية والموقع العام", "View landing website settings & previews"),
    ("landing.manage", "landing", "تعديل وحفظ ونشر الصفحة الرئيسية وروابط التطبيقات والتذييل", "Edit & publish landing page, app links & footer"),
    ("landing.contact", "landing", "استعراض والرد على رسائل صفحة «تواصل معنا» وأرشفتها", "Read & manage Contact Us inbox messages"),
    ("pages.manage", "landing", "إدارة الصفحات والسياسات (الخصوصية، الشروط، وإنشاء الصفحات)", "Manage public pages, privacy, terms & footer links"),
    # 14. SEO & Indexing
    ("seo.view", "seo", "عرض إعدادات السيو وخريطة الموقع وتقارير الفحص وأخطاء 404", "View SEO settings, sitemap, audit & 404 logs"),
    ("seo.manage", "seo", "تعديل إعدادات السيو وملف robots.txt وخريطة الموقع والبيانات المنظمة", "Manage SEO, sitemap, robots.txt & structured data"),
    ("seo.redirects", "seo", "إدارة التحويلات (301/302) ومعالجة الروابط المفقودة 404", "Manage 301/302 redirects & 404 resolution"),
    # 15. CMS & Offers
    ("cms.view", "cms", "عرض البنرات والعروض والصفحات والأسئلة الشائعة", "View CMS pages, banners & FAQs"),
    ("cms.banners", "cms", "إدارة البنرات الترويجية والعروض الإعلانية", "Manage promotional banners & offers"),
    ("cms.coupons", "cms", "إدارة الكوبونات والخصومات الترويجية", "Manage promo coupons & discounts"),
    ("cms.manage", "cms", "تعديل ونشر كافة محتويات CMS وإعدادات الهوية", "Full CMS content & branding management"),
    # 16. Reports & Analytics
    ("reports.view", "reports", "عرض التقارير المالية والتشغيلية والأرباح والخسائر", "View financial P&L & analytics reports"),
    ("reports.expenses", "reports", "تسجيل وتعديل المصاريف التشغيلية للمنصة", "Manage operating expenses"),
    ("reports.export", "reports", "تصدير التقارير المالية والتشغيلية (CSV / Excel)", "Export financial & operational reports"),
    # 17. Support & Disputes
    ("support.view", "support", "عرض التذاكر والشكاوى والنزاعات", "View tickets, complaints & disputes"),
    ("support.manage", "support", "الرد على التذاكر وحسم النزاعات والاسترداد المالي", "Resolve tickets, disputes & refunds"),
    # 18. Staff, Sessions & Audit
    ("staff.view", "staff", "عرض قائمة الموظفين والحسابات الإدارية", "View staff users list"),
    ("staff.manage", "staff", "إضافة وتعديل الموظفين وتخصيص صلاحيات المستخدم والأدوار", "Create/edit staff & manage permissions/roles"),
    ("staff.sessions", "staff", "مراقبة وإنهاء الجلسات النشطة للموظفين عن بُعد", "Monitor & revoke active staff sessions"),
    ("staff.audit", "staff", "استعراض سجل التدقيق والرقابة الأمنية الشامل", "Inspect full security audit logs"),
    # 19. General Settings & System Maintenance
    ("settings.view", "settings", "عرض الإعدادات العامة وصحة النظام", "View system settings & health"),
    ("settings.manage", "settings", "تعديل الإعدادات العامة وهوية المنصة", "Modify general platform settings"),
    ("settings.server", "settings", "فحص السيرفر والاتصال وتعديل إعدادات خادم AWS", "Inspect AWS server health & edit endpoints"),
    ("settings.invoice", "settings", "تخصيص تصميم الفواتير ورفع شعار الشركة", "Customize invoices & upload company logo"),
    ("settings.backups", "settings", "إدارة النسخ الاحتياطي اليدوي والتلقائي (يومي/أسبوعي/شهري)", "Manage manual & scheduled DB backups"),
    ("settings.operations", "settings", "تعديل قواعد التشغيل والتوصيل والعمولات الافتراضية", "Configure operations & delivery rules"),
    ("settings.security", "settings", "إدارة إعدادات الأمان والمصادقة الثنائية (MFA) والجلسات", "Manage security policies & MFA"),
    ("settings.flags", "settings", "تفعيل وتعطيل مفاتيح الميزات (Feature Flags) وسجل النظام", "Toggle feature flags & inspect system registry"),
    ("maintenance.manage", "settings", "إدارة وضع الصيانة الشامل للنظام (تفعيل / إيقاف / جدولة)", "Manage global system maintenance mode"),
]

ALL_PERMISSION_CODES: list[str] = [p[0] for p in DEFAULT_PERMISSIONS]

DEFAULT_ROLE_PERMISSIONS: dict[str, list[str]] = {
    RoleCode.ADMIN_SUPER: list(ALL_PERMISSION_CODES),
    RoleCode.ADMIN_OPS: [
        "dashboard.view",
        "map.view",
        "map.manage",
        "zones.view",
        "zones.manage",
        "customers.view",
        "customers.manage",
        "riders.view",
        "riders.documents",
        "riders.manage",
        "merchants.view",
        "merchants.catalog",
        "merchants.portal_access",
        "merchants.manage",
        "orders.view",
        "orders.dispatch",
        "orders.cancel",
        "orders.manage",
        "notifications.view",
        "notifications.manage",
        "live_chat.view",
        "live_chat.reply",
        "customer_app.view",
        "customer_app.ads",
        "customer_app.coupons",
        "customer_app.courier",
        "landing.view",
        "landing.contact",
        "cms.view",
        "cms.banners",
        "cms.coupons",
        "reports.view",
        "support.view",
    ],
    RoleCode.ADMIN_FINANCE: [
        "dashboard.view",
        "wallets.view",
        "wallets.topups",
        "wallets.settlements",
        "wallets.commissions",
        "wallets.manage",
        "subscriptions.view",
        "subscriptions.manage",
        "reports.view",
        "reports.expenses",
        "reports.export",
        "orders.view",
        "riders.view",
        "merchants.view",
        "notifications.view",
        "settings.invoice",
    ],
    RoleCode.ADMIN_SUPPORT: [
        "dashboard.view",
        "map.view",
        "zones.view",
        "customers.view",
        "riders.view",
        "merchants.view",
        "orders.view",
        "orders.dispatch",
        "orders.manage",
        "support.view",
        "support.manage",
        "live_chat.view",
        "live_chat.reply",
        "landing.view",
        "landing.contact",
        "notifications.view",
        "notifications.manage",
        "cms.view",
    ],
}


def ensure_default_rbac() -> None:
    """Idempotently populate admin roles, permission catalog, and baseline role-permission links."""
    perm_by_code: dict[str, Permission] = {}
    for code, module, desc_ar, desc_en in DEFAULT_PERMISSIONS:
        perm, created = Permission.objects.get_or_create(
            code=code,
            defaults={
                "module": module,
                "description_ar": desc_ar,
                "description_en": desc_en,
            },
        )
        if not created and (
            perm.module != module
            or perm.description_ar != desc_ar
            or perm.description_en != desc_en
        ):
            perm.module = module
            perm.description_ar = desc_ar
            perm.description_en = desc_en
            perm.save(update_fields=["module", "description_ar", "description_en", "updated_at"])
        perm_by_code[code] = perm

    for role_code in PLATFORM_ADMIN_ROLES:
        name_ar, name_en = ROLE_LABELS.get(role_code, (role_code, role_code))
        role, role_created = Role.objects.get_or_create(
            code=role_code,
            defaults={"name_ar": name_ar, "name_en": name_en},
        )
        if role_created or role_code == RoleCode.ADMIN_SUPER or not RolePermission.objects.filter(role=role).exists():
            default_codes = DEFAULT_ROLE_PERMISSIONS.get(role_code, [])
            RolePermission.objects.bulk_create(
                [
                    RolePermission(role=role, permission=perm_by_code[c])
                    for c in default_codes
                    if c in perm_by_code
                ],
                ignore_conflicts=True,
            )


def get_role_baseline_permissions(user: User) -> set[str]:
    ensure_default_rbac()
    if user.is_superuser or user.has_role(RoleCode.ADMIN_SUPER):
        return set(ALL_PERMISSION_CODES)
    role_ids = list(user.user_roles.values_list("role_id", flat=True))
    if not role_ids:
        return set()
    return set(
        RolePermission.objects.filter(role_id__in=role_ids).values_list("permission__code", flat=True)
    )


def get_user_effective_permissions(user: User) -> list[str]:
    ensure_default_rbac()
    if user.is_superuser:
        return list(ALL_PERMISSION_CODES)
    effective = get_role_baseline_permissions(user)
    overrides = UserPermissionOverride.objects.filter(user=user).select_related("permission")
    for ov in overrides:
        if ov.is_granted:
            effective.add(ov.permission.code)
        else:
            effective.discard(ov.permission.code)
    order_idx = {code: idx for idx, code in enumerate(ALL_PERMISSION_CODES)}
    return sorted(effective, key=lambda c: order_idx.get(c, 999))


def user_has_permission(user: User, code: str) -> bool:
    if not user or not user.is_authenticated:
        return False
    if getattr(user, "is_platform_owner", False) or user.is_superuser:
        return True
    return code in set(get_user_effective_permissions(user))


def mask_email_address(email: str | None) -> str:
    """Always mask email local part for default privacy across admin screens."""
    raw = str(email or "").strip()
    if not raw or "@" not in raw:
        return ""
    local, domain = raw.split("@", 1)
    prefix = local[:2] if len(local) > 2 else local[:1]
    return f"{prefix}•••@{domain}"


def mask_phone_number(phone: str | None) -> str:
    """Always mask middle digits of a phone number for default privacy across admin screens."""
    raw = str(phone or "").strip()
    if not raw:
        return ""
    if len(raw) <= 6:
        return "••••"
    return f"{raw[:5]}•••••{raw[-3:]}"


def mask_phone_for_viewer(phone: str | None, viewer: User | None = None, *, default_masked: bool = True) -> str:
    """Return masked phone by default for all admin directory/detail responses; full phone requires explicit audited reveal."""
    raw = str(phone or "").strip()
    if not raw:
        return ""
    if default_masked:
        return mask_phone_number(raw)
    if viewer and (
        getattr(viewer, "is_platform_owner", False)
        or getattr(viewer, "is_superuser", False)
        or user_has_permission(viewer, "customers.view_phone")
    ):
        return raw
    return mask_phone_number(raw)


def get_grouped_permission_catalog() -> list[dict]:
    ensure_default_rbac()
    grouped: dict[str, list[dict]] = {m: [] for m in MODULE_ORDER}
    for perm in Permission.objects.filter(code__in=ALL_PERMISSION_CODES):
        grouped.setdefault(perm.module, []).append(
            {
                "code": perm.code,
                "description_ar": perm.description_ar,
                "description_en": perm.description_en,
            }
        )
    order_idx = {code: idx for idx, code in enumerate(ALL_PERMISSION_CODES)}
    result = []
    for mod in MODULE_ORDER:
        items = sorted(grouped.get(mod, []), key=lambda x: order_idx.get(x["code"], 999))
        if items:
            result.append(
                {
                    "module": mod,
                    "label_ar": MODULE_LABELS_AR.get(mod, mod),
                    "permissions": items,
                }
            )
    return result
