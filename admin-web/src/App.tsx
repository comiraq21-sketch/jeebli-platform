import { useEffect, useState } from "react";

import { api, getStoredAuth, setStoredAuth } from "./api/client";
import {
  canAccessNav,
  canAccessStandaloneView,
  getFirstAllowedNav,
  hasPermission,
} from "./auth/permissions";
import type {
  AdminUser,
  DashboardAnalytics,
  LiveChatSummaryRecord,
  PlatformInboxResponse,
} from "./types/api";
import { AdminLayout, type NavSection } from "./components/AdminLayout";
import { getOrCreateRealWebPushEndpoint } from "./utils/webPush";
import { LoginPage } from "./pages/LoginPage";
import { LiveChatPage } from "./pages/LiveChatPage";
import { DashboardOverview } from "./pages/DashboardOverview";
import { CustomersPage } from "./pages/CustomersPage";
import { RidersPage } from "./pages/RidersPage";
import { MerchantsPage } from "./pages/MerchantsPage";
import { OrdersPage } from "./pages/OrdersPage";
import { WalletsFinancePage } from "./pages/WalletsFinancePage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SupportPage } from "./pages/SupportPage";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { CmsPage } from "./pages/CmsPage";
import { StandaloneMapPage } from "./pages/StandaloneMapPage";
import { StandaloneZonesPricingPage } from "./pages/StandaloneZonesPricingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { CustomerAppSettingsPage } from "./pages/CustomerAppSettingsPage";
import { RiderAppSettingsPage } from "./pages/RiderAppSettingsPage";
import { RestaurantPortalPage } from "./pages/RestaurantPortalPage";
import { LandingSitePage } from "./pages/LandingSitePage";
import { LandingManagerPage } from "./pages/LandingManagerPage";
import { SeoManagerPage } from "./pages/SeoManagerPage";
import { SplashScreen } from "./components/SplashScreen";
import { ActionFeedbackPopup } from "./components/ActionFeedbackPopup";

const THEME_STORAGE_KEY = "jeebli_admin_theme";
const LANG_STORAGE_KEY = "jeebli_admin_lang";

