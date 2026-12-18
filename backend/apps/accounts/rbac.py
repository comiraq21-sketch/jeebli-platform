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
    "customers",
    "riders",
    "merchants",
    "orders",
    "wallets",
    "subscriptions",
    "notifications",
    "live_chat",
    "customer_app",
    "reports",
    "support",
    "cms",
    "seo",
    "staff",
    "settings",
]

MODULE_LABELS_AR: dict[str, str] = {
    "dashboard": "الرئيسية والإحصاءات",
    "map": "خريطة العمليات والتتبع الحي (صفحة مستقلة)",
    "customers": "إدارة العملاء",
    "riders": "إدارة المندوبين والأرشيف",
    "merchants": "المطاعم والمتاجر",
    "orders": "الطلبات والوساطة",
    "wallets": "المحافظ والمالية",
    "subscriptions": "الاشتراكات والباقات",
    "notifications": "الإشعارات والحملات",
    "live_chat": "مركز الدردشة المباشرة",
    "customer_app": "إعدادات تطبيق العميل",
    "reports": "التقارير والأرباح والخسائر",
    "support": "الدعم والشكاوى والنزاعات",
    "cms": "إدارة المحتوى والصفحات",
    "seo": "إدارة السيو والأرشفة",
    "staff": "إدارة الموظفين والصلاحيات",
    "settings": "الإعدادات العامة والنظام",
}

DEFAULT_PERMISSIONS: list[tuple[str, str, str, str]] = [
    ("dashboard.view", "dashboard", "عرض لوحة القيادة الرئيسية", "View executive dashboard"),
    ("map.view", "map", "الدخول إلى صفحة الخريطة والتتبع الحي المستقلة (زر الشريط العلوي)", "Access standalone Live Operations Map page"),
    ("map.manage", "map", "إدارة وتحديث مواقع الفروع والمندوبين على الخريطة المستقلة", "Manage branches & rider locations on standalone map"),
    ("customers.view", "customers", "عرض العملاء وملفاتهم", "View customers list & details"),
    ("customers.manage", "customers", "إضافة وتعديل وإيقاف العملاء والولاء", "Create/edit/suspend customers"),
    ("riders.view", "riders", "عرض المندوبين وأرشيف المستمسكات", "View riders & documents archive"),
    ("riders.manage", "riders", "اعتماد وتعديل وإيقاف المندوبين وتعبئة المحفظة", "Approve/edit/suspend riders"),
    ("merchants.view", "merchants", "عرض المطاعم والمتاجر والفروع والمنتجات", "View merchants, branches & catalog"),
    ("merchants.manage", "merchants", "إنشاء وتعديل وإيقاف المتاجر وكلمات المرور", "Manage stores, staff & credentials"),
    ("orders.view", "orders", "عرض الطلبات ومراقبة التوصيل", "View orders & live monitor"),
    ("orders.manage", "orders", "تحويل المناديب وإلغاء الطلبات والوساطة", "Reassign riders, cancel & mediate orders"),
    ("wallets.view", "wallets", "عرض المحافظ وسجل القيود المالية", "View wallets & financial ledger"),
    ("wallets.manage", "wallets", "تأكيد الشحن اليدوي والتسويات وإعدادات المالية", "Approve topups, manual credits & settlements"),
    ("subscriptions.view", "subscriptions", "عرض الباقات واشتراكات المناديب", "View subscription plans & riders"),
    ("subscriptions.manage", "subscriptions", "تفعيل وتجديد الاشتراكات وإدارة الباقات", "Activate/renew subscriptions & plans"),
    ("notifications.view", "notifications", "عرض الإشعارات الواردة وسجل الحملات", "View incoming alerts & campaigns"),
    ("notifications.manage", "notifications", "إرسال البث الجماعي وإدارة القوالب", "Broadcast notifications & edit templates"),
    ("live_chat.view", "live_chat", "عرض مركز الدردشة المباشرة والمحادثات", "View live chat center & threads"),
    ("live_chat.reply", "live_chat", "الرد على العملاء والمندوبين والتجار وإرسال المرفقات", "Reply & send attachments in live chat"),
    ("live_chat.manage", "live_chat", "تعيين وإغلاق المحادثات وتعديل إعدادات الدردشة", "Assign/close chats & edit live chat config"),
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
    ("reports.view", "reports", "عرض التقارير المالية والأرباح والخسائر", "View financial P&L & analytics reports"),
    ("reports.expenses", "reports", "تسجيل وتعديل المصاريف التشغيلية وتصدير CSV", "Manage operating expenses & exports"),
    ("support.view", "support", "عرض التذاكر والشكاوى والنزاعات", "View tickets, complaints & disputes"),
    ("support.manage", "support", "الرد على التذاكر وحسم النزاعات والاسترداد المالي", "Resolve tickets, disputes & refunds"),
    ("cms.view", "cms", "عرض البنرات والصفحات والأسئلة الشائعة", "View CMS pages, banners & FAQs"),
    ("cms.manage", "cms", "تعديل ونشر البنرات والسياسات وإعدادات الهوية", "Edit/publish CMS pages, banners & config"),
    ("pages.manage", "cms", "إدارة الصفحات والمحتوى (إنشاء الصفحات والسياسات وروابط التذييل)", "Manage public pages, privacy, terms & footer links"),
    ("seo.manage", "seo", "إدارة السيو والأرشفة (العناوين، الخريطة، robots.txt، والتحويلات)", "Manage SEO, sitemap, robots.txt, redirects & indexing"),
    ("staff.view", "staff", "عرض الموظفين والجلسات وسجل التدقيق", "View staff users, sessions & audit logs"),
    ("staff.manage", "staff", "إدارة المستخدمين وتعديل صلاحيات المستخدم والأدوار", "Create staff & edit permissions/roles"),
    ("settings.view", "settings", "عرض الإعدادات العامة وصحة النظام", "View system settings & health"),
    ("settings.manage", "settings", "تعديل الإعدادات العامة ومفاتيح الميزات", "Modify global settings & feature flags"),
    ("settings.invoice", "settings", "تخصيص تصميم الفواتير ورفع شعار الشركة", "Customize invoices & upload company logo"),
    ("settings.backups", "settings", "إنشاء وتحميل وحذف النسخ الاحتياطية لقاعدة البيانات", "Create, download & delete DB backups"),
    ("settings.server", "settings", "فحص السيرفر والاتصال وتعديل إعدادات الخادم", "Inspect server health & edit server endpoints"),
    ("maintenance.manage", "settings", "إدارة وضع الصيانة", "Manage global system maintenance mode"),
]

