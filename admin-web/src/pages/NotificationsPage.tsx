import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpLeft,
  Bell,
  Bike,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  Inbox,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import {
  AutoTriggersTab,
  ScheduledCampaignsTab,
  sendAdvancedBroadcast,
  uploadNotificationImage,
} from "./NotificationsAdvancedTabs";
import type { DispatchZoneRecord } from "../types/api";
import type { NavSection } from "../components/AdminLayout";
import type {
  CityRecord,
  NotificationCampaignRecord,
  NotificationRecipientOption,
  NotificationRecord,
  NotificationSettingsRecord,
  NotificationStatsRecord,
  NotificationTemplateRecord,
  PaginationMeta,
  PlatformInboxAlert,
  PlatformInboxCategory,
  PlatformInboxResponse,
} from "../types/api";

const AUDIENCE_SEGMENTS = [
  { code: "ALL", label: "جميع المستخدمين", desc: "العملاء والمندوبون والتجار", icon: Users },
  { code: "CUSTOMER", label: "العملاء", desc: "حسابات الزبائن", icon: Users },
  { code: "VIP_CUSTOMER", label: "عملاء VIP والذهبي", desc: "أعلى مستويات الولاء", icon: Crown },
  { code: "RIDER", label: "جميع المندوبين", desc: "كل المناديب المسجلين", icon: UserCheck },
  { code: "ONLINE_RIDER", label: "المندوبون المتصلون", desc: "المتاحون حالياً على الخريطة", icon: Sparkles },
  { code: "MERCHANT_OWNER", label: "المطاعم والمتاجر", desc: "أصحاب المتاجر المشتركة", icon: Store },
  { code: "DIRECT_USERS", label: "مستخدمون محددون", desc: "اختيار فردي بالاسم أو الهاتف", icon: UserCheck },
];

const CHANNELS: Array<{ code: "PUSH" | "IN_APP" | "SMS"; label: string; sub: string; icon: typeof Smartphone }> = [
  { code: "PUSH", label: "إشعار فوري", sub: "إشعارات الهواتف الفورية", icon: Smartphone },
  { code: "IN_APP", label: "داخل التطبيق", sub: "تنبيه في صندوق التطبيق", icon: Bell },
  { code: "SMS", label: "رسالة نصية SMS", sub: "للتنبيهات العاجلة", icon: MessageSquare },
];

const PRIORITIES: Array<{ code: "NORMAL" | "HIGH" | "URGENT"; label: string; color: string }> = [
  { code: "NORMAL", label: "عادي", color: "#94A3B8" },
  { code: "HIGH", label: "مهم", color: "#FBBF24" },
  { code: "URGENT", label: "عاجل جداً", color: "#F87171" },
];

const ACTION_SCREENS = [
  { value: "", label: "بدون توجيه (فتح الرئيسية)" },
  { value: "/offers", label: "صفحة العروض والخصومات" },
  { value: "/orders", label: "صفحة الطلبات الحالية" },
  { value: "/wallet", label: "المحفظة والشحن" },
  { value: "/subscriptions", label: "باقات الاشتراك" },
  { value: "/support", label: "مركز الدعم والتذاكر" },
];

const QUICK_EMOJIS = ["🎉", "🔥", "⚡", "✅", "🛵", "🎁", "📢", "💳"];

const STATUS_AR: Record<string, { label: string; cls: string }> = {
  SENT: { label: "مُرسل", cls: "badge-green" },
  READ: { label: "مقروء", cls: "badge-green" },
  QUEUED: { label: "بالانتظار", cls: "badge-amber" },
  FAILED: { label: "فشل الإرسال", cls: "badge-red" },
};

const CHANNEL_AR: Record<string, string> = {
  PUSH: "إشعار فوري (Push)",
  IN_APP: "داخل التطبيق",
  SMS: "رسالة SMS",
};

const INBOX_CATEGORIES: Array<{
  code: "" | PlatformInboxCategory;
  label: string;
  icon: typeof Inbox;
}> = [
  { code: "", label: "كل الوارد", icon: Inbox },
  { code: "REPORTS", label: "البلاغات والشكاوى والنزاعات", icon: AlertTriangle },
  { code: "ORDERS", label: "الطلبات والتوصيل", icon: ShoppingBag },
  { code: "WALLETS", label: "تعبئة المحافظ والمالية", icon: Wallet },
  { code: "SUBSCRIPTIONS", label: "الاشتراكات والباقات", icon: CreditCard },
  { code: "RIDERS", label: "المناديب والوثائق", icon: Bike },
];

