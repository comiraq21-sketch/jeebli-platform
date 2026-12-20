import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Archive,
  Bell,
  Bike,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FolderArchive,
  KeyRound,
  Mail,
  MapPin,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

import { api } from "../api/client";
import { MaskedPhone } from "../components/MaskedPhone";
import { QuickTopUpModal, type QuickTopUpTargetRider } from "../components/QuickTopUpModal";
import type {
  DispatchZoneRecord,
  RiderDetailRecord,
  RiderDocumentRecord,
  RiderDocumentStatus,
  RiderDocumentType,
  RiderRecord,
  RiderStatsRecord,
  RiderVehicleTypeItem,
  RiderWritePayload,
  PaginationMeta,
} from "../types/api";
import { PaginationBar } from "../components/PaginationBar";

const STATUS_BADGES: Record<RiderRecord["status"], { label: string; cls: string }> = {
  NEW: { label: "جديد", cls: "badge-slate" },
  PENDING_REVIEW: { label: "بانتظار المراجعة", cls: "badge-amber" },
  ACTIVE: { label: "فعال", cls: "badge-green" },
  REJECTED: { label: "مرفوض", cls: "badge-red" },
  SUSPENDED: { label: "موقوف", cls: "badge-red" },
};

const DEFAULT_VEHICLE_TYPES: RiderVehicleTypeItem[] = [
  { code: "MOTORCYCLE", label_ar: "دراجة نارية" },
  { code: "CAR", label_ar: "سيارة" },
  { code: "BICYCLE", label_ar: "دراجة هوائية" },
  { code: "VAN", label_ar: "فان" },
];

const DOC_TYPES: Array<{ code: RiderDocumentType; label: string; required: boolean }> = [
  { code: "NATIONAL_ID_FRONT", label: "البطاقة الوطنية الموحدة (أمامي)", required: true },
  { code: "NATIONAL_ID_BACK", label: "البطاقة الوطنية الموحدة (خلفي)", required: true },
  { code: "RESIDENCE_CARD", label: "بطاقة السكن", required: true },
  { code: "DRIVING_LICENSE", label: "إجازة السوق", required: true },
  { code: "VEHICLE_REGISTRATION", label: "سنوية المركبة", required: true },
  { code: "PERSONAL_PHOTO", label: "صورة شخصية للمندوب", required: true },
  { code: "OTHER", label: "مستند إضافي", required: false },
];

const DOC_STATUS_BADGE: Record<RiderDocumentStatus, { label: string; cls: string }> = {
  PENDING: { label: "قيد المراجعة", cls: "badge-amber" },
  APPROVED: { label: "معتمد ومؤرشف", cls: "badge-green" },
  REJECTED: { label: "مرفوض", cls: "badge-red" },
};

const ORDER_STATUS_AR: Record<string, { label: string; cls: string }> = {
  CREATED: { label: "طلب جديد", cls: "badge-slate" },
  ACCEPTED: { label: "تم القبول", cls: "badge-amber" },
  PREPARING: { label: "قيد التحضير", cls: "badge-amber" },
  READY: { label: "جاهز للاستلام", cls: "badge-amber" },
  ASSIGNED: { label: "تم التعيين للمندوب", cls: "badge-amber" },
  PICKED_UP: { label: "تم الاستلام", cls: "badge-green" },
  ON_THE_WAY: { label: "في الطريق للعميل", cls: "badge-green" },
  DELIVERED: { label: "مكتمل", cls: "badge-green" },
  CANCELLED: { label: "ملغي", cls: "badge-red" },
};

const LEDGER_TYPE_AR: Record<string, string> = {
  CREDIT: "إيداع / مكافأة",
  DEBIT: "خصم / استقطاع",
  TOPUP: "شحن محفظة",
  ADJUSTMENT: "تسوية إدارية",
  COMMISSION: "أجرة / عمولة توصيل",
  SETTLEMENT: "تحصيل / تسوية",
};

function formatIQD(value: number): string {
  return `${Number(value || 0).toLocaleString("en-US")} د.ع`;
}