ALL_PERMISSION_CODES: list[str] = [p[0] for p in DEFAULT_PERMISSIONS]

DEFAULT_ROLE_PERMISSIONS: dict[str, list[str]] = {
    RoleCode.ADMIN_SUPER: list(ALL_PERMISSION_CODES),
    RoleCode.ADMIN_OPS: [
        "dashboard.view",
        "map.view",
        "map.manage",
        "customers.view",
        "customers.manage",
        "riders.view",
        "riders.manage",
        "merchants.view",
        "merchants.manage",
        "orders.view",
        "orders.manage",
        "notifications.view",
        "notifications.manage",
        "live_chat.view",
        "live_chat.reply",
        "customer_app.view",
        "customer_app.ads",
        "customer_app.coupons",
        "customer_app.courier",
        "reports.view",
        "support.view",
    ],
    RoleCode.ADMIN_FINANCE: [
        "dashboard.view",
        "wallets.view",
        "wallets.manage",
        "subscriptions.view",
        "subscriptions.manage",
        "reports.view",
        "reports.expenses",
        "orders.view",
        "riders.view",
        "merchants.view",
        "notifications.view",
        "settings.invoice",
    ],
    RoleCode.ADMIN_SUPPORT: [
        "dashboard.view",
        "map.view",
        "customers.view",
        "riders.view",
        "merchants.view",
        "orders.view",
        "orders.manage",
        "support.view",
        "support.manage",
        "live_chat.view",
        "live_chat.reply",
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
    if user.is_superuser or user.has_role(RoleCode.ADMIN_SUPER):
        return True
    return code in set(get_user_effective_permissions(user))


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
