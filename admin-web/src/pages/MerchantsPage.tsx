import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  Bell,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Package,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  Users,
  Utensils,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { CatalogToolsPanel } from "../components/AdminApiHubPanels";
import { MaskedPhone } from "../components/MaskedPhone";
import { PaginationBar } from "../components/PaginationBar";
import { InteractiveMap } from "../components/InteractiveMap";
import { DEFAULT_MISC_SERVICES, type MiscServiceButtonItem } from "./CustomerAppHomeButtonsManager";
import type {
  AdminMerchantStatsRecord,
  AdminMerchantStoreDetailRecord,
  AdminMerchantStoreRecord,
  AdminMerchantWritePayload,
  AdminStoreBranchRecord,
  CityRecord,
  MerchantStaffRecord,
  PaginationMeta,
  ProductRecord,
} from "../types/api";

const STORE_TYPES: Array<{ code: AdminMerchantStoreRecord["store_type"]; label: string; cls: string }> = [
  { code: "RESTAURANT", label: "مطعم", cls: "badge-amber" },
  { code: "SUPERMARKET", label: "سوبر ماركت", cls: "badge-green" },
  { code: "MARKET", label: "سوق", cls: "badge-slate" },
  { code: "GROCERY", label: "بقالة", cls: "badge-slate" },
  { code: "OTHER", label: "أخرى", cls: "badge-slate" },
];

const MERCHANT_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "معتمد", cls: "badge-green" },
  PENDING_REVIEW: { label: "بانتظار المراجعة", cls: "badge-amber" },
  REJECTED: { label: "مرفوض", cls: "badge-red" },
  SUSPENDED: { label: "موقوف", cls: "badge-red" },
};

const STAFF_ROLE_AR: Record<MerchantStaffRecord["staff_role"], string> = {
  MANAGER: "مدير متجر / فرع",
  CATALOG_EDITOR: "محرر منتجات وأسعار",
  ORDER_OPERATOR: "مشغل واستقبال طلبات",
};

const LEDGER_TYPE_AR: Record<string, string> = {
  CREDIT: "إيداع / مستحقات",
  DEBIT: "خصم / استقطاع",
  TOPUP: "شحن رصيد",
  SETTLEMENT: "تسوية مالية",
  ADJUSTMENT: "تعديل إداري",
  COMMISSION: "عمولة منصة",
};

const ORDER_STATUS_AR: Record<string, { label: string; cls: string }> = {
  CREATED: { label: "طلب جديد", cls: "badge-slate" },
  PENDING_MERCHANT: { label: "بانتظار المتجر", cls: "badge-amber" },
  MERCHANT_ACCEPTED: { label: "مقبول", cls: "badge-amber" },
  PREPARING: { label: "قيد التجهيز", cls: "badge-amber" },
  READY_FOR_PICKUP: { label: "جاهز للاستلام", cls: "badge-amber" },
  SEARCHING_RIDER: { label: "بانتظار مندوب", cls: "badge-amber" },
  RIDER_ASSIGNED: { label: "تم تعيين مندوب", cls: "badge-green" },
  PICKED_UP: { label: "تم الاستلام", cls: "badge-green" },
  EN_ROUTE_TO_CUSTOMER: { label: "في الطريق للعميل", cls: "badge-green" },
  DELIVERED: { label: "تم التوصيل", cls: "badge-green" },
  COMPLETED: { label: "مكتمل", cls: "badge-green" },
  CANCELLED: { label: "ملغي", cls: "badge-red" },
  DISPUTED: { label: "نزاع", cls: "badge-red" },
};

const WEEK_DAYS_AR: Array<{ day: number; label: string }> = [
  { day: 5, label: "السبت" },
  { day: 6, label: "الأحد" },
  { day: 0, label: "الإثنين" },
  { day: 1, label: "الثلاثاء" },
  { day: 2, label: "الأربعاء" },
  { day: 3, label: "الخميس" },
  { day: 4, label: "الجمعة" },
];

const CITY_CENTERS_BY_NAME: Record<string, { lat: string; lng: string }> = {
  Baghdad: { lat: "33.315200", lng: "44.366100" },
  Basra: { lat: "30.508500", lng: "47.780400" },
  Nineveh: { lat: "36.348900", lng: "43.157700" },
  Erbil: { lat: "36.191100", lng: "44.009200" },
  Najaf: { lat: "32.000000", lng: "44.336000" },
  Karbala: { lat: "32.616000", lng: "44.024900" },
  Kirkuk: { lat: "35.468100", lng: "44.392200" },
  Sulaymaniyah: { lat: "35.565000", lng: "45.432900" },
  Duhok: { lat: "36.867100", lng: "42.988500" },
  Anbar: { lat: "33.425800", lng: "43.299200" },
  Babylon: { lat: "32.472200", lng: "44.421700" },
  Diyala: { lat: "33.748100", lng: "44.643600" },
  "Dhi Qar": { lat: "31.043900", lng: "46.257500" },
  Saladin: { lat: "34.615800", lng: "43.678600" },
  "Al-Qadisiyyah": { lat: "31.992900", lng: "44.925500" },
  Muthanna: { lat: "31.332000", lng: "45.294400" },
  Maysan: { lat: "31.835600", lng: "47.144800" },
  Wasit: { lat: "32.512800", lng: "45.818200" },
};

function formatIQD(value: number | string | null | undefined): string {
  return `${Number(value || 0).toLocaleString("en-US")} د.ع`;
}

function getStoreTypeMeta(typeCode: string) {
  return STORE_TYPES.find((t) => t.code === typeCode) ?? { code: typeCode, label: typeCode, cls: "badge-slate" };
}

function generateStrongPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  let out = "Jb!";
  for (let i = 0; i < 9; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function StoreLogo({
  logoUrl,
  storeType,
  name,
  size = 46,
}: {
  logoUrl?: string;
  storeType: string;
  name: string;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  if (logoUrl && !imgError) {
    return (
      <div className="merchant-logo-box" style={{ width: `${size}px`, height: `${size}px` }}>
        <img
          src={logoUrl}
          alt={name || "شعار المتجر"}
          onError={() => setImgError(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>
    );
  }

  const iconSize = Math.round(size * 0.48);
  return (
    <div className="merchant-logo-box" style={{ width: `${size}px`, height: `${size}px` }}>
      {storeType === "RESTAURANT" ? (
        <Utensils size={iconSize} />
      ) : storeType === "SUPERMARKET" || storeType === "MARKET" ? (
        <ShoppingBag size={iconSize} />
      ) : storeType === "OTHER" ? (
        <Building2 size={iconSize} />
      ) : (
        <Store size={iconSize} />
      )}
    </div>
  );
}

const EMPTY_STORE_FORM: AdminMerchantWritePayload = {
  store_type: "RESTAURANT",
  section_key: "RESTAURANT",
  name_ar: "",
  name_en: "",
  description_ar: "",
  phone: "",
  commission_rate_percent: "",
  sales_markup_enabled: false,
  sales_markup_percent: 30,
  is_active: true,
  is_featured: false,
  is_accepting_orders: true,
  admin_notes: "",
  suspension_reason: "",
  owner_name: "",
  owner_phone: "+9647",
  owner_email: "",
  owner_password: "",
  owner_is_active: true,
  license_ref: "",
  merchant_status: "ACTIVE",
  branch_city: "",
  branch_name: "الفرع الرئيسي",
  branch_address: "",
  branch_lat: "33.315200",
  branch_lng: "44.366100",
  branch_delivery_fee_iqd: 2000,
  branch_min_order_iqd: 5000,
  branch_prep_time_minutes: 25,
};

export function MerchantsPage({ onChanged }: { onChanged?: () => void }) {
  const [stores, setStores] = useState<AdminMerchantStoreRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminMerchantStatsRecord | null>(null);
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters & View
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "suspended" | "pending" | "featured">("");
  const [ordering, setOrdering] = useState("newest");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyBulk, setBusyBulk] = useState(false);

  // Floating Row Actions Dropdown
  const [actionMenu, setActionMenu] = useState<{
    store: AdminMerchantStoreRecord;
    top: number;
    left: number;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  // Profile Drawer
  const [drawerOpenId, setDrawerOpenId] = useState<string | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<AdminMerchantStoreDetailRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState<
    "overview" | "branches" | "products" | "staff" | "wallet" | "orders"
  >("overview");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Create / Edit Store Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<AdminMerchantStoreRecord | null>(null);
  const [formState, setFormState] = useState<AdminMerchantWritePayload>(EMPTY_STORE_FORM);
  const [dynamicSections, setDynamicSections] = useState<
    Array<{ key: string; label: string; storeType: AdminMerchantStoreRecord["store_type"] }>
  >(() => [
    { key: "RESTAURANT", label: "المطاعم", storeType: "RESTAURANT" },
    { key: "SUPERMARKET", label: "الأسواق والمتاجر", storeType: "SUPERMARKET" },
    ...DEFAULT_MISC_SERVICES.map((m) => ({
      key: m.id,
      label: m.titleAr,
      storeType: "OTHER" as const,
    })),
  ]);

  useEffect(() => {
    let active = true;
    async function loadSections() {
      try {
        const res = await api.getCustomerAppConfig();
        const cfg = (res?.config ?? {}) as { home?: { miscServices?: MiscServiceButtonItem[] } };
        const miscList = Array.isArray(cfg?.home?.miscServices)
          ? cfg.home!.miscServices!.filter((m) => m.active !== false && m.titleAr?.trim())
          : DEFAULT_MISC_SERVICES;
        if (!active) return;
        setDynamicSections([
          { key: "RESTAURANT", label: "المطاعم", storeType: "RESTAURANT" },
          { key: "SUPERMARKET", label: "الأسواق والمتاجر", storeType: "SUPERMARKET" },
          ...miscList.map((m) => ({
            key: m.id,
            label: m.titleAr,
            storeType: "OTHER" as const,
          })),
        ]);
      } catch {
        // keep default sections
      }
    }
    void loadSections();
    return () => {
      active = false;
    };
  }, [formModalOpen]);
  const [showCreatePwd, setShowCreatePwd] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState("");
  const [removeLogoFlag, setRemoveLogoFlag] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Password Reset Modal
  const [passwordTarget, setPasswordTarget] = useState<AdminMerchantStoreRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [revokeSessionsOnPwd, setRevokeSessionsOnPwd] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);

  // Suspend & Delete Modals
  const [suspendTarget, setSuspendTarget] = useState<AdminMerchantStoreRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminMerchantStoreRecord | null>(null);
  const [deletingStore, setDeletingStore] = useState(false);

  // Branch Create/Edit & Working Hours Modals
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<AdminStoreBranchRecord | null>(null);
  const [branchCityId, setBranchCityId] = useState("");
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchLat, setBranchLat] = useState("33.315200");
  const [branchLng, setBranchLng] = useState("44.366100");
  const [branchDeliveryFee, setBranchDeliveryFee] = useState("2000");
  const [branchMinOrder, setBranchMinOrder] = useState("5000");
  const [branchPrepMins, setBranchPrepMins] = useState("25");
  const [branchManagerName, setBranchManagerName] = useState("");
  const [branchManagerPhone, setBranchManagerPhone] = useState("");
  const [branchManagerPassword, setBranchManagerPassword] = useState("");
  const [savingBranch, setSavingBranch] = useState(false);

  const [hoursBranch, setHoursBranch] = useState<AdminStoreBranchRecord | null>(null);
  const [hoursDraft, setHoursDraft] = useState<
    Array<{ day_of_week: number; open_time: string; close_time: string; is_closed: boolean }>
  >([]);
  const [savingHours, setSavingHours] = useState(false);

  // Product Create/Edit & Category Mini-Creator
  const [productSearch, setProductSearch] = useState("");
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodNameAr, setProdNameAr] = useState("");
  const [prodNameEn, setProdNameEn] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodSalePrice, setProdSalePrice] = useState("");
  const [prodAvailable, setProdAvailable] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  // Staff Add form
  const [staffFullName, setStaffFullName] = useState("");
  const [staffPhone, setStaffPhone] = useState("+9647");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<MerchantStaffRecord["staff_role"]>("MANAGER");
  const [staffBranchId, setStaffBranchId] = useState("");
  const [addingStaff, setAddingStaff] = useState(false);

  // Wallet & Notifications forms
  const [walletEntryType, setWalletEntryType] = useState<"CREDIT" | "DEBIT" | "TOPUP" | "SETTLEMENT" | "ADJUSTMENT">("CREDIT");
  const [walletAmount, setWalletAmount] = useState("");
  const [walletDesc, setWalletDesc] = useState("");
  const [adjustingWallet, setAdjustingWallet] = useState(false);

  const [notifChannel, setNotifChannel] = useState<"PUSH" | "SMS" | "EMAIL">("PUSH");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [sendingNotif, setSendingNotif] = useState(false);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  const sortedCities = useMemo(() => {
    return [...cities].sort((a, b) => {
      if (a.name_en === "Baghdad") return -1;
      if (b.name_en === "Baghdad") return 1;
      return a.name_ar.localeCompare(b.name_ar, "ar");
    });
  }, [cities]);

  async function loadStoresAndStats(silent = false, nextPage = page, nextPageSize = pageSize) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (search.trim()) qs.set("search", search.trim());
      if (typeFilter) qs.set("store_type", typeFilter);
      if (cityFilter) qs.set("city", cityFilter);
      if (statusFilter === "active") qs.set("is_active", "true");
      else if (statusFilter === "suspended") qs.set("is_active", "false");
      else if (statusFilter === "featured") qs.set("is_featured", "true");
      else if (statusFilter === "pending") qs.set("merchant_status", "PENDING_REVIEW");
      if (ordering) qs.set("ordering", ordering);

      const [storesPage, statsRes] = await Promise.all([
        api.getAdminStoresPage(qs.toString()),
        api.getAdminStoreStats().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
      ]);
      setStores(storesPage.items);
      setPagination(storesPage.pagination);
      setPage(storesPage.pagination.page);
      setPageSize(storesPage.pagination.page_size);
      if (statsRes.ok) {
        setStats(statsRes.v);
      } else {
        setLoadError("تعذر تحميل إحصائيات المتاجر (يرجى إعادة المحاولة).");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر تحميل بيانات المطاعم والمتاجر.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function refreshAll(alsoDetailId?: string | null) {
    await loadStoresAndStats(true);
    const targetId = alsoDetailId ?? drawerOpenId;
    if (targetId) {
      try {
        const detail = await api.getAdminStoreDetail(targetId);
        setDrawerDetail(detail);
      } catch {
        setDrawerOpenId(null);
        setDrawerDetail(null);
      }
    }
    onChanged?.();
  }

  useEffect(() => {
    void api
      .getCities()
      .then(setCities)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStoresAndStats();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, typeFilter, cityFilter, statusFilter, ordering]);

  useEffect(() => {
    if (!actionMenu) return;
    const onDocClick = (ev: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(ev.target as Node)) {
        setActionMenu(null);
      }
    };
    const onClose = () => setActionMenu(null);
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [actionMenu]);

  async function openDrawer(storeId: string, tab: typeof drawerTab = "overview") {
    setDrawerOpenId(storeId);
    setDrawerTab(tab);
    setDrawerLoading(true);
    setProductSearch("");
    setWalletAmount("");
    setWalletDesc("");
    setNotifTitle("");
    setNotifBody("");
    try {
      const detail = await api.getAdminStoreDetail(storeId);
      setDrawerDetail(detail);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر جلب ملف المتجر.");
      setDrawerOpenId(null);
    } finally {
      setDrawerLoading(false);
    }
  }

  function openCreateModal() {
    const baghdad = sortedCities.find((c) => c.name_en === "Baghdad") ?? sortedCities[0];
    const center = (baghdad && CITY_CENTERS_BY_NAME[baghdad.name_en]) || {
      lat: "33.315200",
      lng: "44.366100",
    };
    setEditingStore(null);
    setFormState({
      ...EMPTY_STORE_FORM,
      branch_city: baghdad?.id ?? "",
      branch_lat: center.lat,
      branch_lng: center.lng,
    });
    setShowCreatePwd(false);
    setLogoFile(null);
    setLogoPreviewUrl("");
    setRemoveLogoFlag(false);
    setFormError(null);
    setFormModalOpen(true);
  }

  function openEditModal(st: AdminMerchantStoreRecord) {
    setEditingStore(st);
    setFormState({
      store_type: st.store_type,
      section_key: st.section_key || st.store_type,
      name_ar: st.name_ar,
      name_en: st.name_en || "",
      description_ar: st.description_ar || "",
      phone: st.phone || "",
      commission_rate_percent: st.commission_rate_percent ?? "",
      sales_markup_enabled: Boolean(st.sales_markup_enabled),
      sales_markup_percent: st.sales_markup_percent ?? 0,
      is_active: st.is_active,
      is_featured: st.is_featured,
      is_accepting_orders: st.is_accepting_orders,
      admin_notes: st.admin_notes || "",
      suspension_reason: st.suspension_reason || "",
      owner_name: st.owner_name || "",
      owner_phone: st.owner_phone,
      owner_email: st.owner_email || "",
      owner_is_active: st.owner_is_active,
      license_ref: st.license_ref || "",
      merchant_status: st.merchant_status,
    });
    setLogoFile(null);
    setLogoPreviewUrl(st.logo_display_url || "");
    setRemoveLogoFlag(false);
    setFormError(null);
    setFormModalOpen(true);
  }

  async function handleSaveForm(e: FormEvent) {
    e.preventDefault();
    setSavingForm(true);
    setFormError(null);
    let savedId = editingStore?.id ?? "";
    let savedName = formState.name_ar.trim();
    const isEdit = Boolean(editingStore);

    try {
      const commRaw =
        formState.commission_rate_percent === "" || formState.commission_rate_percent === undefined
          ? null
          : formState.commission_rate_percent;

      const payload: AdminMerchantWritePayload = {
        store_type: formState.store_type,
        section_key: formState.section_key || formState.store_type,
        name_ar: formState.name_ar.trim(),
        name_en: formState.name_en?.trim() || "",
        description_ar: formState.description_ar?.trim() || "",
        phone: formState.phone?.trim() || "",
        commission_rate_percent: commRaw,
        sales_markup_enabled: Boolean(formState.sales_markup_enabled),
        sales_markup_percent:
          formState.sales_markup_percent === "" || formState.sales_markup_percent === undefined || formState.sales_markup_percent === null
            ? 0
            : Number(formState.sales_markup_percent),
        is_active: formState.is_active,
        is_featured: formState.is_featured,
        is_accepting_orders: formState.is_accepting_orders,
        admin_notes: formState.admin_notes?.trim() || "",
        suspension_reason: formState.suspension_reason?.trim() || "",
        owner_name: formState.owner_name?.trim() || "",
        owner_phone: formState.owner_phone.trim(),
        owner_email: formState.owner_email?.trim() || null,
        owner_is_active: formState.owner_is_active,
        license_ref: formState.license_ref?.trim() || "",
        merchant_status: formState.merchant_status,
      };

      if (editingStore) {
        const updated = await api.updateAdminStore(editingStore.id, payload);
        savedId = updated.id;
        savedName = updated.name_ar;
      } else {
        if (formState.owner_password?.trim()) {
          payload.owner_password = formState.owner_password.trim();
        }
        if (formState.branch_city) {
          payload.branch_city = formState.branch_city;
          payload.branch_name = formState.branch_name?.trim() || "الفرع الرئيسي";
          payload.branch_address = formState.branch_address?.trim() || "";
          payload.branch_lat = formState.branch_lat || "33.315200";
          payload.branch_lng = formState.branch_lng || "44.366100";
          payload.branch_delivery_fee_iqd = Number(formState.branch_delivery_fee_iqd ?? 2000);
          payload.branch_min_order_iqd = Number(formState.branch_min_order_iqd ?? 0);
          payload.branch_prep_time_minutes = Number(formState.branch_prep_time_minutes ?? 20);
        }
        const created = await api.createAdminStore(payload);
        savedId = created.id;
        savedName = created.name_ar;
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "تعذر حفظ بيانات المتجر.");
      setSavingForm(false);
      return;
    }

    let logoWarning: string | null = null;
    try {
      if (savedId && logoFile) {
        await api.uploadStoreLogo(savedId, logoFile, "logo");
      } else if (savedId && removeLogoFlag && editingStore?.logo_display_url) {
        await api.deleteStoreLogo(savedId, "logo");
      }
    } catch (err) {
      logoWarning = err instanceof Error ? err.message : "تم حفظ المتجر ولكن تعذر رفع الشعار.";
    } finally {
      setSavingForm(false);
    }

    setFormModalOpen(false);
    await refreshAll(drawerOpenId === savedId ? savedId : editingStore?.id);

    if (logoWarning) {
      showToast("error", logoWarning);
    } else {
      showToast(
        "success",
        isEdit ? `تم تحديث بيانات «${savedName}» بنجاح.` : `تمت إضافة «${savedName}» وحساب المالك بنجاح.`
      );
    }
  }

  async function handleQuickLogoUpload(storeId: string, file: File) {
    setUploadingLogo(true);
    try {
      await api.uploadStoreLogo(storeId, file, "logo");
      showToast("success", "تم تحديث شعار المتجر بنجاح.");
      await refreshAll(storeId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر رفع شعار المتجر.");
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleToggleStoreAccount(
    st: AdminMerchantStoreRecord,
    opts?: { scope?: "store" | "account" | "both"; is_active?: boolean; reason?: string }
  ) {
    try {
      const updated = await api.toggleStoreActive(st.id, opts);
      showToast(
        "success",
        updated.is_active
          ? `تم تفعيل «${updated.name_ar}» وحساب المالك بنجاح.`
          : `تم إيقاف «${updated.name_ar}» وإغلاق استقبال الطلبات.`
      );
      setSuspendTarget(null);
      setSuspendReason("");
      await refreshAll(st.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث حالة التفعيل.");
    }
  }

  async function handleToggleAcceptingOrders(st: AdminMerchantStoreDetailRecord) {
    try {
      const updated = await api.updateAdminStore(st.id, {
        is_accepting_orders: !st.is_accepting_orders,
      });
      showToast(
        "success",
        updated.is_accepting_orders
          ? `تم فتح استقبال الطلبات لـ «${updated.name_ar}».`
          : `تم إيقاف استقبال الطلبات مؤقتاً لـ «${updated.name_ar}».`
      );
      await refreshAll(st.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تغيير حالة استقبال الطلبات.");
    }
  }

  function openPasswordModal(st: AdminMerchantStoreRecord) {
    setPasswordTarget(st);
    setNewPassword("");
    setShowPassword(false);
    setRevokeSessionsOnPwd(true);
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!passwordTarget) return;
    if (newPassword.trim().length < 8) {
      showToast("error", "كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.resetStoreOwnerPassword(
        passwordTarget.id,
        newPassword.trim(),
        revokeSessionsOnPwd
      );
      showToast(
        "success",
        `${res.message}${res.revoked_sessions > 0 ? ` (تم إنهاء ${res.revoked_sessions} جلسة نشطة)` : ""}`
      );
      setPasswordTarget(null);
      await refreshAll(passwordTarget.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تغيير كلمة المرور.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletingStore(true);
    try {
      const res = await api.deleteAdminStore(deleteTarget.id);
      showToast("success", res.message);
      if (drawerOpenId === deleteTarget.id) {
        setDrawerOpenId(null);
        setDrawerDetail(null);
      }
      setDeleteTarget(null);
      setSelectedIds((prev) => prev.filter((x) => x !== deleteTarget.id));
      await refreshAll();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حذف المتجر.");
    } finally {
      setDeletingStore(false);
    }
  }

  async function handleBulkAction(
    action: "ACTIVATE" | "SUSPEND" | "FEATURE" | "UNFEATURE" | "OPEN_ORDERS" | "CLOSE_ORDERS"
  ) {
    if (selectedIds.length === 0) return;
    const actionAr: Record<typeof action, string> = {
      ACTIVATE: "تفعيل",
      SUSPEND: "إيقاف",
      FEATURE: "تمييز",
      UNFEATURE: "إلغاء تمييز",
      OPEN_ORDERS: "فتح استقبال الطلبات لـ",
      CLOSE_ORDERS: "إغلاق استقبال الطلبات لـ",
    };
    if (!window.confirm(`تأكيد ${actionAr[action]} ${selectedIds.length} متجر/مطعم دفعة واحدة؟`)) {
      return;
    }
    setBusyBulk(true);
    try {
      const res = await api.bulkUpdateStores(selectedIds, action);
      showToast("success", `تم تطبيق الإجراء على ${res.updated_count} متجر/مطعم.`);
      setSelectedIds([]);
      await refreshAll();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تنفيذ الإجراء الجماعي.");
    } finally {
      setBusyBulk(false);
    }
  }

  function handleExportCsv() {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (typeFilter) qs.set("store_type", typeFilter);
    if (cityFilter) qs.set("city", cityFilter);
    if (statusFilter === "active") qs.set("is_active", "true");
    else if (statusFilter === "suspended") qs.set("is_active", "false");
    else if (statusFilter === "featured") qs.set("is_featured", "true");
    else if (statusFilter === "pending") qs.set("merchant_status", "PENDING_REVIEW");
    void api.downloadAdminStoresCsv(qs.toString()).catch((err) => {
      showToast("error", err instanceof Error ? err.message : "تعذر تصدير الملف.");
    });
  }

  // Branch CRUD & Hours
  function openCreateBranchModal() {
    const baghdad = sortedCities.find((c) => c.name_en === "Baghdad") ?? sortedCities[0];
    const center = (baghdad && CITY_CENTERS_BY_NAME[baghdad.name_en]) || {
      lat: "33.315200",
      lng: "44.366100",
    };
    setEditingBranch(null);
    setBranchCityId(baghdad?.id ?? "");
    setBranchName("");
    setBranchAddress("");
    setBranchLat(center.lat);
    setBranchLng(center.lng);
    setBranchDeliveryFee("2000");
    setBranchMinOrder("5000");
    setBranchPrepMins("25");
    setBranchManagerName("");
    setBranchManagerPhone("");
    setBranchManagerPassword("");
    setBranchModalOpen(true);
  }

  function openEditBranchModal(br: AdminStoreBranchRecord) {
    const existingMgr = drawerDetail?.staff.find((s) => s.branch === br.id && s.is_active)
      ?? drawerDetail?.staff.find((s) => s.branch === br.id);
    setEditingBranch(br);
    setBranchCityId(br.city);
    setBranchName(br.name);
    setBranchAddress(br.address_text);
    setBranchLat(br.lat);
    setBranchLng(br.lng);
    setBranchDeliveryFee(String(br.delivery_fee_iqd));
    setBranchMinOrder(String(br.min_order_iqd));
    setBranchPrepMins(String(br.prep_time_minutes));
    setBranchManagerName(existingMgr?.user_name ?? "");
    setBranchManagerPhone(existingMgr?.user_phone ?? "");
    setBranchManagerPassword("");
    setBranchModalOpen(true);
  }

  async function handleSaveBranch(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    setSavingBranch(true);
    try {
      let savedBranchId: string;
      if (editingBranch) {
        await api.updateBranch(editingBranch.id, {
          city: branchCityId,
          name: branchName.trim(),
          address_text: branchAddress.trim(),
          lat: branchLat.trim(),
          lng: branchLng.trim(),
          delivery_fee_iqd: Number(branchDeliveryFee) || 0,
          min_order_iqd: Number(branchMinOrder) || 0,
          prep_time_minutes: Number(branchPrepMins) || 20,
        });
        savedBranchId = editingBranch.id;
      } else {
        const created = await api.createBranch({
          store: drawerDetail.id,
          city: branchCityId,
          name: branchName.trim(),
          address_text: branchAddress.trim(),
          lat: branchLat.trim(),
          lng: branchLng.trim(),
          delivery_fee_iqd: Number(branchDeliveryFee) || 0,
          min_order_iqd: Number(branchMinOrder) || 0,
          prep_time_minutes: Number(branchPrepMins) || 20,
        });
        savedBranchId = created.id;
      }

      if (branchManagerPhone.trim()) {
        await api.addStoreStaff(drawerDetail.id, {
          full_name: branchManagerName.trim() || `مدير ${branchName.trim()}`,
          phone: branchManagerPhone.trim(),
          password: branchManagerPassword.trim() || undefined,
          staff_role: "MANAGER",
          branch: savedBranchId,
        });
      }

      showToast(
        "success",
        editingBranch
          ? "تم تحديث بيانات الفرع وموقعه وحسابه بنجاح."
          : "تمت إضافة الفرع الجديد وربطه بالخريطة بنجاح."
      );
      setBranchModalOpen(false);
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ بيانات الفرع.");
    } finally {
      setSavingBranch(false);
    }
  }

  async function handleToggleBranchPause(branchId: string) {
    try {
      const updated = await api.toggleBranchPause(branchId);
      showToast("success", updated.is_paused ? "تم إيقاف الفرع مؤقتاً." : "تم استئناف عمل الفرع.");
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تبديل حالة الفرع.");
    }
  }

  async function handleDeleteBranch(br: AdminStoreBranchRecord) {
    if (!window.confirm(`هل أنت متأكد من حذف فرع «${br.name}»؟`)) return;
    try {
      await api.deleteBranch(br.id);
      showToast("success", `تم حذف فرع «${br.name}».`);
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حذف الفرع (قد يكون مرتبطاً بطلبات سابقة).");
    }
  }

  function openHoursModal(br: AdminStoreBranchRecord) {
    const existing = br.hours ?? [];
    setHoursBranch(br);
    setHoursDraft(
      WEEK_DAYS_AR.map((d) => {
        const match = existing.find((h) => h.day_of_week === d.day);
        return {
          day_of_week: d.day,
          open_time: match ? match.open_time.slice(0, 5) : "09:00",
          close_time: match ? match.close_time.slice(0, 5) : "23:30",
          is_closed: match ? match.is_closed : false,
        };
      })
    );
  }

  async function handleSaveHours(e: FormEvent) {
    e.preventDefault();
    if (!hoursBranch) return;
    setSavingHours(true);
    try {
      await api.saveBranchHours(
        hoursBranch.id,
        hoursDraft.map((item) => ({
          ...item,
          open_time: item.open_time.length === 5 ? `${item.open_time}:00` : item.open_time,
          close_time: item.close_time.length === 5 ? `${item.close_time}:00` : item.close_time,
        }))
      );
      showToast("success", `تم حفظ أوقات الدوام لفرع «${hoursBranch.name}».`);
      setHoursBranch(null);
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ أوقات الدوام.");
    } finally {
      setSavingHours(false);
    }
  }

  // Product CRUD & Inline Category
  function openCreateProductModal() {
    if (!drawerDetail) return;
    setEditingProduct(null);
    setProdCategoryId(drawerDetail.categories[0]?.id ?? "");
    setProdNameAr("");
    setProdNameEn("");
    setProdPrice("");
    setProdSalePrice("");
    setProdAvailable(true);
    setNewCategoryName("");
    setProductModalOpen(true);
  }

  function openEditProductModal(p: ProductRecord) {
    setEditingProduct(p);
    setProdCategoryId(p.category);
    setProdNameAr(p.name_ar);
    setProdNameEn(p.name_en || "");
    setProdPrice(String(p.base_price_iqd));
    setProdSalePrice(p.sale_price_iqd != null ? String(p.sale_price_iqd) : "");
    setProdAvailable(p.is_available);
    setNewCategoryName("");
    setProductModalOpen(true);
  }

  async function handleCreateInlineCategory() {
    if (!drawerDetail || !newCategoryName.trim()) return;
    setCreatingCat(true);
    try {
      const cat = await api.createCategory({
        store: drawerDetail.id,
        name_ar: newCategoryName.trim(),
      });
      setProdCategoryId(cat.id);
      setNewCategoryName("");
      showToast("success", `تمت إضافة تصنيف «${cat.name_ar}».`);
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إضافة التصنيف.");
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    if (!prodCategoryId) {
      showToast("error", "يرجى اختيار أو إنشاء تصنيف للمنتج.");
      return;
    }
    setSavingProduct(true);
    try {
      const payload = {
        category: prodCategoryId,
        name_ar: prodNameAr.trim(),
        name_en: prodNameEn.trim(),
        base_price_iqd: Number(prodPrice) || 0,
        sale_price_iqd: prodSalePrice.trim() ? Number(prodSalePrice) : null,
        is_available: prodAvailable,
      };
      if (editingProduct) {
        await api.updateProduct(editingProduct.id, payload);
        showToast("success", `تم تعديل «${payload.name_ar}».`);
      } else {
        await api.createProduct({
          store: drawerDetail.id,
          ...payload,
        });
        showToast("success", `تمت إضافة المنتج «${payload.name_ar}» بنجاح.`);
      }
      setProductModalOpen(false);
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ المنتج.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleToggleProductAvailable(p: ProductRecord) {
    try {
      await api.updateProduct(p.id, { is_available: !p.is_available });
      showToast("success", !p.is_available ? `تم تفعيل توفر «${p.name_ar}».` : `تم إيقاف توفر «${p.name_ar}».`);
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث حالة المنتج.");
    }
  }

  async function handleDeleteProduct(p: ProductRecord) {
    if (!window.confirm(`حذف المنتج «${p.name_ar}»؟`)) return;
    try {
      await api.deleteProduct(p.id);
      showToast("success", `تم حذف «${p.name_ar}».`);
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حذف المنتج.");
    }
  }

  // Staff Management
  async function handleAddStaff(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    setAddingStaff(true);
    try {
      await api.addStoreStaff(drawerDetail.id, {
        full_name: staffFullName.trim(),
        phone: staffPhone.trim(),
        password: staffPassword.trim() || undefined,
        staff_role: staffRole,
        branch: staffBranchId || null,
      });
      setStaffFullName("");
      setStaffPhone("+9647");
      setStaffPassword("");
      setStaffBranchId("");
      showToast("success", "تمت إضافة موظف المتجر بنجاح.");
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إضافة الموظف.");
    } finally {
      setAddingStaff(false);
    }
  }

  async function handleToggleStaffActive(m: MerchantStaffRecord) {
    try {
      await api.updateMerchantStaff(m.id, { is_active: !m.is_active });
      showToast("success", !m.is_active ? "تم تفعيل حساب الموظف." : "تم إيقاف الموظف.");
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث حالة الموظف.");
    }
  }

  async function handleDeleteStaff(m: MerchantStaffRecord) {
    try {
      await api.deleteMerchantStaff(m.id);
      showToast("success", `تمت إزالة الموظف «${m.user_name || m.user_phone}».`);
      await refreshAll(drawerOpenId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إزالة الموظف.");
    }
  }

  // Wallet, Notifications, Sessions
  async function handleWalletAdjust(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    const amt = Number(walletAmount);
    if (!amt || amt <= 0) {
      showToast("error", "أدخل مبلغاً صحيحاً أكبر من صفر.");
      return;
    }
    const opLabel = walletEntryType === "DEBIT" ? "خصم" : "إضافة";
    if (
      !window.confirm(
        `تأكيد عملية مالية (${opLabel}) بمبلغ ${amt.toLocaleString("en-US")} د.ع على محفظة المتجر «${drawerDetail.name_ar}»؟`
      )
    ) {
      return;
    }
    setAdjustingWallet(true);
    try {
      await api.adjustStoreWallet(drawerDetail.id, {
        entry_type: walletEntryType,
        amount_iqd: amt,
        description: walletDesc.trim(),
      });
      setWalletAmount("");
      setWalletDesc("");
      showToast("success", "تم تنفيذ القيد المالي وتحديث محفظة المتجر.");
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تنفيذ القيد المالي.");
    } finally {
      setAdjustingWallet(false);
    }
  }

  async function handleSendNotif(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    setSendingNotif(true);
    try {
      await api.sendStoreNotification(drawerDetail.id, {
        channel: notifChannel,
        title_ar: notifTitle.trim(),
        body_ar: notifBody.trim(),
      });
      setNotifTitle("");
      setNotifBody("");
      showToast("success", "تم إرسال الإشعار لمالك المتجر.");
      await refreshAll(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إرسال الإشعار.");
    } finally {
      setSendingNotif(false);
    }
  }

  async function handleRevokeSessions(storeId: string) {
    try {
      const res = await api.revokeStoreSessions(storeId);
      showToast("success", `تم إنهاء ${res.revoked_count} جلسة نشطة لحساب المالك.`);
      await refreshAll(storeId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إنهاء الجلسات.");
    }
  }

  const allSelected = stores.length > 0 && selectedIds.length === stores.length;
  const filteredProducts = useMemo(() => {
    if (!drawerDetail) return [];
    const q = productSearch.trim().toLowerCase();
    if (!q) return drawerDetail.products;
    return drawerDetail.products.filter(
      (p) =>
        p.name_ar.toLowerCase().includes(q) ||
        (p.name_en || "").toLowerCase().includes(q) ||
        p.category_name_ar.toLowerCase().includes(q) ||
        (p.sku || "").toLowerCase().includes(q)
    );
  }, [drawerDetail, productSearch]);

  function openRowActionMenu(store: AdminMerchantStoreRecord, target: HTMLButtonElement) {
    if (actionMenu?.store.id === store.id) {
      setActionMenu(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    const menuWidth = 225;
    const menuHeight = 290;
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.left));
    const top =
      rect.bottom + menuHeight > window.innerHeight - 12
        ? Math.max(12, rect.top - menuHeight - 6)
        : rect.bottom + 6;
    setActionMenu({ store, top, left });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && <div className={`toast-banner ${toast.kind}`}>{toast.text}</div>}

      {/* Top 4 KPI Cards */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-blue">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">إجمالي المطاعم والمتاجر</span>
            <Store size={20} />
          </div>
          <div className="kpi-value">{(stats?.total_stores ?? stores.length).toLocaleString("en-US")}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            فعال: {stats?.active_stores ?? 0} · موقوف: {stats?.suspended_stores ?? 0} · مميز:{" "}
            {stats?.featured_stores ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">الفروع والمنتجات</span>
            <GitBranch size={20} />
          </div>
          <div className="kpi-value">
            {(stats?.total_branches ?? 0).toLocaleString("en-US")} فرع
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            المنتجات: {(stats?.total_products ?? 0).toLocaleString("en-US")} · فروع متوقفة:{" "}
            {stats?.paused_branches ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">الطلبات والمبيعات</span>
            <Package size={20} />
          </div>
          <div className="kpi-value">
            {(stats?.total_orders ?? 0).toLocaleString("en-US")} طلب
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            المبيعات المكتملة: {formatIQD(stats?.total_sales_iqd ?? 0)}
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">محافظ المتاجر والاعتماد</span>
            <Wallet size={20} />
          </div>
          <div className="kpi-value">{formatIQD(stats?.total_wallet_balance_iqd ?? 0)}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            بانتظار المراجعة: {stats?.pending_review_stores ?? 0} · يستقبل طلبات:{" "}
            {stats?.accepting_orders_stores ?? 0}
          </div>
        </div>
      </section>

      {/* Main Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <h2 className="panel-title">
            <Store size={19} color="#FFC700" />
            <span>إدارة المطاعم والمتاجر والفروع ({stores.length})</span>
          </h2>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ display: "inline-flex", border: "1px solid var(--border-subtle)", borderRadius: "10px", overflow: "hidden" }}>
              <button
                type="button"
                className={`btn ${viewMode === "table" ? "btn-yellow" : "btn-ghost"}`}
                style={{ borderRadius: 0, border: "none", padding: "6px 10px" }}
                onClick={() => setViewMode("table")}
                title="عرض جدول"
              >
                <List size={15} />
              </button>
              <button
                type="button"
                className={`btn ${viewMode === "cards" ? "btn-yellow" : "btn-ghost"}`}
                style={{ borderRadius: 0, border: "none", padding: "6px 10px" }}
                onClick={() => setViewMode("cards")}
                title="عرض بطاقات"
              >
                <LayoutGrid size={15} />
              </button>
            </div>
            <button
              type="button"
              className="btn btn-yellow"
              onClick={() => window.open(`${window.location.origin}/?portal=restaurant`, "_blank", "noopener")}
              title="فتح بوابة دخول ولوحة تحكم أصحاب المطاعم"
            >
              <Store size={15} /> بوابة دخول المطاعم
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>
              <Download size={15} /> تصدير CSV
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void loadStoresAndStats()}>
              <RefreshCw size={15} /> تحديث
            </button>
            <button type="button" className="btn btn-yellow" onClick={openCreateModal}>
              <Plus size={16} /> إضافة مطعم / متجر
            </button>
          </div>
        </div>

        {/* Store Type Filter Pills */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${typeFilter === "" ? "btn-yellow" : "btn-ghost"}`}
            style={{ padding: "5px 12px", fontSize: "12px" }}
            onClick={() => setTypeFilter("")}
          >
            الكل ({stats?.total_stores ?? stores.length})
          </button>
          {STORE_TYPES.map((t) => (
            <button
              key={t.code}
              type="button"
              className={`btn ${typeFilter === t.code ? "btn-yellow" : "btn-ghost"}`}
              style={{ padding: "5px 12px", fontSize: "12px" }}
              onClick={() => setTypeFilter(typeFilter === t.code ? "" : t.code)}
            >
              {t.label} ({stats?.by_type?.[t.code] ?? 0})
            </button>
          ))}
        </div>

        {/* Search & Secondary Filters */}
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ position: "relative", flex: 1, minWidth: "240px" }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                top: "50%",
                insetInlineStart: "12px",
                transform: "translateY(-50%)",
                color: "var(--text-secondary)",
              }}
            />
            <input
              className="form-control"
              style={{ paddingInlineStart: "34px" }}
              placeholder="بحث باسم المطعم/المتجر، المالك، الهاتف، الرخصة، الفرع..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-control"
            style={{ width: "auto", minWidth: "155px" }}
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          >
            <option value="">كل المحافظات</option>
            {sortedCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name_ar}
              </option>
            ))}
          </select>

          <select
            className="form-control"
            style={{ width: "auto", minWidth: "150px" }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="">كل الحالات</option>
            <option value="active">فعال فقط</option>
            <option value="suspended">موقوف فقط</option>
            <option value="pending">بانتظار الاعتماد</option>
            <option value="featured">المميز فقط ⭐</option>
          </select>

          <select
            className="form-control"
            style={{ width: "auto", minWidth: "150px" }}
            value={ordering}
            onChange={(e) => setOrdering(e.target.value)}
          >
            <option value="newest">الأحدث إضافة</option>
            <option value="orders">الأكثر طلباً</option>
            <option value="revenue">الأعلى مبيعاً</option>
            <option value="rating">الأعلى تقييماً</option>
            <option value="name">ترتيب أبجدي</option>
          </select>
        </div>

        {/* Bulk Selection Bar */}
        {selectedIds.length > 0 && (
          <div className="bulk-bar">
            <strong>تم تحديد {selectedIds.length} متجر/مطعم</strong>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-yellow"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                disabled={busyBulk}
                onClick={() => void handleBulkAction("ACTIVATE")}
              >
                <CheckCircle2 size={14} /> تفعيل المحدد
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                disabled={busyBulk}
                onClick={() => void handleBulkAction("SUSPEND")}
              >
                <ShieldOff size={14} /> إيقاف المحدد
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                disabled={busyBulk}
                onClick={() => void handleBulkAction("FEATURE")}
              >
                <Star size={14} /> تمييز المحدد
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                disabled={busyBulk}
                onClick={() => void handleBulkAction("OPEN_ORDERS")}
              >
                <PlayCircle size={14} /> فتح الطلبات
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                disabled={busyBulk}
                onClick={() => void handleBulkAction("CLOSE_ORDERS")}
              >
                <PauseCircle size={14} /> إغلاق الطلبات
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                onClick={() => setSelectedIds([])}
              >
                إلغاء التحديد
              </button>
            </div>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div style={{ padding: "32px 0", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل بيانات المطاعم والمتاجر...
          </div>
        ) : stores.length === 0 ? (
          <div style={{ padding: "36px 0", textAlign: "center", color: "var(--text-secondary)" }}>
            لا توجد مطاعم أو متاجر مطابقة للبحث الحالي.
          </div>
        ) : viewMode === "table" ? (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: "36px" }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? stores.map((s) => s.id) : [])
                      }
                    />
                  </th>
                  <th>المطعم / المتجر</th>
                  <th>القضاء / المنطقة</th>
                  <th>المالك والحساب</th>
                  <th>الفروع والمنتجات</th>
                  <th>الطلبات والمبيعات</th>
                  <th>المحفظة</th>
                  <th>الحالة والطلبات</th>
                  <th style={{ textAlign: "center", width: "120px" }}>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {stores.map((st) => {
                  const typeMeta = getStoreTypeMeta(st.store_type);
                  const merchBadge = MERCHANT_STATUS_BADGE[st.merchant_status] ?? {
                    label: st.merchant_status,
                    cls: "badge-slate",
                  };
                  const cityNames = Array.from(
                    new Set(st.branches.map((b) => b.city_name_ar).filter(Boolean))
                  );
                  return (
                    <tr key={st.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(st.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, st.id] : prev.filter((x) => x !== st.id)
                            )
                          }
                        />
                      </td>
                      <td>
                        <div
                          style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
                          onClick={() => void openDrawer(st.id)}
                        >
                          <StoreLogo logoUrl={st.logo_display_url} storeType={st.store_type} name={st.name_ar} />
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                              <strong>{st.name_ar}</strong>
                              {st.is_featured && (
                                <span title="متجر مميز">
                                  <Star size={13} fill="#FFC700" color="#FFC700" />
                                </span>
                              )}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "3px" }}>
                              <span className={`status-badge ${typeMeta.cls}`} style={{ fontSize: "10.5px" }}>
                                {typeMeta.label}
                              </span>
                              <span style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                                ★ {Number(st.rating_avg || 0).toFixed(1)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: "12.5px", color: "var(--navy)" }}>
                          {cityNames.length ? cityNames.join("، ") : "—"}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                          {Array.from(
                            new Set(
                              st.branches
                                .map((b) => String(b.district_name_ar || b.address_text || b.name || "").trim())
                                .filter(Boolean)
                            )
                          )
                            .slice(0, 2)
                            .join(" · ") || "غير محدد"}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: "13px" }}>{st.owner_name || "—"}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", color: "var(--text-secondary)" }}>
                          <MaskedPhone userId={st.owner_user_id} phone={st.owner_phone} />
                        </div>
                        <span className={`status-badge ${merchBadge.cls}`} style={{ fontSize: "10.5px", marginTop: "3px" }}>
                          {merchBadge.label}
                        </span>
                      </td>
                      <td>
                        <div>
                          <strong>{st.branches_count}</strong> فرع ({st.active_branches_count} نشط)
                        </div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                          {cityNames.length ? cityNames.join("، ") : "بدون فروع"} · {st.products_count} منتج
                        </div>
                      </td>
                      <td>
                        <div>
                          <strong>{st.orders_count}</strong> طلب
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#34D399", fontWeight: 700 }}>
                          {formatIQD(st.total_sales_iqd)}
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: "#34D399" }}>{formatIQD(st.wallet_balance_iqd)}</strong>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                          <span className={`status-badge ${st.is_active ? "badge-green" : "badge-red"}`}>
                            {st.is_active ? "فعال" : "موقوف"}
                          </span>
                          <span style={{ fontSize: "11px", color: st.is_accepting_orders ? "#34D399" : "#F87171" }}>
                            {st.is_accepting_orders ? "● يستقبل الطلبات" : "● مغلق للطلبات"}
                          </span>
                        </div>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 11px", fontSize: "12px", borderColor: "var(--border-gold)" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openRowActionMenu(st, e.currentTarget);
                          }}
                        >
                          <span>الإجراءات</span>
                          <ChevronDown size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {loadError && (
              <div className="toast-banner error" role="alert" style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                <span>تعذر تحميل المتاجر: {loadError}</span>
                <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadStoresAndStats(false)}>
                  إعادة المحاولة
                </button>
              </div>
            )}
            <div style={{ marginTop: "10px" }}>
              <PaginationBar
                pagination={pagination}
                loading={loading}
                onPageChange={(p) => void loadStoresAndStats(false, p, pageSize)}
                onPageSizeChange={(ps) => void loadStoresAndStats(false, 1, ps)}
              />
            </div>
          </div>
        ) : (
          <div className="merchant-cards-grid">
            {stores.map((st) => {
              const typeMeta = getStoreTypeMeta(st.store_type);
              return (
                <article key={st.id} className="merchant-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                    <div
                      style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
                      onClick={() => void openDrawer(st.id)}
                    >
                      <StoreLogo logoUrl={st.logo_display_url} storeType={st.store_type} name={st.name_ar} />
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "15.5px" }}>{st.name_ar}</strong>
                          {st.is_featured && <Star size={13} fill="#FFC700" color="#FFC700" />}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {typeMeta.label} · {st.owner_name || st.owner_phone}
                        </div>
                      </div>
                    </div>
                    <span className={`status-badge ${st.is_active ? "badge-green" : "badge-red"}`}>
                      {st.is_active ? "فعال" : "موقوف"}
                    </span>
                  </div>

                  <div className="merchant-metrics-strip">
                    <div className="merchant-metric-cell">
                      <span className="merchant-metric-label">الفروع</span>
                      <span className="merchant-metric-val">{st.branches_count}</span>
                    </div>
                    <div className="merchant-metric-cell">
                      <span className="merchant-metric-label">المنتجات</span>
                      <span className="merchant-metric-val">{st.products_count}</span>
                    </div>
                    <div className="merchant-metric-cell">
                      <span className="merchant-metric-label">المحفظة</span>
                      <span className="merchant-metric-val" style={{ color: "#34D399" }}>
                        {Number(st.wallet_balance_iqd).toLocaleString("en-US")}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ flex: 1, padding: "6px 10px", fontSize: "12px" }}
                      onClick={() => void openDrawer(st.id)}
                    >
                      <Eye size={14} /> عرض ملف المتجر
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 10px", fontSize: "12px" }}
                      onClick={() => openEditModal(st)}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 10px", fontSize: "12px" }}
                      onClick={() => openPasswordModal(st)}
                      title="تغيير كلمة مرور المالك"
                    >
                      <KeyRound size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 10px", fontSize: "12px", borderColor: "var(--border-gold)" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openRowActionMenu(st, e.currentTarget);
                      }}
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CatalogToolsPanel stores={stores} onToast={showToast} />

      {/* ==================== STORE PROFILE DRAWER ==================== */}
      {drawerOpenId && (
        <div className="customer-drawer-backdrop" onClick={() => setDrawerOpenId(null)}>
          <aside className="customer-drawer rider-profile-drawer" onClick={(e) => e.stopPropagation()}>
            {drawerLoading || !drawerDetail ? (
              <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
                جارٍ تحميل ملف المطعم / المتجر...
              </div>
            ) : (
              <>
                <div className="mp-drawer-hero">
                  <div className="mp-drawer-topbar">
                    <div className="mp-drawer-title-pill">
                      <Store size={14} />
                      <span>عرض ملف المطعم / المتجر</span>
                    </div>
                    <button
                      type="button"
                      className="mp-drawer-close-btn"
                      onClick={() => setDrawerOpenId(null)}
                      title="إغلاق"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mp-drawer-identity">
                    <div className="mp-drawer-logo-shell">
                      <StoreLogo
                        logoUrl={drawerDetail.logo_display_url}
                        storeType={drawerDetail.store_type}
                        name={drawerDetail.name_ar}
                        size={70}
                      />
                      <span
                        className={`rider-online-dot ${drawerDetail.is_active && drawerDetail.is_accepting_orders ? "online" : ""}`}
                        title={drawerDetail.is_accepting_orders ? "يستقبل الطلبات" : "مغلق للطلبات"}
                      />
                      <label
                        className="rider-avatar-edit-btn"
                        title={uploadingLogo ? "جارٍ الرفع..." : "تغيير شعار المتجر"}
                      >
                        <Camera size={12} />
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingLogo}
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void handleQuickLogoUpload(drawerDetail.id, f);
                          }}
                        />
                      </label>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 900, color: "#FFFFFF", letterSpacing: "-0.2px" }}>
                          {drawerDetail.name_ar}
                        </h3>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 800,
                            background: "rgba(255, 199, 0, 0.18)",
                            color: "#FFC700",
                            border: "1px solid rgba(255, 199, 0, 0.35)",
                          }}
                        >
                          {getStoreTypeMeta(drawerDetail.store_type).label}
                        </span>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 800,
                            background: drawerDetail.is_active ? "rgba(16, 185, 129, 0.2)" : "rgba(239, 68, 68, 0.22)",
                            color: drawerDetail.is_active ? "#6EE7B7" : "#FCA5A5",
                            border: `1px solid ${drawerDetail.is_active ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.4)"}`,
                          }}
                        >
                          {drawerDetail.is_active ? "● متجر فعال" : "● متجر موقوف"}
                        </span>
                        {drawerDetail.is_featured && (
                          <span
                            style={{
                              padding: "3px 9px",
                              borderRadius: "999px",
                              fontSize: "11px",
                              fontWeight: 800,
                              background: "#FFC700",
                              color: "#0A1D42",
                            }}
                          >
                            ⭐ مميز
                          </span>
                        )}
                      </div>

                      <div className="mp-drawer-meta-row">
                        <span className="mp-drawer-meta-chip">
                          <Users size={12} color="#FFC700" />
                          {drawerDetail.owner_name || "بدون اسم مالك"}
                        </span>
                        <span className="mp-drawer-meta-chip" style={{ direction: "ltr" }}>
                          <Phone size={12} color="#FFC700" />
                          {drawerDetail.owner_phone}
                        </span>
                        <span className="mp-drawer-meta-chip" style={{ color: "#FFC700" }}>
                          <Star size={12} fill="#FFC700" color="#FFC700" />
                          {Number(drawerDetail.rating_avg || 0).toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mp-drawer-toolbar">
                  <div className="mp-drawer-actions-row">
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ padding: "7px 14px", fontSize: "12px", borderRadius: "10px" }}
                      onClick={() => openEditModal(drawerDetail)}
                    >
                      <Pencil size={13} /> تعديل البيانات
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "7px 12px", fontSize: "12px", borderRadius: "10px" }}
                      onClick={() => openPasswordModal(drawerDetail)}
                    >
                      <KeyRound size={13} /> كلمة المرور
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "7px 12px", fontSize: "12px", borderRadius: "10px" }}
                      onClick={() => void handleToggleAcceptingOrders(drawerDetail)}
                    >
                      <Activity size={13} />
                      {drawerDetail.is_accepting_orders ? "إغلاق الطلبات" : "فتح الطلبات"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "7px 12px", fontSize: "12px", borderRadius: "10px" }}
                      onClick={() => {
                        if (drawerDetail.is_active) {
                          setSuspendReason(drawerDetail.suspension_reason || "");
                          setSuspendTarget(drawerDetail);
                        } else {
                          void handleToggleStoreAccount(drawerDetail, { is_active: true });
                        }
                      }}
                    >
                      {drawerDetail.is_active ? <ShieldOff size={13} /> : <ShieldCheck size={13} />}
                      {drawerDetail.is_active ? "إيقاف الحساب" : "تفعيل الحساب"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "7px 12px", fontSize: "12px", borderRadius: "10px", marginInlineStart: "auto" }}
                      onClick={() => setDeleteTarget(drawerDetail)}
                    >
                      <Trash2 size={13} /> حذف
                    </button>
                  </div>

                  <div className="mp-drawer-tabs">
                    {[
                      { code: "overview", label: "نظرة عامة", icon: LayoutGrid, count: null },
                      { code: "wallet", label: "المحفظة", icon: Wallet, count: null },
                      { code: "orders", label: "الطلبات والإشعارات", icon: Bell, count: drawerDetail.recent_orders.length },
                    ].map((dt) => {
                      const TabIcon = dt.icon;
                      return (
                        <button
                          key={dt.code}
                          type="button"
                          className={`mp-drawer-tab ${drawerTab === dt.code ? "active" : ""}`}
                          onClick={() => setDrawerTab(dt.code as typeof drawerTab)}
                        >
                          <TabIcon size={14} />
                          <span>{dt.label}</span>
                          {dt.count !== null && <span className="mp-drawer-tab-count">{dt.count}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="customer-drawer-body">
                  {/* TAB 1: OVERVIEW */}
                  {drawerTab === "overview" && (
                    <>
                      <div className="mp-kpi-grid">
                        <div className="mp-kpi-card" style={{ ["--mp-accent" as string]: "#0A2351" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-secondary)" }}>الطلبات والمكتملة</span>
                            <span style={{ width: "34px", height: "34px", borderRadius: "10px", background: "rgba(10,35,81,0.1)", color: "#0A2351", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              <Package size={16} />
                            </span>
                          </div>
                          <div style={{ fontSize: "24px", fontWeight: 900 }}>{drawerDetail.orders_count}</div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 700 }}>
                            مكتملة: {drawerDetail.completed_orders_count}
                          </div>
                        </div>

                        <div className="mp-kpi-card" style={{ ["--mp-accent" as string]: "#10B981" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-secondary)" }}>إجمالي المبيعات</span>
                            <span style={{ width: "34px", height: "34px", borderRadius: "10px", background: "rgba(16,185,129,0.14)", color: "#10B981", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              <Wallet size={16} />
                            </span>
                          </div>
                          <div style={{ fontSize: "22px", fontWeight: 900, color: "#10B981" }}>
                            {formatIQD(drawerDetail.total_sales_iqd)}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 700 }}>
                            الطلبات المكتملة والمسلمة
                          </div>
                        </div>

                        <div className="mp-kpi-card" style={{ ["--mp-accent" as string]: "#0EA5E9" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-secondary)" }}>الرصيد المتاح للمتجر</span>
                            <span style={{ width: "34px", height: "34px", borderRadius: "10px", background: "rgba(14,165,233,0.14)", color: "#0EA5E9", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              <Wallet size={16} />
                            </span>
                          </div>
                          <div style={{ fontSize: "22px", fontWeight: 900, color: "#0EA5E9" }}>
                            {formatIQD(drawerDetail.wallet.available_balance_iqd)}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 700 }}>
                            المعلق: {formatIQD(drawerDetail.wallet.held_balance_iqd)}
                          </div>
                        </div>

                        <div className="mp-kpi-card" style={{ ["--mp-accent" as string]: "#F59E0B" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-secondary)" }}>التكوين التشغيلي</span>
                            <span style={{ width: "34px", height: "34px", borderRadius: "10px", background: "rgba(245,158,11,0.14)", color: "#D97706", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              <GitBranch size={16} />
                            </span>
                          </div>
                          <div style={{ fontSize: "18px", fontWeight: 900 }}>
                            {drawerDetail.branches.length} فروع · {drawerDetail.products.length} منتج
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 700 }}>
                            طاقم الموظفين النشط: {drawerDetail.staff_count}
                          </div>
                        </div>
                      </div>

                      <div className="mp-info-panel">
                        <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 900, marginBottom: "12px" }}>
                          <Building2 size={15} color="#D97706" />
                          <span>بيانات المتجر والمالك</span>
                        </div>
                        <div className="mp-info-grid">
                          <div className="mp-info-cell">
                            <span className="rider-info-label">اسم المالك وحالة الدخول</span>
                            <span className="rider-info-value">
                              {drawerDetail.owner_name || "—"} ·{" "}
                              <span style={{ color: drawerDetail.owner_is_active ? "#10B981" : "#EF4444" }}>
                                {drawerDetail.owner_is_active ? "الحساب نشط" : "الحساب موقوف"}
                              </span>
                            </span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">هاتف المتجر / الطوارئ</span>
                            <span className="rider-info-value" style={{ direction: "ltr", textAlign: "end" }}>
                              {drawerDetail.phone || drawerDetail.owner_phone}
                            </span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">البريد الإلكتروني للمالك</span>
                            <span className="rider-info-value" style={{ direction: "ltr", textAlign: "end" }}>
                              <Mail size={12} style={{ verticalAlign: "middle", marginInlineEnd: "5px", opacity: 0.7 }} />
                              {drawerDetail.owner_email || "—"}
                            </span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">رقم الإجازة / السجل التجاري</span>
                            <span className="rider-info-value">{drawerDetail.license_ref || "غير مسجل"}</span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">نسبة المبيعات على المنتجات</span>
                            <span className="rider-info-value">
                              {drawerDetail.sales_markup_enabled ? (
                                <span style={{ color: "#10B981", fontWeight: 900 }}>
                                  مفعّلة (+{Number(drawerDetail.sales_markup_percent || 0)}%)
                                </span>
                              ) : (
                                <span style={{ color: "var(--text-secondary)" }}>متوقفة (0%)</span>
                              )}
                            </span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">نسبة العمولة المخصصة</span>
                            <span className="rider-info-value">
                              {drawerDetail.commission_rate_percent !== null && drawerDetail.commission_rate_percent !== ""
                                ? `${drawerDetail.commission_rate_percent}%`
                                : "حسب القاعدة العامة للمنصة"}
                            </span>
                          </div>
                          <div className="mp-info-cell">
                            <span className="rider-info-label">تاريخ الانضمام</span>
                            <span className="rider-info-value">
                              <Calendar size={12} style={{ verticalAlign: "middle", marginInlineEnd: "5px", opacity: 0.7 }} />
                              {new Date(drawerDetail.created_at).toLocaleString("ar-IQ")}
                            </span>
                          </div>
                        </div>
                      </div>

                      {drawerDetail.description_ar && (
                        <div className="mp-info-panel">
                          <span className="rider-info-label" style={{ display: "block", marginBottom: "6px" }}>نبذة ووصف المطعم / المتجر</span>
                          <span className="rider-info-value" style={{ fontWeight: 500, lineHeight: 1.7 }}>
                            {drawerDetail.description_ar}
                          </span>
                        </div>
                      )}

                      {drawerDetail.suspension_reason && (
                        <div className="rider-callout red">
                          <strong>سبب الإيقاف / التعليق</strong>
                          <span>{drawerDetail.suspension_reason}</span>
                        </div>
                      )}
                      {drawerDetail.admin_notes && (
                        <div className="rider-callout slate">
                          <strong>ملاحظات الإدارة الداخلية</strong>
                          <span>{drawerDetail.admin_notes}</span>
                        </div>
                      )}
                    </>
                  )}

                  {/* TAB 2: BRANCHES & HOURS */}
                  {drawerTab === "branches" && (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                        <strong style={{ fontSize: "14px" }}>فروع المتجر ({drawerDetail.branches.length})</strong>
                        <button type="button" className="btn btn-yellow" style={{ padding: "6px 12px", fontSize: "12.5px" }} onClick={openCreateBranchModal}>
                          <Plus size={14} /> إضافة فرع جديد
                        </button>
                      </div>

                      {drawerDetail.branches.length === 0 ? (
                        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-secondary)" }}>
                          لا توجد فروع مسجلة لهذا المتجر حتى الآن.
                        </div>
                      ) : (
                        drawerDetail.branches.map((br) => {
                          const branchMgr = drawerDetail.staff.find((s) => s.branch === br.id && s.is_active)
                            ?? drawerDetail.staff.find((s) => s.branch === br.id);
                          return (
                          <div key={br.id} className="panel-card" style={{ padding: "12px 14px", gap: "8px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", flexWrap: "wrap" }}>
                              <div>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                  <strong style={{ fontSize: "14.5px" }}>{br.name}</strong>
                                  <span className={`status-badge ${br.is_paused ? "badge-red" : "badge-green"}`}>
                                    {br.is_paused ? "متوقف مؤقتاً" : "يعمل"}
                                  </span>
                                </div>
                                <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                                  <MapPin size={12} style={{ verticalAlign: "middle", marginInlineEnd: "4px" }} />
                                  {br.city_name_ar} · {br.address_text}
                                </div>
                                {branchMgr && (
                                  <div style={{ fontSize: "11.5px", color: "#1D4ED8", marginTop: "4px", display: "flex", alignItems: "center", gap: "6px" }}>
                                    <KeyRound size={12} />
                                    <span>حساب الفرع: <strong>{branchMgr.user_name || "مدير الفرع"}</strong> (<span dir="ltr">{branchMgr.user_phone}</span>)</span>
                                  </div>
                                )}
                              </div>
                              <div style={{ fontSize: "12px", color: "var(--text-secondary)", textAlign: "end" }}>
                                <div>أجرة التوصيل: <strong>{formatIQD(br.delivery_fee_iqd)}</strong></div>
                                <div>الحد الأدنى: {formatIQD(br.min_order_iqd)} · التحضير: {br.prep_time_minutes} د</div>
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", paddingTop: "4px" }}>
                              <button
                                type="button"
                                className={`btn ${br.is_paused ? "btn-yellow" : "btn-ghost"}`}
                                style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                onClick={() => void handleToggleBranchPause(br.id)}
                              >
                                {br.is_paused ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                                {br.is_paused ? "استئناف الفرع" : "إيقاف مؤقت"}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                onClick={() => openEditBranchModal(br)}
                              >
                                <Pencil size={12} /> تعديل
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 10px", fontSize: "11.5px", borderColor: "var(--border-gold)", color: "#FFC700" }}
                                onClick={() => openHoursModal(br)}
                              >
                                <Clock size={12} /> أوقات الدوام ({br.hours?.length ?? 0}/7)
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: "4px 10px", fontSize: "11.5px", marginInlineStart: "auto" }}
                                onClick={() => void handleDeleteBranch(br)}
                              >
                                <Trash2 size={12} /> حذف
                              </button>
                            </div>
                          </div>
                          );
                        })
                      )}
                    </>
                  )}

                  {/* TAB 3: PRODUCTS & CATALOG */}
                  {drawerTab === "products" && (
                    <>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                        <div style={{ position: "relative", flex: 1, minWidth: "180px" }}>
                          <Search
                            size={14}
                            style={{
                              position: "absolute",
                              top: "50%",
                              insetInlineStart: "10px",
                              transform: "translateY(-50%)",
                              color: "var(--text-secondary)",
                            }}
                          />
                          <input
                            className="form-control"
                            style={{ minHeight: "36px", paddingInlineStart: "30px" }}
                            placeholder="بحث في منتجات المتجر..."
                            value={productSearch}
                            onChange={(e) => setProductSearch(e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          style={{ padding: "6px 12px", fontSize: "12.5px" }}
                          onClick={openCreateProductModal}
                        >
                          <Plus size={14} /> إضافة منتج
                        </button>
                      </div>

                      {filteredProducts.length === 0 ? (
                        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--text-secondary)" }}>
                          لا توجد منتجات مطابقة في كتالوج هذا المتجر.
                        </div>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>المنتج</th>
                              <th>التصنيف</th>
                              <th>السعر</th>
                              <th>التوفر</th>
                              <th>إدارة</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredProducts.map((p) => (
                              <tr key={p.id}>
                                <td>
                                  <strong>{p.name_ar}</strong>
                                  {p.name_en && (
                                    <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{p.name_en}</div>
                                  )}
                                </td>
                                <td>{p.category_name_ar}</td>
                                <td>
                                  <div>{formatIQD(p.sale_price_iqd ?? p.base_price_iqd)}</div>
                                  {p.sale_price_iqd != null && (
                                    <div style={{ fontSize: "11px", textDecoration: "line-through", color: "var(--text-secondary)" }}>
                                      {formatIQD(p.base_price_iqd)}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className={`status-badge ${p.is_available ? "badge-green" : "badge-red"}`}
                                    style={{ border: "none", cursor: "pointer" }}
                                    onClick={() => void handleToggleProductAvailable(p)}
                                  >
                                    {p.is_available ? "متوفر" : "غير متوفر"}
                                  </button>
                                </td>
                                <td>
                                  <div style={{ display: "flex", gap: "5px" }}>
                                    <button
                                      type="button"
                                      className="icon-action-btn"
                                      title="تعديل"
                                      onClick={() => openEditProductModal(p)}
                                    >
                                      <Pencil size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-action-btn danger"
                                      title="حذف"
                                      onClick={() => void handleDeleteProduct(p)}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </>
                  )}

                  {/* TAB 4: STAFF */}
                  {drawerTab === "staff" && (
                    <>
                      <form onSubmit={handleAddStaff} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>إضافة موظف / مشغل طلبات للمتجر</strong>
                        <div className="form-grid-2">
                          <input
                            className="form-control"
                            placeholder="الاسم الكامل للموظف *"
                            value={staffFullName}
                            onChange={(e) => setStaffFullName(e.target.value)}
                            required
                          />
                          <input
                            className="form-control"
                            style={{ direction: "ltr" }}
                            placeholder="رقم الهاتف *"
                            value={staffPhone}
                            onChange={(e) => setStaffPhone(e.target.value)}
                            required
                          />
                          <select
                            className="form-control"
                            value={staffRole}
                            onChange={(e) => setStaffRole(e.target.value as MerchantStaffRecord["staff_role"])}
                          >
                            <option value="MANAGER">مدير متجر / فرع</option>
                            <option value="CATALOG_EDITOR">محرر منتجات وأسعار</option>
                            <option value="ORDER_OPERATOR">مشغل واستقبال طلبات</option>
                          </select>
                          <select
                            className="form-control"
                            value={staffBranchId}
                            onChange={(e) => setStaffBranchId(e.target.value)}
                          >
                            <option value="">كل الفروع (صلاحية شاملة)</option>
                            {drawerDetail.branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="password"
                          className="form-control"
                          style={{ direction: "ltr" }}
                          placeholder="كلمة مرور مبدئية (اختياري، 8 أحرف على الأقل)"
                          value={staffPassword}
                          onChange={(e) => setStaffPassword(e.target.value)}
                        />
                        <button type="submit" className="btn btn-yellow" disabled={addingStaff}>
                          {addingStaff ? "جارٍ الإضافة..." : "إضافة الموظف للمتجر"}
                        </button>
                      </form>

                      {drawerDetail.staff.length === 0 ? (
                        <div style={{ padding: "20px 0", textAlign: "center", color: "var(--text-secondary)" }}>
                          لا يوجد موظفون مضافون لهذا المتجر بعد.
                        </div>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>الموظف</th>
                              <th>الصلاحية</th>
                              <th>الحالة</th>
                              <th>إجراءات</th>
                            </tr>
                          </thead>
                          <tbody>
                            {drawerDetail.staff.map((m) => (
                              <tr key={m.id}>
                                <td>
                                  <strong>{m.user_name || "بدون اسم"}</strong>
                                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "start" }}>
                                    {m.user_phone}
                                  </div>
                                </td>
                                <td>{STAFF_ROLE_AR[m.staff_role] ?? m.staff_role}</td>
                                <td>
                                  <span className={`status-badge ${m.is_active ? "badge-green" : "badge-red"}`}>
                                    {m.is_active ? "فعال" : "موقوف"}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ display: "flex", gap: "5px" }}>
                                    <button
                                      type="button"
                                      className="btn btn-ghost"
                                      style={{ padding: "3px 8px", fontSize: "11px" }}
                                      onClick={() => void handleToggleStaffActive(m)}
                                    >
                                      {m.is_active ? "إيقاف" : "تفعيل"}
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-action-btn danger"
                                      title="إزالة"
                                      onClick={() => void handleDeleteStaff(m)}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </>
                  )}

                  {/* TAB 5: WALLET */}
                  {drawerTab === "wallet" && (
                    <>
                      <div className="rider-wallet-hero">
                        <div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 700 }}>
                            رصيد المتجر المتاح للتسوية
                          </div>
                          <div style={{ fontSize: "24px", fontWeight: 800, color: "#34D399", marginTop: "2px" }}>
                            {formatIQD(drawerDetail.wallet.available_balance_iqd)}
                          </div>
                        </div>
                        <div style={{ textAlign: "end" }}>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>الرصيد المعلّق</div>
                          <strong style={{ fontSize: "15px" }}>{formatIQD(drawerDetail.wallet.held_balance_iqd)}</strong>
                        </div>
                      </div>

                      <form onSubmit={handleWalletAdjust} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>تعديل رصيد محفظة المتجر (قيد مالي)</strong>
                        <div className="form-grid-2">
                          <select
                            className="form-control"
                            value={walletEntryType}
                            onChange={(e) => setWalletEntryType(e.target.value as typeof walletEntryType)}
                          >
                            <option value="CREDIT">إيداع مستحقات (+)</option>
                            <option value="DEBIT">خصم / استقطاع (-)</option>
                            <option value="TOPUP">شحن رصيد (+)</option>
                            <option value="SETTLEMENT">تسوية مالية (+)</option>
                            <option value="ADJUSTMENT">تعديل إداري (+)</option>
                          </select>
                          <input
                            type="number"
                            className="form-control"
                            placeholder="المبلغ (د.ع)"
                            value={walletAmount}
                            onChange={(e) => setWalletAmount(e.target.value)}
                            required
                          />
                        </div>
                        <input
                          className="form-control"
                          placeholder="سبب التسوية أو رقم الحوالة..."
                          value={walletDesc}
                          onChange={(e) => setWalletDesc(e.target.value)}
                          required
                        />
                        <button type="submit" className="btn btn-yellow" disabled={adjustingWallet}>
                          {adjustingWallet ? "جارٍ التنفيذ..." : "تنفيذ القيد المالي"}
                        </button>
                      </form>

                      {drawerDetail.wallet.recent_ledger.length > 0 && (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>النوع</th>
                              <th>المبلغ</th>
                              <th>الوصف</th>
                              <th>الرصيد بعد</th>
                            </tr>
                          </thead>
                          <tbody>
                            {drawerDetail.wallet.recent_ledger.map((entry) => (
                              <tr key={entry.id}>
                                <td>{LEDGER_TYPE_AR[entry.entry_type] || entry.entry_type}</td>
                                <td style={{ color: entry.amount_iqd >= 0 ? "#34D399" : "#F87171", fontWeight: 700 }}>
                                  {formatIQD(entry.amount_iqd)}
                                </td>
                                <td>{entry.description}</td>
                                <td>{formatIQD(entry.balance_after_iqd)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </>
                  )}

                  {/* TAB 6: ORDERS, NOTIFICATIONS & SESSIONS */}
                  {drawerTab === "orders" && (
                    <>
                      <div className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>أحدث الطلبات الواردة للمتجر</strong>
                        {drawerDetail.recent_orders.length === 0 ? (
                          <div style={{ color: "var(--text-secondary)", fontSize: "12.5px" }}>
                            لا توجد طلبات مسجلة لهذا المتجر حتى الآن.
                          </div>
                        ) : (
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>الطلب</th>
                                <th>العميل / الفرع</th>
                                <th>الإجمالي</th>
                                <th>الحالة</th>
                              </tr>
                            </thead>
                            <tbody>
                              {drawerDetail.recent_orders.map((o) => {
                                const st = ORDER_STATUS_AR[o.status] ?? { label: o.status, cls: "badge-slate" };
                                return (
                                  <tr key={o.id}>
                                    <td><strong>#{o.order_number}</strong></td>
                                    <td>{o.customer_name} · {o.branch_name}</td>
                                    <td>{formatIQD(o.total_iqd)}</td>
                                    <td><span className={`status-badge ${st.cls}`}>{st.label}</span></td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>

                      <form onSubmit={handleSendNotif} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>
                          <Bell size={14} style={{ verticalAlign: "middle" }} /> إرسال إشعار مباشر لمالك المتجر
                        </strong>
                        <select
                          className="form-control"
                          value={notifChannel}
                          onChange={(e) => setNotifChannel(e.target.value as typeof notifChannel)}
                        >
                          <option value="PUSH">إشعار تطبيق (Push)</option>
                          <option value="SMS">رسالة نصية (SMS)</option>
                          <option value="EMAIL">بريد إلكتروني</option>
                        </select>
                        <input
                          className="form-control"
                          placeholder="عنوان الإشعار..."
                          value={notifTitle}
                          onChange={(e) => setNotifTitle(e.target.value)}
                          required
                        />
                        <textarea
                          rows={2}
                          className="form-control"
                          style={{ minHeight: "60px" }}
                          placeholder="نص الرسالة..."
                          value={notifBody}
                          onChange={(e) => setNotifBody(e.target.value)}
                          required
                        />
                        <button type="submit" className="btn btn-yellow" disabled={sendingNotif}>
                          {sendingNotif ? "جارٍ الإرسال..." : "إرسال الإشعار"}
                        </button>
                      </form>

                      <div className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: "13.5px" }}>جلسات دخول المالك ({drawerDetail.sessions.length})</strong>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ padding: "4px 10px", fontSize: "11.5px" }}
                            onClick={() => void handleRevokeSessions(drawerDetail.id)}
                          >
                            إنهاء جميع الجلسات
                          </button>
                        </div>
                        {drawerDetail.sessions.length === 0 ? (
                          <div style={{ color: "var(--text-secondary)", fontSize: "12.5px" }}>
                            لا توجد جلسات دخول مسجلة لحساب المالك.
                          </div>
                        ) : (
                          drawerDetail.sessions.map((s) => (
                            <div key={s.id} className="rider-session-card">
                              <span>{s.device_platform || s.device_id || "جهاز غير معروف"} · {s.ip_address || "—"}</span>
                              <span className={`status-badge ${s.is_valid ? "badge-green" : "badge-slate"}`}>
                                {s.is_valid ? "نشطة" : "منتهية"}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* ==================== CREATE / EDIT STORE MODAL ==================== */}
      {formModalOpen && (
        <div className="modal-backdrop" onClick={() => setFormModalOpen(false)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "740px", padding: 0, overflow: "hidden", borderRadius: "24px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSaveForm} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              {/* Executive Navy Header */}
              <div
                style={{
                  background: "linear-gradient(135deg, #071733 0%, #0D2554 58%, #163775 100%)",
                  color: "#FFFFFF",
                  padding: "18px 24px",
                  borderBottom: "3px solid #FFC700",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "14px",
                      background: "rgba(255, 199, 0, 0.16)",
                      border: "1px solid rgba(255, 199, 0, 0.4)",
                      color: "#FFC700",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Store size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#FFFFFF" }}>
                      {editingStore ? `تعديل بيانات: ${editingStore.name_ar}` : "إضافة مطعم أو متجر جديد"}
                    </h3>
                    <div style={{ fontSize: "12px", color: "#CBD5E1", marginTop: "2px" }}>
                      {editingStore
                        ? "تحديث بيانات المتجر، نسبة المبيعات، وحساب المالك"
                        : "أدخل بيانات المتجر الأساسية، التسعير، وحساب الدخول والفرع الرئيسي"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="mp-drawer-close-btn"
                  onClick={() => setFormModalOpen(false)}
                  title="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal-body" style={{ padding: "20px 24px", gap: "16px", background: "var(--bg-soft, #F8FAFC)" }}>
                {formError && <div className="toast-banner error">{formError}</div>}

                {/* SECTION 1: Visual Identity & Core Store Info */}
                <div
                  style={{
                    background: "var(--bg-surface, #FFFFFF)",
                    borderRadius: "16px",
                    border: "1px solid var(--border, #E2E8F0)",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                    <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "rgba(10,35,81,0.08)", color: "#0A2351", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      <Building2 size={14} />
                    </span>
                    <span>الهوية والبيانات الأساسية</span>
                  </div>

                  {/* Logo upload strip */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      padding: "12px 14px",
                      borderRadius: "14px",
                      background: "var(--bg-soft, #F8FAFC)",
                      border: "1px dashed var(--border, #CBD5E1)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <StoreLogo
                        logoUrl={removeLogoFlag ? "" : logoPreviewUrl}
                        storeType={formState.store_type}
                        name={formState.name_ar}
                        size={54}
                      />
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 800 }}>شعار المطعم / المتجر</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                          اختياري — تظهر أيقونة القسم تلقائياً في حال عدم الرفع
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <label
                        className="btn btn-yellow"
                        style={{ padding: "6px 12px", fontSize: "12px", borderRadius: "10px", display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}
                      >
                        <Camera size={14} /> اختيار شعار
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setLogoFile(file);
                            setLogoPreviewUrl(URL.createObjectURL(file));
                            setRemoveLogoFlag(false);
                          }}
                        />
                      </label>
                      {logoPreviewUrl && !removeLogoFlag && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "6px 10px", fontSize: "12px", borderRadius: "10px" }}
                          onClick={() => {
                            setLogoFile(null);
                            setLogoPreviewUrl("");
                            setRemoveLogoFlag(true);
                          }}
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">اسم المطعم / المتجر (بالعربي) *</label>
                      <input
                        className="form-control"
                        placeholder="مثلاً: مطعم دجلة المشوي"
                        value={formState.name_ar}
                        onChange={(e) => setFormState((s) => ({ ...s, name_ar: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">الاسم الإنجليزي</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="Dijlah Grill"
                        value={formState.name_en || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, name_en: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">الأقسام *</label>
                      <select
                        className="form-control"
                        value={formState.section_key || formState.store_type}
                        onChange={(e) => {
                          const chosenKey = e.target.value;
                          const matched = dynamicSections.find((sec) => sec.key === chosenKey);
                          setFormState((s) => ({
                            ...s,
                            section_key: chosenKey,
                            store_type: matched ? matched.storeType : "OTHER",
                          }));
                        }}
                      >
                        {dynamicSections.map((sec) => (
                          <option key={sec.key} value={sec.key}>
                            {sec.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">هاتف المتجر / الطلبات</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="07800000000"
                        value={formState.phone || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">حالة اعتماد التاجر</label>
                      <select
                        className="form-control"
                        value={formState.merchant_status || "ACTIVE"}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            merchant_status: e.target.value as AdminMerchantWritePayload["merchant_status"],
                          }))
                        }
                      >
                        <option value="ACTIVE">معتمد وفعال</option>
                        <option value="PENDING_REVIEW">بانتظار المراجعة</option>
                        <option value="SUSPENDED">موقوف</option>
                        <option value="REJECTED">مرفوض</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">وصف قصير</label>
                      <input
                        className="form-control"
                        placeholder="مختص بالمشويات العراقية والعصائر..."
                        value={formState.description_ar || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, description_ar: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Sales Markup & Commission Pricing Card */}
                {(() => {
                  const markupOn = Boolean(formState.sales_markup_enabled);
                  const markupPct = Math.max(0, Number(formState.sales_markup_percent || 0));
                  const sampleBase = 3000;
                  const sampleExtra = Math.round((sampleBase * markupPct) / 100);
                  const sampleFinal = sampleBase + sampleExtra;
                  return (
                    <div
                      style={{
                        background: "var(--bg-surface, #FFFFFF)",
                        borderRadius: "16px",
                        border: markupOn ? "1.5px solid #FFC700" : "1px solid var(--border, #E2E8F0)",
                        padding: "16px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                        boxShadow: markupOn ? "0 6px 20px rgba(255, 199, 0, 0.14)" : "none",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ width: "28px", height: "28px", borderRadius: "9px", background: "rgba(255,199,0,0.2)", color: "#92400E", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                            <Wallet size={15} />
                          </span>
                          <div>
                            <div style={{ fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                              نسبة المبيعات على المنتجات والتسعير
                            </div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                              إضافة نسبة مئوية تلقائية على أسعار منتجات المطعم لصالح المنصة
                            </div>
                          </div>
                        </div>

                        {/* Interactive Toggle Switch Button */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={markupOn}
                          onClick={() =>
                            setFormState((s) => ({
                              ...s,
                              sales_markup_enabled: !s.sales_markup_enabled,
                              sales_markup_percent:
                                !s.sales_markup_enabled && (!s.sales_markup_percent || Number(s.sales_markup_percent) <= 0)
                                  ? 30
                                  : s.sales_markup_percent,
                            }))
                          }
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "5px 12px 5px 8px",
                            borderRadius: "999px",
                            border: `1.5px solid ${markupOn ? "#10B981" : "#CBD5E1"}`,
                            background: markupOn ? "#DCFCE7" : "#F1F5F9",
                            color: markupOn ? "#15803D" : "#475569",
                            fontSize: "12px",
                            fontWeight: 900,
                            cursor: "pointer",
                            fontFamily: "inherit",
                            transition: "all 0.2s ease",
                          }}
                        >
                          <span
                            style={{
                              width: "34px",
                              height: "20px",
                              borderRadius: "999px",
                              background: markupOn ? "#10B981" : "#94A3B8",
                              position: "relative",
                              display: "inline-block",
                              transition: "background 0.2s ease",
                            }}
                          >
                            <span
                              style={{
                                position: "absolute",
                                top: "2px",
                                left: markupOn ? "16px" : "2px",
                                width: "16px",
                                height: "16px",
                                borderRadius: "50%",
                                background: "#FFFFFF",
                                boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
                                transition: "left 0.2s ease",
                              }}
                            />
                          </span>
                          <span>{markupOn ? "مفعّلة (تشغيل)" : "متوقفة (إيقاف)"}</span>
                        </button>
                      </div>

                      <div className="form-grid-2">
                        <div className="form-field">
                          <label className="form-label">نسبة المبيعات (%)</label>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="500"
                              disabled={!markupOn}
                              className="form-control"
                              style={{
                                direction: "ltr",
                                fontWeight: 800,
                                opacity: markupOn ? 1 : 0.55,
                                cursor: markupOn ? "text" : "not-allowed",
                              }}
                              placeholder="مثلاً: 30"
                              value={formState.sales_markup_percent ?? 0}
                              onChange={(e) =>
                                setFormState((s) => ({ ...s, sales_markup_percent: e.target.value }))
                              }
                            />
                            <span style={{ fontSize: "13px", fontWeight: 900, color: "#0A2351" }}>%</span>
                          </div>
                          {markupOn && (
                            <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", marginTop: "6px" }}>
                              {[10, 15, 20, 25, 30, 40].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setFormState((s) => ({ ...s, sales_markup_percent: preset }))}
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: "999px",
                                    border: Number(formState.sales_markup_percent) === preset ? "1px solid #0A2351" : "1px solid #E2E8F0",
                                    background: Number(formState.sales_markup_percent) === preset ? "#0A2351" : "#F8FAFC",
                                    color: Number(formState.sales_markup_percent) === preset ? "#FFC700" : "#475569",
                                    fontSize: "11px",
                                    fontWeight: 800,
                                    cursor: "pointer",
                                    fontFamily: "inherit",
                                  }}
                                >
                                  {preset}%
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="form-field">
                          <label className="form-label">نسبة عمولة مخصصة (%) — اختياري</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            className="form-control"
                            style={{ direction: "ltr" }}
                            placeholder="افتراضي المنصة"
                            value={formState.commission_rate_percent ?? ""}
                            onChange={(e) =>
                              setFormState((s) => ({ ...s, commission_rate_percent: e.target.value }))
                            }
                          />
                        </div>
                      </div>

                      {/* Live Markup Calculator Preview */}
                      <div
                        style={{
                          padding: "10px 13px",
                          borderRadius: "12px",
                          background: markupOn ? "#FFFBEB" : "var(--bg-soft, #F8FAFC)",
                          border: `1px solid ${markupOn ? "#FDE68A" : "var(--border, #E2E8F0)"}`,
                          fontSize: "12px",
                          color: markupOn ? "#92400E" : "var(--text-secondary)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "8px",
                        }}
                      >
                        {markupOn ? (
                          <>
                            <span>
                              مثال حي: منتج بسعر <strong>{formatIQD(sampleBase)}</strong> ← يُعرض للعميل بسعر{" "}
                              <strong style={{ color: "#0A2351", fontSize: "13px" }}>{formatIQD(sampleFinal)}</strong>
                            </span>
                            <span style={{ padding: "2px 9px", borderRadius: "999px", background: "#0A2351", color: "#FFC700", fontWeight: 900, fontSize: "11.5px" }}>
                              +{formatIQD(sampleExtra)} (+{markupPct}%)
                            </span>
                          </>
                        ) : (
                          <span>نسبة المبيعات متوقفة حالياً — ستظهر المنتجات للعميل بنفس سعر المطعم الأساسي دون زيادة.</span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* SECTION 3: Owner Account */}
                <div
                  style={{
                    background: "var(--bg-surface, #FFFFFF)",
                    borderRadius: "16px",
                    border: "1px solid var(--border, #E2E8F0)",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                    <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "rgba(10,35,81,0.08)", color: "#0A2351", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      <KeyRound size={14} />
                    </span>
                    <span>بيانات حساب مالك المتجر (لتسجيل الدخول)</span>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">اسم المالك / المدير</label>
                      <input
                        className="form-control"
                        value={formState.owner_name || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, owner_name: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">هاتف دخول المالك *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="07800000000"
                        value={formState.owner_phone}
                        onChange={(e) => setFormState((s) => ({ ...s, owner_phone: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">البريد الإلكتروني للمالك</label>
                      <input
                        type="email"
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={formState.owner_email || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, owner_email: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم الإجازة / السجل</label>
                      <input
                        className="form-control"
                        value={formState.license_ref || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, license_ref: e.target.value }))}
                      />
                    </div>
                  </div>

                  {!editingStore && (
                    <div className="form-field">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <label className="form-label" style={{ margin: 0 }}>كلمة مرور حساب المالك (اختياري)</label>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "3px 9px", fontSize: "11px", borderRadius: "8px" }}
                          onClick={() => {
                            setFormState((s) => ({ ...s, owner_password: generateStrongPassword() }));
                            setShowCreatePwd(true);
                          }}
                        >
                          ✨ توليد كلمة مرور قوية
                        </button>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                          height: "42px",
                          padding: "0 6px 0 12px",
                          borderRadius: "10px",
                          border: "1.5px solid var(--border, #CBD5E1)",
                          background: "var(--bg-surface, #FFFFFF)",
                        }}
                      >
                        <input
                          type={showCreatePwd ? "text" : "password"}
                          placeholder="اتركه فارغاً للدخول برمز OTP فقط"
                          value={formState.owner_password || ""}
                          onChange={(e) => setFormState((s) => ({ ...s, owner_password: e.target.value }))}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            height: "100%",
                            border: "none",
                            outline: "none",
                            background: "transparent",
                            color: "var(--text-primary, #0F172A)",
                            fontSize: "13.5px",
                            fontFamily: "inherit",
                            direction: "ltr",
                            textAlign: "left",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCreatePwd((v) => !v)}
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "8px",
                            border: "none",
                            background: "var(--bg-soft, #F1F5F9)",
                            color: "#0A2351",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            flexShrink: 0,
                          }}
                        >
                          {showCreatePwd ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* SECTION 4: Initial Main Branch (Create mode only) */}
                {!editingStore && (
                  <div
                    style={{
                      background: "var(--bg-surface, #FFFFFF)",
                      borderRadius: "16px",
                      border: "1px solid var(--border, #E2E8F0)",
                      padding: "16px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                      <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "rgba(10,35,81,0.08)", color: "#0A2351", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        <MapPin size={14} />
                      </span>
                      <span>الفرع الرئيسي الافتتاحي</span>
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">المحافظة</label>
                        <select
                          className="form-control"
                          value={formState.branch_city || ""}
                          onChange={(e) => {
                            const cid = e.target.value;
                            const cObj = cities.find((c) => c.id === cid);
                            const center = (cObj && CITY_CENTERS_BY_NAME[cObj.name_en]) || {
                              lat: "33.315200",
                              lng: "44.366100",
                            };
                            setFormState((s) => ({
                              ...s,
                              branch_city: cid,
                              branch_lat: center.lat,
                              branch_lng: center.lng,
                            }));
                          }}
                        >
                          <option value="">بدون إضافة فرع الآن</option>
                          {sortedCities.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name_ar}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label className="form-label">اسم الفرع</label>
                        <input
                          className="form-control"
                          value={formState.branch_name || ""}
                          onChange={(e) => setFormState((s) => ({ ...s, branch_name: e.target.value }))}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">العنوان</label>
                        <input
                          className="form-control"
                          placeholder="المنصور - شارع 14 رمضان"
                          value={formState.branch_address || ""}
                          onChange={(e) => setFormState((s) => ({ ...s, branch_address: e.target.value }))}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">أجرة التوصيل (د.ع)</label>
                        <input
                          type="number"
                          className="form-control"
                          value={formState.branch_delivery_fee_iqd ?? 2000}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, branch_delivery_fee_iqd: Number(e.target.value) }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* SECTION 5: Status Flags & Notes */}
                <div
                  style={{
                    background: "var(--bg-surface, #FFFFFF)",
                    borderRadius: "16px",
                    border: "1px solid var(--border, #E2E8F0)",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    {[
                      {
                        checked: Boolean(formState.is_active),
                        label: "المتجر فعال",
                        onChange: (v: boolean) => setFormState((s) => ({ ...s, is_active: v })),
                      },
                      {
                        checked: Boolean(formState.is_accepting_orders),
                        label: "يستقبل الطلبات",
                        onChange: (v: boolean) => setFormState((s) => ({ ...s, is_accepting_orders: v })),
                      },
                      {
                        checked: Boolean(formState.is_featured),
                        label: "متجر مميز ⭐",
                        onChange: (v: boolean) => setFormState((s) => ({ ...s, is_featured: v })),
                      },
                    ].map((flag, i) => (
                      <label
                        key={i}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "7px",
                          padding: "7px 12px",
                          borderRadius: "10px",
                          border: flag.checked ? "1px solid rgba(10,35,81,0.3)" : "1px solid var(--border, #E2E8F0)",
                          background: flag.checked ? "rgba(10,35,81,0.05)" : "var(--bg-soft, #F8FAFC)",
                          fontSize: "12.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={flag.checked}
                          onChange={(e) => flag.onChange(e.target.checked)}
                        />
                        <span>{flag.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="form-field">
                    <label className="form-label">ملاحظات الإدارة الداخلية</label>
                    <textarea
                      rows={2}
                      className="form-control"
                      style={{ minHeight: "56px" }}
                      placeholder="ملاحظات داخلية لفريق العمليات والمبيعات..."
                      value={formState.admin_notes || ""}
                      onChange={(e) => setFormState((s) => ({ ...s, admin_notes: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer" style={{ padding: "14px 24px", borderTop: "1px solid var(--border, #E2E8F0)" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setFormModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingForm} style={{ padding: "8px 20px", fontWeight: 900 }}>
                  {savingForm ? "جارٍ الحفظ..." : editingStore ? "حفظ التعديلات" : "إنشاء المتجر والحساب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== OWNER PASSWORD RESET MODAL ==================== */}
      {passwordTarget && (
        <div className="modal-backdrop" onClick={() => setPasswordTarget(null)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "480px", padding: 0, overflow: "hidden", borderRadius: "22px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleResetPassword} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              {/* Executive Navy Header */}
              <div
                style={{
                  background: "linear-gradient(135deg, #071733 0%, #0D2554 60%, #163775 100%)",
                  color: "#FFFFFF",
                  padding: "18px 22px",
                  borderBottom: "3px solid #FFC700",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "13px",
                      background: "rgba(255, 199, 0, 0.16)",
                      border: "1px solid rgba(255, 199, 0, 0.4)",
                      color: "#FFC700",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <KeyRound size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, color: "#FFFFFF" }}>
                      تغيير كلمة مرور المالك
                    </h3>
                    <div style={{ fontSize: "12px", color: "#CBD5E1", marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {passwordTarget.name_ar}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="mp-drawer-close-btn"
                  onClick={() => setPasswordTarget(null)}
                  title="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal-body" style={{ padding: "20px 22px", gap: "16px" }}>
                {/* Owner Account Card */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "12px 14px",
                    borderRadius: "14px",
                    background: "var(--bg-soft, #F8FAFC)",
                    border: "1px solid var(--border, #E2E8F0)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        width: "34px",
                        height: "34px",
                        borderRadius: "10px",
                        background: "rgba(10, 35, 81, 0.08)",
                        color: "#0A2351",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Users size={16} />
                    </span>
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 700 }}>حساب المالك</div>
                      <div style={{ fontSize: "13.5px", fontWeight: 800 }}>{passwordTarget.owner_name || "—"}</div>
                    </div>
                  </div>
                  <span
                    style={{
                      direction: "ltr",
                      fontSize: "12.5px",
                      fontWeight: 800,
                      padding: "4px 10px",
                      borderRadius: "999px",
                      background: "rgba(255, 199, 0, 0.16)",
                      color: "#92400E",
                      border: "1px solid rgba(255, 199, 0, 0.35)",
                    }}
                  >
                    {passwordTarget.owner_phone}
                  </span>
                </div>

                {/* New Password Input Group (Flexbox — zero overlap!) */}
                <div className="form-field" style={{ gap: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <label className="form-label" style={{ margin: 0, fontWeight: 800 }}>
                      كلمة المرور الجديدة *
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{
                        padding: "4px 10px",
                        fontSize: "11.5px",
                        borderRadius: "8px",
                        borderColor: "rgba(255, 199, 0, 0.55)",
                        background: "rgba(255, 199, 0, 0.1)",
                        color: "#92400E",
                        fontWeight: 800,
                      }}
                      onClick={() => {
                        setNewPassword(generateStrongPassword());
                        setShowPassword(true);
                      }}
                    >
                      ✨ توليد كلمة مرور قوية
                    </button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      height: "46px",
                      padding: "0 6px 0 12px",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border, #CBD5E1)",
                      background: "var(--bg-surface, #FFFFFF)",
                    }}
                  >
                    <input
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="أدخل كلمة المرور الجديدة (8 أحرف فأكثر)"
                      required
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: "100%",
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        color: "var(--text-primary, #0F172A)",
                        fontSize: "14px",
                        fontFamily: "inherit",
                        direction: "ltr",
                        textAlign: "left",
                        letterSpacing: showPassword ? "0.3px" : "2px",
                      }}
                    />
                    {newPassword && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(newPassword);
                          showToast("success", "تم نسخ كلمة المرور.");
                        }}
                        title="نسخ كلمة المرور"
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "8px",
                          border: "none",
                          background: "var(--bg-soft, #F1F5F9)",
                          color: "var(--text-secondary, #475569)",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        <Copy size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                      style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        border: "none",
                        background: "var(--bg-soft, #F1F5F9)",
                        color: "#0A2351",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {/* Live Password Strength Indicator */}
                  {newPassword.length > 0 && (() => {
                    const score =
                      (newPassword.length >= 8 ? 1 : 0) +
                      (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword) ? 1 : 0) +
                      (/\d/.test(newPassword) ? 1 : 0) +
                      (/[^A-Za-z0-9]/.test(newPassword) ? 1 : 0);
                    const meta =
                      score >= 3
                        ? { label: "قوية", color: "#10B981", width: "100%" }
                        : score === 2
                          ? { label: "متوسطة", color: "#F59E0B", width: "66%" }
                          : { label: "ضعيفة", color: "#EF4444", width: "33%" };
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
                        <div style={{ flex: 1, height: "5px", borderRadius: "999px", background: "var(--bg-soft, #E2E8F0)", overflow: "hidden" }}>
                          <div style={{ width: meta.width, height: "100%", borderRadius: "999px", background: meta.color, transition: "width 0.2s ease" }} />
                        </div>
                        <span style={{ fontSize: "11px", fontWeight: 800, color: meta.color }}>{meta.label}</span>
                      </div>
                    );
                  })()}
                </div>

                {/* Revoke Sessions Option */}
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "11px 13px",
                    borderRadius: "12px",
                    background: "rgba(255, 199, 0, 0.08)",
                    border: "1px solid rgba(255, 199, 0, 0.3)",
                    fontSize: "12.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={revokeSessionsOnPwd}
                    onChange={(e) => setRevokeSessionsOnPwd(e.target.checked)}
                  />
                  <span>إنهاء جميع جلسات الدخول النشطة للمالك فوراً</span>
                </label>
              </div>

              <div className="modal-footer" style={{ padding: "14px 22px", borderTop: "1px solid var(--border, #E2E8F0)" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setPasswordTarget(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingPassword} style={{ padding: "8px 18px", fontWeight: 800 }}>
                  {savingPassword ? "جارٍ التحديث..." : "حفظ كلمة المرور"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SUSPEND REASON MODAL ==================== */}
      {suspendTarget && (
        <div className="modal-backdrop" onClick={() => setSuspendTarget(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "460px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px" }}>إيقاف المتجر وحساب المالك: {suspendTarget.name_ar}</h3>
              <button type="button" className="icon-action-btn" onClick={() => setSuspendTarget(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <label className="form-label">سبب الإيقاف (اختياري)</label>
              <textarea
                rows={3}
                className="form-control"
                style={{ minHeight: "80px" }}
                placeholder="مثال: إيقاف مؤقت للتسوية المالية أو لمخالفة سياسة التجهيز..."
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setSuspendTarget(null)}>
                إلغاء
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() =>
                  void handleToggleStoreAccount(suspendTarget, {
                    scope: "both",
                    is_active: false,
                    reason: suspendReason.trim(),
                  })
                }
              >
                <ShieldOff size={14} /> تأكيد الإيقاف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== DELETE / SAFE ARCHIVE MODAL ==================== */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "460px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", color: "#F87171" }}>
                تأكيد حذف / أرشفة: {deleteTarget.name_ar}
              </h3>
              <button type="button" className="icon-action-btn" onClick={() => setDeleteTarget(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.7 }}>
                إذا لم يكن للمتجر طلبات أو قيود مالية مرتبطة سيتم حذفه نهائياً، أما في حال وجود طلبات أو معاملات
                سابقة فسيتم <strong>إيقافه وأرشفته</strong> لحماية السجلات المحاسبية.
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-danger" disabled={deletingStore} onClick={() => void handleConfirmDelete()}>
                {deletingStore ? "جارٍ التنفيذ..." : "تأكيد الحذف / الأرشفة"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== BRANCH CREATE / EDIT MODAL ==================== */}
      {branchModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={() => setBranchModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "660px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveBranch} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px" }}>
                  {editingBranch ? `تعديل فرع: ${editingBranch.name}` : "إضافة فرع جديد للمتجر (مع الخريطة وحساب الدخول)"}
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setBranchModalOpen(false)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">المحافظة *</label>
                    <select
                      className="form-control"
                      value={branchCityId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setBranchCityId(cid);
                        if (!editingBranch) {
                          const cObj = cities.find((c) => c.id === cid);
                          const center = (cObj && CITY_CENTERS_BY_NAME[cObj.name_en]) || null;
                          if (center) {
                            setBranchLat(center.lat);
                            setBranchLng(center.lng);
                          }
                        }
                      }}
                      required
                    >
                      {sortedCities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name_ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">اسم الفرع *</label>
                    <input className="form-control" value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="مثلاً: فرع السيدية" required />
                  </div>
                  <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                    <label className="form-label">العنوان التفصيلي *</label>
                    <input className="form-control" value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} required />
                  </div>
                  <div className="form-field">
                    <label className="form-label">أجرة التوصيل (د.ع)</label>
                    <input type="number" className="form-control" value={branchDeliveryFee} onChange={(e) => setBranchDeliveryFee(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">الحد الأدنى للطلب (د.ع)</label>
                    <input type="number" className="form-control" value={branchMinOrder} onChange={(e) => setBranchMinOrder(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">وقت التحضير (دقيقة)</label>
                    <input type="number" className="form-control" value={branchPrepMins} onChange={(e) => setBranchPrepMins(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">خط العرض / خط الطول</label>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <input className="form-control" style={{ direction: "ltr" }} value={branchLat} onChange={(e) => setBranchLat(e.target.value)} required />
                      <input className="form-control" style={{ direction: "ltr" }} value={branchLng} onChange={(e) => setBranchLng(e.target.value)} required />
                    </div>
                  </div>
                </div>

                {/* Interactive Map Picker inside Admin Branch Modal */}
                <div style={{ marginTop: "12px" }}>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                    <MapPin size={14} />
                    <span>تحديد موقع الفرع على الخريطة (انقر لتحديد الإحداثيات تلقائياً)</span>
                  </label>
                  <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid var(--border)" }}>
                    <InteractiveMap
                      branches={[]}
                      showBranches={false}
                      showRiders={false}
                      showCustomers={false}
                      pickMode
                      draftCoords={{
                        lat: Number(branchLat) || 33.3152,
                        lng: Number(branchLng) || 44.3661,
                      }}
                      onPickLocation={(lat, lng) => {
                        setBranchLat(lat.toFixed(6));
                        setBranchLng(lng.toFixed(6));
                      }}
                      centerTarget={{
                        lat: Number(branchLat) || 33.3152,
                        lng: Number(branchLng) || 44.3661,
                        zoom: 13,
                      }}
                      height={210}
                      layerMode="streets"
                    />
                  </div>
                </div>

                {/* Branch Manager Login Account */}
                <div
                  style={{
                    marginTop: "14px",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--bg-soft, #F8FAFC)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px", marginBottom: "8px" }}>
                    <KeyRound size={15} />
                    <span>حساب دخول الفرع لبوابة المطاعم (اختياري)</span>
                  </div>
                  <div className="form-grid-2">
                    <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                      <label className="form-label">اسم مدير / كاشير الفرع</label>
                      <input
                        className="form-control"
                        value={branchManagerName}
                        onChange={(e) => setBranchManagerName(e.target.value)}
                        placeholder="مثلاً: مدير فرع السيدية"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم الهاتف (اسم المستخدم)</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={branchManagerPhone}
                        onChange={(e) => setBranchManagerPhone(e.target.value)}
                        placeholder="07800000000"
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">كلمة المرور</label>
                      <input
                        type="password"
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={branchManagerPassword}
                        onChange={(e) => setBranchManagerPassword(e.target.value)}
                        placeholder="6 أحرف فأكثر"
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setBranchModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingBranch}>
                  {savingBranch ? "جارٍ الحفظ..." : "حفظ الفرع"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== BRANCH 7-DAY HOURS MODAL ==================== */}
      {hoursBranch && (
        <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={() => setHoursBranch(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "540px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveHours} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Clock size={16} color="#FFC700" />
                  <span>أوقات الدوام الأسبوعي: {hoursBranch.name}</span>
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setHoursBranch(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body" style={{ gap: "8px" }}>
                {WEEK_DAYS_AR.map((d) => {
                  const row = hoursDraft.find((h) => h.day_of_week === d.day);
                  if (!row) return null;
                  return (
                    <div key={d.day} className="merchant-hours-row">
                      <strong>{d.label}</strong>
                      <input
                        type="time"
                        className="form-control"
                        style={{ minHeight: "34px", direction: "ltr" }}
                        disabled={row.is_closed}
                        value={row.open_time}
                        onChange={(e) =>
                          setHoursDraft((prev) =>
                            prev.map((x) => (x.day_of_week === d.day ? { ...x, open_time: e.target.value } : x))
                          )
                        }
                      />
                      <input
                        type="time"
                        className="form-control"
                        style={{ minHeight: "34px", direction: "ltr" }}
                        disabled={row.is_closed}
                        value={row.close_time}
                        onChange={(e) =>
                          setHoursDraft((prev) =>
                            prev.map((x) => (x.day_of_week === d.day ? { ...x, close_time: e.target.value } : x))
                          )
                        }
                      />
                      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                        <input
                          type="checkbox"
                          checked={row.is_closed}
                          onChange={(e) =>
                            setHoursDraft((prev) =>
                              prev.map((x) => (x.day_of_week === d.day ? { ...x, is_closed: e.target.checked } : x))
                            )
                          }
                        />
                        مغلق
                      </label>
                    </div>
                  );
                })}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setHoursBranch(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingHours}>
                  {savingHours ? "جارٍ الحفظ..." : "حفظ أوقات الدوام"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== PRODUCT CREATE / EDIT MODAL ==================== */}
      {productModalOpen && drawerDetail && (
        <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={() => setProductModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveProduct} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px" }}>
                  {editingProduct ? `تعديل منتج: ${editingProduct.name_ar}` : `إضافة منتج إلى ${drawerDetail.name_ar}`}
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setProductModalOpen(false)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-field">
                  <label className="form-label">التصنيف *</label>
                  <select className="form-control" value={prodCategoryId} onChange={(e) => setProdCategoryId(e.target.value)} required>
                    <option value="">اختر تصنيفاً...</option>
                    {drawerDetail.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_ar}
                      </option>
                    ))}
                  </select>
                  <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                    <input
                      className="form-control"
                      style={{ minHeight: "34px" }}
                      placeholder="أو أنشئ تصنيفاً جديداً (مثلاً: مشويات، مقبلات)..."
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ flexShrink: 0, fontSize: "12px" }}
                      disabled={creatingCat || !newCategoryName.trim()}
                      onClick={() => void handleCreateInlineCategory()}
                    >
                      + تصنيف
                    </button>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">اسم المنتج (بالعربي) *</label>
                    <input className="form-control" value={prodNameAr} onChange={(e) => setProdNameAr(e.target.value)} required />
                  </div>
                  <div className="form-field">
                    <label className="form-label">الاسم الإنجليزي</label>
                    <input className="form-control" style={{ direction: "ltr" }} value={prodNameEn} onChange={(e) => setProdNameEn(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">السعر الأساسي (د.ع) *</label>
                    <input type="number" min="0" className="form-control" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} required />
                  </div>
                  <div className="form-field">
                    <label className="form-label">سعر التخفيض (اختياري)</label>
                    <input type="number" min="0" className="form-control" value={prodSalePrice} onChange={(e) => setProdSalePrice(e.target.value)} />
                  </div>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input type="checkbox" checked={prodAvailable} onChange={(e) => setProdAvailable(e.target.checked)} />
                  المنتج متوفر حالياً للطلب
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setProductModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingProduct}>
                  {savingProduct ? "جارٍ الحفظ..." : "حفظ المنتج"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== FLOATING ROW ACTIONS DROPDOWN ==================== */}
      {actionMenu && (
        <div
          ref={actionMenuRef}
          className="rider-actions-menu"
          style={{ top: `${actionMenu.top}px`, left: `${actionMenu.left}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const s = actionMenu.store;
              setActionMenu(null);
              void openDrawer(s.id, "overview");
            }}
          >
            <Eye size={14} color="#FFC700" />
            <span>عرض ملف المتجر</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const s = actionMenu.store;
              setActionMenu(null);
              openEditModal(s);
            }}
          >
            <Pencil size={14} />
            <span>تعديل المتجر والمالك</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const s = actionMenu.store;
              setActionMenu(null);
              openPasswordModal(s);
            }}
          >
            <KeyRound size={14} />
            <span>تغيير كلمة مرور المالك</span>
          </button>
          {actionMenu.store.is_active ? (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#FBBF24" }}
              onClick={() => {
                const s = actionMenu.store;
                setActionMenu(null);
                setSuspendReason(s.suspension_reason || "");
                setSuspendTarget(s);
              }}
            >
              <ShieldOff size={14} />
              <span>إيقاف الحساب والمتجر</span>
            </button>
          ) : (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#34D399" }}
              onClick={() => {
                const s = actionMenu.store;
                setActionMenu(null);
                void handleToggleStoreAccount(s, { is_active: true });
              }}
            >
              <CheckCircle2 size={14} />
              <span>تفعيل الحساب والمتجر</span>
            </button>
          )}
          <button
            type="button"
            className="rider-actions-item danger"
            onClick={() => {
              const s = actionMenu.store;
              setActionMenu(null);
              setDeleteTarget(s);
            }}
          >
            <Trash2 size={14} />
            <span>حذف / أرشفة المتجر</span>
          </button>
        </div>
      )}
    </div>
  );
}
