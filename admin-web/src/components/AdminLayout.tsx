import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  Bike,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  Globe,
  Headphones,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  MoreVertical,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  Store,
  Sun,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

import type { AdminUser, LiveChatSummaryRecord, PlatformInboxResponse } from "../types/api";
import { hasAnyPermission, hasPermission } from "../auth/permissions";
import { AdminChangePasswordModal, AdminProfileModal } from "./AdminProfileModals";
import { JeebliLogo } from "./JeebliLogo";
import { LiveChatQuickPopup } from "./LiveChatQuickPopup";

export type NavSection =
  | "dashboard"
  | "customers"
  | "riders"
  | "merchants"
  | "orders"
  | "wallets"
  | "notifications"
  | "landing"
  | "seo"
  | "cms"
  | "reports"
  | "support"
  | "staff"
  | "settings";

interface AdminLayoutProps {
  user: AdminUser;
  activeNav: NavSection;
  onNavigate: (nav: NavSection) => void;
  onLogout: () => void;
  pendingRidersCount: number;
  inboxPreview?: PlatformInboxResponse | null;
  onMarkInboxRead?: (alertKey: string) => Promise<void>;
  onMarkAllInboxRead?: () => Promise<void>;
  onRefreshInbox?: () => Promise<void>;
  liveChatSummary?: LiveChatSummaryRecord | null;
  onRefreshLiveChat?: () => Promise<void>;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onToggleLang: () => void;
  onOpenCustomerAppSettings: () => void;
  onOpenRiderAppSettings?: () => void;
  onOpenStandaloneMap: () => void;
  onOpenStandaloneZonesPricing: () => void;
  onUserUpdated: (updated: AdminUser) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  labelAr: string;
  labelEn: string;
  icon: typeof LayoutDashboard;
  permissionCode: string | string[];
}> = [
  { id: "dashboard", labelAr: "الرئيسية", labelEn: "Dashboard", icon: LayoutDashboard, permissionCode: "dashboard.view" },
  { id: "customers", labelAr: "العملاء", labelEn: "Customers", icon: Users, permissionCode: "customers.view" },
  { id: "riders", labelAr: "المندوبون", labelEn: "Riders", icon: Bike, permissionCode: "riders.view" },
  { id: "merchants", labelAr: "المطاعم والمتاجر", labelEn: "Stores & Merchants", icon: Store, permissionCode: "merchants.view" },
  { id: "orders", labelAr: "الطلبات", labelEn: "Orders", icon: ClipboardList, permissionCode: "orders.view" },
  { id: "wallets", labelAr: "المحافظ والمالية", labelEn: "Wallets & Finance", icon: Wallet, permissionCode: "wallets.view" },
  { id: "notifications", labelAr: "الإشعارات", labelEn: "Notifications", icon: Bell, permissionCode: "notifications.view" },
  { id: "landing", labelAr: "إدارة الصفحة", labelEn: "Landing Page", icon: Globe, permissionCode: ["cms.view", "cms.manage", "pages.manage"] },
  { id: "seo", labelAr: "إدارة السيو والأرشفة", labelEn: "SEO & Indexing", icon: Search, permissionCode: "seo.manage" },
  { id: "cms", labelAr: "المحتوى والعروض (CMS)", labelEn: "Content & CMS", icon: ClipboardList, permissionCode: "support.view" },
  { id: "reports", labelAr: "التقارير", labelEn: "Reports", icon: BarChart3, permissionCode: "reports.view" },
  { id: "support", labelAr: "الدعم والمساعدة", labelEn: "Support", icon: Headphones, permissionCode: "support.view" },
  { id: "staff", labelAr: "إدارة الموظفين", labelEn: "Admin & Audit", icon: ShieldAlert, permissionCode: "staff.view" },
  { id: "settings", labelAr: "الإعدادات العامة", labelEn: "Settings", icon: Settings, permissionCode: "settings.view" },
];