export function NotificationsPage({
  onNavigate,
  onInboxChanged,
}: {
  onNavigate?: (nav: NavSection) => void;
  onInboxChanged?: () => void;
} = {}) {
  const [tab, setTab] = useState<
    "inbox" | "compose" | "campaigns" | "scheduled" | "triggers" | "templates" | "logs" | "settings"
  >("inbox");
  const [inbox, setInbox] = useState<PlatformInboxResponse | null>(null);
  const [inboxCategory, setInboxCategory] = useState<"" | PlatformInboxCategory>("");
  const [inboxOnlyUnread, setInboxOnlyUnread] = useState(false);
  const [inboxOnlyAction, setInboxOnlyAction] = useState(false);
  const [inboxSearch, setInboxSearch] = useState("");
  const [inboxSort, setInboxSort] = useState<"priority" | "latest">("priority");
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [inboxPage, setInboxPage] = useState(1);
  const [inboxPageSize, setInboxPageSize] = useState(20);

  const [stats, setStats] = useState<NotificationStatsRecord | null>(null);
  const [campaigns, setCampaigns] = useState<NotificationCampaignRecord[]>([]);
  const [campaignsPagination, setCampaignsPagination] = useState<PaginationMeta | null>(null);
  const [campaignsPage, setCampaignsPage] = useState(1);
  const [campaignsPageSize, setCampaignsPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<NotificationTemplateRecord[]>([]);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [itemsPagination, setItemsPagination] = useState<PaginationMeta | null>(null);
  const [itemsPage, setItemsPage] = useState(1);
  const [itemsPageSize, setItemsPageSize] = useState(20);
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [zones, setZones] = useState<DispatchZoneRecord[]>([]);
  const [zoneFilter, setZoneFilter] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [scheduledFor, setScheduledFor] = useState("");
  const [settings, setSettings] = useState<NotificationSettingsRecord | null>(null);
  const [recipients, setRecipients] = useState<NotificationRecipientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Composer State
  const [audienceSegment, setAudienceSegment] = useState("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [channel, setChannel] = useState<"PUSH" | "IN_APP" | "SMS">("PUSH");
  const [priority, setPriority] = useState<"NORMAL" | "HIGH" | "URGENT">("NORMAL");
  const [actionUrl, setActionUrl] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Templates Modal & Search
  const [tplSearch, setTplSearch] = useState("");
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<NotificationTemplateRecord | null>(null);
  const [tplCode, setTplCode] = useState("");
  const [tplEventType, setTplEventType] = useState("");
  const [tplChannel, setTplChannel] = useState<"PUSH" | "SMS" | "IN_APP">("PUSH");
  const [tplTitleAr, setTplTitleAr] = useState("");
  const [tplBodyAr, setTplBodyAr] = useState("");
  const [tplTitleEn, setTplTitleEn] = useState("");
  const [tplBodyEn, setTplBodyEn] = useState("");
  const [tplActive, setTplActive] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);

  // Delivery Logs Filters
  const [logSearch, setLogSearch] = useState("");
  const [logChannelFilter, setLogChannelFilter] = useState("");
  const [logStatusFilter, setLogStatusFilter] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadInbox(silent = false, nextPage = inboxPage, nextPageSize = inboxPageSize) {
    if (!silent) setInboxLoading(true);
    setInboxError(null);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (inboxCategory) qs.set("category", inboxCategory);
      if (inboxOnlyUnread) qs.set("only_unread", "true");
      if (inboxOnlyAction) qs.set("only_action_required", "true");
      if (inboxSearch.trim()) qs.set("search", inboxSearch.trim());
      qs.set("sort", inboxSort);
      const data = await api.getPlatformInbox(qs.toString());
      setInbox(data);
      if (data.pagination) {
        setInboxPage(data.pagination.page);
        setInboxPageSize(data.pagination.page_size);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر تحميل واردة المنصة.";
      setInboxError(msg);
      if (!silent) showToast("error", msg);
    } finally {
      if (!silent) setInboxLoading(false);
    }
  }

  async function loadAll(
    silent = false,
    nextCampPage = campaignsPage,
    nextCampSize = campaignsPageSize,
    nextItemsPage = itemsPage,
    nextItemsSize = itemsPageSize
  ) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(nextItemsPage),
        page_size: String(nextItemsSize),
      });
      if (logSearch.trim()) qs.set("search", logSearch.trim());
      if (logChannelFilter) qs.set("channel", logChannelFilter);
      if (logStatusFilter) qs.set("status", logStatusFilter);

      const campQs = new URLSearchParams({
        page: String(nextCampPage),
        page_size: String(nextCampSize),
      });
      if (logSearch.trim()) campQs.set("search", logSearch.trim());
      if (logChannelFilter) campQs.set("channel", logChannelFilter);
      if (audienceSegment && audienceSegment !== "ALL") campQs.set("audience_segment", audienceSegment);

      const [stRes, campsPage, tpls, listPage, cfgRes] = await Promise.all([
        api.getNotificationStats().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
        api.getNotificationCampaignsPage(campQs.toString()),
        api.getNotificationTemplates(),
        api.getNotificationsPage(qs.toString()),
        api.getNotificationSettings().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
      ]);
      const secErrs: string[] = [];
      if (stRes.ok) setStats(stRes.v);
      else secErrs.push("إحصائيات الإشعارات");
      setCampaigns(campsPage.items);
      setCampaignsPagination(campsPage.pagination);
      setCampaignsPage(campsPage.pagination.page);
      setCampaignsPageSize(campsPage.pagination.page_size);
      setTemplates(tpls);
      setItems(listPage.items);
      setItemsPagination(listPage.pagination);
      setItemsPage(listPage.pagination.page);
      setItemsPageSize(listPage.pagination.page_size);
      if (cfgRes.ok) setSettings(cfgRes.v);
      else secErrs.push("إعدادات الإشعارات");
      if (secErrs.length > 0) {
        setLoadError(`تعذر تحميل: ${secErrs.join(" و")}.`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر تحميل مركز الإشعارات.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void api.getCities().then(setCities).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInbox(inbox !== null);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [inboxCategory, inboxOnlyUnread, inboxOnlyAction, inboxSearch, inboxSort]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll(items.length > 0);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [logSearch, logChannelFilter, logStatusFilter]);

  useEffect(() => {
    if (audienceSegment !== "DIRECT_USERS") return;
    const timer = window.setTimeout(() => {
      void api
        .getNotificationRecipients(recipientSearch.trim())
        .then(setRecipients)
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(timer);
  }, [audienceSegment, recipientSearch]);

  const sortedCities = useMemo(() => {
    return [...cities].sort((a, b) => {
      if (a.name_en === "Baghdad") return -1;
      if (b.name_en === "Baghdad") return 1;
      return a.name_ar.localeCompare(b.name_ar, "ar");
    });
  }, [cities]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.code.toLowerCase().includes(q) ||
        t.title_ar.toLowerCase().includes(q) ||
        t.body_ar.toLowerCase().includes(q)
    );
  }, [templates, tplSearch]);

  const estimatedRecipients = useMemo(() => {
    if (audienceSegment === "DIRECT_USERS") return selectedUserIds.length;
    return stats?.audience_counts?.[audienceSegment] ?? 0;
  }, [audienceSegment, selectedUserIds.length, stats]);

  function applyTemplateToComposer(tpl: NotificationTemplateRecord) {
    setChannel(tpl.channel);
    setTitleAr(tpl.title_ar);
    setBodyAr(tpl.body_ar);
    setTab("compose");
    showToast("success", `تمت تعبئة قالب «${tpl.title_ar}» في محرر البث.`);
  }

  useEffect(() => {
    void api
      .getDeliveryPricingAndZones()
      .then((pz) => setZones(Array.isArray(pz?.zones) ? pz.zones.filter((z) => z.is_active) : []))
      .catch(() => {});
  }, []);

  async function handleBroadcast(e: FormEvent) {
    e.preventDefault();
    if (!titleAr.trim() || !bodyAr.trim()) return;
    if (audienceSegment === "DIRECT_USERS" && selectedUserIds.length === 0) {
      showToast("error", "يرجى اختيار مستخدم واحد على الأقل عند استهداف مستخدمين محددين.");
      return;
    }
    const targetSummary =
      audienceSegment === "DIRECT_USERS"
        ? `${selectedUserIds.length} مستخدم محدد`
        : `الشريحة (${audienceSegment})`;
    const actionLabel = scheduledFor ? "جدولة" : "إرسال";
    if (!window.confirm(`تأكيد ${actionLabel} البث الجماعي بعنوان «${titleAr.trim()}» إلى ${targetSummary}؟`)) {
      return;
    }
    setSendingBroadcast(true);
    try {
      const selectedZone = zones.find((z) => z.id === zoneFilter);
      const res = await sendAdvancedBroadcast({
        audience_segment: audienceSegment,
        city_name: audienceSegment === "DIRECT_USERS" ? "" : cityFilter,
        zone_id: audienceSegment === "DIRECT_USERS" ? "" : zoneFilter,
        zone_name: selectedZone?.name_ar || "",
        user_ids: audienceSegment === "DIRECT_USERS" ? selectedUserIds : [],
        channel,
        priority,
        action_url: actionUrl,
        image_url: imageUrl.trim(),
        title_ar: titleAr.trim(),
        body_ar: bodyAr.trim(),
        scheduled_for: scheduledFor ? new Date(scheduledFor).toISOString() : "",
      });
      if (res.scheduled) {
        showToast("success", "تمت جدولة الحملة بنجاح وستُرسل تلقائياً في الموعد المحدد ⏰");
        setTab("scheduled");
      } else {
        showToast(
          "success",
          `تم إرسال الحملة بنجاح إلى ${res.sent_count ?? 0} مستلم (مرجع: ${res.batch_id ?? ""}).`
        );
      }
      setTitleAr("");
      setBodyAr("");
      setImageUrl("");
      setScheduledFor("");
      setZoneFilter("");
      if (audienceSegment === "DIRECT_USERS") setSelectedUserIds([]);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إرسال الإشعار.");
    } finally {
      setSendingBroadcast(false);
    }
  }

  async function handleResendCampaign(c: NotificationCampaignRecord) {
    try {
      const res = await api.resendNotificationCampaign(c.id);
      showToast("success", `تمت إعادة إرسال الحملة إلى ${res.sent_count} مستلم.`);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إعادة إرسال الحملة.");
    }
  }

  function openCreateTplModal() {
    setEditingTpl(null);
    setTplCode("");
    setTplEventType("ADMIN_PROMO");
    setTplChannel("PUSH");
    setTplTitleAr("");
    setTplBodyAr("");
    setTplTitleEn("");
    setTplBodyEn("");
    setTplActive(true);
    setTplModalOpen(true);
  }

  function openEditTplModal(t: NotificationTemplateRecord) {
    setEditingTpl(t);
    setTplCode(t.code);
    setTplEventType(t.event_type);
    setTplChannel(t.channel);
    setTplTitleAr(t.title_ar);
    setTplBodyAr(t.body_ar);
    setTplTitleEn(t.title_en || "");
    setTplBodyEn(t.body_en || "");
    setTplActive(t.is_active);
    setTplModalOpen(true);
  }

  async function handleSaveTemplate(e: FormEvent) {
    e.preventDefault();
    setSavingTpl(true);
    try {
      const payload = {
        code: tplCode.trim().toUpperCase(),
        event_type: (tplEventType.trim() || tplCode.trim()).toUpperCase(),
        channel: tplChannel,
        title_ar: tplTitleAr.trim(),
        body_ar: tplBodyAr.trim(),
        title_en: tplTitleEn.trim(),
        body_en: tplBodyEn.trim(),
        is_active: tplActive,
      };
      if (editingTpl) {
        await api.updateNotificationTemplate(editingTpl.id, payload);
        showToast("success", `تم تحديث قالب «${payload.code}».`);
      } else {
        await api.createNotificationTemplate(payload);
        showToast("success", `تم إنشاء قالب «${payload.code}» بنجاح.`);
      }
      setTplModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ القالب.");
    } finally {
      setSavingTpl(false);
    }
  }

  async function handleToggleTemplate(t: NotificationTemplateRecord) {
    await api.updateNotificationTemplate(t.id, { is_active: !t.is_active });
    await loadAll(true);
  }

  async function handleDeleteTemplate(t: NotificationTemplateRecord) {
    if (!window.confirm(`حذف قالب «${t.code}»؟`)) return;
    await api.deleteNotificationTemplate(t.id);
    showToast("success", `تم حذف القالب «${t.code}».`);
    await loadAll(true);
  }

  async function handleMarkRead(id: string) {
    await api.markNotificationRead(id);
    await loadAll(true);
  }

  async function handleRetry(id: string) {
    await api.retryNotification(id);
    showToast("success", "تمت إعادة إرسال الإشعار بنجاح.");
    await loadAll(true);
  }

  async function handleDeleteLog(id: string) {
    await api.deleteNotification(id);
    showToast("success", "تم حذف الإشعار من السجل.");
    await loadAll(true);
  }

  async function handleMarkInboxItemRead(alertKey: string) {
    await api.markPlatformInboxRead([alertKey]);
    await loadInbox(true);
    onInboxChanged?.();
  }

  async function handleOpenInboxAlert(alert: PlatformInboxAlert) {
    if (!alert.is_read) {
      try {
        await api.markPlatformInboxRead([alert.alert_key]);
        onInboxChanged?.();
      } catch {
        // continue navigation even if ack fails
      }
    }
    onNavigate?.(alert.target_nav as NavSection);
  }

  async function handleMarkAllRead() {
    const [outRes, inRes] = await Promise.all([
      api.markAllNotificationsRead(),
      api.markAllPlatformInboxRead(),
    ]);
    showToast(
      "success",
      `تم تحديد ${inRes.marked_count} تنبيه وارد و${outRes.marked_count} إشعار مرسل كمقروء.`
    );
    await Promise.all([loadAll(true), loadInbox(true)]);
    onInboxChanged?.();
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const saved = await api.updateNotificationSettings(settings);
      setSettings(saved);
      showToast("success", "تم حفظ إعدادات القنوات والأتمتة التلقائية بنجاح.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSavingSettings(false);
    }
  }

  const activeAudienceMeta = AUDIENCE_SEGMENTS.find((s) => s.code === audienceSegment) ?? AUDIENCE_SEGMENTS[0];
  const smsParts = Math.max(1, Math.ceil(bodyAr.length / 70));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && <div className={`toast-banner ${toast.kind}`}>{toast.text}</div>}

      {/* Top 4 Executive KPI Cards */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-red">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">إشعارات المنصة الواردة</span>
            <Inbox size={20} />
          </div>
          <div className="kpi-value">
            {(inbox?.summary.unread_count ?? 0).toLocaleString("en-US")} غير مقروء
          </div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            تحتاج إجراء الآن: {inbox?.summary.action_required_count ?? 0} · عاجلة:{" "}
            {inbox?.summary.urgent_count ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-blue">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">الإشعارات الصادرة للمستخدمين</span>
            <Send size={20} />
          </div>
          <div className="kpi-value">{(stats?.total_notifications ?? items.length).toLocaleString("en-US")}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            اليوم: {stats?.sent_today_count ?? 0} · آخر 7 أيام: {stats?.sent_last_7_days_count ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">معدل قراءة الإشعارات الصادرة</span>
            <CheckCheck size={20} />
          </div>
          <div className="kpi-value">{stats?.read_rate_percent ?? 0}%</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            مقروء: {stats?.read_count ?? 0} · غير مقروء: {stats?.unread_count ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">الحملات والقوالب والقنوات</span>
            <Megaphone size={20} />
          </div>
          <div className="kpi-value">{stats?.total_campaigns ?? campaigns.length} حملة</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            قوالب فعالة: {stats?.active_templates ?? 0} · أجهزة Push المسجلة: {stats?.active_device_tokens ?? 0} · تسليمات Push: {stats?.by_channel?.PUSH ?? 0}
          </div>
        </div>
      </section>

      {/* Main Studio Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <h2 className="panel-title">
            <Bell size={19} color="#FFC700" />
            <span>مركز الإشعارات الواردة للمنصة والحملات</span>
          </h2>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-yellow" onClick={openCreateTplModal}>
              <Plus size={15} /> قالب جديد
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void handleMarkAllRead()}>
              <CheckCheck size={15} /> تحديد الكل كمقروء
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void api.downloadNotificationsCsv()}
            >
              <Download size={15} /> تصدير السجل CSV
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                void loadAll();
                void loadInbox();
              }}
            >
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {[
            {
              id: "inbox",
              label: `الواردة للمنصة (${inbox?.summary.total_count ?? 0})`,
              badge: inbox?.summary.unread_count ?? 0,
            },
            { id: "compose", label: "إرسال وبث للمستخدمين", badge: 0 },
            { id: "campaigns", label: `سجل الحملات (${campaigns.length})`, badge: 0 },
            { id: "scheduled", label: "الحملات المجدولة ⏰", badge: 0 },
            { id: "triggers", label: "الإشعارات التلقائية ⚡", badge: 0 },
            { id: "templates", label: `قوالب الإشعارات (${templates.length})`, badge: 0 },
            { id: "logs", label: `سجل التسليم الصادر (${items.length})`, badge: 0 },
            { id: "settings", label: "إعدادات القنوات والأتمتة", badge: 0 },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn ${tab === t.id ? "btn-yellow" : "btn-ghost"}`}
              style={{ padding: "6px 12px", fontSize: "12.5px" }}
              onClick={() => setTab(t.id as typeof tab)}
            >
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span
                  style={{
                    background: "#EF4444",
                    color: "#FFFFFF",
                    borderRadius: "999px",
                    padding: "1px 7px",
                    fontSize: "11px",
                    fontWeight: 800,
                  }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {loading && items.length === 0 && templates.length === 0 && !inbox ? (
          <div style={{ padding: "32px 0", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل مركز الإشعارات...
          </div>
        ) : (
          <>
            {/* ==================== TAB 0: PLATFORM INCOMING ALERTS INBOX ==================== */}
            {tab === "inbox" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    fontSize: "13px",
                    color: "var(--text-secondary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <span>
                    هنا تصل وتُجمع تلقائياً كافة الإشعارات الواردة للإدارة: البلاغات والشكاوى والنزاعات، الطلبات الجديدة أو الملغاة، طلبات تعبئة المحافظ، تفعيل الاشتراكات، ومستندات المناديب.
                  </span>
                  <button
                    type="button"
                    className={`reports-preset-chip ${inboxOnlyAction ? "active" : ""}`}
                    onClick={() => setInboxOnlyAction((v) => !v)}
                  >
                    تحتاج إجراء الآن فقط ({inbox?.summary.action_required_count ?? 0})
                  </button>
                </div>

                {/* Category Filter Pills */}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {INBOX_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const counts =
                      cat.code === ""
                        ? {
                            total: inbox?.summary.total_count ?? 0,
                            unread: inbox?.summary.unread_count ?? 0,
                          }
                        : inbox?.summary.by_category?.[cat.code] ?? { total: 0, unread: 0 };
                    const isActive = inboxCategory === cat.code;
                    return (
                      <button
                        key={cat.code || "ALL"}
                        type="button"
                        className={`reports-preset-chip ${isActive ? "active" : ""}`}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                        onClick={() => setInboxCategory(cat.code)}
                      >
                        <Icon size={14} />
                        <span>
                          {cat.label} ({counts.total})
                        </span>
                        {counts.unread > 0 && (
                          <span
                            style={{
                              background: isActive ? "#0D1B3E" : "#EF4444",
                              color: isActive ? "#FFC700" : "#FFFFFF",
                              borderRadius: "999px",
                              padding: "1px 6px",
                              fontSize: "10.5px",
                            }}
                          >
                            {counts.unread}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Search + Filter Controls */}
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
                      placeholder="ابحث برقم الطلب، اسم العميل/المندوب، رقم الهاتف، أو المرجع..."
                      value={inboxSearch}
                      onChange={(e) => setInboxSearch(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className={`btn ${inboxOnlyUnread ? "btn-yellow" : "btn-ghost"}`}
                    onClick={() => setInboxOnlyUnread((v) => !v)}
                  >
                    غير المقروءة فقط
                  </button>
                  <select
                    className="search-input"
                    style={{ minWidth: "160px" }}
                    value={inboxSort}
                    onChange={(e) => setInboxSort(e.target.value as "priority" | "latest")}
                  >
                    <option value="priority">الأهمية والأحدث أولاً</option>
                    <option value="latest">الأحدث زمنياً</option>
                  </select>
                </div>

                {inboxError && (
                  <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <span>تعذر تحميل واردة المنصة: {inboxError}</span>
                    <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadInbox(false)}>
                      إعادة المحاولة
                    </button>
                  </div>
                )}

                {/* Alerts Stream */}
                {inboxLoading && !inbox ? (
                  <div style={{ padding: "24px", textAlign: "center", color: "var(--text-secondary)" }}>
                    جارٍ جلب الإشعارات الواردة للمنصة...
                  </div>
                ) : !inbox || inbox.items.length === 0 ? (
                  <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
                    لا توجد إشعارات واردة مطابقة للفلتر الحالي.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {inbox.items.map((alert) => {
                      const cls =
                        alert.severity === "URGENT" && alert.requires_action
                          ? "urgent"
                          : !alert.is_read
                            ? "unread"
                            : "";
                      return (
                        <div key={alert.alert_key} className={`inbox-alert-card ${cls}`}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px", flex: 1, minWidth: "240px" }}>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                              <span
                                className={`status-badge ${
                                  alert.severity === "URGENT"
                                    ? "badge-red"
                                    : alert.requires_action
                                      ? "badge-amber"
                                      : "badge-blue"
                                }`}
                              >
                                {alert.category_ar}
                              </span>
                              <span
                                className={`status-badge ${
                                  alert.requires_action ? "badge-amber" : "badge-green"
                                }`}
                              >
                                {alert.status_ar}
                              </span>
                              {!alert.is_read && (
                                <span className="status-badge badge-red">جديد</span>
                              )}
                              {alert.amount_iqd !== null && (
                                <span className="status-badge badge-slate">
                                  {alert.amount_iqd.toLocaleString("en-US")} د.ع
                                </span>
                              )}
                              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                                {new Date(alert.created_at).toLocaleString("ar-IQ")}
                              </span>
                            </div>

                            <div style={{ fontSize: "14.5px", fontWeight: 800 }}>
                              {alert.title_ar}
                            </div>
                            <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                              {alert.body_ar}
                            </div>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                              الطرف المعني: {alert.actor_name}
                              {alert.actor_phone ? ` (${alert.actor_phone})` : ""}
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                            {!alert.is_read && (
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "6px 10px", fontSize: "12.5px" }}
                                onClick={() => void handleMarkInboxItemRead(alert.alert_key)}
                              >
                                <CheckCheck size={14} /> تحديد كمقروء
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-yellow"
                              style={{ padding: "7px 13px", fontSize: "12.5px" }}
                              onClick={() => void handleOpenInboxAlert(alert)}
                            >
                              <ArrowUpLeft size={14} /> فتح ومعالجة
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <PaginationBar
                  pagination={inbox?.pagination ?? null}
                  loading={inboxLoading}
                  onPageChange={(p) => void loadInbox(false, p, inboxPageSize)}
                  onPageSizeChange={(ps) => void loadInbox(false, 1, ps)}
                />
              </div>
            )}

            {/* ==================== TAB 1: COMPOSE + LIVE PREVIEW ==================== */}
            {tab === "compose" && (
              <div className="notif-studio-grid">
                <form onSubmit={handleBroadcast} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  {/* Fill from Template */}
                  {templates.length > 0 && (
                    <div className="form-field">
                      <label className="form-label">تعبئة سريعة من قالب محفوظ (اختياري)</label>
                      <select
                        className="form-control"
                        value=""
                        onChange={(e) => {
                          const found = templates.find((x) => x.id === e.target.value);
                          if (found) applyTemplateToComposer(found);
                        }}
                      >
                        <option value="">اختر قالباً لتعبئة العنوان والنص تلقائياً...</option>
                        {templates
                          .filter((t) => t.is_active)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              [{t.code}] {t.title_ar}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {/* Audience Segmentation */}
                  <div className="form-field">
                    <label className="form-label">الجمهور المستهدف *</label>
                    <div className="notif-audience-grid">
                      {AUDIENCE_SEGMENTS.map((seg) => {
                        const Icon = seg.icon;
                        const cnt =
                          seg.code === "DIRECT_USERS"
                            ? selectedUserIds.length
                            : stats?.audience_counts?.[seg.code];
                        return (
                          <button
                            key={seg.code}
                            type="button"
                            className={`notif-audience-card ${audienceSegment === seg.code ? "active" : ""}`}
                            onClick={() => setAudienceSegment(seg.code)}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                              <Icon size={14} color="#FFC700" />
                              {cnt !== undefined && (
                                <span style={{ fontSize: "11px", fontWeight: 800, color: "#FFC700" }}>
                                  {cnt}
                                </span>
                              )}
                            </div>
                            <strong style={{ fontSize: "12.5px" }}>{seg.label}</strong>
                            <span style={{ fontSize: "10.5px", color: "var(--text-secondary)" }}>{seg.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct Users Selector OR Governorate Filter */}
                  {audienceSegment === "DIRECT_USERS" ? (
                    <div className="panel-card" style={{ padding: "12px", gap: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "12.5px" }}>
                          تحديد المستلمين ({selectedUserIds.length} مختار)
                        </strong>
                        {selectedUserIds.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "2px 8px", fontSize: "11px" }}
                            onClick={() => setSelectedUserIds([])}
                          >
                            مسح التحديد
                          </button>
                        )}
                      </div>
                      <input
                        className="form-control"
                        style={{ minHeight: "36px" }}
                        placeholder="ابحث بالاسم أو رقم الهاتف لإضافة مستلمين..."
                        value={recipientSearch}
                        onChange={(e) => setRecipientSearch(e.target.value)}
                      />
                      <div style={{ maxHeight: "160px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "4px" }}>
                        {recipients.map((u) => {
                          const checked = selectedUserIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "6px 8px",
                                borderRadius: "8px",
                                background: checked ? "rgba(255, 199, 0, 0.12)" : "var(--bg-card-elevated)",
                                cursor: "pointer",
                                fontSize: "12px",
                              }}
                            >
                              <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedUserIds((prev) =>
                                      e.target.checked ? [...prev, u.id] : prev.filter((x) => x !== u.id)
                                    )
                                  }
                                />
                                <strong>{u.full_name}</strong>
                              </span>
                              <span style={{ direction: "ltr", color: "var(--text-secondary)" }}>{u.phone}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">تصفية حسب المحافظة (اختياري)</label>
                        <select
                          className="form-control"
                          value={cityFilter}
                          onChange={(e) => setCityFilter(e.target.value)}
                        >
                          <option value="">كل المحافظات العراقية</option>
                          {sortedCities.map((c) => (
                            <option key={c.id} value={c.name_ar}>
                              {c.name_ar}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label className="form-label">الاستهداف حسب الزون (اختياري)</label>
                        <select
                          className="form-control"
                          value={zoneFilter}
                          onChange={(e) => setZoneFilter(e.target.value)}
                        >
                          <option value="">كل الزونات والمناطق</option>
                          {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                              زون {z.name_ar} ({z.radius_km} كم)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label className="form-label">توجيه عند النقر داخل التطبيق (Deep Link)</label>
                        <select
                          className="form-control"
                          value={actionUrl}
                          onChange={(e) => setActionUrl(e.target.value)}
                        >
                          {ACTION_SCREENS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                          <option value="jeebli://offers">صفحة العروض والكوبونات</option>
                          <option value="jeebli://vip">عضوية جيبلي بلس VIP</option>
                          <option value="jeebli://orders">طلباتي</option>
                          <option value="jeebli://cart">سلة المشتريات</option>
                          <option value="jeebli://wallet">محفظة جيبلي</option>
                        </select>
                      </div>
                      <div className="form-field">
                        <label className="form-label">جدولة الإرسال (اتركه فارغاً للإرسال الفوري)</label>
                        <input
                          type="datetime-local"
                          className="form-control"
                          style={{ direction: "ltr" }}
                          value={scheduledFor}
                          onChange={(e) => setScheduledFor(e.target.value)}
                        />
                      </div>
                      <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                        <label className="form-label">صورة مرفقة مع الإشعار (اختياري — تظهر في التطبيق)</label>
                        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                          <input
                            className="form-control"
                            style={{ flex: 1, minWidth: "200px", direction: "ltr" }}
                            placeholder="ارفع صورة أو الصق رابط صورة..."
                            value={imageUrl}
                            onChange={(e) => setImageUrl(e.target.value)}
                          />
                          <label className="btn btn-ghost" style={{ cursor: "pointer", margin: 0 }}>
                            {uploadingImg ? "جاري الرفع..." : "رفع صورة"}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              style={{ display: "none" }}
                              onChange={async (ev) => {
                                const f = ev.target.files?.[0];
                                if (!f) return;
                                setUploadingImg(true);
                                try {
                                  const url = await uploadNotificationImage(f);
                                  setImageUrl(url);
                                  showToast("success", "تم رفع صورة الإشعار بنجاح ✅");
                                } catch (err) {
                                  showToast("error", err instanceof Error ? err.message : "فشل رفع الصورة.");
                                } finally {
                                  setUploadingImg(false);
                                }
                              }}
                            />
                          </label>
                          {imageUrl && (
                            <img
                              src={imageUrl}
                              alt=""
                              style={{ width: 54, height: 38, borderRadius: 8, objectFit: "cover", border: "1px solid var(--border-subtle)" }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Channel & Priority */}
                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">قناة الإرسال</label>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {CHANNELS.map((ch) => {
                          const Icon = ch.icon;
                          return (
                            <button
                              key={ch.code}
                              type="button"
                              className={`quick-amount-chip ${channel === ch.code ? "active" : ""}`}
                              style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
                              onClick={() => setChannel(ch.code)}
                            >
                              <Icon size={12} /> {ch.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="form-field">
                      <label className="form-label">درجة الأهمية</label>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {PRIORITIES.map((p) => (
                          <button
                            key={p.code}
                            type="button"
                            className={`quick-amount-chip ${priority === p.code ? "active" : ""}`}
                            onClick={() => setPriority(p.code)}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Title & Body + Emojis */}
                  <div className="form-field">
                    <label className="form-label">عنوان الإشعار *</label>
                    <input
                      className="form-control"
                      placeholder="مثلاً: خصم 25% على جميع طلبات الغداء اليوم!"
                      value={titleAr}
                      onChange={(e) => setTitleAr(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
                      <label className="form-label" style={{ margin: 0 }}>نص الإشعار *</label>
                      <div style={{ display: "flex", gap: "4px" }}>
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "2px 6px", fontSize: "13px" }}
                            onClick={() => setBodyAr((prev) => `${prev}${prev ? " " : ""}${em}`)}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      className="form-control"
                      style={{ minHeight: "88px" }}
                      placeholder="اكتب محتوى الرسالة الواضحة للمستلمين..."
                      value={bodyAr}
                      onChange={(e) => setBodyAr(e.target.value)}
                      required
                    />
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", display: "flex", justifyContent: "space-between" }}>
                      <span>عدد الأحرف: {bodyAr.length}</span>
                      {channel === "SMS" && <span>تقدير رسائل SMS العربية: {smsParts} رسالة</span>}
                    </div>
                  </div>

                  <button type="submit" className="btn btn-yellow" disabled={sendingBroadcast}>
                    <Send size={15} />
                    {sendingBroadcast
                      ? "جارٍ إرسال الحملة..."
                      : cityFilter && audienceSegment !== "DIRECT_USERS"
                        ? `إرسال إلى ${activeAudienceMeta.label} (${cityFilter})`
                        : `إرسال الآن (${estimatedRecipients} مستلم متوقع)`}
                  </button>
                </form>

                {/* Live Mobile Phone Preview */}
                <div className="notif-phone-frame">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "#94A3B8" }}>
                    <span>معاينة حية على هاتف المستلم</span>
                    <span className="status-badge badge-amber" style={{ fontSize: "10px" }}>
                      {CHANNEL_AR[channel]}
                    </span>
                  </div>

                  <div className="notif-phone-banner">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                        <span
                          style={{
                            width: "22px",
                            height: "22px",
                            borderRadius: "6px",
                            background: "#FFC700",
                            color: "#0D1B3E",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 900,
                            fontSize: "11px",
                          }}
                        >
                          ج
                        </span>
                        <strong style={{ fontSize: "12px", color: "#FFC700" }}>جيبلي | JEEBLI</strong>
                      </div>
                      <span style={{ fontSize: "10.5px", color: "#94A3B8" }}>الآن</span>
                    </div>

                    <div style={{ fontWeight: 800, fontSize: "14px", marginTop: "2px" }}>
                      {titleAr.trim() || "عنوان الإشعار سيظهر هنا..."}
                    </div>
                    <div style={{ fontSize: "12.5px", color: "#CBD5E1", lineHeight: 1.55 }}>
                      {bodyAr.trim() || "محتوى الإشعار وتفاصيل العرض أو التنبيه ستظهر للمستخدم بهذا الشكل."}
                    </div>

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                      <span className="status-badge badge-slate" style={{ fontSize: "10px" }}>
                        الأهمية: {PRIORITIES.find((p) => p.code === priority)?.label}
                      </span>
                      {actionUrl && (
                        <span className="status-badge badge-green" style={{ fontSize: "10px" }}>
                          توجيه: {actionUrl}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: "11.5px", color: "#94A3B8", padding: "6px 8px", borderRadius: "10px", background: "rgba(255,255,255,0.03)" }}>
                    <div><strong>الشريحة:</strong> {activeAudienceMeta.label}</div>
                    {cityFilter && audienceSegment !== "DIRECT_USERS" && (
                      <div><strong>المحافظة:</strong> {cityFilter}</div>
                    )}
                    <div><strong>العدد التقديري:</strong> {estimatedRecipients} مستخدم</div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: CAMPAIGNS HISTORY ==================== */}
            {tab === "campaigns" && (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الحملة والمحتوى</th>
                      <th>الجمهور المستهدف</th>
                      <th>القناة والأهمية</th>
                      <th>المُرسل ومعدل القراءة</th>
                      <th>التاريخ والمرسل</th>
                      <th>إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                          لا توجد حملات بث مسجلة حتى الآن. أرسل أول حملة من تبويب «بث وإرسال إشعار».
                        </td>
                      </tr>
                    ) : (
                      campaigns.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <strong>{c.title_ar}</strong>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", maxWidth: "280px" }}>
                              {c.body_ar}
                            </div>
                          </td>
                          <td>
                            <span className="status-badge badge-amber">{c.audience_label}</span>
                          </td>
                          <td>
                            <div>{CHANNEL_AR[c.channel] || c.channel}</div>
                            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                              الأهمية: {PRIORITIES.find((p) => p.code === c.priority)?.label || c.priority}
                            </div>
                          </td>
                          <td>
                            <div>
                              <strong>{c.sent_count}</strong> مستلم ({c.read_count} مقروء · {c.read_rate_percent}%)
                            </div>
                            <div className="notif-read-bar" style={{ marginTop: "4px" }}>
                              <div className="notif-read-fill" style={{ width: `${Math.min(100, c.read_rate_percent)}%` }} />
                            </div>
                          </td>
                          <td style={{ fontSize: "11.5px" }}>
                            <div>{c.created_by_name}</div>
                            <div style={{ color: "var(--text-secondary)" }}>
                              {new Date(c.created_at).toLocaleString("ar-IQ")}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="btn btn-yellow"
                                style={{ padding: "4px 9px", fontSize: "11.5px" }}
                                onClick={() => void handleResendCampaign(c)}
                              >
                                <RotateCcw size={12} /> إعادة بث
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 9px", fontSize: "11.5px" }}
                                onClick={() => {
                                  setTitleAr(c.title_ar);
                                  setBodyAr(c.body_ar);
                                  setChannel(c.channel);
                                  setAudienceSegment(c.audience_segment);
                                  setTab("compose");
                                }}
                              >
                                تحرير
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                {loadError && (
                  <div className="toast-banner error" role="alert" style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <span>تعذر تحميل الحملات: {loadError}</span>
                    <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll(false)}>
                      إعادة المحاولة
                    </button>
                  </div>
                )}
                <div style={{ marginTop: "10px" }}>
                  <PaginationBar
                    pagination={campaignsPagination}
                    loading={loading}
                    onPageChange={(p) => void loadAll(false, p, campaignsPageSize)}
                    onPageSizeChange={(ps) => void loadAll(false, 1, ps)}
                  />
                </div>
              </div>
            )}

            {/* ==================== TAB 3: TEMPLATES ==================== */}
            {tab === "templates" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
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
                      placeholder="بحث بالكود أو العنوان أو النص..."
                      value={tplSearch}
                      onChange={(e) => setTplSearch(e.target.value)}
                    />
                  </div>
                  <button type="button" className="btn btn-yellow" onClick={openCreateTplModal}>
                    <Plus size={15} /> إضافة قالب جديد
                  </button>
                </div>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الكود والحدث</th>
                      <th>القناة</th>
                      <th>العنوان والنص</th>
                      <th>الحالة</th>
                      <th>إدارة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTemplates.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                          لا توجد قوالب مطابقة.
                        </td>
                      </tr>
                    ) : (
                      filteredTemplates.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <strong style={{ direction: "ltr", display: "inline-block" }}>{t.code}</strong>
                            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{t.event_type}</div>
                          </td>
                          <td>{CHANNEL_AR[t.channel] || t.channel}</td>
                          <td>
                            <strong>{t.title_ar}</strong>
                            <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{t.body_ar}</div>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`status-badge ${t.is_active ? "badge-green" : "badge-slate"}`}
                              style={{ border: "none", cursor: "pointer" }}
                              onClick={() => void handleToggleTemplate(t)}
                            >
                              {t.is_active ? "فعال" : "معطل"}
                            </button>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "5px" }}>
                              <button
                                type="button"
                                className="btn btn-yellow"
                                style={{ padding: "4px 9px", fontSize: "11px" }}
                                onClick={() => applyTemplateToComposer(t)}
                              >
                                استخدام للبث
                              </button>
                              <button
                                type="button"
                                className="icon-action-btn"
                                title="تعديل"
                                onClick={() => openEditTplModal(t)}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-action-btn danger"
                                title="حذف"
                                onClick={() => void handleDeleteTemplate(t)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* ==================== TAB 4: DELIVERY LOGS ==================== */}
            {tab === "logs" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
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
                      placeholder="بحث بالمستلم، الهاتف، العنوان أو المحتوى..."
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "145px" }}
                    value={logChannelFilter}
                    onChange={(e) => setLogChannelFilter(e.target.value)}
                  >
                    <option value="">كل القنوات</option>
                    <option value="PUSH">إشعار فوري (Push)</option>
                    <option value="IN_APP">داخل التطبيق</option>
                    <option value="SMS">SMS</option>
                  </select>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "145px" }}
                    value={logStatusFilter}
                    onChange={(e) => setLogStatusFilter(e.target.value)}
                  >
                    <option value="">كل الحالات</option>
                    <option value="SENT">مُرسل</option>
                    <option value="READ">مقروء</option>
                    <option value="FAILED">فشل الإرسال</option>
                    <option value="QUEUED">بالانتظار</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المستلم</th>
                        <th>القناة والأهمية</th>
                        <th>العنوان والمحتوى</th>
                        <th>الحالة</th>
                        <th>التاريخ</th>
                        <th>إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                            لا توجد إشعارات مطابقة للتصفية الحالية.
                          </td>
                        </tr>
                      ) : (
                        items.map((n) => {
                          const stMeta = STATUS_AR[n.status] ?? { label: n.status, cls: "badge-slate" };
                          return (
                            <tr key={n.id}>
                              <td>
                                <strong>{n.user_name || "مستخدم"}</strong>
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "start" }}>
                                  {n.user_phone}
                                </div>
                              </td>
                              <td>
                                <div style={{ fontSize: "12px", fontWeight: 700 }}>{n.channel}</div>
                                {n.priority && n.priority !== "NORMAL" && (
                                  <span className="status-badge badge-amber" style={{ fontSize: "10px" }}>
                                    {n.priority === "URGENT" ? "عاجل" : "مهم"}
                                  </span>
                                )}
                              </td>
                              <td>
                                <strong>{n.title_ar}</strong>
                                <div style={{ fontSize: "12px", color: "var(--text-secondary)", maxWidth: "320px" }}>
                                  {n.body_ar}
                                </div>
                              </td>
                              <td>
                                <span className={`status-badge ${stMeta.cls}`}>{stMeta.label}</span>
                              </td>
                              <td style={{ fontSize: "11.5px" }}>
                                {new Date(n.created_at).toLocaleString("ar-IQ")}
                              </td>
                              <td>
                                <div style={{ display: "flex", gap: "5px" }}>
                                  {n.status !== "READ" && (
                                    <button
                                      type="button"
                                      className="btn btn-ghost"
                                      style={{ padding: "3px 8px", fontSize: "11px" }}
                                      onClick={() => void handleMarkRead(n.id)}
                                      title="تحديد كمقروء"
                                    >
                                      <CheckCircle2 size={12} />
                                    </button>
                                  )}
                                  {n.status === "FAILED" && (
                                    <button
                                      type="button"
                                      className="btn btn-yellow"
                                      style={{ padding: "3px 8px", fontSize: "11px" }}
                                      onClick={() => void handleRetry(n.id)}
                                      title="إعادة الإرسال"
                                    >
                                      <RotateCcw size={12} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="icon-action-btn danger"
                                    title="حذف"
                                    onClick={() => void handleDeleteLog(n.id)}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  pagination={itemsPagination}
                  loading={loading}
                  onPageChange={(p) => void loadAll(false, campaignsPage, campaignsPageSize, p, itemsPageSize)}
                  onPageSizeChange={(ps) => void loadAll(false, campaignsPage, campaignsPageSize, 1, ps)}
                />
              </div>
            )}

            {/* ==================== TAB: SCHEDULED CAMPAIGNS ==================== */}
            {tab === "scheduled" && (
              <ScheduledCampaignsTab
                onToast={showToast}
                onRefreshParent={() => void loadAll(true)}
              />
            )}

            {/* ==================== TAB: AUTO-TRIGGERS ==================== */}
            {tab === "triggers" && <AutoTriggersTab onToast={showToast} />}

            {/* ==================== TAB 5: CHANNEL & AUTOMATION SETTINGS ==================== */}
            {tab === "settings" && settings && (
              <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div className="form-grid-2">
                  <div className="finance-channel-card">
                    <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <Settings size={15} color="#FFC700" /> قنوات الإرسال وساعات الهدوء
                    </strong>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                      <input
                        type="checkbox"
                        checked={settings.push_enabled}
                        onChange={(e) => setSettings({ ...settings, push_enabled: e.target.checked })}
                      />
                      تفعيل إشعارات Push الفورية للهواتف
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                      <input
                        type="checkbox"
                        checked={settings.in_app_enabled}
                        onChange={(e) => setSettings({ ...settings, in_app_enabled: e.target.checked })}
                      />
                      تفعيل التنبيهات داخل التطبيق
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                      <input
                        type="checkbox"
                        checked={settings.sms_enabled}
                        onChange={(e) => setSettings({ ...settings, sms_enabled: e.target.checked })}
                      />
                      تفعيل بوابة رسائل SMS
                    </label>
                    <div className="form-field">
                      <label className="form-label">معرّف المرسل في الرسائل النصية</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={settings.sms_sender_id}
                        onChange={(e) => setSettings({ ...settings, sms_sender_id: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="finance-channel-card">
                    <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <Bell size={15} color="#FFC700" /> التنبيهات التلقائية لأحداث النظام
                    </strong>
                    {[
                      { key: "auto_notify_order_status", label: "إشعار العميل والمندوب بتحديثات حالة الطلب" },
                      { key: "auto_notify_wallet_topup", label: "إشعار فوري عند تعبئة المحفظة (زين كاش / ماستر)" },
                      { key: "auto_notify_subscription_expiry", label: "تذكير المندوب قبل انتهاء باقة الاشتراك" },
                      { key: "auto_notify_rider_docs", label: "إشعار المندوب عند اعتماد أو رفض المستندات" },
                      { key: "auto_notify_delayed_order", label: "تنبيهات تأخير استقبال أو توصيل الطلبات" },
                    ].map((item) => (
                      <label key={item.key} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(settings[item.key as keyof NotificationSettingsRecord])}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              [item.key]: e.target.checked,
                            } as NotificationSettingsRecord)
                          }
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="finance-channel-card">
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={settings.quiet_hours_enabled}
                      onChange={(e) => setSettings({ ...settings, quiet_hours_enabled: e.target.checked })}
                    />
                    تفعيل ساعات الهدوء الليلية للإشعارات الترويجية
                  </label>
                  {settings.quiet_hours_enabled && (
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">بداية الهدوء</label>
                        <input
                          type="time"
                          className="form-control"
                          style={{ direction: "ltr" }}
                          value={settings.quiet_hours_start}
                          onChange={(e) => setSettings({ ...settings, quiet_hours_start: e.target.value })}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">نهاية الهدوء</label>
                        <input
                          type="time"
                          className="form-control"
                          style={{ direction: "ltr" }}
                          value={settings.quiet_hours_end}
                          onChange={(e) => setSettings({ ...settings, quiet_hours_end: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button type="submit" className="btn btn-yellow" disabled={savingSettings}>
                  <CheckCircle2 size={15} /> {savingSettings ? "جارٍ الحفظ..." : "حفظ إعدادات الإشعارات"}
                </button>
              </form>
            )}
          </>
        )}
      </section>

      {/* ==================== TEMPLATE CREATE / EDIT MODAL ==================== */}
      {tplModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 80 }} onClick={() => setTplModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveTemplate} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px" }}>
                  {editingTpl ? `تعديل قالب: ${editingTpl.code}` : "إضافة قالب إشعار جديد"}
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setTplModalOpen(false)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">كود القالب *</label>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="PROMO_WEEKEND"
                      value={tplCode}
                      onChange={(e) => setTplCode(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">القناة *</label>
                    <select
                      className="form-control"
                      value={tplChannel}
                      onChange={(e) => setTplChannel(e.target.value as typeof tplChannel)}
                    >
                      <option value="PUSH">إشعار فوري (Push)</option>
                      <option value="IN_APP">داخل التطبيق</option>
                      <option value="SMS">رسالة SMS</option>
                    </select>
                  </div>
                  <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                    <label className="form-label">نوع الحدث (Event Type)</label>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      value={tplEventType}
                      onChange={(e) => setTplEventType(e.target.value)}
                    />
                  </div>
                  <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                    <label className="form-label">عنوان القالب (عربي) *</label>
                    <input
                      className="form-control"
                      value={tplTitleAr}
                      onChange={(e) => setTplTitleAr(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                    <label className="form-label">نص القالب (عربي) *</label>
                    <textarea
                      rows={3}
                      className="form-control"
                      style={{ minHeight: "74px" }}
                      value={tplBodyAr}
                      onChange={(e) => setTplBodyAr(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">العنوان الإنجليزي (اختياري)</label>
                    <input className="form-control" style={{ direction: "ltr" }} value={tplTitleEn} onChange={(e) => setTplTitleEn(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">النص الإنجليزي (اختياري)</label>
                    <input className="form-control" style={{ direction: "ltr" }} value={tplBodyEn} onChange={(e) => setTplBodyEn(e.target.value)} />
                  </div>
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input type="checkbox" checked={tplActive} onChange={(e) => setTplActive(e.target.checked)} />
                  القالب فعال ومتاح للاستخدام
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setTplModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingTpl}>
                  {savingTpl ? "جارٍ الحفظ..." : "حفظ القالب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
