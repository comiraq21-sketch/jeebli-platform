import React, { useCallback, useEffect, useRef, useState } from "react";
import { getOrCreateRealWebPushEndpoint } from "../utils/webPush";
import { FloatingActionsMenu } from "../components/FloatingActionsMenu";
import { BranchOverviewDashboard } from "../components/BranchOverviewDashboard";
import { OwnerOverviewDashboard } from "../components/OwnerOverviewDashboard";
import { InteractiveMap, type SearchHighlightTarget } from "../components/InteractiveMap";
import { PortalMapControls, type PortalMapPlace } from "../components/PortalMapControls";
import { MaintenanceScreen } from "../components/MaintenanceScreen";
import type { MapBranchMarker } from "../types/api";
import type { PublicMaintenancePayload } from "../types/landing";
import {
  AlertCircle,
  ChefHat,
  Edit3,
  Eye,
  EyeOff,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UserCheck,
  UtensilsCrossed,
  X,
  CheckCircle2,
} from "lucide-react";

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  "/api/v1";

const RESTAURANT_AUTH_KEY = "jeebli_restaurant_portal_auth";

interface PortalAuth {
  access: string;
  refresh: string;
  portal_role?: "owner" | "branch_manager";
  branch_name?: string;
  user: { id: string; full_name: string; phone: string; email: string };
}

interface PortalStore {
  id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  phone: string;
  store_type: string;
  logo_url: string;
  cover_url: string;
  is_active: boolean;
  is_featured: boolean;
  is_accepting_orders: boolean;
  rating_avg: number;
  city: string;
  owner_name: string;
  owner_phone: string;
  owner_email: string;
}

interface PortalCategory {
  id: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_active: boolean;
  products_count: number;
}

interface PortalProduct {
  id: string;
  category_id: string;
  category_name_ar: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  base_price_iqd: number;
  sale_price_iqd: number | null;
  is_available: boolean;
  sort_order: number;
  image_url: string;
}

interface PortalSlide {
  id: string;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  imageUrl: string;
  accentColor: string;
  active: boolean;
  order: number;
}

interface PortalBranchManager {
  staff_id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email: string;
  is_active: boolean;
}

interface PortalBranch {
  id: string;
  store_id: string;
  name: string;
  address_text: string;
  city_id: string;
  city_name: string;
  district_id: string;
  district_name: string;
  lat: number;
  lng: number;
  prep_time_minutes: number;
  min_order_iqd: number;
  delivery_fee_iqd: number;
  is_paused: boolean;
  orders_count: number;
  manager: PortalBranchManager | null;
}

interface PortalCity {
  id: string;
  name_ar: string;
  name_en: string;
}

interface PortalDistrict {
  id: string;
  city_id: string;
  name_ar: string;
  name_en: string;
}

interface PortalOrder {
  id: string;
  order_number: string;
  branch_id?: string;
  branch_name?: string;
  status: string;
  total_iqd: number;
  payment_method: string;
  customer_name: string;
  customer_phone: string;
  created_at: string | null;
  items_count: number;
}

interface DashboardPayload {
  portal_role?: "owner" | "branch_manager";
  assigned_branch?: PortalBranch | null;
  store: PortalStore;
  stores: PortalStore[];
  branches: PortalBranch[];
  cities: PortalCity[];
  districts: PortalDistrict[];
  stats: {
    total_products: number;
    available_products: number;
    total_categories: number;
    total_slides: number;
    active_slides: number;
    total_branches?: number;
    active_branches?: number;
    total_orders: number;
    pending_orders: number;
    today_revenue_iqd: number;
    total_revenue_iqd: number;
  };
  categories: PortalCategory[];
  products: PortalProduct[];
  slides: PortalSlide[];
  recent_orders: PortalOrder[];
}

function getStoredPortalAuth(): PortalAuth | null {
  try {
    const raw = window.localStorage.getItem(RESTAURANT_AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PortalAuth;
  } catch {
    return null;
  }
}

function setStoredPortalAuth(auth: PortalAuth | null) {
  try {
    if (!auth) window.localStorage.removeItem(RESTAURANT_AUTH_KEY);
    else window.localStorage.setItem(RESTAURANT_AUTH_KEY, JSON.stringify(auth));
  } catch {
    // ignore
  }
}

class PortalHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let inFlightPortalRefresh: Promise<string | null> | null = null;

async function refreshPortalAccessToken(): Promise<string | null> {
  if (inFlightPortalRefresh) return inFlightPortalRefresh;
  inFlightPortalRefresh = (async () => {
    const stored = getStoredPortalAuth();
    if (!stored?.refresh) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: stored.refresh }),
      });
      const json = await res.json().catch(() => ({}));
      const newAccess: string | undefined = json?.data?.access || json?.access;
      if (!res.ok || !newAccess) {
        return null;
      }
      setStoredPortalAuth({ ...stored, access: newAccess });
      return newAccess;
    } catch {
      return null;
    } finally {
      inFlightPortalRefresh = null;
    }
  })();
  return inFlightPortalRefresh;
}

async function portalFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string; isFormData?: boolean; _retried?: boolean } = {}
): Promise<T> {
  const activeToken = options.token ? (getStoredPortalAuth()?.access || options.token) : undefined;
  const headers: Record<string, string> = {};
  if (activeToken) headers["Authorization"] = `Bearer ${activeToken}`;
  if (!options.isFormData) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body
      ? options.isFormData
        ? (options.body as FormData)
        : JSON.stringify(options.body)
      : undefined,
  });

  if (res.status === 401 && activeToken && !options._retried) {
    const freshAccess = await refreshPortalAccessToken();
    if (freshAccess) {
      return portalFetch<T>(path, { ...options, token: freshAccess, _retried: true });
    }
    setStoredPortalAuth(null);
    throw new PortalHttpError(401, "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.");
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const err = json?.error?.message || json?.detail || json?.error?.details?.detail || "حدث خطأ في الاتصال بالخادم.";
    throw new PortalHttpError(res.status, typeof err === "string" ? err : JSON.stringify(err));
  }
  return (json.data ?? json) as T;
}

const fmtIqd = (n: number) => `${Number(n || 0).toLocaleString("en-US")} د.ع`;

function extractCoordsFromMapLink(raw: string): { lat: number; lng: number } | null {
  const text = (raw || "").trim();
  if (!text) return null;
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // keep raw
  }
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query|destination|center|sll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /mlat=(-?\d{1,2}\.\d+).*?mlon=(-?\d{1,3}\.\d+)/,
    /#map=\d+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/,
    /\/search\/(-?\d{1,2}\.\d+),\+?(-?\d{1,3}\.\d+)/,
    /^(-?\d{1,2}\.\d+)\s*[,،\s]\s*(-?\d{1,3}\.\d+)$/,
  ];
  for (const pat of patterns) {
    const m = decoded.match(pat);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
      }
    }
  }
  return null;
}

const ORDER_STATUS_AR: Record<string, { label: string; bg: string; color: string }> = {
  PENDING_MERCHANT: { label: "بانتظار قبول المطعم", bg: "#FEF3C7", color: "#B45309" },
  MERCHANT_ACCEPTED: { label: "تم القبول", bg: "#DBEAFE", color: "#1D4ED8" },
  PREPARING: { label: "قيد التحضير", bg: "#E0E7FF", color: "#4338CA" },
  READY_FOR_PICKUP: { label: "جاهز للمندوب", bg: "#DCFCE7", color: "#15803D" },
  PICKED_UP: { label: "مع المندوب", bg: "#E0F2FE", color: "#0369A1" },
  DELIVERED: { label: "تم التوصيل", bg: "#D1FAE5", color: "#047857" },
  CANCELLED: { label: "ملغي", bg: "#FEE2E2", color: "#B91C1C" },
};

function playMerchantOrderAlertSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1174.66, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.15);
    });
  } catch {
    // Browser autoplay policy may require one user gesture before audio unlocks
  }
}