export function AdminLayout({
  user,
  activeNav,
  onNavigate,
  onLogout,
  pendingRidersCount,
  inboxPreview,
  onMarkInboxRead,
  onMarkAllInboxRead,
  onRefreshInbox,
  liveChatSummary,
  onRefreshLiveChat,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  onOpenCustomerAppSettings,
  onOpenRiderAppSettings,
  onOpenStandaloneMap,
  onOpenStandaloneZonesPricing,
  onUserUpdated,
  children,
}: AdminLayoutProps) {
  const [showNotif, setShowNotif] = useState(false);
  const [showLiveChat, setShowLiveChat] = useState(false);
  const [showAppsMenu, setShowAppsMenu] = useState(false);
  const [showMapMenu, setShowMapMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const appsMenuRef = useRef<HTMLDivElement | null>(null);
  const mapMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMoreRef = useRef<HTMLDivElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const inboxUnread = inboxPreview?.summary.unread_count ?? pendingRidersCount;
  const chatUnread = liveChatSummary?.total_unread_messages ?? 0;
  const inboxItems = inboxPreview?.items ?? [];
  const visibleNavItems = NAV_ITEMS.filter((item) => hasAnyPermission(user, item.permissionCode));
  const canOpenCustomerAppSettings = hasPermission(user, "customer_app.view");
  const canViewMap = hasPermission(user, "map.view");
  const canViewLiveChat = hasPermission(user, "live_chat.view");

  useEffect(() => {
    if (!showMapMenu) return;
    function handleOutside(e: MouseEvent) {
      if (mapMenuRef.current && !mapMenuRef.current.contains(e.target as Node)) {
        setShowMapMenu(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showMapMenu]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setMobileNavOpen(false);
  }, [activeNav]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    if (sidebarRef.current) {
      sidebarRef.current.scrollTop = 0;
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileNavOpen(false);
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!showAppsMenu && !showProfileMenu && !showMobileMore) return;
    function handleOutside(e: MouseEvent) {
      if (appsMenuRef.current && !appsMenuRef.current.contains(e.target as Node)) {
        setShowAppsMenu(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (mobileMoreRef.current && !mobileMoreRef.current.contains(e.target as Node)) {
        setShowMobileMore(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowAppsMenu(false);
        setShowProfileMenu(false);
        setShowMobileMore(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [showAppsMenu, showProfileMenu, showMobileMore]);

  const initials = (user.full_name || user.phone || "A").slice(0, 1);
  const currentNavItem = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];
  const CurrentNavIcon = currentNavItem.icon;

  return (
    <div className="admin-shell">
      {mobileNavOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside ref={sidebarRef} className={`admin-sidebar ${mobileNavOpen ? "mobile-open" : ""}`} aria-label="القائمة الرئيسية">
        <div className="sidebar-brand">
          <JeebliLogo variant="dark" size="sm" />
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label={lang === "ar" ? "إغلاق القائمة" : "Close menu"}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => {
                  onNavigate(item.id);
                  setMobileNavOpen(false);
                }}
              >
                <Icon size={18} />
                <span className="sidebar-label">{lang === "ar" ? item.labelAr : item.labelEn}</span>
                {item.id === "riders" && pendingRidersCount > 0 && (
                  <span className="nav-badge">{pendingRidersCount}</span>
                )}
                {item.id === "notifications" && inboxUnread > 0 && (
                  <span className="nav-badge">{inboxUnread > 99 ? "99+" : inboxUnread}</span>
                )}
              </button>
            );
          })}
          {canViewMap && (
            <button
              type="button"
              className="sidebar-item"
              onClick={() => {
                setMobileNavOpen(false);
                onOpenStandaloneZonesPricing();
              }}
            >
              <MapPin size={19} color="#FFC700" />
              <span className="sidebar-label">
                {lang === "ar" ? "الزونات وأجور التوصيل" : "Zones & Delivery Pricing"}
              </span>
            </button>
          )}
        </nav>

        <div style={{ padding: "8px 12px 4px", fontSize: "10.5px", color: "rgba(255,255,255,0.62)", textAlign: "center", flexShrink: 0 }}>
          <span dir="ltr" style={{ unicodeBidi: "isolate" }}>
            JEEBLI {typeof __APP_BUILD_VERSION__ !== "undefined" ? __APP_BUILD_VERSION__ : "1.0.0"} •{" "}
            {typeof __APP_BUILD_TIME__ !== "undefined"
              ? new Date(__APP_BUILD_TIME__).toLocaleDateString("en-CA")
              : ""}
          </span>
        </div>

        <button type="button" className="sidebar-logout" onClick={onLogout}>
          <LogOut size={18} />
          <span className="sidebar-label">{lang === "ar" ? "تسجيل الخروج" : "Logout"}</span>
        </button>
      </aside>

      <div className="admin-content-wrap">
        <header className="admin-topbar">
          <div className="topbar-user">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={lang === "ar" ? "فتح القائمة" : "Open menu"}
            >
              <Menu size={19} />
            </button>
            <div className="topbar-avatar">{initials}</div>
            <div className="topbar-user-info">
              <div className="topbar-user-name">
                {lang === "ar" ? `مرحباً بك، ${user.full_name || user.phone}` : `Welcome, ${user.full_name || user.phone}`}
              </div>
              <div className="topbar-user-role">
                ● {lang === "ar" ? "مدير النظام" : "Platform Admin"}
              </div>
            </div>
          </div>

          <div className="topbar-actions" style={{ position: "relative" }}>
            {canOpenCustomerAppSettings && (
            <div ref={appsMenuRef} className="topbar-desktop-only" style={{ position: "relative" }}>
              <button
                type="button"
                className="icon-btn topbar-labeled-btn"
                onClick={() => {
                  setShowNotif(false);
                  setShowLiveChat(false);
                  setShowAppsMenu((v) => !v);
                }}
                title={lang === "ar" ? "إعدادات التطبيقات" : "App Settings"}
                style={{
                  borderColor: showAppsMenu ? "var(--yellow)" : undefined,
                  background: showAppsMenu
                    ? "rgba(255, 199, 0, 0.14)"
                    : undefined,
                }}
              >
                <Smartphone size={16} color={showAppsMenu ? "#FFC700" : undefined} />
                <span className="topbar-btn-label">
                  {lang === "ar" ? "إعدادات التطبيقات" : "App Settings"}
                </span>
                <ChevronDown
                  size={15}
                  className="topbar-btn-chevron"
                  style={{
                    transition: "transform 0.2s ease",
                    transform: showAppsMenu ? "rotate(180deg)" : "rotate(0deg)",
                    opacity: 0.85,
                  }}
                />
              </button>

              {showAppsMenu && (
                <div
                  role="menu"
                  className="topbar-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    insetInlineEnd: 0,
                    minWidth: "295px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-gold)",
                    borderRadius: "16px",
                    boxShadow: "0 18px 44px rgba(3, 8, 20, 0.32)",
                    padding: "8px",
                    zIndex: 120,
                  }}
                >
                  <div
                    style={{
                      padding: "8px 10px 6px",
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "var(--text-muted)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>
                      {lang === "ar" ? "إدارة تطبيقات منصة جيبلي" : "Jeebli Apps Control"}
                    </span>
                    <span
                      style={{
                        background: "rgba(255, 199, 0, 0.16)",
                        color: "var(--yellow-hover)",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "10px",
                      }}
                    >
                      v1.0
                    </span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      marginTop: "2px",
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowAppsMenu(false);
                        onOpenCustomerAppSettings();
                      }}
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: "11px",
                        padding: "11px 12px",
                        borderRadius: "12px",
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-card-elevated)",
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        textAlign: lang === "ar" ? "right" : "left",
                        transition: "all 0.16s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--yellow)";
                        e.currentTarget.style.background = "rgba(255, 199, 0, 0.10)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-subtle)";
                        e.currentTarget.style.background = "var(--bg-card-elevated)";
                      }}
                    >
                      <div
                        style={{
                          width: "38px",
                          height: "38px",
                          borderRadius: "11px",
                          background: "linear-gradient(135deg, #0D1B3E 0%, #1B336B 100%)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          border: "1px solid rgba(255, 199, 0, 0.45)",
                        }}
                      >
                        <Smartphone size={18} color="#FFC700" />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "13.5px",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <span>
                            {lang === "ar" ? "إعدادات تطبيق العميل" : "Customer App Settings"}
                          </span>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 800,
                              color: "#10B981",
                              background: "rgba(16, 185, 129, 0.14)",
                              padding: "1px 6px",
                              borderRadius: "999px",
                            }}
                          >
                            {lang === "ar" ? "شامل" : "Full"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "var(--text-secondary)",
                            marginTop: "2px",
                          }}
                        >
                          {lang === "ar"
                            ? "جميع إعدادات شاشات ومزايا تطبيق العميل"
                            : "Complete configuration for all Customer App features"}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      title={lang === "ar" ? "فتح في تبويب مستقل جديد" : "Open in new tab"}
                      aria-label={lang === "ar" ? "فتح إعدادات تطبيق العميل في تبويب جديد" : "Open Customer App Settings in new tab"}
                      onClick={() => {
                        setShowAppsMenu(false);
                        const url = new URL(window.location.href);
                        url.searchParams.set("view", "customer-app-settings");
                        window.open(url.toString(), "_blank", "noopener,noreferrer");
                      }}
                      style={{
                        width: "36px",
                        height: "58px",
                        borderRadius: "12px",
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-card-elevated)",
                        color: "var(--text-secondary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <ExternalLink size={15} />
                    </button>
                  </div>

                  {onOpenRiderAppSettings && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        marginTop: "6px",
                      }}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowAppsMenu(false);
                          onOpenRiderAppSettings();
                        }}
                        style={{
                          flex: 1,
                          display: "flex",
                          alignItems: "center",
                          gap: "11px",
                          padding: "11px 12px",
                          borderRadius: "12px",
                          border: "1px solid var(--border-subtle)",
                          background: "var(--bg-card-elevated)",
                          color: "var(--text-primary)",
                          cursor: "pointer",
                          textAlign: lang === "ar" ? "right" : "left",
                          transition: "all 0.16s ease",
                        }}
                      >
                        <div
                          style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "11px",
                            background: "linear-gradient(135deg, #0D1B3E 0%, #1B336B 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                            border: "1px solid rgba(255, 199, 0, 0.45)",
                          }}
                        >
                          <Bike size={18} color="#FFC700" />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: "13.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "6px" }}>
                            <span>{lang === "ar" ? "إعدادات تطبيق المندوب" : "Rider App Settings"}</span>
                            <span style={{ fontSize: "10px", fontWeight: 800, color: "#FFC700", background: "rgba(255, 199, 0, 0.16)", padding: "1px 6px", borderRadius: "999px" }}>
                              {lang === "ar" ? "مباشر" : "Live"}
                            </span>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            {lang === "ar" ? "العروض، المهل، التتبع، إثبات التسليم، والذمة النقدية" : "Offers, timeouts, GPS, POD & cash limits"}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        title={lang === "ar" ? "فتح إعدادات تطبيق المندوب في تبويب جديد" : "Open Rider App Settings in new tab"}
                        aria-label={lang === "ar" ? "فتح إعدادات تطبيق المندوب في تبويب جديد" : "Open Rider App Settings in new tab"}
                        onClick={() => {
                          setShowAppsMenu(false);
                          const url = new URL(window.location.href);
                          url.searchParams.set("view", "rider-app-settings");
                          window.open(url.toString(), "_blank", "noopener,noreferrer");
                        }}
                        style={{
                          width: "36px",
                          height: "58px",
                          borderRadius: "12px",
                          border: "1px solid var(--border-subtle)",
                          background: "var(--bg-card-elevated)",
                          color: "var(--text-secondary)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        <ExternalLink size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            {canViewMap && (
              <div ref={mapMenuRef} className="topbar-desktop-only" style={{ position: "relative" }}>
                <button
                  type="button"
                  className="icon-btn topbar-labeled-btn"
                  onClick={() => {
                    setShowAppsMenu(false);
                    setShowNotif(false);
                    setShowLiveChat(false);
                    setShowMapMenu((v) => !v);
                  }}
                  title={lang === "ar" ? "الخريطة والزونات وأجور التوصيل" : "Map & Delivery Zones"}
                >
                  <MapPin size={16} color="#38BDF8" />
                  <span className="topbar-btn-label">
                    {lang === "ar" ? "الخريطة" : "Live Map"}
                  </span>
                  <ChevronDown
                    size={14}
                    className="topbar-btn-chevron"
                    style={{
                      opacity: 0.75,
                      transform: showMapMenu ? "rotate(180deg)" : "none",
                      transition: "transform 0.16s ease",
                    }}
                  />
                </button>

                {showMapMenu && (
                  <div
                    className="topbar-dropdown-menu"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 8px)",
                      insetInlineEnd: 0,
                      minWidth: "240px",
                      padding: "8px",
                      borderRadius: "14px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-subtle)",
                      boxShadow: "0 16px 40px rgba(3, 8, 22, 0.22)",
                      zIndex: 120,
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowMapMenu(false);
                        onOpenStandaloneMap();
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "none",
                        background: "transparent",
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        textAlign: "start",
                        fontFamily: "inherit",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--bg-card-elevated)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <span
                        style={{
                          width: "34px",
                          height: "34px",
                          borderRadius: "10px",
                          background: "rgba(56, 189, 248, 0.14)",
                          color: "#0284C7",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <MapPin size={17} />
                      </span>
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 800 }}>
                          {lang === "ar" ? "الخريطة" : "Live Map"}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                          {lang === "ar" ? "التتبع الحي للفروع والمندوبين" : "Live branches & riders tracking"}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMapMenu(false);
                        onOpenStandaloneZonesPricing();
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "none",
                        background: "transparent",
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        textAlign: "start",
                        fontFamily: "inherit",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--bg-card-elevated)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <span
                        style={{
                          width: "34px",
                          height: "34px",
                          borderRadius: "10px",
                          background: "rgba(255, 199, 0, 0.18)",
                          color: "#D97706",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Bike size={17} />
                      </span>
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 800 }}>
                          {lang === "ar" ? "الزونات وأجور التوصيل" : "Zones & Delivery Pricing"}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                          {lang === "ar" ? "دوائر مناطق التغطية وحاسبة المسافة" : "Coverage circles & distance fees"}
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setShowAppsMenu(false);
                setShowLiveChat(false);
                setShowNotif((v) => !v);
              }}
              title="التنبيهات الواردة للمنصة"
            >
              <Bell size={17} />
              {inboxUnread > 0 && (
                <span className="notif-dot">{inboxUnread > 99 ? "99+" : inboxUnread}</span>
              )}
            </button>

            {canViewLiveChat && liveChatSummary?.chat_settings?.show_topbar_button !== false && (
              <button
                type="button"
                className="icon-btn topbar-desktop-only"
                aria-label="الدردشة المباشرة"
                onClick={() => {
                  setShowAppsMenu(false);
                  setShowNotif(false);
                  setShowLiveChat((v) => !v);
                }}
                title="الدردشة المباشرة"
              >
                <MessageCircle size={17} color={showLiveChat ? "#FFC700" : undefined} />
                {chatUnread > 0 && (
                  <span className="notif-dot">{chatUnread > 99 ? "99+" : chatUnread}</span>
                )}
              </button>
            )}

            <button
              type="button"
              className="icon-btn topbar-desktop-only"
              aria-label="تبديل اللغة"
              onClick={onToggleLang}
              title="تبديل اللغة"
              style={{ fontSize: "12.5px", fontWeight: 700 }}
            >
              {lang === "ar" ? "EN" : "AR"}
            </button>

            <button
              type="button"
              className="icon-btn topbar-desktop-only"
              aria-label={theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              onClick={onToggleTheme}
              title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {theme === "dark" ? <Sun size={17} color="#FFC700" /> : <Moon size={17} />}
            </button>

            {/* Mobile-Only «المزيد» Dropdown (<= 640px) */}
            <div ref={mobileMoreRef} className="topbar-mobile-more" style={{ position: "relative" }}>
              <button
                type="button"
                className="icon-btn"
                aria-label="المزيد من الأدوات"
                aria-expanded={showMobileMore}
                onClick={() => {
                  setShowNotif(false);
                  setShowProfileMenu(false);
                  setShowLiveChat(false);
                  setShowMobileMore((v) => !v);
                }}
                title="المزيد"
              >
                <MoreVertical size={18} />
                {chatUnread > 0 && <span className="notif-dot">{chatUnread > 99 ? "99+" : chatUnread}</span>}
              </button>

              {showMobileMore && (
                <div
                  role="menu"
                  className="topbar-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    insetInlineEnd: 0,
                    minWidth: "240px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-gold)",
                    borderRadius: "16px",
                    boxShadow: "0 18px 44px rgba(3, 8, 20, 0.34)",
                    padding: "8px",
                    zIndex: 140,
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  {canOpenCustomerAppSettings && (
                    <button
                      type="button"
                      role="menuitem"
                      className="rider-actions-item"
                      onClick={() => {
                        setShowMobileMore(false);
                        onOpenCustomerAppSettings();
                      }}
                    >
                      <Smartphone size={15} color="#FFC700" />
                      <span>إعدادات تطبيق العميل</span>
                    </button>
                  )}
                  {canOpenCustomerAppSettings && onOpenRiderAppSettings && (
                    <button
                      type="button"
                      role="menuitem"
                      className="rider-actions-item"
                      onClick={() => {
                        setShowMobileMore(false);
                        onOpenRiderAppSettings();
                      }}
                    >
                      <Bike size={15} color="#FFC700" />
                      <span>إعدادات تطبيق المندوب</span>
                    </button>
                  )}
                  {canViewMap && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="rider-actions-item"
                        onClick={() => {
                          setShowMobileMore(false);
                          onOpenStandaloneMap();
                        }}
                      >
                        <MapPin size={15} color="#38BDF8" />
                        <span>خريطة التتبع الحي</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="rider-actions-item"
                        onClick={() => {
                          setShowMobileMore(false);
                          onOpenStandaloneZonesPricing();
                        }}
                      >
                        <Bike size={15} color="#D97706" />
                        <span>الزونات وأجور التوصيل</span>
                      </button>
                    </>
                  )}
                  {canViewLiveChat && (
                    <button
                      type="button"
                      role="menuitem"
                      className="rider-actions-item"
                      onClick={() => {
                        setShowMobileMore(false);
                        setShowLiveChat(true);
                      }}
                    >
                      <MessageCircle size={15} color="#10B981" />
                      <span>الدردشة المباشرة {chatUnread > 0 ? `(${chatUnread})` : ""}</span>
                    </button>
                  )}
                  <div style={{ height: "1px", background: "var(--border-subtle)", margin: "4px 0" }} />
                  <button
                    type="button"
                    role="menuitem"
                    className="rider-actions-item"
                    onClick={() => {
                      setShowMobileMore(false);
                      onToggleLang();
                    }}
                  >
                    <Globe size={15} />
                    <span>{lang === "ar" ? "تبديل اللغة إلى English" : "تبديل اللغة إلى العربية"}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rider-actions-item"
                    onClick={() => {
                      setShowMobileMore(false);
                      onToggleTheme();
                    }}
                  >
                    {theme === "dark" ? <Sun size={15} color="#FFC700" /> : <Moon size={15} />}
                    <span>{theme === "dark" ? "الوضع النهاري" : "الوضع الداكن"}</span>
                  </button>
                </div>
              )}
            </div>

            <div ref={profileMenuRef} style={{ position: "relative" }}>
              <button
                type="button"
                className="icon-btn topbar-labeled-btn"
                onClick={() => {
                  setShowAppsMenu(false);
                  setShowNotif(false);
                  setShowLiveChat(false);
                  setShowProfileMenu((v) => !v);
                }}
                title={lang === "ar" ? "الملف الشخصي" : "My Profile"}
                style={{
                  borderColor: showProfileMenu ? "var(--yellow)" : undefined,
                  background: showProfileMenu ? "rgba(255, 199, 0, 0.14)" : undefined,
                }}
              >
                <span
                  style={{
                    width: "24px",
                    height: "24px",
                    borderRadius: "8px",
                    background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
                    color: "#0D1B3E",
                    fontWeight: 900,
                    fontSize: "12px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {initials}
                </span>
                <span className="topbar-btn-label">
                  {lang === "ar" ? "الملف الشخصي" : "Profile"}
                </span>
                <ChevronDown
                  size={14}
                  className="topbar-btn-chevron"
                  style={{
                    transition: "transform 0.2s ease",
                    transform: showProfileMenu ? "rotate(180deg)" : "rotate(0deg)",
                  }}
                />
              </button>

              {showProfileMenu && (
                <div
                  role="menu"
                  className="topbar-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    insetInlineEnd: 0,
                    minWidth: "265px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-gold)",
                    borderRadius: "18px",
                    boxShadow: "0 20px 48px rgba(3, 8, 20, 0.36)",
                    padding: "10px",
                    zIndex: 130,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px",
                      borderRadius: "12px",
                      background: "linear-gradient(135deg, #0D1B3E 0%, #172F66 100%)",
                      color: "#FFFFFF",
                      marginBottom: "8px",
                    }}
                  >
                    <div
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "12px",
                        background: "#FFC700",
                        color: "#0D1B3E",
                        fontWeight: 900,
                        fontSize: "16px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {initials}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "13.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {user.full_name || user.phone}
                      </div>
                      <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.75)" }}>
                        <span dir="ltr" style={{ unicodeBidi: "isolate", display: "inline-block" }}>
                          {user.email || (user.phone.length > 6 ? `${user.phone.slice(0, 5)}•••••${user.phone.slice(-3)}` : "••••")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setShowProfileModal(true);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 12px",
                      borderRadius: "11px",
                      border: "none",
                      background: "transparent",
                      color: "var(--text-primary)",
                      fontWeight: 700,
                      fontSize: "13.5px",
                      cursor: "pointer",
                      textAlign: lang === "ar" ? "right" : "left",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "var(--bg-card-elevated)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <User size={16} color="#FFC700" />
                    <span>{lang === "ar" ? "الملف الشخصي" : "My Profile"}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setShowChangePasswordModal(true);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 12px",
                      borderRadius: "11px",
                      border: "none",
                      background: "transparent",
                      color: "var(--text-primary)",
                      fontWeight: 700,
                      fontSize: "13.5px",
                      cursor: "pointer",
                      textAlign: lang === "ar" ? "right" : "left",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "var(--bg-card-elevated)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <KeyRound size={16} color="#38BDF8" />
                    <span>{lang === "ar" ? "تغيير كلمة المرور" : "Change Password"}</span>
                  </button>

                  <div style={{ height: "1px", background: "var(--border-subtle)", margin: "6px 0" }} />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      onLogout();
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "9px 12px",
                      borderRadius: "11px",
                      border: "none",
                      background: "transparent",
                      color: "#EF4444",
                      fontWeight: 700,
                      fontSize: "13px",
                      cursor: "pointer",
                      textAlign: lang === "ar" ? "right" : "left",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "rgba(239, 68, 68, 0.1)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <LogOut size={15} />
                    <span>{lang === "ar" ? "تسجيل الخروج" : "Logout"}</span>
                  </button>
                </div>
              )}
            </div>

            {showProfileModal && (
              <AdminProfileModal
                user={user}
                lang={lang}
                onClose={() => setShowProfileModal(false)}
                onUserUpdated={onUserUpdated}
                onOpenChangePassword={() => {
                  setShowProfileModal(false);
                  setShowChangePasswordModal(true);
                }}
              />
            )}

            {showChangePasswordModal && (
              <AdminChangePasswordModal
                lang={lang}
                onClose={() => setShowChangePasswordModal(false)}
              />
            )}

            {showNotif && (
              <div className="topbar-notif-dropdown">
                <div
                  style={{
                    padding: "12px 14px",
                    borderBottom: "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    background: "var(--bg-card-elevated)",
                  }}
                >
                  <div>
                    <strong style={{ fontSize: "14px" }}>إشعارات المنصة الواردة</strong>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                      غير مقروء: {inboxUnread} • تحتاج إجراء:{" "}
                      {inboxPreview?.summary.action_required_count ?? 0}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "4px" }}>
                    {onRefreshInbox && (
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="تحديث"
                        onClick={() => void onRefreshInbox()}
                      >
                        <RefreshCw size={14} />
                      </button>
                    )}
                    {onMarkAllInboxRead && inboxUnread > 0 && (
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="تحديد الكل كمقروء"
                        onClick={() => void onMarkAllInboxRead()}
                      >
                        <CheckCheck size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 8px", fontSize: "12px" }}
                      onClick={() => setShowNotif(false)}
                    >
                      إغلاق
                    </button>
                  </div>
                </div>

                <div className="topbar-notif-list">
                  {inboxItems.length === 0 ? (
                    <div
                      style={{
                        padding: "20px 14px",
                        textAlign: "center",
                        color: "var(--text-secondary)",
                        fontSize: "13px",
                      }}
                    >
                      لا توجد إشعارات أو تنبيهات واردة حالياً.
                    </div>
                  ) : (
                    inboxItems.map((alert) => (
                      <button
                        key={alert.alert_key}
                        type="button"
                        className={`topbar-notif-item ${!alert.is_read ? "unread" : ""}`}
                        onClick={() => {
                          if (!alert.is_read && onMarkInboxRead) {
                            void onMarkInboxRead(alert.alert_key);
                          }
                          setShowNotif(false);
                          onNavigate(alert.target_nav as NavSection);
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "8px",
                          }}
                        >
                          <span
                            className={`status-badge ${
                              alert.severity === "URGENT"
                                ? "badge-red"
                                : alert.requires_action
                                  ? "badge-amber"
                                  : "badge-blue"
                            }`}
                            style={{ fontSize: "10.5px", padding: "2px 7px" }}
                          >
                            {alert.category_ar}
                          </span>
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                            {new Date(alert.created_at).toLocaleString("ar-IQ", {
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <div style={{ fontSize: "13px", fontWeight: 700 }}>{alert.title_ar}</div>
                        <div
                          style={{
                            fontSize: "12px",
                            color: "var(--text-secondary)",
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "8px",
                          }}
                        >
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {alert.body_ar}
                          </span>
                          {alert.amount_iqd !== null && (
                            <strong style={{ color: "#FFC700", flexShrink: 0 }}>
                              {alert.amount_iqd.toLocaleString("en-US")} د.ع
                            </strong>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div
                  style={{
                    padding: "10px 12px",
                    borderTop: "1px solid var(--border-subtle)",
                    background: "var(--bg-card-elevated)",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ width: "100%", fontSize: "13px" }}
                    onClick={() => {
                      setShowNotif(false);
                      onNavigate("notifications");
                    }}
                  >
                    عرض كل الإشعارات الواردة للمنصة ←
                  </button>
                </div>
              </div>
            )}

            {showLiveChat && (
              <LiveChatQuickPopup
                summary={liveChatSummary ?? null}
                onRefreshSummary={onRefreshLiveChat ?? (async () => {})}
                onClose={() => setShowLiveChat(false)}
              />
            )}
          </div>
        </header>

        <main ref={mainRef} className="admin-main">
          <div className="mobile-user-card" aria-label="بطاقة المستخدم">
            <div
              className="mobile-user-card-main"
              role="button"
              tabIndex={0}
              onClick={() => setShowProfileModal(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setShowProfileModal(true);
                }
              }}
            >
              <div className="mobile-user-card-avatar">{initials}</div>
              <div className="mobile-user-card-text">
                <div className="mobile-user-card-name">
                  {lang === "ar" ? `مرحباً بك، ${user.full_name || user.phone}` : `Welcome, ${user.full_name || user.phone}`}
                </div>
                <div className="mobile-user-card-role">
                  <span className="mobile-user-card-dot" />
                  {lang === "ar" ? "مدير النظام" : "Platform Admin"}
                </div>
              </div>
            </div>
            <span className="mobile-user-card-page">
              <CurrentNavIcon size={13} />
              <span>{lang === "ar" ? currentNavItem.labelAr : currentNavItem.labelEn}</span>
            </span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
