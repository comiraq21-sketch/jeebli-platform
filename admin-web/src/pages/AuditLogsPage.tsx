import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MonitorSmartphone,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import { api, ApiClientError } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import { MaskedPhone } from "../components/MaskedPhone";
import type {
  AdminGlobalSessionRecord,
  AuditLogRecord,
  PaginationMeta,
  RolePermissionsMatrixResponse,
  StaffStatsRecord,
  StaffUserRecord,
  UserPermissionsPayload,
} from "../types/api";

type StaffTab = "users" | "permissions" | "sessions" | "audit";

const ROLE_OPTIONS = [
  { code: "ADMIN_SUPER", label: "مدير عام", desc: "صلاحيات كاملة لإدارة المنصة والفرق" },
  { code: "ADMIN_OPS", label: "مشرف عمليات", desc: "الطلبات، المناديب، المتاجر، والخريطة" },
  { code: "ADMIN_FINANCE", label: "مشرف مالي", desc: "المحافظ، الشحن، الاشتراكات، والتقارير" },
  { code: "ADMIN_SUPPORT", label: "مشرف دعم", desc: "التذاكر، الشكاوى، النزاعات، والمحتوى" },
];

export function AuditLogsPage() {
  const [tab, setTab] = useState<StaffTab>("users");
  const [stats, setStats] = useState<StaffStatsRecord | null>(null);
  const [staff, setStaff] = useState<StaffUserRecord[]>([]);
  const [sessions, setSessions] = useState<AdminGlobalSessionRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [logsPagination, setLogsPagination] = useState<PaginationMeta | null>(null);
  const [logsPage, setLogsPage] = useState(1);
  const [logsPageSize, setLogsPageSize] = useState(20);
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionsMatrixResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userActiveFilter, setUserActiveFilter] = useState("");
  const [logSearch, setLogSearch] = useState("");
  const [logEntityFilter, setLogEntityFilter] = useState("");
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionsPageSize, setSessionsPageSize] = useState(20);

  // Create / Edit User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUserRecord | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [userFieldErrors, setUserFieldErrors] = useState<Record<string, string>>({});
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [userForm, setUserForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    password: "",
    preferred_language: "ar" as "ar" | "en",
    is_active: true,
    roles: ["ADMIN_OPS"] as string[],
  });

  // Reset Password Modal
  const [pwdModalUser, setPwdModalUser] = useState<StaffUserRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [revokeOnPwdReset, setRevokeOnPwdReset] = useState(true);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Permissions Tab State ("user" mode vs "roles" mode)
  const [permMode, setPermMode] = useState<"user" | "roles">("user");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [userPermsData, setUserPermsData] = useState<UserPermissionsPayload | null>(null);
  const [draftUserPerms, setDraftUserPerms] = useState<Set<string>>(new Set());
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const [selectedRoleCode, setSelectedRoleCode] = useState("ADMIN_OPS");
  const [draftRolePerms, setDraftRolePerms] = useState<Set<string>>(new Set());
  const [permSearch, setPermSearch] = useState("");
  const [permFilter, setPermFilter] = useState<"all" | "enabled" | "disabled" | "custom">("all");
  const [permModuleFilter, setPermModuleFilter] = useState("");

  // Floating Row Actions Dropdown
  const [actionMenu, setActionMenu] = useState<{
    user: StaffUserRecord;
    top: number;
    left: number;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionMenu) return;
    const onDown = (ev: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(ev.target as Node)) {
        setActionMenu(null);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setActionMenu(null);
    };
    const onClose = () => setActionMenu(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [actionMenu]);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadAuditPage(nextPage = logsPage, nextPageSize = logsPageSize) {
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (logSearch.trim()) qs.set("search", logSearch.trim());
      if (logEntityFilter) qs.set("entity_type", logEntityFilter);
      const res = await api.getAuditLogsPage(qs.toString());
      setLogs(res.items);
      setLogsPagination(res.pagination);
      setLogsPage(res.pagination.page);
      setLogsPageSize(res.pagination.page_size);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحميل سجل التدقيق.");
    }
  }

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(logsPage),
        page_size: String(logsPageSize),
      });
      const [st, uList, sList, lRes, rMat] = await Promise.all([
        api.getStaffStats(),
        api.getStaffUsers(),
        api.getAdminGlobalSessions(),
        api.getAuditLogsPage(qs.toString()),
        api.getRolesPermissionsMatrix(),
      ]);
      setStats(st);
      setStaff(uList);
      setSessions(sList);
      setLogs(lRes.items);
      setLogsPagination(lRes.pagination);
      setRoleMatrix(rMat);
      const foundRole = rMat.roles.find((r) => r.code === selectedRoleCode) ?? rMat.roles[0];
      if (foundRole) {
        setDraftRolePerms(new Set(foundRole.permission_codes));
      }
      if (!selectedUserId && uList.length > 0) {
        setSelectedUserId(uList[0].id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر تحميل بيانات الموظفين والصلاحيات.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function loadUserPermissionsFor(uid: string) {
    if (!uid) return;
    setLoadingPerms(true);
    try {
      const data = await api.getUserPermissions(uid);
      setUserPermsData(data);
      setDraftUserPerms(new Set(data.effective_permissions));
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحميل صلاحيات المستخدم.");
    } finally {
      setLoadingPerms(false);
    }
  }

  useEffect(() => {
    if (tab === "permissions" && permMode === "user" && selectedUserId) {
      void loadUserPermissionsFor(selectedUserId);
    }
  }, [tab, permMode, selectedUserId]);

  function openUserPermissionsTab(user: StaffUserRecord) {
    setSelectedUserId(user.id);
    setPermMode("user");
    setTab("permissions");
    void loadUserPermissionsFor(user.id);
  }

  // ==================== USER CRUD HANDLERS ====================
  useEffect(() => {
    if (!userModalOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !savingUser) setUserModalOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [userModalOpen, savingUser]);

  function clearFieldError(field: string) {
    setUserFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setUserFormError(null);
  }

  function generateStrongPassword() {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghjkmnpqrstuvwxyz";
    const digits = "23456789";
    const symbols = "@#$!&*";
    const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
    const all = upper + lower + digits + symbols;
    const chars = [
      pick(upper),
      pick(upper),
      pick(lower),
      pick(lower),
      pick(digits),
      pick(digits),
      pick(symbols),
      ...Array.from({ length: 5 }, () => pick(all)),
    ];
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const generated = chars.join("");
    setUserForm((f) => ({ ...f, password: generated }));
    setShowUserPassword(true);
    setCopiedPassword(false);
    clearFieldError("password");
  }

  async function copyUserPassword() {
    if (!userForm.password) return;
    try {
      await navigator.clipboard.writeText(userForm.password);
      setCopiedPassword(true);
      window.setTimeout(() => setCopiedPassword(false), 2000);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins
    }
  }

  function openCreateUserModal() {
    setEditingUser(null);
    setUserFormError(null);
    setUserFieldErrors({});
    setShowUserPassword(false);
    setCopiedPassword(false);
    setUserForm({
      full_name: "",
      phone: "",
      email: "",
      password: "",
      preferred_language: "ar",
      is_active: true,
      roles: ["ADMIN_OPS"],
    });
    setUserModalOpen(true);
  }

  function openEditUserModal(u: StaffUserRecord) {
    setEditingUser(u);
    setUserFormError(null);
    setUserFieldErrors({});
    setShowUserPassword(false);
    setCopiedPassword(false);
    setUserForm({
      full_name: u.full_name,
      phone: u.phone,
      email: u.email || "",
      password: "",
      preferred_language: u.preferred_language || "ar",
      is_active: u.is_active,
      roles: u.roles.length > 0 ? u.roles : ["ADMIN_OPS"],
    });
    setUserModalOpen(true);
  }

  function toggleRoleInForm(code: string) {
    clearFieldError("roles");
    setUserForm((f) => {
      const has = f.roles.includes(code);
      const next = has ? f.roles.filter((r) => r !== code) : [...f.roles, code];
      return { ...f, roles: next };
    });
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setUserFormError(null);
    const nextErrors: Record<string, string> = {};
    const cleanName = userForm.full_name.trim();
    const cleanPhone = userForm.phone.replace(/\s+/g, "").trim();
    const cleanEmail = userForm.email.trim();

    if (!cleanName) {
      nextErrors.full_name = "الاسم الكامل للمستخدم مطلوب.";
    }
    if (!cleanPhone) {
      nextErrors.phone = "رقم الهاتف مطلوب لتسجيل الدخول.";
    } else if (!/^\+?[0-9]{8,16}$/.test(cleanPhone)) {
      nextErrors.phone = "أدخل رقم هاتف صالح (مثال: 07701234567 أو +9647701234567).";
    }
    if (userForm.roles.length === 0) {
      nextErrors.roles = "يرجى اختيار دور إداري واحد على الأقل.";
    }
    if (!editingUser) {
      if (userForm.password.length < 8) {
        nextErrors.password = "كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.";
      } else if (/^\d+$/.test(userForm.password)) {
        nextErrors.password = "لا يمكن أن تتكون كلمة المرور من أرقام فقط؛ أضف حروفاً إليها.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setUserFieldErrors(nextErrors);
      setUserFormError(Object.values(nextErrors)[0]);
      return;
    }

    setUserFieldErrors({});
    setSavingUser(true);
    try {
      if (editingUser) {
        await api.updateStaffUser(editingUser.id, {
          full_name: cleanName,
          phone: cleanPhone,
          email: cleanEmail || null,
          preferred_language: userForm.preferred_language,
          is_active: userForm.is_active,
          roles: userForm.roles,
        });
        showToast("success", `تم تحديث بيانات المستخدم «${cleanName}» بنجاح.`);
      } else {
        const created = await api.createStaffUser({
          full_name: cleanName,
          phone: cleanPhone,
          email: cleanEmail || null,
          password: userForm.password,
          preferred_language: userForm.preferred_language,
          is_active: userForm.is_active,
          roles: userForm.roles,
        });
        setSelectedUserId(created.id);
        showToast("success", `تم إنشاء حساب المستخدم الإداري «${created.full_name}» بنجاح.`);
      }
      setUserModalOpen(false);
      await loadAll(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر حفظ بيانات المستخدم.";
      setUserFormError(msg);
      if (err instanceof ApiClientError && err.details) {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.details)) {
          if (Array.isArray(v) && v.length > 0) mapped[k] = String(v[0]);
          else if (typeof v === "string" && v) mapped[k] = v;
        }
        if (Object.keys(mapped).length > 0) {
          setUserFieldErrors(mapped);
        }
      }
    } finally {
      setSavingUser(false);
    }
  }

  async function handleToggleActive(u: StaffUserRecord) {
    try {
      await api.updateStaffUser(u.id, { is_active: !u.is_active });
      showToast("success", u.is_active ? "تم إيقاف حساب المستخدم." : "تم تفعيل حساب المستخدم.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تغيير حالة الحساب.");
    }
  }

  async function handleRemoveUser(u: StaffUserRecord) {
    if (!window.confirm(`هل أنت متأكد من إزالة صلاحيات وتعطيل المستخدم «${u.full_name || u.phone}»؟`)) {
      return;
    }
    try {
      await api.deleteStaffUser(u.id);
      showToast("success", "تمت إزالة صلاحيات المستخدم وتعطيل الحساب.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إزالة المستخدم.");
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setPwdError(null);
    if (!pwdModalUser || newPassword.length < 8) {
      setPwdError("كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.");
      return;
    }
    if (/^\d+$/.test(newPassword)) {
      setPwdError("لا يمكن أن تتكون كلمة المرور من أرقام فقط؛ أضف حروفاً إليها.");
      return;
    }
    try {
      const res = await api.resetStaffPassword(pwdModalUser.id, newPassword, revokeOnPwdReset);
      showToast(
        "success",
        `تم تعيين كلمة مرور جديدة (وتم إنهاء ${res.revoked_sessions} جلسة نشطة).`
      );
      setPwdModalUser(null);
      setNewPassword("");
      setPwdError(null);
      await loadAll(true);
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : "تعذر تعيين كلمة المرور.");
    }
  }

  async function handleRevokeUserSessions(u: StaffUserRecord) {
    try {
      const res = await api.revokeStaffSessions(u.id);
      showToast("success", `تم إنهاء ${res.revoked_count} جلسة نشطة للمستخدم.`);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إنهاء الجلسات.");
    }
  }

  // ==================== PERMISSIONS HANDLERS ====================
  function toggleUserPermCode(code: string) {
    setDraftUserPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function toggleModuleUserPerms(codes: string[]) {
    setDraftUserPerms((prev) => {
      const next = new Set(prev);
      const allSelected = codes.every((c) => next.has(c));
      if (allSelected) {
        for (const c of codes) next.delete(c);
      } else {
        for (const c of codes) next.add(c);
      }
      return next;
    });
  }

  async function handleSaveUserPermissions() {
    if (!selectedUserId) return;
    setSavingPerms(true);
    try {
      const updated = await api.updateUserPermissions(selectedUserId, {
        permission_codes: Array.from(draftUserPerms),
      });
      setUserPermsData(updated);
      setDraftUserPerms(new Set(updated.effective_permissions));
      showToast("success", `تم حفظ صلاحيات المستخدم «${updated.full_name}» بنجاح.`);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ صلاحيات المستخدم.");
    } finally {
      setSavingPerms(false);
    }
  }

  async function handleResetUserPermissionsToRole() {
    if (!selectedUserId) return;
    setSavingPerms(true);
    try {
      const updated = await api.updateUserPermissions(selectedUserId, {
        reset_to_role_defaults: true,
      });
      setUserPermsData(updated);
      setDraftUserPerms(new Set(updated.effective_permissions));
      showToast("success", "تمت استعادة الصلاحيات الافتراضية للدور بنجاح.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر استعادة الافتراضي.");
    } finally {
      setSavingPerms(false);
    }
  }

  function selectAllUserPerms() {
    if (!userPermsData) return;
    const all = userPermsData.catalog.flatMap((m) => m.permissions.map((p) => p.code));
    setDraftUserPerms(new Set(all));
  }

  function clearAllUserPerms() {
    setDraftUserPerms(new Set());
  }

  async function handleSaveRolePermissions() {
    setSavingPerms(true);
    try {
      const matrix = await api.updateRolePermissions(
        selectedRoleCode,
        Array.from(draftRolePerms)
      );
      setRoleMatrix(matrix);
      showToast("success", `تم حفظ صلاحيات الدور ${selectedRoleCode} وتطبيقها.`);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث صلاحيات الدور.");
    } finally {
      setSavingPerms(false);
    }
  }

  async function handleRevokeGlobalSession(sessId: string) {
    try {
      await api.revokeAdminGlobalSession(sessId);
      showToast("success", "تم إنهاء الجلسة النشطة فوراً.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إنهاء الجلسة.");
    }
  }

  // ==================== FILTERED LISTS ====================
  const filteredStaff = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return staff.filter((u) => {
      if (userRoleFilter && !u.roles.includes(userRoleFilter)) return false;
      if (userActiveFilter === "true" && !u.is_active) return false;
      if (userActiveFilter === "false" && u.is_active) return false;
      if (!q) return true;
      return (
        (u.full_name || "").toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q)
      );
    });
  }, [staff, userSearch, userRoleFilter, userActiveFilter]);

  const entityTypes = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.entity_type).filter(Boolean))).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logEntityFilter && l.entity_type !== logEntityFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.entity_type.toLowerCase().includes(q) ||
        l.entity_id.toLowerCase().includes(q) ||
        (l.actor_phone || "").toLowerCase().includes(q)
      );
    });
  }, [logs, logSearch, logEntityFilter]);

  const allRolePermCodes = useMemo(() => {
    return (roleMatrix?.catalog ?? []).flatMap((m) => m.permissions.map((p) => p.code));
  }, [roleMatrix]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && (
        <div className={`toast-banner ${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            className="btn btn-ghost"
            style={{ padding: "3px 8px", fontSize: "12px" }}
            onClick={() => setToast(null)}
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Top 4 Executive KPI Cards */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-blue">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">المستخدمون والموظفون</div>
              <div className="kpi-value">{loading && !stats ? "..." : `${stats?.total_staff ?? staff.length} مستخدم`}</div>
            </div>
            <Users size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">فعال: {loading && !stats ? "—" : (stats?.active_staff ?? 0)}</span>
            <span className="kpi-pill">موقوف: {loading && !stats ? "—" : (stats?.suspended_staff ?? 0)}</span>
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">الجلسات النشطة والأمان</div>
              <div className="kpi-value">{loading && !stats ? "..." : `${stats?.active_sessions_count ?? sessions.length} جلسة`}</div>
            </div>
            <MonitorSmartphone size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">تفعيل MFA: {loading && !stats ? "—" : (stats?.mfa_enabled_staff ?? 0)}</span>
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">توزيع الأدوار الإدارية</div>
              <div className="kpi-value">{loading && !roleMatrix ? "..." : `${roleMatrix?.roles.length ?? 4} أدوار`}</div>
            </div>
            <ShieldCheck size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">مدير عام: {loading && !stats ? "—" : (stats?.by_role?.ADMIN_SUPER?.count ?? 0)}</span>
            <span className="kpi-pill">عمليات: {loading && !stats ? "—" : (stats?.by_role?.ADMIN_OPS?.count ?? 0)}</span>
            <span className="kpi-pill">مالية: {loading && !stats ? "—" : (stats?.by_role?.ADMIN_FINANCE?.count ?? 0)}</span>
            <span className="kpi-pill">دعم: {loading && !stats ? "—" : (stats?.by_role?.ADMIN_SUPPORT?.count ?? 0)}</span>
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">سجل التدقيق والرقابة</div>
              <div className="kpi-value">{loading && !stats ? "..." : `${stats?.audit_logs_total ?? logs.length} حركة`}</div>
            </div>
            <Activity size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">اليوم: {loading && !stats ? "—" : (stats?.audit_logs_today ?? 0)}</span>
          </div>
        </div>
      </section>

      {/* Main Staff & Permissions Command Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <ShieldAlert size={20} color="#FFC700" />
              <span>إدارة الموظفين وصلاحيات المستخدم وسجل التدقيق</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              إدارة حسابات فريق المنصة، تخصيص صلاحيات كل مستخدم بدقة، قوالب الأدوار، متابعة الجلسات الحية، وسجل الرقابة.
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button className="btn btn-yellow" onClick={openCreateUserModal}>
              <UserPlus size={15} /> إضافة مستخدم جديد
            </button>
            <button className="btn btn-ghost" onClick={() => void loadAll()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="drawer-tabs">
          <button
            className={`drawer-tab ${tab === "users" ? "active" : ""}`}
            onClick={() => setTab("users")}
          >
            <Users size={14} style={{ marginInlineEnd: "5px", verticalAlign: "middle" }} />
            المستخدمين ({staff.length})
          </button>
          <button
            className={`drawer-tab ${tab === "permissions" ? "active" : ""}`}
            onClick={() => setTab("permissions")}
          >
            <Shield size={14} style={{ marginInlineEnd: "5px", verticalAlign: "middle" }} />
            صلاحيات المستخدم
          </button>
          <button
            className={`drawer-tab ${tab === "sessions" ? "active" : ""}`}
            onClick={() => setTab("sessions")}
          >
            <MonitorSmartphone size={14} style={{ marginInlineEnd: "5px", verticalAlign: "middle" }} />
            الجلسات النشطة ({sessions.length})
          </button>
          <button
            className={`drawer-tab ${tab === "audit" ? "active" : ""}`}
            onClick={() => setTab("audit")}
          >
            <Activity size={14} style={{ marginInlineEnd: "5px", verticalAlign: "middle" }} />
            سجل التدقيق ({logsPagination?.total_items ?? logs.length})
          </button>
        </div>

        {loading && staff.length === 0 ? (
          <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل بيانات الموظفين والصلاحيات...
          </div>
        ) : loadError && staff.length === 0 ? (
          <div style={{ padding: "28px 16px", textAlign: "center" }} role="alert">
            <div style={{ color: "#EF4444", fontWeight: 800, marginBottom: "8px" }}>
              تعذر تحميل بيانات الموظفين وسجل التدقيق
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "14px" }}>
              {loadError}
            </div>
            <button type="button" className="btn btn-yellow" onClick={() => void loadAll()}>
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <>
            {/* ==================== TAB 1: USERS (المستخدمين) ==================== */}
            {tab === "users" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
                    <Search
                      size={15}
                      style={{
                        position: "absolute",
                        top: "50%",
                        insetInlineStart: "11px",
                        transform: "translateY(-50%)",
                        color: "var(--text-muted)",
                      }}
                    />
                    <input
                      className="search-input"
                      style={{ width: "100%", paddingInlineStart: "32px" }}
                      placeholder="بحث بالاسم، الهاتف، أو البريد..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="search-input"
                    style={{ minWidth: "155px" }}
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                  >
                    <option value="">كل الأدوار</option>
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.code} value={r.code}>{r.label}</option>
                    ))}
                  </select>
                  <select
                    className="search-input"
                    style={{ minWidth: "140px" }}
                    value={userActiveFilter}
                    onChange={(e) => setUserActiveFilter(e.target.value)}
                  >
                    <option value="">كل الحالات</option>
                    <option value="true">فعال</option>
                    <option value="false">موقوف</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المستخدم</th>
                        <th>الهاتف والبريد</th>
                        <th>الأدوار</th>
                        <th>الصلاحيات</th>
                        <th>الجلسات</th>
                        <th>الحالة</th>
                        <th>الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStaff.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا يوجد مستخدمون مطابقون للبحث الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredStaff.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.full_name || "مستخدم إدارة"}</strong>
                              <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                                {u.is_superuser ? "Superuser • كل الصلاحيات" : `${u.audit_actions_count} حركة تدقيق`}
                              </div>
                            </td>
                            <td>
                              <div dir="ltr" style={{ textAlign: "start" }}>{u.phone}</div>
                              <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{u.email || "—"}</div>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                {u.roles_ar.map((rl, i) => (
                                  <span key={`${u.id}-${i}`} className="status-badge badge-blue">
                                    {rl}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td>
                              <span className="status-badge badge-slate">
                                {u.permissions.length} صلاحية
                              </span>
                              {u.custom_overrides_count > 0 && (
                                <span className="perm-override-tag" style={{ marginInlineStart: "4px" }}>
                                  مخصص ({u.custom_overrides_count})
                                </span>
                              )}
                            </td>
                            <td>{u.active_sessions_count} نشطة</td>
                            <td>
                              <span className={`status-badge ${u.is_active ? "badge-green" : "badge-red"}`}>
                                {u.is_active ? "فعال" : "موقوف"}
                              </span>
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
                                  if (actionMenu?.user.id === u.id) {
                                    setActionMenu(null);
                                    return;
                                  }
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const menuHeight = 250;
                                  const openUp = rect.bottom + menuHeight > window.innerHeight - 16;
                                  const top = openUp
                                    ? Math.max(12, rect.top - menuHeight - 6)
                                    : rect.bottom + 6;
                                  const left = Math.min(
                                    Math.max(12, rect.left),
                                    window.innerWidth - 220
                                  );
                                  setActionMenu({ user: u, top, left });
                                }}
                              >
                                <span>الإجراءات</span>
                                <ChevronDown size={14} />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: USER PERMISSIONS (صلاحيات المستخدم) ==================== */}
            {tab === "permissions" && (() => {
              const selectedStaff = staff.find((u) => u.id === selectedUserId) || null;
              const totalUserCatalogPerms = (userPermsData?.catalog ?? []).reduce(
                (acc, m) => acc + m.permissions.length,
                0
              );
              const enabledUserCount = userPermsData?.is_superuser
                ? totalUserCatalogPerms
                : draftUserPerms.size;
              const userPercent = totalUserCatalogPerms > 0
                ? Math.round((enabledUserCount / totalUserCatalogPerms) * 100)
                : 0;
              const baselineSet = new Set(userPermsData?.role_baseline_permissions ?? []);
              const customDiffCount = userPermsData && !userPermsData.is_superuser
                ? (userPermsData.catalog ?? [])
                    .flatMap((m) => m.permissions)
                    .filter((p) => draftUserPerms.has(p.code) !== baselineSet.has(p.code)).length
                : 0;

              const q = permSearch.trim().toLowerCase();
              const filteredUserCatalog = (userPermsData?.catalog ?? [])
                .filter((mod) => !permModuleFilter || mod.module === permModuleFilter)
                .map((mod) => ({
                  ...mod,
                  permissions: mod.permissions.filter((p) => {
                    const checked = Boolean(userPermsData?.is_superuser) || draftUserPerms.has(p.code);
                    const isCustom = !userPermsData?.is_superuser && checked !== baselineSet.has(p.code);
                    if (permFilter === "enabled" && !checked) return false;
                    if (permFilter === "disabled" && checked) return false;
                    if (permFilter === "custom" && !isCustom) return false;
                    if (!q) return true;
                    return (
                      p.description_ar.toLowerCase().includes(q) ||
                      p.description_en.toLowerCase().includes(q) ||
                      p.code.toLowerCase().includes(q) ||
                      mod.label_ar.toLowerCase().includes(q)
                    );
                  }),
                }))
                .filter((mod) => mod.permissions.length > 0);

              const totalRoleCatalogPerms = allRolePermCodes.length;
              const rolePercent = totalRoleCatalogPerms > 0
                ? Math.round((draftRolePerms.size / totalRoleCatalogPerms) * 100)
                : 0;
              const filteredRoleCatalog = (roleMatrix?.catalog ?? [])
                .filter((mod) => !permModuleFilter || mod.module === permModuleFilter)
                .map((mod) => ({
                  ...mod,
                  permissions: mod.permissions.filter((p) => {
                    const checked = draftRolePerms.has(p.code);
                    if (permFilter === "enabled" && !checked) return false;
                    if (permFilter === "disabled" && checked) return false;
                    if (!q) return true;
                    return (
                      p.description_ar.toLowerCase().includes(q) ||
                      p.description_en.toLowerCase().includes(q) ||
                      p.code.toLowerCase().includes(q) ||
                      mod.label_ar.toLowerCase().includes(q)
                    );
                  }),
                }))
                .filter((mod) => mod.permissions.length > 0);

              return (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {/* Executive RBAC Hero Control Bar */}
                <div
                  style={{
                    background: "linear-gradient(135deg, #0D1B3E 0%, #13285C 60%, #0B1633 100%)",
                    border: "1px solid rgba(255, 199, 0, 0.35)",
                    borderRadius: "18px",
                    padding: "18px 20px",
                    color: "#FFFFFF",
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                    boxShadow: "0 14px 32px rgba(7, 15, 36, 0.22)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <ShieldCheck size={20} color="#FFC700" />
                        <strong style={{ fontSize: "16.5px" }}>مركز التحكم المتقدم بصلاحيات النظام (RBAC)</strong>
                        <span
                          style={{
                            padding: "2px 10px",
                            borderRadius: "999px",
                            background: "rgba(255, 199, 0, 0.16)",
                            border: "1px solid rgba(255, 199, 0, 0.4)",
                            color: "#FFC700",
                            fontSize: "11.5px",
                            fontWeight: 800,
                          }}
                        >
                          {totalUserCatalogPerms || totalRoleCatalogPerms} صلاحية • {(userPermsData?.catalog ?? roleMatrix?.catalog ?? []).length} قسماً
                        </span>
                      </div>
                      <div style={{ fontSize: "12.5px", color: "#CBD5E1", marginTop: "4px" }}>
                        تحكم دقيق بصلاحيات كل موظف أو قالب دور عبر جميع أقسام منصة جيبلي مع تسجيل تلقائي في سجل التدقيق.
                      </div>
                    </div>

                    {/* Segmented Mode Switcher */}
                    <div
                      style={{
                        display: "inline-flex",
                        padding: "4px",
                        borderRadius: "12px",
                        background: "rgba(255, 255, 255, 0.08)",
                        border: "1px solid rgba(255, 255, 255, 0.12)",
                        gap: "4px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPermMode("user");
                          setPermFilter("all");
                        }}
                        style={{
                          padding: "8px 14px",
                          borderRadius: "9px",
                          border: "none",
                          cursor: "pointer",
                          fontSize: "12.5px",
                          fontWeight: 800,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          background: permMode === "user" ? "#FFC700" : "transparent",
                          color: permMode === "user" ? "#0D1B3E" : "#E2E8F0",
                        }}
                      >
                        <UserCheck size={14} />
                        صلاحيات مستخدم محدد
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPermMode("roles");
                          setPermFilter("all");
                        }}
                        style={{
                          padding: "8px 14px",
                          borderRadius: "9px",
                          border: "none",
                          cursor: "pointer",
                          fontSize: "12.5px",
                          fontWeight: 800,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          background: permMode === "roles" ? "#FFC700" : "transparent",
                          color: permMode === "roles" ? "#0D1B3E" : "#E2E8F0",
                        }}
                      >
                        <ShieldCheck size={14} />
                        قوالب الأدوار (RBAC)
                      </button>
                    </div>
                  </div>

                  {/* Live Target Summary Strip */}
                  {permMode === "user" && selectedStaff && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "12px",
                        padding: "12px 14px",
                        borderRadius: "14px",
                        background: "rgba(255, 255, 255, 0.06)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                        <div
                          style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "12px",
                            background: "linear-gradient(135deg, #FFC700 0%, #F59E0B 100%)",
                            color: "#0D1B3E",
                            fontWeight: 900,
                            fontSize: "16px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {(selectedStaff.full_name || "م").trim().charAt(0)}
                        </div>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "14.5px" }}>{selectedStaff.full_name || "مستخدم إدارة"}</strong>
                            <span dir="ltr" style={{ fontSize: "12px", color: "#94A3B8" }}>{selectedStaff.phone}</span>
                            {selectedStaff.roles_ar.map((rl, i) => (
                              <span
                                key={i}
                                style={{
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  background: "rgba(56, 189, 248, 0.16)",
                                  color: "#7DD3FC",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                }}
                              >
                                {rl}
                              </span>
                            ))}
                            {userPermsData?.is_superuser && (
                              <span
                                style={{
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  background: "rgba(255, 199, 0, 0.2)",
                                  color: "#FFC700",
                                  fontSize: "11px",
                                  fontWeight: 800,
                                }}
                              >
                                <Lock size={10} style={{ marginInlineEnd: "3px", verticalAlign: "middle" }} />
                                Superuser (كل الصلاحيات مفعّلة)
                              </span>
                            )}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "6px", flexWrap: "wrap" }}>
                            <div style={{ width: "160px", height: "6px", borderRadius: "999px", background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
                              <div
                                style={{
                                  width: `${userPercent}%`,
                                  height: "100%",
                                  background: "linear-gradient(90deg, #FFC700, #10B981)",
                                  transition: "width 0.25s ease",
                                }}
                              />
                            </div>
                            <span style={{ fontSize: "12px", color: "#E2E8F0", fontWeight: 700 }}>
                              {enabledUserCount} / {totalUserCatalogPerms} ({userPercent}%)
                            </span>
                            {customDiffCount > 0 && (
                              <span
                                style={{
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  background: "rgba(16, 185, 129, 0.18)",
                                  color: "#34D399",
                                  fontSize: "11px",
                                  fontWeight: 800,
                                }}
                              >
                                {customDiffCount} تخصيص خارج الدور
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <select
                          className="search-input"
                          style={{
                            minWidth: "240px",
                            background: "rgba(11, 22, 51, 0.9)",
                            color: "#FFFFFF",
                            border: "1px solid rgba(255, 199, 0, 0.35)",
                          }}
                          value={selectedUserId}
                          onChange={(e) => setSelectedUserId(e.target.value)}
                        >
                          {staff.map((u) => (
                            <option key={u.id} value={u.id} style={{ background: "#0D1B3E", color: "#FFFFFF" }}>
                              {u.full_name || u.phone} — ({u.roles_ar.join(" / ")})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          style={{ padding: "8px 16px", fontSize: "13px", fontWeight: 800 }}
                          onClick={() => void handleSaveUserPermissions()}
                          disabled={savingPerms || Boolean(userPermsData?.is_superuser)}
                        >
                          <Check size={15} />
                          {savingPerms ? "جارٍ الحفظ..." : "حفظ صلاحيات المستخدم"}
                        </button>
                      </div>
                    </div>
                  )}

                  {permMode === "roles" && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "12px",
                        padding: "12px 14px",
                        borderRadius: "14px",
                        background: "rgba(255, 255, 255, 0.06)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                      }}
                    >
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {(roleMatrix?.roles ?? []).map((r) => {
                          const isActive = selectedRoleCode === r.code;
                          return (
                            <button
                              key={r.code}
                              type="button"
                              onClick={() => {
                                setSelectedRoleCode(r.code);
                                setDraftRolePerms(new Set(r.permission_codes));
                              }}
                              style={{
                                padding: "8px 14px",
                                borderRadius: "10px",
                                border: isActive ? "1.5px solid #FFC700" : "1px solid rgba(255,255,255,0.16)",
                                background: isActive ? "rgba(255, 199, 0, 0.18)" : "rgba(255,255,255,0.05)",
                                color: isActive ? "#FFC700" : "#E2E8F0",
                                fontSize: "12.5px",
                                fontWeight: 800,
                                cursor: "pointer",
                              }}
                            >
                              {r.name_ar} ({r.users_count} موظف)
                            </button>
                          );
                        })}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "12.5px", color: "#E2E8F0", fontWeight: 700 }}>
                          {draftRolePerms.size} / {totalRoleCatalogPerms} ({rolePercent}%)
                        </span>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          style={{ padding: "8px 16px", fontSize: "13px", fontWeight: 800 }}
                          disabled={savingPerms}
                          onClick={() => void handleSaveRolePermissions()}
                        >
                          <Check size={15} />
                          {savingPerms ? "جارٍ الحفظ..." : "حفظ صلاحيات الدور"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Smart Search, Module Filter & Bulk Action Toolbar */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "14px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", flex: 1, minWidth: "260px" }}>
                    <div style={{ position: "relative", flex: 1, minWidth: "200px", maxWidth: "320px" }}>
                      <Search
                        size={15}
                        style={{
                          position: "absolute",
                          top: "50%",
                          insetInlineStart: "11px",
                          transform: "translateY(-50%)",
                          color: "var(--text-muted)",
                        }}
                      />
                      <input
                        className="search-input"
                        style={{ width: "100%", paddingInlineStart: "32px" }}
                        placeholder="ابحث عن صلاحية (الصيانة، السيو، الزونات، النسخ...)"
                        value={permSearch}
                        onChange={(e) => setPermSearch(e.target.value)}
                      />
                    </div>

                    <select
                      className="search-input"
                      style={{ minWidth: "180px" }}
                      value={permModuleFilter}
                      onChange={(e) => setPermModuleFilter(e.target.value)}
                    >
                      <option value="">كل الأقسام ({(userPermsData?.catalog ?? roleMatrix?.catalog ?? []).length})</option>
                      {(userPermsData?.catalog ?? roleMatrix?.catalog ?? []).map((m) => (
                        <option key={m.module} value={m.module}>
                          {m.label_ar} ({m.permissions.length})
                        </option>
                      ))}
                    </select>

                    <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                      {(
                        [
                          ["all", "الكل"],
                          ["enabled", "المفعّلة"],
                          ["disabled", "غير المفعّلة"],
                          ...(permMode === "user" ? [["custom", "المخصصة"]] : []),
                        ] as Array<[typeof permFilter, string]>
                      ).map(([fk, lbl]) => (
                        <button
                          key={fk}
                          type="button"
                          className={`reports-preset-chip ${permFilter === fk ? "active" : ""}`}
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          onClick={() => setPermFilter(fk)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {permMode === "user" ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={selectAllUserPerms}
                          disabled={Boolean(userPermsData?.is_superuser)}
                        >
                          <CheckCheck size={14} /> تحديد الكل
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={clearAllUserPerms}
                          disabled={Boolean(userPermsData?.is_superuser)}
                        >
                          إلغاء الكل
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={() => void handleResetUserPermissionsToRole()}
                          disabled={savingPerms || Boolean(userPermsData?.is_superuser)}
                        >
                          <RotateCcw size={14} /> استعادة افتراضي الدور
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={() => setDraftRolePerms(new Set(allRolePermCodes))}
                        >
                          <CheckCheck size={14} /> تحديد الكل
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={() =>
                            setDraftRolePerms(
                              selectedRoleCode === "ADMIN_SUPER"
                                ? new Set(["staff.view", "staff.manage"])
                                : new Set()
                            )
                          }
                        >
                          إلغاء الكل
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Permission Module Cards */}
                {permMode === "user" ? (
                  loadingPerms || !userPermsData ? (
                    <div style={{ padding: "32px", textAlign: "center", color: "var(--text-secondary)" }}>
                      جارٍ تحميل مصفوفة الصلاحيات...
                    </div>
                  ) : filteredUserCatalog.length === 0 ? (
                    <div style={{ padding: "32px", textAlign: "center", color: "var(--text-secondary)" }}>
                      لا توجد صلاحيات مطابقة للبحث أو الفلتر المحدد.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                        gap: "14px",
                      }}
                    >
                      {filteredUserCatalog.map((mod) => {
                        const modCodes = mod.permissions.map((p) => p.code);
                        const activeInMod = modCodes.filter(
                          (c) => userPermsData.is_superuser || draftUserPerms.has(c)
                        ).length;
                        const allChecked = activeInMod === modCodes.length;
                        const modPct = Math.round((activeInMod / modCodes.length) * 100);

                        return (
                          <div
                            key={mod.module}
                            style={{
                              background: "var(--bg-card)",
                              border: allChecked
                                ? "1.5px solid rgba(255, 199, 0, 0.45)"
                                : "1px solid var(--border-subtle)",
                              borderRadius: "16px",
                              padding: "14px 15px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "10px",
                              boxShadow: "0 6px 18px rgba(15, 23, 42, 0.06)",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                                <span
                                  style={{
                                    width: "10px",
                                    height: "10px",
                                    borderRadius: "50%",
                                    background: activeInMod === modCodes.length ? "#10B981" : activeInMod > 0 ? "#FFC700" : "#64748B",
                                    flexShrink: 0,
                                  }}
                                />
                                <strong style={{ fontSize: "14px", color: "var(--text-primary)" }}>{mod.label_ar}</strong>
                                <span
                                  className={`status-badge ${activeInMod === modCodes.length ? "badge-green" : activeInMod > 0 ? "badge-amber" : "badge-slate"}`}
                                  style={{ fontSize: "11px", padding: "2px 7px" }}
                                >
                                  {activeInMod}/{modCodes.length}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 9px", fontSize: "11.5px", flexShrink: 0 }}
                                disabled={userPermsData.is_superuser}
                                onClick={() => toggleModuleUserPerms(modCodes)}
                              >
                                {allChecked ? "إلغاء القسم" : "تحديد القسم"}
                              </button>
                            </div>

                            <div style={{ height: "4px", borderRadius: "999px", background: "var(--bg-card-elevated)", overflow: "hidden" }}>
                              <div
                                style={{
                                  width: `${modPct}%`,
                                  height: "100%",
                                  background: allChecked ? "#10B981" : "#FFC700",
                                  transition: "width 0.25s ease",
                                }}
                              />
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                              {mod.permissions.map((perm) => {
                                const checked = userPermsData.is_superuser || draftUserPerms.has(perm.code);
                                const inBaseline = baselineSet.has(perm.code);
                                const isCustom = !userPermsData.is_superuser && checked !== inBaseline;
                                return (
                                  <label
                                    key={perm.code}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "10px",
                                      padding: "9px 11px",
                                      borderRadius: "11px",
                                      cursor: userPermsData.is_superuser ? "default" : "pointer",
                                      background: checked
                                        ? "rgba(16, 185, 129, 0.08)"
                                        : "var(--bg-card-elevated)",
                                      border: isCustom
                                        ? checked
                                          ? "1px solid rgba(16, 185, 129, 0.45)"
                                          : "1px solid rgba(244, 63, 94, 0.45)"
                                        : checked
                                          ? "1px solid rgba(16, 185, 129, 0.22)"
                                          : "1px solid transparent",
                                      transition: "all 0.16s ease",
                                    }}
                                  >
                                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }} title={perm.code}>
                                      <span style={{ fontSize: "12.8px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.45 }}>
                                        {perm.description_ar}
                                      </span>
                                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                        {isCustom && (
                                          <span
                                            style={{
                                              fontSize: "10.5px",
                                              fontWeight: 800,
                                              padding: "1px 6px",
                                              borderRadius: "999px",
                                              background: checked ? "rgba(16, 185, 129, 0.18)" : "rgba(244, 63, 94, 0.18)",
                                              color: checked ? "#10B981" : "#F43F5E",
                                            }}
                                          >
                                            {checked ? "+ مضاف يدوياً" : "− مسحوب يدوياً"}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <input
                                      type="checkbox"
                                      className="settings-switch"
                                      checked={checked}
                                      disabled={userPermsData.is_superuser}
                                      onChange={() => toggleUserPermCode(perm.code)}
                                    />
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : filteredRoleCatalog.length === 0 ? (
                  <div style={{ padding: "32px", textAlign: "center", color: "var(--text-secondary)" }}>
                    لا توجد صلاحيات مطابقة للبحث أو الفلتر المحدد.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                      gap: "14px",
                    }}
                  >
                    {filteredRoleCatalog.map((mod) => {
                      const modCodes = mod.permissions.map((p) => p.code);
                      const activeInMod = modCodes.filter((c) => draftRolePerms.has(c)).length;
                      const allChecked = activeInMod === modCodes.length;
                      const modPct = Math.round((activeInMod / modCodes.length) * 100);

                      return (
                        <div
                          key={mod.module}
                          style={{
                            background: "var(--bg-card)",
                            border: allChecked
                              ? "1.5px solid rgba(56, 189, 248, 0.45)"
                              : "1px solid var(--border-subtle)",
                            borderRadius: "16px",
                            padding: "14px 15px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <strong style={{ fontSize: "14px", color: "var(--text-primary)" }}>{mod.label_ar}</strong>
                              <span className="status-badge badge-blue" style={{ fontSize: "11px", padding: "2px 7px" }}>
                                {activeInMod}/{modCodes.length}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "4px 9px", fontSize: "11.5px" }}
                              onClick={() =>
                                setDraftRolePerms((prev) => {
                                  const next = new Set(prev);
                                  if (allChecked) {
                                    modCodes.forEach((c) => {
                                      if (selectedRoleCode === "ADMIN_SUPER" && (c === "staff.view" || c === "staff.manage")) return;
                                      next.delete(c);
                                    });
                                  } else {
                                    modCodes.forEach((c) => next.add(c));
                                  }
                                  return next;
                                })
                              }
                            >
                              {allChecked ? "إلغاء القسم" : "تحديد القسم"}
                            </button>
                          </div>

                          <div style={{ height: "4px", borderRadius: "999px", background: "var(--bg-card-elevated)", overflow: "hidden" }}>
                            <div
                              style={{
                                width: `${modPct}%`,
                                height: "100%",
                                background: "#38BDF8",
                                transition: "width 0.25s ease",
                              }}
                            />
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                            {mod.permissions.map((perm) => {
                              const checked = draftRolePerms.has(perm.code);
                              const lockedSuper =
                                selectedRoleCode === "ADMIN_SUPER" &&
                                (perm.code === "staff.view" || perm.code === "staff.manage");
                              return (
                                <label
                                  key={perm.code}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "10px",
                                    padding: "9px 11px",
                                    borderRadius: "11px",
                                    cursor: lockedSuper ? "default" : "pointer",
                                    background: checked ? "rgba(56, 189, 248, 0.08)" : "var(--bg-card-elevated)",
                                    border: checked ? "1px solid rgba(56, 189, 248, 0.25)" : "1px solid transparent",
                                  }}
                                >
                                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }} title={perm.code}>
                                    <span style={{ fontSize: "12.8px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.45 }}>
                                      {perm.description_ar}
                                    </span>
                                    {lockedSuper && (
                                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                        <span className="perm-override-tag">محمي</span>
                                      </div>
                                    )}
                                  </div>
                                  <input
                                    type="checkbox"
                                    className="settings-switch"
                                    checked={checked}
                                    disabled={lockedSuper}
                                    onChange={() =>
                                      setDraftRolePerms((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(perm.code)) next.delete(perm.code);
                                        else next.add(perm.code);
                                        return next;
                                      })
                                    }
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })()}

            {/* ==================== TAB 3: ACTIVE SESSIONS ==================== */}
            {tab === "sessions" && (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>المستخدم</th>
                      <th>الهاتف</th>
                      <th>المنصة</th>
                      <th>معرف الجهاز</th>
                      <th>عنوان IP</th>
                      <th>بداية الجلسة</th>
                      <th>تنتهي في</th>
                      <th>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                          لا توجد جلسات نشطة حالياً.
                        </td>
                      </tr>
                    ) : (
                      sessions
                        .slice((sessionsPage - 1) * sessionsPageSize, sessionsPage * sessionsPageSize)
                        .map((s) => (
                        <tr key={s.id}>
                          <td><strong>{s.user_name}</strong></td>
                          <td><MaskedPhone userId={s.user_id} phone={s.user_phone} /></td>
                          <td><span className="status-badge badge-blue">{s.device_platform}</span></td>
                          <td dir="ltr" style={{ fontSize: "12px" }}>{s.device_id}</td>
                          <td dir="ltr">{s.ip_address}</td>
                          <td dir="ltr">{new Date(s.created_at).toLocaleString("ar-IQ")}</td>
                          <td dir="ltr">{new Date(s.expires_at).toLocaleDateString("ar-IQ")}</td>
                          <td>
                            <button
                              className="btn btn-danger"
                              style={{ padding: "4px 10px", fontSize: "12px" }}
                              onClick={() => void handleRevokeGlobalSession(s.id)}
                            >
                              إنهاء الجلسة
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <div style={{ marginTop: "12px" }}>
                  <PaginationBar
                    pagination={{
                      count: sessions.length,
                      total_items: sessions.length,
                      page: sessionsPage,
                      page_size: sessionsPageSize,
                      total_pages: Math.max(1, Math.ceil(sessions.length / sessionsPageSize)),
                      next: null,
                      previous: null,
                    }}
                    onPageChange={(p) => setSessionsPage(p)}
                    onPageSizeChange={(sz) => {
                      setSessionsPageSize(sz);
                      setSessionsPage(1);
                    }}
                  />
                </div>
              </div>
            )}

            {/* ==================== TAB 4: AUDIT LOGS ==================== */}
            {tab === "audit" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    className="search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="بحث بالإجراء، المنفذ، أو معرف الكيان..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                  />
                  <select
                    className="search-input"
                    style={{ minWidth: "160px" }}
                    value={logEntityFilter}
                    onChange={(e) => setLogEntityFilter(e.target.value)}
                  >
                    <option value="">كل الكيانات</option>
                    {entityTypes.map((et) => (
                      <option key={et} value={et}>{et}</option>
                    ))}
                  </select>
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      const qs = new URLSearchParams();
                      if (logSearch.trim()) qs.set("search", logSearch.trim());
                      if (logEntityFilter) qs.set("entity_type", logEntityFilter);
                      void api.downloadAuditLogsCsv(qs.toString());
                    }}
                  >
                    <Download size={15} /> تصدير CSV
                  </button>
                </div>

                {filteredLogs.length === 0 ? (
                  <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "24px 0" }}>
                    لا توجد سجلات تدقيق مطابقة.
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>الوقت</th>
                          <th>المنفذ</th>
                          <th>الإجراء</th>
                          <th>الكيان</th>
                          <th>التفاصيل</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLogs.map((l) => {
                          const ENTITY_AR: Record<string, string> = {
                            User: "مستخدم",
                            StaffUser: "موظف",
                            SystemSetting: "إعدادات النظام",
                            FeatureFlag: "مفتاح ميزة",
                            Order: "طلب",
                            MerchantStore: "متجر",
                            RiderProfile: "مندوب",
                            Wallet: "محفظة",
                            UserSession: "جلسة",
                            DatabaseBackup: "نسخة احتياطية",
                            LandingPageVersion: "الصفحة الرئيسية",
                          };
                          const ACTION_AR: Record<string, string> = {
                            ADMIN_LOGIN: "تسجيل دخول إداري",
                            PHONE_REVEALED: "كشف رقم هاتف (مدقّق)",
                            PLATFORM_SYSTEM_CONFIG_UPDATED: "تحديث إعدادات النظام",
                            FEATURE_FLAG_UPDATED: "تعديل مفتاح ميزة",
                            DATABASE_BACKUP_CREATED: "إنشاء نسخة احتياطية",
                            DATABASE_BACKUP_AUTO_CREATED: "نسخة احتياطية تلقائية",
                            TEST_DATA_SEEDED: "زرع بيانات تجريبية",
                            TEST_DATA_PURGED: "حذف بيانات تجريبية",
                            DISPATCH_PRICING_UPDATED: "تحديث الزونات والتسعير",
                          };
                          const entityLabel = ENTITY_AR[l.entity_type] || "سجل نظام";
                          const actionLabel = ACTION_AR[l.action] || "إجراء إداري";
                          const keysCount =
                            l.after_json && typeof l.after_json === "object"
                              ? Object.keys(l.after_json as Record<string, unknown>).length
                              : 0;
                          const summaryAr =
                            keysCount > 0
                              ? `تم توثيق ${actionLabel} على ${entityLabel} (${keysCount} حقول مقنّعة)`
                              : `تم توثيق ${actionLabel} على ${entityLabel}`;
                          return (
                          <tr key={l.id}>
                            <td>
                              <span dir="ltr" style={{ unicodeBidi: "isolate" }}>
                                {new Date(l.created_at).toLocaleString("en-GB", {
                                  year: "numeric",
                                  month: "2-digit",
                                  day: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </td>
                            <td dir="ltr" style={{ textAlign: "end" }}>{l.actor_phone || "النظام"}</td>
                            <td><span className="status-badge badge-blue">{actionLabel}</span></td>
                            <td>{entityLabel}</td>
                            <td
                              style={{
                                fontSize: "12px",
                                color: "var(--text-secondary)",
                                wordBreak: "normal",
                                overflowWrap: "break-word",
                              }}
                            >
                              {summaryAr}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <PaginationBar
                  pagination={logsPagination}
                  loading={loading}
                  onPageChange={(p) => void loadAuditPage(p, logsPageSize)}
                  onPageSizeChange={(ps) => void loadAuditPage(1, ps)}
                />
              </div>
            )}
          </>
        )}
      </section>

      {/* ==================== MODAL: CREATE / EDIT STAFF USER ==================== */}
      {userModalOpen && (() => {
        const pwd = userForm.password;
        const hasLen = pwd.length >= 8;
        const hasLetters = /[A-Za-z\u0600-\u06FF]/.test(pwd);
        const hasDigits = /\d/.test(pwd);
        const pwdScore = (hasLen ? 1 : 0) + (hasLetters ? 1 : 0) + (hasDigits ? 1 : 0);
        const pwdTier = pwdScore <= 1 ? "weak" : pwdScore === 2 ? "medium" : "strong";

        return (
          <div
            className="modal-backdrop"
            onClick={() => {
              if (!savingUser) setUserModalOpen(false);
            }}
          >
            <div
              className="modal-box modal-box-structured staff-modal-box"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-modal-heading"
            >
              {/* Professional Header */}
              <div className="staff-modal-header">
                <div className="staff-modal-header-main">
                  <div className="staff-modal-icon-badge">
                    {editingUser ? <Edit3 size={20} /> : <UserPlus size={20} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 id="staff-modal-heading" className="staff-modal-title">
                      {editingUser ? `تعديل بيانات: ${editingUser.full_name}` : "إضافة مستخدم إداري جديد"}
                    </h3>
                    <p className="staff-modal-subtitle">
                      {editingUser
                        ? "حدّث معلومات الحساب والأدوار الوظيفية وسيتم حفظها مباشرة."
                        : "أنشئ حساباً إدارياً فعلياً بصلاحيات مخصصة للدخول إلى لوحة تحكم جيبلي."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  disabled={savingUser}
                  onClick={() => setUserModalOpen(false)}
                  aria-label="إغلاق النافذة"
                >
                  <X size={16} />
                </button>
              </div>

              <form
                onSubmit={handleSaveUser}
                noValidate
                style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
              >
                <div className="modal-body staff-modal-body">
                  {/* Inline Error Alert (never hidden behind modal backdrop) */}
                  {userFormError && (
                    <div className="staff-modal-alert" role="alert">
                      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "1px" }} />
                      <span>{userFormError}</span>
                    </div>
                  )}

                  {/* Section 1: Identity & Contact */}
                  <div className="staff-modal-section">
                    <div className="staff-section-head">
                      <span className="staff-section-title">
                        <User size={14} color="#FFC700" />
                        البيانات الأساسية ومعرّف الدخول
                      </span>
                    </div>

                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">الاسم الكامل *</label>
                        <div className="staff-input-wrap">
                          <span className="staff-input-icon"><User size={15} /></span>
                          <input
                            required
                            autoFocus
                            placeholder="مثال: أحمد علي محمد"
                            className={`form-control ${userFieldErrors.full_name ? "is-invalid" : ""}`}
                            value={userForm.full_name}
                            onChange={(e) => {
                              clearFieldError("full_name");
                              setUserForm((f) => ({ ...f, full_name: e.target.value }));
                            }}
                          />
                        </div>
                        {userFieldErrors.full_name && (
                          <div className="staff-field-error">{userFieldErrors.full_name}</div>
                        )}
                      </div>

                      <div className="form-field">
                        <label className="form-label">رقم الهاتف (لتسجيل الدخول) *</label>
                        <div className="staff-input-wrap" dir="ltr">
                          <span className="staff-input-icon"><Phone size={15} /></span>
                          <input
                            required
                            dir="ltr"
                            placeholder="07701234567 أو +964770..."
                            className={`form-control ${userFieldErrors.phone ? "is-invalid" : ""}`}
                            value={userForm.phone}
                            onChange={(e) => {
                              clearFieldError("phone");
                              setUserForm((f) => ({ ...f, phone: e.target.value }));
                            }}
                          />
                        </div>
                        {userFieldErrors.phone ? (
                          <div className="staff-field-error">{userFieldErrors.phone}</div>
                        ) : (
                          <div className="staff-field-hint">يُستخدم الرقم (أو البريد) لتسجيل الدخول إلى لوحة الإدارة.</div>
                        )}
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">البريد الإلكتروني (اختياري)</label>
                        <div className="staff-input-wrap" dir="ltr">
                          <span className="staff-input-icon"><Mail size={15} /></span>
                          <input
                            type="email"
                            dir="ltr"
                            placeholder="name@jeebli.iq"
                            className={`form-control ${userFieldErrors.email ? "is-invalid" : ""}`}
                            value={userForm.email}
                            onChange={(e) => {
                              clearFieldError("email");
                              setUserForm((f) => ({ ...f, email: e.target.value }));
                            }}
                          />
                        </div>
                        {userFieldErrors.email && (
                          <div className="staff-field-error">{userFieldErrors.email}</div>
                        )}
                      </div>

                      <div className="form-field">
                        <label className="form-label">لغة الواجهة</label>
                        <div className="staff-input-wrap">
                          <span className="staff-input-icon"><Globe size={15} /></span>
                          <select
                            className="form-control"
                            value={userForm.preferred_language}
                            onChange={(e) =>
                              setUserForm((f) => ({
                                ...f,
                                preferred_language: e.target.value as "ar" | "en",
                              }))
                            }
                          >
                            <option value="ar">العربية (Arabic)</option>
                            <option value="en">English (الإنجليزية)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Password & Security (Create mode) */}
                  {!editingUser && (
                    <div className="staff-modal-section">
                      <div className="staff-section-head">
                        <span className="staff-section-title">
                          <Lock size={14} color="#FFC700" />
                          كلمة المرور والأمان
                        </span>
                        <button
                          type="button"
                          className="staff-gen-btn"
                          onClick={generateStrongPassword}
                        >
                          <Sparkles size={12} />
                          توليد كلمة مرور قوية
                        </button>
                      </div>

                      <div className="form-field">
                        <label className="form-label">كلمة المرور للدخول *</label>
                        <div className="staff-input-wrap" dir="ltr">
                          <span className="staff-input-icon"><KeyRound size={15} /></span>
                          <input
                            type={showUserPassword ? "text" : "password"}
                            required
                            minLength={8}
                            dir="ltr"
                            autoComplete="new-password"
                            className={`form-control staff-pwd-input has-end-actions ${userFieldErrors.password ? "is-invalid" : ""}`}
                            placeholder="At least 8 chars (e.g. Jeebli@2026)"
                            value={userForm.password}
                            onChange={(e) => {
                              clearFieldError("password");
                              setCopiedPassword(false);
                              setUserForm((f) => ({ ...f, password: e.target.value }));
                            }}
                          />
                          <div className="staff-input-actions">
                            {userForm.password && (
                              <button
                                type="button"
                                className="staff-input-icon-btn"
                                onClick={() => void copyUserPassword()}
                                title={copiedPassword ? "تم النسخ" : "نسخ كلمة المرور"}
                              >
                                {copiedPassword ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                              </button>
                            )}
                            <button
                              type="button"
                              className="staff-input-icon-btn"
                              onClick={() => setShowUserPassword((prev) => !prev)}
                              title={showUserPassword ? "إخفاء" : "إظهار"}
                            >
                              {showUserPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </div>
                        </div>

                        {userFieldErrors.password && (
                          <div className="staff-field-error">{userFieldErrors.password}</div>
                        )}

                        <div className="staff-pwd-meter">
                          <div className="staff-pwd-meta">
                            <span>مستوى الأمان</span>
                            <span className={`staff-pwd-strength-label ${pwd.length > 0 ? pwdTier : ""}`}>
                              {pwd.length === 0
                                ? "بانتظار الإدخال"
                                : pwdTier === "weak"
                                  ? "ضعيفة"
                                  : pwdTier === "medium"
                                    ? "متوسطة"
                                    : "قوية وجاهزة"}
                            </span>
                          </div>
                          <div className="staff-pwd-bars">
                            <span className={`staff-pwd-bar ${pwd.length > 0 ? pwdTier : ""}`} />
                            <span className={`staff-pwd-bar ${pwdScore >= 2 ? pwdTier : ""}`} />
                            <span className={`staff-pwd-bar ${pwdScore >= 3 ? pwdTier : ""}`} />
                          </div>
                          <div className="staff-pwd-checks">
                            <span className={`staff-pwd-chip ${hasLen ? "ok" : ""}`}>
                              {hasLen ? <Check size={11} /> : "•"} 8 أحرف على الأقل
                            </span>
                            <span className={`staff-pwd-chip ${hasLetters ? "ok" : ""}`}>
                              {hasLetters ? <Check size={11} /> : "•"} تحتوي على حروف
                            </span>
                            <span className={`staff-pwd-chip ${hasDigits ? "ok" : ""}`}>
                              {hasDigits ? <Check size={11} /> : "•"} تحتوي على أرقام
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Section 3: Functional Roles */}
                  <div className="staff-modal-section">
                    <div className="staff-section-head">
                      <span className="staff-section-title">
                        <Shield size={14} color="#FFC700" />
                        الأدوار الوظيفية والصلاحيات *
                      </span>
                      <span className="staff-section-badge">
                        المختار: {userForm.roles.length}
                      </span>
                    </div>

                    <div className="staff-roles-grid">
                      {ROLE_OPTIONS.map((ro) => {
                        const active = userForm.roles.includes(ro.code);
                        return (
                          <label
                            key={ro.code}
                            className={`staff-role-card ${active ? "active" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleRoleInForm(ro.code)}
                            />
                            <span className="staff-role-check" aria-hidden="true">
                              <Check size={13} strokeWidth={3} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="staff-role-title">{ro.label}</div>
                              <div className="staff-role-desc">{ro.desc}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    {userFieldErrors.roles && (
                      <div className="staff-field-error">{userFieldErrors.roles}</div>
                    )}
                  </div>

                  {/* Section 4: Account Activation Switch */}
                  <div
                    className="staff-status-row"
                    role="switch"
                    aria-checked={userForm.is_active}
                    tabIndex={0}
                    onClick={() => setUserForm((f) => ({ ...f, is_active: !f.is_active }))}
                    onKeyDown={(e) => {
                      if (e.key === " " || e.key === "Enter") {
                        e.preventDefault();
                        setUserForm((f) => ({ ...f, is_active: !f.is_active }));
                      }
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>
                        تفعيل الحساب مباشرة
                      </div>
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                        {userForm.is_active
                          ? "يمكن للمستخدم تسجيل الدخول فوراً بعد إنشاء الحساب."
                          : "سيُحفظ الحساب بحالة موقوفة ولن يتمكن من تسجيل الدخول حتى تفعيله."}
                      </div>
                    </div>
                    <div className={`staff-switch ${userForm.is_active ? "on" : ""}`}>
                      <span className="staff-switch-thumb" />
                    </div>
                  </div>
                </div>

                <div className="staff-modal-footer">
                  <span className="staff-modal-footer-hint">
                    <ShieldCheck size={14} color="#10B981" />
                    يُحفظ الحساب فعلياً في قاعدة البيانات مع تسجيل حركة تدقيق
                  </span>
                  <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={savingUser}
                      onClick={() => setUserModalOpen(false)}
                    >
                      إلغاء
                    </button>
                    <button type="submit" className="btn btn-yellow" disabled={savingUser}>
                      {savingUser
                        ? "جارٍ الحفظ..."
                        : editingUser
                          ? "حفظ التعديلات"
                          : "إنشاء المستخدم"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ==================== MODAL: RESET PASSWORD ==================== */}
      {pwdModalUser && (
        <div className="modal-backdrop" onClick={() => setPwdModalUser(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "430px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                تعيين كلمة مرور: {pwdModalUser.full_name || pwdModalUser.phone}
              </h3>
              <button className="icon-action-btn" onClick={() => setPwdModalUser(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleResetPassword} noValidate style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                {pwdError && (
                  <div className="staff-modal-alert" role="alert">
                    <AlertCircle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
                    <span>{pwdError}</span>
                  </div>
                )}
                <div className="form-field">
                  <label className="form-label">كلمة المرور الجديدة *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    dir="ltr"
                    placeholder="8 أحرف على الأقل مع حروف وأرقام"
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => {
                      setPwdError(null);
                      setNewPassword(e.target.value);
                    }}
                  />
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input
                    type="checkbox"
                    checked={revokeOnPwdReset}
                    onChange={(e) => setRevokeOnPwdReset(e.target.checked)}
                  />
                  تسجيل خروج المستخدم من جميع الجلسات النشطة فوراً
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setPwdModalUser(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow">حفظ كلمة المرور</button>
              </div>
            </form>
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
              const u = actionMenu.user;
              setActionMenu(null);
              openUserPermissionsTab(u);
            }}
          >
            <Shield size={14} color="#FFC700" />
            <span>صلاحيات المستخدم</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const u = actionMenu.user;
              setActionMenu(null);
              openEditUserModal(u);
            }}
          >
            <Edit3 size={14} />
            <span>تعديل بيانات المستخدم</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const u = actionMenu.user;
              setActionMenu(null);
              setPwdModalUser(u);
              setNewPassword("");
              setRevokeOnPwdReset(true);
            }}
          >
            <KeyRound size={14} />
            <span>تعيين كلمة المرور</span>
          </button>
          <button
            type="button"
            className="rider-actions-item"
            onClick={() => {
              const u = actionMenu.user;
              setActionMenu(null);
              void handleRevokeUserSessions(u);
            }}
          >
            <Lock size={14} />
            <span>إنهاء جميع الجلسات</span>
          </button>
          {actionMenu.user.is_active ? (
            <button
              type="button"
              className="rider-actions-item"
              style={{ color: "#FBBF24" }}
              onClick={() => {
                const u = actionMenu.user;
                setActionMenu(null);
                void handleToggleActive(u);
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
                const u = actionMenu.user;
                setActionMenu(null);
                void handleToggleActive(u);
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
              const u = actionMenu.user;
              setActionMenu(null);
              void handleRemoveUser(u);
            }}
          >
            <Trash2 size={14} />
            <span>إزالة صلاحيات الإدارة</span>
          </button>
        </div>
      )}
    </div>
  );
}