export const RestaurantPortalPage: React.FC<{ onBackToAdmin?: () => void }> = (props) => {
  const [maintenance, setMaintenance] = useState<PublicMaintenancePayload | null>(null);

  const checkMaintenance = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/support/public/maintenance/`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      const data = json?.data as PublicMaintenancePayload | undefined;
      if (data) setMaintenance(data.active ? data : null);
    } catch {
      // ignore transient check failure
    }
  }, []);

  useEffect(() => {
    void checkMaintenance();
    const t = window.setInterval(() => void checkMaintenance(), 30000);
    return () => window.clearInterval(t);
  }, [checkMaintenance]);

  if (maintenance?.active) {
    return <MaintenanceScreen maintenance={maintenance} onRetry={() => void checkMaintenance()} />;
  }

  return <RestaurantPortalInner {...props} />;
};

const RestaurantPortalInner: React.FC<{ onBackToAdmin?: () => void }> = () => {
  const [auth, setAuth] = useState<PortalAuth | null>(() => getStoredPortalAuth());
  const [selectedStoreId, setSelectedStoreId] = useState<string>("");
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [portalConnection, setPortalConnection] = useState<"online" | "reconnecting">("online");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [prepMinutes, setPrepMinutes] = useState<number>(20);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Login form state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  // Dashboard navigation
  const [activeTab, setActiveTab] = useState<"overview" | "branches" | "menu" | "slides" | "orders" | "settings">("overview");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedBranchFilterId, setSelectedBranchFilterId] = useState<string>("all");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Modals state
  const [editingProduct, setEditingProduct] = useState<Partial<PortalProduct> | null>(null);
  const [editingSlide, setEditingSlide] = useState<PortalSlide | null>(null);
  const [previewSlide, setPreviewSlide] = useState<PortalSlide | null>(null);
  const [editingBranch, setEditingBranch] = useState<{
    id?: string;
    name: string;
    address_text: string;
    city_id: string;
    district_name: string;
    lat: number;
    lng: number;
    prep_time_minutes: number;
    min_order_iqd: number;
    delivery_fee_iqd: number;
    is_paused: boolean;
    manager_name: string;
    manager_identifier: string;
    manager_password: string;
    manager_active: boolean;
    has_existing_manager: boolean;
  } | null>(null);
  const [showBranchMgrPass, setShowBranchMgrPass] = useState(false);
  const [branchMapLink, setBranchMapLink] = useState("");
  const [resolvingMapLink, setResolvingMapLink] = useState(false);
  const [branchMapLinkMsg, setBranchMapLinkMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [branchesMapCenter, setBranchesMapCenter] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [branchesSearchHighlight, setBranchesSearchHighlight] = useState<SearchHighlightTarget | null>(null);
  const [selectedBranchMapId, setSelectedBranchMapId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  // Store Settings Form
  const [storeForm, setStoreForm] = useState({
    name_ar: "",
    name_en: "",
    description_ar: "",
    phone: "",
    logo_url: "",
    cover_url: "",
    is_accepting_orders: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<"product" | "slide" | "logo" | "cover">("product");

  const showToastMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadDashboard = useCallback(
    async (token: string, storeId?: string, branchId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (storeId) params.set("store_id", storeId);
        if (branchId && branchId !== "all") params.set("branch_id", branchId);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const data = await portalFetch<DashboardPayload>(`/merchants/portal/dashboard/${qs}`, { token });
        setDashboard(data);
        setSelectedStoreId(data.store.id);
        setStoreForm({
          name_ar: data.store.name_ar,
          name_en: data.store.name_en,
          description_ar: data.store.description_ar,
          phone: data.store.phone,
          logo_url: data.store.logo_url,
          cover_url: data.store.cover_url,
          is_accepting_orders: data.store.is_accepting_orders,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "تعذر تحميل بيانات المطعم";
        const isUnauthorized =
          (e instanceof PortalHttpError && e.status === 401) ||
          msg.includes("الجلسة") ||
          msg.includes("401") ||
          msg.includes("token") ||
          msg.includes("بيانات الدخول");
        if (isUnauthorized) {
          setStoredPortalAuth(null);
          setAuth(null);
          setDashboard(null);
          setLoginError("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.");
        } else {
          setError(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (auth?.access) {
      void loadDashboard(auth.access, selectedStoreId || undefined);
    }
  }, [auth?.access, loadDashboard]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await portalFetch<{
        tokens: { access: string; refresh: string };
        portal_role?: "owner" | "branch_manager";
        branch?: PortalBranch | null;
        user: { id: string; full_name: string; phone: string; email: string };
        store: PortalStore;
      }>("/merchants/portal/login/", {
        method: "POST",
        body: { identifier: identifier.trim(), password: password.trim() },
      });
      const nextAuth: PortalAuth = {
        access: res.tokens.access,
        refresh: res.tokens.refresh,
        portal_role: res.portal_role || "owner",
        branch_name: res.branch?.name || undefined,
        user: res.user,
      };
      setStoredPortalAuth(nextAuth);
      setAuth(nextAuth);
      setSelectedStoreId(res.store.id);
      setActiveTab("overview");
      await loadDashboard(nextAuth.access, res.store.id);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "تعذر تسجيل الدخول.");
    } finally {
      setLoginLoading(false);
    }
  }

  const [branchHours, setBranchHours] = useState<Array<{ id?: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean }>>([]);
  const [savingHourDay, setSavingHourDay] = useState<number | null>(null);
  const [hoursModalOpen, setHoursModalOpen] = useState(false);
  const [hoursDraft, setHoursDraft] = useState<Record<number, { id?: string; open_time: string; close_time: string; is_closed: boolean }>>({});

  useEffect(() => {
    if (!auth?.access) return;
    void (async () => {
      const endpoint = await getOrCreateRealWebPushEndpoint();
      if (!endpoint) return;
      await portalFetch("/notifications/devices/register/", {
        method: "POST",
        token: auth.access,
        body: { token: endpoint, role: "MERCHANT", platform: "WEB", device_id: "merchant-web-portal" },
      }).catch(() => {});
    })();
  }, [auth?.access, auth?.user?.id]);

  useEffect(() => {
    if (!auth?.access || !dashboard?.branches?.length) return;
    const targetBranchId =
      selectedBranchFilterId && selectedBranchFilterId !== "all"
        ? selectedBranchFilterId
        : dashboard.branches[0].id;
    void portalFetch<Array<{ id: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean }> | { results: Array<{ id: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean }> }>(
      `/merchants/hours/?branch=${targetBranchId}`,
      { token: auth.access }
    )
      .then((res) => {
        const rows = Array.isArray(res) ? res : (res?.results ?? []);
        setBranchHours(rows);
      })
      .catch(() => {});
  }, [auth?.access, dashboard?.branches, selectedBranchFilterId]);

  function openWorkingHoursModal() {
    const draft: Record<number, { id?: string; open_time: string; close_time: string; is_closed: boolean }> = {};
    for (let d = 0; d < 7; d++) {
      const existing = branchHours.find((h) => h.day_of_week === d);
      draft[d] = {
        id: existing?.id,
        open_time: (existing?.open_time || "09:00:00").slice(0, 5),
        close_time: (existing?.close_time || "23:59:00").slice(0, 5),
        is_closed: Boolean(existing?.is_closed),
      };
    }
    setHoursDraft(draft);
    setHoursModalOpen(true);
  }

  async function saveBranchHourDay(dayOfWeek: number) {
    if (!auth?.access || !dashboard?.branches?.length) return;
    const targetBranchId =
      selectedBranchFilterId && selectedBranchFilterId !== "all"
        ? selectedBranchFilterId
        : dashboard.branches[0].id;
    const row = hoursDraft[dayOfWeek] || { open_time: "09:00", close_time: "23:59", is_closed: false };
    const openTime = row.open_time.length === 5 ? `${row.open_time}:00` : row.open_time;
    const closeTime = row.close_time.length === 5 ? `${row.close_time}:00` : row.close_time;
    setSavingHourDay(dayOfWeek);
    try {
      if (row.id) {
        await portalFetch(`/merchants/hours/${row.id}/`, {
          method: "PATCH",
          token: auth.access,
          body: { open_time: openTime, close_time: closeTime, is_closed: row.is_closed },
        });
      } else {
        await portalFetch("/merchants/hours/", {
          method: "POST",
          token: auth.access,
          body: {
            branch: targetBranchId,
            day_of_week: dayOfWeek,
            open_time: openTime,
            close_time: closeTime,
            is_closed: row.is_closed,
          },
        });
      }
      const res = await portalFetch<Array<{ id: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean }> | { results: Array<{ id: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean }> }>(
        `/merchants/hours/?branch=${targetBranchId}`,
        { token: auth.access }
      );
      const rows = Array.isArray(res) ? res : (res?.results ?? []);
      setBranchHours(rows);
      const updated = rows.find((h) => h.day_of_week === dayOfWeek);
      if (updated) {
        setHoursDraft((prev) => ({
          ...prev,
          [dayOfWeek]: {
            id: updated.id,
            open_time: updated.open_time.slice(0, 5),
            close_time: updated.close_time.slice(0, 5),
            is_closed: updated.is_closed,
          },
        }));
      }
      showToastMsg("تم حفظ ساعات عمل اليوم على الخادم ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حفظ ساعات العمل");
    } finally {
      setSavingHourDay(null);
    }
  }

  function handleLogout() {
    if (auth?.access) {
      void portalFetch("/notifications/devices/unregister/", {
        method: "POST",
        token: auth.access,
        body: { device_id: "merchant-web-portal" },
      }).catch(() => {});
      void portalFetch("/auth/logout/", {
        method: "POST",
        token: auth.access,
        body: { all_devices: false },
      }).catch(() => {});
    }
    setStoredPortalAuth(null);
    setAuth(null);
    setDashboard(null);
    setSelectedStoreId("");
  }

  async function handleFileUpload(file: File) {
    if (!auth?.access || !dashboard) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("store_id", dashboard.store.id);
      const res = await portalFetch<{ url: string }>(
        `/merchants/portal/media/?store_id=${dashboard.store.id}`,
        { method: "POST", body: fd, token: auth.access, isFormData: true }
      );
      const target = uploadTargetRef.current;
      if (target === "product" && editingProduct) {
        setEditingProduct({ ...editingProduct, image_url: res.url });
      } else if (target === "slide" && editingSlide) {
        setEditingSlide({ ...editingSlide, imageUrl: res.url });
      } else if (target === "logo") {
        setStoreForm((prev) => ({ ...prev, logo_url: res.url }));
      } else if (target === "cover") {
        setStoreForm((prev) => ({ ...prev, cover_url: res.url }));
      }
      showToastMsg("تم رفع الصورة بنجاح إلى الخادم ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "فشل رفع الصورة");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function triggerUpload(target: "product" | "slide" | "logo" | "cover") {
    uploadTargetRef.current = target;
    fileInputRef.current?.click();
  }

  async function toggleAcceptingOrders() {
    if (!auth?.access || !dashboard) return;
    const nextVal = !dashboard.store.is_accepting_orders;
    try {
      await portalFetch(`/merchants/portal/store/?store_id=${dashboard.store.id}`, {
        method: "PATCH",
        token: auth.access,
        body: { is_accepting_orders: nextVal },
      });
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg(nextVal ? "المطعم مفتوح الآن لاستقبال الطلبات 🟢" : "تم إيقاف استقبال الطلبات مؤقتاً 🔴");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر تحديث حالة المطعم");
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!auth?.access || !dashboard || !newCategoryName.trim()) return;
    setSavingAction(true);
    try {
      await portalFetch(`/merchants/portal/categories/?store_id=${dashboard.store.id}`, {
        method: "POST",
        token: auth.access,
        body: { name_ar: newCategoryName.trim() },
      });
      setNewCategoryName("");
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg("تمت إضافة القسم بنجاح ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر إضافة القسم");
    } finally {
      setSavingAction(false);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!auth?.access || !dashboard || !editingProduct) return;
    if (!editingProduct.name_ar?.trim()) return;
    setSavingAction(true);
    try {
      const payload = {
        name_ar: editingProduct.name_ar.trim(),
        name_en: editingProduct.name_en || "",
        description_ar: editingProduct.description_ar || "",
        category_id: editingProduct.category_id || (dashboard.categories[0]?.id ?? ""),
        base_price_iqd: Number(editingProduct.base_price_iqd || 0),
        sale_price_iqd: editingProduct.sale_price_iqd ? Number(editingProduct.sale_price_iqd) : null,
        is_available: editingProduct.is_available !== false,
        image_url: editingProduct.image_url || "",
      };
      if (editingProduct.id) {
        await portalFetch(`/merchants/portal/products/${editingProduct.id}/?store_id=${dashboard.store.id}`, {
          method: "PATCH",
          token: auth.access,
          body: payload,
        });
        showToastMsg("تم تحديث الوجبة بنجاح ومزامنتها مع المنصة ✅");
      } else {
        await portalFetch(`/merchants/portal/products/?store_id=${dashboard.store.id}`, {
          method: "POST",
          token: auth.access,
          body: payload,
        });
        showToastMsg("تمت إضافة الوجبة الجديدة ومزامنتها فوراً مع التطبيق ✅");
      }
      setEditingProduct(null);
      await loadDashboard(auth.access, dashboard.store.id);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حفظ المنتج");
    } finally {
      setSavingAction(false);
    }
  }

  async function handleToggleProduct(p: PortalProduct) {
    if (!auth?.access || !dashboard) return;
    try {
      await portalFetch(`/merchants/portal/products/${p.id}/?store_id=${dashboard.store.id}`, {
        method: "PATCH",
        token: auth.access,
        body: { is_available: !p.is_available },
      });
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg(!p.is_available ? "تم تفعيل توفر الوجبة ✅" : "تم إيقاف الوجبة مؤقتاً");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر تحديث الحالة");
    }
  }

  async function handleDeleteProduct(p: PortalProduct) {
    if (!auth?.access || !dashboard) return;
    if (!window.confirm(`هل أنت متأكد من حذف «${p.name_ar}»؟`)) return;
    try {
      await portalFetch(`/merchants/portal/products/${p.id}/?store_id=${dashboard.store.id}`, {
        method: "DELETE",
        token: auth.access,
      });
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg("تم حذف الوجبة بنجاح");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر الحذف");
    }
  }

  async function persistSlides(nextSlides: PortalSlide[]) {
    if (!auth?.access || !dashboard) return;
    setSavingAction(true);
    try {
      await portalFetch(`/merchants/portal/slides/?store_id=${dashboard.store.id}`, {
        method: "PUT",
        token: auth.access,
        body: { slides: nextSlides },
      });
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg("تم حفظ إعلانات السلايد شو ومزامنتها مباشرةً ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حفظ السلايد شو");
    } finally {
      setSavingAction(false);
    }
  }

  async function handleSaveSlide(e: React.FormEvent) {
    e.preventDefault();
    if (!dashboard || !editingSlide || !editingSlide.titleAr.trim()) return;
    const exists = dashboard.slides.some((s) => s.id === editingSlide.id);
    const next = exists
      ? dashboard.slides.map((s) => (s.id === editingSlide.id ? editingSlide : s))
      : [...dashboard.slides, editingSlide];
    await persistSlides(next.sort((a, b) => (a.order || 0) - (b.order || 0)));
    setEditingSlide(null);
  }

  async function handleSaveStoreSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!auth?.access || !dashboard) return;
    setSavingAction(true);
    try {
      await portalFetch(`/merchants/portal/store/?store_id=${dashboard.store.id}`, {
        method: "PATCH",
        token: auth.access,
        body: storeForm,
      });
      await loadDashboard(auth.access, dashboard.store.id);
      showToastMsg("تم حفظ بيانات المطعم ومزامنتها مع لوحة الإدارة والتطبيق ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حفظ البيانات");
    } finally {
      setSavingAction(false);
    }
  }

  // Auto-poll live orders & play repeating audible + visual alert for PENDING_MERCHANT orders
  useEffect(() => {
    if (!auth?.access || !dashboard?.store?.id) return;
    let cancelled = false;
    const poll = async () => {
      try {
        await loadDashboard(auth.access, dashboard.store.id, selectedBranchFilterId);
        if (!cancelled) setPortalConnection("online");
      } catch {
        if (!cancelled) setPortalConnection("reconnecting");
      }
    };
    const pollTimer = window.setInterval(() => void poll(), 10000);
    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
    };
  }, [auth?.access, dashboard?.store?.id, selectedBranchFilterId]);

  const pendingMerchantOrdersCount = (dashboard?.recent_orders || []).filter(
    (o) => o.status === "PENDING_MERCHANT"
  ).length;

  useEffect(() => {
    if (!soundEnabled || pendingMerchantOrdersCount <= 0) return;
    playMerchantOrderAlertSound();
    const chimeTimer = window.setInterval(() => {
      playMerchantOrderAlertSound();
    }, 6000);
    return () => window.clearInterval(chimeTimer);
  }, [soundEnabled, pendingMerchantOrdersCount]);

  async function handleOrderStatus(
    orderId: string,
    status: string,
    extra?: { prep_time_minutes?: number; reason?: string }
  ) {
    if (!auth?.access || !dashboard || busyOrderId) return;
    if (status === "CANCELLED" && !extra?.reason?.trim()) {
      const reason = window.prompt("يرجى إدخال سبب رفض الطلب (إلزامي):", "النفاد المؤقت / ضغط المطبخ");
      if (!reason || !reason.trim()) {
        showToastMsg("يجب إدخال سبب واضح لرفض الطلب.");
        return;
      }
      extra = { ...extra, reason: reason.trim() };
    }
    setBusyOrderId(orderId);
    try {
      await portalFetch(`/merchants/portal/orders/${orderId}/status/?store_id=${dashboard.store.id}`, {
        method: "PATCH",
        token: auth.access,
        body: {
          status,
          ...(status === "MERCHANT_ACCEPTED" ? { prep_time_minutes: extra?.prep_time_minutes ?? prepMinutes } : {}),
          ...(extra?.reason ? { reason: extra.reason } : {}),
        },
      });
      await loadDashboard(auth.access, dashboard.store.id, selectedBranchFilterId);
      setPortalConnection("online");
      showToastMsg("تم تحديث حالة الطلب على الخادم بنجاح ✅");
    } catch (err) {
      setPortalConnection("reconnecting");
      showToastMsg(err instanceof Error ? err.message : "تعذر تحديث حالة الطلب — لم يتم تغيير الحالة محلياً");
    } finally {
      setBusyOrderId(null);
    }
  }

  function openCreateBranchModal(preset?: { lat: number; lng: number; address?: string; name?: string }) {
    if (!dashboard) return;
    const defaultCity =
      dashboard.cities.find((c) => c.name_en.toLowerCase() === "baghdad" || c.name_ar.includes("بغداد")) ||
      dashboard.cities[0];
    const firstBr = dashboard.branches[0];
    setShowBranchMgrPass(false);
    setBranchMapLink("");
    setBranchMapLinkMsg(null);
    setEditingBranch({
      name: preset?.name || "",
      address_text: preset?.address || "",
      city_id: defaultCity?.id || "",
      district_name: "",
      lat: preset?.lat ?? firstBr?.lat ?? 33.3152,
      lng: preset?.lng ?? firstBr?.lng ?? 44.3661,
      prep_time_minutes: 20,
      min_order_iqd: 5000,
      delivery_fee_iqd: 2000,
      is_paused: false,
      manager_name: "",
      manager_identifier: "",
      manager_password: "",
      manager_active: true,
      has_existing_manager: false,
    });
  }

  function openEditBranchModal(br: PortalBranch) {
    setShowBranchMgrPass(false);
    setBranchMapLink("");
    setBranchMapLinkMsg(null);
    setEditingBranch({
      id: br.id,
      name: br.name,
      address_text: br.address_text,
      city_id: br.city_id,
      district_name: br.district_name || "",
      lat: br.lat,
      lng: br.lng,
      prep_time_minutes: br.prep_time_minutes,
      min_order_iqd: br.min_order_iqd,
      delivery_fee_iqd: br.delivery_fee_iqd,
      is_paused: br.is_paused,
      manager_name: br.manager?.full_name || "",
      manager_identifier: br.manager?.phone || br.manager?.email || "",
      manager_password: "",
      manager_active: br.manager ? br.manager.is_active : true,
      has_existing_manager: Boolean(br.manager),
    });
  }

  async function handleResolveBranchMapLink(overrideUrl?: string) {
    const raw = (overrideUrl ?? branchMapLink).trim();
    if (!raw) {
      setBranchMapLinkMsg({ ok: false, text: "يرجى لصق رابط الموقع من Google Maps أولاً." });
      return;
    }
    const direct = extractCoordsFromMapLink(raw);
    if (direct) {
      setEditingBranch((prev) => (prev ? { ...prev, lat: direct.lat, lng: direct.lng } : prev));
      setBranchMapLinkMsg({
        ok: true,
        text: `تم استخراج الموقع وتحديده على الخريطة (${direct.lat.toFixed(5)}, ${direct.lng.toFixed(5)})`,
      });
      return;
    }
    if (!auth?.access) return;
    setResolvingMapLink(true);
    setBranchMapLinkMsg(null);
    try {
      const res = await portalFetch<{ lat: number; lng: number }>("/merchants/portal/resolve-map-link/", {
        method: "POST",
        token: auth.access,
        body: { url: raw },
      });
      setEditingBranch((prev) => (prev ? { ...prev, lat: res.lat, lng: res.lng } : prev));
      setBranchMapLinkMsg({
        ok: true,
        text: `تم استخراج الموقع من الرابط المختصر (${res.lat.toFixed(5)}, ${res.lng.toFixed(5)})`,
      });
    } catch (err) {
      setBranchMapLinkMsg({
        ok: false,
        text: err instanceof Error ? err.message : "تعذر استخراج الإحداثيات من هذا الرابط.",
      });
    } finally {
      setResolvingMapLink(false);
    }
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!auth?.access || !dashboard || !editingBranch) return;
    if (!editingBranch.name.trim()) {
      showToastMsg("يرجى إدخال اسم الفرع.");
      return;
    }
    setSavingAction(true);
    try {
      const payload: Record<string, unknown> = {
        name: editingBranch.name.trim(),
        address_text: editingBranch.address_text.trim() || editingBranch.name.trim(),
        city_id: editingBranch.city_id,
        district_name: editingBranch.district_name.trim(),
        lat: editingBranch.lat,
        lng: editingBranch.lng,
        prep_time_minutes: Number(editingBranch.prep_time_minutes) || 20,
        min_order_iqd: Number(editingBranch.min_order_iqd) || 0,
        delivery_fee_iqd: Number(editingBranch.delivery_fee_iqd) || 0,
        is_paused: editingBranch.is_paused,
      };
      if (editingBranch.manager_identifier.trim() || editingBranch.manager_password.trim() || editingBranch.has_existing_manager) {
        payload.manager_name = editingBranch.manager_name.trim();
        payload.manager_identifier = editingBranch.manager_identifier.trim();
        if (editingBranch.manager_password.trim()) {
          payload.manager_password = editingBranch.manager_password.trim();
        }
        payload.manager_active = editingBranch.manager_active;
      }

      if (editingBranch.id) {
        await portalFetch(`/merchants/portal/branches/${editingBranch.id}/?store_id=${dashboard.store.id}`, {
          method: "PATCH",
          token: auth.access,
          body: payload,
        });
        showToastMsg("تم تحديث بيانات الفرع وموقعه على الخريطة بنجاح ✅");
      } else {
        await portalFetch(`/merchants/portal/branches/?store_id=${dashboard.store.id}`, {
          method: "POST",
          token: auth.access,
          body: payload,
        });
        showToastMsg("تم فتح الفرع الجديد بنجاح وربطه بنفس المنيو والخريطة ✅");
      }
      setEditingBranch(null);
      await loadDashboard(auth.access, dashboard.store.id, selectedBranchFilterId);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حفظ بيانات الفرع");
    } finally {
      setSavingAction(false);
    }
  }

  async function handleToggleBranchPause(br: PortalBranch) {
    if (!auth?.access || !dashboard) return;
    try {
      await portalFetch(`/merchants/portal/branches/${br.id}/?store_id=${dashboard.store.id}`, {
        method: "PATCH",
        token: auth.access,
        body: { is_paused: !br.is_paused },
      });
      await loadDashboard(auth.access, dashboard.store.id, selectedBranchFilterId);
      showToastMsg(br.is_paused ? `تم استئناف عمل ${br.name} ✅` : `تم إيقاف ${br.name} مؤقتاً ⏸️`);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر تحديث حالة الفرع");
    }
  }

  async function handleDeleteBranch(br: PortalBranch) {
    if (!auth?.access || !dashboard) return;
    if (!window.confirm(`هل أنت متأكد من حذف فرع "${br.name}"؟`)) return;
    try {
      const res = await portalFetch<{ deleted: boolean; paused?: boolean; message?: string }>(
        `/merchants/portal/branches/${br.id}/?store_id=${dashboard.store.id}`,
        { method: "DELETE", token: auth.access }
      );
      await loadDashboard(auth.access, dashboard.store.id, selectedBranchFilterId);
      showToastMsg(res.message || "تم حذف الفرع بنجاح ✅");
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : "تعذر حذف الفرع");
    }
  }

  // ============================================================================
  // 1. PROFESSIONAL RESTAURANT PARTNER LOGIN PAGE
  // ============================================================================
  if (!auth) {
    return (
      <div
        dir="rtl"
        style={{
          minHeight: "100vh",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          background: "linear-gradient(135deg, #06132B 0%, #0A2351 55%, #112E66 100%)",
          color: "#fff",
          fontFamily: "'Cairo', system-ui, sans-serif",
        }}
      >
        {/* Brand Showcase Column */}
        <div
          style={{
            padding: "48px 40px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, #FFC700, #F59E0B)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0A1D42",
                boxShadow: "0 10px 25px rgba(255,199,0,0.35)",
              }}
            >
              <ChefHat size={26} />
            </div>
            <div>
              <div style={{ fontSize: "20px", fontWeight: 900, letterSpacing: "-0.3px" }}>
                بوابة شركاء المطاعم — جيبلي
              </div>
              <div style={{ fontSize: "12px", color: "#94A3B8" }}>Jeebli Restaurant Partner Portal</div>
            </div>
          </div>

          <div style={{ margin: "40px 0", maxWidth: "500px" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                borderRadius: "999px",
                background: "rgba(255,199,0,0.14)",
                border: "1px solid rgba(255,199,0,0.35)",
                color: "#FFC700",
                fontSize: "12px",
                fontWeight: 800,
                marginBottom: "18px",
              }}
            >
              <Sparkles size={14} />
              <span>لوحة تحكم متخصصة وحصرية لأصحاب المطاعم</span>
            </div>
            <h1 style={{ fontSize: "34px", fontWeight: 900, lineHeight: 1.3, margin: "0 0 16px" }}>
              أدِر قائمة طعامك، إعلاناتك، وطلباتك لحظة بلحظة
            </h1>
            <p style={{ fontSize: "15px", color: "#CBD5E1", lineHeight: 1.8, margin: "0 0 28px" }}>
              تحديثاتك في قائمة الوجبات، الأسعار، الصور، وإعلانات السلايد شو تنعكس فوراً في تطبيق عملاء جيبلي ولوحة إدارة المنصة.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              {[
                { icon: UtensilsCrossed, title: "إدارة قائمة الطعام", desc: "أضف وجبات، صور وأقسام بسهولة" },
                { icon: ImageIcon, title: "سلايد شو إعلاني", desc: "عروض وبانرات احترافية لمطعمك" },
                { icon: ShoppingBag, title: "الطلبات المباشرة", desc: "قبول وتجهيز الطلبات فورياً" },
                { icon: Store, title: "متصل بالمنصة", desc: "مزامنة فورية مع الإدارة والتطبيق" },
              ].map((f, i) => {
                const Icon = f.icon;
                return (
                  <div
                    key={i}
                    style={{
                      padding: "14px",
                      borderRadius: "16px",
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.1)",
                    }}
                  >
                    <Icon size={20} color="#FFC700" style={{ marginBottom: "8px" }} />
                    <div style={{ fontSize: "13.5px", fontWeight: 800, marginBottom: "2px" }}>{f.title}</div>
                    <div style={{ fontSize: "11.5px", color: "#94A3B8" }}>{f.desc}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ fontSize: "12px", color: "#64748B" }}>
            © 2026 منصة جيبلي للتوصيل السريع — بوابة شركاء المطاعم
          </div>
        </div>

        {/* Login Card Column */}
        <div className="rp-login-col">
          <form onSubmit={handleLogin} className="rp-login-card">
            <div className="rp-login-header">
              <div className="rp-login-emblem-wrap">
                <div className="rp-login-emblem-ring">
                  <div className="rp-login-emblem">
                    <UtensilsCrossed size={28} />
                  </div>
                </div>
              </div>

              <div>
                <span className="rp-login-badge">
                  <ShieldCheck size={13} />
                  <span>بوابة الشركاء المعتمدة</span>
                </span>
              </div>

              <div className="rp-login-title-row">
                <h2 className="rp-login-title">تسجيل دخول المطعم</h2>
              </div>
              <p className="rp-login-subtitle">
                أدخل رقم الهاتف أو البريد الإلكتروني وكلمة المرور الخاصة بمطعمك
              </p>
            </div>

            {loginError && (
              <div className="rp-login-error" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0 }} />
                <span>{loginError}</span>
              </div>
            )}

            <div className="rp-login-field">
              <label className="rp-login-label" htmlFor="rp-login-identifier">
                رقم الهاتف أو البريد الإلكتروني
              </label>
              <div className="rp-login-input-wrap">
                <span className="rp-login-input-icon" aria-hidden="true">
                  <Mail size={17} />
                </span>
                <input
                  id="rp-login-identifier"
                  type="text"
                  required
                  dir="ltr"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="07800000000 أو restaurant@jeebli.iq"
                  className="rp-login-input"
                />
              </div>
            </div>

            <div className="rp-login-field" style={{ marginBottom: "20px" }}>
              <label className="rp-login-label" htmlFor="rp-login-password">
                كلمة المرور
              </label>
              <div className="rp-login-input-wrap">
                <span className="rp-login-input-icon" aria-hidden="true">
                  <Lock size={17} />
                </span>
                <input
                  id="rp-login-password"
                  type={showPass ? "text" : "password"}
                  required
                  dir="ltr"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="rp-login-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="rp-login-eye-btn"
                  aria-label={showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loginLoading} className="rp-login-submit">
              <LogIn size={18} />
              <span>{loginLoading ? "جاري التحقق من الحساب..." : "دخول إلى لوحة تحكم المطعم"}</span>
            </button>

            <div className="rp-login-divider">هل تواجه مشكلة في الدخول؟</div>

            <button
              type="button"
              className="rp-login-recovery-btn"
              onClick={() => setShowRecoveryModal(true)}
            >
              <KeyRound size={16} />
              <span>استعادة كلمة المرور</span>
            </button>

            <div className="rp-login-footer">
              <ShieldCheck size={14} color="#0A2351" />
              <span>اتصال آمن ومشفّر — بوابة شركاء جيبلي</span>
            </div>
          </form>
        </div>

        {showRecoveryModal && (
          <div
            className="rp-recovery-backdrop"
            onClick={() => setShowRecoveryModal(false)}
          >
            <div
              className="rp-recovery-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="rp-recovery-title"
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "16px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "13px",
                      background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                      color: "#FFC700",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <KeyRound size={20} />
                  </div>
                  <div>
                    <h3
                      id="rp-recovery-title"
                      style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#0A1D42" }}
                    >
                      استعادة كلمة المرور
                    </h3>
                    <div style={{ fontSize: "12px", color: "#64748B" }}>
                      بوابة شركاء المطاعم — جيبلي
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRecoveryModal(false)}
                  aria-label="إغلاق"
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    border: "1px solid #E2E8F0",
                    background: "#F8FAFC",
                    color: "#475569",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={17} />
                </button>
              </div>

              <div>
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "14px",
                    background: "#FFFBEB",
                    border: "1px solid #FDE68A",
                    fontSize: "13.5px",
                    color: "#92400E",
                    lineHeight: 1.75,
                    marginBottom: "18px",
                  }}
                >
                  لأسباب أمنية، لا تتوفر استعادة ذاتية لكلمة مرور بوابة المطاعم والفروع من شاشة الدخول. يرجى التواصل مع إدارة منصة جيبلي لإعادة تعيين كلمة المرور مباشرة من قسم «المطاعم والمتاجر».
                </div>

                <button
                  type="button"
                  className="rp-login-submit"
                  style={{ marginTop: 0, height: "44px", fontSize: "14px" }}
                  onClick={() => setShowRecoveryModal(false)}
                >
                  <span>العودة إلى تسجيل الدخول</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 2. EXECUTIVE RESTAURANT PARTNER DASHBOARD
  // ============================================================================
  const isBranchManager = dashboard?.portal_role === "branch_manager";
  const assignedBranch = dashboard?.assigned_branch || null;

  const branchMapMarkers: MapBranchMarker[] = (dashboard?.branches ?? []).map((br) => ({
    id: br.id,
    store_id: br.store_id,
    kind: "branch",
    name: `${dashboard?.store.name_ar || ""} — ${br.name}`,
    branch_name: br.name,
    store_name: dashboard?.store.name_ar || "",
    store_name_en: dashboard?.store.name_en || "",
    store_type: "RESTAURANT",
    store_type_ar: "مطعم",
    city_id: br.city_id,
    city: br.city_name,
    district_id: br.district_id || null,
    district: br.district_name || null,
    address: br.address_text,
    lat: br.lat,
    lng: br.lng,
    delivery_fee_iqd: br.delivery_fee_iqd,
    min_order_iqd: br.min_order_iqd,
    prep_time_minutes: br.prep_time_minutes,
    is_paused: br.is_paused,
    is_active: !br.is_paused,
  }));

  const filteredProducts =
    dashboard?.products.filter((p) =>
      selectedCategoryId === "all" ? true : p.category_id === selectedCategoryId
    ) ?? [];

  const cardBox: React.CSSProperties = {
    background: "#FFFFFF",
    borderRadius: "18px",
    border: "1px solid #E2E8F0",
    padding: "20px",
    boxShadow: "0 4px 18px rgba(15,23,42,0.04)",
  };

  const fieldInput: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1.5px solid #E2E8F0",
    fontSize: "13.5px",
    fontFamily: "inherit",
    boxSizing: "border-box",
    background: "#F8FAFC",
    color: "#0F172A",
  };

  const thCss: React.CSSProperties = {
    padding: "12px",
    fontSize: "12px",
    fontWeight: 800,
    color: "#64748B",
    borderBottom: "1px solid #E2E8F0",
    textAlign: "right",
    whiteSpace: "nowrap",
  };

  const tdCss: React.CSSProperties = {
    padding: "12px",
    fontSize: "13px",
    borderBottom: "1px solid #F1F5F9",
    verticalAlign: "middle",
  };

  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        display: "flex",
        background: "#F1F5F9",
        color: "#0F172A",
        fontFamily: "'Cairo', system-ui, sans-serif",
      }}
    >
      {/* Hidden shared image uploader */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileUpload(f);
        }}
      />

      {/* Toast */}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            left: "24px",
            zIndex: 99999,
            background: "#0A2351",
            color: "#FFC700",
            padding: "12px 20px",
            borderRadius: "14px",
            fontWeight: 800,
            fontSize: "13.5px",
            boxShadow: "0 14px 34px rgba(10,35,81,0.35)",
          }}
        >
          {toast}
        </div>
      )}

      {/* ==================== Sidebar ==================== */}
      <aside
        style={{
          width: "260px",
          flexShrink: 0,
          background: "linear-gradient(180deg, #071733 0%, #0A2351 100%)",
          color: "#fff",
          display: "flex",
          flexDirection: "column",
          padding: "22px 16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "24px", padding: "0 6px" }}>
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "12px",
              background: "#FFC700",
              color: "#0A1D42",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            {dashboard?.store.logo_url ? (
              <img src={dashboard.store.logo_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <ChefHat size={22} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "14.5px", fontWeight: 900, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {dashboard?.store.name_ar || "لوحة المطعم"}
            </div>
            <div style={{ fontSize: "11px", color: isBranchManager ? "#FFC700" : "#94A3B8", fontWeight: isBranchManager ? 800 : 500 }}>
              {isBranchManager && assignedBranch ? `فرع: ${assignedBranch.name}` : "بوابة شركاء المطاعم"}
            </div>
          </div>
        </div>

        {/* Store switcher if owner/admin manages multiple restaurants */}
        {!isBranchManager && dashboard && dashboard.stores.length > 1 && (
          <div style={{ marginBottom: "16px" }}>
            <select
              value={dashboard.store.id}
              onChange={(e) => {
                setSelectedStoreId(e.target.value);
                setSelectedBranchFilterId("all");
                void loadDashboard(auth.access, e.target.value);
              }}
              style={{
                width: "100%",
                padding: "9px 10px",
                borderRadius: "10px",
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(255,255,255,0.08)",
                color: "#fff",
                fontSize: "12.5px",
                fontWeight: 700,
                fontFamily: "inherit",
              }}
            >
              {dashboard.stores.map((s) => (
                <option key={s.id} value={s.id} style={{ color: "#0F172A" }}>
                  {s.name_ar}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav style={{ display: "flex", flexDirection: "column", gap: "6px", flex: 1 }}>
          {(isBranchManager
            ? [
                { key: "overview" as const, label: "ملخص الفرع", icon: LayoutDashboard },
                { key: "orders" as const, label: "طلبات الفرع", icon: ShoppingBag, badge: dashboard?.stats.pending_orders },
                { key: "branches" as const, label: "معلومات وحالة الفرع", icon: GitBranch },
              ]
            : [
                { key: "overview" as const, label: "النظرة العامة والإحصائيات", icon: LayoutDashboard },
                { key: "branches" as const, label: "الفروع والمواقع", icon: GitBranch, badge: dashboard?.branches?.length },
                { key: "menu" as const, label: "قائمة الطعام والمنتجات", icon: UtensilsCrossed, badge: dashboard?.stats.total_products },
                { key: "slides" as const, label: "إعلانات السلايد شو", icon: ImageIcon, badge: dashboard?.stats.total_slides },
                { key: "orders" as const, label: "الطلبات الواردة", icon: ShoppingBag, badge: dashboard?.stats.pending_orders },
                { key: "settings" as const, label: "ملف وإعدادات المطعم", icon: Settings },
              ]
          ).map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.key;
            return (
              <button
                key={nav.key}
                type="button"
                onClick={() => {
                  setActiveTab(nav.key);
                  setOpenMenuId(null);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "11px 14px",
                  borderRadius: "12px",
                  border: "none",
                  background: active ? "linear-gradient(135deg, #FFC700, #F59E0B)" : "transparent",
                  color: active ? "#0A1D42" : "#CBD5E1",
                  fontSize: "13.5px",
                  fontWeight: active ? 900 : 700,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  textAlign: "right",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
                  <Icon size={18} />
                  <span>{nav.label}</span>
                </span>
                {typeof nav.badge === "number" && nav.badge > 0 && (
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 900,
                      background: active ? "#0A1D42" : "rgba(255,199,0,0.18)",
                      color: active ? "#FFC700" : "#FFC700",
                    }}
                  >
                    {nav.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <button
            type="button"
            onClick={handleLogout}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "10px",
              border: "none",
              background: "rgba(239,68,68,0.16)",
              color: "#FCA5A5",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <LogOut size={16} />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* ==================== Main Content ==================== */}
      <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {/* Topbar */}
        <header
          style={{
            background: "#FFFFFF",
            borderBottom: "1px solid #E2E8F0",
            padding: "14px 26px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: "18px", fontWeight: 900, color: "#0A1D42" }}>
              {dashboard?.store.name_ar || "لوحة تحكم المطعم"}
              {isBranchManager && assignedBranch ? ` — ${assignedBranch.name}` : ""}
            </h1>
            <div style={{ fontSize: "12px", color: "#64748B" }}>
              مرحباً {auth.user.full_name || "شريكنا العزيز"} •{" "}
              {isBranchManager
                ? "لوحة إدارة الفرع (الطلبات وحالة الاستقبال لهذا الفرع فقط)"
                : "متصل مباشرةً بلوحة الإدارة وتطبيق العميل"}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {dashboard && (
              isBranchManager && assignedBranch ? (
                <button
                  type="button"
                  onClick={() => void handleToggleBranchPause(assignedBranch)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 14px",
                    borderRadius: "999px",
                    border: "none",
                    background: !assignedBranch.is_paused ? "#DCFCE7" : "#FEE2E2",
                    color: !assignedBranch.is_paused ? "#15803D" : "#B91C1C",
                    fontSize: "12.5px",
                    fontWeight: 900,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  <span
                    style={{
                      width: "9px",
                      height: "9px",
                      borderRadius: "50%",
                      background: !assignedBranch.is_paused ? "#16A34A" : "#DC2626",
                    }}
                  />
                  <span>{!assignedBranch.is_paused ? "الفرع مفتوح لاستقبال الطلبات" : "الفرع متوقف مؤقتاً"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void toggleAcceptingOrders()}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 14px",
                    borderRadius: "999px",
                    border: "none",
                    background: dashboard.store.is_accepting_orders ? "#DCFCE7" : "#FEE2E2",
                    color: dashboard.store.is_accepting_orders ? "#15803D" : "#B91C1C",
                    fontSize: "12.5px",
                    fontWeight: 900,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  <span
                    style={{
                      width: "9px",
                      height: "9px",
                      borderRadius: "50%",
                      background: dashboard.store.is_accepting_orders ? "#16A34A" : "#DC2626",
                    }}
                  />
                  <span>{dashboard.store.is_accepting_orders ? "مفتوح لاستقبال الطلبات" : "مغلق مؤقتاً"}</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => auth && void loadDashboard(auth.access, selectedStoreId || undefined, selectedBranchFilterId)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 12px",
                borderRadius: "10px",
                border: "1px solid #E2E8F0",
                background: "#F8FAFC",
                color: "#334155",
                fontSize: "12.5px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <RefreshCw size={15} />
              <span>تحديث</span>
            </button>
          </div>
        </header>

        <div style={{ padding: "24px 26px", flex: 1 }}>
          {error && (
            <div style={{ padding: "14px", borderRadius: "12px", background: "#FEF2F2", color: "#B91C1C", fontWeight: 700, marginBottom: "16px" }}>
              {error}
            </div>
          )}

          {loading && !dashboard ? (
            <div style={{ textAlign: "center", padding: "60px", color: "#64748B", fontWeight: 700 }}>
              جاري تحميل لوحة تحكم المطعم...
            </div>
          ) : dashboard ? (
            <>
              {/* ==================== TAB 1: OVERVIEW ==================== */}
              {activeTab === "overview" && isBranchManager && (
                <BranchOverviewDashboard
                  branch={assignedBranch}
                  stats={dashboard.stats}
                  orders={dashboard.recent_orders}
                  onGoToOrders={() => setActiveTab("orders")}
                  onGoToBranchInfo={() => setActiveTab("branches")}
                />
              )}

              {activeTab === "overview" && !isBranchManager && (
                <OwnerOverviewDashboard
                  stats={dashboard.stats}
                  branches={dashboard.branches}
                  orders={dashboard.recent_orders}
                  categories={dashboard.categories}
                  onAddBranch={() => {
                    setActiveTab("branches");
                    openCreateBranchModal();
                  }}
                  onAddProduct={() => {
                    setActiveTab("menu");
                    setEditingProduct({
                      name_ar: "",
                      name_en: "",
                      description_ar: "",
                      base_price_iqd: 0,
                      sale_price_iqd: null,
                      is_available: true,
                      category_id: dashboard.categories[0]?.id || "",
                      image_url: "",
                    });
                  }}
                  onAddSlide={() => {
                    setActiveTab("slides");
                    setEditingSlide({
                      id: `rslide_${Date.now()}`,
                      titleAr: "",
                      subtitleAr: "",
                      badgeAr: "عرض خاص",
                      imageUrl: "",
                      accentColor: "#FFC700",
                      active: true,
                      order: dashboard.slides.length + 1,
                    });
                  }}
                  onOpenSettings={() => setActiveTab("settings")}
                  onGoToBranches={() => setActiveTab("branches")}
                  onGoToOrders={() => setActiveTab("orders")}
                  onGoToMenu={() => setActiveTab("menu")}
                />
              )}

              {/* ==================== TAB 1.5: BRANCHES & MAP LOCATIONS ==================== */}
              {activeTab === "branches" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  {/* Header & Info Banner */}
                  <div style={cardBox}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
                      <div>
                        <h3 style={{ margin: "0 0 4px", fontSize: "16.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "8px" }}>
                          <GitBranch size={18} color="#0A2351" />
                          <span>
                            {isBranchManager ? "معلومات وحالة الفرع" : `فروع ${dashboard.store.name_ar} ومواقعها على الخريطة (${dashboard.branches.length})`}
                          </span>
                        </h3>
                        <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.65 }}>
                          {isBranchManager
                            ? "يمكنك متابعة تفاصيل فرعك وإيقاف أو استئناف استقبال الطلبات مؤقتاً."
                            : "كل فرع تفتحه يرث تلقائياً نفس اسم المطعم والشعار وقائمة الوجبات والأسعار، ويظهر للعملاء القريبين منه على الخريطة مع إمكانية تعيين حساب دخول مستقل لكل فرع."}
                        </p>
                      </div>
                      {!isBranchManager && (
                        <button
                          type="button"
                          onClick={() => openCreateBranchModal()}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "7px",
                            padding: "10px 18px",
                            borderRadius: "12px",
                            border: "none",
                            background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                            color: "#FFC700",
                            fontWeight: 900,
                            fontSize: "13px",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            boxShadow: "0 8px 20px rgba(10,35,81,0.22)",
                          }}
                        >
                          <Plus size={16} />
                          <span>فتح فرع جديد</span>
                        </button>
                      )}
                    </div>

                    {/* Dynamic Map Search + Locate My Current Position Controls */}
                    <PortalMapControls
                      branches={branchMapMarkers}
                      onSelectBranch={(br) => {
                        setSelectedBranchMapId(br.id);
                        setBranchesSearchHighlight(null);
                        setBranchesMapCenter({ lat: br.lat, lng: br.lng, zoom: 16 });
                      }}
                      onSelectPlace={(pl: PortalMapPlace) => {
                        setSelectedBranchMapId(null);
                        setBranchesSearchHighlight({
                          lat: pl.lat,
                          lng: pl.lng,
                          title: pl.title,
                          subtitle: pl.subtitle,
                        });
                        setBranchesMapCenter({ lat: pl.lat, lng: pl.lng, zoom: pl.zoom });
                      }}
                      onAddBranchAtPlace={
                        !isBranchManager
                          ? (pl: PortalMapPlace) =>
                              openCreateBranchModal({
                                lat: pl.lat,
                                lng: pl.lng,
                                name: `فرع ${pl.title}`,
                                address: pl.subtitle ? `${pl.title} — ${pl.subtitle}` : pl.title,
                              })
                          : undefined
                      }
                      onLocateUser={({ lat, lng, address }) => {
                        setSelectedBranchMapId(null);
                        setBranchesSearchHighlight({
                          lat,
                          lng,
                          title: "موقعك الحالي",
                          subtitle: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                        });
                        setBranchesMapCenter({ lat, lng, zoom: 16 });
                        showToastMsg("تم تحديد موقعك الحالي على الخريطة بنجاح 📍");
                      }}
                      onLocateError={(msg) => showToastMsg(msg)}
                    />

                    {/* Quick banner when a search location or GPS position is highlighted */}
                    {branchesSearchHighlight && !isBranchManager && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "10px",
                          padding: "9px 14px",
                          marginBottom: "10px",
                          borderRadius: "12px",
                          background: "#EFF6FF",
                          border: "1px solid #BFDBFE",
                          fontSize: "12.5px",
                          color: "#1E3A8A",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <MapPin size={15} color="#1D4ED8" />
                          <span>
                            الموقع المحدد: <strong>{branchesSearchHighlight.title}</strong>
                            {branchesSearchHighlight.subtitle ? ` — ${branchesSearchHighlight.subtitle}` : ""}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <button
                            type="button"
                            onClick={() =>
                              openCreateBranchModal({
                                lat: branchesSearchHighlight.lat,
                                lng: branchesSearchHighlight.lng,
                                name:
                                  branchesSearchHighlight.title === "موقعك الحالي"
                                    ? ""
                                    : `فرع ${branchesSearchHighlight.title}`,
                                address: branchesSearchHighlight.subtitle || branchesSearchHighlight.title,
                              })
                            }
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                              padding: "6px 12px",
                              borderRadius: "9px",
                              border: "none",
                              background: "#0A2351",
                              color: "#FFC700",
                              fontSize: "12px",
                              fontWeight: 800,
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            <Plus size={13} />
                            <span>فتح فرع في هذا الموقع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBranchesSearchHighlight(null)}
                            style={{ background: "none", border: "none", cursor: "pointer", color: "#64748B", padding: "4px" }}
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Interactive Map showing all branches */}
                    <div style={{ borderRadius: "16px", overflow: "hidden", border: "1px solid #E2E8F0" }}>
                      <InteractiveMap
                        branches={branchMapMarkers}
                        showBranches
                        showRiders={false}
                        showCustomers={false}
                        selectedBranchId={selectedBranchMapId}
                        onSelectBranch={(br) => setSelectedBranchMapId(br.id)}
                        searchHighlight={branchesSearchHighlight}
                        height={320}
                        layerMode="streets"
                        centerTarget={
                          branchesMapCenter ||
                          (dashboard.branches[0]
                            ? { lat: dashboard.branches[0].lat, lng: dashboard.branches[0].lng, zoom: 12 }
                            : { lat: 33.3152, lng: 44.3661, zoom: 11 })
                        }
                      />
                    </div>
                  </div>

                  {/* Branch Cards Grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: "16px" }}>
                    {dashboard.branches.map((br) => (
                      <div
                        key={br.id}
                        style={{
                          ...cardBox,
                          display: "flex",
                          flexDirection: "column",
                          gap: "12px",
                          borderTop: `4px solid ${br.is_paused ? "#EF4444" : "#FFC700"}`,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                          <div>
                            <div style={{ fontSize: "16px", fontWeight: 900, color: "#0A1D42" }}>{br.name}</div>
                            <div style={{ fontSize: "12px", color: "#64748B", display: "flex", alignItems: "center", gap: "4px", marginTop: "3px" }}>
                              <MapPin size={13} color="#0A2351" />
                              <span>
                                {br.city_name}
                                {br.district_name ? ` — ${br.district_name}` : ""}
                              </span>
                            </div>
                          </div>
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "11.5px",
                              fontWeight: 800,
                              background: br.is_paused ? "#FEE2E2" : "#DCFCE7",
                              color: br.is_paused ? "#B91C1C" : "#15803D",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {br.is_paused ? "متوقف مؤقتاً" : "مفتوح ونشط"}
                          </span>
                        </div>

                        <div style={{ fontSize: "12.5px", color: "#475569", lineHeight: 1.6 }}>
                          {br.address_text || "لم يُحدد عنوان تفصيلي"}
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", background: "#F8FAFC", padding: "10px", borderRadius: "12px", border: "1px solid #E2E8F0" }}>
                          <div>
                            <div style={{ fontSize: "10.5px", color: "#64748B", fontWeight: 700 }}>التوصيل</div>
                            <div style={{ fontSize: "12.5px", fontWeight: 900, color: "#0A1D42" }}>{fmtIqd(br.delivery_fee_iqd)}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: "10.5px", color: "#64748B", fontWeight: 700 }}>التحضير</div>
                            <div style={{ fontSize: "12.5px", fontWeight: 900, color: "#0A1D42" }}>{br.prep_time_minutes} د</div>
                          </div>
                          <div>
                            <div style={{ fontSize: "10.5px", color: "#64748B", fontWeight: 700 }}>الطلبات</div>
                            <div style={{ fontSize: "12.5px", fontWeight: 900, color: "#0A1D42" }}>{br.orders_count}</div>
                          </div>
                        </div>

                        <div style={{ fontSize: "11.5px", color: "#64748B", direction: "ltr", textAlign: "right" }}>
                          📍 {br.lat.toFixed(5)}, {br.lng.toFixed(5)}
                        </div>

                        {/* Branch Manager Credentials Box */}
                        <div
                          style={{
                            padding: "10px 12px",
                            borderRadius: "12px",
                            background: br.manager ? "#EFF6FF" : "#FFFBEB",
                            border: `1px solid ${br.manager ? "#BFDBFE" : "#FDE68A"}`,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 900, color: br.manager ? "#1E3A8A" : "#92400E" }}>
                              <UserCheck size={14} />
                              <span>حساب دخول الفرع</span>
                            </span>
                            {br.manager && (
                              <span
                                style={{
                                  fontSize: "10.5px",
                                  fontWeight: 800,
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  background: br.manager.is_active ? "#DCFCE7" : "#FEE2E2",
                                  color: br.manager.is_active ? "#15803D" : "#B91C1C",
                                }}
                              >
                                {br.manager.is_active ? "مفعّل" : "موقوف"}
                              </span>
                            )}
                          </div>
                          {br.manager ? (
                            <div style={{ fontSize: "12px", color: "#1E293B", lineHeight: 1.6 }}>
                              <div><strong>{br.manager.full_name || "مدير الفرع"}</strong></div>
                              <div dir="ltr" style={{ textAlign: "right", color: "#475569" }}>
                                {br.manager.phone || br.manager.email}
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: "11.5px", color: "#92400E" }}>
                              لم يتم تعيين حساب دخول مخصص لهذا الفرع بعد.
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "auto", paddingTop: "6px" }}>
                          <button
                            type="button"
                            onClick={() => void handleToggleBranchPause(br)}
                            style={{
                              flex: 1,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "6px",
                              padding: "8px 12px",
                              borderRadius: "10px",
                              border: "1px solid #E2E8F0",
                              background: br.is_paused ? "#DCFCE7" : "#FEF3C7",
                              color: br.is_paused ? "#15803D" : "#92400E",
                              fontSize: "12px",
                              fontWeight: 800,
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            {br.is_paused ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                            <span>{br.is_paused ? "تشغيل الفرع" : "إيقاف مؤقت"}</span>
                          </button>
                          {!isBranchManager && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditBranchModal(br)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "8px 12px",
                                  borderRadius: "10px",
                                  border: "none",
                                  background: "#0A2351",
                                  color: "#FFC700",
                                  fontSize: "12px",
                                  fontWeight: 800,
                                  cursor: "pointer",
                                  fontFamily: "inherit",
                                }}
                              >
                                <Edit3 size={14} />
                                <span>تعديل / الحساب</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteBranch(br)}
                                title="حذف الفرع"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  padding: "8px 10px",
                                  borderRadius: "10px",
                                  border: "1px solid #FECACA",
                                  background: "#FEF2F2",
                                  color: "#B91C1C",
                                  cursor: "pointer",
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                    {dashboard.branches.length === 0 && (
                      <div style={{ ...cardBox, gridColumn: "1 / -1", textAlign: "center", padding: "36px", color: "#64748B" }}>
                        لا توجد فروع مسجّلة بعد. اضغط على «فتح فرع جديد» لإضافة أول فرع وتحديد موقعه على الخريطة.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 2: MENU & PRODUCTS ==================== */}
              {activeTab === "menu" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  {/* Categories Strip + Add Category */}
                  <div style={cardBox}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
                      <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>أقسام قائمة الطعام</h3>
                      <form onSubmit={handleAddCategory} style={{ display: "flex", gap: "8px" }}>
                        <input
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          placeholder="اسم قسم جديد (مثلاً: المشويات)"
                          style={{ ...fieldInput, width: "220px", padding: "8px 12px" }}
                        />
                        <button
                          type="submit"
                          disabled={savingAction}
                          style={{
                            padding: "8px 14px",
                            borderRadius: "10px",
                            border: "none",
                            background: "#0A2351",
                            color: "#FFC700",
                            fontWeight: 800,
                            fontSize: "12.5px",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          + إضافة قسم
                        </button>
                      </form>
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryId("all")}
                        style={{
                          padding: "7px 14px",
                          borderRadius: "999px",
                          border: selectedCategoryId === "all" ? "1.5px solid #0A2351" : "1px solid #CBD5E1",
                          background: selectedCategoryId === "all" ? "#0A2351" : "#F8FAFC",
                          color: selectedCategoryId === "all" ? "#FFC700" : "#334155",
                          fontSize: "12.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        الكل ({dashboard.products.length})
                      </button>
                      {dashboard.categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategoryId(cat.id)}
                          style={{
                            padding: "7px 14px",
                            borderRadius: "999px",
                            border: selectedCategoryId === cat.id ? "1.5px solid #0A2351" : "1px solid #CBD5E1",
                            background: selectedCategoryId === cat.id ? "#0A2351" : "#F8FAFC",
                            color: selectedCategoryId === cat.id ? "#FFC700" : "#334155",
                            fontSize: "12.5px",
                            fontWeight: 800,
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          {cat.name_ar} ({cat.products_count})
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Products Table */}
                  <div style={cardBox}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                      <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>
                        المنتجات والوجبات ({filteredProducts.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            name_ar: "",
                            name_en: "",
                            description_ar: "",
                            base_price_iqd: 0,
                            sale_price_iqd: null,
                            is_available: true,
                            category_id:
                              selectedCategoryId !== "all"
                                ? selectedCategoryId
                                : dashboard.categories[0]?.id || "",
                            image_url: "",
                          })
                        }
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "9px 16px",
                          borderRadius: "11px",
                          border: "none",
                          background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                          color: "#FFC700",
                          fontWeight: 800,
                          fontSize: "13px",
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        <Plus size={16} />
                        <span>إضافة وجبة / منتج</span>
                      </button>
                    </div>

                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr>
                            <th style={thCss}>الصورة</th>
                            <th style={thCss}>اسم الوجبة</th>
                            <th style={thCss}>القسم</th>
                            <th style={thCss}>السعر</th>
                            <th style={thCss}>الحالة</th>
                            <th style={thCss}>الإجراءات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((p) => (
                            <tr key={p.id}>
                              <td style={tdCss}>
                                <div
                                  style={{
                                    width: "48px",
                                    height: "48px",
                                    borderRadius: "11px",
                                    background: "#F1F5F9",
                                    overflow: "hidden",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  {p.image_url ? (
                                    <img src={p.image_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                  ) : (
                                    <UtensilsCrossed size={18} color="#94A3B8" />
                                  )}
                                </div>
                              </td>
                              <td style={tdCss}>
                                <div style={{ fontWeight: 800, color: "#0F172A" }}>{p.name_ar}</div>
                                {p.description_ar && (
                                  <div style={{ fontSize: "11.5px", color: "#64748B", maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {p.description_ar}
                                  </div>
                                )}
                              </td>
                              <td style={tdCss}>{p.category_name_ar}</td>
                              <td style={tdCss}>
                                <div style={{ fontWeight: 900, color: "#0A2351" }}>
                                  {fmtIqd(p.sale_price_iqd ?? p.base_price_iqd)}
                                </div>
                                {p.sale_price_iqd && p.sale_price_iqd < p.base_price_iqd && (
                                  <div style={{ fontSize: "11px", color: "#94A3B8", textDecoration: "line-through" }}>
                                    {fmtIqd(p.base_price_iqd)}
                                  </div>
                                )}
                              </td>
                              <td style={tdCss}>
                                <span
                                  style={{
                                    padding: "3px 10px",
                                    borderRadius: "999px",
                                    fontSize: "11.5px",
                                    fontWeight: 800,
                                    background: p.is_available ? "#DCFCE7" : "#F1F5F9",
                                    color: p.is_available ? "#15803D" : "#64748B",
                                  }}
                                >
                                  {p.is_available ? "متوفر" : "غير متوفر"}
                                </span>
                              </td>
                              <td style={tdCss}>
                                <FloatingActionsMenu
                                  items={[
                                    {
                                      key: "edit",
                                      label: "تعديل",
                                      icon: <Edit3 size={14} color="#2563EB" />,
                                      onClick: () => setEditingProduct({ ...p }),
                                    },
                                    {
                                      key: "toggle",
                                      label: p.is_available ? "إيقاف" : "تفعيل",
                                      icon: p.is_available ? <PauseCircle size={14} /> : <PlayCircle size={14} />,
                                      color: p.is_available ? "#D97706" : "#059669",
                                      onClick: () => void handleToggleProduct(p),
                                    },
                                    {
                                      key: "delete",
                                      label: "حذف",
                                      icon: <Trash2 size={14} />,
                                      danger: true,
                                      onClick: () => void handleDeleteProduct(p),
                                    },
                                  ]}
                                />
                              </td>
                            </tr>
                          ))}
                          {filteredProducts.length === 0 && (
                            <tr>
                              <td colSpan={6} style={{ ...tdCss, textAlign: "center", padding: "36px", color: "#64748B" }}>
                                لا توجد وجبات مضافة بعد. اضغط على «إضافة وجبة / منتج» للبدء!
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== TAB 3: RESTAURANT SLIDESHOW ADS ==================== */}
              {activeTab === "slides" && (
                <div style={cardBox}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                    <div>
                      <h3 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 900 }}>
                        إعلانات السلايد شو الخاصة بالمطعم ({dashboard.slides.length})
                      </h3>
                      <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B" }}>
                        تظهر هذه الإعلانات في أعلى صفحة مطعمك داخل تطبيق جيبلي لجذب العملاء لعروضك اليومية.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingSlide({
                          id: `rslide_${Date.now()}`,
                          titleAr: "",
                          subtitleAr: "",
                          badgeAr: "عرض خاص",
                          imageUrl: "",
                          accentColor: "#FFC700",
                          active: true,
                          order: dashboard.slides.length + 1,
                        })
                      }
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "9px 16px",
                        borderRadius: "11px",
                        border: "none",
                        background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                        color: "#FFC700",
                        fontWeight: 800,
                        fontSize: "13px",
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      <Plus size={16} />
                      <span>إضافة إعلان سلايد شو</span>
                    </button>
                  </div>

                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr>
                          <th style={thCss}>الصورة</th>
                          <th style={thCss}>العنوان والوصف</th>
                          <th style={thCss}>الشارة</th>
                          <th style={thCss}>الترتيب</th>
                          <th style={thCss}>الحالة</th>
                          <th style={thCss}>الإجراءات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.slides.map((s) => (
                          <tr key={s.id}>
                            <td style={tdCss}>
                              <div
                                style={{
                                  width: "76px",
                                  height: "46px",
                                  borderRadius: "10px",
                                  background: "#0A2351",
                                  overflow: "hidden",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                }}
                              >
                                {s.imageUrl ? (
                                  <img src={s.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                ) : (
                                  <ImageIcon size={18} color="#FFC700" />
                                )}
                              </div>
                            </td>
                            <td style={tdCss}>
                              <div style={{ fontWeight: 800 }}>{s.titleAr}</div>
                              <div style={{ fontSize: "11.5px", color: "#64748B" }}>{s.subtitleAr}</div>
                            </td>
                            <td style={tdCss}>
                              <span
                                style={{
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  background: s.accentColor || "#FFC700",
                                  color: "#0A1D42",
                                  fontSize: "11px",
                                  fontWeight: 900,
                                }}
                              >
                                {s.badgeAr || "عرض"}
                              </span>
                            </td>
                            <td style={tdCss}>{s.order}</td>
                            <td style={tdCss}>
                              <span
                                style={{
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  fontSize: "11.5px",
                                  fontWeight: 800,
                                  background: s.active ? "#DCFCE7" : "#F1F5F9",
                                  color: s.active ? "#15803D" : "#64748B",
                                }}
                              >
                                {s.active ? "مفعّل" : "متوقف"}
                              </span>
                            </td>
                            <td style={tdCss}>
                              <FloatingActionsMenu
                                items={[
                                  {
                                    key: "view",
                                    label: "عرض",
                                    icon: <Eye size={14} color="#0A2351" />,
                                    onClick: () => setPreviewSlide(s),
                                  },
                                  {
                                    key: "edit",
                                    label: "تعديل",
                                    icon: <Edit3 size={14} color="#2563EB" />,
                                    onClick: () => setEditingSlide({ ...s }),
                                  },
                                  {
                                    key: "toggle",
                                    label: s.active ? "إيقاف" : "تفعيل",
                                    icon: s.active ? <PauseCircle size={14} /> : <PlayCircle size={14} />,
                                    color: s.active ? "#D97706" : "#059669",
                                    onClick: () =>
                                      void persistSlides(
                                        dashboard.slides.map((x) => (x.id === s.id ? { ...x, active: !x.active } : x))
                                      ),
                                  },
                                  {
                                    key: "delete",
                                    label: "حذف",
                                    icon: <Trash2 size={14} />,
                                    danger: true,
                                    onClick: () =>
                                      void persistSlides(dashboard.slides.filter((x) => x.id !== s.id)),
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                        ))}
                        {dashboard.slides.length === 0 && (
                          <tr>
                            <td colSpan={6} style={{ ...tdCss, textAlign: "center", padding: "36px", color: "#64748B" }}>
                              لا توجد إعلانات سلايد شو مضافة لمطعمك حالياً.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ==================== TAB 4: ORDERS ==================== */}
              {activeTab === "orders" && (
                <div style={cardBox}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                      {isBranchManager && assignedBranch
                        ? `طلبات ${assignedBranch.name} (${dashboard.recent_orders.length})`
                        : `الطلبات الواردة للمطعم (${dashboard.recent_orders.length})`}
                    </h3>
                    {!isBranchManager && dashboard.branches.length > 1 && (
                      <select
                        value={selectedBranchFilterId}
                        onChange={(e) => {
                          const bid = e.target.value;
                          setSelectedBranchFilterId(bid);
                          if (auth?.access) {
                            void loadDashboard(auth.access, dashboard.store.id, bid);
                          }
                        }}
                        style={{ ...fieldInput, width: "220px", padding: "8px 12px" }}
                      >
                        <option value="all">جميع الفروع ({dashboard.branches.length})</option>
                        {dashboard.branches.map((br) => (
                          <option key={br.id} value={br.id}>
                            {br.name} ({br.orders_count})
                          </option>
                        ))}
                      </select>
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span
                        style={{
                          padding: "5px 10px",
                          borderRadius: "999px",
                          fontSize: "11.5px",
                          fontWeight: 800,
                          background: portalConnection === "online" ? "#DCFCE7" : "#FEF3C7",
                          color: portalConnection === "online" ? "#15803D" : "#B45309",
                        }}
                      >
                        {portalConnection === "online" ? "● متصل مباشر" : "⟳ جارٍ إعادة الاتصال..."}
                      </span>
                      <button
                        type="button"
                        disabled={!dashboard.branches.length}
                        onClick={openWorkingHoursModal}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "999px",
                          border: "1px solid #CBD5E1",
                          background: branchHours.find((h) => h.day_of_week === (new Date().getDay() + 6) % 7)?.is_closed ? "#FEE2E2" : "#ECFDF5",
                          color: branchHours.find((h) => h.day_of_week === (new Date().getDay() + 6) % 7)?.is_closed ? "#B91C1C" : "#047857",
                          fontSize: "11.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        {(() => {
                          const today = branchHours.find((h) => h.day_of_week === (new Date().getDay() + 6) % 7);
                          if (today?.is_closed) return "🕒 ساعات العمل: مغلق اليوم (تعديل)";
                          if (today) return `🕒 ساعات العمل: ${today.open_time.slice(0, 5)} - ${today.close_time.slice(0, 5)}`;
                          return "🕒 إدارة ساعات العمل (7 أيام)";
                        })()}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          if (next) playMerchantOrderAlertSound();
                        }}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "999px",
                          border: "1px solid #CBD5E1",
                          background: soundEnabled ? "#0A2351" : "#F8FAFC",
                          color: soundEnabled ? "#FFC700" : "#475569",
                          fontSize: "11.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        {soundEnabled ? "🔊 التنبيه الصوتي مفعّل" : "🔇 التنبيه الصوتي صامت"}
                      </button>
                    </div>
                  </div>
                  {pendingMerchantOrdersCount > 0 && (
                    <div
                      role="alert"
                      style={{
                        marginBottom: "12px",
                        padding: "12px 14px",
                        borderRadius: "12px",
                        background: "#FEF2F2",
                        border: "2px solid #DC2626",
                        color: "#991B1B",
                        fontWeight: 900,
                        fontSize: "13px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                      }}
                    >
                      <span>🔔 لديك {pendingMerchantOrdersCount} طلب جديد بانتظار القبول أو الرفض قبل انتهاء المهلة!</span>
                      <button
                        type="button"
                        onClick={() => playMerchantOrderAlertSound()}
                        style={{
                          padding: "4px 10px",
                          borderRadius: "8px",
                          border: "none",
                          background: "#DC2626",
                          color: "#fff",
                          fontSize: "11.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        اختبار الصوت
                      </button>
                    </div>
                  )}
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr>
                          <th style={thCss}>رقم الطلب</th>
                          {!isBranchManager && <th style={thCss}>الفرع</th>}
                          <th style={thCss}>العميل</th>
                          <th style={thCss}>الأصناف</th>
                          <th style={thCss}>الإجمالي</th>
                          <th style={thCss}>الحالة</th>
                          <th style={thCss}>تحديث سريع</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recent_orders.map((o) => {
                          const st = ORDER_STATUS_AR[o.status] || { label: o.status, bg: "#F1F5F9", color: "#334155" };
                          return (
                            <tr key={o.id}>
                              <td style={{ ...tdCss, fontWeight: 900 }}>#{o.order_number}</td>
                              {!isBranchManager && (
                                <td style={tdCss}>
                                  <span style={{ padding: "3px 9px", borderRadius: "8px", background: "#EFF6FF", color: "#1E3A8A", fontSize: "11.5px", fontWeight: 800 }}>
                                    {o.branch_name || "الفرع الرئيسي"}
                                  </span>
                                </td>
                              )}
                              <td style={tdCss}>
                                <div style={{ fontWeight: 700 }}>{o.customer_name}</div>
                                {o.customer_phone && <div style={{ fontSize: "11.5px", color: "#64748B" }} dir="ltr">{o.customer_phone}</div>}
                              </td>
                              <td style={tdCss}>{o.items_count} صنف</td>
                              <td style={{ ...tdCss, fontWeight: 900, color: "#0A2351" }}>{fmtIqd(o.total_iqd)}</td>
                              <td style={tdCss}>
                                <span style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 800, background: st.bg, color: st.color }}>
                                  {st.label}
                                </span>
                              </td>
                              <td style={tdCss}>
                                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                  {o.status === "PENDING_MERCHANT" && (
                                    <>
                                      <select
                                        value={prepMinutes}
                                        onChange={(e) => setPrepMinutes(Number(e.target.value))}
                                        aria-label="وقت التحضير بالدقائق"
                                        style={{ padding: "4px 6px", borderRadius: "8px", border: "1px solid #CBD5E1", fontSize: "11px", fontWeight: 700, fontFamily: "inherit" }}
                                      >
                                        <option value={15}>15 د</option>
                                        <option value={20}>20 د</option>
                                        <option value={30}>30 د</option>
                                        <option value={45}>45 د</option>
                                        <option value={60}>60 د</option>
                                      </select>
                                      <button
                                        type="button"
                                        disabled={busyOrderId === o.id}
                                        onClick={() => void handleOrderStatus(o.id, "MERCHANT_ACCEPTED", { prep_time_minutes: prepMinutes })}
                                        style={{ padding: "5px 10px", borderRadius: "8px", border: "none", background: "#16A34A", color: "#fff", fontSize: "11.5px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit", opacity: busyOrderId === o.id ? 0.6 : 1 }}
                                      >
                                        قبول ({prepMinutes} د)
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyOrderId === o.id}
                                        onClick={() => void handleOrderStatus(o.id, "CANCELLED")}
                                        style={{ padding: "5px 10px", borderRadius: "8px", border: "none", background: "#DC2626", color: "#fff", fontSize: "11.5px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit", opacity: busyOrderId === o.id ? 0.6 : 1 }}
                                      >
                                        رفض بسبب
                                      </button>
                                    </>
                                  )}
                                  {(o.status === "MERCHANT_ACCEPTED" || o.status === "PENDING_MERCHANT") && (
                                    <button type="button" onClick={() => void handleOrderStatus(o.id, "PREPARING")} style={{ padding: "5px 10px", borderRadius: "8px", border: "none", background: "#2563EB", color: "#fff", fontSize: "11.5px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
                                      قيد التحضير
                                    </button>
                                  )}
                                  {o.status === "PREPARING" && (
                                    <button type="button" onClick={() => void handleOrderStatus(o.id, "READY_FOR_PICKUP")} style={{ padding: "5px 10px", borderRadius: "8px", border: "none", background: "#0A2351", color: "#FFC700", fontSize: "11.5px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
                                      جاهز للمندوب
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {dashboard.recent_orders.length === 0 && (
                          <tr>
                            <td colSpan={6} style={{ ...tdCss, textAlign: "center", padding: "36px", color: "#64748B" }}>
                              لا توجد طلبات واردة حالياً.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ==================== TAB 5: STORE SETTINGS ==================== */}
              {activeTab === "settings" && (
                <form onSubmit={handleSaveStoreSettings} style={{ ...cardBox, maxWidth: "760px" }}>
                  <h3 style={{ margin: "0 0 16px", fontSize: "16px", fontWeight: 900 }}>
                    ملف وإعدادات المطعم (متصل مباشرةً بلوحة الإدارة)
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>اسم المطعم (بالعربية)</label>
                      <input style={fieldInput} value={storeForm.name_ar} onChange={(e) => setStoreForm({ ...storeForm, name_ar: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>اسم المطعم (بالإنجليزية)</label>
                      <input style={fieldInput} dir="ltr" value={storeForm.name_en} onChange={(e) => setStoreForm({ ...storeForm, name_en: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ marginBottom: "14px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>وصف المطعم وتخصصه</label>
                    <textarea rows={3} style={fieldInput} value={storeForm.description_ar} onChange={(e) => setStoreForm({ ...storeForm, description_ar: e.target.value })} />
                  </div>
                  <div style={{ marginBottom: "14px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>رقم هاتف المطعم</label>
                    <input style={fieldInput} dir="ltr" value={storeForm.phone} onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "18px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>شعار المطعم (Logo)</label>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <input style={fieldInput} dir="ltr" value={storeForm.logo_url} onChange={(e) => setStoreForm({ ...storeForm, logo_url: e.target.value })} placeholder="رابط أو ارفع صورة" />
                        <button type="button" onClick={() => triggerUpload("logo")} disabled={uploadingImage} style={{ padding: "0 12px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", cursor: "pointer" }}>
                          <Upload size={16} />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "6px" }}>صورة الغلاف (Cover)</label>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <input style={fieldInput} dir="ltr" value={storeForm.cover_url} onChange={(e) => setStoreForm({ ...storeForm, cover_url: e.target.value })} placeholder="رابط أو ارفع صورة" />
                        <button type="button" onClick={() => triggerUpload("cover")} disabled={uploadingImage} style={{ padding: "0 12px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", cursor: "pointer" }}>
                          <Upload size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingAction}
                    style={{
                      padding: "11px 24px",
                      borderRadius: "12px",
                      border: "none",
                      background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                      color: "#FFC700",
                      fontSize: "14px",
                      fontWeight: 900,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {savingAction ? "جاري الحفظ..." : "حفظ إعدادات المطعم"}
                  </button>
                </form>
              )}
            </>
          ) : null}
        </div>
      </main>

      {/* ==================== MODAL: ADD / EDIT PRODUCT ==================== */}
      {editingProduct && dashboard && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <form onSubmit={handleSaveProduct} style={{ width: "100%", maxWidth: "520px", background: "#fff", borderRadius: "20px", padding: "22px", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                {editingProduct.id ? "تعديل الوجبة / المنتج" : "إضافة وجبة / منتج جديد"}
              </h4>
              <button type="button" onClick={() => setEditingProduct(null)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>اسم الوجبة (بالعربية) *</label>
                <input required style={fieldInput} value={editingProduct.name_ar || ""} onChange={(e) => setEditingProduct({ ...editingProduct, name_ar: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>القسم</label>
                  <select style={fieldInput} value={editingProduct.category_id || ""} onChange={(e) => setEditingProduct({ ...editingProduct, category_id: e.target.value })}>
                    {dashboard.categories.length === 0 && <option value="">القائمة الرئيسية (تلقائي)</option>}
                    {dashboard.categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name_ar}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>السعر الأساسي (د.ع) *</label>
                  <input type="number" required min={0} style={fieldInput} value={editingProduct.base_price_iqd ?? 0} onChange={(e) => setEditingProduct({ ...editingProduct, base_price_iqd: Number(e.target.value) || 0 })} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>سعر الخصم (اختياري)</label>
                  <input type="number" min={0} style={fieldInput} value={editingProduct.sale_price_iqd ?? ""} onChange={(e) => setEditingProduct({ ...editingProduct, sale_price_iqd: e.target.value ? Number(e.target.value) : null })} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>صورة الوجبة</label>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <input style={fieldInput} dir="ltr" value={editingProduct.image_url || ""} onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })} placeholder="رابط أو ارفع" />
                    <button type="button" onClick={() => triggerUpload("product")} disabled={uploadingImage} style={{ padding: "0 12px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", cursor: "pointer" }}>
                      <Upload size={16} />
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>الوصف والمكونات</label>
                <textarea rows={2} style={fieldInput} value={editingProduct.description_ar || ""} onChange={(e) => setEditingProduct({ ...editingProduct, description_ar: e.target.value })} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" onClick={() => setEditingProduct(null)} style={{ padding: "9px 16px", borderRadius: "10px", border: "1px solid #CBD5E1", background: "#fff", cursor: "pointer", fontFamily: "inherit" }}>
                  إلغاء
                </button>
                <button type="submit" disabled={savingAction} style={{ padding: "9px 20px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", fontWeight: 900, cursor: "pointer", fontFamily: "inherit" }}>
                  {savingAction ? "جاري الحفظ..." : "حفظ الوجبة"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: ADD / EDIT SLIDE ==================== */}
      {editingSlide && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
          <form onSubmit={handleSaveSlide} style={{ width: "100%", maxWidth: "500px", background: "#fff", borderRadius: "20px", padding: "22px", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>تعديل / إضافة إعلان سلايد شو</h4>
              <button type="button" onClick={() => setEditingSlide(null)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>عنوان الإعلان *</label>
                <input required style={fieldInput} value={editingSlide.titleAr} onChange={(e) => setEditingSlide({ ...editingSlide, titleAr: e.target.value })} placeholder="مثال: خصم 30% على وجبات العائلة" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>الوصف المختصر</label>
                <input style={fieldInput} value={editingSlide.subtitleAr} onChange={(e) => setEditingSlide({ ...editingSlide, subtitleAr: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>الشارة (Badge)</label>
                  <input style={fieldInput} value={editingSlide.badgeAr} onChange={(e) => setEditingSlide({ ...editingSlide, badgeAr: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>اللون المميز</label>
                  <input type="color" style={{ ...fieldInput, height: "40px", padding: "3px" }} value={editingSlide.accentColor} onChange={(e) => setEditingSlide({ ...editingSlide, accentColor: e.target.value })} />
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>صورة الإعلان</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input style={fieldInput} dir="ltr" value={editingSlide.imageUrl} onChange={(e) => setEditingSlide({ ...editingSlide, imageUrl: e.target.value })} placeholder="ارفع صورة أو الصق رابطاً" />
                  <button type="button" onClick={() => triggerUpload("slide")} disabled={uploadingImage} style={{ padding: "0 14px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", cursor: "pointer" }}>
                    <Upload size={16} />
                  </button>
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" onClick={() => setEditingSlide(null)} style={{ padding: "9px 16px", borderRadius: "10px", border: "1px solid #CBD5E1", background: "#fff", cursor: "pointer", fontFamily: "inherit" }}>
                  إلغاء
                </button>
                <button type="submit" disabled={savingAction} style={{ padding: "9px 20px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", fontWeight: 900, cursor: "pointer", fontFamily: "inherit" }}>
                  {savingAction ? "جاري الحفظ..." : "حفظ الإعلان"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: CREATE / EDIT BRANCH + MAP + LOGIN ==================== */}
      {editingBranch && dashboard && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.65)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
          onClick={() => setEditingBranch(null)}
        >
          <form
            onSubmit={handleSaveBranch}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "680px",
              maxHeight: "92vh",
              overflowY: "auto",
              background: "#fff",
              borderRadius: "22px",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#0A1D42" }}>
                  {editingBranch.id ? `تعديل الفرع: ${editingBranch.name}` : `فتح فرع جديد لـ ${dashboard.store.name_ar}`}
                </h3>
                <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                  سيرتبط الفرع تلقائياً بنفس المنيو والوجبات والأسعار ويظهر للعملاء حسب موقعه على الخريطة
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                style={{ background: "#F1F5F9", border: "none", borderRadius: "10px", width: "34px", height: "34px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>اسم الفرع *</label>
                <input
                  required
                  style={fieldInput}
                  value={editingBranch.name}
                  onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                  placeholder="مثلاً: فرع حي الجامعة"
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>المحافظة / المدينة *</label>
                <select
                  required
                  style={fieldInput}
                  value={editingBranch.city_id}
                  onChange={(e) =>
                    setEditingBranch({ ...editingBranch, city_id: e.target.value })
                  }
                >
                  {dashboard.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_ar}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>المنطقة / الحي</label>
                <input
                  type="text"
                  style={fieldInput}
                  value={editingBranch.district_name}
                  onChange={(e) => setEditingBranch({ ...editingBranch, district_name: e.target.value })}
                  placeholder="مثلاً: حي الجامعة، السيدية، المنصور..."
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>العنوان التفصيلي *</label>
                <input
                  required
                  style={fieldInput}
                  value={editingBranch.address_text}
                  onChange={(e) => setEditingBranch({ ...editingBranch, address_text: e.target.value })}
                  placeholder="مثلاً: شارع الربيع — قرب ساحة اللقاء"
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px", marginTop: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>أجرة التوصيل (د.ع)</label>
                <input
                  type="number"
                  min={0}
                  style={fieldInput}
                  value={editingBranch.delivery_fee_iqd}
                  onChange={(e) => setEditingBranch({ ...editingBranch, delivery_fee_iqd: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>الحد الأدنى للطلب (د.ع)</label>
                <input
                  type="number"
                  min={0}
                  style={fieldInput}
                  value={editingBranch.min_order_iqd}
                  onChange={(e) => setEditingBranch({ ...editingBranch, min_order_iqd: Number(e.target.value) })}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "5px" }}>وقت التحضير (دقيقة)</label>
                <input
                  type="number"
                  min={5}
                  style={fieldInput}
                  value={editingBranch.prep_time_minutes}
                  onChange={(e) => setEditingBranch({ ...editingBranch, prep_time_minutes: Number(e.target.value) })}
                />
              </div>
            </div>

            {/* Quick Google Maps Link Field */}
            <div style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "14px", background: "#F8FAFC", border: "1.5px solid #E2E8F0" }}>
              <label
                htmlFor="rp-branch-map-link"
                style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 900, color: "#0A1D42", marginBottom: "6px" }}
              >
                <Link2 size={15} color="#1D4ED8" />
                <span>رابط خريطة الموقع (Google Maps) — اختياري لتحديد الموقع بسرعة</span>
              </label>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <input
                  id="rp-branch-map-link"
                  type="text"
                  dir="ltr"
                  style={{ ...fieldInput, flex: "1 1 240px", background: "#FFFFFF" }}
                  value={branchMapLink}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBranchMapLink(val);
                    setBranchMapLinkMsg(null);
                    const direct = extractCoordsFromMapLink(val);
                    if (direct) {
                      setEditingBranch((prev) => (prev ? { ...prev, lat: direct.lat, lng: direct.lng } : prev));
                      setBranchMapLinkMsg({
                        ok: true,
                        text: `تم استخراج الموقع وتحديده على الخريطة تلقائياً (${direct.lat.toFixed(5)}, ${direct.lng.toFixed(5)})`,
                      });
                    }
                  }}
                  placeholder="https://maps.app.goo.gl/... أو https://maps.google.com/?q=33.315,44.366"
                />
                <button
                  type="button"
                  disabled={resolvingMapLink}
                  onClick={() => void handleResolveBranchMapLink()}
                  style={{
                    padding: "0 16px",
                    height: "42px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                    color: "#FFC700",
                    fontSize: "12.5px",
                    fontWeight: 800,
                    cursor: resolvingMapLink ? "wait" : "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  {resolvingMapLink ? "جارٍ الاستخراج..." : "استخراج الموقع"}
                </button>
              </div>
              {branchMapLinkMsg && (
                <div
                  style={{
                    marginTop: "6px",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    color: branchMapLinkMsg.ok ? "#15803D" : "#B91C1C",
                  }}
                >
                  {branchMapLinkMsg.ok ? "✓ " : "⚠ "}
                  {branchMapLinkMsg.text}
                </div>
              )}
            </div>

            {/* Interactive Map Location Picker */}
            <div style={{ marginTop: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <label style={{ fontSize: "12.5px", fontWeight: 900, color: "#0A1D42", display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <MapPin size={15} color="#D97706" />
                  <span>تحديد موقع الفرع على الخريطة (ابحث أو حدد موقعك الحالي أو انقر على الخريطة)</span>
                </label>
                <span dir="ltr" style={{ fontSize: "11.5px", color: "#64748B", fontWeight: 700 }}>
                  {editingBranch.lat.toFixed(6)}, {editingBranch.lng.toFixed(6)}
                </span>
              </div>
              <PortalMapControls
                compact
                branches={branchMapMarkers}
                placeholder="ابحث عن المنطقة أو الشارع لتحديد موقع الفرع..."
                onSelectBranch={(br) =>
                  setEditingBranch((prev) => (prev ? { ...prev, lat: br.lat, lng: br.lng } : prev))
                }
                onSelectPlace={(pl) =>
                  setEditingBranch((prev) =>
                    prev
                      ? {
                          ...prev,
                          lat: pl.lat,
                          lng: pl.lng,
                          address_text: prev.address_text.trim()
                            ? prev.address_text
                            : pl.subtitle
                              ? `${pl.title} — ${pl.subtitle}`
                              : pl.title,
                        }
                      : prev
                  )
                }
                onLocateUser={({ lat, lng, address }) => {
                  setEditingBranch((prev) =>
                    prev
                      ? {
                          ...prev,
                          lat,
                          lng,
                          address_text: prev.address_text.trim() ? prev.address_text : address || prev.address_text,
                        }
                      : prev
                  );
                  showToastMsg("تم تحديد موقعك الحالي كإحداثيات للفرع 📍");
                }}
                onLocateError={(msg) => showToastMsg(msg)}
              />
              <div style={{ borderRadius: "14px", overflow: "hidden", border: "1.5px solid #CBD5E1" }}>
                <InteractiveMap
                  branches={branchMapMarkers}
                  showBranches
                  showRiders={false}
                  showCustomers={false}
                  pickMode
                  draftCoords={{ lat: editingBranch.lat, lng: editingBranch.lng }}
                  onPickLocation={(lat, lng) =>
                    setEditingBranch((prev) => (prev ? { ...prev, lat, lng } : prev))
                  }
                  centerTarget={{ lat: editingBranch.lat, lng: editingBranch.lng, zoom: 15 }}
                  height={230}
                  layerMode="streets"
                />
              </div>
            </div>

            {/* Branch Manager Login Account Section */}
            <div
              style={{
                marginTop: "16px",
                padding: "14px 16px",
                borderRadius: "14px",
                background: "#F8FAFC",
                border: "1.5px solid #CBD5E1",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                  <KeyRound size={16} color="#0A2351" />
                  <span>حساب دخول الفرع (اسم المستخدم وكلمة المرور)</span>
                </div>
                {editingBranch.has_existing_manager && (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={editingBranch.manager_active}
                      onChange={(e) => setEditingBranch({ ...editingBranch, manager_active: e.target.checked })}
                    />
                    <span>الحساب مفعّل</span>
                  </label>
                )}
              </div>
              <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#64748B", lineHeight: 1.6 }}>
                أضف رقم هاتف (مثل 078...) أو بريد إلكتروني وكلمة مرور ليتمكن مدير/كاشير هذا الفرع من تسجيل الدخول وإدارة طلبات فرعه فقط.
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "4px" }}>اسم مدير / كاشير الفرع</label>
                  <input
                    style={fieldInput}
                    value={editingBranch.manager_name}
                    onChange={(e) => setEditingBranch({ ...editingBranch, manager_name: e.target.value })}
                    placeholder="مثلاً: مدير فرع حي الجامعة"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "4px" }}>رقم الهاتف أو البريد (اسم المستخدم)</label>
                  <input
                    dir="ltr"
                    style={fieldInput}
                    value={editingBranch.manager_identifier}
                    onChange={(e) => setEditingBranch({ ...editingBranch, manager_identifier: e.target.value })}
                    placeholder="07800000000"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, marginBottom: "4px" }}>
                    {editingBranch.has_existing_manager ? "كلمة مرور جديدة (اتركها فارغة للإبقاء)" : "كلمة المرور (6 أحرف فأكثر)"}
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      type={showBranchMgrPass ? "text" : "password"}
                      dir="ltr"
                      style={{ ...fieldInput, paddingLeft: "38px" }}
                      value={editingBranch.manager_password}
                      onChange={(e) => setEditingBranch({ ...editingBranch, manager_password: e.target.value })}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowBranchMgrPass((p) => !p)}
                      style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#64748B" }}
                    >
                      {showBranchMgrPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "18px" }}>
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                style={{ padding: "10px 18px", borderRadius: "10px", border: "1px solid #CBD5E1", background: "#fff", cursor: "pointer", fontFamily: "inherit", fontWeight: 700 }}
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingAction}
                style={{
                  padding: "10px 22px",
                  borderRadius: "10px",
                  border: "none",
                  background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                  color: "#FFC700",
                  fontWeight: 900,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {savingAction ? "جاري الحفظ..." : editingBranch.id ? "حفظ تعديلات الفرع" : "فتح الفرع وربطه بالمنيو"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: PREVIEW SLIDE ==================== */}
      {previewSlide && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={() => setPreviewSlide(null)}>
          <div style={{ width: "100%", maxWidth: "460px", background: "#fff", borderRadius: "20px", padding: "18px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <strong style={{ fontSize: "14px" }}>معاينة إعلان السلايد شو</strong>
              <button type="button" onClick={() => setPreviewSlide(null)} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div
              style={{
                height: "170px",
                borderRadius: "16px",
                padding: "18px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                color: "#fff",
                background: previewSlide.imageUrl
                  ? `linear-gradient(to left, rgba(10,29,66,0.88), rgba(10,29,66,0.3)), url(${previewSlide.imageUrl}) center/cover`
                  : "linear-gradient(135deg, #0A2351, #1E3A8A)",
              }}
            >
              {previewSlide.badgeAr && (
                <span style={{ alignSelf: "flex-start", padding: "3px 10px", borderRadius: "999px", background: previewSlide.accentColor || "#FFC700", color: "#0A1D42", fontSize: "11px", fontWeight: 900, marginBottom: "8px" }}>
                  {previewSlide.badgeAr}
                </span>
              )}
              <div style={{ fontSize: "18px", fontWeight: 900 }}>{previewSlide.titleAr}</div>
              <div style={{ fontSize: "12.5px", color: "#E2E8F0", marginTop: "4px" }}>{previewSlide.subtitleAr}</div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: 7-DAY WORKING HOURS ==================== */}
      {hoursModalOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
          onClick={() => setHoursModalOpen(false)}
        >
          <div
            style={{ width: "100%", maxWidth: "560px", maxHeight: "90vh", overflowY: "auto", background: "#fff", borderRadius: "20px", padding: "20px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, color: "#0A2351" }}>🕒 إدارة ساعات عمل الفرع</h3>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748B" }}>
                  يُرفض أي طلب جديد خادمياً خارج أوقات الفتح والإغلاق المحددة لكل يوم.
                </p>
              </div>
              <button type="button" onClick={() => setHoursModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {[
                { day: 5, label: "السبت" },
                { day: 6, label: "الأحد" },
                { day: 0, label: "الإثنين" },
                { day: 1, label: "الثلاثاء" },
                { day: 2, label: "الأربعاء" },
                { day: 3, label: "الخميس" },
                { day: 4, label: "الجمعة" },
              ].map(({ day, label }) => {
                const row = hoursDraft[day] || { open_time: "09:00", close_time: "23:59", is_closed: false };
                return (
                  <div
                    key={day}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "82px 1fr 1fr auto auto",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 12px",
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      background: row.is_closed ? "#FEF2F2" : "#F8FAFC",
                    }}
                  >
                    <strong style={{ fontSize: "13px", color: "#0A2351" }}>{label}</strong>
                    <input
                      type="time"
                      disabled={row.is_closed || savingHourDay === day}
                      value={row.open_time}
                      onChange={(e) =>
                        setHoursDraft((prev) => ({
                          ...prev,
                          [day]: { ...row, open_time: e.target.value },
                        }))
                      }
                      style={{ padding: "6px 8px", borderRadius: "8px", border: "1px solid #CBD5E1", fontFamily: "inherit" }}
                    />
                    <input
                      type="time"
                      disabled={row.is_closed || savingHourDay === day}
                      value={row.close_time}
                      onChange={(e) =>
                        setHoursDraft((prev) => ({
                          ...prev,
                          [day]: { ...row, close_time: e.target.value },
                        }))
                      }
                      style={{ padding: "6px 8px", borderRadius: "8px", border: "1px solid #CBD5E1", fontFamily: "inherit" }}
                    />
                    <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={row.is_closed}
                        onChange={(e) =>
                          setHoursDraft((prev) => ({
                            ...prev,
                            [day]: { ...row, is_closed: e.target.checked },
                          }))
                        }
                      />
                      مغلق
                    </label>
                    <button
                      type="button"
                      disabled={savingHourDay === day}
                      onClick={() => void saveBranchHourDay(day)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "8px",
                        border: "none",
                        background: "#0A2351",
                        color: "#FFC700",
                        fontSize: "12px",
                        fontWeight: 800,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      {savingHourDay === day ? "..." : "حفظ"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
