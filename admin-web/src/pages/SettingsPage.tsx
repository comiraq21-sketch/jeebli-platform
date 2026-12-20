import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Lock,
  MessageCircle,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  Truck,
  Upload,
  Wifi,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import { emitActionFeedback, type FeedbackKind } from "../utils/feedbackBus";
import { RegionsManagementPanel } from "../components/AdminApiHubPanels";
import { openStandaloneLiveChatTab } from "../components/LiveChatQuickPopup";
import type {
  ConnectionTestResult,
  DashboardAnalytics,
  DatabaseBackupRecord,
  FeatureFlagRecord,
  PlatformBackupPolicyConfig,
  PlatformLiveChatConfig,
  PlatformSystemConfigRecord,
  ServerStatusRecord,
  SystemSettingRecord,
  UserSessionRecord,
} from "../types/api";

type SettingsTabKey =
  | "general"
  | "server"
  | "invoice"
  | "backup"
  | "operations"
  | "live_chat"
  | "security"
  | "flags";

const DEFAULT_LIVE_CHAT_CONFIG: PlatformLiveChatConfig = {
  enabled: true,
  show_topbar_button: true,
  allow_customers: true,
  allow_riders: true,
  allow_restaurants: true,
  allow_markets: true,
  working_hours_enabled: false,
  working_hours_start: "08:00",
  working_hours_end: "23:59",
  offline_auto_reply_ar:
    "شكراً لتواصلك مع دعم جيبلي. فريق الدردشة خارج أوقات العمل حالياً وسنرد عليك فور بدء الدوام.",
  auto_welcome_enabled: true,
  welcome_message_ar:
    "أهلاً بك في الدعم المباشر لمنصة جيبلي! اكتب استفسارك وسيرد عليك أحد موظفينا خلال لحظات.",
  closing_message_ar: "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.",
  allow_attachments: true,
  allow_images_only: false,
  allow_voice_messages: true,
  max_voice_duration_sec: 120,
  max_attachment_mb: 10,
  max_message_length: 2000,
  reuse_open_thread: true,
  notify_user_on_admin_reply: true,
  auto_assign_on_reply: true,
  sla_first_response_minutes: 5,
  auto_close_inactive_hours: 48,
  allow_internal_notes: true,
  allow_ticket_escalation: true,
  page_title_ar: "مركز الدردشة المباشرة",
  chat_accent_color: "#0D1B3E",
  polling_interval_sec: 4,
  sound_alerts_enabled: true,
  show_user_context_by_default: true,
  show_read_receipts: true,
  canned_replies: [
    "أهلاً بك في دعم جيبلي، كيف يمكننا مساعدتك اليوم؟",
    "تم استلام ملاحظتك وجارٍ المتابعة مع القسم المختص فوراً.",
    "تم التحقق من الطلب وتحديث حالته، يرجى التحقق الآن.",
    "تم إرسال التوجيه للمندوب، سيصلك التحديث خلال دقائق.",
    "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.",
  ],
};

const DEFAULT_CONFIG: PlatformSystemConfigRecord = {
  general: {
    platform_name_ar: "جيبلي | JEEBLI",
    platform_name_en: "JEEBLI Delivery",
    company_legal_name: "شركة جيبلي لخدمات التوصيل واللوجستيات",
    commercial_reg_no: "",
    tax_number: "",
    default_currency: "IQD",
    currency_symbol: "د.ع",
    timezone: "Asia/Baghdad",
    default_language: "ar",
    country_code: "+964",
    default_city: "بغداد",
    support_phone: "+9647844112111",
    support_whatsapp: "+9647844112111",
    support_email: "support@jeebli.iq",
    hq_address_ar: "بغداد، العراق",
    working_hours_ar: "يومياً من 08:00 صباحاً حتى 02:00 بعد منتصف الليل",
  },
  server: {
    public_api_url: "https://api.jeebli.duckdns.org",
    websocket_url: "wss://api.jeebli.duckdns.org/ws",
    admin_panel_url: "https://admin.jeebli.duckdns.org",
    sms_provider: "console",
    sms_sender_id: "JEEBLI",
    maps_provider: "leaflet_satellite",
    google_maps_api_key: "",
    smtp_host: "",
    smtp_port: 587,
    smtp_from_email: "no-reply@jeebli.iq",
    webhook_orders_url: "",
    cors_origins_text: "https://jeebli.duckdns.org, https://admin.jeebli.duckdns.org, https://portal.jeebli.duckdns.org",
    request_timeout_sec: 30,
  },
  mobile_app: {
    customer_android_version: "1.0.0",
    customer_ios_version: "1.0.0",
    rider_android_version: "1.0.0",
    rider_ios_version: "1.0.0",
    merchant_android_version: "1.0.0",
    force_update_customer: false,
    force_update_rider: false,
    maintenance_mode: false,
    maintenance_message_ar: "نعمل حالياً على تحديثات سريعة لتحسين الخدمة، سنعود خلال دقائق.",
    allow_guest_browsing: true,
    allow_cod_payment: true,
    allow_wallet_payment: true,
    allow_online_payment: false,
    enable_private_rider_orders: true,
    enable_non_partner_purchase: true,
    enable_order_chat: true,
    enable_live_tracking: true,
    location_ping_interval_sec: 10,
    otp_expiry_seconds: 300,
    otp_max_attempts: 5,
    play_store_customer_url: "",
    app_store_customer_url: "",
    play_store_rider_url: "",
  },
  invoice: {
    company_title_ar: "منصة جيبلي للتوصيل",
    company_title_en: "JEEBLI DELIVERY",
    logo_url: "",
    invoice_prefix: "INV-JB-",
    paper_size: "THERMAL_80MM",
    accent_color: "#FFC700",
    show_logo: true,
    show_qr_code: true,
    show_tax_number: true,
    show_customer_address: true,
    show_rider_info: true,
    show_store_info: true,
    show_payment_method: true,
    show_delivery_breakdown: true,
    tax_rate_percent: 0,
    header_note_ar: "شكراً لاختياركم منصة جيبلي — توصيل سريع وآمن",
    footer_note_ar: "للدعم والاستفسار تواصل معنا عبر واتساب أو تطبيق جيبلي",
    terms_note_ar: "يرجى فحص الطلب عند الاستلام. هذه الفاتورة صادرة إلكترونياً من منصة جيبلي.",
  },
  operations: {
    default_delivery_fee_iqd: 3000,
    min_order_amount_iqd: 5000,
    max_cod_order_iqd: 250000,
    default_commission_percent: 10,
    auto_dispatch_enabled: true,
    dispatch_radius_km: 8,
    rider_accept_timeout_sec: 45,
    merchant_accept_timeout_min: 10,
    free_cancel_window_min: 3,
    max_concurrent_rider_orders: 3,
    auto_complete_after_hours: 24,
  },
  backup: {
    auto_backup_enabled: true,
    frequency: "DAILY",
    backup_time: "03:00",
    day_of_week: 4,
    day_of_month: 1,
    retention_count: 14,
    default_format: "json",
    last_auto_backup_at: null,
    last_auto_backup_status: null,
    last_auto_backup_file: "",
    last_auto_backup_error: "",
    next_scheduled_run_at: null,
  },
  live_chat: DEFAULT_LIVE_CHAT_CONFIG,
};

