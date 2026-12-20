import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Award,
  BadgeCheck,
  Bell,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldOff,
  ShoppingBag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { InteractiveMap } from "../components/InteractiveMap";
import { MaskedPhone } from "../components/MaskedPhone";
import type {
  CustomerDetailRecord,
  CustomerLoyaltyTier,
  CustomerRecord,
  CustomerStatsRecord,
  CustomerWritePayload,
  PaginationMeta,
} from "../types/api";
import { PaginationBar } from "../components/PaginationBar";

const TIER_LABELS: Record<CustomerLoyaltyTier, string> = {
  VIP: "VIP",
  GOLD: "ذهبي",
  SILVER: "فضي",
  STANDARD: "عادي",
};

const ORDER_STATUS_AR: Record<string, string> = {
  DRAFT: "مسودة",
  CREATED: "تم الإنشاء",
  PENDING_MERCHANT: "بانتظار المتجر",
  MERCHANT_ACCEPTED: "قيد القبول",
  PREPARING: "قيد التجهيز",
  READY_FOR_PICKUP: "جاهز للاستلام",
  SEARCHING_RIDER: "بانتظار مندوب",
  RIDER_ASSIGNED: "تم تعيين مندوب",
  EN_ROUTE_TO_PICKUP: "في الطريق للاستلام",
  ARRIVED_AT_PICKUP: "وصل للاستلام",
  PICKED_UP: "تم الاستلام",
  EN_ROUTE_TO_CUSTOMER: "في الطريق للعميل",
  DELIVERED: "تم التوصيل",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
  FAILED: "متعذر",
  DISPUTED: "نزاع",
};

const ORDER_TYPE_AR: Record<string, string> = {
  PARTNER_STORE: "طلب متجر",
  PRIVATE_RIDER: "مندوب خاص",
  NON_PARTNER_PURCHASE: "متجر غير مشترك",
};

const EMPTY_FORM: CustomerWritePayload = {
  full_name: "",
  phone: "+9647",
  email: "",
  preferred_language: "ar",
  is_active: true,
  loyalty_tier: "STANDARD",
  marketing_opt_in: true,
  city_name: "بغداد",
  default_address: "",
  default_lat: null,
  default_lng: null,
  admin_notes: "",
  is_verified: true,
};

function formatIQD(value: number): string {
  return `${Number(value || 0).toLocaleString("en-US")} د.ع`;
}