function RiderAvatar({
  avatarUrl,
  name,
  size = 42,
}: {
  avatarUrl?: string;
  name: string;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgError) {
    return (
      <div
        className="customer-avatar"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          padding: 0,
          overflow: "hidden",
          border: "1.5px solid rgba(255, 199, 0, 0.55)",
          background: "#0D1B3E",
        }}
      >
        <img
          src={avatarUrl}
          alt={name || "صورة المندوب"}
          onError={() => setImgError(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>
    );
  }
  return (
    <div
      className="customer-avatar tier-avatar-GOLD"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        border: "1.5px solid rgba(255, 199, 0, 0.6)",
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 28 28"
        fill="none"
      >
        <circle cx="6.5" cy="20" r="3.4" fill="#FFFFFF" fillOpacity="0.92" stroke="#0D1B3E" strokeWidth="1.7" />
        <circle cx="21.5" cy="20" r="3.4" fill="#FFFFFF" fillOpacity="0.92" stroke="#0D1B3E" strokeWidth="1.7" />
        <rect x="3.4" y="9" width="6.2" height="4.8" rx="1.2" fill="#0D1B3E" />
        <path d="M6.5 20l4-6.2h6.8l4.2 6.2" stroke="#0D1B3E" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M14.8 13.8l2-4.6h3.2" stroke="#0D1B3E" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.4 13.8h4.2" stroke="#0D1B3E" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="21.2" cy="11.2" r="1.4" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

function generateStrongPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  let out = "Jb!";
  for (let i = 0; i < 9; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const EMPTY_RIDER_FORM: RiderWritePayload = {
  full_name: "",
  phone: "+9647",
  email: "",
  password: "",
  vehicle_type: "MOTORCYCLE",
  plate_number: "",
  city_name: "بغداد",
  working_areas: [],
  national_id_number: "",
  admin_notes: "",
  status: "ACTIVE",
  rejection_reason: "",
  is_online: false,
  is_active: true,
};

export function RidersPage({ onChanged }: { onChanged?: () => void }) {
  const [mainTab, setMainTab] = useState<"riders" | "archive">("riders");
  const [dispatchZones, setDispatchZones] = useState<DispatchZoneRecord[]>([]);
  const [zonePickerOpen, setZonePickerOpen] = useState(false);
  const [zonePickerSearch, setZonePickerSearch] = useState("");
  const [zonePickerDraft, setZonePickerDraft] = useState<string[]>([]);
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stats, setStats] = useState<RiderStatsRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Riders Filters & Selection
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [vehicleFilter, setVehicleFilter] = useState<string>("");
  const [onlineFilter, setOnlineFilter] = useState<"" | "true" | "false">("");
  const [ordering, setOrdering] = useState<string>("newest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyBulk, setBusyBulk] = useState(false);

  // 360° Rider Detail Drawer
  const [drawerOpenId, setDrawerOpenId] = useState<string | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<RiderDetailRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"overview" | "documents" | "wallet" | "orders" | "sessions">(
    "overview"
  );

  // Create / Edit Rider Modal + Avatar + Dynamic Vehicle Types
  const [vehicleTypes, setVehicleTypes] = useState<RiderVehicleTypeItem[]>(DEFAULT_VEHICLE_TYPES);
  const [vehicleManagerOpen, setVehicleManagerOpen] = useState(false);
  const [draftVehicleTypes, setDraftVehicleTypes] = useState<RiderVehicleTypeItem[]>([]);
  const [newVehicleLabel, setNewVehicleLabel] = useState("");
  const [savingVehicles, setSavingVehicles] = useState(false);
  const [vehicleModalError, setVehicleModalError] = useState<string | null>(null);
  const [uploadingDrawerAvatar, setUploadingDrawerAvatar] = useState(false);
  const [topUpTargetRider, setTopUpTargetRider] = useState<QuickTopUpTargetRider | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRider, setEditingRider] = useState<RiderRecord | null>(null);
  const [formState, setFormState] = useState<RiderWritePayload>(EMPTY_RIDER_FORM);
  const [workingAreasText, setWorkingAreasText] = useState("");
  const [workingZoneIds, setWorkingZoneIds] = useState<string[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string>("");
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Floating Row Actions Dropdown
  const [actionMenu, setActionMenu] = useState<{
    rider: RiderRecord;
    top: number;
    left: number;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  // Password Reset Modal
  const [passwordTarget, setPasswordTarget] = useState<RiderRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [revokeSessionsOnPwd, setRevokeSessionsOnPwd] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);

  // Suspend / Reject & Delete Modals
  const [rejectModal, setRejectModal] = useState<{ id: string; name: string; target: "REJECTED" | "SUSPENDED" } | null>(
    null
  );
  const [reason, setReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<RiderRecord | null>(null);
  const [deletingRider, setDeletingRider] = useState(false);

  // Drawer sub-forms (Wallet adjust & Direct Notification)
  const [walletEntryType, setWalletEntryType] = useState<"CREDIT" | "DEBIT" | "TOPUP" | "ADJUSTMENT">("CREDIT");
  const [walletAmount, setWalletAmount] = useState("");
  const [walletDesc, setWalletDesc] = useState("");
  const [adjustingWallet, setAdjustingWallet] = useState(false);

  const [notifChannel, setNotifChannel] = useState<"PUSH" | "SMS" | "EMAIL">("PUSH");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [sendingNotif, setSendingNotif] = useState(false);

  // Document Archive State
  const [archiveDocs, setArchiveDocs] = useState<RiderDocumentRecord[]>([]);
  const [archiveSummary, setArchiveSummary] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveRiderFilter, setArchiveRiderFilter] = useState("");
  const [archiveDocTypeFilter, setArchiveDocTypeFilter] = useState("");
  const [archiveStatusFilter, setArchiveStatusFilter] = useState("");
  const [archiveSearch, setArchiveSearch] = useState("");

  // Upload Document Modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadRiderId, setUploadRiderId] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDocNumber, setUploadDocNumber] = useState("");
  const [uploadExpiresAt, setUploadExpiresAt] = useState("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadExternalUrl, setUploadExternalUrl] = useState("");
  const [uploadInitialStatus, setUploadInitialStatus] = useState<RiderDocumentStatus>("APPROVED");
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Document Lightbox Preview + Review Modal
  const [previewDoc, setPreviewDoc] = useState<RiderDocumentRecord | null>(null);
  const [docReviewNote, setDocReviewNote] = useState("");
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadRidersAndStats(silent = false, nextPage = page, nextPageSize = pageSize) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (vehicleFilter) qs.set("vehicle_type", vehicleFilter);
      if (onlineFilter) qs.set("is_online", onlineFilter);
      if (ordering) qs.set("ordering", ordering);

      const [ridersPage, statsRes] = await Promise.all([
        api.getAdminRidersPage(qs.toString()),
        api.getRiderStats().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
      ]);
      setRiders(ridersPage.items);
      setPagination(ridersPage.pagination);
      setPage(ridersPage.pagination.page);
      setPageSize(ridersPage.pagination.page_size);
      if (statsRes.ok) {
        setStats(statsRes.v);
      } else {
        setLoadError("تعذر تحميل إحصائيات المندوبين (يرجى إعادة المحاولة).");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر تحميل بيانات المندوبين.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function loadArchive(silent = false) {
    if (!silent) setArchiveLoading(true);
    try {
      const qs = new URLSearchParams();
      if (archiveRiderFilter) qs.set("rider_id", archiveRiderFilter);
      if (archiveDocTypeFilter) qs.set("doc_type", archiveDocTypeFilter);
      if (archiveStatusFilter) qs.set("status", archiveStatusFilter);
      if (archiveSearch.trim()) qs.set("search", archiveSearch.trim());

      const res = await api.getRiderDocumentArchive(qs.toString());
      setArchiveDocs(res.documents);
      setArchiveSummary(res.summary);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحميل أرشيف المستندات.");
    } finally {
      if (!silent) setArchiveLoading(false);
    }
  }

  async function refreshAll(alsoDetailId?: string | null) {
    await Promise.all([loadRidersAndStats(true), loadArchive(true)]);
    const targetId = alsoDetailId ?? drawerOpenId;
    if (targetId) {
      try {
        const detail = await api.getRiderDetail(targetId);
        setDrawerDetail(detail);
      } catch {
        setDrawerOpenId(null);
        setDrawerDetail(null);
      }
    }
    onChanged?.();
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRidersAndStats();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, statusFilter, vehicleFilter, onlineFilter, ordering]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadArchive();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [archiveRiderFilter, archiveDocTypeFilter, archiveStatusFilter, archiveSearch]);

  function openZonePickerModal() {
    let existingIds = [...workingZoneIds];
    if (existingIds.length === 0 && workingAreasText.trim()) {
      const legacyNames = workingAreasText
        .split(/[،,]/)
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      existingIds = dispatchZones
        .filter((z) => legacyNames.includes(z.name_ar.trim().toLowerCase()))
        .map((z) => z.id);
    }
    setZonePickerDraft(existingIds);
    setZonePickerSearch("");
    setZonePickerOpen(true);
    void (async () => {
      try {
        const pz = await api.getDeliveryPricingAndZones();
        setDispatchZones(pz.zones);
      } catch {
        // keep current
      }
    })();
  }

  function applyZonePickerSelection() {
    setWorkingZoneIds(zonePickerDraft);
    const names = zonePickerDraft
      .map((zid) => dispatchZones.find((z) => z.id === zid)?.name_ar || zid)
      .filter(Boolean);
    setWorkingAreasText(names.join("، "));
    setZonePickerOpen(false);
  }

  useEffect(() => {
    void (async () => {
      try {
        const pz = await api.getDeliveryPricingAndZones();
        setDispatchZones(pz.zones);
      } catch {
        // keep empty
      }
    })();
  }, []);

  async function openDrawer(riderId: string, tab: typeof drawerTab = "overview") {
    setDrawerOpenId(riderId);
    setDrawerTab(tab);
    setDrawerLoading(true);
    setWalletAmount("");
    setWalletDesc("");
    setNotifTitle("");
    setNotifBody("");
    try {
      const detail = await api.getRiderDetail(riderId);
      setDrawerDetail(detail);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر جلب ملف المندوب.");
      setDrawerOpenId(null);
    } finally {
      setDrawerLoading(false);
    }
  }

  function getVehicleLabel(code: string): string {
    return vehicleTypes.find((v) => v.code === code)?.label_ar || code;
  }

  useEffect(() => {
    void api
      .getRiderVehicleTypes()
      .then((items) => {
        if (items.length > 0) setVehicleTypes(items);
      })
      .catch(() => {});
  }, []);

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

  function openCreateModal() {
    setEditingRider(null);
    setFormState({
      ...EMPTY_RIDER_FORM,
      vehicle_type: vehicleTypes[0]?.code || "MOTORCYCLE",
    });
    setWorkingAreasText("");
    setWorkingZoneIds([]);
    setAvatarFile(null);
    setAvatarPreviewUrl("");
    setRemoveAvatarFlag(false);
    setFormError(null);
    setFormModalOpen(true);
  }

  function openEditModal(r: RiderRecord) {
    setEditingRider(r);
    setFormState({
      full_name: r.full_name || "",
      phone: r.phone,
      email: r.email || "",
      vehicle_type: r.vehicle_type,
      plate_number: r.plate_number || "",
      city_name: r.city_name || "",
      working_areas: r.working_areas || [],
      national_id_number: r.national_id_number || "",
      admin_notes: r.admin_notes || "",
      status: r.status,
      rejection_reason: r.rejection_reason || "",
      is_online: r.is_online,
      is_active: r.user_is_active,
    });
    setWorkingAreasText((r.working_areas || []).join("، "));
    const migratedZoneIds =
      r.working_zone_ids && r.working_zone_ids.length > 0
        ? r.working_zone_ids
        : (r.working_areas || [])
            .map((name) => dispatchZones.find((z) => z.name_ar.trim().toLowerCase() === name.trim().toLowerCase())?.id)
            .filter((id): id is string => Boolean(id));
    setWorkingZoneIds(migratedZoneIds);
    setAvatarFile(null);
    setAvatarPreviewUrl(r.avatar_url || "");
    setRemoveAvatarFlag(false);
    setFormError(null);
    setFormModalOpen(true);
  }

  function openVehicleManagerModal() {
    setDraftVehicleTypes(vehicleTypes.map((v) => ({ ...v })));
    setNewVehicleLabel("");
    setVehicleModalError(null);
    setVehicleManagerOpen(true);
  }

  function addDraftVehicleType() {
    const label = newVehicleLabel.trim();
    if (!label) {
      setVehicleModalError("يرجى كتابة اسم نوع المركبة أولاً.");
      return;
    }
    const exists = draftVehicleTypes.some(
      (item) => item.label_ar.trim().toLowerCase() === label.toLowerCase()
    );
    if (exists) {
      setVehicleModalError("هذا النوع موجود بالفعل في القائمة.");
      return;
    }
    const code = `CUSTOM_${Date.now().toString(36).toUpperCase()}`;
    setDraftVehicleTypes((prev) => [...prev, { code, label_ar: label }]);
    setNewVehicleLabel("");
    setVehicleModalError(null);
  }

  async function handleSaveVehicleTypes(e: FormEvent) {
    e.preventDefault();
    setVehicleModalError(null);

    let nextItems = draftVehicleTypes.map((item) => ({
      ...item,
      label_ar: item.label_ar.trim(),
    }));

    const pendingNew = newVehicleLabel.trim();
    if (pendingNew) {
      const alreadyExists = nextItems.some(
        (item) => item.label_ar.toLowerCase() === pendingNew.toLowerCase()
      );
      if (!alreadyExists) {
        nextItems = [
          ...nextItems,
          { code: `CUSTOM_${Date.now().toString(36).toUpperCase()}`, label_ar: pendingNew },
        ];
      }
      setNewVehicleLabel("");
    }

    const cleaned = nextItems.filter((item) => item.label_ar.length > 0);
    if (cleaned.length === 0) {
      const msg = "يجب الإبقاء على نوع مركبة واحد على الأقل.";
      setVehicleModalError(msg);
      showToast("error", msg);
      return;
    }

    setSavingVehicles(true);
    try {
      const saved = await api.saveRiderVehicleTypes(cleaned);
      setVehicleTypes(saved);
      if (!saved.some((v) => v.code === formState.vehicle_type)) {
        setFormState((s) => ({ ...s, vehicle_type: saved[0].code }));
      }
      setVehicleManagerOpen(false);
      showToast("success", "تم حفظ وتحديث أنواع المركبات بنجاح.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر حفظ أنواع المركبات.";
      setVehicleModalError(msg);
      showToast("error", msg);
    } finally {
      setSavingVehicles(false);
    }
  }

  async function handleQuickAvatarChange(riderId: string, file: File) {
    setUploadingDrawerAvatar(true);
    try {
      await api.uploadRiderAvatar(riderId, file);
      showToast("success", "تم تحديث الصورة الشخصية للمندوب بنجاح.");
      await refreshAll(riderId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر رفع الصورة الشخصية.");
    } finally {
      setUploadingDrawerAvatar(false);
    }
  }

  async function handleSaveForm(e: FormEvent) {
    e.preventDefault();
    setSavingForm(true);
    setFormError(null);
    let savedId = editingRider?.id ?? "";
    let savedName = formState.full_name.trim();
    const isEdit = Boolean(editingRider);

    try {
      const payload: RiderWritePayload = {
        ...formState,
        full_name: formState.full_name.trim(),
        phone: formState.phone.trim(),
        email: formState.email?.trim() || null,
        city_name: formState.city_name?.trim() || "",
        plate_number: formState.plate_number?.trim() || "",
        national_id_number: formState.national_id_number?.trim() || "",
        admin_notes: formState.admin_notes?.trim() || "",
        working_zone_ids: workingZoneIds,
      };
      delete payload.working_areas;
      if (editingRider) {
        delete payload.password;
        const updated = await api.updateRider(editingRider.id, payload);
        savedId = updated.id;
        savedName = updated.full_name || savedName;
      } else {
        if (!payload.password?.trim()) {
          delete payload.password;
        }
        const created = await api.createRider(payload);
        savedId = created.id;
        savedName = created.full_name || savedName;
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "تعذر حفظ بيانات المندوب.");
      setSavingForm(false);
      return;
    }

    let avatarWarning: string | null = null;
    try {
      if (savedId && avatarFile) {
        await api.uploadRiderAvatar(savedId, avatarFile);
      } else if (savedId && removeAvatarFlag && editingRider?.avatar_url) {
        await api.deleteRiderAvatar(savedId);
      }
    } catch (e) {
      avatarWarning = e instanceof Error ? e.message : "تم حفظ المندوب ولكن تعذر رفع الصورة الشخصية.";
    } finally {
      setSavingForm(false);
    }

    setFormModalOpen(false);
    await refreshAll(drawerOpenId === savedId ? savedId : editingRider?.id);

    if (avatarWarning) {
      showToast("error", avatarWarning);
    } else {
      showToast(
        "success",
        isEdit
          ? `تم تحديث بيانات المندوب «${savedName}» بنجاح.`
          : `تم إنشاء حساب المندوب «${savedName}» وحفظ صورته بنجاح.`
      );
    }
  }

  function openPasswordModal(r: RiderRecord) {
    setPasswordTarget(r);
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
      const res = await api.resetRiderPassword(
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
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تغيير كلمة المرور.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleToggleAccount(r: RiderRecord) {
    try {
      const updated = await api.toggleRiderAccount(r.id);
      showToast(
        "success",
        updated.user_is_active
          ? `تم تفعيل حساب المندوب «${updated.full_name}».`
          : `تم إيقاف حساب المندوب «${updated.full_name}» وإنهاء جلساته.`
      );
      await refreshAll(r.id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تغيير حالة الحساب.");
    }
  }

  async function changeStatus(riderId: string, newStatus: string, rejectionReason = "") {
    try {
      await api.updateRiderStatus(riderId, newStatus, rejectionReason);
      showToast("success", "تم تحديث حالة المندوب بنجاح.");
      await refreshAll(riderId);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحديث حالة المندوب.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletingRider(true);
    try {
      const res = await api.deleteRider(deleteTarget.id);
      showToast("success", res.message);
      if (drawerOpenId === deleteTarget.id) {
        setDrawerOpenId(null);
        setDrawerDetail(null);
      }
      setDeleteTarget(null);
      await refreshAll(null);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حذف المندوب.");
    } finally {
      setDeletingRider(false);
    }
  }

  async function handleBulkStatus(targetStatus: "ACTIVE" | "SUSPENDED") {
    if (!selectedIds.length) return;
    const ok = window.confirm(
      targetStatus === "SUSPENDED"
        ? `تأكيد إيقاف ${selectedIds.length} مندوب دفعة واحدة؟`
        : `تأكيد تفعيل ${selectedIds.length} مندوب دفعة واحدة؟`
    );
    if (!ok) return;
    setBusyBulk(true);
    try {
      const res = await api.bulkUpdateRiderStatus(selectedIds, targetStatus);
      showToast(
        "success",
        `تم تحديث حالة ${res.updated_count} مندوب إلى «${targetStatus === "ACTIVE" ? "فعال" : "موقوف"}».`
      );
      setSelectedIds([]);
      await refreshAll();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تنفيذ الإجراء الجماعي.");
    } finally {
      setBusyBulk(false);
    }
  }

  async function handleWalletAdjust(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail) return;
    const amt = parseInt(walletAmount, 10);
    if (!Number.isFinite(amt) || amt === 0 || !walletDesc.trim()) {
      showToast("error", "يرجى إدخال مبلغ صحيح ووصف القيد.");
      return;
    }
    const opLabel = walletEntryType === "DEBIT" ? "خصم" : "إضافة";
    if (
      !window.confirm(
        `تأكيد عملية مالية (${opLabel}) بمبلغ ${Math.abs(amt).toLocaleString("en-US")} د.ع على محفظة المندوب «${drawerDetail.full_name || drawerDetail.phone}»؟`
      )
    ) {
      return;
    }
    setAdjustingWallet(true);
    try {
      const res = await api.adjustRiderWallet(drawerDetail.id, {
        entry_type: walletEntryType,
        amount_iqd: amt,
        description: walletDesc.trim(),
      });
      showToast("success", `تم تعديل محفظة المندوب. الرصيد الجديد: ${formatIQD(res.available_balance_iqd)}`);
      setWalletAmount("");
      setWalletDesc("");
      await refreshAll(drawerDetail.id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تعديل المحفظة.");
    } finally {
      setAdjustingWallet(false);
    }
  }

  async function handleSendNotif(e: FormEvent) {
    e.preventDefault();
    if (!drawerDetail || !notifTitle.trim() || !notifBody.trim()) return;
    setSendingNotif(true);
    try {
      await api.sendRiderNotification(drawerDetail.id, {
        channel: notifChannel,
        title_ar: notifTitle.trim(),
        body_ar: notifBody.trim(),
      });
      showToast("success", "تم إرسال الإشعار للمندوب وحفظه في السجل.");
      setNotifTitle("");
      setNotifBody("");
      await refreshAll(drawerDetail.id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر إرسال الإشعار.");
    } finally {
      setSendingNotif(false);
    }
  }

  async function handleRevokeSessions(riderId: string) {
    try {
      const res = await api.revokeRiderSessions(riderId);
      showToast("success", `تم إنهاء ${res.revoked_count} جلسة نشطة للمندوب.`);
      await refreshAll(riderId);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر إنهاء الجلسات.");
    }
  }

  function openUploadDocModal(prefillRiderId = "") {
    const targetId = prefillRiderId || archiveRiderFilter || riders[0]?.id || "";
    const targetRider = riders.find((r) => r.id === targetId);
    setUploadRiderId(targetId);
    setUploadTitle(targetRider?.city_name || "");
    setUploadDocNumber(targetRider?.national_id_number || "");
    setUploadExpiresAt("");
    setUploadFiles([]);
    setUploadExternalUrl("");
    setUploadInitialStatus("APPROVED");
    setUploadModalOpen(true);
  }

  async function handleUploadDoc(e: FormEvent) {
    e.preventDefault();
    if (!uploadRiderId) {
      showToast("error", "يرجى اختيار المندوب.");
      return;
    }
    if (!uploadDocNumber.trim()) {
      showToast("error", "يرجى إدخال رقم البطاقة الوطنية.");
      return;
    }
    if (!uploadTitle.trim()) {
      showToast("error", "يرجى إدخال عنوان السكن.");
      return;
    }
    if (!uploadExpiresAt) {
      showToast("error", "يرجى تحديد تاريخ الانتهاء.");
      return;
    }
    if (uploadFiles.length === 0 && !uploadExternalUrl.trim()) {
      showToast("error", "يرجى إرفاق ملف أو صورة مستند واحد على الأقل (أو إدخال رابط).");
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append("rider_id", uploadRiderId);
      fd.append("title", uploadTitle.trim());
      fd.append("document_number", uploadDocNumber.trim());
      fd.append("expires_at", uploadExpiresAt);
      fd.append("status", uploadInitialStatus);
      uploadFiles.forEach((f) => fd.append("files", f));
      if (uploadExternalUrl.trim()) fd.append("external_url", uploadExternalUrl.trim());

      await api.uploadAdminRiderDocument(fd);
      const count = Math.max(uploadFiles.length, 1);
      showToast(
        "success",
        count > 1
          ? `تم رفع وحفظ ${count} ملفات ومستندات في أرشيف المندوب بنجاح.`
          : "تم رفع وحفظ المستند في أرشيف المندوب بنجاح."
      );
      setUploadModalOpen(false);
      await refreshAll(uploadRiderId);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر رفع المستند.");
    } finally {
      setUploadingDoc(false);
    }
  }

  async function handleReviewDoc(docId: string, nextStatus: RiderDocumentStatus, note = "") {
    setReviewingDocId(docId);
    try {
      const updated = await api.reviewRiderDocument(docId, {
        status: nextStatus,
        review_note: note,
      });
      showToast(
        "success",
        nextStatus === "APPROVED"
          ? `تم اعتماد المستند «${updated.doc_type_ar}» وأرشفته.`
          : `تم رفض المستند «${updated.doc_type_ar}».`
      );
      if (previewDoc?.id === docId) {
        setPreviewDoc(updated);
      }
      await refreshAll(updated.rider_id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحديث حالة المستند.");
    } finally {
      setReviewingDocId(null);
    }
  }

  async function handleDeleteDoc(doc: RiderDocumentRecord) {
    try {
      await api.deleteRiderDocument(doc.id);
      showToast("success", `تم حذف المستند «${doc.doc_type_ar}» من الأرشيف.`);
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      await refreshAll(doc.rider_id);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حذف المستند.");
    }
  }

  async function handleApproveAllRiderDocs(riderId: string) {
    try {
      const res = await api.approveAllRiderDocuments(riderId);
      showToast(
        "success",
        `تم اعتماد مستندات المندوب «${res.rider.full_name}» (${res.approved_count}) وتفعيل حسابه للعمل.`
      );
      await refreshAll(riderId);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر اعتماد المستندات.");
    }
  }

  const allSelected = riders.length > 0 && selectedIds.length === riders.length;

  // Group archive documents per rider (keeping selected rider or riders with pending/existing docs visible)
  const groupedArchive = useMemo(() => {
    const byRider = new Map<string, RiderDocumentRecord[]>();
    for (const d of archiveDocs) {
      const arr = byRider.get(d.rider_id) ?? [];
      arr.push(d);
      byRider.set(d.rider_id, arr);
    }

    const ridersList = riders.filter((r) => {
      if (archiveRiderFilter && r.id !== archiveRiderFilter) return false;
      if (archiveSearch.trim()) {
        const s = archiveSearch.trim().toLowerCase();
        const matchRider = `${r.full_name} ${r.phone} ${r.plate_number} ${r.national_id_number}`.toLowerCase().includes(s);
        const hasMatchingDocs = (byRider.get(r.id) ?? []).length > 0;
        return matchRider || hasMatchingDocs;
      }
      if (archiveStatusFilter || archiveDocTypeFilter) {
        return (byRider.get(r.id) ?? []).length > 0;
      }
      return (byRider.get(r.id) ?? []).length > 0 || r.status === "PENDING_REVIEW" || r.status === "NEW";
    });

    // Ensure riders whose docs matched but aren't in the currently filtered riders table still show
    const knownIds = new Set(ridersList.map((r) => r.id));
    for (const [rid, docs] of byRider.entries()) {
      if (!knownIds.has(rid) && docs.length > 0) {
        const d0 = docs[0];
        ridersList.push({
          id: rid,
          user_id: "",
          phone: d0.rider_phone,
          email: null,
          full_name: d0.rider_name,
          user_is_active: true,
          status: d0.rider_status,
          vehicle_type: "MOTORCYCLE",
          plate_number: "",
          city_name: "",
          working_areas: [],
          national_id_number: "",
          admin_notes: "",
          is_online: false,
          rating_avg: 0,
          last_seen_at: null,
          rejection_reason: "",
          appeal_note: "",
          deliveries_count: 0,
          completed_deliveries_count: 0,
          active_deliveries_count: 0,
          wallet_id: null,
          wallet_balance_iqd: 0,
          documents_count: docs.length,
          approved_documents_count: docs.filter((x) => x.status === "APPROVED").length,
          pending_documents_count: docs.filter((x) => x.status === "PENDING").length,
          rejected_documents_count: docs.filter((x) => x.status === "REJECTED").length,
          active_sessions_count: 0,
          created_at: d0.created_at,
          updated_at: d0.updated_at,
        });
      }
    }

    return ridersList.map((r) => ({
      rider: r,
      docs: byRider.get(r.id) ?? [],
    }));
  }, [archiveDocs, riders, archiveRiderFilter, archiveSearch, archiveStatusFilter, archiveDocTypeFilter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {toast && (
        <div className={`toast-banner ${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="icon-action-btn"
            style={{ width: "26px", height: "26px" }}
            onClick={() => setToast(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Top 4 KPIs */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-blue">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">إجمالي المندوبين والنشطين</span>
            <Bike size={20} />
          </div>
          <div className="kpi-value">{(stats?.total_riders ?? riders.length).toLocaleString("en-US")}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            فعال: {stats?.active_riders ?? riders.filter((r) => r.status === "ACTIVE").length} · متصل الآن:{" "}
            {stats?.online_riders ?? riders.filter((r) => r.is_online).length}
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">بانتظار المراجعة والاعتماد</span>
            <ShieldAlert size={20} />
          </div>
          <div className="kpi-value">
            {(stats?.pending_review_riders ?? 0).toLocaleString("en-US")}
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            مستندات بانتظار التدقيق: {stats?.pending_documents ?? archiveSummary.pending} · موقوف:{" "}
            {stats?.suspended_riders ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">أرشيف المستندات</span>
            <FolderArchive size={20} />
          </div>
          <div className="kpi-value">
            {(stats?.total_documents ?? archiveSummary.total).toLocaleString("en-US")}
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            معتمد: {stats?.approved_documents ?? archiveSummary.approved} · مرفوض:{" "}
            {stats?.rejected_documents ?? archiveSummary.rejected}
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">التوصيلات ومحافظ المندوبين</span>
            <Wallet size={20} />
          </div>
          <div className="kpi-value">
            {(stats?.total_completed_deliveries ?? 0).toLocaleString("en-US")} توصيلة
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            أرصدة المحافظ: {formatIQD(stats?.total_wallet_balance_iqd ?? 0)}
          </div>
        </div>
      </section>

      {/* Main Module Switcher: Riders Management | Document Archive */}
      <section className="panel-card" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn ${mainTab === "riders" ? "btn-yellow" : "btn-ghost"}`}
              onClick={() => setMainTab("riders")}
            >
              <Bike size={16} />
              <span>إدارة المندوبين ({riders.length})</span>
            </button>
            <button
              type="button"
              className={`btn ${mainTab === "archive" ? "btn-yellow" : "btn-ghost"}`}
              onClick={() => setMainTab("archive")}
            >
              <FolderArchive size={16} />
              <span>أرشيف المستندات والمستمسكات ({archiveSummary.total})</span>
              {archiveSummary.pending > 0 && (
                <span className="status-badge badge-red" style={{ fontSize: "11px", padding: "2px 7px" }}>
                  {archiveSummary.pending} قيد المراجعة
                </span>
              )}
            </button>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-yellow" onClick={openCreateModal}>
              <Plus size={15} /> إضافة مندوب جديد
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => openUploadDocModal()}
            >
              <Upload size={15} /> رفع مستند للأرشيف
            </button>
          </div>
        </div>
      </section>

      {mainTab === "riders" ? (
        <section className="panel-card">
          {/* Toolbar */}
          <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: "240px" }}>
              <div style={{ position: "relative", flex: 1, maxWidth: "360px" }}>
                <Search
                  size={15}
                  style={{
                    position: "absolute",
                    top: "50%",
                    insetInlineStart: "12px",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                  }}
                />
                <input
                  className="search-input"
                  style={{ width: "100%", paddingInlineStart: "36px" }}
                  placeholder="بحث بالاسم، الهاتف، اللوحة، الهوية، المدينة..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="form-control"
                style={{ width: "auto", minWidth: "130px" }}
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
              >
                <option value="">كل المركبات</option>
                {vehicleTypes.map((vt) => (
                  <option key={vt.code} value={vt.code}>
                    {vt.label_ar}
                  </option>
                ))}
              </select>
              <select
                className="form-control"
                style={{ width: "auto", minWidth: "120px" }}
                value={onlineFilter}
                onChange={(e) => setOnlineFilter(e.target.value as "" | "true" | "false")}
              >
                <option value="">كل حالات الاتصال</option>
                <option value="true">متصل الآن</option>
                <option value="false">غير متصل</option>
              </select>
              <select
                className="form-control"
                style={{ width: "auto", minWidth: "135px" }}
                value={ordering}
                onChange={(e) => setOrdering(e.target.value)}
              >
                <option value="newest">الأحدث تسجيلاً</option>
                <option value="oldest">الأقدم</option>
                <option value="most_deliveries">الأكثر توصيلاً</option>
                <option value="highest_rating">الأعلى تقييماً</option>
                <option value="highest_wallet">الأعلى رصيداً</option>
                <option value="name">حسب الاسم</option>
              </select>
            </div>

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void api.downloadRidersCsv(statusFilter ? `status=${statusFilter}` : "")}
              >
                <Download size={14} /> تصدير CSV
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => void refreshAll()}>
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {/* Status Filter Chips */}
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {[
              { code: "", label: "الكل" },
              { code: "ACTIVE", label: "فعال" },
              { code: "PENDING_REVIEW", label: "بانتظار المراجعة" },
              { code: "NEW", label: "جديد" },
              { code: "SUSPENDED", label: "موقوف" },
              { code: "REJECTED", label: "مرفوض" },
            ].map((tab) => (
              <button
                key={tab.code || "ALL"}
                type="button"
                className={`btn ${statusFilter === tab.code ? "btn-yellow" : "btn-ghost"}`}
                style={{ padding: "5px 12px", fontSize: "12.5px" }}
                onClick={() => setStatusFilter(tab.code)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Bulk Selection Bar */}
          {selectedIds.length > 0 && (
            <div className="bulk-action-bar">
              <span style={{ fontWeight: 700, fontSize: "13px" }}>
                تم تحديد {selectedIds.length} مندوب
              </span>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-yellow"
                  disabled={busyBulk}
                  style={{ padding: "5px 12px", fontSize: "12px" }}
                  onClick={() => void handleBulkStatus("ACTIVE")}
                >
                  <UserCheck size={14} /> تفعيل المحددين
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busyBulk}
                  style={{ padding: "5px 12px", fontSize: "12px" }}
                  onClick={() => void handleBulkStatus("SUSPENDED")}
                >
                  <ShieldOff size={14} /> إيقاف المحددين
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

          {/* Riders Table */}
          {loading ? (
            <div style={{ color: "var(--text-secondary)", padding: "32px 0", textAlign: "center" }}>
              جارٍ تحميل بيانات المندوبين...
            </div>
          ) : riders.length === 0 ? (
            <div style={{ color: "var(--text-secondary)", padding: "32px 0", textAlign: "center" }}>
              لا يوجد مندوبون مطابقون للتصفية الحالية.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? riders.map((r) => r.id) : [])
                        }
                      />
                    </th>
                    <th>المندوب</th>
                    <th>المركبة واللوحة</th>
                    <th>القضاء / المنطقة</th>
                    <th>الحالة والحساب</th>
                    <th>المستندات المؤرشفة</th>
                    <th>الأداء والمحفظة</th>
                    <th>الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {riders.map((r) => {
                    const badge = STATUS_BADGES[r.status] ?? { label: r.status, cls: "badge-slate" };
                    const isChecked = selectedIds.includes(r.id);
                    return (
                      <tr key={r.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                              )
                            }
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <div style={{ position: "relative", flexShrink: 0 }}>
                              <RiderAvatar avatarUrl={r.avatar_url} name={r.full_name} />
                              <span
                                title={r.is_online ? "متصل" : "غير متصل"}
                                style={{
                                  position: "absolute",
                                  bottom: "-2px",
                                  insetInlineEnd: "-2px",
                                  width: "11px",
                                  height: "11px",
                                  borderRadius: "99px",
                                  background: r.is_online ? "#10B981" : "#64748B",
                                  border: "2px solid var(--bg-card)",
                                }}
                              />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
                                {r.full_name || "مندوب"}
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", color: "var(--text-secondary)" }}>
                                <MaskedPhone userId={r.user_id} phone={r.phone} />
                              </div>
                              {r.national_id_number && (
                                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                                  هوية: {r.national_id_number}
                                </div>
                              )}
                              {r.appeal_note && (
                                <div style={{ fontSize: "11px", color: "#FBBF24", marginTop: "2px" }}>
                                  اعتراض: {r.appeal_note}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: "13px" }}>
                            {getVehicleLabel(r.vehicle_type)}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                            {r.plate_number || "بدون لوحة مسجلة"}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--navy)" }}>
                            {r.working_areas?.length > 0
                              ? r.working_areas.join("، ")
                              : r.working_zone_ids?.length
                                ? r.working_zone_ids
                                    .map((zid) => dispatchZones.find((z) => z.id === zid)?.name_ar || zid)
                                    .join("، ")
                                : "غير محددة"}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            {r.city_name || "بغداد"}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                            <span className={`status-badge ${badge.cls}`}>{badge.label}</span>
                            {!r.user_is_active && (
                              <span className="status-badge badge-red" style={{ fontSize: "10.5px" }}>
                                الحساب معطّل
                              </span>
                            )}
                            {r.rejection_reason && (
                              <div style={{ fontSize: "11px", color: "#F87171", maxWidth: "180px" }}>
                                {r.rejection_reason}
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "4px 9px", fontSize: "11.5px" }}
                            onClick={() => {
                              setArchiveRiderFilter(r.id);
                              setMainTab("archive");
                            }}
                            title="فتح مستندات المندوب في الأرشيف"
                          >
                            <FolderArchive size={13} color="#FFC700" />
                            <span>
                              {r.approved_documents_count}/{r.documents_count}
                            </span>
                            {r.pending_documents_count > 0 && (
                              <span className="status-badge badge-amber" style={{ fontSize: "10px", padding: "1px 5px" }}>
                                {r.pending_documents_count} مراجعة
                              </span>
                            )}
                          </button>
                        </td>
                        <td>
                          <div style={{ fontSize: "12.5px", fontWeight: 700 }}>
                            {r.completed_deliveries_count} توصيلة
                          </div>
                          <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "2px", color: "#FBBF24" }}>
                              <Star size={11} /> {Number(r.rating_avg || 0).toFixed(1)}
                            </span>
                            <span>·</span>
                            <span>{formatIQD(r.wallet_balance_iqd)}</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                            <button
                              type="button"
                              className="btn btn-yellow"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setTopUpTargetRider({
                                  id: r.id,
                                  full_name: r.full_name,
                                  phone: r.phone,
                                  wallet_balance_iqd: r.wallet_balance_iqd,
                                });
                              }}
                              title="تعبئة رصيد المحفظة عبر زين كاش / ماستر كارد / واتساب"
                            >
                              <Wallet size={13} /> تعبئة
                            </button>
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
                              onClick={(e) => {
                                e.stopPropagation();
                                if (actionMenu?.rider.id === r.id) {
                                  setActionMenu(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuHeight = 275;
                                const openUp = rect.bottom + menuHeight > window.innerHeight - 16;
                                const top = openUp
                                  ? Math.max(12, rect.top - menuHeight - 6)
                                  : rect.bottom + 6;
                                const left = Math.min(
                                  Math.max(12, rect.left),
                                  window.innerWidth - 216
                                );
                                setActionMenu({ rider: r, top, left });
                              }}
                            >
                              <span>الإجراءات</span>
                              <ChevronDown size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {loadError && (
            <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span>تعذر تحميل المندوبين: {loadError}</span>
              <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadRidersAndStats(false)}>
                إعادة المحاولة
              </button>
            </div>
          )}
          <PaginationBar
            pagination={pagination}
            loading={loading}
            onPageChange={(p) => void loadRidersAndStats(false, p, pageSize)}
            onPageSizeChange={(ps) => void loadRidersAndStats(false, 1, ps)}
          />
        </section>
      ) : (
        /* ==================== DOCUMENT ARCHIVE TAB ==================== */
        <section className="panel-card" style={{ gap: "16px" }}>
          <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h2 className="panel-title">
                <Archive size={19} color="#FFC700" />
                <span>أرشيف مستمسكات ومستندات المندوبين الدائم</span>
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                يتم حفظ كافة المستندات المرفوعة عبر تطبيق المندوب أو الإدارة بشكل دائم لكل مندوب لمراجعتها والرجوع إليها في أي وقت.
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-yellow" onClick={() => openUploadDocModal()}>
                <Upload size={15} /> رفع وحفظ مستند جديد
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => void refreshAll()}>
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {/* Archive Filters */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            <div style={{ position: "relative", flex: 1, minWidth: "220px", maxWidth: "340px" }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  top: "50%",
                  insetInlineStart: "12px",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                }}
              />
              <input
                className="search-input"
                style={{ width: "100%", paddingInlineStart: "36px" }}
                placeholder="بحث باسم المندوب، الهاتف، رقم المستند..."
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
              />
            </div>

            <select
              className="form-control"
              style={{ width: "auto", minWidth: "180px" }}
              value={archiveRiderFilter}
              onChange={(e) => setArchiveRiderFilter(e.target.value)}
            >
              <option value="">كل المندوبين ({riders.length})</option>
              {riders.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.full_name || r.phone} — {r.phone}
                </option>
              ))}
            </select>

            <select
              className="form-control"
              style={{ width: "auto", minWidth: "180px" }}
              value={archiveDocTypeFilter}
              onChange={(e) => setArchiveDocTypeFilter(e.target.value)}
            >
              <option value="">كل أنواع المستمسكات</option>
              {DOC_TYPES.map((dt) => (
                <option key={dt.code} value={dt.code}>
                  {dt.label}
                </option>
              ))}
            </select>

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {[
                { code: "", label: `الكل (${archiveSummary.total})` },
                { code: "PENDING", label: `قيد المراجعة (${archiveSummary.pending})` },
                { code: "APPROVED", label: `معتمد ومؤرشف (${archiveSummary.approved})` },
                { code: "REJECTED", label: `مرفوض (${archiveSummary.rejected})` },
              ].map((st) => (
                <button
                  key={st.code || "ALL_DOCS"}
                  type="button"
                  className={`btn ${archiveStatusFilter === st.code ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 11px", fontSize: "12px" }}
                  onClick={() => setArchiveStatusFilter(st.code)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {archiveLoading ? (
            <div style={{ textAlign: "center", padding: "32px 0", color: "var(--text-secondary)" }}>
              جارٍ تحميل أرشيف المستندات...
            </div>
          ) : groupedArchive.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px 16px",
                border: "1px dashed var(--border-subtle)",
                borderRadius: "14px",
                color: "var(--text-secondary)",
              }}
            >
              <FolderArchive size={36} color="#FFC700" style={{ opacity: 0.75, marginBottom: "8px" }} />
              <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--text-primary)" }}>
                لا توجد مستندات مؤرشفة مطابقة للبحث الحالي
              </div>
              <div style={{ fontSize: "12.5px", marginTop: "4px" }}>
                عند رفع المندوب لمستمسكاته عبر التطبيق أو قيامك برفعها يدوياً ستُحفظ جميعها هنا لكل مندوب.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              {groupedArchive.map(({ rider, docs }) => {
                const rBadge = STATUS_BADGES[rider.status] ?? { label: rider.status, cls: "badge-slate" };
                const hasPending = docs.some((d) => d.status === "PENDING");
                return (
                  <div
                    key={rider.id}
                    style={{
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "16px",
                      padding: "16px",
                      background: "rgba(15, 22, 41, 0.35)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    {/* Rider Folder Header */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <RiderAvatar avatarUrl={rider.avatar_url} name={rider.full_name} />
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "15px" }}>{rider.full_name || rider.phone}</strong>
                            <span className={`status-badge ${rBadge.cls}`} style={{ fontSize: "11px" }}>
                              {rBadge.label}
                            </span>
                            <span className="status-badge badge-slate" style={{ fontSize: "11px" }}>
                              {docs.length} مستند مؤرشف
                            </span>
                          </div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            <span style={{ direction: "ltr", display: "inline-block" }}>{rider.phone}</span>
                            {rider.city_name ? ` · ${rider.city_name}` : ""}
                            {rider.national_id_number ? ` · رقم الهوية: ${rider.national_id_number}` : ""}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {(hasPending || (docs.length > 0 && rider.status !== "ACTIVE")) && (
                          <button
                            type="button"
                            className="btn btn-yellow"
                            style={{ padding: "6px 12px", fontSize: "12px" }}
                            onClick={() => void handleApproveAllRiderDocs(rider.id)}
                          >
                            <FileCheck2 size={14} /> اعتماد كل المستندات وتفعيل المندوب
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 12px", fontSize: "12px" }}
                          onClick={() => openUploadDocModal(rider.id)}
                        >
                          <Plus size={14} /> إضافة مستند للمندوب
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 12px", fontSize: "12px" }}
                          onClick={() => void openDrawer(rider.id, "documents")}
                        >
                          <Eye size={14} /> ملف المندوب
                        </button>
                      </div>
                    </div>

                    {/* 6-Item Required Documents Checklist */}
                    <div className="doc-checklist">
                      {DOC_TYPES.filter((dt) => dt.required).map((reqType) => {
                        const matching = docs.find((d) => d.doc_type === reqType.code);
                        const stateCls =
                          matching?.status === "APPROVED"
                            ? "approved"
                            : matching?.status === "PENDING"
                              ? "pending"
                              : matching?.status === "REJECTED"
                                ? "rejected"
                                : "";
                        return (
                          <button
                            key={reqType.code}
                            type="button"
                            className={`doc-check-pill ${stateCls}`}
                            onClick={() => {
                              if (matching) {
                                setDocReviewNote(matching.review_note || "");
                                setPreviewDoc(matching);
                              } else {
                                openUploadDocModal(rider.id);
                              }
                            }}
                            title={matching ? "اضغط للمعاينة والمراجعة" : "غير مرفوع — اضغط لرفعه"}
                          >
                            {matching?.status === "APPROVED" ? (
                              <CheckCircle2 size={12} />
                            ) : matching?.status === "REJECTED" ? (
                              <XCircle size={12} />
                            ) : matching ? (
                              <ShieldAlert size={12} />
                            ) : (
                              <Plus size={11} />
                            )}
                            <span>{reqType.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Document Cards */}
                    {docs.length === 0 ? (
                      <div style={{ fontSize: "12.5px", color: "var(--text-muted)", padding: "8px 4px" }}>
                        لم يرفع هذا المندوب أي مستندات بعد — يمكنك النقر على أي مستمسك أعلاه لرفعه مباشرة لأرشيفه.
                      </div>
                    ) : (
                      <div className="doc-archive-grid">
                        {docs.map((doc) => {
                          const dsBadge = DOC_STATUS_BADGE[doc.status] ?? { label: doc.status, cls: "badge-slate" };
                          return (
                            <article key={doc.id} className="doc-card">
                              <div
                                className="doc-thumb"
                                onClick={() => {
                                  setDocReviewNote(doc.review_note || "");
                                  setPreviewDoc(doc);
                                }}
                              >
                                {doc.file_url && doc.is_image ? (
                                  <img src={doc.file_url} alt={doc.doc_type_ar} />
                                ) : (
                                  <div style={{ textAlign: "center", color: "var(--text-secondary)", padding: "12px" }}>
                                    <FileText size={32} color="#FFC700" />
                                    <div style={{ fontSize: "11px", marginTop: "6px" }}>
                                      {doc.file_name || "مستند / رابط"}
                                    </div>
                                  </div>
                                )}
                                <span
                                  className={`status-badge ${dsBadge.cls}`}
                                  style={{ position: "absolute", top: "8px", insetInlineStart: "8px", fontSize: "10.5px" }}
                                >
                                  {dsBadge.label}
                                </span>
                                <span
                                  className="status-badge badge-slate"
                                  style={{ position: "absolute", bottom: "8px", insetInlineEnd: "8px", fontSize: "10px" }}
                                >
                                  {doc.uploaded_by_app ? "عبر التطبيق" : "رفع إداري"}
                                </span>
                              </div>

                              <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: "6px", flex: 1 }}>
                                <strong style={{ fontSize: "13px" }}>
                                  {doc.title ? `السكن: ${doc.title}` : doc.doc_type_ar}
                                </strong>
                                {doc.file_name && (
                                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                                    {doc.file_name}
                                  </div>
                                )}
                                {(doc.document_number || doc.expires_at) && (
                                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                                    {doc.document_number ? `بطاقة الوطنية: ${doc.document_number}` : ""}
                                    {doc.document_number && doc.expires_at ? " · " : ""}
                                    {doc.expires_at ? `الانتهاء: ${doc.expires_at}` : ""}
                                  </div>
                                )}
                                {doc.review_note && (
                                  <div style={{ fontSize: "11px", color: "#F87171" }}>
                                    ملاحظة: {doc.review_note}
                                  </div>
                                )}
                                <div style={{ fontSize: "10.5px", color: "var(--text-muted)", marginTop: "auto" }}>
                                  أُرشف في: {new Date(doc.created_at).toLocaleDateString("ar-IQ")}
                                </div>

                                <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", paddingTop: "4px" }}>
                                  <button
                                    type="button"
                                    className="btn btn-ghost"
                                    style={{ padding: "4px 8px", fontSize: "11px" }}
                                    onClick={() => {
                                      setDocReviewNote(doc.review_note || "");
                                      setPreviewDoc(doc);
                                    }}
                                  >
                                    <Eye size={12} /> معاينة
                                  </button>
                                  {doc.file_url && (
                                    <a
                                      className="btn btn-ghost"
                                      style={{ padding: "4px 8px", fontSize: "11px", textDecoration: "none" }}
                                      href={doc.file_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      download
                                      title="تنزيل المستند"
                                    >
                                      <Download size={12} />
                                    </a>
                                  )}
                                  {doc.status !== "APPROVED" && (
                                    <button
                                      type="button"
                                      className="btn btn-yellow"
                                      disabled={reviewingDocId === doc.id}
                                      style={{ padding: "4px 8px", fontSize: "11px" }}
                                      onClick={() => void handleReviewDoc(doc.id, "APPROVED")}
                                    >
                                      <CheckCircle2 size={12} /> اعتماد
                                    </button>
                                  )}
                                  {doc.status !== "REJECTED" && (
                                    <button
                                      type="button"
                                      className="btn btn-danger"
                                      disabled={reviewingDocId === doc.id}
                                      style={{ padding: "4px 8px", fontSize: "11px" }}
                                      onClick={() => {
                                        setDocReviewNote(doc.review_note || "");
                                        setPreviewDoc(doc);
                                      }}
                                    >
                                      <XCircle size={12} /> رفض
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="icon-action-btn danger"
                                    style={{ width: "26px", height: "26px", marginInlineStart: "auto" }}
                                    title="حذف المستند"
                                    onClick={() => void handleDeleteDoc(doc)}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== RIDER PROFILE DRAWER ==================== */}
      {drawerOpenId && (
        <div className="customer-drawer-backdrop" onClick={() => setDrawerOpenId(null)}>
          <aside className="customer-drawer rider-profile-drawer" onClick={(e) => e.stopPropagation()}>
            {drawerLoading || !drawerDetail ? (
              <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
                جارٍ تحميل ملف المندوب...
              </div>
            ) : (
              <>
                <div className="rider-profile-hero">
                  <div className="rider-profile-topbar">
                    <div className="rider-profile-title">
                      <UserCheck size={16} />
                      <span>عرض ملف المندوب</span>
                    </div>
                    <button
                      type="button"
                      className="icon-action-btn"
                      onClick={() => setDrawerOpenId(null)}
                      title="إغلاق"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="rider-profile-identity">
                    <div className="rider-avatar-wrap">
                      <RiderAvatar avatarUrl={drawerDetail.avatar_url} name={drawerDetail.full_name} size={68} />
                      <span
                        className={`rider-online-dot ${drawerDetail.is_online ? "online" : ""}`}
                        title={drawerDetail.is_online ? "متصل الآن" : "غير متصل"}
                      />
                      <label
                        className="rider-avatar-edit-btn"
                        title={uploadingDrawerAvatar ? "جارٍ الرفع..." : "تغيير الصورة الشخصية"}
                      >
                        <Camera size={12} />
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingDrawerAvatar}
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleQuickAvatarChange(drawerDetail.id, file);
                          }}
                        />
                      </label>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <h3 style={{ margin: 0, fontSize: "19px", fontWeight: 800 }}>
                          {drawerDetail.full_name || "مندوب"}
                        </h3>
                        <span className={`status-badge ${(STATUS_BADGES[drawerDetail.status] ?? { cls: "badge-slate" }).cls}`}>
                          {(STATUS_BADGES[drawerDetail.status] ?? { label: drawerDetail.status }).label}
                        </span>
                        <span className={`status-badge ${drawerDetail.user_is_active ? "badge-green" : "badge-red"}`}>
                          {drawerDetail.user_is_active ? "حساب نشط" : "حساب موقوف"}
                        </span>
                      </div>

                      <div className="rider-profile-meta-row">
                        <span className="rider-meta-pill" style={{ direction: "ltr" }}>
                          <Phone size={12} color="#FFC700" />
                          {drawerDetail.phone}
                        </span>
                        <span className="rider-meta-pill">
                          <MapPin size={12} color="#FFC700" />
                          {drawerDetail.city_name || "بغداد"}
                        </span>
                        <span className="rider-meta-pill">
                          <Bike size={12} color="#FFC700" />
                          {getVehicleLabel(drawerDetail.vehicle_type)}
                        </span>
                        <span className="rider-meta-pill" style={{ color: "#FFC700" }}>
                          <Star size={12} fill="#FFC700" color="#FFC700" />
                          {Number(drawerDetail.rating_avg || 0).toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rider-profile-actions">
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ padding: "6px 12px", fontSize: "12px" }}
                      onClick={() => {
                        setTopUpTargetRider({
                          id: drawerDetail.id,
                          full_name: drawerDetail.full_name,
                          phone: drawerDetail.phone,
                          wallet_balance_iqd: drawerDetail.wallet.available_balance_iqd,
                        });
                      }}
                    >
                      <Wallet size={13} /> تعبئة رصيد المحفظة
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 12px", fontSize: "12px" }}
                      onClick={() => openEditModal(drawerDetail)}
                    >
                      <Pencil size={13} /> تعديل البيانات
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 11px", fontSize: "12px" }}
                      onClick={() => openPasswordModal(drawerDetail)}
                    >
                      <KeyRound size={13} /> كلمة المرور
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 11px", fontSize: "12px" }}
                      onClick={() => void handleToggleAccount(drawerDetail)}
                    >
                      {drawerDetail.user_is_active ? <ShieldOff size={13} /> : <UserCheck size={13} />}
                      {drawerDetail.user_is_active ? "إيقاف الحساب" : "تفعيل الحساب"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "6px 11px", fontSize: "12px", marginInlineStart: "auto" }}
                      onClick={() => setDeleteTarget(drawerDetail)}
                    >
                      <Trash2 size={13} /> حذف
                    </button>
                  </div>

                  <div className="rider-profile-tabs">
                    {[
                      { code: "overview", label: "نظرة عامة", count: null },
                      { code: "documents", label: "المستندات", count: drawerDetail.documents.length },
                      { code: "wallet", label: "المحفظة والتسويات", count: null },
                      { code: "orders", label: "التوصيلات", count: drawerDetail.recent_orders.length },
                      { code: "sessions", label: "الإشعارات والجلسات", count: drawerDetail.sessions.length },
                    ].map((dt) => (
                      <button
                        key={dt.code}
                        type="button"
                        className={`rider-profile-tab ${drawerTab === dt.code ? "active" : ""}`}
                        onClick={() => setDrawerTab(dt.code as typeof drawerTab)}
                      >
                        <span>{dt.label}</span>
                        {dt.count !== null && <span className="rider-tab-count">{dt.count}</span>}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="customer-drawer-body">
                  {drawerTab === "overview" && (
                    <>
                      <div className="rider-kpi-grid">
                        <div className="rider-kpi-card">
                          <div className="rider-kpi-head">
                            <span>التوصيلات المكتملة</span>
                            <span className="rider-kpi-icon">
                              <PackageCheck size={15} />
                            </span>
                          </div>
                          <div className="rider-kpi-value">{drawerDetail.completed_deliveries_count}</div>
                          <div className="rider-kpi-sub">
                            توصيلات جارية حالياً: {drawerDetail.active_deliveries_count}
                          </div>
                        </div>

                        <div className="rider-kpi-card">
                          <div className="rider-kpi-head">
                            <span>رصيد المحفظة المتاح</span>
                            <span
                              className="rider-kpi-icon"
                              style={{ background: "rgba(52, 211, 153, 0.14)", color: "#34D399" }}
                            >
                              <Wallet size={15} />
                            </span>
                          </div>
                          <div className="rider-kpi-value" style={{ color: "#34D399" }}>
                            {formatIQD(drawerDetail.wallet.available_balance_iqd)}
                          </div>
                          <div className="rider-kpi-sub">
                            الرصيد المعلّق: {formatIQD(drawerDetail.wallet.held_balance_iqd)}
                          </div>
                        </div>

                        <div className="rider-kpi-card">
                          <div className="rider-kpi-head">
                            <span>التقييم العام للمندوب</span>
                            <span className="rider-kpi-icon">
                              <Star size={15} />
                            </span>
                          </div>
                          <div className="rider-kpi-value" style={{ color: "#FFC700" }}>
                            ★ {Number(drawerDetail.rating_avg || 0).toFixed(1)}
                          </div>
                          <div className="rider-kpi-sub">
                            حالة الاتصال: {drawerDetail.is_online ? "متصل ويستقبل الطلبات" : "غير متصل"}
                          </div>
                        </div>

                        <div className="rider-kpi-card">
                          <div className="rider-kpi-head">
                            <span>المستندات المؤرشفة</span>
                            <span
                              className="rider-kpi-icon"
                              style={{ background: "rgba(96, 165, 250, 0.14)", color: "#60A5FA" }}
                            >
                              <FileCheck2 size={15} />
                            </span>
                          </div>
                          <div className="rider-kpi-value">
                            {drawerDetail.approved_documents_count} / {drawerDetail.documents.length}
                          </div>
                          <div className="rider-kpi-sub">مستندات معتمدة في الأرشيف</div>
                        </div>
                      </div>

                      <div className="rider-info-grid">
                        <div className="rider-info-item">
                          <span className="rider-info-label">رقم البطاقة الوطنية / الهوية</span>
                          <span className="rider-info-value" style={{ direction: "ltr", textAlign: "end" }}>
                            {drawerDetail.national_id_number || "غير مسجل"}
                          </span>
                        </div>
                        <div className="rider-info-item">
                          <span className="rider-info-label">البريد الإلكتروني</span>
                          <span className="rider-info-value" style={{ direction: "ltr", textAlign: "end" }}>
                            <Mail size={12} style={{ verticalAlign: "middle", marginInlineEnd: "5px", opacity: 0.7 }} />
                            {drawerDetail.email || "—"}
                          </span>
                        </div>
                        <div className="rider-info-item">
                          <span className="rider-info-label">نوع المركبة ورقم اللوحة</span>
                          <span className="rider-info-value">
                            {getVehicleLabel(drawerDetail.vehicle_type)} · {drawerDetail.plate_number || "بدون لوحة"}
                          </span>
                        </div>
                        <div className="rider-info-item">
                          <span className="rider-info-label">تاريخ الانضمام للنظام</span>
                          <span className="rider-info-value">
                            <Calendar size={12} style={{ verticalAlign: "middle", marginInlineEnd: "5px", opacity: 0.7 }} />
                            {new Date(drawerDetail.created_at).toLocaleString("ar-IQ")}
                          </span>
                        </div>
                      </div>

                      <div className="rider-info-item">
                        <span className="rider-info-label">مناطق التغطية والعمل</span>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                          {(() => {
                            const areas =
                              drawerDetail.working_areas?.length
                                ? drawerDetail.working_areas
                                : (drawerDetail.working_zone_ids || []).map(
                                    (zid) => dispatchZones.find((z) => z.id === zid)?.name_ar || zid
                                  );
                            return areas.length > 0 ? (
                              areas.map((area) => (
                                <span key={area} className="rider-area-chip">
                                  {area}
                                </span>
                              ))
                            ) : (
                              <span style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>غير محددة</span>
                            );
                          })()}
                        </div>
                      </div>

                      {drawerDetail.appeal_note && (
                        <div className="rider-callout amber">
                          <strong>مذكرة الاعتراض المقدمة من المندوب</strong>
                          <span>{drawerDetail.appeal_note}</span>
                        </div>
                      )}
                      {drawerDetail.rejection_reason && (
                        <div className="rider-callout red">
                          <strong>سبب الإيقاف / الرفض</strong>
                          <span>{drawerDetail.rejection_reason}</span>
                        </div>
                      )}
                      {drawerDetail.admin_notes && (
                        <div className="rider-callout slate">
                          <strong>ملاحظات الإدارة الداخلية</strong>
                          <span>{drawerDetail.admin_notes}</span>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {drawerDetail.status !== "ACTIVE" && (
                          <button
                            type="button"
                            className="btn btn-yellow"
                            onClick={() => void changeStatus(drawerDetail.id, "ACTIVE")}
                          >
                            <ShieldCheck size={15} /> اعتماد وتفعيل المندوب
                          </button>
                        )}
                        {drawerDetail.status !== "REJECTED" && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => {
                              setReason("");
                              setRejectModal({
                                id: drawerDetail.id,
                                name: drawerDetail.full_name || drawerDetail.phone,
                                target: "REJECTED",
                              });
                            }}
                          >
                            <XCircle size={15} /> رفض الطلب
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {drawerTab === "documents" && (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          style={{ padding: "6px 12px", fontSize: "12.5px" }}
                          onClick={() => void handleApproveAllRiderDocs(drawerDetail.id)}
                        >
                          <FileCheck2 size={14} /> اعتماد كل المستندات وتفعيل المندوب
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 12px", fontSize: "12.5px" }}
                          onClick={() => openUploadDocModal(drawerDetail.id)}
                        >
                          <Upload size={14} /> رفع مستند للأرشيف
                        </button>
                      </div>

                      <div className="doc-checklist">
                        {DOC_TYPES.filter((dt) => dt.required).map((reqType) => {
                          const matching = drawerDetail.documents.find((d) => d.doc_type === reqType.code);
                          const stateCls =
                            matching?.status === "APPROVED"
                              ? "approved"
                              : matching?.status === "PENDING"
                                ? "pending"
                                : matching?.status === "REJECTED"
                                  ? "rejected"
                                  : "";
                          return (
                            <button
                              key={reqType.code}
                              type="button"
                              className={`doc-check-pill ${stateCls}`}
                              onClick={() =>
                                matching
                                  ? (setDocReviewNote(matching.review_note || ""), setPreviewDoc(matching))
                                  : openUploadDocModal(drawerDetail.id)
                              }
                            >
                              <span>{reqType.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {drawerDetail.documents.length === 0 ? (
                        <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "24px 0" }}>
                          لا توجد مستندات مؤرشفة لهذا المندوب حتى الآن.
                        </div>
                      ) : (
                        <div className="doc-archive-grid">
                          {drawerDetail.documents.map((doc) => {
                            const dsBadge = DOC_STATUS_BADGE[doc.status] ?? { label: doc.status, cls: "badge-slate" };
                            return (
                              <div key={doc.id} className="doc-card">
                                <div
                                  className="doc-thumb"
                                  onClick={() => {
                                    setDocReviewNote(doc.review_note || "");
                                    setPreviewDoc(doc);
                                  }}
                                >
                                  {doc.file_url && doc.is_image ? (
                                    <img src={doc.file_url} alt={doc.doc_type_ar} />
                                  ) : (
                                    <FileText size={28} color="#FFC700" />
                                  )}
                                  <span
                                    className={`status-badge ${dsBadge.cls}`}
                                    style={{ position: "absolute", top: "6px", insetInlineStart: "6px", fontSize: "10px" }}
                                  >
                                    {dsBadge.label}
                                  </span>
                                </div>
                                <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "5px" }}>
                                  <strong style={{ fontSize: "12.5px" }}>{doc.title || doc.doc_type_ar}</strong>
                                  <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                    <button
                                      type="button"
                                      className="btn btn-ghost"
                                      style={{ padding: "3px 7px", fontSize: "11px" }}
                                      onClick={() => {
                                        setDocReviewNote(doc.review_note || "");
                                        setPreviewDoc(doc);
                                      }}
                                    >
                                      معاينة
                                    </button>
                                    {doc.status !== "APPROVED" && (
                                      <button
                                        type="button"
                                        className="btn btn-yellow"
                                        style={{ padding: "3px 7px", fontSize: "11px" }}
                                        onClick={() => void handleReviewDoc(doc.id, "APPROVED")}
                                      >
                                        اعتماد
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="btn btn-danger"
                                      style={{ padding: "3px 7px", fontSize: "11px" }}
                                      onClick={() => void handleDeleteDoc(doc)}
                                    >
                                      حذف
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}

                  {drawerTab === "wallet" && (
                    <>
                      <div className="rider-wallet-hero">
                        <div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 700 }}>
                            الرصيد المتاح للسحب والتسوية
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
                        <strong style={{ fontSize: "13.5px" }}>تعديل رصيد المندوب (قيد مالي)</strong>
                        <div className="form-grid-2">
                          <select
                            className="form-control"
                            value={walletEntryType}
                            onChange={(e) => setWalletEntryType(e.target.value as typeof walletEntryType)}
                          >
                            <option value="CREDIT">إيداع / مكافأة (+)</option>
                            <option value="DEBIT">خصم / استقطاع (-)</option>
                            <option value="TOPUP">شحن محفظة (+)</option>
                            <option value="ADJUSTMENT">تسوية إدارية</option>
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
                          placeholder="سبب التسوية أو الوصف..."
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

                  {drawerTab === "orders" && (
                    drawerDetail.recent_orders.length === 0 ? (
                      <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "24px 0" }}>
                        لا توجد توصيلات مسجلة لهذا المندوب حتى الآن.
                      </div>
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>رقم الطلب</th>
                            <th>المتجر / العميل</th>
                            <th>أجرة التوصيل</th>
                            <th>الحالة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {drawerDetail.recent_orders.map((o) => {
                            const st = ORDER_STATUS_AR[o.status] ?? { label: o.status, cls: "badge-slate" };
                            return (
                              <tr key={o.id}>
                                <td><strong>#{o.order_number}</strong></td>
                                <td>{o.store_name || "طلب خاص"} · {o.customer_name}</td>
                                <td>{formatIQD(o.delivery_fee_iqd)}</td>
                                <td>
                                  <span className={`status-badge ${st.cls}`}>{st.label}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )
                  )}

                  {drawerTab === "sessions" && (
                    <>
                      <form onSubmit={handleSendNotif} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>
                          <Bell size={14} style={{ verticalAlign: "middle" }} /> إرسال إشعار مباشر للمندوب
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
                          style={{ minHeight: "64px" }}
                          placeholder="نص الرسالة للمندوب..."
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
                          <strong style={{ fontSize: "13.5px" }}>جلسات الدخول ({drawerDetail.sessions.length})</strong>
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
                            لا توجد جلسات دخول مسجلة.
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

      {/* ==================== ADD / EDIT RIDER MODAL ==================== */}
      {formModalOpen && (
        <div className="modal-backdrop" onClick={() => setFormModalOpen(false)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "700px", padding: 0, overflow: "hidden", borderRadius: "24px" }}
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
                <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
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
                    <Bike size={22} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 900, color: "#FFFFFF" }}>
                      {editingRider ? `تعديل بيانات المندوب: ${editingRider.full_name || editingRider.phone}` : "إضافة مندوب جديد"}
                    </h3>
                    <div style={{ fontSize: "12px", color: "#CBD5E1", marginTop: "2px" }}>
                      {editingRider
                        ? "تحديث البيانات الشخصية، المركبة، ومناطق عمل المندوب"
                        : "أدخل بيانات المندوب والمركبة ومناطق العمل لتفعيل حسابه مباشرة"}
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

                {/* SECTION 1: Personal Info & Photo */}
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
                      <UserCheck size={14} />
                    </span>
                    <span>البيانات الشخصية والصورة</span>
                  </div>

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
                      <RiderAvatar
                        avatarUrl={removeAvatarFlag ? "" : avatarPreviewUrl}
                        name={formState.full_name}
                        size={54}
                      />
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 800 }}>الصورة الشخصية للمندوب</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                          في حال عدم الرفع ستظهر أيقونة الدراجة بدلاً عن الصورة
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <label
                        className="btn btn-yellow"
                        style={{ padding: "6px 12px", fontSize: "12px", borderRadius: "10px", display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}
                      >
                        <Camera size={14} /> إضافة صورة شخصية
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setAvatarFile(file);
                            setAvatarPreviewUrl(URL.createObjectURL(file));
                            setRemoveAvatarFlag(false);
                          }}
                        />
                      </label>
                      {avatarPreviewUrl && !removeAvatarFlag && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "6px 10px", fontSize: "12px", borderRadius: "10px" }}
                          onClick={() => {
                            setAvatarFile(null);
                            setAvatarPreviewUrl("");
                            setRemoveAvatarFlag(true);
                          }}
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">الاسم الكامل *</label>
                      <input
                        className="form-control"
                        placeholder="مثلاً: كرار علي حسن"
                        value={formState.full_name}
                        onChange={(e) => setFormState((s) => ({ ...s, full_name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم الهاتف *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="07800000000"
                        value={formState.phone}
                        onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم البطاقة الوطنية / الهوية</label>
                      <input
                        className="form-control"
                        placeholder="1995..."
                        value={formState.national_id_number || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, national_id_number: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">البريد الإلكتروني</label>
                      <input
                        type="email"
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={formState.email || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Vehicle & Work Zones */}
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
                    <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "rgba(255,199,0,0.2)", color: "#92400E", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      <Bike size={14} />
                    </span>
                    <span>المركبة ومناطق العمل</span>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-field">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                        <label className="form-label" style={{ margin: 0 }}>نوع المركبة</label>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{
                            padding: "3px 9px",
                            fontSize: "11px",
                            borderRadius: "8px",
                            borderColor: "rgba(255, 199, 0, 0.55)",
                            background: "rgba(255, 199, 0, 0.1)",
                            color: "#92400E",
                            fontWeight: 800,
                          }}
                          onClick={openVehicleManagerModal}
                          title="إضافة أو تعديل أنواع المركبات"
                        >
                          <Settings2 size={12} /> إضافة وتعديل
                        </button>
                      </div>
                      <select
                        className="form-control"
                        value={formState.vehicle_type}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            vehicle_type: e.target.value,
                          }))
                        }
                      >
                        {vehicleTypes.map((vt) => (
                          <option key={vt.code} value={vt.code}>
                            {vt.label_ar}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم اللوحة</label>
                      <input
                        className="form-control"
                        placeholder="بغداد 4512 أ"
                        value={formState.plate_number || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, plate_number: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">المدينة / المحافظة</label>
                      <input
                        className="form-control"
                        placeholder="بغداد"
                        value={formState.city_name || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, city_name: e.target.value }))}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">حالة المندوب</label>
                      <select
                        className="form-control"
                        value={formState.status}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, status: e.target.value as RiderRecord["status"] }))
                        }
                      >
                        <option value="ACTIVE">فعال</option>
                        <option value="PENDING_REVIEW">بانتظار المراجعة</option>
                        <option value="NEW">جديد</option>
                        <option value="SUSPENDED">موقوف</option>
                        <option value="REJECTED">مرفوض</option>
                      </select>
                    </div>
                    <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                        <label className="form-label" style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: "5px" }}>
                          <MapPin size={13} color="#D97706" />
                          <span>زونات ومناطق عمل المندوب</span>
                        </label>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          onClick={openZonePickerModal}
                          style={{
                            padding: "4px 12px",
                            fontSize: "12px",
                            borderRadius: "9px",
                            fontWeight: 900,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <MapPin size={13} />
                          <span>اختيار الزونات</span>
                          {workingAreasText.split(/[،,]/).filter((x) => x.trim()).length > 0 && (
                            <span
                              style={{
                                padding: "1px 6px",
                                borderRadius: "999px",
                                background: "#0A2351",
                                color: "#FFC700",
                                fontSize: "10.5px",
                                fontWeight: 900,
                              }}
                            >
                              {workingAreasText.split(/[،,]/).filter((x) => x.trim()).length}
                            </span>
                          )}
                        </button>
                      </div>
                      <input
                        className="form-control"
                        placeholder="اضغط «اختيار الزونات» أو اكتب المناطق مفصولة بفاصلة..."
                        value={workingAreasText}
                        onChange={(e) => setWorkingAreasText(e.target.value)}
                      />
                      {workingAreasText.trim() && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                          {workingAreasText
                            .split(/[،,]/)
                            .map((x) => x.trim())
                            .filter(Boolean)
                            .map((area, i) => (
                              <span
                                key={`${area}-${i}`}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "3px 9px",
                                  borderRadius: "999px",
                                  background: "#0A2351",
                                  color: "#FFC700",
                                  fontSize: "11.5px",
                                  fontWeight: 800,
                                }}
                              >
                                <span>{area}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = workingAreasText
                                      .split(/[،,]/)
                                      .map((x) => x.trim())
                                      .filter((x) => x && x !== area);
                                    setWorkingAreasText(next.join("، "));
                                  }}
                                  style={{ background: "none", border: "none", color: "#FFFFFF", cursor: "pointer", padding: 0, display: "inline-flex" }}
                                  title="إزالة"
                                >
                                  <X size={12} />
                                </button>
                              </span>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* SECTION 3: Security, Password & Notes */}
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
                    <span>حساب الدخول والملاحظات الإدارية</span>
                  </div>

                  {!editingRider && (
                    <div className="form-field">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <label className="form-label" style={{ margin: 0 }}>كلمة المرور الأولية (اختياري — 8 أحرف فأكثر)</label>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "3px 9px", fontSize: "11px", borderRadius: "8px" }}
                          onClick={() => setFormState((s) => ({ ...s, password: generateStrongPassword() }))}
                        >
                          ✨ توليد كلمة مرور قوية
                        </button>
                      </div>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        placeholder="اتركه فارغاً للدخول عبر OTP فقط"
                        value={formState.password || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, password: e.target.value }))}
                      />
                    </div>
                  )}

                  <div className="form-field">
                    <label className="form-label">ملاحظات إدارية</label>
                    <textarea
                      rows={2}
                      className="form-control"
                      style={{ minHeight: "56px" }}
                      placeholder="أي ملاحظات تشغيلية تخص المندوب..."
                      value={formState.admin_notes || ""}
                      onChange={(e) => setFormState((s) => ({ ...s, admin_notes: e.target.value }))}
                    />
                  </div>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 13px",
                      borderRadius: "12px",
                      background: formState.is_active ? "rgba(16, 185, 129, 0.08)" : "var(--bg-soft, #F8FAFC)",
                      border: `1px solid ${formState.is_active ? "rgba(16, 185, 129, 0.35)" : "var(--border, #E2E8F0)"}`,
                      fontSize: "12.5px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(formState.is_active)}
                      onChange={(e) => setFormState((s) => ({ ...s, is_active: e.target.checked }))}
                    />
                    <ShieldCheck size={15} color={formState.is_active ? "#10B981" : "#64748B"} />
                    <span>حساب المستخدم فعال ويسمح له بتسجيل الدخول</span>
                  </label>
                </div>
              </div>

              <div className="modal-footer" style={{ padding: "14px 24px", borderTop: "1px solid var(--border, #E2E8F0)" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setFormModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingForm} style={{ padding: "8px 20px", fontWeight: 900 }}>
                  {savingForm ? "جارٍ الحفظ..." : editingRider ? "حفظ التعديلات" : "إضافة المندوب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== RESET / CHANGE PASSWORD MODAL ==================== */}
      {passwordTarget && (
        <div className="modal-backdrop" onClick={() => setPasswordTarget(null)}>
          <div className="modal-box modal-box-structured" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleResetPassword} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <KeyRound size={17} color="#FFC700" />
                  <span>تغيير كلمة مرور المندوب</span>
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setPasswordTarget(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  المندوب: <strong style={{ color: "var(--text-primary)" }}>{passwordTarget.full_name || passwordTarget.phone}</strong>{" "}
                  (<span style={{ direction: "ltr", display: "inline-block" }}>{passwordTarget.phone}</span>)
                </div>

                <div className="form-field">
                  <label className="form-label">كلمة المرور الجديدة (8 أحرف على الأقل) *</label>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <input
                      type={showPassword ? "text" : "password"}
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="أدخل كلمة مرور قوية..."
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="icon-action-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? "إخفاء" : "إظهار"}
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ flexShrink: 0, fontSize: "12px" }}
                      onClick={() => {
                        setNewPassword(generateStrongPassword());
                        setShowPassword(true);
                      }}
                    >
                      توليد
                    </button>
                    {newPassword && (
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="نسخ كلمة المرور"
                        onClick={() => {
                          void navigator.clipboard?.writeText(newPassword);
                          showToast("success", "تم نسخ كلمة المرور الجديدة.");
                        }}
                      >
                        <Copy size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input
                    type="checkbox"
                    checked={revokeSessionsOnPwd}
                    onChange={(e) => setRevokeSessionsOnPwd(e.target.checked)}
                  />
                  <span>إنهاء جميع جلسات المندوب النشطة فوراً بعد التغيير</span>
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setPasswordTarget(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingPassword}>
                  {savingPassword ? "جارٍ التحديث..." : "حفظ كلمة المرور"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SUSPEND / REJECT REASON MODAL ==================== */}
      {rejectModal && (
        <div className="modal-backdrop" onClick={() => setRejectModal(null)}>
          <div className="modal-box modal-box-structured" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px" }}>
                {rejectModal.target === "SUSPENDED"
                  ? `إيقاف حساب المندوب: ${rejectModal.name}`
                  : `رفض طلب المندوب: ${rejectModal.name}`}
              </h3>
              <button type="button" className="icon-action-btn" onClick={() => setRejectModal(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <textarea
                rows={3}
                className="form-control"
                style={{ minHeight: "86px" }}
                placeholder="اكتب سبب الإيقاف أو الرفض (يُحفظ في سجل التدقيق ويظهر للمندوب)..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setRejectModal(null)}>
                إلغاء
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (!reason.trim()) return;
                  const target = rejectModal;
                  setRejectModal(null);
                  void changeStatus(target.id, target.target, reason.trim());
                }}
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal-box modal-box-structured" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", color: "#F87171", display: "flex", alignItems: "center", gap: "8px" }}>
                <Trash2 size={17} />
                <span>تأكيد حذف المندوب</span>
              </h3>
              <button type="button" className="icon-action-btn" onClick={() => setDeleteTarget(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: "13.5px" }}>
                هل أنت متأكد من حذف المندوب <strong>«{deleteTarget.full_name || deleteTarget.phone}»</strong>؟
              </p>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                ملاحظة: إذا كان لدى المندوب طلبات توصيل أو حركات مالية سابقة، سيتم إيقاف حسابه وأرشفته لحماية السجلات المحاسبية، وإذا لم يكن لديه سجل سابق سيتم حذفه نهائياً.
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)}>
                إلغاء
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deletingRider}
                onClick={() => void handleConfirmDelete()}
              >
                {deletingRider ? "جارٍ التنفيذ..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== UPLOAD DOCUMENT TO ARCHIVE MODAL ==================== */}
      {uploadModalOpen && (
        <div className="modal-backdrop" onClick={() => setUploadModalOpen(false)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "620px", padding: 0, overflow: "hidden", borderRadius: "24px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleUploadDoc} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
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
                    <FolderArchive size={21} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "16.5px", fontWeight: 900, color: "#FFFFFF" }}>
                      رفع وحفظ مستند في أرشيف المندوب
                    </h3>
                    <div style={{ fontSize: "12px", color: "#CBD5E1", marginTop: "2px" }}>
                      أرشفة الهويات والوثائق الرسمية بشكل آمن ومنظّم لكل مندوب
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="mp-drawer-close-btn"
                  onClick={() => setUploadModalOpen(false)}
                  title="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal-body" style={{ padding: "20px 24px", gap: "16px", background: "var(--bg-soft, #F8FAFC)" }}>
                {/* SECTION 1: Rider & Document Metadata */}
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
                      <FileText size={14} />
                    </span>
                    <span>بيانات المندوب والوثيقة</span>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">اختر المندوب *</label>
                      <select
                        className="form-control"
                        value={uploadRiderId}
                        onChange={(e) => {
                          const rid = e.target.value;
                          setUploadRiderId(rid);
                          const found = riders.find((r) => r.id === rid);
                          if (found?.national_id_number && !uploadDocNumber) {
                            setUploadDocNumber(found.national_id_number);
                          }
                        }}
                        required
                      >
                        <option value="">-- اختر مندوباً --</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.full_name || r.phone} ({r.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">حالة الأرشفة الأولية</label>
                      <select
                        className="form-control"
                        value={uploadInitialStatus}
                        onChange={(e) => setUploadInitialStatus(e.target.value as RiderDocumentStatus)}
                      >
                        <option value="APPROVED">معتمد ومؤرشف مباشرة</option>
                        <option value="PENDING">قيد المراجعة</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم بطاقة الوطنية *</label>
                      <input
                        className="form-control"
                        placeholder="أدخل رقم البطاقة الوطنية الموحدة..."
                        value={uploadDocNumber}
                        onChange={(e) => setUploadDocNumber(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">عنوان السكن *</label>
                      <input
                        className="form-control"
                        placeholder="مثلاً: بغداد - المنصور - شارع 14 رمضان"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field form-field-full">
                      <label className="form-label" style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <Calendar size={13} color="#D97706" />
                        <span>تاريخ الانتهاء *</span>
                      </label>
                      <input
                        type="date"
                        className="form-control"
                        value={uploadExpiresAt}
                        onChange={(e) => setUploadExpiresAt(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Interactive Multi-File Dropzone */}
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
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                      <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "rgba(255,199,0,0.2)", color: "#92400E", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        <Upload size={14} />
                      </span>
                      <span>ملفات المستندات والصور *</span>
                    </div>
                    <div style={{ display: "flex", gap: "5px" }}>
                      {["JPG", "PNG", "PDF"].map((fmt) => (
                        <span
                          key={fmt}
                          style={{
                            fontSize: "10.5px",
                            fontWeight: 800,
                            padding: "2px 7px",
                            borderRadius: "6px",
                            background: "var(--bg-soft, #F1F5F9)",
                            color: "var(--text-secondary, #64748B)",
                          }}
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Styled Dropzone */}
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const picked = Array.from(e.dataTransfer.files ?? []);
                      if (picked.length > 0) {
                        setUploadFiles((prev) => {
                          const existingKeys = new Set(prev.map((x) => `${x.name}-${x.size}`));
                          const merged = [...prev];
                          for (const f of picked) {
                            const key = `${f.name}-${f.size}`;
                            if (!existingKeys.has(key)) {
                              merged.push(f);
                              existingKeys.add(key);
                            }
                          }
                          return merged;
                        });
                      }
                    }}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      padding: "22px 16px",
                      borderRadius: "14px",
                      border: "2px dashed #CBD5E1",
                      background: "linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%)",
                      cursor: "pointer",
                      textAlign: "center",
                      transition: "border-color 0.2s ease, background-color 0.2s ease",
                    }}
                  >
                    <div
                      style={{
                        width: "46px",
                        height: "46px",
                        borderRadius: "14px",
                        background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                        color: "#FFC700",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 8px 18px rgba(10,35,81,0.2)",
                      }}
                    >
                      <Upload size={20} />
                    </div>
                    <div style={{ fontSize: "13.5px", fontWeight: 900, color: "#0A1D42" }}>
                      اضغط لاختيار الملفات أو اسحبها وأفلتها هنا
                    </div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary, #64748B)" }}>
                      يمكنك اختيار أكثر من صورة أو ملف PDF دفعة واحدة
                    </div>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        if (picked.length > 0) {
                          setUploadFiles((prev) => {
                            const existingKeys = new Set(prev.map((x) => `${x.name}-${x.size}`));
                            const merged = [...prev];
                            for (const f of picked) {
                              const key = `${f.name}-${f.size}`;
                              if (!existingKeys.has(key)) {
                                merged.push(f);
                                existingKeys.add(key);
                              }
                            }
                            return merged;
                          });
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>

                  {/* Selected Files List */}
                  {uploadFiles.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        padding: "12px",
                        borderRadius: "12px",
                        background: "#FFFBEB",
                        border: "1px solid #FDE68A",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: "12px", fontWeight: 900, color: "#92400E" }}>
                          تم اختيار {uploadFiles.length} {uploadFiles.length === 1 ? "ملف" : "ملفات"} للإرفاق:
                        </span>
                        <button
                          type="button"
                          onClick={() => setUploadFiles([])}
                          style={{ background: "none", border: "none", color: "#B91C1C", fontSize: "11.5px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}
                        >
                          مسح الكل
                        </button>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        {uploadFiles.map((f, idx) => (
                          <div
                            key={`${f.name}-${f.size}-${idx}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "9px",
                              background: "#FFFFFF",
                              border: "1px solid #E2E8F0",
                              fontSize: "12px",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                              <FileCheck2 size={15} color="#0A2351" style={{ flexShrink: 0 }} />
                              <span style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {f.name}
                              </span>
                              <span style={{ fontSize: "11px", color: "#64748B", flexShrink: 0 }}>
                                ({Math.max(1, Math.round(f.size / 1024))} KB)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))}
                              title="إزالة الملف"
                              style={{
                                width: "24px",
                                height: "24px",
                                borderRadius: "6px",
                                border: "none",
                                background: "#FEF2F2",
                                color: "#DC2626",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                              }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Divider + Optional External URL */}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#94A3B8", fontSize: "11.5px", fontWeight: 700 }}>
                    <span style={{ flex: 1, height: "1px", background: "#E2E8F0" }} />
                    <span>أو رابط خارجي للمستند</span>
                    <span style={{ flex: 1, height: "1px", background: "#E2E8F0" }} />
                  </div>

                  <input
                    type="url"
                    className="form-control"
                    style={{ direction: "ltr" }}
                    placeholder="https://... (اختياري في حال لم ترفع ملفاً)"
                    value={uploadExternalUrl}
                    onChange={(e) => setUploadExternalUrl(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer" style={{ padding: "14px 24px", borderTop: "1px solid var(--border, #E2E8F0)" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setUploadModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={uploadingDoc} style={{ padding: "8px 20px", fontWeight: 900 }}>
                  {uploadingDoc
                    ? "جارٍ الحفظ..."
                    : uploadFiles.length > 0
                      ? `حفظ في الأرشيف (${uploadFiles.length})`
                      : "حفظ في الأرشيف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== DOCUMENT LIGHTBOX & REVIEW MODAL ==================== */}
      {previewDoc && (
        <div className="modal-backdrop" onClick={() => setPreviewDoc(null)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "740px", maxHeight: "92vh" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: "16px" }}>{previewDoc.title || previewDoc.doc_type_ar}</h3>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                  المندوب: <strong>{previewDoc.rider_name}</strong> ({previewDoc.rider_phone})
                  {previewDoc.document_number ? ` · رقم الوثيقة: ${previewDoc.document_number}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                {previewDoc.file_url && (
                  <a
                    className="btn btn-ghost"
                    style={{ padding: "5px 10px", fontSize: "12px", textDecoration: "none" }}
                    href={previewDoc.file_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={13} /> فتح بنافذة مستقلة
                  </a>
                )}
                <button type="button" className="icon-action-btn" onClick={() => setPreviewDoc(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="modal-body" style={{ gap: "12px" }}>
              <div
                style={{
                  background: "rgba(2, 6, 23, 0.55)",
                  borderRadius: "12px",
                  border: "1px solid var(--border-subtle)",
                  minHeight: "260px",
                  maxHeight: "420px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {previewDoc.file_url && previewDoc.is_image ? (
                  <img
                    src={previewDoc.file_url}
                    alt={previewDoc.doc_type_ar}
                    style={{ maxWidth: "100%", maxHeight: "410px", objectFit: "contain" }}
                  />
                ) : previewDoc.file_url ? (
                  <iframe
                    src={previewDoc.file_url}
                    title={previewDoc.doc_type_ar}
                    style={{ width: "100%", height: "380px", border: "none" }}
                  />
                ) : (
                  <div style={{ color: "var(--text-secondary)", padding: "24px" }}>
                    لا يوجد ملف مرفق للمعاينة.
                  </div>
                )}
              </div>

              <div className="form-field">
                <label className="form-label">ملاحظة المراجعة / سبب الرفض (اختياري عند الاعتماد، مطلوب عند الرفض)</label>
                <input
                  className="form-control"
                  placeholder="مثلاً: الصورة واضحة ومطابقة، أو يرجى إعادة التصوير بوضوح..."
                  value={docReviewNote}
                  onChange={(e) => setDocReviewNote(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleDeleteDoc(previewDoc)}
              >
                <Trash2 size={14} /> حذف المستند
              </button>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={reviewingDocId === previewDoc.id}
                  onClick={() =>
                    void handleReviewDoc(
                      previewDoc.id,
                      "REJECTED",
                      docReviewNote.trim() || "الصورة غير واضحة — يرجى إعادة الرفع."
                    )
                  }
                >
                  <XCircle size={14} /> رفض وطلب إعادة الرفع
                </button>
                <button
                  type="button"
                  className="btn btn-yellow"
                  disabled={reviewingDocId === previewDoc.id}
                  onClick={() => void handleReviewDoc(previewDoc.id, "APPROVED", docReviewNote.trim())}
                >
                  <CheckCircle2 size={14} /> اعتماد وأرشفة المستند
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ZONE PICKER POPUP MODAL (FOR RIDER) ==================== */}
      {zonePickerOpen && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 155 }}
          onClick={() => setZonePickerOpen(false)}
        >
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "560px", padding: 0, overflow: "hidden", borderRadius: "22px" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Executive Navy Header */}
            <div
              style={{
                background: "linear-gradient(135deg, #071733 0%, #0D2554 60%, #163775 100%)",
                color: "#FFFFFF",
                padding: "16px 20px",
                borderBottom: "3px solid #FFC700",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "12px",
                    background: "rgba(255, 199, 0, 0.16)",
                    border: "1px solid rgba(255, 199, 0, 0.4)",
                    color: "#FFC700",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MapPin size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#FFFFFF" }}>
                    اختيار زونات ومناطق عمل المندوب
                  </h3>
                  <div style={{ fontSize: "11.5px", color: "#CBD5E1", marginTop: "2px" }}>
                    ابحث وحدد الزونات التي يعمل بها المندوب ثم اضغط إضافة
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="mp-drawer-close-btn"
                onClick={() => setZonePickerOpen(false)}
                title="إغلاق"
              >
                <X size={15} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: "16px 20px", gap: "12px", background: "var(--bg-soft, #F8FAFC)" }}>
              {/* Search Bar */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  height: "44px",
                  padding: "0 12px",
                  borderRadius: "12px",
                  border: "1.5px solid var(--border, #CBD5E1)",
                  background: "var(--bg-surface, #FFFFFF)",
                }}
              >
                <Search size={16} color="#0A2351" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  value={zonePickerSearch}
                  onChange={(e) => setZonePickerSearch(e.target.value)}
                  placeholder="ابحث باسم الزون أو المحافظة (مثلاً: السيدية، المنصور، بغداد...)"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: "none",
                    outline: "none",
                    background: "transparent",
                    color: "var(--text-primary, #0F172A)",
                    fontSize: "13px",
                    fontWeight: 600,
                    fontFamily: "inherit",
                  }}
                />
                {zonePickerSearch && (
                  <button
                    type="button"
                    onClick={() => setZonePickerSearch("")}
                    style={{ background: "none", border: "none", color: "#64748B", cursor: "pointer", display: "inline-flex" }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Quick Selection Controls */}
              {(() => {
                const activeZones = dispatchZones.filter((z) => z.is_active);
                const q = zonePickerSearch.trim().toLowerCase();
                const filtered = q
                  ? activeZones.filter(
                      (z) =>
                        z.name_ar.toLowerCase().includes(q) ||
                        (z.city_name || "").toLowerCase().includes(q)
                    )
                  : activeZones;
                const draftIdSet = new Set(zonePickerDraft);

                return (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px" }}>
                      <span style={{ fontWeight: 800, color: "var(--text-secondary)" }}>
                        المحدد حالياً: <strong style={{ color: "#0A2351" }}>{zonePickerDraft.length}</strong> زون (مرتبط بالمعرف ID)
                      </span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "3px 9px", fontSize: "11px" }}
                          onClick={() => {
                            const merged = new Set(zonePickerDraft);
                            filtered.forEach((z) => merged.add(z.id));
                            setZonePickerDraft(Array.from(merged));
                          }}
                        >
                          تحديد الكل ({filtered.length})
                        </button>
                        {zonePickerDraft.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "3px 9px", fontSize: "11px", color: "#DC2626" }}
                            onClick={() => setZonePickerDraft([])}
                          >
                            مسح التحديد
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Zones Grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                        gap: "9px",
                        maxHeight: "300px",
                        overflowY: "auto",
                        padding: "2px",
                      }}
                    >
                      {filtered.map((z) => {
                        const checked = draftIdSet.has(z.id);
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setZonePickerDraft((prev) =>
                                checked ? prev.filter((x) => x !== z.id) : [...prev, z.id]
                              );
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "10px",
                              padding: "10px 12px",
                              borderRadius: "12px",
                              border: checked ? "1.5px solid #0A2351" : "1px solid var(--border, #E2E8F0)",
                              background: checked ? "rgba(10, 35, 81, 0.06)" : "var(--bg-surface, #FFFFFF)",
                              cursor: "pointer",
                              textAlign: "right",
                              fontFamily: "inherit",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
                              <span
                                style={{
                                  width: "26px",
                                  height: "26px",
                                  borderRadius: "50%",
                                  background: checked ? "#0A2351" : "rgba(255,199,0,0.18)",
                                  border: `2px solid ${checked ? "#FFC700" : "#F59E0B"}`,
                                  color: checked ? "#FFC700" : "#92400E",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: "12px",
                                  fontWeight: 900,
                                  flexShrink: 0,
                                }}
                              >
                                {checked ? "✓" : "○"}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: "13px", fontWeight: 900, color: "var(--text-primary, #0A1D42)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {z.name_ar}
                                </div>
                                <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                                  {z.city_name} · قطر {z.radius_km} كم
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {filtered.length === 0 && (
                        <div style={{ gridColumn: "1 / -1", padding: "24px", textAlign: "center", color: "var(--text-secondary)", fontSize: "12.5px" }}>
                          لا توجد زونات مطابقة للبحث «{zonePickerSearch}». يمكنك إضافة زونات جديدة من صفحة «الزونات وأجور التوصيل».
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="modal-footer" style={{ padding: "12px 20px", borderTop: "1px solid var(--border, #E2E8F0)" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setZonePickerOpen(false)}>
                إلغاء
              </button>
              <button
                type="button"
                className="btn btn-yellow"
                onClick={applyZonePickerSelection}
                style={{ padding: "8px 18px", fontWeight: 900 }}
              >
                <CheckCircle2 size={15} />
                <span>إضافة الزونات المحددة ({zonePickerDraft.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VEHICLE TYPES MANAGER MODAL ==================== */}
      {vehicleManagerOpen && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 150 }}
          onClick={() => setVehicleManagerOpen(false)}
        >
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "480px", padding: 0, overflow: "hidden", borderRadius: "20px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSaveVehicleTypes} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div
                style={{
                  background: "linear-gradient(135deg, #071733 0%, #0D2554 60%, #163775 100%)",
                  color: "#FFFFFF",
                  padding: "16px 20px",
                  borderBottom: "3px solid #FFC700",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#FFFFFF", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Settings2 size={17} color="#FFC700" />
                  <span>إضافة وتعديل أنواع المركبات</span>
                </h3>
                <button type="button" className="mp-drawer-close-btn" onClick={() => setVehicleManagerOpen(false)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body" style={{ gap: "10px" }}>
                {vehicleModalError && <div className="toast-banner error">{vehicleModalError}</div>}

                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    className="form-control"
                    placeholder="أضف نوع مركبة جديد (مثلاً: تكتك، ستوتة، كيا حمل)..."
                    value={newVehicleLabel}
                    onChange={(e) => {
                      setNewVehicleLabel(e.target.value);
                      if (vehicleModalError) setVehicleModalError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDraftVehicleType();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ flexShrink: 0 }}
                    onClick={addDraftVehicleType}
                  >
                    <Plus size={14} /> إضافة
                  </button>
                </div>

                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  الأنواع الحالية ({draftVehicleTypes.length}) — يمكنك التعديل مباشرة أو الحذف ثم الضغط على حفظ الأنواع
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "2px" }}>
                  {draftVehicleTypes.map((vt, idx) => (
                    <div key={vt.code} className="vehicle-type-row">
                      <span
                        style={{
                          minWidth: "24px",
                          textAlign: "center",
                          fontSize: "12px",
                          fontWeight: 700,
                          color: "#FFC700",
                        }}
                      >
                        {idx + 1}
                      </span>
                      <input
                        className="form-control"
                        value={vt.label_ar}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (vehicleModalError) setVehicleModalError(null);
                          setDraftVehicleTypes((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label_ar: val } : item))
                          );
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="icon-action-btn danger"
                        disabled={draftVehicleTypes.length <= 1}
                        title={draftVehicleTypes.length <= 1 ? "يجب بقاء نوع واحد على الأقل" : "حذف النوع"}
                        onClick={() => {
                          setVehicleModalError(null);
                          setDraftVehicleTypes((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setVehicleManagerOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingVehicles}>
                  {savingVehicles ? "جارٍ الحفظ..." : "حفظ الأنواع"}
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
              const r = actionMenu.rider;
              setActionMenu(null);
              setTopUpTargetRider({
                id: r.id,
                full_name: r.full_name,
                phone: r.phone,
                wallet_balance_iqd: r.wallet_balance_iqd,
              });
            }}
          >
            <Wallet size={14} color="#34D399" />
            <span>تعبئة رصيد المحفظة</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const r = actionMenu.rider;
              setActionMenu(null);
              void openDrawer(r.id, "overview");
            }}
          >
            <Eye size={14} color="#FFC700" />
            <span>عرض ملف المندوب</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const r = actionMenu.rider;
              setActionMenu(null);
              openEditModal(r);
            }}
          >
            <Pencil size={14} />
            <span>تعديل بيانات المندوب</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const r = actionMenu.rider;
              setActionMenu(null);
              openPasswordModal(r);
            }}
          >
            <KeyRound size={14} />
            <span>تغيير كلمة المرور</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const r = actionMenu.rider;
              setActionMenu(null);
              setArchiveRiderFilter(r.id);
              setMainTab("archive");
            }}
          >
            <FolderArchive size={14} />
            <span>أرشيف المستندات ({actionMenu.rider.documents_count})</span>
          </button>
          {actionMenu.rider.status !== "ACTIVE" ? (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#34D399" }}
              onClick={() => {
                const r = actionMenu.rider;
                setActionMenu(null);
                void changeStatus(r.id, "ACTIVE");
              }}
            >
              <CheckCircle2 size={14} />
              <span>تفعيل حساب المندوب</span>
            </button>
          ) : (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#FBBF24" }}
              onClick={() => {
                const r = actionMenu.rider;
                setActionMenu(null);
                setReason("");
                setRejectModal({
                  id: r.id,
                  name: r.full_name || r.phone,
                  target: "SUSPENDED",
                });
              }}
            >
              <ShieldOff size={14} />
              <span>إيقاف الحساب مؤقتاً</span>
            </button>
          )}
          <button
            type="button"
            className="rider-actions-item danger"
            onClick={() => {
              const r = actionMenu.rider;
              setActionMenu(null);
              setDeleteTarget(r);
            }}
          >
            <Trash2 size={14} />
            <span>حذف المندوب</span>
          </button>
        </div>
      )}
      <QuickTopUpModal
        open={topUpTargetRider !== null}
        onClose={() => setTopUpTargetRider(null)}
        preselectedRider={topUpTargetRider}
        onSuccess={(msg) => {
          showToast("success", msg);
          void refreshAll(topUpTargetRider?.id);
        }}
      />
    </div>
  );
}