function formatBytes(bytes: number | undefined | null): string {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} بايت`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const ACCENT_PRESETS = ["#FFC700", "#0D1B3E", "#10B981", "#2563EB", "#DC2626", "#7C3AED"];

export function SettingsPage({
  data,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  isPlatformOwner = false,
}: {
  data: DashboardAnalytics;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onToggleLang: () => void;
  isPlatformOwner?: boolean;
}) {
  const isOwner = Boolean(isPlatformOwner);
  const [activeTab, setActiveTab] = useState<SettingsTabKey>("general");
  const [config, setConfig] = useState<PlatformSystemConfigRecord>(DEFAULT_CONFIG);
  const [serverStatus, setServerStatus] = useState<ServerStatusRecord | null>(null);
  const [connTest, setConnTest] = useState<ConnectionTestResult | null>(null);
  const [backups, setBackups] = useState<DatabaseBackupRecord[]>([]);
  const [sqliteSupported, setSqliteSupported] = useState(false);

  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [flags, setFlags] = useState<FeatureFlagRecord[]>([]);
  const [sysSettings, setSysSettings] = useState<SystemSettingRecord[]>([]);
  const [sysSearch, setSysSearch] = useState("");
  const [flagsPage, setFlagsPage] = useState(1);
  const [flagsPageSize, setFlagsPageSize] = useState(20);
  const [sysPage, setSysPage] = useState(1);
  const [sysPageSize, setSysPageSize] = useState(20);
  const [revealSupportPhones, setRevealSupportPhones] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaEnforcedByPolicy, setMfaEnforcedByPolicy] = useState(false);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaRotateOpen, setMfaRotateOpen] = useState(false);
  const [mfaRotatePassword, setMfaRotatePassword] = useState("");
  const [mfaRotateCurrentCode, setMfaRotateCurrentCode] = useState("");
  const [mfaRotateNewCode, setMfaRotateNewCode] = useState("");
  const [mfaRotatePayload, setMfaRotatePayload] = useState<{
    qr_svg_data_uri: string;
    totp_secret: string;
    expires_in_seconds: number;
  } | null>(null);
  const [mfaRotateError, setMfaRotateError] = useState<string | null>(null);
  const [mfaRotateBusy, setMfaRotateBusy] = useState(false);

  // TEST Data Registry Status & Safe Purge (Step 7)
  const [testDataStatus, setTestDataStatus] = useState<{
    active: boolean;
    seeded_at?: string;
    counts: Record<string, number>;
  } | null>(null);
  const [testDataBusy, setTestDataBusy] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadedFromServer, setLoadedFromServer] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [partialWarnings, setPartialWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupFormat, setBackupFormat] = useState<"json" | "sqlite">("json");
  const [backupNote, setBackupNote] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [newCannedReply, setNewCannedReply] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  function notify(type: "ok" | "err", text: string, kind?: FeedbackKind, title?: string) {
    setFeedback({ type, text });
    emitActionFeedback({
      kind: kind ?? (type === "ok" ? "save" : "error"),
      title: title ?? (type === "ok" ? "تم تنفيذ الإجراء بنجاح" : "تعذر إتمام الإجراء"),
      message: text,
      priority: "explicit",
    });
  }

  async function loadAll() {
    setLoading(true);
    setLoadError(null);
    setPartialWarnings([]);
    try {
      const cfgRes = await api.getPlatformSystemConfig();
      const [srvRes, bkpRes, sessRes, mfaRes, flagsRes, sysRes, testRes] = await Promise.allSettled([
        api.getServerStatus(),
        api.getSystemBackups(),
        api.getSessions(),
        api.getMfaSettings(),
        api.getFeatureFlags(),
        api.getSystemSettings(),
        api.getTestDataStatus(),
      ]);
      setConfig({
        general: { ...DEFAULT_CONFIG.general, ...cfgRes.general },
        server: { ...DEFAULT_CONFIG.server, ...cfgRes.server },
        mobile_app: { ...DEFAULT_CONFIG.mobile_app, ...cfgRes.mobile_app },
        invoice: { ...DEFAULT_CONFIG.invoice, ...cfgRes.invoice },
        operations: { ...DEFAULT_CONFIG.operations, ...cfgRes.operations },
        backup: { ...DEFAULT_CONFIG.backup, ...cfgRes.backup },
        live_chat: { ...DEFAULT_LIVE_CHAT_CONFIG, ...(cfgRes.live_chat || {}) },
        updated_at: cfgRes.updated_at,
      });
      setLoadedFromServer(true);
      const secErrs: string[] = [];
      if (srvRes.status === "fulfilled") setServerStatus(srvRes.value);
      else secErrs.push("حالة الخادم");
      if (bkpRes.status === "fulfilled") {
        setBackups(bkpRes.value.backups);
        setSqliteSupported(bkpRes.value.sqlite_supported);
        setBackupFormat(bkpRes.value.backup_config.default_format === "sqlite" && bkpRes.value.sqlite_supported ? "sqlite" : "json");
      } else secErrs.push("النسخ الاحتياطية");
      if (sessRes.status === "fulfilled") setSessions(sessRes.value);
      else secErrs.push("الجلسات");
      if (mfaRes.status === "fulfilled") {
        setMfaEnabled(mfaRes.value.mfa_enabled);
        setMfaEnforcedByPolicy(Boolean(mfaRes.value.mfa_enforced_by_policy));
      } else secErrs.push("التحقق الثنائي MFA");
      if (flagsRes.status === "fulfilled") setFlags(flagsRes.value);
      else secErrs.push("أعلام الميزات");
      if (sysRes.status === "fulfilled") setSysSettings(sysRes.value);
      else secErrs.push("الإعدادات المتقدمة");
      if (testRes.status === "fulfilled") setTestDataStatus(testRes.value);
      setPartialWarnings(secErrs);
      setDirty(false);
    } catch (e) {
      setLoadedFromServer(false);
      const msg = e instanceof Error ? e.message : "تعذر تحميل إعدادات المنصة من الخادم.";
      setLoadError(msg);
      setFeedback({ type: "err", text: msg });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function updateSection<K extends keyof Omit<PlatformSystemConfigRecord, "updated_at">>(
    section: K,
    patch: Partial<PlatformSystemConfigRecord[K]>
  ) {
    setConfig((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...patch,
      },
    }));
    setDirty(true);
  }

  async function saveSections(
    sectionsToSave: Partial<PlatformSystemConfigRecord>,
    successMsg = "تم حفظ الإعدادات بنجاح."
  ) {
    if (loading || !loadedFromServer || loadError) {
      notify("err", "لا يمكن حفظ الإعدادات قبل تحميل القيم الحقيقية من الخادم بنجاح.");
      return;
    }
    setSaving(true);
    try {
      const saved = await api.savePlatformSystemConfig({
        ...sectionsToSave,
        ...(config.updated_at ? { expected_updated_at: config.updated_at } : {}),
      });
      setConfig({
        general: { ...DEFAULT_CONFIG.general, ...saved.general },
        server: { ...DEFAULT_CONFIG.server, ...saved.server },
        mobile_app: { ...DEFAULT_CONFIG.mobile_app, ...saved.mobile_app },
        invoice: { ...DEFAULT_CONFIG.invoice, ...saved.invoice },
        operations: { ...DEFAULT_CONFIG.operations, ...saved.operations },
        backup: { ...DEFAULT_CONFIG.backup, ...saved.backup },
        live_chat: { ...DEFAULT_LIVE_CHAT_CONFIG, ...(saved.live_chat || {}) },
        updated_at: saved.updated_at,
      });
      setDirty(false);
      notify("ok", successMsg, "save", "تم حفظ التغييرات بنجاح");
      const [srvRes, sysRes] = await Promise.allSettled([api.getServerStatus(), api.getSystemSettings()]);
      if (srvRes.status === "fulfilled") setServerStatus(srvRes.value);
      if (sysRes.status === "fulfilled") setSysSettings(sysRes.value);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSaving(false);
    }
  }

  function handleSyncAwsDefaults() {
    const cloud = serverStatus?.cloud;
    if (!cloud) {
      notify("err", "بيانات خادم AWS غير محملة حالياً، اضغط تحديث أولاً.");
      return;
    }
    updateSection("server", {
      public_api_url: cloud.active_urls.api,
      websocket_url: cloud.active_urls.websocket,
      admin_panel_url: cloud.active_urls.admin,
      cors_origins_text: cloud.cors_allowed_origins.length > 0
        ? cloud.cors_allowed_origins.join(", ")
        : `${cloud.active_urls.public_site}, ${cloud.active_urls.admin}, ${cloud.active_urls.portal}`,
    });
    notify(
      "ok",
      "تمت مزامنة روابط ونطاقات خادم AWS الحقيقية في الحقول. اضغط «حفظ إعدادات السيرفر» لاعتمادها.",
      "info",
      "تمت مزامنة بيانات AWS"
    );
  }

  async function handleRunConnectionTest() {
    setTestingConn(true);
    try {
      const res = await api.runConnectionTest();
      setConnTest(res);
      const failedChecks = res.checks.filter((c) => c.status === "error");
      const warnChecks = res.checks.filter((c) => c.status === "warn");
      if (res.overall_status === "ok") {
        notify(
          "ok",
          `اكتمل فحص السيرفر والاتصال (${res.checks.length}/${res.checks.length} ناجح): جميع خدمات AWS تعمل بكفاءة.`,
          "save",
          "جميع أنظمة السيرفر سليمة"
        );
      } else if (res.overall_status === "warn") {
        const warnSummary = warnChecks.map((c) => `${c.label_ar}: ${c.detail_ar}`).join(" • ");
        notify(
          "ok",
          warnSummary || "اكتمل الفحص مع بعض الملاحظات التشغيلية.",
          "warn",
          "اكتمل الفحص مع ملاحظات"
        );
      } else {
        const errSummary = failedChecks.map((c) => `${c.label_ar} (${c.detail_ar})`).join(" • ");
        notify(
          "err",
          errSummary || "تم رصد مشكلة تحتاج للمراجعة في فحص الاتصال.",
          "error",
          "تم رصد مشكلة في فحص السيرفر"
        );
      }
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر تنفيذ اختبار الاتصال.");
    } finally {
      setTestingConn(false);
    }
  }

  async function handleCreateBackup() {
    setCreatingBackup(true);
    try {
      const res = await api.createSystemBackup({
        format: backupFormat,
        note: backupNote.trim() || undefined,
      });
      setBackupNote("");
      const [bkpList, srvRes] = await Promise.allSettled([api.getSystemBackups(), api.getServerStatus()]);
      if (bkpList.status === "fulfilled") setBackups(bkpList.value.backups);
      if (srvRes.status === "fulfilled") setServerStatus(srvRes.value);
      notify(
        "ok",
        `تم إنشاء النسخة الاحتياطية (${res.backup.filename}) بنجاح.${res.pruned_count > 0 ? ` وتم تنظيف ${res.pruned_count} نسخة قديمة حسب سياسة الاحتفاظ.` : ""}`,
        "save",
        "تم إنشاء النسخة الاحتياطية"
      );
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر إنشاء النسخة الاحتياطية.");
    } finally {
      setCreatingBackup(false);
    }
  }

  async function handleDownloadBackup(filename: string) {
    try {
      await api.downloadSystemBackup(filename);
      notify("ok", `بدأ تنزيل الملف ${filename}.`);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر تنزيل النسخة الاحتياطية.");
    }
  }

  async function handleDeleteBackup(filename: string) {
    if (!window.confirm(`هل أنت متأكد من حذف النسخة الاحتياطية (${filename})؟`)) return;
    try {
      await api.deleteSystemBackup(filename);
      const [bkpList, srvRes] = await Promise.allSettled([api.getSystemBackups(), api.getServerStatus()]);
      if (bkpList.status === "fulfilled") setBackups(bkpList.value.backups);
      if (srvRes.status === "fulfilled") setServerStatus(srvRes.value);
      notify("ok", `تم حذف النسخة ${filename}.`, "delete", "تم حذف النسخة الاحتياطية");
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر حذف النسخة الاحتياطية.");
    }
  }

  async function handleUploadLogo(file: File | null) {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const res = await api.uploadInvoiceLogo(file);
      updateSection("invoice", { logo_url: res.logo_url });
      notify("ok", "تم رفع شعار الفاتورة وتحديثه بنجاح.");
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر رفع الشعار.");
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  }

  async function handleToggleMfa() {
    if (mfaEnabled && mfaEnforcedByPolicy) {
      notify("err", "المصادقة الثنائية إلزامية على خادم الإنتاج ولا يمكن تعطيلها. يمكنك تدويرها بأمان.");
      return;
    }
    setMfaLoading(true);
    try {
      const updated = await api.setMfaEnabled(!mfaEnabled);
      setMfaEnabled(updated.mfa_enabled);
      setMfaEnforcedByPolicy(Boolean(updated.mfa_enforced_by_policy));
      notify("ok", updated.mfa_enabled ? "تم تفعيل المصادقة الثنائية." : "تم إيقاف المصادقة الثنائية.");
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر تحديث حالة المصادقة الثنائية.");
    } finally {
      setMfaLoading(false);
    }
  }

  function openMfaRotateModal() {
    setMfaRotatePassword("");
    setMfaRotateCurrentCode("");
    setMfaRotateNewCode("");
    setMfaRotatePayload(null);
    setMfaRotateError(null);
    setMfaRotateOpen(true);
  }

  function closeMfaRotateModal() {
    setMfaRotateOpen(false);
    setMfaRotatePassword("");
    setMfaRotateCurrentCode("");
    setMfaRotateNewCode("");
    setMfaRotatePayload(null);
    setMfaRotateError(null);
  }

  async function handleStartMfaRotation() {
    setMfaRotateError(null);
    if (!mfaRotatePassword.trim()) {
      setMfaRotateError("يرجى إدخال كلمة المرور الحالية أولاً.");
      return;
    }
    if (mfaEnabled && mfaRotateCurrentCode.trim().length < 6) {
      setMfaRotateError("يرجى إدخال رمز المصادقة الثنائية الحالي (6 أرقام).");
      return;
    }
    setMfaRotateBusy(true);
    try {
      const res = await api.startMfaRotation(mfaRotatePassword, mfaRotateCurrentCode.trim());
      setMfaRotatePayload({
        qr_svg_data_uri: res.qr_svg_data_uri,
        totp_secret: res.totp_secret,
        expires_in_seconds: res.expires_in_seconds,
      });
      setMfaRotatePassword("");
      setMfaRotateCurrentCode("");
    } catch (e) {
      setMfaRotateError(e instanceof Error ? e.message : "تعذر التحقق من البيانات.");
    } finally {
      setMfaRotateBusy(false);
    }
  }

  async function handleConfirmMfaRotation() {
    setMfaRotateError(null);
    if (mfaRotateNewCode.trim().length < 6) {
      setMfaRotateError("يرجى إدخال الرمز الجديد المكون من 6 أرقام من تطبيق المصادقة.");
      return;
    }
    setMfaRotateBusy(true);
    try {
      const res = await api.confirmMfaRotation(mfaRotateNewCode.trim());
      setMfaEnabled(res.mfa_enabled);
      setMfaEnforcedByPolicy(Boolean(res.mfa_enforced_by_policy));
      closeMfaRotateModal();
      notify(
        "ok",
        "تم تدوير وتأكيد المصادقة الثنائية (MFA) بنجاح، وتم إخفاء السر نهائياً.",
        "save",
        "تم تدوير المصادقة الثنائية"
      );
    } catch (e) {
      setMfaRotateError(e instanceof Error ? e.message : "رمز التحقق الجديد غير صحيح.");
    } finally {
      setMfaRotateBusy(false);
    }
  }

  async function handleToggleFlag(flag: FeatureFlagRecord) {
    try {
      const updated = await api.toggleFeatureFlag(flag.id, !flag.is_enabled);
      setFlags((prev) => prev.map((x) => (x.id === flag.id ? updated : x)));
      notify("ok", `تم ${updated.is_enabled ? "تفعيل" : "تعطيل"} المفتاح (${updated.key}).`);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "لا يمكن تعديل هذا المفتاح.");
    }
  }

  async function revokeSession(id: string) {
    try {
      await api.revokeSession(id);
      const sessRes = await api.getSessions();
      setSessions(sessRes);
      notify("ok", "تم إنهاء الجلسة بنجاح.");
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "تعذر إنهاء الجلسة.");
    }
  }

  function handlePrintSampleInvoice() {
    const inv = config.invoice;
    const gen = config.general;
    const subtotal = 22000;
    const deliveryFee = config.operations.default_delivery_fee_iqd || 3000;
    const taxAmount = Math.round((subtotal * (inv.tax_rate_percent || 0)) / 100);
    const total = subtotal + deliveryFee + taxAmount;
    const currency = gen.currency_symbol || "د.ع";
    const widthCss =
      inv.paper_size === "A4" ? "190mm" : inv.paper_size === "THERMAL_80MM" ? "76mm" : "54mm";

    const win = window.open("", "_blank", "width=720,height=840");
    if (!win) return;
    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>معاينة الفاتورة - ${escapeHtml(inv.company_title_ar)}</title>
<style>
  body { font-family: Tahoma, Arial, sans-serif; margin: 16px auto; width: ${widthCss}; color: #0F172A; font-size: ${inv.paper_size === "THERMAL_58MM" ? "11px" : "13px"}; }
  .head { border-top: 5px solid ${escapeHtml(inv.accent_color)}; padding-top: 10px; text-align: center; }
  .sep { border-top: 1px dashed #94A3B8; margin: 9px 0; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 4px 2px; border-bottom: 1px solid #E2E8F0; text-align: start; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; }
  .tot { font-weight: 800; font-size: 1.12em; padding: 6px; background: #F8FAFC; border-inline-start: 4px solid ${escapeHtml(inv.accent_color)}; }
  @media print { button { display: none; } }
</style>
</head>
<body>
  <div class="head">
    ${inv.show_logo && inv.logo_url ? `<img src="${escapeHtml(inv.logo_url)}" style="max-height:48px;margin-bottom:6px;" />` : ""}
    <div style="font-weight:800;font-size:1.15em;">${escapeHtml(inv.company_title_ar)}</div>
    <div style="color:#475569;font-size:0.9em;">${escapeHtml(inv.company_title_en)}</div>
    <div style="margin-top:4px;font-size:0.9em;">${escapeHtml(inv.header_note_ar)}</div>
  </div>
  <div class="sep"></div>
  <div class="row"><span>رقم الفاتورة:</span><strong>${escapeHtml(inv.invoice_prefix)}2026-0148</strong></div>
  <div class="row"><span>التاريخ:</span><span>${new Date().toLocaleString("ar-IQ")}</span></div>
  ${inv.show_tax_number && gen.tax_number ? `<div class="row"><span>الرقم الضريبي:</span><span>${escapeHtml(gen.tax_number)}</span></div>` : ""}
  ${inv.show_store_info ? `<div class="row"><span>المتجر:</span><span>مطعم النخيل - المنصور</span></div>` : ""}
  ${inv.show_customer_address ? `<div class="row"><span>العميل:</span><span>أحمد علي — بغداد، الكرادة</span></div>` : ""}
  ${inv.show_rider_info ? `<div class="row"><span>المندوب:</span><span>حسين كريم (دراجة 4412)</span></div>` : ""}
  ${inv.show_payment_method ? `<div class="row"><span>طريقة الدفع:</span><span>نقداً عند الاستلام (COD)</span></div>` : ""}
  <div class="sep"></div>
  <table>
    <thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th></tr></thead>
    <tbody>
      <tr><td>وجبة شاورما دجاج عربي</td><td>2</td><td>14,000 ${escapeHtml(currency)}</td></tr>
      <tr><td>بيبسي عائلي + مقبلات</td><td>1</td><td>8,000 ${escapeHtml(currency)}</td></tr>
    </tbody>
  </table>
  <div class="sep"></div>
  <div class="row"><span>مجموع الطلب:</span><span>${subtotal.toLocaleString("en-US")} ${escapeHtml(currency)}</span></div>
  ${inv.show_delivery_breakdown ? `<div class="row"><span>أجرة التوصيل:</span><span>${deliveryFee.toLocaleString("en-US")} ${escapeHtml(currency)}</span></div>` : ""}
  ${inv.tax_rate_percent > 0 ? `<div class="row"><span>الضريبة (${inv.tax_rate_percent}%):</span><span>${taxAmount.toLocaleString("en-US")} ${escapeHtml(currency)}</span></div>` : ""}
  <div class="row tot"><span>الإجمالي النهائي:</span><span>${total.toLocaleString("en-US")} ${escapeHtml(currency)}</span></div>
  <div class="sep"></div>
  <div style="text-align:center;color:#475569;font-size:0.9em;">${escapeHtml(inv.footer_note_ar)}</div>
  <div style="text-align:center;color:#64748B;font-size:0.8em;margin-top:4px;">${escapeHtml(inv.terms_note_ar)}</div>
  <div style="text-align:center;margin-top:12px;"><button onclick="window.print()">طباعة الآن</button></div>
</body>
</html>`);
    win.document.close();
  }

  const enabledFlagsCount = useMemo(() => flags.filter((f) => f.is_enabled).length, [flags]);
  const activeSessionsCount = useMemo(() => sessions.filter((s) => s.is_valid).length, [sessions]);
  const filteredSysSettings = useMemo(() => {
    const q = sysSearch.trim().toLowerCase();
    if (!q) return sysSettings;
    return sysSettings.filter(
      (s) =>
        s.key.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q)
    );
  }, [sysSettings, sysSearch]);

  // Sample live preview totals
  const sampleSubtotal = 22000;
  const sampleDelivery = config.operations.default_delivery_fee_iqd || 3000;
  const sampleTax = Math.round((sampleSubtotal * (config.invoice.tax_rate_percent || 0)) / 100);
  const sampleTotal = sampleSubtotal + sampleDelivery + sampleTax;
  const sampleCurrency = config.general.currency_symbol || "د.ع";

  const liveChatCfg: PlatformLiveChatConfig = config.live_chat ?? DEFAULT_LIVE_CHAT_CONFIG;

  function updateLiveChat(patch: Partial<PlatformLiveChatConfig>) {
    setConfig((prev) => ({
      ...prev,
      live_chat: {
        ...(prev.live_chat ?? DEFAULT_LIVE_CHAT_CONFIG),
        ...patch,
      },
    }));
    setDirty(true);
  }

  const tabs: Array<{ key: SettingsTabKey; label: string; icon: JSX.Element }> = [
    { key: "general", label: "إعدادات عامة", icon: <Settings size={16} /> },
    { key: "server", label: "السيرفر والاتصال", icon: <Server size={16} /> },
    { key: "invoice", label: "تخصيص الفواتير", icon: <FileText size={16} /> },
    { key: "backup", label: "النسخ الاحتياطي", icon: <Database size={16} /> },
    { key: "operations", label: "التشغيل والتوصيل", icon: <Truck size={16} /> },
    { key: "live_chat", label: "إعدادات الدردشة", icon: <MessageCircle size={16} /> },
    { key: "security", label: "الأمان والجلسات", icon: <Shield size={16} /> },
    { key: "flags", label: "الميزات والسجل", icon: <Sliders size={16} /> },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Executive Header */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <Settings size={21} color="#FFC700" />
              <span>الإعدادات العامة ومركز تحكم النظام</span>
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--text-secondary)" }}>
              إدارة شاملة لهوية المنصة، السيرفر والاتصال، تصميم الفواتير، النسخ الاحتياطي، وقواعد التشغيل.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            {config.updated_at && (
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                آخر تحديث:{" "}
                <span dir="ltr" style={{ unicodeBidi: "isolate", fontWeight: 700 }}>
                  {new Date(config.updated_at).toLocaleString("en-GB", {
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </span>
            )}
            <button className="btn btn-ghost" disabled={loading} onClick={() => void loadAll()}>
              <RefreshCw size={15} />
              تحديث
            </button>
            <button
              className="btn btn-yellow"
              disabled={saving || loading}
              onClick={() =>
                void saveSections(
                  {
                    general: config.general,
                    server: config.server,
                    invoice: config.invoice,
                    operations: config.operations,
                    backup: config.backup,
                    live_chat: liveChatCfg,
                  },
                  "تم حفظ جميع إعدادات المنصة وتطبيقها بنجاح."
                )
              }
            >
              <Save size={15} />
              {saving ? "جارٍ الحفظ..." : dirty ? "حفظ التغييرات *" : "حفظ الكل"}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: 600,
              background:
                feedback.type === "ok" ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.16)",
              border: `1px solid ${feedback.type === "ok" ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.45)"}`,
              color: feedback.type === "ok" ? "#10B981" : "#F87171",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              style={{
                background: "transparent",
                border: "none",
                color: "inherit",
                cursor: "pointer",
                fontWeight: 800,
              }}
            >
              ×
            </button>
          </div>
        )}

        {partialWarnings.length > 0 && (
          <div
            style={{
              padding: "9px 14px",
              borderRadius: "10px",
              fontSize: "12.5px",
              background: "rgba(245, 158, 11, 0.12)",
              border: "1px solid rgba(245, 158, 11, 0.35)",
              color: "#F59E0B",
              marginTop: "6px",
            }}
          >
            ملاحظة: بعض الأقسام الثانوية غير متاحة لصلاحيات حسابك أو تعذر تحميلها مؤقتاً ({partialWarnings.join("، ")})، ويمكنك متابعة الحفظ في باقي التبويبات بشكل طبيعي.
          </div>
        )}
      </section>

      {/* Top KPI Cards — Clean Operational Arabic Summary */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">حالة النظام والبيانات</span>
            <Activity size={18} color="#10B981" />
          </div>
          <div className="kpi-value" style={{ color: "#10B981" }}>
            {serverStatus ? "متصل ومستقر" : "—"}
          </div>
          <div className="kpi-sub">
            {serverStatus
              ? "الخادم وقاعدة البيانات يعملان بصورة طبيعية"
              : "جارٍ فحص حالة النظام..."}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">النسخ الاحتياطي</span>
            <Database size={18} color="#FFC700" />
          </div>
          <div className="kpi-value" style={{ color: "#FFC700" }}>
            {loading && !loadedFromServer ? "..." : `${backups.length} نسخة`}
          </div>
          <div className="kpi-sub">
            {loading && !loadedFromServer
              ? "جارٍ فحص النسخ الاحتياطية..."
              : serverStatus?.storage.last_backup_at
                ? `آخر نسخة: ${new Date(serverStatus.storage.last_backup_at).toLocaleDateString("ar-IQ")} • مشفّر وآمن`
                : "لا توجد نسخ محفوظة بعد"}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">الأمان والميزات</span>
            <ShieldCheck size={18} color={mfaEnabled ? "#10B981" : "#94A3B8"} />
          </div>
          <div className="kpi-value">
            {loading && !loadedFromServer
              ? "..."
              : flags.length === 0
                ? (mfaEnabled ? "محمي" : "مراقب")
                : `${enabledFlagsCount} / ${flags.length}`}
          </div>
          <div className="kpi-sub">
            {loading && !loadedFromServer
              ? "جارٍ التحقق من حالة الأمان..."
              : `MFA: ${mfaEnabled ? "مفعّلة ومحمية" : "غير مفعّلة"} • ${activeSessionsCount} جلسة نشطة`}
          </div>
        </div>
      </div>

      {/* 8-Tab Navigation */}
      <nav className="settings-tabs-bar" aria-label="تبويبات الإعدادات العامة">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`settings-tab-pill ${activeTab === t.key ? "active" : ""}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {/* Guard against rendering default values as real settings during load/error */}
      {loading && !loadedFromServer ? (
        <section className="panel-card" style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
          جارٍ تحميل الإعدادات الحقيقية من الخادم...
        </section>
      ) : loadError || !loadedFromServer ? (
        <section className="panel-card" style={{ padding: "32px", textAlign: "center" }} role="alert">
          <h3 style={{ margin: "0 0 8px", color: "#EF4444" }}>تعذر تحميل إعدادات المنصة من الخادم</h3>
          <p style={{ margin: "0 0 16px", color: "var(--text-secondary)", fontSize: "13.5px" }}>
            {loadError || "تم إيقاف عرض وحفظ الإعدادات مؤقتاً لمنع الكتابة فوق إعدادات الخادم بقيم افتراضية."}
          </p>
          <button type="button" className="btn btn-yellow" onClick={() => void loadAll()}>
            إعادة المحاولة
          </button>
        </section>
      ) : (
        <>
      {/* ==================== TAB 1: GENERAL SETTINGS ==================== */}
      {activeTab === "general" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <RegionsManagementPanel
            onToast={(kind, text) => notify(kind === "success" ? "ok" : "err", text)}
          />
          <section className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <Globe size={18} color="#FFC700" />
                <span>الهوية التجارية، الترخيص والبيئة المحلية</span>
              </h3>
              <button
                className="btn btn-yellow"
                disabled={saving}
                onClick={() => void saveSections({ general: config.general }, "تم حفظ الإعدادات العامة بنجاح.")}
              >
                <Save size={15} />
                حفظ الإعدادات العامة
              </button>
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>اسم المنصة (عربي)</label>
                <input
                  className="form-control"
                  value={config.general.platform_name_ar}
                  onChange={(e) => updateSection("general", { platform_name_ar: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>اسم المنصة (إنجليزي)</label>
                <input
                  className="form-control"
                  value={config.general.platform_name_en}
                  onChange={(e) => updateSection("general", { platform_name_en: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>الاسم القانوني للشركة</label>
                <input
                  className="form-control"
                  value={config.general.company_legal_name}
                  onChange={(e) => updateSection("general", { company_legal_name: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>رقم السجل / الإجازة التجارية</label>
                <input
                  className="form-control"
                  placeholder="مثال: IQ-BAG-2026-991"
                  value={config.general.commercial_reg_no}
                  onChange={(e) => updateSection("general", { commercial_reg_no: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>الرقم الضريبي</label>
                <input
                  className="form-control"
                  placeholder="اختياري — يظهر في الفواتير"
                  value={config.general.tax_number}
                  onChange={(e) => updateSection("general", { tax_number: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>المدينة الرئيسية</label>
                <input
                  className="form-control"
                  value={config.general.default_city}
                  onChange={(e) => updateSection("general", { default_city: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>العملة الافتراضية ({data.platform_health.currency})</label>
                <select
                  className="form-control"
                  value={config.general.default_currency}
                  onChange={(e) => updateSection("general", { default_currency: e.target.value })}
                >
                  <option value="IQD">الدينار العراقي (IQD)</option>
                  <option value="USD">الدولار الأمريكي (USD)</option>
                </select>
              </div>
              <div className="settings-field">
                <label>رمز العملة المعروض</label>
                <input
                  className="form-control"
                  value={config.general.currency_symbol}
                  onChange={(e) => updateSection("general", { currency_symbol: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>المنطقة الزمنية ({data.platform_health.timezone})</label>
                <select
                  className="form-control"
                  value={config.general.timezone}
                  onChange={(e) => updateSection("general", { timezone: e.target.value })}
                >
                  <option value="Asia/Baghdad">توقيت بغداد (Asia/Baghdad)</option>
                  <option value="UTC">التوقيت العالمي (UTC)</option>
                  <option value="Asia/Riyadh">توقيت الرياض (Asia/Riyadh)</option>
                </select>
              </div>
              <div className="settings-field">
                <label>اللغة الافتراضية للتطبيقات</label>
                <select
                  className="form-control"
                  value={config.general.default_language}
                  onChange={(e) => updateSection("general", { default_language: e.target.value })}
                >
                  <option value="ar">العربية (RTL)</option>
                  <option value="en">English (LTR)</option>
                </select>
              </div>
              <div className="settings-field">
                <label>مفتاح الدولة</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.general.country_code}
                  onChange={(e) => updateSection("general", { country_code: e.target.value })}
                />
              </div>
            </div>
          </section>

          <section className="panel-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <h3 style={{ margin: 0, fontSize: "15.5px" }}>بيانات التواصل الرسمية وتفضيلات لوحة الإدارة</h3>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 11px", fontSize: "12px" }}
                onClick={() => setRevealSupportPhones((v) => !v)}
              >
                {revealSupportPhones ? "إخفاء أرقام التواصل" : "كشف وتعديل أرقام التواصل"}
              </button>
            </div>
            <div className="settings-form-grid">
              <div className="settings-field">
                <label>هاتف الدعم الموحد</label>
                {revealSupportPhones ? (
                  <input
                    className="form-control"
                    style={{ direction: "ltr", textAlign: "end" }}
                    value={config.general.support_phone}
                    onChange={(e) => updateSection("general", { support_phone: e.target.value })}
                  />
                ) : (
                  <input
                    className="form-control"
                    dir="ltr"
                    readOnly
                    style={{ opacity: 0.8, textAlign: "left" }}
                    value={
                      config.general.support_phone.length > 6
                        ? `${config.general.support_phone.slice(0, 5)}•••••${config.general.support_phone.slice(-3)}`
                        : "••••"
                    }
                  />
                )}
              </div>
              <div className="settings-field">
                <label>رقم واتساب الرسمي</label>
                {revealSupportPhones ? (
                  <input
                    className="form-control"
                    style={{ direction: "ltr", textAlign: "end" }}
                    value={config.general.support_whatsapp}
                    onChange={(e) => updateSection("general", { support_whatsapp: e.target.value })}
                  />
                ) : (
                  <input
                    className="form-control"
                    dir="ltr"
                    readOnly
                    style={{ opacity: 0.8, textAlign: "left" }}
                    value={
                      config.general.support_whatsapp.length > 6
                        ? `${config.general.support_whatsapp.slice(0, 5)}•••••${config.general.support_whatsapp.slice(-3)}`
                        : "••••"
                    }
                  />
                )}
              </div>
              <div className="settings-field">
                <label>البريد الإلكتروني الرسمي</label>
                {revealSupportPhones ? (
                  <input
                    className="form-control"
                    style={{ direction: "ltr", textAlign: "end" }}
                    value={config.general.support_email}
                    onChange={(e) => updateSection("general", { support_email: e.target.value })}
                  />
                ) : (
                  <input
                    className="form-control"
                    dir="ltr"
                    readOnly
                    style={{ opacity: 0.8, textAlign: "left" }}
                    value={
                      config.general.support_email.includes("@")
                        ? `${config.general.support_email.slice(0, 2)}•••@${config.general.support_email.split("@")[1]}`
                        : "••••"
                    }
                  />
                )}
              </div>
              <div className="settings-field">
                <label>عنوان المقر الرئيسي</label>
                <input
                  className="form-control"
                  value={config.general.hq_address_ar}
                  onChange={(e) => updateSection("general", { hq_address_ar: e.target.value })}
                />
              </div>
              <div className="settings-field" style={{ gridColumn: "1 / -1" }}>
                <label>ساعات العمل المعتمدة</label>
                <input
                  className="form-control"
                  value={config.general.working_hours_ar}
                  onChange={(e) => updateSection("general", { working_hours_ar: e.target.value })}
                />
              </div>
            </div>

            <div className="settings-toggle-grid" style={{ marginTop: "6px" }}>
                <div className="settings-toggle-card">
                <div>
                  <strong style={{ fontSize: "13.5px" }}>مظهر لوحة الإدارة (محفوظ تلقائياً)</strong>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    الافتراضي: الفاتح • النشط الآن: {theme === "dark" ? "الوضع الداكن" : "الوضع الفاتح"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    type="button"
                    className={`btn ${theme === "light" ? "btn-yellow" : "btn-ghost"}`}
                    onClick={() => {
                      if (theme !== "light") onToggleTheme();
                    }}
                  >
                    الوضع الفاتح
                  </button>
                  <button
                    type="button"
                    className={`btn ${theme === "dark" ? "btn-yellow" : "btn-ghost"}`}
                    onClick={() => {
                      if (theme !== "dark") onToggleTheme();
                    }}
                  >
                    الوضع الداكن
                  </button>
                </div>
              </div>
              <div className="settings-toggle-card">
                <div>
                  <strong style={{ fontSize: "13.5px" }}>لغة واتجاه لوحة التحكم</strong>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    الحالي: {lang === "ar" ? "العربية (RTL)" : "English (LTR)"}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost" onClick={onToggleLang}>
                  {lang === "ar" ? "English (LTR)" : "العربية (RTL)"}
                </button>
              </div>
            </div>
          </section>

          {/* TEST Data Status & Safe One-Click Purge Card (Step 7) */}
          <section
            className="panel-card"
            style={{
              border: testDataStatus?.active
                ? "1.5px solid rgba(245, 158, 11, 0.55)"
                : "1px solid var(--border-subtle)",
            }}
          >
            <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 className="panel-title">
                  <Database size={18} color="#FFC700" />
                  <span>البيانات الافتراضية التجريبية (TEST / تجريبي)</span>
                </h3>
                <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                  {testDataStatus?.active
                    ? "توجد بيانات تجريبية موسومة بـ TEST لفحص الجداول والصلاحيات ومركز الدردشة دون لمس أي بيانات حقيقية."
                    : "لا توجد بيانات تجريبية نشطة حالياً. يمكنك زرع بيانات TEST للفحص ثم حذفها بأمان دفعة واحدة قبل الإطلاق."}
                </div>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={testDataBusy}
                  onClick={async () => {
                    setTestDataBusy(true);
                    try {
                      const res = await api.seedTestData();
                      setTestDataStatus(res);
                      notify("ok", "تم إنشاء بيانات TEST التجريبية (عملاء، مندوبون، مطاعم، طلبات، ومحادثات الدردشة) بنجاح.", "create", "تم زرع بيانات TEST");
                    } catch (e) {
                      notify("err", e instanceof Error ? e.message : "تعذر إنشاء البيانات التجريبية.");
                    } finally {
                      setTestDataBusy(false);
                    }
                  }}
                >
                  <Plus size={14} />
                  {testDataBusy ? "جارٍ التنفيذ..." : "زرع بيانات TEST للفحص"}
                </button>
                <button
                  type="button"
                  disabled={testDataBusy || !testDataStatus?.active}
                  aria-label="حذف كل البيانات التجريبية (TEST)"
                  style={{
                    minHeight: "44px",
                    padding: "0 16px",
                    borderRadius: "12px",
                    background: testDataStatus?.active ? "#DC2626" : "#94A3B8",
                    color: "#FFFFFF",
                    border: "1.5px solid #B91C1C",
                    fontWeight: 800,
                    fontSize: "13px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "7px",
                    cursor: testDataBusy || !testDataStatus?.active ? "not-allowed" : "pointer",
                    opacity: testDataBusy || !testDataStatus?.active ? 0.6 : 1,
                    boxShadow: testDataStatus?.active ? "0 6px 16px rgba(220, 38, 38, 0.28)" : "none",
                  }}
                  onClick={async () => {
                    const c = testDataStatus?.counts;
                    const summaryText = c
                      ? `\n\nالسجلات التي ستُحذف:\n• عملاء TEST: ${c.customers}\n• مندوبون TEST: ${c.riders}\n• مطاعم TEST: ${c.merchants}\n• طلبات TEST: ${c.orders}\n• موظفون TEST: ${c.staff}\n• محادثات TEST: ${c.chat_threads}`
                      : "";
                    if (!window.confirm(`تأكيد صريح: هل تريد حذف جميع البيانات التجريبية (TEST) فقط دفعة واحدة؟ لن يتم المساس بأي بيانات حقيقية أو بحساب المالك.${summaryText}`)) {
                      return;
                    }
                    setTestDataBusy(true);
                    try {
                      await api.purgeTestData();
                      const fresh = await api.getTestDataStatus();
                      setTestDataStatus(fresh);
                      notify("ok", "تم حذف جميع البيانات التجريبية (TEST) بأمان تام دون المساس بالبيانات الحقيقية.", "delete", "تم تنظيف بيانات TEST");
                    } catch (e) {
                      notify("err", e instanceof Error ? e.message : "تعذر حذف البيانات التجريبية.");
                    } finally {
                      setTestDataBusy(false);
                    }
                  }}
                >
                  <Trash2 size={15} color="#FFFFFF" />
                  <span>حذف كل البيانات التجريبية (TEST)</span>
                </button>
              </div>
            </div>
            {testDataStatus?.active && testDataStatus.counts && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {[
                  ["عملاء TEST", testDataStatus.counts.customers],
                  ["مندوبون TEST", testDataStatus.counts.riders],
                  ["مطاعم TEST", testDataStatus.counts.merchants],
                  ["طلبات TEST", testDataStatus.counts.orders],
                  ["موظفون TEST", testDataStatus.counts.staff],
                  ["محادثات دردشة TEST", testDataStatus.counts.chat_threads],
                ].map(([lbl, val]) => (
                  <span key={String(lbl)} className="status-badge badge-amber">
                    {lbl}: <strong dir="ltr" style={{ marginInlineStart: "4px" }}>{Number(val || 0)}</strong>
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: SERVER & CONNECTIVITY ==================== */}
      {activeTab === "server" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">
                <Server size={18} color="#FFC700" />
                <span>صحة السيرفر وموارد النظام المباشرة</span>
              </h3>
              <button
                type="button"
                className="btn btn-yellow"
                disabled={testingConn}
                onClick={() => void handleRunConnectionTest()}
              >
                <Wifi size={15} />
                {testingConn ? "جارٍ الفحص..." : "اختبار الاتصال والتكامل الآن"}
              </button>
            </div>

            {serverStatus && (
              <>
                {/* AWS Production Infrastructure Banner */}
                {serverStatus.cloud && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(13, 27, 62, 0.96) 0%, rgba(20, 44, 98, 0.92) 100%)",
                      border: "1px solid rgba(255, 199, 0, 0.35)",
                      borderRadius: "16px",
                      padding: "16px 18px",
                      color: "#FFFFFF",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: "999px",
                              background: "#FFC700",
                              color: "#0D1B3E",
                              fontSize: "11.5px",
                              fontWeight: 900,
                            }}
                          >
                            بيئة الإنتاج السحابية
                          </span>
                          <strong style={{ fontSize: "15.5px" }}>خادم منصة جيبلي التشغيلي</strong>
                        </div>
                        <div style={{ fontSize: "12.5px", color: "#CBD5E1", marginTop: "4px" }}>
                          حالة الاستضافة: <strong style={{ color: "#6EE7B7" }}>متصل وآمن</strong>
                          {" • "}التوقيت: <strong>بغداد (العراق)</strong>
                          {" • "}الوضع: <strong>إنتاجي محمي</strong>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        <span className={`status-badge ${serverStatus.cloud.https_enforced ? "badge-green" : "badge-amber"}`}>
                          {serverStatus.cloud.https_enforced ? "HTTPS / HSTS مفعّل" : "HTTP محلي"}
                        </span>
                        <span className={`status-badge ${serverStatus.cloud.mfa_required ? "badge-green" : "badge-amber"}`}>
                          {serverStatus.cloud.mfa_required ? "Admin MFA إلزامي" : "MFA اختياري"}
                        </span>
                      </div>
                    </div>

                    {isOwner && (
                    <details style={{ marginTop: "6px" }}>
                      <summary style={{ cursor: "pointer", fontSize: "12px", fontWeight: 700, color: "#FFC700" }}>
                        عرض روابط الخدمات والمقاييس التقنية (للمالك فقط)
                      </summary>
                      <div
                        style={{
                          marginTop: "10px",
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                          gap: "8px",
                          fontSize: "12px",
                        }}
                      >
                        {[
                          ["الصفحة الرئيسية", serverStatus.cloud.active_urls.public_site],
                          ["واجهة الخدمة", serverStatus.cloud.active_urls.api],
                          ["لوحة الإدارة", serverStatus.cloud.active_urls.admin],
                          ["بوابة المطاعم", serverStatus.cloud.active_urls.portal],
                        ].map(([lbl, url]) => (
                          <div
                            key={lbl}
                            style={{
                              background: "rgba(255, 255, 255, 0.07)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                              borderRadius: "10px",
                              padding: "8px 11px",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <span style={{ color: "#94A3B8" }}>{lbl}:</span>
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#FFC700", fontWeight: 700, direction: "ltr", textDecoration: "none" }}
                            >
                              {url.replace(/^https?:\/\//, "")}
                            </a>
                          </div>
                        ))}
                      </div>
                    </details>
                    )}
                  </div>
                )}

                {isOwner && (
                <details style={{ background: "var(--bg-card-elevated)", border: "1px solid var(--border-subtle)", borderRadius: "12px", padding: "12px 14px" }}>
                  <summary style={{ cursor: "pointer", fontWeight: 800, fontSize: "13px", color: "var(--text-primary)" }}>
                    عرض تفاصيل الموارد والبيئة التقنية (للمالك فقط)
                  </summary>
                  <div className="settings-form-grid" style={{ marginTop: "12px" }}>
                  <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>بيئة التشغيل والنظام</div>
                    <strong style={{ fontSize: "15px" }}>
                      Python {serverStatus.runtime.python_version} • Django {serverStatus.runtime.django_version}
                    </strong>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      {serverStatus.runtime.os_platform} • {serverStatus.runtime.hostname} ({serverStatus.runtime.app_env})
                    </div>
                  </div>
                  <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>محرك قاعدة البيانات</div>
                    <strong style={{ fontSize: "15px", color: "#10B981" }}>
                      {serverStatus.database.vendor.toUpperCase()} • {serverStatus.database.latency_ms} ms
                    </strong>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      حجم القاعدة: {formatBytes(serverStatus.database.size_bytes)} • الجلسات النشطة: {serverStatus.counts.active_sessions}
                    </div>
                  </div>
                  {serverStatus.cache && (
                    <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>خدمة التخزين المؤقت (Cache / Redis)</div>
                      <strong
                        style={{
                          fontSize: "15px",
                          color: serverStatus.cache.status === "ok" ? "#10B981" : "#F59E0B",
                        }}
                      >
                        {serverStatus.cache.backend.toUpperCase()} • {serverStatus.cache.latency_ms} ms
                      </strong>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                        {serverStatus.cache.detail_ar}
                      </div>
                    </div>
                  )}
                  {serverStatus.scheduler && (
                    <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>مجدول المهام والنسخ التلقائي (Celery Beat)</div>
                      <strong
                        style={{
                          fontSize: "15px",
                          color: serverStatus.scheduler.status === "ok" ? "#10B981" : "#F59E0B",
                        }}
                      >
                        {serverStatus.scheduler.status === "ok" ? "نشط ويعمل" : "بانتظار النبضة"}
                      </strong>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                        {serverStatus.scheduler.detail_ar}
                      </div>
                    </div>
                  )}
                  {serverStatus.memory && (
                    <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", display: "flex", justifyContent: "space-between" }}>
                        <span>ذاكرة الخادم (RAM / Swap)</span>
                        <strong>{serverStatus.memory.mem_used_percent}%</strong>
                      </div>
                      <div className="server-meter-bar" style={{ margin: "8px 0" }}>
                        <div
                          className="server-meter-fill"
                          style={{ width: `${Math.min(100, serverStatus.memory.mem_used_percent)}%` }}
                        />
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        مستخدم {serverStatus.memory.mem_used_mb} MB من {serverStatus.memory.mem_total_mb} MB • Swap: {serverStatus.memory.swap_used_mb}/{serverStatus.memory.swap_total_mb} MB
                      </div>
                    </div>
                  )}
                  <div style={{ background: "var(--bg-card-elevated)", padding: "13px", borderRadius: "12px" }}>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", display: "flex", justifyContent: "space-between" }}>
                      <span>مساحة القرص الصلب</span>
                      <strong>{serverStatus.storage.disk_used_percent}%</strong>
                    </div>
                    <div className="server-meter-bar" style={{ margin: "8px 0" }}>
                      <div
                        className="server-meter-fill"
                        style={{ width: `${Math.min(100, serverStatus.storage.disk_used_percent)}%` }}
                      />
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      متاح {serverStatus.storage.disk_free_gb} GB من {serverStatus.storage.disk_total_gb} GB • الوسائط: {formatBytes(serverStatus.storage.media_size_bytes)}
                    </div>
                  </div>
                </div>
                </details>
                )}

                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                  {[
                    ["المستخدمون", serverStatus.counts.users],
                    ["الطلبات", serverStatus.counts.orders],
                    ["المتاجر", serverStatus.counts.stores],
                    ["المندوبون", serverStatus.counts.riders],
                    ["المحافظ", serverStatus.counts.wallets],
                    ["سجلات التدقيق", serverStatus.counts.audit_logs],
                  ].map(([lbl, val]) => (
                    <span key={String(lbl)} className="status-badge badge-slate">
                      {lbl}: <strong style={{ marginInlineStart: "4px" }}>{Number(val).toLocaleString("en-US")}</strong>
                    </span>
                  ))}
                </div>
              </>
            )}

            {connTest && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#FFC700" }}>
                  نتائج الفحص التلقائي ({new Date(connTest.checked_at).toLocaleTimeString("ar-IQ")}):
                </div>
                <div className="settings-form-grid">
                  {connTest.checks.map((c) => (
                    <div key={c.key} className={`conn-check-card status-${c.status}`}>
                      <div>
                        <strong style={{ fontSize: "13px" }}>{c.label_ar}</strong>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                          {c.detail_ar}
                        </div>
                      </div>
                      <span
                        className={`status-badge ${
                          c.status === "ok" ? "badge-green" : c.status === "warn" ? "badge-amber" : "badge-red"
                        }`}
                      >
                        {c.status === "ok" ? "ناجح" : c.status === "warn" ? "تنبيه" : "فشل"} ({c.latency_ms} ms)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {isOwner && (
          <details className="panel-card" style={{ padding: "14px 18px" }}>
            <summary
              style={{
                cursor: "pointer",
                fontWeight: 800,
                fontSize: "14px",
                color: "var(--text-primary)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                listStyle: "none",
              }}
            >
              <Wifi size={18} color="#FFC700" />
              <span>إعدادات الربط التقنية المتقدمة (مقيّدة للمالك — اضغط للعرض عند الحاجة)</span>
            </summary>
            <div style={{ marginTop: "14px" }}>
            <div className="panel-header" style={{ flexWrap: "wrap", gap: "8px" }}>
              <h3 className="panel-title">
                <span>نقاط الاتصال، الخرائط، وبوابة الرسائل</span>
              </h3>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {serverStatus?.cloud && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleSyncAwsDefaults}
                  >
                    <RefreshCw size={14} />
                    مزامنة قيم AWS الحقيقية
                  </button>
                )}
                <button
                  className="btn btn-yellow"
                  disabled={saving}
                  onClick={() => void saveSections({ server: config.server }, "تم حفظ إعدادات السيرفر والاتصال.")}
                >
                  <Save size={15} />
                  حفظ إعدادات السيرفر
                </button>
              </div>
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>رابط الواجهة البرمجية العام (API Base URL)</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.public_api_url}
                  onChange={(e) => updateSection("server", { public_api_url: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>رابط التتبع اللحظي (WebSocket URL)</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.websocket_url}
                  onChange={(e) => updateSection("server", { websocket_url: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>رابط لوحة الإدارة</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.admin_panel_url}
                  onChange={(e) => updateSection("server", { admin_panel_url: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>مزود رسائل التحقق (SMS / OTP)</label>
                <select
                  className="form-control"
                  value={config.server.sms_provider}
                  onChange={(e) =>
                    updateSection("server", {
                      sms_provider: e.target.value as PlatformSystemConfigRecord["server"]["sms_provider"],
                    })
                  }
                >
                  <option value="console">وضع التطوير المحلي (Console)</option>
                  <option value="local_iraq_sms">بوابة SMS محلية عراقية</option>
                  <option value="whatsapp_otp">WhatsApp OTP Gateway</option>
                  <option value="twilio">Twilio Global SMS</option>
                </select>
              </div>
              <div className="settings-field">
                <label>معرّف المرسل للرسائل النصية</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.sms_sender_id}
                  onChange={(e) => updateSection("server", { sms_sender_id: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>مزود الخرائط (متزامن مع الخريطة الحية)</label>
                <select
                  className="form-control"
                  value={config.server.maps_provider}
                  onChange={(e) =>
                    updateSection("server", {
                      maps_provider: e.target.value as "leaflet_satellite" | "google",
                    })
                  }
                >
                  <option value="leaflet_satellite">خرائط الأقمار الصناعية المدمجة (Leaflet)</option>
                  <option value="google">Google Maps JS API</option>
                </select>
              </div>
              <div className="settings-field">
                <label>مفتاح Google Maps API</label>
                <input
                  type="password"
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  placeholder="AIza..."
                  value={config.server.google_maps_api_key}
                  onChange={(e) => updateSection("server", { google_maps_api_key: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>خادم البريد الإلكتروني (SMTP Host)</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  placeholder="smtp.mailgun.org"
                  value={config.server.smtp_host}
                  onChange={(e) => updateSection("server", { smtp_host: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>منفذ البريد (SMTP Port)</label>
                <input
                  type="number"
                  className="form-control"
                  value={config.server.smtp_port}
                  onChange={(e) => updateSection("server", { smtp_port: Number(e.target.value || 587) })}
                />
              </div>
              <div className="settings-field">
                <label>بريد الإرسال الرسمي</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.smtp_from_email}
                  onChange={(e) => updateSection("server", { smtp_from_email: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>مهلة الطلبات البرمجية (ثانية)</label>
                <input
                  type="number"
                  className="form-control"
                  value={config.server.request_timeout_sec}
                  onChange={(e) =>
                    updateSection("server", { request_timeout_sec: Number(e.target.value || 30) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>رابط Webhook لأحداث الطلبات (اختياري)</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  placeholder="https://hooks.example.com/orders"
                  value={config.server.webhook_orders_url}
                  onChange={(e) => updateSection("server", { webhook_orders_url: e.target.value })}
                />
              </div>
              <div className="settings-field" style={{ gridColumn: "1 / -1" }}>
                <label>النطاقات المسموحة عبر CORS</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.server.cors_origins_text}
                  onChange={(e) => updateSection("server", { cors_origins_text: e.target.value })}
                />
              </div>
            </div>
            </div>
          </details>
          )}
        </div>
      )}

      {/* ==================== TAB 4: INVOICE CUSTOMIZER + LIVE PREVIEW ==================== */}
      {activeTab === "invoice" && (
        <div className="invoice-studio-grid">
          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">
                <Palette size={18} color="#FFC700" />
                <span>تخصيص وتصميم الفواتير</span>
              </h3>
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="btn btn-ghost" onClick={handlePrintSampleInvoice}>
                  <Printer size={15} />
                  طباعة تجريبية
                </button>
                <button
                  className="btn btn-yellow"
                  disabled={saving}
                  onClick={() =>
                    void saveSections({ invoice: config.invoice }, "تم حفظ تصميم الفاتورة وتطبيقه بنجاح.")
                  }
                >
                  <Save size={15} />
                  حفظ التصميم
                </button>
              </div>
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>عنوان المؤسسة بالفاتورة (عربي)</label>
                <input
                  className="form-control"
                  value={config.invoice.company_title_ar}
                  onChange={(e) => updateSection("invoice", { company_title_ar: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>عنوان المؤسسة بالفاتورة (إنجليزي)</label>
                <input
                  className="form-control"
                  value={config.invoice.company_title_en}
                  onChange={(e) => updateSection("invoice", { company_title_en: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>بادئة رقم الفاتورة</label>
                <input
                  className="form-control"
                  style={{ direction: "ltr", textAlign: "end" }}
                  value={config.invoice.invoice_prefix}
                  onChange={(e) => updateSection("invoice", { invoice_prefix: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>
                  نسبة الضريبة (%)
                  {!isOwner && <span style={{ fontSize: "11px", color: "#F59E0B", marginInlineStart: "6px" }}>(للمالك فقط)</span>}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  max={50}
                  step="0.5"
                  readOnly={!isOwner}
                  style={!isOwner ? { opacity: 0.78, cursor: "not-allowed" } : undefined}
                  className="form-control"
                  value={config.invoice.tax_rate_percent}
                  onChange={(e) => {
                    if (!isOwner) return;
                    updateSection("invoice", { tax_rate_percent: Number(e.target.value || 0) });
                  }}
                />
              </div>
              <div className="settings-field">
                <label>حجم الورق / الطابعة</label>
                <select
                  className="form-control"
                  value={config.invoice.paper_size}
                  onChange={(e) =>
                    updateSection("invoice", {
                      paper_size: e.target.value as PlatformSystemConfigRecord["invoice"]["paper_size"],
                    })
                  }
                >
                  <option value="THERMAL_80MM">ورق حراري 80mm (الأكثر شيوعاً)</option>
                  <option value="THERMAL_58MM">ورق حراري صغير 58mm</option>
                  <option value="A4">ورق رسمي كامل A4</option>
                </select>
              </div>
              <div className="settings-field">
                <label>اللون المميز للفاتورة</label>
                <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => updateSection("invoice", { accent_color: hex })}
                      style={{
                        width: "28px",
                        height: "28px",
                        borderRadius: "8px",
                        background: hex,
                        border:
                          config.invoice.accent_color === hex ? "3px solid #FFFFFF" : "1px solid rgba(148,163,184,0.5)",
                        cursor: "pointer",
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    value={config.invoice.accent_color}
                    onChange={(e) => updateSection("invoice", { accent_color: e.target.value.toUpperCase() })}
                    style={{ width: "36px", height: "30px", padding: 0, border: "none", background: "transparent" }}
                  />
                </div>
              </div>
            </div>

            {/* Logo uploader */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "10px",
                alignItems: "center",
                padding: "12px",
                borderRadius: "12px",
                background: "var(--bg-card-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <input
                ref={logoInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg"
                style={{ display: "none" }}
                onChange={(e) => void handleUploadLogo(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className="btn btn-ghost"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
              >
                <Upload size={15} />
                {uploadingLogo ? "جارٍ رفع الشعار..." : "رفع شعار للفاتورة"}
              </button>
              <input
                className="form-control"
                style={{ flex: 1, minWidth: "180px", direction: "ltr", textAlign: "end" }}
                placeholder="أو ضع رابط شعار مباشر..."
                value={config.invoice.logo_url}
                onChange={(e) => updateSection("invoice", { logo_url: e.target.value })}
              />
              {config.invoice.logo_url && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => updateSection("invoice", { logo_url: "" })}
                >
                  إزالة
                </button>
              )}
            </div>

            {/* Invoice toggles */}
            <div className="settings-toggle-grid">
              {(
                [
                  ["show_logo", "إظهار شعار المنصة"],
                  ["show_qr_code", "إظهار رمز QR للتحقق"],
                  ["show_tax_number", "إظهار الرقم الضريبي"],
                  ["show_store_info", "إظهار اسم وبيانات المتجر"],
                  ["show_customer_address", "إظهار عنوان العميل"],
                  ["show_rider_info", "إظهار اسم المندوب"],
                  ["show_payment_method", "إظهار وسيلة الدفع"],
                  ["show_delivery_breakdown", "تفصيل أجرة التوصيل"],
                ] as Array<[keyof PlatformSystemConfigRecord["invoice"], string]>
              ).map(([fieldKey, label]) => {
                const checked = Boolean(config.invoice[fieldKey]);
                return (
                  <label key={fieldKey} className={`settings-toggle-card ${checked ? "is-on" : ""}`}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700 }}>{label}</span>
                    <input
                      type="checkbox"
                      className="settings-switch"
                      checked={checked}
                      onChange={(e) => updateSection("invoice", { [fieldKey]: e.target.checked })}
                    />
                  </label>
                );
              })}
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>نص الترويسة أعلى الفاتورة</label>
                <input
                  className="form-control"
                  value={config.invoice.header_note_ar}
                  onChange={(e) => updateSection("invoice", { header_note_ar: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>نص التذييل أسفل الفاتورة</label>
                <input
                  className="form-control"
                  value={config.invoice.footer_note_ar}
                  onChange={(e) => updateSection("invoice", { footer_note_ar: e.target.value })}
                />
              </div>
              <div className="settings-field" style={{ gridColumn: "1 / -1" }}>
                <label>الشروط والملاحظات القانونية</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={config.invoice.terms_note_ar}
                  onChange={(e) => updateSection("invoice", { terms_note_ar: e.target.value })}
                />
              </div>
            </div>
          </section>

          {/* Live Invoice Paper Preview */}
          <aside className="invoice-preview-stage">
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
              <strong style={{ fontSize: "13px", color: "#FFC700" }}>معاينة حية للفاتورة</strong>
              <span className="status-badge badge-slate">
                {config.invoice.paper_size === "A4"
                  ? "A4 رسمي"
                  : config.invoice.paper_size === "THERMAL_80MM"
                    ? "حراري 80mm"
                    : "حراري 58mm"}
              </span>
            </div>

            <div
              className={`invoice-paper ${
                config.invoice.paper_size === "A4"
                  ? "paper-a4"
                  : config.invoice.paper_size === "THERMAL_58MM"
                    ? "paper-58mm"
                    : "paper-80mm"
              }`}
              style={{ borderTop: `6px solid ${config.invoice.accent_color}` }}
            >
              <div style={{ textAlign: "center" }}>
                {config.invoice.show_logo &&
                  (config.invoice.logo_url ? (
                    <img
                      src={config.invoice.logo_url}
                      alt="شعار الفاتورة"
                      style={{ maxHeight: "46px", marginBottom: "6px", objectFit: "contain" }}
                    />
                  ) : (
                    <div
                      style={{
                        display: "inline-flex",
                        padding: "4px 12px",
                        borderRadius: "8px",
                        background: config.invoice.accent_color,
                        color: "#0D1B3E",
                        fontWeight: 900,
                        marginBottom: "6px",
                      }}
                    >
                      JEEBLI | جيبلي
                    </div>
                  ))}
                <div style={{ fontWeight: 900, fontSize: "1.12em" }}>{config.invoice.company_title_ar}</div>
                <div style={{ color: "#475569", fontSize: "0.86em" }}>{config.invoice.company_title_en}</div>
                {config.invoice.header_note_ar && (
                  <div style={{ marginTop: "4px", color: "#334155", fontSize: "0.9em" }}>
                    {config.invoice.header_note_ar}
                  </div>
                )}
              </div>

              <hr className="invoice-dotted-sep" />

              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#475569" }}>رقم الفاتورة:</span>
                  <strong>{config.invoice.invoice_prefix}2026-0148</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#475569" }}>التاريخ:</span>
                  <span>{new Date().toLocaleDateString("ar-IQ")}</span>
                </div>
                {config.invoice.show_tax_number && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#475569" }}>الرقم الضريبي:</span>
                    <span>{config.general.tax_number || "TAX-IQ-90412"}</span>
                  </div>
                )}
                {config.invoice.show_store_info && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#475569" }}>المتجر:</span>
                    <span>مطعم النخيل — المنصور</span>
                  </div>
                )}
                {config.invoice.show_customer_address && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#475569" }}>العميل:</span>
                    <span>أحمد علي — بغداد، الكرادة</span>
                  </div>
                )}
                {config.invoice.show_rider_info && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#475569" }}>المندوب:</span>
                    <span>حسين كريم</span>
                  </div>
                )}
                {config.invoice.show_payment_method && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#475569" }}>الدفع:</span>
                    <span>نقداً عند الاستلام</span>
                  </div>
                )}
              </div>

              <hr className="invoice-dotted-sep" />

              <table className="invoice-table">
                <thead>
                  <tr>
                    <th>الصنف</th>
                    <th>الكمية</th>
                    <th>الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>وجبة شاورما دجاج (7,000 × 2)</td>
                    <td>2</td>
                    <td dir="ltr" style={{ textAlign: "right" }}>14,000 {sampleCurrency}</td>
                  </tr>
                  <tr>
                    <td>بيبسي عائلي ومقبلات (8,000 × 1)</td>
                    <td>1</td>
                    <td dir="ltr" style={{ textAlign: "right" }}>8,000 {sampleCurrency}</td>
                  </tr>
                </tbody>
              </table>

              <hr className="invoice-dotted-sep" />

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>مجموع الأصناف:</span>
                  <span>{sampleSubtotal.toLocaleString("en-US")} {sampleCurrency}</span>
                </div>
                {config.invoice.show_delivery_breakdown && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>أجرة التوصيل:</span>
                    <span>{sampleDelivery.toLocaleString("en-US")} {sampleCurrency}</span>
                  </div>
                )}
                {config.invoice.tax_rate_percent > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>الضريبة ({config.invoice.tax_rate_percent}%):</span>
                    <span>{sampleTax.toLocaleString("en-US")} {sampleCurrency}</span>
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontWeight: 900,
                    fontSize: "1.1em",
                    padding: "6px 8px",
                    borderRadius: "6px",
                    background: "#F8FAFC",
                    borderInlineStart: `4px solid ${config.invoice.accent_color}`,
                    marginTop: "3px",
                  }}
                >
                  <span>الإجمالي النهائي:</span>
                  <span>{sampleTotal.toLocaleString("en-US")} {sampleCurrency}</span>
                </div>
              </div>

              {config.invoice.show_qr_code && (
                <div style={{ display: "flex", justifyContent: "center", marginTop: "10px" }}>
                  <svg width="64" height="64" viewBox="0 0 32 32" aria-label="QR Code">
                    <rect width="32" height="32" fill="#FFFFFF" />
                    <path
                      fill="#0F172A"
                      d="M2 2h9v9H2zm2 2v5h5V4zm1 1h3v3H5zm16-3h9v9h-9zm2 2v5h5V4zm1 1h3v3h-3zM2 21h9v9H2zm2 2v5h5v-5zm1 1h3v3H5zm9-20h2v4h-2zm4 0h2v2h-2zm-3 6h4v2h-4zm-9 4h4v2H6zm6 0h3v3h-3zm5-2h3v5h-3zm5 2h2v3h-2zm3 0h3v2h-3zm-12 5h4v2h-4zm6 0h2v4h-2zm4 2h4v2h-4zm-4 4h2v3h-2zm4 2h3v2h-3zm4-3h2v5h-2zm-10 3h3v3h-3z"
                    />
                  </svg>
                </div>
              )}

              <hr className="invoice-dotted-sep" />
              <div style={{ textAlign: "center", color: "#334155", fontSize: "0.9em" }}>
                {config.invoice.footer_note_ar}
              </div>
              {config.invoice.terms_note_ar && (
                <div style={{ textAlign: "center", color: "#64748B", fontSize: "0.8em", marginTop: "4px" }}>
                  {config.invoice.terms_note_ar}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ==================== TAB 5: BACKUPS ==================== */}
      {activeTab === "backup" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">
                <Database size={18} color="#FFC700" />
                <span>إنشاء نسخة احتياطية فورية لقاعدة البيانات</span>
              </h3>
              <button
                type="button"
                className="btn btn-yellow"
                disabled={creatingBackup}
                onClick={() => void handleCreateBackup()}
              >
                <HardDrive size={15} />
                {creatingBackup ? "جارٍ استخراج النسخة..." : "إنشاء نسخة احتياطية الآن"}
              </button>
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>صيغة النسخة الاحتياطية</label>
                <select
                  className="form-control"
                  value={backupFormat}
                  onChange={(e) => setBackupFormat(e.target.value as "json" | "sqlite")}
                >
                  <option value="json">نسخة JSON مضغوطة شاملة (.json.gz) — متوافقة مع جميع القواعد</option>
                  <option value="sqlite" disabled={!sqliteSupported}>
                    نسخة SQLite كاملة (.sqlite3.gz) {!sqliteSupported ? "(غير متاحة على PostgreSQL)" : ""}
                  </option>
                </select>
              </div>
              <div className="settings-field settings-field-wide">
                <label>ملاحظة توضيحية للنسخة (اختياري)</label>
                <input
                  className="form-control"
                  placeholder="مثال: نسخة قبل تحديث أسعار التوصيل..."
                  value={backupNote}
                  onChange={(e) => setBackupNote(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <HardDrive size={18} color="#FFC700" />
                <span>النسخ الاحتياطية المحفوظة ({backups.length})</span>
              </h3>
            </div>
            {backups.length === 0 ? (
              <div style={{ padding: "20px", textAlign: "center", color: "var(--text-secondary)" }}>
                لا توجد نسخ احتياطية محفوظة حتى الآن. اضغط على «إنشاء نسخة احتياطية الآن» أعلاه لأخذ أول نسخة.
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>اسم الملف</th>
                      <th>المصدر</th>
                      <th>الصيغة</th>
                      <th>الحجم</th>
                      <th>السجلات</th>
                      <th>الملاحظة / المنشئ</th>
                      <th>التاريخ</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.map((b) => (
                      <tr key={b.filename}>
                        <td style={{ direction: isOwner ? "ltr" : "rtl", textAlign: isOwner ? "end" : "right" }}>
                          <strong>{isOwner ? b.filename : `نسخة احتياطية (${new Date(b.created_at).toLocaleDateString("ar-IQ")})`}</strong>
                        </td>
                        <td>
                          <span className={`status-badge ${b.source === "scheduled" ? "badge-green" : "badge-slate"}`}>
                            {b.source === "scheduled" ? "تلقائي" : "يدوي"}
                          </span>
                        </td>
                        <td>
                          <span className={`status-badge ${b.format === "sqlite" ? "badge-amber" : "badge-blue"}`}>
                            {b.format === "sqlite" ? "ثنائية مضغوطة" : "شاملة مضغوطة"}
                          </span>
                        </td>
                        <td>{formatBytes(b.size_bytes)}</td>
                        <td>{b.record_count != null ? b.record_count.toLocaleString("en-US") : "كاملة"}</td>
                        <td>
                          <div>{b.note || "نسخة نظام"}</div>
                          {b.created_by && (
                            <small style={{ color: "var(--text-secondary)" }}>بواسطة: {b.created_by}</small>
                          )}
                        </td>
                        <td>{new Date(b.created_at).toLocaleString("ar-IQ")}</td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="btn btn-yellow"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              onClick={() => void handleDownloadBackup(b.filename)}
                            >
                              <Download size={13} />
                              تحميل
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              onClick={() => void handleDeleteBackup(b.filename)}
                            >
                              <Trash2 size={13} />
                              حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap", gap: "8px" }}>
              <h3 className="panel-title">
                <Database size={18} color="#FFC700" />
                <span>جدولة النسخ الاحتياطي التلقائي على السيرفر (يومي / أسبوعي / شهري)</span>
              </h3>
              <button
                className="btn btn-yellow"
                disabled={saving}
                onClick={() =>
                  void saveSections(
                    { backup: config.backup },
                    "تم حفظ وتفعيل جدول النسخ الاحتياطي التلقائي على السيرفر بنجاح."
                  )
                }
              >
                <Save size={15} />
                حفظ سياسة النسخ التلقائي
              </button>
            </div>

            {/* Live Automatic Backup Schedule Status */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "10px",
                background: "var(--bg-card-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "14px",
                padding: "13px 15px",
                fontSize: "12.5px",
              }}
            >
              <div>
                <div style={{ color: "var(--text-secondary)" }}>حالة المجدول التلقائي للنسخ الاحتياطي</div>
                <strong style={{ color: config.backup.auto_backup_enabled ? "#10B981" : "#F59E0B" }}>
                  {config.backup.auto_backup_enabled
                    ? `مفعّل — ${config.backup.frequency === "DAILY" ? "يومياً" : config.backup.frequency === "WEEKLY" ? "أسبوعياً" : "شهرياً"} الساعة ${config.backup.backup_time} (توقيت بغداد)`
                    : "متوقف حالياً"}
                </strong>
              </div>
              <div>
                <div style={{ color: "var(--text-secondary)" }}>الموعد القادم للنسخ التلقائي</div>
                <strong>
                  {config.backup.auto_backup_enabled && config.backup.next_scheduled_run_at
                    ? new Date(config.backup.next_scheduled_run_at).toLocaleString("ar-IQ")
                    : "—"}
                </strong>
              </div>
              <div>
                <div style={{ color: "var(--text-secondary)" }}>آخر نسخة تلقائية على السيرفر</div>
                <strong>
                  {config.backup.last_auto_backup_at
                    ? `${new Date(config.backup.last_auto_backup_at).toLocaleString("ar-IQ")} (${config.backup.last_auto_backup_status === "ok" ? "ناجحة" : "فشلت"})`
                    : "بانتظار أول تنفيذ مجدول"}
                </strong>
              </div>
              {isOwner && serverStatus?.storage.backups_dir && (
                <div>
                  <div style={{ color: "var(--text-secondary)" }}>مسار التخزين الدائم (للمالك فقط)</div>
                  <code style={{ fontSize: "11.5px", color: "#FFC700" }}>{serverStatus.storage.backups_dir}</code>
                </div>
              )}
            </div>

            <div className="settings-form-grid">
              <div className="settings-field">
                <label>تفعيل النسخ التلقائي على السيرفر</label>
                <label className={`settings-toggle-card ${config.backup.auto_backup_enabled ? "is-on" : ""}`}>
                  <span>{config.backup.auto_backup_enabled ? "مفعّل تلقائياً" : "متوقف"}</span>
                  <input
                    type="checkbox"
                    className="settings-switch"
                    checked={config.backup.auto_backup_enabled}
                    onChange={(e) => updateSection("backup", { auto_backup_enabled: e.target.checked })}
                  />
                </label>
              </div>
              <div className="settings-field">
                <label>دورية النسخ التلقائي</label>
                <select
                  className="form-control"
                  value={config.backup.frequency}
                  onChange={(e) =>
                    updateSection("backup", { frequency: e.target.value as PlatformBackupPolicyConfig["frequency"] })
                  }
                >
                  <option value="DAILY">يومي (كل يوم)</option>
                  <option value="WEEKLY">أسبوعي (يوم محدد من الأسبوع)</option>
                  <option value="MONTHLY">شهري (يوم محدد من الشهر)</option>
                </select>
              </div>
              {config.backup.frequency === "WEEKLY" && (
                <div className="settings-field">
                  <label>يوم التنفيذ الأسبوعي</label>
                  <select
                    className="form-control"
                    value={config.backup.day_of_week ?? 4}
                    onChange={(e) => updateSection("backup", { day_of_week: Number(e.target.value) })}
                  >
                    <option value={5}>السبت</option>
                    <option value={6}>الأحد</option>
                    <option value={0}>الإثنين</option>
                    <option value={1}>الثلاثاء</option>
                    <option value={2}>الأربعاء</option>
                    <option value={3}>الخميس</option>
                    <option value={4}>الجمعة</option>
                  </select>
                </div>
              )}
              {config.backup.frequency === "MONTHLY" && (
                <div className="settings-field">
                  <label>يوم التنفيذ الشهري (1 – 28)</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    className="form-control"
                    value={config.backup.day_of_month ?? 1}
                    onChange={(e) =>
                      updateSection("backup", {
                        day_of_month: Math.max(1, Math.min(28, Number(e.target.value || 1))),
                      })
                    }
                  />
                </div>
              )}
              <div className="settings-field">
                <label>وقت التنفيذ (توقيت بغداد Asia/Baghdad)</label>
                <input
                  type="time"
                  className="form-control"
                  value={config.backup.backup_time}
                  onChange={(e) => updateSection("backup", { backup_time: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>الحد الأقصى للنسخ المحفوظة (Retention)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="form-control"
                  value={config.backup.retention_count}
                  onChange={(e) =>
                    updateSection("backup", { retention_count: Number(e.target.value || 14) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>الصيغة الافتراضية</label>
                <select
                  className="form-control"
                  value={sqliteSupported ? config.backup.default_format : "json"}
                  onChange={(e) =>
                    updateSection("backup", {
                      default_format: e.target.value as PlatformBackupPolicyConfig["default_format"],
                    })
                  }
                >
                  <option value="json">نسخة شاملة مضغوطة (موصى بها)</option>
                  <option value="sqlite" disabled={!sqliteSupported}>
                    نسخة ثنائية مضغوطة {!sqliteSupported ? "(غير متاحة في بيئة الإنتاج)" : ""}
                  </option>
                </select>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 6: OPERATIONS & DISPATCH RULES ==================== */}
      {activeTab === "operations" && (
        <section className="panel-card">
          <div className="panel-header">
            <h3 className="panel-title">
              <Truck size={18} color="#FFC700" />
              <span>قواعد التشغيل، التوصيل، والعمولات الافتراضية</span>
            </h3>
            <button
              className="btn btn-yellow"
              disabled={saving}
              onClick={() => void saveSections({ operations: config.operations }, "تم حفظ قواعد التشغيل والتوصيل.")}
            >
              <Save size={15} />
              حفظ قواعد التشغيل
            </button>
          </div>

          <div style={{ marginBottom: "14px", padding: "11px 14px", borderRadius: "12px", background: "rgba(255, 199, 0, 0.12)", border: "1px solid rgba(255, 199, 0, 0.4)", fontSize: "12.5px", fontWeight: 700 }}>
            مصدر الحقيقة الوحيد لأجرة التوصيل والحد الأدنى للطلب هو صفحة «الزونات وأجور التوصيل» في القائمة الرئيسية؛ الحقلان أدناه للقراءة المرجعية فقط.
          </div>

          <div className="settings-form-grid">
            <div className="settings-field">
              <label>أجرة التوصيل (قراءة فقط من الزونات — {sampleCurrency})</label>
              <input
                type="number"
                dir="ltr"
                readOnly
                className="form-control"
                style={{ opacity: 0.8, cursor: "not-allowed" }}
                value={config.operations.default_delivery_fee_iqd}
              />
            </div>
            <div className="settings-field">
              <label>الحد الأدنى لقيمة الطلب (قراءة فقط من الزونات — {sampleCurrency})</label>
              <input
                type="number"
                dir="ltr"
                readOnly
                className="form-control"
                style={{ opacity: 0.8, cursor: "not-allowed" }}
                value={config.operations.min_order_amount_iqd}
              />
            </div>
            <div className="settings-field">
              <label>
                سقف الدفع النقدي COD ({sampleCurrency})
                {!isOwner && <span style={{ fontSize: "11px", color: "#F59E0B", marginInlineStart: "6px" }}>(للمالك فقط)</span>}
              </label>
              <input
                type="number"
                dir="ltr"
                readOnly={!isOwner}
                style={!isOwner ? { opacity: 0.78, cursor: "not-allowed" } : undefined}
                className="form-control"
                value={config.operations.max_cod_order_iqd}
                onChange={(e) => {
                  if (!isOwner) return;
                  updateSection("operations", { max_cod_order_iqd: Number(e.target.value || 0) });
                }}
              />
            </div>
            <div className="settings-field">
              <label>
                نسبة عمولة المنصة الافتراضية (%)
                {!isOwner && <span style={{ fontSize: "11px", color: "#F59E0B", marginInlineStart: "6px" }}>(للمالك فقط)</span>}
              </label>
              <input
                type="number"
                dir="ltr"
                step="0.5"
                readOnly={!isOwner}
                style={!isOwner ? { opacity: 0.78, cursor: "not-allowed" } : undefined}
                className="form-control"
                value={config.operations.default_commission_percent}
                onChange={(e) => {
                  if (!isOwner) return;
                  updateSection("operations", { default_commission_percent: Number(e.target.value || 0) });
                }}
              />
            </div>
            <div className="settings-field">
              <label>نطاق البحث عن أقرب مندوب (كم)</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.dispatch_radius_km}
                onChange={(e) =>
                  updateSection("operations", { dispatch_radius_km: Number(e.target.value || 8) })
                }
              />
            </div>
            <div className="settings-field">
              <label>مهلة قبول المندوب للطلب (ثانية)</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.rider_accept_timeout_sec}
                onChange={(e) =>
                  updateSection("operations", { rider_accept_timeout_sec: Number(e.target.value || 45) })
                }
              />
            </div>
            <div className="settings-field">
              <label>مهلة موافقة المتجر (دقيقة)</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.merchant_accept_timeout_min}
                onChange={(e) =>
                  updateSection("operations", { merchant_accept_timeout_min: Number(e.target.value || 10) })
                }
              />
            </div>
            <div className="settings-field">
              <label>نافذة الإلغاء المجاني للعميل (دقيقة)</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.free_cancel_window_min}
                onChange={(e) =>
                  updateSection("operations", { free_cancel_window_min: Number(e.target.value || 3) })
                }
              />
            </div>
            <div className="settings-field">
              <label>الحد الأقصى للطلبات المتزامنة للمندوب</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.max_concurrent_rider_orders}
                onChange={(e) =>
                  updateSection("operations", { max_concurrent_rider_orders: Number(e.target.value || 3) })
                }
              />
            </div>
            <div className="settings-field">
              <label>إغلاق الطلبات المعلقة تلقائياً بعد (ساعة)</label>
              <input
                type="number"
                className="form-control"
                value={config.operations.auto_complete_after_hours}
                onChange={(e) =>
                  updateSection("operations", { auto_complete_after_hours: Number(e.target.value || 24) })
                }
              />
            </div>
          </div>

          <div className="settings-toggle-grid" style={{ marginTop: "6px" }}>
            <label className={`settings-toggle-card ${config.operations.auto_dispatch_enabled ? "is-on" : ""}`}>
              <div>
                <strong style={{ fontSize: "13px" }}>التوزيع الذكي التلقائي للمناديب (Auto-Dispatch)</strong>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  إرسال الطلب تلقائياً لأقرب مندوب متاح ضمن النطاق الجغرافي
                </div>
              </div>
              <input
                type="checkbox"
                className="settings-switch"
                checked={config.operations.auto_dispatch_enabled}
                onChange={(e) => updateSection("operations", { auto_dispatch_enabled: e.target.checked })}
              />
            </label>
          </div>
        </section>
      )}

      {/* ==================== TAB 7: LIVE CHAT SETTINGS ==================== */}
      {activeTab === "live_chat" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">
                <MessageCircle size={19} color="#FFC700" />
                <span>التفعيل العام وقنوات الدردشة المباشرة</span>
              </h3>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => openStandaloneLiveChatTab()}
                >
                  <ExternalLink size={15} />
                  فتح صفحة الدردشة ↗
                </button>
                <button
                  type="button"
                  className="btn btn-yellow"
                  disabled={saving}
                  onClick={() =>
                    void saveSections(
                      { live_chat: liveChatCfg },
                      "تم حفظ إعدادات الدردشة المباشرة وتطبيقها فوراً."
                    )
                  }
                >
                  <Save size={15} />
                  حفظ إعدادات الدردشة
                </button>
              </div>
            </div>

            <div className="settings-toggle-grid">
              {(
                [
                  ["enabled", "تفعيل خدمة الدردشة المباشرة في المنصة"],
                  ["show_topbar_button", "إظهار زر الدردشة في الشريط العلوي للوحة الإدارة"],
                  ["allow_customers", "السماح للعملاء بمراسلة الدعم"],
                  ["allow_riders", "السماح للمناديب بمراسلة الدعم"],
                  ["allow_restaurants", "السماح للمطاعم بمراسلة الدعم"],
                  ["allow_markets", "السماح للسوبر ماركت والأسواق والبقالات بمراسلة الدعم"],
                ] as Array<[keyof PlatformLiveChatConfig, string]>
              ).map(([fieldKey, label]) => {
                const checked = Boolean(liveChatCfg[fieldKey]);
                return (
                  <label key={fieldKey} className={`settings-toggle-card ${checked ? "is-on" : ""}`}>
                    <span style={{ fontSize: "13px", fontWeight: 700 }}>{label}</span>
                    <input
                      type="checkbox"
                      className="settings-switch"
                      checked={checked}
                      onChange={(e) => updateLiveChat({ [fieldKey]: e.target.checked })}
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="panel-card">
            <h3 style={{ margin: 0, fontSize: "15.5px" }}>الرسالة الترحيبية وساعات عمل فريق الدردشة</h3>
            <div className="settings-toggle-grid">
              <label className={`settings-toggle-card ${liveChatCfg.auto_welcome_enabled ? "is-on" : ""}`}>
                <span style={{ fontSize: "13px", fontWeight: 700 }}>
                  إرسال رسالة ترحيبية تلقائية عند بدء كل محادثة جديدة
                </span>
                <input
                  type="checkbox"
                  className="settings-switch"
                  checked={liveChatCfg.auto_welcome_enabled}
                  onChange={(e) => updateLiveChat({ auto_welcome_enabled: e.target.checked })}
                />
              </label>
              <label className={`settings-toggle-card ${liveChatCfg.working_hours_enabled ? "is-on" : ""}`}>
                <span style={{ fontSize: "13px", fontWeight: 700 }}>
                  تفعيل جدول ساعات العمل والرد التلقائي خارج الدوام
                </span>
                <input
                  type="checkbox"
                  className="settings-switch"
                  checked={liveChatCfg.working_hours_enabled}
                  onChange={(e) => updateLiveChat({ working_hours_enabled: e.target.checked })}
                />
              </label>
            </div>

            <div className="settings-form-grid">
              <div className="settings-field settings-field-wide">
                <label>نص الرسالة الترحيبية التلقائية</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={liveChatCfg.welcome_message_ar}
                  onChange={(e) => updateLiveChat({ welcome_message_ar: e.target.value })}
                />
              </div>
              <div className="settings-field settings-field-wide">
                <label>رسالة الشكر التلقائية عند إنهاء الدردشة</label>
                <input
                  className="form-control"
                  value={liveChatCfg.closing_message_ar || "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت."}
                  onChange={(e) => updateLiveChat({ closing_message_ar: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>بداية الدوام الرسمي للدردشة</label>
                <input
                  type="time"
                  className="form-control"
                  value={liveChatCfg.working_hours_start}
                  onChange={(e) => updateLiveChat({ working_hours_start: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>نهاية الدوام الرسمي للدردشة</label>
                <input
                  type="time"
                  className="form-control"
                  value={liveChatCfg.working_hours_end}
                  onChange={(e) => updateLiveChat({ working_hours_end: e.target.value })}
                />
              </div>
              <div className="settings-field settings-field-wide">
                <label>الرد التلقائي خارج ساعات العمل</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={liveChatCfg.offline_auto_reply_ar}
                  onChange={(e) => updateLiveChat({ offline_auto_reply_ar: e.target.value })}
                />
              </div>
            </div>
          </section>

          <section className="panel-card">
            <h3 style={{ margin: 0, fontSize: "15.5px" }}>المرفقات، القيود، والأتمتة (SLA & Rules)</h3>
            <div className="settings-form-grid">
              <div className="settings-field">
                <label>الحد الأقصى لحجم المرفق (MB)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="form-control"
                  value={liveChatCfg.max_attachment_mb}
                  onChange={(e) =>
                    updateLiveChat({ max_attachment_mb: Number(e.target.value || 10) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>الحد الأقصى لطول الرسالة (حرف)</label>
                <input
                  type="number"
                  min={100}
                  max={10000}
                  className="form-control"
                  value={liveChatCfg.max_message_length}
                  onChange={(e) =>
                    updateLiveChat({ max_message_length: Number(e.target.value || 2000) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>هدف زمن الاستجابة الأول (دقيقة)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  className="form-control"
                  value={liveChatCfg.sla_first_response_minutes}
                  onChange={(e) =>
                    updateLiveChat({ sla_first_response_minutes: Number(e.target.value || 5) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>إغلاق المحادثات الخاملة تلقائياً (ساعة)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  className="form-control"
                  value={liveChatCfg.auto_close_inactive_hours}
                  onChange={(e) =>
                    updateLiveChat({ auto_close_inactive_hours: Number(e.target.value || 48) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>الحد الأقصى لمدة البصمة الصوتية (ثانية)</label>
                <input
                  type="number"
                  min={10}
                  max={600}
                  className="form-control"
                  value={liveChatCfg.max_voice_duration_sec ?? 120}
                  onChange={(e) =>
                    updateLiveChat({ max_voice_duration_sec: Number(e.target.value || 120) })
                  }
                />
              </div>
            </div>

            <div className="settings-toggle-grid">
              {(
                [
                  ["allow_voice_messages", "تفعيل إرسال البصمات والرسائل الصوتية (Voice Notes)"],
                  ["allow_attachments", "السماح بإرسال الصور والملفات في الدردشة"],
                  ["allow_images_only", "قصر المرفقات على الصور فقط (PNG / JPG / WEBP)"],
                  ["reuse_open_thread", "دمج رسائل المستخدم في محادثته المفتوحة الحالية تلقائياً"],
                  ["notify_user_on_admin_reply", "إرسال إشعار فوري للمستخدم عند رد فريق الدعم"],
                  ["auto_assign_on_reply", "تعيين الموظف الراد تلقائياً كمسؤول عن المحادثة"],
                  ["allow_internal_notes", "تفعيل الملاحظات الداخلية المخفية بين الموظفين"],
                  ["allow_ticket_escalation", "تفعيل زر تحويل المحادثة إلى تذكرة دعم رسمية"],
                ] as Array<[keyof PlatformLiveChatConfig, string]>
              ).map(([fieldKey, label]) => {
                const checked = Boolean(liveChatCfg[fieldKey]);
                return (
                  <label key={fieldKey} className={`settings-toggle-card ${checked ? "is-on" : ""}`}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700 }}>{label}</span>
                    <input
                      type="checkbox"
                      className="settings-switch"
                      checked={checked}
                      onChange={(e) => updateLiveChat({ [fieldKey]: e.target.checked })}
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="panel-card">
            <h3 style={{ margin: 0, fontSize: "15.5px" }}>تخصيص مظهر وسلوك صفحة الدردشة المستقلة</h3>
            <div className="settings-form-grid">
              <div className="settings-field">
                <label>عنوان صفحة الدردشة المستقلة</label>
                <input
                  className="form-control"
                  value={liveChatCfg.page_title_ar}
                  onChange={(e) => updateLiveChat({ page_title_ar: e.target.value })}
                />
              </div>
              <div className="settings-field">
                <label>سرعة تحديث الرسائل التلقائي (ثانية)</label>
                <input
                  type="number"
                  min={2}
                  max={60}
                  className="form-control"
                  value={liveChatCfg.polling_interval_sec}
                  onChange={(e) =>
                    updateLiveChat({ polling_interval_sec: Number(e.target.value || 4) })
                  }
                />
              </div>
              <div className="settings-field">
                <label>لون فقاعات ردود فريق الدعم</label>
                <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                  {["#0D1B3E", "#1E3A8A", "#0F766E", "#7C3AED", "#B45309"].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateLiveChat({ chat_accent_color: hex })}
                      style={{
                        width: "28px",
                        height: "28px",
                        borderRadius: "8px",
                        background: hex,
                        border:
                          liveChatCfg.chat_accent_color === hex
                            ? "3px solid #FFC700"
                            : "1px solid var(--border-subtle)",
                        cursor: "pointer",
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    value={liveChatCfg.chat_accent_color}
                    onChange={(e) =>
                      updateLiveChat({ chat_accent_color: e.target.value.toUpperCase() })
                    }
                    style={{ width: "36px", height: "30px", padding: 0, border: "none", background: "transparent" }}
                  />
                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: "12px",
                      background: liveChatCfg.chat_accent_color,
                      color: "#FFFFFF",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    معاينة فقاعة الدعم
                  </span>
                </div>
              </div>
            </div>

            <div className="settings-toggle-grid">
              {(
                [
                  ["sound_alerts_enabled", "تفعيل تنبيه صوتي لطيف عند وصول رسالة جديدة"],
                  ["show_user_context_by_default", "عرض لوحة بيانات المتجر والمحفظة والطلبات تلقائياً"],
                  ["show_read_receipts", "إظهار علامات القراءة (✓✓) في ساحة الدردشة"],
                ] as Array<[keyof PlatformLiveChatConfig, string]>
              ).map(([fieldKey, label]) => {
                const checked = Boolean(liveChatCfg[fieldKey]);
                return (
                  <label key={fieldKey} className={`settings-toggle-card ${checked ? "is-on" : ""}`}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700 }}>{label}</span>
                    <input
                      type="checkbox"
                      className="settings-switch"
                      checked={checked}
                      onChange={(e) => updateLiveChat({ [fieldKey]: e.target.checked })}
                    />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">الردود السريعة الجاهزة ({liveChatCfg.canned_replies.length})</h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => updateLiveChat({ canned_replies: DEFAULT_LIVE_CHAT_CONFIG.canned_replies })}
              >
                استعادة الافتراضي
              </button>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                className="form-control"
                style={{ flex: 1, minWidth: "220px" }}
                placeholder="اكتب رداً جاهزاً جديداً يظهر لموظفي الدعم..."
                value={newCannedReply}
                onChange={(e) => setNewCannedReply(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-yellow"
                disabled={!newCannedReply.trim()}
                onClick={() => {
                  const val = newCannedReply.trim();
                  if (!val) return;
                  updateLiveChat({ canned_replies: [...liveChatCfg.canned_replies, val] });
                  setNewCannedReply("");
                }}
              >
                <Plus size={15} />
                إضافة رد جاهز
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {liveChatCfg.canned_replies.map((txt, idx) => (
                <div key={idx} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    className="form-control"
                    value={txt}
                    onChange={(e) => {
                      const next = [...liveChatCfg.canned_replies];
                      next[idx] = e.target.value;
                      updateLiveChat({ canned_replies: next });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ padding: "8px 11px" }}
                    onClick={() =>
                      updateLiveChat({
                        canned_replies: liveChatCfg.canned_replies.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 8: SECURITY, MFA & SESSIONS ==================== */}
      {activeTab === "security" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap" }}>
              <h3 className="panel-title">
                <ShieldCheck size={19} color="#FFC700" />
                <span>المصادقة الثنائية لحساب الإدارة (MFA / TOTP)</span>
              </h3>
              <span className={`status-badge ${mfaEnabled ? "badge-green" : "badge-slate"}`}>
                {mfaEnabled ? "مفعّلة" : "متوقفة حالياً"}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text-secondary)", lineHeight: 1.7 }}>
              المصادقة الثنائية تحمي حساب الإدارة برمز متجدد من 6 أرقام. بعد تأكيد الربط، يتم إخفاء سر TOTP نهائياً ولا يُعرض مرة أخرى في الواجهة أو الـ API.
            </p>
            <div
              style={{
                background: "var(--bg-card-elevated)",
                border: "1px solid var(--border-subtle)",
                padding: "12px 14px",
                borderRadius: "12px",
                fontSize: "13px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Lock size={16} color="#10B981" />
                <span>
                  {mfaEnabled
                    ? "سر المصادقة الثنائية مشفّر ومخفي أمنياً بعد التأكيد."
                    : "لم يتم تفعيل المصادقة الثنائية بعد. اضغط «إعادة ربط / تدوير» لإعدادها."}
                </span>
              </div>
              {mfaEnforcedByPolicy && (
                <span className="status-badge badge-green">إلزامية على خادم الإنتاج (ADMIN_MFA_REQUIRED)</span>
              )}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-yellow"
                onClick={openMfaRotateModal}
              >
                <ShieldCheck size={16} />
                {mfaEnabled ? "إعادة ربط / تدوير المصادقة الثنائية" : "إعداد وتفعيل المصادقة الثنائية"}
              </button>
              {!mfaEnforcedByPolicy && mfaEnabled && (
                <button
                  className="btn btn-danger"
                  disabled={mfaLoading}
                  onClick={() => void handleToggleMfa()}
                >
                  <Shield size={16} />
                  {mfaLoading ? "جارٍ الحفظ..." : "إيقاف المصادقة الثنائية"}
                </button>
              )}
              {serverStatus && (
                <span className="status-badge badge-slate">
                  <CheckCircle2 size={13} /> JWT: {serverStatus.security.jwt_access_minutes} دقيقة / {serverStatus.security.jwt_refresh_days} يوم • OTP: {serverStatus.security.otp_max_attempts} محاولات
                </span>
              )}
            </div>

            {mfaRotateOpen && (
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 9990,
                  background: "rgba(8, 15, 34, 0.62)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "16px",
                }}
                onClick={closeMfaRotateModal}
              >
                <div
                  className="panel-card"
                  style={{ width: "100%", maxWidth: "460px", gap: "14px" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="panel-header">
                    <h3 className="panel-title">
                      <ShieldCheck size={18} color="#FFC700" />
                      <span>تدوير / إعادة ربط المصادقة الثنائية (MFA)</span>
                    </h3>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      aria-label="إغلاق نافذة تدوير المصادقة"
                      style={{ padding: "4px 10px" }}
                      onClick={closeMfaRotateModal}
                    >
                      ×
                    </button>
                  </div>

                  {mfaRotateError && (
                    <div
                      role="alert"
                      style={{
                        padding: "10px 12px",
                        borderRadius: "10px",
                        background: "rgba(239, 68, 68, 0.14)",
                        border: "1px solid rgba(239, 68, 68, 0.4)",
                        color: "#EF4444",
                        fontSize: "13px",
                      }}
                    >
                      {mfaRotateError}
                    </div>
                  )}

                  {!mfaRotatePayload ? (
                    <>
                      <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.65 }}>
                        لحماية حسابك، يرجى إدخال كلمة المرور الحالية {mfaEnabled ? "ورمز المصادقة الثنائية الحالي " : ""}قبل توليد رمز QR جديد لمرة واحدة فقط.
                      </p>
                      <div className="settings-field">
                        <label>كلمة المرور الحالية</label>
                        <input
                          type="password"
                          className="form-control"
                          autoComplete="current-password"
                          value={mfaRotatePassword}
                          onChange={(e) => setMfaRotatePassword(e.target.value)}
                          placeholder="أدخل كلمة المرور الحالية"
                        />
                      </div>
                      {mfaEnabled && (
                        <div className="settings-field">
                          <label>رمز المصادقة الثنائية الحالي (6 أرقام)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            maxLength={6}
                            className="form-control"
                            style={{ textAlign: "center", letterSpacing: "4px", fontWeight: 800 }}
                            value={mfaRotateCurrentCode}
                            onChange={(e) => setMfaRotateCurrentCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            placeholder="000000"
                          />
                        </div>
                      )}
                      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                        <button type="button" className="btn btn-ghost" onClick={closeMfaRotateModal}>
                          إلغاء
                        </button>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          disabled={mfaRotateBusy}
                          onClick={() => void handleStartMfaRotation()}
                        >
                          {mfaRotateBusy ? "جارٍ التحقق..." : "توليد رمز QR جديد"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.65 }}>
                        امسح رمز QR التالي في تطبيق المصادقة (Google Authenticator / Authy). سيختفي هذا الرمز نهائياً بمجرد التأكيد ولن يُعرض مجدداً.
                      </p>
                      <div style={{ textAlign: "center", background: "#FFFFFF", padding: "14px", borderRadius: "14px" }}>
                        <img
                          src={mfaRotatePayload.qr_svg_data_uri}
                          alt="رمز QR لإعداد المصادقة الثنائية"
                          style={{ width: "210px", height: "210px", objectFit: "contain" }}
                        />
                      </div>
                      <div
                        style={{
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: "10px",
                          padding: "10px 12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          flexWrap: "wrap",
                        }}
                      >
                        <code dir="ltr" style={{ fontSize: "12.5px", fontWeight: 800, color: "#FFC700", letterSpacing: "1px" }}>
                          {mfaRotatePayload.totp_secret}
                        </code>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "4px 10px", fontSize: "12px" }}
                          onClick={() => {
                            void navigator.clipboard?.writeText(mfaRotatePayload.totp_secret);
                            notify("ok", "تم نسخ مفتاح الربط المؤقت.");
                          }}
                        >
                          <Copy size={13} /> نسخ
                        </button>
                      </div>
                      <div className="settings-field">
                        <label>أدخل رمز التحقق الجديد (6 أرقام) للتأكيد</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={6}
                          className="form-control"
                          style={{ textAlign: "center", letterSpacing: "4px", fontWeight: 800 }}
                          value={mfaRotateNewCode}
                          onChange={(e) => setMfaRotateNewCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="000000"
                        />
                      </div>
                      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                        <button type="button" className="btn btn-ghost" onClick={closeMfaRotateModal}>
                          إلغاء
                        </button>
                        <button
                          type="button"
                          className="btn btn-yellow"
                          disabled={mfaRotateBusy}
                          onClick={() => void handleConfirmMfaRotation()}
                        >
                          {mfaRotateBusy ? "جارٍ التأكيد..." : "تأكيد التدوير وإخفاء السر"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="panel-card">
            <h3 style={{ margin: 0, fontSize: "15.5px" }}>الجلسات النشطة لحسابك ({sessions.length})</h3>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المنصة</th>
                    <th>المعرف</th>
                    <th>الحالة</th>
                    <th>تاريخ الإنشاء</th>
                    <th>إنهاء</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td>{s.device_platform || "web"}</td>
                      <td>{s.device_id || "—"}</td>
                      <td>
                        <span className={`status-badge ${s.is_valid ? "badge-green" : "badge-red"}`}>
                          {s.is_valid ? "نشطة" : "ملغاة"}
                        </span>
                      </td>
                      <td>{new Date(s.created_at).toLocaleString("ar-IQ")}</td>
                      <td>
                        {s.is_valid && (
                          <button
                            className="btn btn-danger"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            onClick={() => void revokeSession(s.id)}
                          >
                            <Trash2 size={13} /> إنهاء
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 8: FEATURE FLAGS & SYSTEM REGISTRY ==================== */}
      {activeTab === "flags" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="panel-card">
            <div className="panel-header">
              <h3 className="panel-title">
                <Sliders size={18} color="#FFC700" />
                <span>مفاتيح الميزات (Feature Flags)</span>
              </h3>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المفتاح</th>
                    <th>الوصف</th>
                    <th>الحالة</th>
                    <th>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {flags
                    .slice((flagsPage - 1) * flagsPageSize, flagsPage * flagsPageSize)
                    .map((f) => (
                    <tr key={f.id}>
                      <td>
                        <strong>{f.description || f.key}</strong>{" "}
                        {f.is_security_protected && (
                          <span title="ميزة محمية أمنياً">
                            <Lock size={13} color="#FFC700" />
                          </span>
                        )}
                      </td>
                      <td>{f.is_security_protected ? "محمي بصلاحية أمنية" : "تشغيلي"}</td>
                      <td>
                        <span className={`status-badge ${f.is_enabled ? "badge-green" : "badge-slate"}`}>
                          {f.is_enabled ? "مفعّل" : "معطّل"}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-ghost"
                          style={{ padding: "4px 10px", fontSize: "12px" }}
                          onClick={() => void handleToggleFlag(f)}
                        >
                          {f.is_enabled ? "تعطيل" : "تفعيل"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: "12px" }}>
              <PaginationBar
                pagination={{
                  count: flags.length,
                  total_items: flags.length,
                  page: flagsPage,
                  page_size: flagsPageSize,
                  total_pages: Math.max(1, Math.ceil(flags.length / flagsPageSize)),
                  next: null,
                  previous: null,
                }}
                onPageChange={(p) => setFlagsPage(p)}
                onPageSizeChange={(sz) => {
                  setFlagsPageSize(sz);
                  setFlagsPage(1);
                }}
              />
            </div>
          </section>

          <section className="panel-card">
            <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
              <h3 style={{ margin: 0, fontSize: "15.5px" }}>
                سجل إعدادات النظام ({filteredSysSettings.length})
              </h3>
              <input
                className="form-control"
                style={{ maxWidth: "260px" }}
                placeholder="بحث بالوصف أو المعرّف..."
                value={sysSearch}
                onChange={(e) => {
                  setSysSearch(e.target.value);
                  setSysPage(1);
                }}
              />
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المعرّف</th>
                    <th>النطاق</th>
                    <th>الوصف</th>
                    <th>ملخص الإعداد</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSysSettings
                    .slice((sysPage - 1) * sysPageSize, sysPage * sysPageSize)
                    .map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.key}</strong>
                      </td>
                      <td>
                        <span className={`status-badge ${s.is_public ? "badge-green" : "badge-slate"}`}>
                          {s.is_public ? "عام" : "داخلي"}
                        </span>
                      </td>
                      <td>{s.description || "—"}</td>
                      <td>
                        <span className="status-badge badge-blue">
                          مضبوط ({Object.keys(s.value_json || {}).length} عنصر)
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: "12px" }}>
              <PaginationBar
                pagination={{
                  count: filteredSysSettings.length,
                  total_items: filteredSysSettings.length,
                  page: sysPage,
                  page_size: sysPageSize,
                  total_pages: Math.max(1, Math.ceil(filteredSysSettings.length / sysPageSize)),
                  next: null,
                  previous: null,
                }}
                onPageChange={(p) => setSysPage(p)}
                onPageSizeChange={(sz) => {
                  setSysPageSize(sz);
                  setSysPage(1);
                }}
              />
            </div>
          </section>
        </div>
      )}
        </>
      )}
    </div>
  );
}
