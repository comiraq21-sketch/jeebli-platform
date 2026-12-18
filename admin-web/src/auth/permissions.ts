import type { NavSection } from "../components/AdminLayout";
import type { AdminUser } from "../types/api";

export type StandaloneView =
  | "customer-app-settings"
  | "live-map"
  | "zones-pricing"
  | "live-chat";

export const NAV_PERMISSION_MAP: Record<NavSection, string | string[]> = {
  dashboard: "dashboard.view",
  customers: "customers.view",
  riders: ["riders.view", "riders.documents"],
  merchants: ["merchants.view", "merchants.catalog", "merchants.portal_access"],
  orders: ["orders.view", "orders.dispatch"],
  wallets: ["wallets.view", "wallets.topups", "wallets.settlements", "wallets.commissions"],
  notifications: "notifications.view",
  landing: ["landing.view", "landing.manage", "landing.contact", "pages.manage"],
  seo: ["seo.view", "seo.manage", "seo.redirects"],
  cms: ["cms.view", "cms.banners", "cms.coupons", "cms.manage"],
  reports: ["reports.view", "reports.expenses", "reports.export"],
  support: "support.view",
  staff: ["staff.view", "staff.sessions", "staff.audit"],
  settings: [
    "settings.view",
    "settings.manage",
    "settings.server",
    "settings.invoice",
    "settings.backups",
    "settings.operations",
    "settings.security",
    "settings.flags",
    "maintenance.manage",
  ],
};

export const STANDALONE_VIEW_PERMISSION_MAP: Record<StandaloneView, string | string[]> = {
  "customer-app-settings": "customer_app.view",
  "live-map": "map.view",
  "zones-pricing": ["zones.view", "zones.manage", "map.view"],
  "live-chat": "live_chat.view",
};

export const NAV_SECTION_ORDER: NavSection[] = [
  "dashboard",
  "customers",
  "riders",
  "merchants",
  "orders",
  "wallets",
  "notifications",
  "landing",
  "seo",
  "cms",
  "reports",
  "support",
  "staff",
  "settings",
];

/**
 * Only explicit superuser / ADMIN_SUPER role grants unrestricted access.
 * Missing or non-array `permissions` is strictly fail-closed (no permissions).
 */
export function isSuperAdmin(user: AdminUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.is_superuser) || (Array.isArray(user.roles) && user.roles.includes("ADMIN_SUPER"));
}

export function hasPermission(user: AdminUser | null | undefined, permissionCode: string): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  if (!Array.isArray(user.permissions)) return false;
  return user.permissions.includes(permissionCode);
}

export function hasAnyPermission(user: AdminUser | null | undefined, codes: string | string[]): boolean {
  if (Array.isArray(codes)) {
    return codes.some((c) => hasPermission(user, c));
  }
  return hasPermission(user, codes);
}

export function canAccessNav(user: AdminUser | null | undefined, nav: NavSection): boolean {
  return hasAnyPermission(user, NAV_PERMISSION_MAP[nav]);
}

export function canAccessStandaloneView(
  user: AdminUser | null | undefined,
  view: StandaloneView
): boolean {
  return hasAnyPermission(user, STANDALONE_VIEW_PERMISSION_MAP[view]);
}

export function getFirstAllowedNav(user: AdminUser | null | undefined): NavSection | null {
  for (const nav of NAV_SECTION_ORDER) {
    if (canAccessNav(user, nav)) return nav;
  }
  return null;
}