export function App() {
  const hostLower = window.location.hostname.toLowerCase();
  const isPublicLandingHost =
    hostLower === "jeebli.duckdns.org" ||
    hostLower === "www.jeebli.duckdns.org" ||
    hostLower === "jeebli.iq" ||
    hostLower === "www.jeebli.iq";

  if (isPublicLandingHost) {
    return <LandingSitePage />;
  }

  const [user, setUser] = useState<AdminUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [splashVisible, setSplashVisible] = useState(true);
  const [postLoginLoading, setPostLoginLoading] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [dashboard, setDashboard] = useState<DashboardAnalytics | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [inboxPreview, setInboxPreview] = useState<PlatformInboxResponse | null>(null);
  const [liveChatSummary, setLiveChatSummary] = useState<LiveChatSummaryRecord | null>(null);

  const searchParams = new URLSearchParams(window.location.search);
  const [isRestaurantPortal, setIsRestaurantPortal] = useState(
    () =>
      searchParams.get("portal") === "restaurant" ||
      window.location.pathname.startsWith("/restaurant-portal") ||
      window.location.hostname === "portal.jeebli.iq" ||
      window.location.hostname.startsWith("portal.")
  );
  const isStandaloneChat = searchParams.get("view") === "live-chat";
  const initialChatThreadId = searchParams.get("thread");
  const [isCustomerAppSettingsOpen, setIsCustomerAppSettingsOpen] = useState(
    () => searchParams.get("view") === "customer-app-settings"
  );
  const [isRiderAppSettingsOpen, setIsRiderAppSettingsOpen] = useState(
    () => searchParams.get("view") === "rider-app-settings"
  );
  const [isStandaloneMapOpen, setIsStandaloneMapOpen] = useState(
    () => searchParams.get("view") === "live-map"
  );
  const [isStandaloneZonesPricingOpen, setIsStandaloneZonesPricingOpen] = useState(
    () => searchParams.get("view") === "zones-pricing"
  );

  useEffect(() => {
    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      setIsCustomerAppSettingsOpen(params.get("view") === "customer-app-settings");
      setIsRiderAppSettingsOpen(params.get("view") === "rider-app-settings");
      setIsStandaloneMapOpen(params.get("view") === "live-map");
      setIsStandaloneZonesPricingOpen(params.get("view") === "zones-pricing");
      setIsRestaurantPortal(
        params.get("portal") === "restaurant" ||
          window.location.pathname.startsWith("/restaurant-portal") ||
          window.location.hostname === "portal.jeebli.iq" ||
          window.location.hostname.startsWith("portal.")
      );
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function openCustomerAppSettings() {
    if (!canAccessStandaloneView(user, "customer-app-settings")) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", "customer-app-settings");
    window.history.pushState({}, "", url.toString());
    setIsStandaloneMapOpen(false);
    setIsStandaloneZonesPricingOpen(false);
    setIsCustomerAppSettingsOpen(true);
  }

  function closeCustomerAppSettings() {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    window.history.pushState({}, "", url.toString());
    setIsCustomerAppSettingsOpen(false);
  }

  function openRiderAppSettings() {
    const url = new URL(window.location.href);
    url.searchParams.set("view", "rider-app-settings");
    window.history.pushState({}, "", url.toString());
    setIsCustomerAppSettingsOpen(false);
    setIsStandaloneMapOpen(false);
    setIsStandaloneZonesPricingOpen(false);
    setIsRiderAppSettingsOpen(true);
  }

  function closeRiderAppSettings() {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    window.history.pushState({}, "", url.toString());
    setIsRiderAppSettingsOpen(false);
  }

  function openStandaloneMap() {
    if (!canAccessStandaloneView(user, "live-map")) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", "live-map");
    window.history.pushState({}, "", url.toString());
    setIsCustomerAppSettingsOpen(false);
    setIsStandaloneZonesPricingOpen(false);
    setIsStandaloneMapOpen(true);
  }

  function closeStandaloneMap() {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    window.history.pushState({}, "", url.toString());
    setIsStandaloneMapOpen(false);
  }

  function openStandaloneZonesPricing() {
    if (!canAccessStandaloneView(user, "zones-pricing")) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", "zones-pricing");
    window.history.pushState({}, "", url.toString());
    setIsCustomerAppSettingsOpen(false);
    setIsStandaloneMapOpen(false);
    setIsStandaloneZonesPricingOpen(true);
  }

  function closeStandaloneZonesPricing() {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    window.history.pushState({}, "", url.toString());
    setIsStandaloneZonesPricingOpen(false);
  }
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [lang, setLang] = useState<"ar" | "en">(() => {
    try {
      return window.localStorage.getItem(LANG_STORAGE_KEY) === "en" ? "en" : "ar";
    } catch {
      return "ar";
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage access errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage access errors
    }
  }, [lang]);

  async function loadDashboard(targetUser: AdminUser | null = user) {
    setDashboardLoading(true);
    setDashboardError(null);
    const dashPromise = hasPermission(targetUser, "dashboard.view")
      ? api
          .getDashboardAnalytics()
          .then((d) => ({ ok: true as const, data: d }))
          .catch((err) => ({
            ok: false as const,
            message: err instanceof Error ? err.message : "تعذر تحميل تحليلات لوحة القيادة من الخادم.",
          }))
      : Promise.resolve({ ok: true as const, data: null });

    const [dashRes, inboxData, chatSum] = await Promise.all([
      dashPromise,
      hasPermission(targetUser, "notifications.view")
        ? api.getPlatformInbox("limit=12").catch(() => null)
        : Promise.resolve(null),
      hasPermission(targetUser, "live_chat.view")
        ? api.getLiveChatSummary().catch(() => null)
        : Promise.resolve(null),
    ]);

    if (dashRes.ok) {
      if (dashRes.data) setDashboard(dashRes.data);
    } else {
      setDashboard(null);
      setDashboardError(dashRes.message);
    }
    if (inboxData) setInboxPreview(inboxData);
    if (chatSum) setLiveChatSummary(chatSum);
    setDashboardLoading(false);
  }

  async function loadLiveChatSummary() {
    if (!hasPermission(user, "live_chat.view")) return;
    try {
      const chatSum = await api.getLiveChatSummary();
      setLiveChatSummary(chatSum);
    } catch {
      // ignore background poll error
    }
  }

  async function loadInboxPreview() {
    if (!hasPermission(user, "notifications.view")) return;
    try {
      const inboxData = await api.getPlatformInbox("limit=12");
      setInboxPreview(inboxData);
    } catch {
      // ignore background poll error
    }
  }

  async function handleMarkInboxRead(alertKey: string) {
    try {
      await api.markPlatformInboxRead([alertKey]);
      await loadInboxPreview();
    } catch {
      // ignore error
    }
  }

  async function handleMarkAllInboxRead() {
    try {
      await api.markAllPlatformInboxRead();
      await loadInboxPreview();
    } catch {
      // ignore error
    }
  }

  useEffect(() => {
    if (!user || isStandaloneChat) return;
    const timer = window.setInterval(() => {
      void loadInboxPreview();
      void loadLiveChatSummary();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [user, isStandaloneChat]);

  useEffect(() => {
    if (isStandaloneChat) {
      document.title = "الدردشة المباشرة | جيبلي JEEBLI";
    }
  }, [isStandaloneChat]);

  useEffect(() => {
    async function bootstrap() {
      const stored = getStoredAuth();
      if (!stored) {
        setBooting(false);
        return;
      }
      try {
        const me = await api.getMe();
        setUser(me);
        const firstAllowed = getFirstAllowedNav(me);
        if (firstAllowed) setActiveNav(firstAllowed);
        await loadDashboard(me);
        void (async () => {
          const endpoint = await getOrCreateRealWebPushEndpoint();
          if (!endpoint) return;
          await api
            .registerPushDevice({
              token: endpoint,
              role: "ADMIN",
              platform: "WEB",
              device_id: "admin-web-dashboard",
            })
            .catch(() => {});
        })();
      } catch {
        setStoredAuth(null);
        setUser(null);
      } finally {
        setBooting(false);
      }
    }
    void bootstrap();
  }, []);

  async function handleLoginSuccess(loggedInUser: AdminUser) {
    setPostLoginLoading(true);
    setSplashVisible(true);
    setUser(loggedInUser);
    const firstAllowed = getFirstAllowedNav(loggedInUser);
    if (firstAllowed) setActiveNav(firstAllowed);
    try {
      await loadDashboard(loggedInUser);
    } catch {
      // handled gracefully in view
    } finally {
      setPostLoginLoading(false);
    }
  }

  async function handleLogout() {
    await api.unregisterPushDevice({ device_id: "admin-web-dashboard" }).catch(() => {});
    await api.logout();
    setUser(null);
    setDashboard(null);
    setInboxPreview(null);
  }

  function renderContent() {
  if (isRestaurantPortal) {
    return (
      <RestaurantPortalPage
        onBackToAdmin={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete("portal");
          url.pathname = "/";
          window.history.pushState({}, "", url.toString());
          setIsRestaurantPortal(false);
        }}
      />
    );
  }

  if (booting) return null;

  if (!user) {
    return <LoginPage onSuccess={handleLoginSuccess} />;
  }

  function renderAccessDenied(titleAr: string, onBack?: () => void) {
    return (
      <div
        className="panel-card"
        style={{
          maxWidth: "520px",
          margin: "48px auto",
          textAlign: "center",
          padding: "28px 24px",
        }}
        role="alert"
      >
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", fontWeight: 800 }}>
          غير مصرح بالوصول — {titleAr}
        </h2>
        <p style={{ margin: "0 0 18px", color: "var(--text-secondary)", fontSize: "13.5px", lineHeight: 1.7 }}>
          حسابك لا يملك الصلاحية المطلوبة لعرض هذه الصفحة. يرجى مراجعة المدير العام لتعديل صلاحياتك.
        </p>
        <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
          {onBack && (
            <button type="button" className="btn btn-yellow" onClick={onBack}>
              العودة إلى لوحة التحكم
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => void handleLogout()}>
            تسجيل الخروج
          </button>
        </div>
      </div>
    );
  }

  if (isStandaloneChat) {
    if (!canAccessStandaloneView(user, "live-chat")) {
      return renderAccessDenied("مركز الدردشة المباشرة", () => {
        const url = new URL(window.location.href);
        url.searchParams.delete("view");
        url.searchParams.delete("thread");
        window.location.href = url.toString();
      });
    }
    return (
      <LiveChatPage
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
        initialThreadId={initialChatThreadId}
      />
    );
  }

  if (isCustomerAppSettingsOpen) {
    if (!canAccessStandaloneView(user, "customer-app-settings")) {
      return renderAccessDenied("إعدادات تطبيق العميل", closeCustomerAppSettings);
    }
    return (
      <CustomerAppSettingsPage
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
        onBack={closeCustomerAppSettings}
        onOpenZones={openStandaloneZonesPricing}
        onOpenGeneralSettings={() => {
          closeCustomerAppSettings();
          setActiveNav("settings");
        }}
      />
    );
  }

  const emptyDash: DashboardAnalytics = dashboard ?? {
    kpis: {
      total_users: 0,
      total_customers: 0,
      total_riders: 0,
      active_riders: 0,
      online_riders: 0,
      pending_riders: 0,
      active_stores: 0,
      total_branches: 0,
      total_products: 0,
      total_orders: 0,
      total_revenue_iqd: 0,
      wallet_balance_iqd: 0,
      open_complaints: 0,
      commission_rate_percent: 0,
      avg_rating: 0,
    },
    store_distribution: [],
    top_stores: [],
    map_markers: { branches: [], riders: [], customers: [] },
    recent_activity: [],
    recent_orders: [],
    daily_revenue: [],
    platform_health: {
      status: "healthy",
      uptime_percent: 100,
      database_connected: true,
      environment: "development",
      currency: "IQD",
      timezone: "Asia/Baghdad",
    },
  };

  if (isStandaloneMapOpen) {
    if (!canAccessStandaloneView(user, "live-map")) {
      return renderAccessDenied("خريطة التتبع الحي", closeStandaloneMap);
    }
    return (
      <StandaloneMapPage
        user={user}
        data={emptyDash}
        onChanged={() => loadDashboard()}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
        onBack={closeStandaloneMap}
      />
    );
  }

  if (isRiderAppSettingsOpen) {
    return (
      <RiderAppSettingsPage
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onBack={closeRiderAppSettings}
        onOpenZones={openStandaloneZonesPricing}
        onOpenGeneralSettings={() => {
          closeRiderAppSettings();
          setActiveNav("settings");
        }}
      />
    );
  }

  if (isStandaloneZonesPricingOpen) {
    if (!canAccessStandaloneView(user, "zones-pricing")) {
      return renderAccessDenied("الزونات وأجور التوصيل", closeStandaloneZonesPricing);
    }
    return (
      <StandaloneZonesPricingPage
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        lang={lang}
        onBack={closeStandaloneZonesPricing}
      />
    );
  }

  function handleNavigate(nextNav: NavSection) {
    if (!canAccessNav(user, nextNav)) return;
    setActiveNav(nextNav);
  }

  function renderSection() {
    if (!canAccessNav(user, activeNav)) {
      const fallback = getFirstAllowedNav(user);
      return renderAccessDenied(
        "هذا القسم",
        fallback ? () => setActiveNav(fallback) : undefined
      );
    }
    switch (activeNav) {
      case "dashboard":
        if (dashboardLoading && !dashboard) {
          return (
            <div className="panel-card" style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
              جارٍ تحميل بيانات لوحة القيادة من الخادم...
            </div>
          );
        }
        if (dashboardError || !dashboard) {
          return (
            <div className="panel-card" style={{ padding: "32px", textAlign: "center" }} role="alert">
              <h3 style={{ margin: "0 0 8px", color: "#EF4444" }}>تعذر تحميل تحليلات لوحة القيادة</h3>
              <p style={{ margin: "0 0 16px", color: "var(--text-secondary)", fontSize: "13.5px" }}>
                {dashboardError || "تعذر الاتصال بخادم التحليلات؛ لا يتم عرض قيم افتراضية أو حالة صحة وهمية."}
              </p>
              <button type="button" className="btn btn-yellow" onClick={() => void loadDashboard()}>
                إعادة المحاولة
              </button>
            </div>
          );
        }
        return <DashboardOverview data={dashboard} onNavigate={handleNavigate} />;
      case "customers":
        return <CustomersPage onChanged={() => void loadDashboard()} />;
      case "riders":
        return <RidersPage onChanged={() => void loadDashboard()} />;
      case "merchants":
        return <MerchantsPage onChanged={() => void loadDashboard()} />;
      case "orders":
        return <OrdersPage onChanged={() => void loadDashboard()} />;
      case "wallets":
        return <WalletsFinancePage onChanged={() => void loadDashboard()} />;
      case "notifications":
        return (
          <NotificationsPage
            onNavigate={setActiveNav}
            onInboxChanged={() => void loadInboxPreview()}
          />
        );
      case "landing":
        return <LandingManagerPage user={user} />;
      case "seo":
        return <SeoManagerPage />;
      case "cms":
        return <CmsPage />;
      case "reports":
        return <ReportsPage />;
      case "support":
        return <SupportPage onChanged={() => void loadDashboard()} />;
      case "staff":
        return <AuditLogsPage />;
      case "settings":
        return (
          <SettingsPage
            data={emptyDash}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            lang={lang}
            onToggleLang={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
            isPlatformOwner={Boolean(user?.is_platform_owner)}
          />
        );
    }
  }

  return (
    <AdminLayout
      user={user}
      activeNav={activeNav}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
      pendingRidersCount={emptyDash.kpis.pending_riders}
      inboxPreview={inboxPreview}
      onMarkInboxRead={handleMarkInboxRead}
      onMarkAllInboxRead={handleMarkAllInboxRead}
      onRefreshInbox={loadInboxPreview}
      liveChatSummary={liveChatSummary}
      onRefreshLiveChat={loadLiveChatSummary}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
      lang={lang}
      onToggleLang={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
      onOpenCustomerAppSettings={openCustomerAppSettings}
      onOpenRiderAppSettings={openRiderAppSettings}
      onOpenStandaloneMap={openStandaloneMap}
      onOpenStandaloneZonesPricing={openStandaloneZonesPricing}
      onUserUpdated={setUser}
    >
      {renderSection()}
    </AdminLayout>
  );
  }

  return (
    <>
      {renderContent()}
      <ActionFeedbackPopup />
      {splashVisible && (
        <SplashScreen
          ready={!booting && !postLoginLoading}
          onFinished={() => setSplashVisible(false)}
        />
      )}
    </>
  );
}

export default App;