function getInitials(name: string, phone: string): string {
  const clean = (name || "").trim();
  if (!clean) return phone.slice(-2) || "عم";
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function CustomersPage({ onChanged }: { onChanged?: () => void }) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [stats, setStats] = useState<CustomerStatsRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [tierFilter, setTierFilter] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("newest");

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyBulk, setBusyBulk] = useState(false);

  // 360° Customer Detail Drawer
  const [drawerOpenId, setDrawerOpenId] = useState<string | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<CustomerDetailRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState<
    "profile" | "orders" | "wallet" | "support" | "sessions"
  >("profile");

  // Inline CRM notes inside drawer
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // Wallet & Loyalty adjustments inside drawer
  const [walletEntryType, setWalletEntryType] = useState("CREDIT");
  const [walletAmount, setWalletAmount] = useState("");
  const [walletDesc, setWalletDesc] = useState("");
  const [busyWallet, setBusyWallet] = useState(false);

  const [loyaltyDelta, setLoyaltyDelta] = useState("");
  const [loyaltyReason, setLoyaltyReason] = useState("");
  const [busyLoyalty, setBusyLoyalty] = useState(false);

  // Add / Edit Customer Modal
  const [formModal, setFormModal] = useState<{
    mode: "create" | "edit";
    targetId?: string;
  } | null>(null);
  const [formData, setFormData] = useState<CustomerWritePayload>(EMPTY_FORM);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [showPickerMap, setShowPickerMap] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  // Direct Notification Modal
  const [notifyTarget, setNotifyTarget] = useState<CustomerRecord | null>(null);
  const [notifyChannel, setNotifyChannel] = useState<"PUSH" | "IN_APP" | "SMS">("IN_APP");
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyBody, setNotifyBody] = useState("");
  const [notifyConfirmStep, setNotifyConfirmStep] = useState(false);
  const [sendingNotify, setSendingNotify] = useState(false);

  // Customer Password Reset Modal (Step 3)
  const [resetPwdTarget, setResetPwdTarget] = useState<CustomerRecord | null>(null);
  const [resetAdminPassword, setResetAdminPassword] = useState("");
  const [showResetAdminPassword, setShowResetAdminPassword] = useState(false);
  const [resetAdminTotp, setResetAdminTotp] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<{ temporary_password: string; revoked_sessions: number } | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Floating Row Actions Dropdown
  const [actionMenu, setActionMenu] = useState<{
    customer: CustomerRecord;
    top: number;
    left: number;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
  }

  function buildQueryParams(overrides?: {
    search?: string;
    is_active?: "" | "true" | "false";
    loyalty_tier?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }): URLSearchParams {
    const q = new URLSearchParams({
      page: String(overrides?.page ?? page),
      page_size: String(overrides?.page_size ?? pageSize),
    });
    const s = (overrides?.search ?? search).trim();
    const st = overrides?.is_active ?? statusFilter;
    const tr = overrides?.loyalty_tier ?? tierFilter;
    const ord = overrides?.ordering ?? ordering;
    if (s) q.set("search", s);
    if (st) q.set("is_active", st);
    if (tr) q.set("loyalty_tier", tr);
    if (ord) q.set("ordering", ord);
    return q;
  }

  async function loadAll(overrides?: {
    search?: string;
    is_active?: "" | "true" | "false";
    loyalty_tier?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }) {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryParams(overrides).toString();
      const [pageData, statsData] = await Promise.all([
        api.getCustomersPage(qs),
        api.getCustomerStats(),
      ]);
      setCustomers(pageData.items);
      setPagination(pageData.pagination);
      setPage(pageData.pagination.page);
      setPageSize(pageData.pagination.page_size);
      setStats(statsData);
      setSelectedIds((prev) => prev.filter((id) => pageData.items.some((c) => c.id === id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل بيانات العملاء.");
    } finally {
      setLoading(false);
    }
  }

  async function openDrawer(customerId: string, initialTab: typeof drawerTab = "profile") {
    setDrawerOpenId(customerId);
    setDrawerTab(initialTab);
    setDrawerLoading(true);
    try {
      const detail = await api.getCustomerDetail(customerId);
      setDrawerDetail(detail);
      setNotesDraft(detail.admin_notes || "");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحميل ملف العميل.");
      setDrawerOpenId(null);
    } finally {
      setDrawerLoading(false);
    }
  }

  async function refreshDrawerIfOpen(customerId: string) {
    if (drawerOpenId !== customerId) return;
    try {
      const detail = await api.getCustomerDetail(customerId);
      setDrawerDetail(detail);
      setNotesDraft(detail.admin_notes || "");
    } catch {
      // ignore if deleted
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!actionMenu) return;
    const onDocClick = (ev: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(ev.target as Node)) {
        setActionMenu(null);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setActionMenu(null);
    };
    const onClose = () => setActionMenu(null);
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [actionMenu]);

  function openCreateModal() {
    setFormData({ ...EMPTY_FORM });
    setLatInput("");
    setLngInput("");
    setShowPickerMap(false);
    setFormError(null);
    setFormModal({ mode: "create" });
  }

  function openEditModal(c: CustomerRecord) {
    setFormData({
      full_name: c.full_name || "",
      phone: c.phone,
      email: c.email || "",
      preferred_language: c.preferred_language,
      is_active: c.is_active,
      loyalty_tier: c.loyalty_tier,
      marketing_opt_in: c.marketing_opt_in,
      city_name: c.city_name || "",
      default_address: c.default_address || "",
      default_lat: c.default_lat,
      default_lng: c.default_lng,
      admin_notes: c.admin_notes || "",
      is_verified: c.is_verified,
    });
    setLatInput(c.default_lat != null ? c.default_lat.toFixed(6) : "");
    setLngInput(c.default_lng != null ? c.default_lng.toFixed(6) : "");
    setShowPickerMap(false);
    setFormError(null);
    setFormModal({ mode: "edit", targetId: c.id });
  }

  function handleModalPickLocation(lat: number, lng: number) {
    setLatInput(lat.toFixed(6));
    setLngInput(lng.toFixed(6));
    void api
      .reverseGeocode(lat, lng)
      .then((res) => {
        setFormData((f) => ({
          ...f,
          default_address: f.default_address?.trim() ? f.default_address : res.address_short,
          city_name: f.city_name?.trim() ? f.city_name : res.city || f.city_name,
        }));
      })
      .catch(() => {});
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!formModal) return;
    setFormError(null);
    setSavingForm(true);
    try {
      const parsedLat = latInput.trim() ? parseFloat(latInput.trim()) : null;
      const parsedLng = lngInput.trim() ? parseFloat(lngInput.trim()) : null;
      const validLat = parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null;
      const validLng = parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null;
      const payload: CustomerWritePayload = {
        ...formData,
        full_name: formData.full_name.trim(),
        phone: formData.phone.trim(),
        email: (formData.email || "").trim() || null,
        city_name: (formData.city_name || "").trim(),
        default_address: (formData.default_address || "").trim(),
        default_lat: validLat,
        default_lng: validLng,
        admin_notes: (formData.admin_notes || "").trim(),
      };
      if (formModal.mode === "create") {
        const created = await api.createCustomer(payload);
        showToast("success", `تم إضافة العميل "${created.full_name}" بنجاح.`);
        setFormModal(null);
        await loadAll();
        onChanged?.();
      } else if (formModal.targetId) {
        const updated = await api.updateCustomer(formModal.targetId, payload);
        showToast("success", `تم تحديث بيانات العميل "${updated.full_name}" بنجاح.`);
        setFormModal(null);
        await loadAll();
        await refreshDrawerIfOpen(formModal.targetId);
        onChanged?.();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "تعذر حفظ بيانات العميل.");
    } finally {
      setSavingForm(false);
    }
  }

  async function handleToggleActive(customer: CustomerRecord) {
    try {
      const nextActive = !customer.is_active;
      await api.updateCustomer(customer.id, { is_active: nextActive });
      showToast(
        "success",
        nextActive
          ? `تم تفعيل حساب "${customer.full_name || customer.phone}".`
          : `تم إيقاف حساب "${customer.full_name || customer.phone}" وإنهاء جلساته النشطة.`
      );
      await loadAll();
      await refreshDrawerIfOpen(customer.id);
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحديث حالة الحساب.");
    }
  }

  async function handleBulkStatus(isActive: boolean) {
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      isActive
        ? `تأكيد تفعيل ${selectedIds.length} عميل دفعة واحدة؟`
        : `تأكيد إيقاف ${selectedIds.length} عميل دفعة واحدة وإنهاء جلساتهم النشطة؟`
    );
    if (!ok) return;
    setBusyBulk(true);
    try {
      const res = await api.bulkUpdateCustomerStatus(selectedIds, isActive);
      showToast(
        "success",
        isActive
          ? `تم تفعيل ${res.updated_count} عميل بنجاح.`
          : `تم إيقاف ${res.updated_count} عميل بنجاح.`
      );
      setSelectedIds([]);
      await loadAll();
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تنفيذ الإجراء الجماعي.");
    } finally {
      setBusyBulk(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.deleteCustomer(deleteTarget.id);
      showToast("success", res.message);
      if (drawerOpenId === deleteTarget.id) {
        setDrawerOpenId(null);
        setDrawerDetail(null);
      }
      setDeleteTarget(null);
      await loadAll();
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حذف العميل.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleSaveNotes() {
    if (!drawerDetail) return;
    setSavingNotes(true);
    try {
      await api.updateCustomer(drawerDetail.id, { admin_notes: notesDraft });
      showToast("success", "تم حفظ الملاحظات الإدارية بنجاح.");
      await loadAll();
      await refreshDrawerIfOpen(drawerDetail.id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حفظ الملاحظات.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleWalletAdjust(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    const amt = Number(walletAmount);
    if (!amt || Number.isNaN(amt)) {
      showToast("error", "يرجى إدخال مبلغ صحيح بالـ د.ع.");
      return;
    }
    const opLabel = walletEntryType === "DEBIT" ? "خصم" : "إضافة";
    if (
      !window.confirm(
        `تأكيد عملية مالية (${opLabel}) بمبلغ ${Math.abs(amt).toLocaleString("en-US")} د.ع على محفظة «${drawerDetail.full_name || drawerDetail.phone}»؟`
      )
    ) {
      return;
    }
    setBusyWallet(true);
    try {
      await api.adjustCustomerWallet(drawerDetail.id, {
        entry_type: walletEntryType,
        amount_iqd: amt,
        description: walletDesc.trim() || "تعديل رصيد العميل من لوحة الإدارة",
      });
      setWalletAmount("");
      setWalletDesc("");
      showToast("success", "تم تنفيذ العملية المالية على محفظة العميل بنجاح.");
      await loadAll();
      await refreshDrawerIfOpen(drawerDetail.id);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تعديل رصيد المحفظة.");
    } finally {
      setBusyWallet(false);
    }
  }

  async function handleLoyaltyAdjust(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    const delta = Number(loyaltyDelta);
    if (!delta || Number.isNaN(delta)) {
      showToast("error", "يرجى إدخال عدد نقاط صحيح (موجب أو سالب).");
      return;
    }
    setBusyLoyalty(true);
    try {
      await api.adjustCustomerLoyalty(drawerDetail.id, {
        points_delta: delta,
        reason: loyaltyReason.trim() || "تعديل نقاط الولاء من الإدارة",
      });
      setLoyaltyDelta("");
      setLoyaltyReason("");
      showToast("success", "تم تحديث نقاط الولاء بنجاح.");
      await loadAll();
      await refreshDrawerIfOpen(drawerDetail.id);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث نقاط الولاء.");
    } finally {
      setBusyLoyalty(false);
    }
  }

  async function handleSendNotify(e: FormEvent) {
    e.preventDefault();
    if (!notifyTarget) return;
    if (!notifyTitle.trim() || !notifyBody.trim()) {
      showToast("error", "يرجى إدخال عنوان ونص الإشعار.");
      return;
    }
    setSendingNotify(true);
    try {
      await api.sendCustomerNotification(notifyTarget.id, {
        channel: notifyChannel,
        title_ar: notifyTitle.trim(),
        body_ar: notifyBody.trim(),
      });
      showToast("success", `تم إرسال الإشعار إلى "${notifyTarget.full_name || notifyTarget.phone}".`);
      const targetId = notifyTarget.id;
      setNotifyTarget(null);
      setNotifyTitle("");
      setNotifyBody("");
      await refreshDrawerIfOpen(targetId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إرسال الإشعار.");
    } finally {
      setSendingNotify(false);
    }
  }

  async function handleRevokeSessions(customerId: string) {
    try {
      const res = await api.revokeCustomerSessions(customerId);
      showToast("success", `تم إنهاء ${res.revoked_count} جلسة نشطة للعميل.`);
      await loadAll();
      await refreshDrawerIfOpen(customerId);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر إنهاء الجلسات.");
    }
  }

  async function handleExportCsv() {
    try {
      await api.downloadCustomersCsv(buildQueryParams().toString());
      showToast("success", "تم تصدير ملف العملاء بصيغة CSV بنجاح.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تصدير الملف.");
    }
  }

  function copyPhone(phone: string) {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(phone);
      showToast("success", `تم نسخ رقم الهاتف ${phone}`);
    }
  }

  const allSelected = customers.length > 0 && selectedIds.length === customers.length;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(customers.map((c) => c.id));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* KPI Overview Row */}
      <div className="kpi-grid">
        <div className="kpi-card kpi-purple">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">إجمالي العملاء</div>
              <div className="kpi-value">{stats ? stats.total_customers.toLocaleString("en-US") : "—"}</div>
            </div>
            <Users size={26} style={{ opacity: 0.9 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-pill">
              +{stats ? stats.new_last_30_days : 0} خلال 30 يوم
            </span>
          </div>
        </div>

        <div className="kpi-card kpi-emerald">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">العملاء النشطون</div>
              <div className="kpi-value">{stats ? stats.active_customers.toLocaleString("en-US") : "—"}</div>
            </div>
            <UserCheck size={26} style={{ opacity: 0.9 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-pill">
              موقوف: {stats ? stats.suspended_customers : 0}
            </span>
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">عملاء VIP والذهبي</div>
              <div className="kpi-value">{stats ? stats.vip_gold_customers.toLocaleString("en-US") : "—"}</div>
            </div>
            <Award size={26} style={{ opacity: 0.9 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-pill">
              فضي: {stats?.tier_counts?.SILVER ?? 0} • عادي: {stats?.tier_counts?.STANDARD ?? 0}
            </span>
          </div>
        </div>

        <div className="kpi-card kpi-cyan">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">خصومات الترقية النشطة</div>
              <div className="kpi-value">
                {stats ? stats.active_discount_customers.toLocaleString("en-US") : "—"}
              </div>
            </div>
            <ShoppingBag size={26} style={{ opacity: 0.9 }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-pill">
              إجمالي الطلبات: {stats ? stats.total_customer_orders.toLocaleString("en-US") : 0} طلب
            </span>
          </div>
        </div>
      </div>

      {/* Automatic 4-Tier Loyalty Rules Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "12px",
        }}
      >
        {[
          {
            code: "STANDARD",
            label: "عادي",
            range: "0 – 25 طلب",
            benefit: "العضوية الافتراضية عند التسجيل",
            accent: "#60A5FA",
          },
          {
            code: "SILVER",
            label: "فضي",
            range: "25 – 50 طلب",
            benefit: "خصم 10% على الطلبات لمدة يومين من الترقية",
            accent: "#CBD5E1",
          },
          {
            code: "GOLD",
            label: "ذهبي",
            range: "50 – 100 طلب",
            benefit: "خصم 15% على الطلبات لمدة يومين من الترقية",
            accent: "#FFC700",
          },
          {
            code: "VIP",
            label: "VIP",
            range: "100 – 250+ طلب",
            benefit: "خصم 25% على الطلبات لمدة يومين من الترقية",
            accent: "#F59E0B",
          },
        ].map((tier) => (
          <div
            key={tier.code}
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-subtle)",
              borderTop: `3px solid ${tier.accent}`,
              borderRadius: "12px",
              padding: "11px 13px",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className={`status-badge tier-badge-${tier.code}`}>{tier.label}</span>
              <strong style={{ fontSize: "12.5px", color: tier.accent }}>{tier.range}</strong>
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
              {tier.benefit}
            </div>
          </div>
        ))}
      </div>

      {/* Main Directory Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <Users size={20} color="#FFC700" />
              <span>دليل وإدارة العملاء ({pagination?.total_items ?? customers.length})</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              إدارة شاملة لحسابات العملاء، المحافظ، نقاط الولاء، سجل الطلبات، والملاحظات الإدارية
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button className="btn btn-yellow" onClick={openCreateModal}>
              <UserPlus size={16} /> إضافة عميل جديد
            </button>
            <button className="btn btn-ghost" onClick={handleExportCsv}>
              <Download size={15} /> تصدير CSV
            </button>
            <button className="btn btn-ghost" onClick={() => loadAll()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Search + Filter Controls */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", flex: 1 }}>
            <input
              className="search-input"
              style={{ flex: "1 1 240px", maxWidth: "340px" }}
              placeholder="بحث بالاسم، الهاتف، البريد، المدينة، العنوان..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void loadAll()}
            />
            <button className="btn btn-yellow" onClick={() => loadAll()}>
              <Search size={15} /> بحث
            </button>
            {search && (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setSearch("");
                  void loadAll({ search: "" });
                }}
              >
                مسح
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            {(
              [
                { code: "", label: "الكل" },
                { code: "true", label: "فعال" },
                { code: "false", label: "موقوف" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.code || "ALL"}
                className={`btn ${statusFilter === chip.code ? "btn-yellow" : "btn-ghost"}`}
                style={{ padding: "7px 12px", fontSize: "12.5px" }}
                onClick={() => {
                  setStatusFilter(chip.code);
                  void loadAll({ is_active: chip.code });
                }}
              >
                {chip.label}
              </button>
            ))}

            <select
              className="form-control"
              style={{ width: "auto", minWidth: "125px" }}
              value={tierFilter}
              onChange={(e) => {
                const next = e.target.value;
                setTierFilter(next);
                void loadAll({ loyalty_tier: next });
              }}
            >
              <option value="">كل فئات الولاء</option>
              <option value="VIP">VIP</option>
              <option value="GOLD">ذهبي</option>
              <option value="SILVER">فضي</option>
              <option value="STANDARD">عادي</option>
            </select>

            <select
              className="form-control"
              style={{ width: "auto", minWidth: "135px" }}
              value={ordering}
              onChange={(e) => {
                const next = e.target.value;
                setOrdering(next);
                void loadAll({ ordering: next });
              }}
            >
              <option value="newest">الأحدث تسجيلاً</option>
              <option value="oldest">الأقدم تسجيلاً</option>
              <option value="orders">الأكثر طلباً</option>
              <option value="spent">الأعلى إنفاقاً</option>
              <option value="balance">الأعلى رصيد محفظة</option>
            </select>
          </div>
        </div>

        {/* Feedback Toast */}
        {error && (
          <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
            <span>تعذر تحميل العملاء: {error}</span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "4px 10px", fontSize: "12px" }}
              onClick={() => void loadAll()}
            >
              إعادة المحاولة
            </button>
          </div>
        )}
        {toast && (
          <div className={`toast-banner ${toast.kind}`}>
            <span>{toast.text}</span>
            <button
              onClick={() => setToast(null)}
              style={{
                background: "transparent",
                border: "none",
                color: "inherit",
                cursor: "pointer",
                display: "flex",
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Bulk Selection Bar */}
        {selectedIds.length > 0 && (
          <div className="bulk-action-bar">
            <strong>تم تحديد {selectedIds.length} عميل</strong>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                className="btn btn-yellow"
                disabled={busyBulk}
                style={{ padding: "6px 12px", fontSize: "12.5px" }}
                onClick={() => handleBulkStatus(true)}
              >
                <UserCheck size={14} /> تفعيل المحدد
              </button>
              <button
                className="btn btn-danger"
                disabled={busyBulk}
                style={{ padding: "6px 12px", fontSize: "12.5px" }}
                onClick={() => handleBulkStatus(false)}
              >
                <ShieldOff size={14} /> إيقاف المحدد
              </button>
              <button
                className="btn btn-ghost"
                style={{ padding: "6px 12px", fontSize: "12.5px" }}
                onClick={() => setSelectedIds([])}
              >
                إلغاء التحديد
              </button>
            </div>
          </div>
        )}

        {error && <div className="login-error-box">{error}</div>}

        {loading ? (
          <div style={{ color: "var(--text-secondary)", padding: "28px 0", textAlign: "center" }}>
            جارٍ تحميل بيانات العملاء...
          </div>
        ) : customers.length === 0 ? (
          <div
            style={{
              color: "var(--text-secondary)",
              padding: "36px 16px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <Users size={36} style={{ opacity: 0.4 }} />
            <div>لا يوجد عملاء مطابقون لمعايير البحث الحالية.</div>
            <button className="btn btn-yellow" onClick={openCreateModal}>
              <Plus size={15} /> إضافة أول عميل
            </button>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: "36px" }}>
                    <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} />
                  </th>
                  <th>العميل</th>
                  <th>الهاتف والتواصل</th>
                  <th>الفئة والخصم</th>
                  <th>الطلبات ونطاق الترقية</th>
                  <th>رصيد المحفظة</th>
                  <th>الحالة</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const isChecked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(c.id)}
                        />
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <div className={`customer-avatar tier-avatar-${c.loyalty_tier}`}>
                            {getInitials(c.full_name, c.phone)}
                          </div>
                          <div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "5px",
                                cursor: "pointer",
                              }}
                              onClick={() => openDrawer(c.id)}
                            >
                              <strong>{c.full_name || "عميل بدون اسم"}</strong>
                              {c.is_verified && (
                                <BadgeCheck size={15} color="#38BDF8" aria-label="موثق" />
                              )}
                              {c.has_location && (
                                <span
                                  title="موقع العميل محدد على الخريطة"
                                  style={{ display: "inline-flex", alignItems: "center" }}
                                >
                                  <MapPin size={14} color="#38BDF8" />
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                              {c.city_name || "غير محددة"}
                              {c.email ? ` • ${c.email}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <MaskedPhone userId={c.id} phone={c.phone} />
                        </div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                          {c.preferred_language === "ar" ? "العربية" : "English"}
                          {c.marketing_opt_in ? " • يستقبل العروض" : ""}
                        </div>
                      </td>
                      <td>
                        <span className={`status-badge tier-badge-${c.loyalty_tier}`}>
                          {TIER_LABELS[c.loyalty_tier] || c.loyalty_tier}
                        </span>
                        {c.has_active_tier_discount ? (
                          <div style={{ fontSize: "11.5px", color: "#34D399", fontWeight: 700, marginTop: "4px" }}>
                            خصم {c.tier_discount_percent}% • متبقي {c.tier_discount_remaining_hours}س
                          </div>
                        ) : (
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                            {c.loyalty_points.toLocaleString("en-US")} نقطة
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: "155px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", fontWeight: 700 }}>
                          <span>{c.valid_orders_count ?? c.orders_count} طلب</span>
                          <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>
                            {c.tier_progress?.next_tier_label_ar
                              ? `الهدف: ${c.tier_progress.range_max} (${c.tier_progress.next_tier_label_ar})`
                              : "أعلى فئة (VIP)"}
                          </span>
                        </div>
                        <div
                          style={{
                            height: "6px",
                            borderRadius: "999px",
                            background: "rgba(148, 163, 184, 0.2)",
                            overflow: "hidden",
                            marginTop: "5px",
                          }}
                        >
                          <div
                            style={{
                              width: `${c.tier_progress?.progress_percent ?? 0}%`,
                              height: "100%",
                              background: "linear-gradient(90deg, #FFC700, #10B981)",
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: "#FFC700" }}>
                          {formatIQD(c.wallet_balance_iqd)}
                        </strong>
                      </td>
                      <td>
                        <span className={`status-badge ${c.is_active ? "badge-green" : "badge-red"}`}>
                          {c.is_active ? "فعال" : "موقوف"}
                        </span>
                        {c.open_tickets_count > 0 && (
                          <div style={{ fontSize: "11px", color: "#FBBF24", marginTop: "4px" }}>
                            {c.open_tickets_count} تذكرة دعم مفتوحة
                          </div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{
                            padding: "6px 12px",
                            fontSize: "12px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (actionMenu?.customer.id === c.id) {
                              setActionMenu(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const menuHeight = 205;
                            const openUp = rect.bottom + menuHeight > window.innerHeight - 16;
                            const top = openUp
                              ? Math.max(12, rect.top - menuHeight - 6)
                              : rect.bottom + 6;
                            const left = Math.min(
                              Math.max(12, rect.left),
                              window.innerWidth - 216
                            );
                            setActionMenu({ customer: c, top, left });
                          }}
                        >
                          <span>الإجراءات</span>
                          <ChevronDown size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          pagination={pagination}
          loading={loading}
          onPageChange={(nextP) => void loadAll({ page: nextP })}
          onPageSizeChange={(nextPs) => void loadAll({ page: 1, page_size: nextPs })}
        />
      </section>

      {/* 360° Customer Detail Drawer */}
      {drawerOpenId && (
        <div className="customer-drawer-backdrop" onClick={() => setDrawerOpenId(null)}>
          <aside className="customer-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="customer-drawer-header">
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div
                    className={`customer-avatar tier-avatar-${drawerDetail?.loyalty_tier ?? "STANDARD"}`}
                    style={{ width: "48px", height: "48px", fontSize: "16px" }}
                  >
                    {drawerDetail ? getInitials(drawerDetail.full_name, drawerDetail.phone) : ".."}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <h3 style={{ margin: 0, fontSize: "17px" }}>
                        {drawerDetail?.full_name || "جارٍ التحميل..."}
                      </h3>
                      {drawerDetail?.is_verified && <BadgeCheck size={16} color="#38BDF8" />}
                      {drawerDetail && (
                        <span className={`status-badge tier-badge-${drawerDetail.loyalty_tier}`}>
                          {TIER_LABELS[drawerDetail.loyalty_tier]}
                        </span>
                      )}
                      {drawerDetail && (
                        <span className={`status-badge ${drawerDetail.is_active ? "badge-green" : "badge-red"}`}>
                          {drawerDetail.is_active ? "فعال" : "موقوف"}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "3px" }}>
                      <span style={{ direction: "ltr", display: "inline-block" }}>
                        {drawerDetail?.phone}
                      </span>
                      {drawerDetail?.city_name ? ` • ${drawerDetail.city_name}` : ""}
                    </div>
                  </div>
                </div>
                <button className="icon-action-btn" onClick={() => setDrawerOpenId(null)}>
                  <X size={16} />
                </button>
              </div>

              {drawerDetail && (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    className="btn btn-yellow"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => openEditModal(drawerDetail)}
                  >
                    <Pencil size={13} /> تعديل البيانات
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => {
                      setNotifyTarget(drawerDetail);
                      setNotifyChannel("IN_APP");
                      setNotifyTitle("");
                      setNotifyBody("");
                      setNotifyConfirmStep(false);
                    }}
                  >
                    <Bell size={13} /> إرسال إشعار
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => {
                      setResetPwdTarget(drawerDetail);
                      setResetAdminPassword("");
                      setShowResetAdminPassword(false);
                      setResetAdminTotp("");
                      setResetResult(null);
                      setResetError(null);
                    }}
                  >
                    <Lock size={13} color="#FFC700" /> إعادة تعيين كلمة المرور
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => handleToggleActive(drawerDetail)}
                  >
                    {drawerDetail.is_active ? <ShieldOff size={13} /> : <UserCheck size={13} />}
                    {drawerDetail.is_active ? "إيقاف" : "تفعيل"}
                  </button>
                  <button
                    className="btn btn-danger"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => setDeleteTarget(drawerDetail)}
                  >
                    <Trash2 size={13} /> حذف
                  </button>
                </div>
              )}
            </div>

            <div className="customer-drawer-body">
              {drawerLoading || !drawerDetail ? (
                <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "40px 0" }}>
                  جارٍ تحميل الملف الشامل للعميل...
                </div>
              ) : (
                <>
                  {/* 4 High-Contrast Responsive Metric Tiles (Step 5) */}
                  <div className="customer-profile-kpi-grid">
                    <button
                      type="button"
                      className="customer-profile-kpi-card"
                      style={{ textAlign: "right", cursor: "pointer" }}
                      onClick={() => setDrawerTab("orders")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span className="customer-profile-kpi-label">إجمالي الطلبات</span>
                        <ShoppingBag size={16} color="#2563EB" />
                      </div>
                      <strong className="customer-profile-kpi-value">
                        {drawerDetail.orders_count.toLocaleString("en-US")}
                      </strong>
                    </button>

                    <div className="customer-profile-kpi-card">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span className="customer-profile-kpi-label">خصم الترقية (يومان)</span>
                        <Award size={16} color="#059669" />
                      </div>
                      <strong className="customer-profile-kpi-value" style={{ fontSize: "14.5px", direction: "rtl" }}>
                        {drawerDetail.has_active_tier_discount
                          ? `خصم ${drawerDetail.tier_discount_percent}% (${drawerDetail.tier_discount_remaining_hours}س)`
                          : "غير نشط"}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="customer-profile-kpi-card is-wallet"
                      style={{ textAlign: "right", cursor: "pointer" }}
                      onClick={() => setDrawerTab("wallet")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span className="customer-profile-kpi-label">رصيد المحفظة</span>
                        <Wallet size={16} color="#D97706" />
                      </div>
                      <strong className="customer-profile-kpi-value" style={{ fontSize: "15.5px" }}>
                        {formatIQD(drawerDetail.wallet.available_balance_iqd)}
                      </strong>
                    </button>

                    <button
                      type="button"
                      className="customer-profile-kpi-card"
                      style={{ textAlign: "right", cursor: "pointer" }}
                      onClick={() => setDrawerTab("wallet")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span className="customer-profile-kpi-label">نقاط الولاء</span>
                        <Award size={16} color="#7C3AED" />
                      </div>
                      <strong className="customer-profile-kpi-value">
                        {drawerDetail.loyalty.points_balance.toLocaleString("en-US")}
                      </strong>
                    </button>

                    <button
                      type="button"
                      className="customer-profile-kpi-card"
                      style={{ textAlign: "right", cursor: "pointer" }}
                      onClick={() => setDrawerTab("support")}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span className="customer-profile-kpi-label">أجهزة الإشعارات (Push)</span>
                        <Bell size={16} color={(drawerDetail.push_devices_count ?? 0) > 0 ? "#10B981" : "#64748B"} />
                      </div>
                      <strong className="customer-profile-kpi-value" style={{ fontSize: "13.5px" }}>
                        {(drawerDetail.push_devices_count ?? 0) > 0
                          ? `مسجّل (${drawerDetail.push_devices_count} جهاز)`
                          : "غير مسجّل (0 أجهزة)"}
                      </strong>
                    </button>
                  </div>

                  {/* Drawer Tabs */}
                  <div className="drawer-tabs">
                    {[
                      { key: "profile", label: "الملف الشخصي" },
                      { key: "orders", label: `الطلبات (${drawerDetail.recent_orders.length})` },
                      { key: "wallet", label: "المحفظة والولاء" },
                      { key: "support", label: "الدعم والإشعارات" },
                      { key: "sessions", label: `الجلسات (${drawerDetail.sessions.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        className={`drawer-tab ${drawerTab === tab.key ? "active" : ""}`}
                        onClick={() => setDrawerTab(tab.key as typeof drawerTab)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab 1: Profile & CRM Notes */}
                  {drawerTab === "profile" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      {/* Tier Progression & 2-Day Discount Card */}
                      <div
                        style={{
                          padding: "14px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-gold)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                          <strong>نطاق العضوية والترقية التلقائية</strong>
                          <span className={`status-badge tier-badge-${drawerDetail.loyalty_tier}`}>
                            {TIER_LABELS[drawerDetail.loyalty_tier]} ({drawerDetail.valid_orders_count} طلب)
                          </span>
                        </div>
                        <div
                          style={{
                            height: "8px",
                            borderRadius: "999px",
                            background: "rgba(148, 163, 184, 0.2)",
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${drawerDetail.tier_progress?.progress_percent ?? 0}%`,
                              height: "100%",
                              background: "linear-gradient(90deg, #FFC700, #10B981)",
                            }}
                          />
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap", gap: "6px" }}>
                          <span>
                            {drawerDetail.tier_progress?.next_tier_label_ar
                              ? `متبقي ${drawerDetail.tier_progress.orders_remaining} طلب للترقية إلى «${drawerDetail.tier_progress.next_tier_label_ar}»`
                              : "وصل العميل إلى أعلى فئة عضوية (VIP)"}
                          </span>
                          <span>
                            {drawerDetail.has_active_tier_discount && drawerDetail.tier_discount_expires_at
                              ? `خصم الترقية ${drawerDetail.tier_discount_percent}% ساري حتى ${new Date(drawerDetail.tier_discount_expires_at).toLocaleString("ar-IQ")}`
                              : "يُمنح خصم تلقائي لمدة يومين عند كل ترقية"}
                          </span>
                        </div>
                      </div>

                      <div
                        className="form-grid-2"
                        style={{
                          padding: "14px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <div>
                          <div className="form-label">البريد الإلكتروني</div>
                          <div>{drawerDetail.email || "—"}</div>
                        </div>
                        <div>
                          <div className="form-label">المدينة</div>
                          <div>{drawerDetail.city_name || "—"}</div>
                        </div>
                        <div style={{ gridColumn: "1 / -1" }}>
                          <div className="form-label">العنوان الافتراضي</div>
                          <div>{drawerDetail.default_address || "—"}</div>
                        </div>
                        <div style={{ gridColumn: "1 / -1" }}>
                          <div className="form-label">الموقع على الخريطة</div>
                          {drawerDetail.has_location && drawerDetail.default_lat != null && drawerDetail.default_lng != null ? (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                              <span style={{ direction: "ltr", fontSize: "12.5px", color: "#38BDF8", fontWeight: 700 }}>
                                {drawerDetail.default_lat.toFixed(6)}, {drawerDetail.default_lng.toFixed(6)}
                              </span>
                              <a
                                className="btn btn-ghost"
                                style={{ padding: "4px 10px", fontSize: "11.5px", textDecoration: "none" }}
                                href={`https://www.google.com/maps/search/?api=1&query=${drawerDetail.default_lat},${drawerDetail.default_lng}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ExternalLink size={12} /> فتح في خرائط Google
                              </a>
                            </div>
                          ) : (
                            <span style={{ color: "var(--text-secondary)", fontSize: "12.5px" }}>
                              غير محدد بعد — يمكنك تحديده من «تعديل البيانات» أو من صفحة الخريطة.
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="form-label">اللغة المفضلة</div>
                          <div>{drawerDetail.preferred_language === "ar" ? "العربية" : "English"}</div>
                        </div>
                        <div>
                          <div className="form-label">الإشعارات التسويقية</div>
                          <div>{drawerDetail.marketing_opt_in ? "مفعّل" : "غير مفعّل"}</div>
                        </div>
                        <div>
                          <div className="form-label">طلبات مكتملة / ملغاة</div>
                          <div>
                            {drawerDetail.completed_orders_count} مكتمل / {drawerDetail.cancelled_orders_count} ملغي
                          </div>
                        </div>
                        <div>
                          <div className="form-label">تاريخ الانضمام</div>
                          <div>{new Date(drawerDetail.created_at).toLocaleString("ar-IQ")}</div>
                        </div>
                      </div>

                      <div
                        style={{
                          padding: "14px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <div className="form-label" style={{ marginBottom: "6px" }}>
                          ملاحظات الإدارة (CRM)
                        </div>
                        <textarea
                          rows={3}
                          className="form-control"
                          placeholder="أضف ملاحظات داخلية عن العميل أو سلوك الطلبات..."
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
                          <button
                            className="btn btn-yellow"
                            disabled={savingNotes}
                            style={{ padding: "6px 14px", fontSize: "12.5px" }}
                            onClick={handleSaveNotes}
                          >
                            {savingNotes ? "جارٍ الحفظ..." : "حفظ الملاحظات"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Recent Orders */}
                  {drawerTab === "orders" && (
                    <div style={{ overflowX: "auto" }}>
                      {drawerDetail.recent_orders.length === 0 ? (
                        <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "24px 0" }}>
                          لم يقم هذا العميل بأي طلبات حتى الآن.
                        </div>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>رقم الطلب</th>
                              <th>النوع / المتجر</th>
                              <th>الحالة</th>
                              <th>الإجمالي</th>
                              <th>التاريخ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {drawerDetail.recent_orders.map((ord) => (
                              <tr key={ord.id}>
                                <td><strong>{ord.order_number}</strong></td>
                                <td>
                                  <div>{ORDER_TYPE_AR[ord.order_type] ?? ord.order_type}</div>
                                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                                    {ord.store_name || "—"}
                                  </div>
                                </td>
                                <td>
                                  <span className="status-badge badge-blue">
                                    {ORDER_STATUS_AR[ord.status] ?? ord.status}
                                  </span>
                                </td>
                                <td><strong>{formatIQD(ord.total_iqd)}</strong></td>
                                <td style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                                  {new Date(ord.created_at).toLocaleDateString("ar-IQ")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Wallet & Loyalty */}
                  {drawerTab === "wallet" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                      <form
                        onSubmit={handleWalletAdjust}
                        style={{
                          padding: "14px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                          <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            دفتر قيود المحفظة
                            <span className="status-badge badge-slate" style={{ fontSize: "11px" }}>للقراءة فقط — محمية مالياً</span>
                          </strong>
                          <span style={{ color: "#FFC700", fontWeight: 700 }}>
                            الرصيد الحالي: {formatIQD(drawerDetail.wallet.available_balance_iqd)}
                          </span>
                        </div>
                        <div className="form-grid-2">
                          <div className="form-field">
                            <label className="form-label">نوع العملية</label>
                            <select
                              className="form-control"
                              disabled
                              style={{ opacity: 0.75, cursor: "not-allowed" }}
                              value={walletEntryType}
                              onChange={(e) => setWalletEntryType(e.target.value)}
                            >
                              <option value="CREDIT">إيداع رصيد</option>
                              <option value="TOPUP">شحن مباشر</option>
                              <option value="REFUND">استرداد مبلغ</option>
                              <option value="DEBIT">خصم رصيد</option>
                            </select>
                          </div>
                          <div className="form-field">
                            <label className="form-label">المبلغ (د.ع)</label>
                            <input
                              type="number"
                              dir="ltr"
                              min={1}
                              readOnly
                              disabled
                              style={{ opacity: 0.75, cursor: "not-allowed" }}
                              className="form-control"
                              placeholder="مقيّد بصلاحية التعديل المالي"
                              value={walletAmount}
                              onChange={(e) => setWalletAmount(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="form-field">
                          <label className="form-label">سبب العملية / الوصف</label>
                          <input
                            className="form-control"
                            readOnly
                            disabled
                            style={{ opacity: 0.75, cursor: "not-allowed" }}
                            placeholder="التعديلات المالية المباشرة مقيّدة عبر وحدة التسويات المالية"
                            value={walletDesc}
                            onChange={(e) => setWalletDesc(e.target.value)}
                          />
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button type="submit" className="btn btn-yellow" disabled title="التعديلات المالية المباشرة مقيّدة">
                            {busyWallet ? "جارٍ التنفيذ..." : "تنفيذ القيد (مقيّد مالياً)"}
                          </button>
                        </div>

                        {drawerDetail.wallet.recent_ledger.length > 0 && (
                          <div style={{ marginTop: "6px", borderTop: "1px solid var(--border-subtle)", paddingTop: "10px" }}>
                            <div className="form-label" style={{ marginBottom: "6px" }}>آخر حركات المحفظة</div>
                            {drawerDetail.wallet.recent_ledger.map((entry) => (
                              <div
                                key={entry.id}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "12.5px",
                                  padding: "6px 0",
                                  borderBottom: "1px solid var(--border-subtle)",
                                }}
                              >
                                <div>
                                  <strong>{entry.description}</strong>
                                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                                    {entry.entry_type} • {new Date(entry.created_at).toLocaleString("ar-IQ")}
                                  </div>
                                </div>
                                <strong style={{ color: entry.amount_iqd >= 0 ? "#34D399" : "#F87171", direction: "ltr" }}>
                                  {entry.amount_iqd >= 0 ? "+" : ""}
                                  {formatIQD(entry.amount_iqd)}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </form>

                      <form
                        onSubmit={handleLoyaltyAdjust}
                        style={{
                          padding: "14px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>إدارة نقاط الولاء</strong>
                          <span style={{ color: "#C084FC", fontWeight: 700 }}>
                            المتاح: {drawerDetail.loyalty.points_balance} نقطة (التراكمي: {drawerDetail.loyalty.lifetime_points})
                          </span>
                        </div>
                        <div className="form-grid-2">
                          <div className="form-field">
                            <label className="form-label">عدد النقاط (موجب للإضافة / سالب للخصم)</label>
                            <input
                              type="number"
                              className="form-control"
                              placeholder="مثلاً: 250 أو -50"
                              value={loyaltyDelta}
                              onChange={(e) => setLoyaltyDelta(e.target.value)}
                              required
                            />
                          </div>
                          <div className="form-field">
                            <label className="form-label">السبب</label>
                            <input
                              className="form-control"
                              placeholder="مكافأة عميل مميز"
                              value={loyaltyReason}
                              onChange={(e) => setLoyaltyReason(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button type="submit" className="btn btn-ghost" disabled={busyLoyalty}>
                            {busyLoyalty ? "جارٍ التحديث..." : "تحديث النقاط"}
                          </button>
                        </div>

                        {drawerDetail.loyalty.recent_transactions.length > 0 && (
                          <div style={{ marginTop: "6px", borderTop: "1px solid var(--border-subtle)", paddingTop: "10px" }}>
                            <div className="form-label" style={{ marginBottom: "6px" }}>سجل النقاط</div>
                            {drawerDetail.loyalty.recent_transactions.map((tx) => (
                              <div
                                key={tx.id}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "12.5px",
                                  padding: "5px 0",
                                  borderBottom: "1px solid var(--border-subtle)",
                                }}
                              >
                                <span>{tx.reason}</span>
                                <strong style={{ color: tx.points_delta >= 0 ? "#34D399" : "#F87171", direction: "ltr" }}>
                                  {tx.points_delta >= 0 ? "+" : ""}
                                  {tx.points_delta}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </form>
                    </div>
                  )}

                  {/* Tab 4: Support & Notifications */}
                  {drawerTab === "support" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong>التذاكر والشكاوى والإشعارات</strong>
                        <button
                          className="btn btn-yellow"
                          style={{ padding: "6px 12px", fontSize: "12.5px" }}
                          onClick={() => {
                            setNotifyTarget(drawerDetail);
                            setNotifyChannel("PUSH");
                            setNotifyTitle("");
                            setNotifyBody("");
                          }}
                        >
                          <MessageSquare size={14} /> إرسال إشعار جديد
                        </button>
                      </div>

                      <div
                        style={{
                          padding: "12px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <div className="form-label" style={{ marginBottom: "6px" }}>
                          تذاكر الدعم الفني ({drawerDetail.support_tickets.length})
                        </div>
                        {drawerDetail.support_tickets.length === 0 ? (
                          <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>لا توجد تذاكر دعم.</div>
                        ) : (
                          drawerDetail.support_tickets.map((t) => (
                            <div
                              key={t.id}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                padding: "6px 0",
                                borderBottom: "1px solid var(--border-subtle)",
                                fontSize: "13px",
                              }}
                            >
                              <span>{t.subject}</span>
                              <span className="status-badge badge-amber">{t.status}</span>
                            </div>
                          ))
                        )}
                      </div>

                      <div
                        style={{
                          padding: "12px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <div className="form-label" style={{ marginBottom: "6px" }}>
                          آخر الإشعارات المرسلة ({drawerDetail.notifications.length})
                        </div>
                        {drawerDetail.notifications.length === 0 ? (
                          <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>لا توجد إشعارات مرسلة.</div>
                        ) : (
                          drawerDetail.notifications.map((n) => (
                            <div
                              key={n.id}
                              style={{
                                padding: "7px 0",
                                borderBottom: "1px solid var(--border-subtle)",
                                fontSize: "12.5px",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <strong>{n.title_ar}</strong>
                                <span className="status-badge badge-slate">{n.channel}</span>
                              </div>
                              <div style={{ color: "var(--text-secondary)", marginTop: "2px" }}>{n.body_ar}</div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tab 5: Sessions & Security */}
                  {drawerTab === "sessions" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong>الجلسات المسجلة</strong>
                        <button
                          className="btn btn-danger"
                          style={{ padding: "6px 12px", fontSize: "12.5px" }}
                          onClick={() => handleRevokeSessions(drawerDetail.id)}
                        >
                          <KeyRound size={14} /> إنهاء جميع الجلسات النشطة
                        </button>
                      </div>
                      {drawerDetail.sessions.length === 0 ? (
                        <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "20px 0" }}>
                          لا توجد جلسات مسجلة لهذا العميل.
                        </div>
                      ) : (
                        drawerDetail.sessions.map((s) => (
                          <div
                            key={s.id}
                            style={{
                              padding: "10px 12px",
                              borderRadius: "10px",
                              background: "var(--bg-card-elevated)",
                              border: "1px solid var(--border-subtle)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              fontSize: "12.5px",
                            }}
                          >
                            <div>
                              <strong>{s.device_platform || s.device_id || "جهاز غير محدد"}</strong>
                              <div style={{ color: "var(--text-secondary)" }}>
                                IP: {s.ip_address || "—"} • {new Date(s.created_at).toLocaleString("ar-IQ")}
                              </div>
                            </div>
                            <span className={`status-badge ${s.is_valid ? "badge-green" : "badge-slate"}`}>
                              {s.is_valid ? "نشطة" : "منتهية"}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {formModal && (
        <div className="modal-backdrop" onClick={() => setFormModal(null)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "500px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={handleFormSubmit}
              style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}
            >
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px" }}>
                  {formModal.mode === "create" ? "إضافة عميل جديد" : "تعديل بيانات العميل"}
                </h3>
                <button
                  type="button"
                  className="icon-action-btn"
                  onClick={() => setFormModal(null)}
                >
                  <X size={15} />
                </button>
              </div>

              <div className="modal-body">
                {formError && (
                  <div className="login-error-box" style={{ marginBottom: 0 }}>
                    {formError}
                  </div>
                )}

                <div className="form-grid-2" style={{ gap: "10px" }}>
                  <div className="form-field">
                    <label className="form-label">الاسم الكامل *</label>
                    <input
                      className="form-control"
                      placeholder="مثلاً: علي حسين محمد"
                      value={formData.full_name}
                      onChange={(e) => setFormData((f) => ({ ...f, full_name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">رقم الهاتف *</label>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="+9647701234567"
                      value={formData.phone}
                      onChange={(e) => setFormData((f) => ({ ...f, phone: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">المدينة</label>
                    <input
                      className="form-control"
                      placeholder="بغداد"
                      value={formData.city_name || ""}
                      onChange={(e) => setFormData((f) => ({ ...f, city_name: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">العنوان الافتراضي</label>
                    <input
                      className="form-control"
                      placeholder="المنصور - شارع 14 رمضان..."
                      value={formData.default_address || ""}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, default_address: e.target.value }))
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">البريد الإلكتروني</label>
                    <input
                      type="email"
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="customer@example.com"
                      value={formData.email || ""}
                      onChange={(e) => setFormData((f) => ({ ...f, email: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">اللغة المفضلة</label>
                    <select
                      className="form-control"
                      value={formData.preferred_language}
                      onChange={(e) =>
                        setFormData((f) => ({
                          ...f,
                          preferred_language: e.target.value as "ar" | "en",
                        }))
                      }
                    >
                      <option value="ar">العربية</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">فئة الولاء</label>
                  <select
                    className="form-control"
                    value={formData.loyalty_tier}
                    onChange={(e) =>
                      setFormData((f) => ({
                        ...f,
                        loyalty_tier: e.target.value as CustomerLoyaltyTier,
                      }))
                    }
                  >
                    <option value="STANDARD">عادي (STANDARD)</option>
                    <option value="SILVER">فضي (SILVER)</option>
                    <option value="GOLD">ذهبي (GOLD)</option>
                    <option value="VIP">VIP</option>
                  </select>
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                    يبدأ الجديد عادي (0-25 طلب) ويترقى تلقائياً مع خصم يومين عند كل ترقية.
                  </span>
                </div>

                <div
                  style={{
                    padding: "10px",
                    borderRadius: "10px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                    <span className="form-label" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                      <MapPin size={14} color="#38BDF8" /> موقع العميل على الخريطة (للمندوب والمتاجر)
                    </span>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        type="button"
                        className={`btn ${showPickerMap ? "btn-yellow" : "btn-ghost"}`}
                        style={{ padding: "4px 10px", fontSize: "11.5px" }}
                        onClick={() => {
                          if (!showPickerMap && (!latInput.trim() || !lngInput.trim())) {
                            setLatInput("33.315200");
                            setLngInput("44.366100");
                          }
                          setShowPickerMap((v) => !v);
                        }}
                      >
                        <MapPin size={12} /> {showPickerMap ? "إخفاء الخريطة" : "تحديد الموقع من الخريطة"}
                      </button>
                      {(latInput || lngInput) && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "4px 8px", fontSize: "11px" }}
                          onClick={() => {
                            setLatInput("");
                            setLngInput("");
                          }}
                        >
                          مسح
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="form-grid-2" style={{ gap: "8px" }}>
                    <div className="form-field">
                      <label className="form-label">خط العرض (Lat)</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="33.315200"
                        value={latInput}
                        onChange={(e) => setLatInput(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">خط الطول (Lng)</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="44.366100"
                        value={lngInput}
                        onChange={(e) => setLngInput(e.target.value)}
                      />
                    </div>
                  </div>

                  {showPickerMap && (
                    <div style={{ borderRadius: "10px", overflow: "hidden", border: "1px solid var(--border-gold)" }}>
                      <InteractiveMap
                        branches={[]}
                        pickMode={true}
                        onPickLocation={handleModalPickLocation}
                        draftCoords={
                          Number.isFinite(parseFloat(latInput)) && Number.isFinite(parseFloat(lngInput))
                            ? { lat: parseFloat(latInput), lng: parseFloat(lngInput) }
                            : { lat: 33.3152, lng: 44.3661 }
                        }
                        centerTarget={
                          Number.isFinite(parseFloat(latInput)) && Number.isFinite(parseFloat(lngInput))
                            ? { lat: parseFloat(latInput), lng: parseFloat(lngInput), zoom: 14 }
                            : { lat: 33.3152, lng: 44.3661, zoom: 12 }
                        }
                        layerMode="streets"
                        height={200}
                      />
                      <div style={{ padding: "5px 8px", fontSize: "11px", color: "#FFC700", background: "var(--bg-card)" }}>
                        انقر على الخريطة أو اسحب الدبوس لتثبيت موقع العميل بدقة وجلب العنوان تلقائياً.
                      </div>
                    </div>
                  )}
                </div>

                <div className="form-field">
                  <label className="form-label">ملاحظات إدارية</label>
                  <textarea
                    rows={2}
                    className="form-control"
                    style={{ minHeight: "56px" }}
                    value={formData.admin_notes || ""}
                    onChange={(e) => setFormData((f) => ({ ...f, admin_notes: e.target.value }))}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "14px",
                    flexWrap: "wrap",
                    fontSize: "12.5px",
                    padding: "8px 10px",
                    borderRadius: "10px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={formData.is_active !== false}
                      onChange={(e) => setFormData((f) => ({ ...f, is_active: e.target.checked }))}
                    />
                    حساب فعال
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={formData.is_verified !== false}
                      onChange={(e) => setFormData((f) => ({ ...f, is_verified: e.target.checked }))}
                    />
                    موثق
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={formData.marketing_opt_in !== false}
                      onChange={(e) =>
                        setFormData((f) => ({ ...f, marketing_opt_in: e.target.checked }))
                      }
                    />
                    استقبال العروض التسويقية
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setFormModal(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingForm}>
                  {savingForm
                    ? "جارٍ الحفظ..."
                    : formModal.mode === "create"
                      ? "إضافة العميل"
                      : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Notification Modal — Luxury JEEBLI Redesign with Live Phone Preview & Confirmation (Step 4) */}
      {notifyTarget && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setNotifyTarget(null);
            setNotifyConfirmStep(false);
          }}
        >
          <div
            className="modal-box"
            style={{
              width: "min(540px, calc(100vw - 32px))",
              maxWidth: "540px",
              maxHeight: "90dvh",
              padding: 0,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              borderRadius: "18px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* JEEBLI Navy Header */}
            <div
              style={{
                background: "linear-gradient(135deg, #0D1B3E 0%, #172E66 100%)",
                borderBottom: "1px solid rgba(255, 199, 0, 0.4)",
                padding: "14px 18px",
                color: "#FFFFFF",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, display: "flex", alignItems: "center", gap: "8px", color: "#FFFFFF" }}>
                  <Bell size={18} color="#FFC700" />
                  <span>إرسال إشعار مباشر للعميل</span>
                </h3>
                <div style={{ fontSize: "12px", color: "#CBD5E1", marginTop: "3px" }}>
                  رسالة فورية مرتبطة بحساب العميل وسجل الإشعارات
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق نافذة إرسال إشعار مباشر"
                style={{
                  minWidth: "44px",
                  minHeight: "44px",
                  width: "44px",
                  height: "44px",
                  borderRadius: "12px",
                  background: "#FFFFFF",
                  color: "#0D1B3E",
                  border: "1.5px solid #E2E8F0",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
                onClick={() => {
                  setNotifyTarget(null);
                  setNotifyConfirmStep(false);
                }}
              >
                <X size={20} color="#0D1B3E" strokeWidth={2.5} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (notifyChannel === "PUSH") return;
                if (!notifyConfirmStep) {
                  setNotifyConfirmStep(true);
                  return;
                }
                setNotifyConfirmStep(false);
                void handleSendNotify(e);
              }}
              style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
            >
              <div style={{ padding: "16px 18px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px", flex: 1 }}>
                {/* Recipient Card */}
                <div
                  style={{
                    padding: "11px 13px",
                    borderRadius: "12px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "13.5px" }}>{notifyTarget.full_name || "عميل بدون اسم"}</strong>
                      {(notifyTarget.full_name?.includes("TEST") || notifyTarget.email?.includes("test")) && (
                        <span style={{ fontSize: "10.5px", fontWeight: 800, padding: "1px 7px", borderRadius: "999px", background: "rgba(245, 158, 11, 0.18)", color: "#D97706" }}>
                          TEST
                        </span>
                      )}
                    </div>
                    <div dir="ltr" style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", textAlign: "right" }}>
                      {notifyTarget.phone}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 800,
                      padding: "4px 9px",
                      borderRadius: "999px",
                      background:
                        notifyTarget.push_status === "READY"
                          ? "rgba(16, 185, 129, 0.14)"
                          : notifyTarget.push_status === "NEEDS_ACTION"
                            ? "rgba(245, 158, 11, 0.16)"
                            : "rgba(148, 163, 184, 0.18)",
                      color:
                        notifyTarget.push_status === "READY"
                          ? "#059669"
                          : notifyTarget.push_status === "NEEDS_ACTION"
                            ? "#D97706"
                            : "var(--text-secondary)",
                    }}
                  >
                    داخل التطبيق: متاح •{" "}
                    {notifyTarget.push_status === "READY"
                      ? `Push: جاهز (${notifyTarget.push_devices_count ?? 1} جهاز)`
                      : notifyTarget.push_status === "NEEDS_ACTION"
                        ? `Push: مسجل (${notifyTarget.push_devices_count ?? 1} جهاز) — يحتاج تفعيل من الإعدادات`
                        : "Push: لا يوجد جهاز مسجل"}
                  </span>
                </div>

                {/* 3 Channel Cards */}
                <div>
                  <label className="form-label" style={{ marginBottom: "6px", display: "block" }}>اختر قناة الإرسال</label>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: "8px" }}>
                    {(
                      [
                        { key: "IN_APP", title: "داخل التطبيق", desc: "يصل فوراً لصندوق الإشعارات", badge: "متاح وجاهز", available: true },
                        { key: "PUSH", title: "Push فوري", desc: "تنبيه على شاشة الهاتف", badge: "لا يوجد جهاز Push مسجل", available: false },
                        { key: "SMS", title: "رسالة SMS", desc: "رسالة نصية للهاتف", badge: "وضع تجريبي آمن", available: true },
                      ] as const
                    ).map((ch) => {
                      const active = notifyChannel === ch.key;
                      return (
                        <button
                          key={ch.key}
                          type="button"
                          onClick={() => {
                            setNotifyChannel(ch.key);
                            setNotifyConfirmStep(false);
                          }}
                          style={{
                            padding: "10px",
                            borderRadius: "12px",
                            border: active ? "2px solid #FFC700" : "1px solid var(--border-subtle)",
                            background: active ? "rgba(255, 199, 0, 0.12)" : "var(--bg-card-elevated)",
                            color: "var(--text-primary)",
                            textAlign: "right",
                            cursor: "pointer",
                            opacity: ch.available ? 1 : 0.78,
                          }}
                        >
                          <div style={{ fontSize: "13px", fontWeight: 800 }}>{ch.title}</div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>{ch.desc}</div>
                          <div style={{ fontSize: "10.5px", fontWeight: 700, color: ch.key === "IN_APP" ? "#059669" : ch.available ? "#D97706" : "#DC2626", marginTop: "4px" }}>
                            {ch.badge}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {notifyChannel === "PUSH" && (
                  <div
                    role="alert"
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "rgba(239, 68, 68, 0.1)",
                      border: "1px solid rgba(239, 68, 68, 0.35)",
                      color: "#DC2626",
                      fontSize: "12.5px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <span>قناة Push غير متاحة حالياً لهذا العميل (لا يوجد رمز جهاز مسجل). اختر «داخل التطبيق» للإرسال المضمون.</span>
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ padding: "5px 10px", fontSize: "11.5px", minHeight: "34px" }}
                      onClick={() => {
                        setNotifyChannel("IN_APP");
                        setNotifyConfirmStep(false);
                      }}
                    >
                      التبديل إلى داخل التطبيق
                    </button>
                  </div>
                )}

                {/* Quick Templates */}
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontSize: "11.5px", color: "var(--text-secondary)", fontWeight: 700 }}>قوالب سريعة:</span>
                  {[
                    { label: "عرض خاص", t: "عرض خاص لك من جيبلي!", b: "استمتع بتوصيل سريع ومميز على طلبك القادم من مطاعم جيبلي." },
                    { label: "طلبك في الطريق", t: "طلبك في الطريق إليك", b: "مندوب جيبلي في طريقه لتسليم طلبك، يرجى إبقاء الهاتف متاحاً." },
                    { label: "تذكير", t: "تحديث مهم من منصة جيبلي", b: "شكراً لاستخدامك منصة جيبلي، فريق الدعم بخدمتك دائماً." },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "5px 10px", fontSize: "11.5px", minHeight: "34px" }}
                      onClick={() => {
                        setNotifyTitle(tpl.t);
                        setNotifyBody(tpl.b);
                        setNotifyConfirmStep(false);
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <div className="form-field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label className="form-label" htmlFor="direct-notify-title">عنوان الإشعار *</label>
                    <span dir="ltr" style={{ fontSize: "11px", color: "var(--text-muted)" }}>{notifyTitle.length}/80</span>
                  </div>
                  <input
                    id="direct-notify-title"
                    className="form-control"
                    maxLength={80}
                    placeholder="مثال: عرض خاص لك من جيبلي!"
                    value={notifyTitle}
                    onChange={(e) => {
                      setNotifyTitle(e.target.value);
                      setNotifyConfirmStep(false);
                    }}
                    required
                  />
                </div>

                <div className="form-field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label className="form-label" htmlFor="direct-notify-body">نص الرسالة *</label>
                    <span dir="ltr" style={{ fontSize: "11px", color: "var(--text-muted)" }}>{notifyBody.length}/300</span>
                  </div>
                  <textarea
                    id="direct-notify-body"
                    rows={3}
                    maxLength={300}
                    className="form-control"
                    placeholder="اكتب محتوى الرسالة للعميل..."
                    value={notifyBody}
                    onChange={(e) => {
                      setNotifyBody(e.target.value);
                      setNotifyConfirmStep(false);
                    }}
                    required
                  />
                </div>

                {/* Live Phone Notification Preview */}
                <div
                  style={{
                    background: "linear-gradient(135deg, #0D1B3E 0%, #152857 100%)",
                    borderRadius: "14px",
                    padding: "12px 14px",
                    color: "#FFFFFF",
                    border: "1px solid rgba(255, 199, 0, 0.4)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "20px", height: "20px", borderRadius: "6px", background: "#FFC700", color: "#0D1B3E", fontWeight: 900, fontSize: "11px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        ج
                      </span>
                      <span style={{ fontSize: "11px", color: "#FFC700", fontWeight: 800 }}>معاينة حية • جيبلي JEEBLI</span>
                    </div>
                    <span style={{ fontSize: "10.5px", color: "#CBD5E1" }}>الآن</span>
                  </div>
                  <div style={{ fontSize: "13.5px", fontWeight: 800 }}>{notifyTitle.trim() || "عنوان الإشعار سيظهر هنا"}</div>
                  <div style={{ fontSize: "12px", color: "#E2E8F0", marginTop: "3px", lineHeight: 1.55 }}>
                    {notifyBody.trim() || "نص الرسالة سيظهر للعميل بهذا الشكل داخل التطبيق."}
                  </div>
                </div>

                {notifyConfirmStep && notifyChannel !== "PUSH" && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "rgba(255, 199, 0, 0.14)",
                      border: "1px solid rgba(255, 199, 0, 0.45)",
                      fontSize: "12.5px",
                      lineHeight: 1.6,
                    }}
                  >
                    <strong>تأكيد قبل الإرسال:</strong> سيتم إرسال إشعار عبر قناة{" "}
                    <strong>{notifyChannel === "IN_APP" ? "داخل التطبيق" : "رسالة SMS"}</strong> إلى{" "}
                    <strong>{notifyTarget.full_name || notifyTarget.phone}</strong>. اضغط «تأكيد الإرسال الآن» للمتابعة.
                  </div>
                )}
              </div>

              {/* Sticky Footer — Always Visible */}
              <div
                style={{
                  padding: "12px 18px",
                  borderTop: "1px solid var(--border-subtle)",
                  background: "var(--bg-card)",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  style={{
                    minHeight: "44px",
                    padding: "0 16px",
                    borderRadius: "12px",
                    background: "#FFFFFF",
                    color: "#0D1B3E",
                    border: "1.5px solid #0D1B3E",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setNotifyTarget(null);
                    setNotifyConfirmStep(false);
                  }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="btn btn-yellow"
                  style={{ minHeight: "44px", padding: "0 18px", fontWeight: 900 }}
                  disabled={sendingNotify || notifyChannel === "PUSH" || !notifyTitle.trim() || !notifyBody.trim()}
                >
                  {sendingNotify ? "جارٍ الإرسال..." : notifyConfirmStep ? "تأكيد الإرسال الآن" : "مراجعة وإرسال الإشعار"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Password Reset Modal — Professional JEEBLI Redesign (Step 3) */}
      {resetPwdTarget && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setResetPwdTarget(null);
            setResetResult(null);
            setResetError(null);
          }}
        >
          <div
            className="modal-box"
            style={{
              width: "min(480px, calc(100vw - 32px))",
              maxWidth: "480px",
              maxHeight: "90dvh",
              padding: 0,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              borderRadius: "18px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Deep Navy Header */}
            <div
              style={{
                background: "linear-gradient(135deg, #0D1B3E 0%, #172E66 100%)",
                borderBottom: "1px solid rgba(255, 199, 0, 0.4)",
                padding: "14px 18px",
                color: "#FFFFFF",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                <div
                  style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "11px",
                    background: "rgba(255, 199, 0, 0.16)",
                    border: "1px solid rgba(255, 199, 0, 0.45)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Lock size={19} color="#FFC700" />
                </div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, color: "#FFFFFF" }}>
                  إعادة تعيين كلمة مرور العميل
                </h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق نافذة إعادة تعيين كلمة المرور"
                style={{
                  minWidth: "44px",
                  minHeight: "44px",
                  width: "44px",
                  height: "44px",
                  borderRadius: "12px",
                  background: "#FFFFFF",
                  color: "#0D1B3E",
                  border: "1.5px solid #E2E8F0",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
                onClick={() => {
                  setResetPwdTarget(null);
                  setResetResult(null);
                  setResetError(null);
                }}
              >
                <X size={20} color="#0D1B3E" strokeWidth={2.5} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{ padding: "16px 18px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px", flex: 1 }}>
              {/* Target Customer Summary Card */}
              <div
                style={{
                  padding: "11px 13px",
                  borderRadius: "12px",
                  background: "var(--bg-card-elevated)",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "14px" }}>{resetPwdTarget.full_name || "عميل بدون اسم"}</strong>
                    {(resetPwdTarget.full_name?.includes("TEST") || resetPwdTarget.email?.includes("test")) && (
                      <span style={{ fontSize: "10.5px", fontWeight: 800, padding: "1px 7px", borderRadius: "999px", background: "rgba(245, 158, 11, 0.18)", color: "#D97706" }}>
                        TEST
                      </span>
                    )}
                  </div>
                  <div dir="ltr" style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "2px", textAlign: "right" }}>
                    {resetPwdTarget.phone}
                  </div>
                </div>
                <span className={`status-badge ${resetPwdTarget.is_active ? "badge-green" : "badge-red"}`}>
                  {resetPwdTarget.is_active ? "حساب نشط" : "حساب موقوف"}
                </span>
              </div>

              {resetError && (
                <div role="alert" style={{ padding: "10px 12px", borderRadius: "10px", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", color: "#DC2626", fontSize: "12.5px", fontWeight: 700 }}>
                  {resetError}
                </div>
              )}

              {!resetResult ? (
                <>
                  {/* Security Warning Box */}
                  <div
                    style={{
                      padding: "11px 14px",
                      borderRadius: "12px",
                      background: "rgba(255, 199, 0, 0.12)",
                      border: "1px solid rgba(255, 199, 0, 0.45)",
                      fontSize: "12.5px",
                      lineHeight: 1.7,
                      color: "var(--text-primary)",
                    }}
                  >
                    <strong style={{ display: "block", marginBottom: "4px" }}>تنبيه أمني قبل التنفيذ:</strong>
                    <ul style={{ margin: 0, paddingInlineStart: "18px" }}>
                      <li>إصدار كلمة مرور مؤقتة لمرة واحدة تتطلب التغيير عند أول دخول.</li>
                      <li>إنهاء جميع الجلسات النشطة للعميل فوراً على كل الأجهزة.</li>
                      <li>تسجيل العملية بالكامل في سجل التدقيق الأمني.</li>
                    </ul>
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="reset-admin-pwd">كلمة مرور حسابك الإداري</label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="reset-admin-pwd"
                        type={showResetAdminPassword ? "text" : "password"}
                        className="form-control"
                        autoComplete="current-password"
                        style={{ paddingInlineEnd: "44px" }}
                        value={resetAdminPassword}
                        onChange={(e) => setResetAdminPassword(e.target.value)}
                        placeholder="أدخل كلمة مرورك الإدارية"
                      />
                      <button
                        type="button"
                        aria-label={showResetAdminPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                        onClick={() => setShowResetAdminPassword((v) => !v)}
                        style={{
                          position: "absolute",
                          top: "50%",
                          insetInlineEnd: "6px",
                          transform: "translateY(-50%)",
                          width: "34px",
                          height: "34px",
                          borderRadius: "8px",
                          border: "none",
                          background: "transparent",
                          color: "var(--text-secondary)",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                        }}
                      >
                        {showResetAdminPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="reset-admin-totp">أو رمز MFA الحالي (6 أرقام)</label>
                    <input
                      id="reset-admin-totp"
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={6}
                      className="form-control"
                      style={{ textAlign: "center", fontSize: "17px", letterSpacing: "0.28em", fontWeight: 800 }}
                      value={resetAdminTotp}
                      onChange={(e) => setResetAdminTotp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                    />
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      يكفي إدخال كلمة مرورك الإدارية أو رمز المصادقة الثنائية (MFA) لتأكيد العملية.
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ padding: "12px", borderRadius: "12px", background: "rgba(16, 185, 129, 0.12)", border: "1px solid rgba(16, 185, 129, 0.35)", fontSize: "13px" }}>
                    تمت إعادة التعيين بنجاح وإنهاء <strong>{resetResult.revoked_sessions}</strong> جلسة نشطة للعميل.
                  </div>
                  <div style={{ padding: "12px", borderRadius: "12px", background: "var(--bg-card-elevated)", border: "1px solid var(--border-gold)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <div>
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>كلمة المرور المؤقتة (تُعرض مرة واحدة فقط):</div>
                      <code dir="ltr" style={{ fontSize: "15.5px", fontWeight: 900, color: "#FFC700" }}>{resetResult.temporary_password}</code>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 12px", fontSize: "12px", minHeight: "38px" }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(resetResult.temporary_password);
                        showToast("success", "تم نسخ كلمة المرور المؤقتة.");
                      }}
                    >
                      نسخ
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: "12px 18px",
                borderTop: "1px solid var(--border-subtle)",
                background: "var(--bg-card)",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                flexShrink: 0,
              }}
            >
              {!resetResult ? (
                <>
                  {!resetAdminPassword.trim() && resetAdminTotp.length < 6 && (
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", textAlign: "center" }}>
                      أدخل كلمة المرور أو رمز MFA للتفعيل
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                    <button
                      type="button"
                      style={{
                        minHeight: "44px",
                        padding: "0 16px",
                        borderRadius: "12px",
                        background: "#FFFFFF",
                        color: "#0D1B3E",
                        border: "1.5px solid #0D1B3E",
                        fontWeight: 800,
                        fontSize: "13px",
                        cursor: "pointer",
                      }}
                      onClick={() => setResetPwdTarget(null)}
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ minHeight: "44px", padding: "0 18px", fontWeight: 900 }}
                      disabled={resetBusy || (!resetAdminPassword.trim() && resetAdminTotp.length < 6)}
                      onClick={async () => {
                        setResetBusy(true);
                        setResetError(null);
                        try {
                          const res = await api.resetCustomerPassword(resetPwdTarget.id, {
                            admin_password: resetAdminPassword || undefined,
                            admin_totp_code: resetAdminTotp || undefined,
                          });
                          setResetResult({
                            temporary_password: res.temporary_password,
                            revoked_sessions: res.revoked_sessions,
                          });
                          setResetAdminPassword("");
                          setResetAdminTotp("");
                        } catch (err) {
                          setResetError(err instanceof Error ? err.message : "تعذر إعادة تعيين كلمة المرور.");
                        } finally {
                          setResetBusy(false);
                        }
                      }}
                    >
                      {resetBusy ? "جارٍ التنفيذ..." : "تأكيد وإصدار كلمة مرور مؤقتة"}
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-yellow"
                  style={{ minHeight: "44px", width: "100%", fontWeight: 900 }}
                  onClick={() => {
                    setResetPwdTarget(null);
                    setResetResult(null);
                  }}
                >
                  تم (إغلاق وإخفاء كلمة المرور)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px", color: "#F87171" }}>
              <ShieldAlert size={22} />
              <h3 style={{ margin: 0 }}>تأكيد حذف العميل</h3>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: "14px", lineHeight: 1.6 }}>
              هل أنت متأكد من حذف العميل <strong>{deleteTarget.full_name || deleteTarget.phone}</strong> (
              <span style={{ direction: "ltr", display: "inline-block" }}>{deleteTarget.phone}</span>)؟
            </p>
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.35)",
                fontSize: "12.5px",
                lineHeight: 1.6,
                marginBottom: "16px",
              }}
            >
              {deleteTarget.orders_count > 0 || deleteTarget.wallet_balance_iqd !== 0 ? (
                <>
                  يمتلك هذا العميل <strong>{deleteTarget.orders_count}</strong> طلب ورصيد{" "}
                  <strong>{formatIQD(deleteTarget.wallet_balance_iqd)}</strong>؛ سيتم حذفه من قائمة العملاء
                  وإخفاء بياناته الشخصية مع الاحتفاظ بالسجلات المالية والطلبات للامتثال المحاسبي.
                </>
              ) : (
                <>لا يمتلك هذا العميل طلبات أو قيوداً مالية؛ سيتم حذف حسابه نهائياً من النظام.</>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
                تراجع
              </button>
              <button className="btn btn-danger" disabled={deleting} onClick={handleConfirmDelete}>
                {deleting ? "جارٍ الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Row Actions Dropdown */}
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
              const c = actionMenu.customer;
              setActionMenu(null);
              void openDrawer(c.id);
            }}
          >
            <Eye size={14} color="#FFC700" />
            <span>عرض ملف العميل</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const c = actionMenu.customer;
              setActionMenu(null);
              openEditModal(c);
            }}
          >
            <Pencil size={14} />
            <span>تعديل بيانات العميل</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const c = actionMenu.customer;
              setActionMenu(null);
              setNotifyTarget(c);
              setNotifyChannel("IN_APP");
              setNotifyTitle("");
              setNotifyBody("");
              setNotifyConfirmStep(false);
            }}
          >
            <Bell size={14} />
            <span>إرسال إشعار مباشر</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const c = actionMenu.customer;
              setActionMenu(null);
              setResetPwdTarget(c);
              setResetAdminPassword("");
              setResetAdminTotp("");
              setResetResult(null);
              setResetError(null);
            }}
          >
            <ShieldAlert size={14} color="#FFC700" />
            <span>إعادة تعيين كلمة المرور</span>
          </button>
          {actionMenu.customer.is_active ? (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#FBBF24" }}
              onClick={() => {
                const c = actionMenu.customer;
                setActionMenu(null);
                void handleToggleActive(c);
              }}
            >
              <ShieldOff size={14} />
              <span>إيقاف الحساب</span>
            </button>
          ) : (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#34D399" }}
              onClick={() => {
                const c = actionMenu.customer;
                setActionMenu(null);
                void handleToggleActive(c);
              }}
            >
              <UserCheck size={14} />
              <span>تفعيل الحساب</span>
            </button>
          )}
          <button
            type="button"
            className="rider-actions-item danger"
            onClick={() => {
              const c = actionMenu.customer;
              setActionMenu(null);
              setDeleteTarget(c);
            }}
          >
            <Trash2 size={14} />
            <span>حذف العميل</span>
          </button>
        </div>
      )}
    </div>
  );
}
