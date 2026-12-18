import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Bike,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Store,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { api } from "../api/client";
import { OrdersToolsPanel } from "../components/AdminApiHubPanels";
import { PaginationBar } from "../components/PaginationBar";
import type {
  OrderMonitorDetailRecord,
  OrderMonitorSummaryRecord,
  OrderRecord,
  PaginationMeta,
} from "../types/api";

const ORDER_TYPE_AR: Record<string, string> = {
  PARTNER_STORE: "طلب متجر / مطعم",
  PRIVATE_RIDER: "طلب مندوب خاص",
  NON_PARTNER_PURCHASE: "شراء من متجر غير مشترك",
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  CREATED: { label: "تم الإنشاء", cls: "badge-slate" },
  PENDING_MERCHANT: { label: "بانتظار قبول المتجر", cls: "badge-amber" },
  MERCHANT_ACCEPTED: { label: "قُبل من المتجر", cls: "badge-blue" },
  PREPARING: { label: "قيد التجهيز بالمطعم", cls: "badge-blue" },
  READY_FOR_PICKUP: { label: "جاهز للاستلام", cls: "badge-amber" },
  SEARCHING_RIDER: { label: "بحث تلقائي عن مندوب", cls: "badge-amber" },
  RIDER_ASSIGNED: { label: "تم تعيين مندوب", cls: "badge-blue" },
  EN_ROUTE_TO_PICKUP: { label: "المندوب بطريقه للاستلام", cls: "badge-blue" },
  ARRIVED_AT_PICKUP: { label: "المندوب وصل للمطعم", cls: "badge-blue" },
  PICKED_UP: { label: "تم الاستلام", cls: "badge-blue" },
  EN_ROUTE_TO_CUSTOMER: { label: "المندوب بطريقه للعميل", cls: "badge-blue" },
  DELIVERED: { label: "تم التسليم", cls: "badge-green" },
  COMPLETED: { label: "مكتمل تلقائياً", cls: "badge-green" },
  CANCELLED: { label: "ملغي", cls: "badge-red" },
  FAILED: { label: "مشكلة / تعذر التوصيل", cls: "badge-red" },
  DISPUTED: { label: "قيد النزاع", cls: "badge-red" },
};

const REASSIGN_REASONS = [
  "تأخر المندوب في قبول/استلام الطلبية",
  "تعطل مركبة المندوب أثناء المهمة",
  "عدم رد المندوب على العميل أو المطعم",
  "إسناد لمندوب أقرب لتسريع التوصيل",
];

const MEDIATE_TEMPLATES: Array<{
  label: string;
  target: "CUSTOMER" | "RIDER" | "MERCHANT" | "ALL";
  title: string;
  body: string;
}> = [
  {
    label: "استفسار تأخير المطعم",
    target: "MERCHANT",
    title: "متابعة عاجلة لتأخر تجهيز الطلب",
    body: "يرجى تسريع قبول وتجهيز الطلب لأن المندوب والعميل بانتظار الاستلام.",
  },
  {
    label: "تنبيه تأخر المندوب",
    target: "RIDER",
    title: "تنبيه تأخر استلام الطلبية",
    body: "نرجو التوجه فوراً لنقطة الاستلام وإبلاغ الإدارة في حال وجود أي عائق، وإلا سيتم تحويل الطلبية لمندوب آخر.",
  },
  {
    label: "طمأنة العميل",
    target: "CUSTOMER",
    title: "متابعة طلبك من فريق الدعم",
    body: "نحن نتابع طلبك عن بُعد مع المطعم والمندوب الآن لضمان وصوله بأسرع وقت ممكن.",
  },
  {
    label: "تنسيق جماعي للجميع",
    target: "ALL",
    title: "تنسيق فوري لحل مشكلة الاستلام",
    body: "تدخلت الإدارة للتنسيق بين العميل والمطعم والمندوب؛ يرجى تأكيد الجاهزية والموقع الدقيق داخل المحادثة.",
  },
];

function getPipelineStep(status: string): number {
  if (["CREATED", "PENDING_MERCHANT"].includes(status)) return 1;
  if (["MERCHANT_ACCEPTED", "PREPARING"].includes(status)) return 2;
  if (["READY_FOR_PICKUP", "SEARCHING_RIDER", "RIDER_ASSIGNED"].includes(status)) return 3;
  if (["EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "PICKED_UP", "EN_ROUTE_TO_CUSTOMER"].includes(status)) return 4;
  if (["DELIVERED", "COMPLETED"].includes(status)) return 5;
  return 0;
}

function formatIQD(value: number): string {
  return `${Number(value || 0).toLocaleString("en-US")} د.ع`;
}

export function OrdersPage({ onChanged }: { onChanged?: () => void }) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<OrderMonitorSummaryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoLive, setAutoLive] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>("");
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [viewFilter, setViewFilter] = useState<"ALL" | "ATTENTION" | "ACTIVE" | "CANCELLED" | "COMPLETED">("ALL");

  // 360° Remote Monitoring & Mediation Drawer
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<OrderMonitorDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"mediate" | "reassign" | "timeline" | "emergency">("mediate");

  // Mediation Form State
  const [targetParty, setTargetParty] = useState<"CUSTOMER" | "RIDER" | "MERCHANT" | "ALL">("ALL");
  const [mediateChannel, setMediateChannel] = useState<"PUSH" | "SMS" | "EMAIL">("PUSH");
  const [mediateTitle, setMediateTitle] = useState("");
  const [mediateBody, setMediateBody] = useState("");
  const [postToChat, setPostToChat] = useState(true);
  const [sendingMediation, setSendingMediation] = useState(false);

  // Reassign Rider State
  const [reassignRiderId, setReassignRiderId] = useState("");
  const [reassignReason, setReassignReason] = useState(REASSIGN_REASONS[0]);
  const [reassigning, setReassigning] = useState(false);

  // Emergency Intervention State
  const [emergencyReason, setEmergencyReason] = useState("");
  const [executingEmergency, setExecutingEmergency] = useState(false);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadAll(silent = false, nextPage = page, nextPageSize = pageSize) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (search.trim()) params.set("search", search.trim());
      if (typeFilter) params.set("order_type", typeFilter);
      if (viewFilter === "COMPLETED" || viewFilter === "CANCELLED") {
        params.set("status", viewFilter);
      }

      const [ordersRes, sumRes] = await Promise.allSettled([
        api.getOrdersPage(params.toString()),
        api.getOrderMonitorSummary(),
      ]);
      if (ordersRes.status === "rejected") throw ordersRes.reason;
      const ordersPage = ordersRes.value;
      setOrders(ordersPage.items);
      setPagination(ordersPage.pagination);
      setPage(ordersPage.pagination.page);
      setPageSize(ordersPage.pagination.page_size);
      if (sumRes.status === "fulfilled") {
        setSummary(sumRes.value);
      } else {
        setLoadError("تعذر تحميل ملخص المراقبة الفورية للطلبات (يرجى إعادة المحاولة).");
      }
      setLastUpdatedAt(new Date().toLocaleTimeString("ar-IQ"));

      if (drawerOrderId) {
        try {
          const freshDetail = await api.getOrderMonitorDetail(drawerOrderId);
          setDetail(freshDetail);
        } catch (err) {
          setLoadError(err instanceof Error ? err.message : "تعذر تحديث تفاصيل الطلب المفتوح.");
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر جلب بيانات المراقبة.";
      setLoadError(msg);
      if (!silent) {
        showToast("error", msg);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll(false, 1, pageSize);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [search, typeFilter, viewFilter]);

  // Fully Automatic 5-second Live Telemetry Polling
  useEffect(() => {
    if (!autoLive) return;
    const timer = window.setInterval(() => {
      void loadAll(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoLive, search, typeFilter, drawerOrderId]);

  async function openMonitorDrawer(
    orderId: string,
    tab: typeof drawerTab = "mediate",
    prefillParty?: "CUSTOMER" | "RIDER" | "MERCHANT" | "ALL"
  ) {
    setDrawerOrderId(orderId);
    setDrawerTab(tab);
    if (prefillParty) setTargetParty(prefillParty);
    setDetailLoading(true);
    setEmergencyReason("");
    try {
      const d = await api.getOrderMonitorDetail(orderId);
      setDetail(d);
      setReassignRiderId(
        d.available_riders.find((r) => r.id !== d.order.rider)?.id || d.available_riders[0]?.id || ""
      );
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر فتح نافذة المراقبة.");
      setDrawerOrderId(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleMediateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!detail || !mediateTitle.trim() || !mediateBody.trim()) return;
    setSendingMediation(true);
    try {
      const res = await api.mediateOrder(detail.order.id, {
        target_party: targetParty,
        channel: mediateChannel,
        title_ar: mediateTitle.trim(),
        message_ar: mediateBody.trim(),
        post_to_order_chat: postToChat,
      });
      showToast("success", `تم إرسال رسالة الوساطة بنجاح إلى: ${res.targets.join(" و")}.`);
      setMediateTitle("");
      setMediateBody("");
      await loadAll(true);
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر إرسال رسالة الوساطة.");
    } finally {
      setSendingMediation(false);
    }
  }

  async function handleReassignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!detail || !reassignRiderId) return;
    setReassigning(true);
    try {
      const updated = await api.reassignOrderRider(
        detail.order.id,
        reassignRiderId,
        reassignReason.trim() || REASSIGN_REASONS[0]
      );
      showToast(
        "success",
        `تم تحويل الطلبية #${updated.order_number} إلى المندوب «${updated.rider_name || "البديل"}» وإبلاغ كافة الأطراف تلقائياً.`
      );
      await loadAll(true);
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحويل الطلبية للمندوب.");
    } finally {
      setReassigning(false);
    }
  }

  async function handleMarkDisputed() {
    if (!detail || !emergencyReason.trim()) return;
    setExecutingEmergency(true);
    try {
      await api.transitionOrder(detail.order.id, "DISPUTED", emergencyReason.trim());
      showToast("success", "تم تحويل الطلب إلى حالة النزاع للمراجعة.");
      setEmergencyReason("");
      await loadAll(true);
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحويل الحالة إلى نزاع.");
    } finally {
      setExecutingEmergency(false);
    }
  }

  async function handleEmergencyCancel() {
    if (!detail || !emergencyReason.trim()) return;
    setExecutingEmergency(true);
    try {
      await api.cancelOrder(detail.order.id, "ADMIN_REMOTE_INTERVENTION", emergencyReason.trim());
      showToast("success", "تم إلغاء الطلب تدخلاً طارئاً وتوثيق السبب.");
      setEmergencyReason("");
      await loadAll(true);
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر إلغاء الطلب.");
    } finally {
      setExecutingEmergency(false);
    }
  }

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const needsAttention = Boolean(o.monitor?.needs_attention);
      if (viewFilter === "ATTENTION") return needsAttention;
      if (viewFilter === "ACTIVE") return !["COMPLETED", "CANCELLED"].includes(o.status);
      if (viewFilter === "CANCELLED") return o.status === "CANCELLED";
      if (viewFilter === "COMPLETED") return o.status === "COMPLETED";
      return true;
    });
  }, [orders, viewFilter]);

  const attentionCount = useMemo(
    () => orders.filter((o) => o.monitor?.needs_attention).length,
    [orders]
  );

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

      {/* Automatic Telemetry Banner */}
      <section className="panel-card" style={{ padding: "14px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 className="panel-title">
              <ClipboardList size={20} color="#FFC700" />
              <span>مركز المراقبة التلقائية للطلبات والوساطة عن بُعد</span>
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
              تعمل الطلبات تلقائياً بالكامل بين العميل والمطعم والمندوب — دورك هنا المراقبة عن بُعد، معالجة التأخير والمشاكل، والوساطة أو تحويل المندوب عند الحاجة.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span
              className={`status-badge ${autoLive ? "badge-green" : "badge-slate"}`}
              style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "6px 12px" }}
            >
              {autoLive && <span className="live-dot-pulse" />}
              <span>{autoLive ? "مراقبة تلقائية مباشرة (كل 5ث)" : "المراقبة التلقائية متوقفة"}</span>
            </span>
            {lastUpdatedAt && (
              <span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                آخر مزامنة: {lastUpdatedAt}
              </span>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "6px 12px", fontSize: "12px" }}
              onClick={() => setAutoLive((v) => !v)}
            >
              {autoLive ? <PauseCircle size={14} /> : <PlayCircle size={14} />}
              {autoLive ? "إيقاف التحديث الآلي" : "تشغيل التحديث الآلي"}
            </button>
          </div>
        </div>
      </section>

      {/* Live Exception & SLA KPI Cards */}
      <section
        className="kpi-grid"
        style={{ gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))" }}
      >
        <div className="kpi-card kpi-blue">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">جارية تلقائياً الآن</span>
            <Activity size={20} />
          </div>
          <div className="kpi-value">{summary?.active_auto_count ?? 0}</div>
          <div style={{ fontSize: "12px", opacity: 0.9 }}>
            تمشي آلياً بين الأطراف دون موافقة
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">تأخير استقبال أو توصيل</span>
            <Clock size={20} />
          </div>
          <div className="kpi-value">{summary?.delayed_count ?? 0}</div>
          <div style={{ fontSize: "12px", opacity: 0.9 }}>
            تتطلب تحويل مندوب: {summary?.needs_rider_reassign_count ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-red">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">مشاكل ونزاعات مفتوحة</span>
            <AlertTriangle size={20} />
          </div>
          <div className="kpi-value">{summary?.problems_count ?? 0}</div>
          <div style={{ fontSize: "12px", opacity: 0.9 }}>
            شكاوى، نزاعات، أو تعذر استلام
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">طلبات ملغاة</span>
            <XCircle size={20} />
          </div>
          <div className="kpi-value">{summary?.cancelled_count ?? 0}</div>
          <div style={{ fontSize: "12px", opacity: 0.9 }}>
            لمتابعة أسباب الإلغاء والتعويض
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">مكتملة تلقائياً</span>
            <CheckCircle2 size={20} />
          </div>
          <div className="kpi-value">{summary?.completed_count ?? 0}</div>
          <div style={{ fontSize: "12px", opacity: 0.9 }}>
            أُغلقت وسُوّيت عمولتها تلقائياً
          </div>
        </div>
      </section>

      {/* Monitoring Filter Bar & Live Table */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {[
              { code: "ALL", label: `الكل (${orders.length})` },
              {
                code: "ATTENTION",
                label: "تحتاج تدخل (تأخير / مشكلة / إلغاء)",
                badge: attentionCount,
              },
              { code: "ACTIVE", label: "جارية تلقائياً" },
              { code: "CANCELLED", label: "ملغاة" },
              { code: "COMPLETED", label: "مكتملة" },
            ].map((tab) => (
              <button
                key={tab.code}
                type="button"
                className={`btn ${viewFilter === tab.code ? "btn-yellow" : "btn-ghost"}`}
                style={{ padding: "6px 12px", fontSize: "12.5px" }}
                onClick={() => setViewFilter(tab.code as typeof viewFilter)}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="status-badge badge-red" style={{ fontSize: "10.5px", padding: "1px 7px" }}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="form-control"
              style={{ width: "auto", minWidth: "170px" }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">كل المسارات</option>
              <option value="PARTNER_STORE">مطعم / متجر مشترك</option>
              <option value="PRIVATE_RIDER">مندوب خاص</option>
              <option value="NON_PARTNER_PURCHASE">شراء من متجر غير مشترك</option>
            </select>
            <div style={{ position: "relative" }}>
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
                style={{ paddingInlineStart: "34px", minWidth: "230px" }}
                placeholder="رقم الطلب، العميل، المطعم، المندوب..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => void loadAll()}>
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ color: "var(--text-secondary)", padding: "28px 0", textAlign: "center" }}>
            جارٍ تحميل مركز المراقبة المباشرة...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div style={{ color: "var(--text-secondary)", padding: "32px 0", textAlign: "center" }}>
            لا توجد طلبات مطابقة للتصفية الحالية.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>الطلب والزمن</th>
                  <th>الأطراف (العميل ↔ المطعم ↔ المندوب)</th>
                  <th>المرحلة التلقائية</th>
                  <th>مراقبة التأخير والمشاكل</th>
                  <th>الإجمالي</th>
                  <th>المتابعة والوساطة</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((o) => {
                  const badge = STATUS_BADGE[o.status] ?? { label: o.status, cls: "badge-slate" };
                  const mon = o.monitor;
                  const alertCls =
                    mon?.severity === "CRITICAL"
                      ? "badge-red"
                      : mon?.severity === "WARNING"
                        ? "badge-amber"
                        : "badge-green";
                  return (
                    <tr key={o.id}>
                      <td>
                        <div style={{ fontWeight: 800, fontSize: "13.5px" }}>{o.order_number}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                          {ORDER_TYPE_AR[o.order_type] ?? o.order_type}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          منذ {mon?.total_elapsed_minutes ?? 0} د (المرحلة: {mon?.stage_elapsed_minutes ?? 0} د)
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px" }}>
                          <div>
                            <Users size={12} color="#38BDF8" style={{ verticalAlign: "middle", marginInlineEnd: "4px" }} />
                            <strong>العميل:</strong> {o.customer_name || o.customer_phone}
                          </div>
                          <div>
                            <Store size={12} color="#F59E0B" style={{ verticalAlign: "middle", marginInlineEnd: "4px" }} />
                            <strong>المتجر:</strong> {o.store_name || o.task_description || "مهمة خاصة"}
                          </div>
                          <div>
                            <Bike size={12} color={o.rider ? "#34D399" : "#94A3B8"} style={{ verticalAlign: "middle", marginInlineEnd: "4px" }} />
                            <strong>المندوب:</strong>{" "}
                            {o.rider_name ? (
                              <span>
                                {o.rider_name}{" "}
                                <span style={{ color: o.rider_is_online ? "#34D399" : "#94A3B8", fontSize: "11px" }}>
                                  ({o.rider_is_online ? "متصل" : "غير متصل"})
                                </span>
                              </span>
                            ) : (
                              <span style={{ color: "#FBBF24" }}>جاري البحث التلقائي...</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`status-badge ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                          <span className={`status-badge ${alertCls}`}>
                            {mon?.alert_label_ar || "يسير بشكل طبيعي"}
                          </span>
                          {((o.open_disputes_count ?? 0) > 0 || (o.open_complaints_count ?? 0) > 0) && (
                            <span className="status-badge badge-red" style={{ fontSize: "10.5px" }}>
                              نزاعات/شكاوى مفتوحة: {(o.open_disputes_count ?? 0) + (o.open_complaints_count ?? 0)}
                            </span>
                          )}
                          {o.cancellation && (
                            <span style={{ fontSize: "11px", color: "#F87171" }}>
                              ملغي من: {o.cancellation.cancelled_by_role} — {o.cancellation.reason_text || o.cancellation.reason_code}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: "#FFC700" }}>{formatIQD(o.total_iqd)}</strong>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{o.payment_method}</div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-yellow"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            onClick={() => void openMonitorDrawer(o.id, "mediate")}
                          >
                            <Eye size={13} /> مراقبة ووساطة
                          </button>
                          {mon?.can_reassign_rider && (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              onClick={() => void openMonitorDrawer(o.id, "reassign")}
                              title="تحويل الطلبية إلى مندوب بديل"
                            >
                              <ArrowLeftRight size={13} /> تحويل مندوب
                            </button>
                          )}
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
            <span>تعذر تحميل الطلبات: {loadError}</span>
            <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll(false)}>
              إعادة المحاولة
            </button>
          </div>
        )}
        <PaginationBar
          pagination={pagination}
          loading={loading}
          onPageChange={(p) => void loadAll(false, p, pageSize)}
          onPageSizeChange={(ps) => void loadAll(false, 1, ps)}
        />
      </section>

      <OrdersToolsPanel
        orders={orders}
        exportQuery={(() => {
          const ep = new URLSearchParams();
          if (search.trim()) ep.set("search", search.trim());
          if (typeFilter) ep.set("order_type", typeFilter);
          if (viewFilter === "COMPLETED" || viewFilter === "CANCELLED") {
            ep.set("status", viewFilter);
          }
          return ep.toString();
        })()}
        onChanged={() => void loadAll(true)}
        onToast={showToast}
      />

      {/* ==================== 360° REMOTE MONITOR & MEDIATION DRAWER ==================== */}
      {drawerOrderId && (
        <div className="customer-drawer-backdrop" onClick={() => setDrawerOrderId(null)}>
          <aside className="customer-drawer" style={{ maxWidth: "740px" }} onClick={(e) => e.stopPropagation()}>
            {detailLoading || !detail ? (
              <div style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)" }}>
                جارٍ فتح غرفة المراقبة والوساطة للطلب...
              </div>
            ) : (
              <>
                <div className="customer-drawer-header">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <h3 style={{ margin: 0, fontSize: "17px" }}>طلب #{detail.order.order_number}</h3>
                        <span className={`status-badge ${(STATUS_BADGE[detail.order.status] ?? { cls: "badge-slate" }).cls}`}>
                          {(STATUS_BADGE[detail.order.status] ?? { label: detail.order.status }).label}
                        </span>
                        {detail.order.monitor && (
                          <span
                            className={`status-badge ${
                              detail.order.monitor.severity === "CRITICAL"
                                ? "badge-red"
                                : detail.order.monitor.severity === "WARNING"
                                  ? "badge-amber"
                                  : "badge-green"
                            }`}
                          >
                            {detail.order.monitor.alert_label_ar}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                        {ORDER_TYPE_AR[detail.order.order_type]} · الإجمالي: {formatIQD(detail.order.total_iqd)} · منذ{" "}
                        {detail.order.monitor?.total_elapsed_minutes ?? 0} دقيقة
                      </div>
                    </div>
                    <button type="button" className="icon-action-btn" onClick={() => setDrawerOrderId(null)}>
                      <X size={16} />
                    </button>
                  </div>

                  {/* Automatic Pipeline Progress */}
                  <div className="order-pipeline">
                    {[
                      { step: 1, label: "1. الإنشاء / المتجر" },
                      { step: 2, label: "2. التجهيز التلقائي" },
                      { step: 3, label: "3. إسناد المندوب" },
                      { step: 4, label: "4. الاستلام والتوصيل" },
                      { step: 5, label: "5. التسليم والإغلاق" },
                    ].map((st) => {
                      const currentStep = getPipelineStep(detail.order.status);
                      const cls =
                        currentStep > st.step ? "done" : currentStep === st.step ? "current" : "";
                      return (
                        <div key={st.step} className={`order-pipe-step ${cls}`}>
                          {st.label}
                        </div>
                      );
                    })}
                  </div>

                  {/* 3-Party Quick Contact & Mediation Cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "8px" }}>
                    <div className="panel-card" style={{ padding: "9px 11px", gap: "4px", fontSize: "12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: "#38BDF8" }}>العميل</strong>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "2px 7px", fontSize: "11px" }}
                          onClick={() => {
                            setTargetParty("CUSTOMER");
                            setDrawerTab("mediate");
                          }}
                        >
                          مراسلة
                        </button>
                      </div>
                      <div style={{ fontWeight: 700 }}>{detail.order.customer_name || "عميل"}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "5px", color: "var(--text-secondary)" }}>
                        <span style={{ direction: "ltr" }}>{detail.order.customer_phone}</span>
                        <Copy
                          size={11}
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            void navigator.clipboard?.writeText(detail.order.customer_phone);
                            showToast("success", "تم نسخ هاتف العميل.");
                          }}
                        />
                      </div>
                    </div>

                    <div className="panel-card" style={{ padding: "9px 11px", gap: "4px", fontSize: "12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: "#F59E0B" }}>المطعم / المتجر</strong>
                        {detail.order.merchant_phone && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "2px 7px", fontSize: "11px" }}
                            onClick={() => {
                              setTargetParty("MERCHANT");
                              setDrawerTab("mediate");
                            }}
                          >
                            مراسلة
                          </button>
                        )}
                      </div>
                      <div style={{ fontWeight: 700 }}>{detail.order.store_name || "طلب غير مرتبط بمتجر"}</div>
                      <div style={{ color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                        {detail.order.merchant_phone || "—"}
                      </div>
                    </div>

                    <div className="panel-card" style={{ padding: "9px 11px", gap: "4px", fontSize: "12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ color: "#34D399" }}>المندوب</strong>
                        {detail.order.rider && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "2px 7px", fontSize: "11px" }}
                            onClick={() => {
                              setTargetParty("RIDER");
                              setDrawerTab("mediate");
                            }}
                          >
                            مراسلة
                          </button>
                        )}
                      </div>
                      <div style={{ fontWeight: 700 }}>{detail.order.rider_name || "بانتظار مندوب تلقائياً"}</div>
                      <div style={{ color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                        {detail.order.rider_phone || "—"}
                      </div>
                    </div>
                  </div>

                  {/* Drawer Tabs */}
                  <div className="drawer-tabs">
                    <button
                      type="button"
                      className={`drawer-tab ${drawerTab === "mediate" ? "active" : ""}`}
                      onClick={() => setDrawerTab("mediate")}
                    >
                      الوساطة وحل المشاكل ({detail.chat_messages.length})
                    </button>
                    {detail.order.monitor?.can_reassign_rider && (
                      <button
                        type="button"
                        className={`drawer-tab ${drawerTab === "reassign" ? "active" : ""}`}
                        onClick={() => setDrawerTab("reassign")}
                      >
                        تحويل لمندوب آخر
                      </button>
                    )}
                    <button
                      type="button"
                      className={`drawer-tab ${drawerTab === "timeline" ? "active" : ""}`}
                      onClick={() => setDrawerTab("timeline")}
                    >
                      تفاصيل الطلب والسجل
                    </button>
                    <button
                      type="button"
                      className={`drawer-tab ${drawerTab === "emergency" ? "active" : ""}`}
                      onClick={() => setDrawerTab("emergency")}
                    >
                      تدخل طارئ
                    </button>
                  </div>
                </div>

                <div className="customer-drawer-body">
                  {/* TAB 1: 3-Party Mediation & Live Chat */}
                  {drawerTab === "mediate" && (
                    <>
                      <form onSubmit={handleMediateSubmit} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                        <strong style={{ fontSize: "13.5px" }}>
                          <MessageSquare size={15} color="#FFC700" style={{ verticalAlign: "middle" }} /> إرسال رسالة وساطة وتنسيق بين الأطراف
                        </strong>

                        {/* Quick Templates */}
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          {MEDIATION_TEMPLATE_BTNS(setTargetParty, setMediateTitle, setMediateBody)}
                        </div>

                        <div className="form-grid-2">
                          <div className="form-field">
                            <label className="form-label">الطرف المستهدف</label>
                            <select
                              className="form-control"
                              value={targetParty}
                              onChange={(e) => setTargetParty(e.target.value as typeof targetParty)}
                            >
                              <option value="ALL">الجميع معاً (العميل + المتجر + المندوب)</option>
                              <option value="CUSTOMER">العميل فقط</option>
                              <option value="RIDER" disabled={!detail.order.rider}>
                                المندوب فقط {!detail.order.rider ? "(غير معيّن)" : ""}
                              </option>
                              <option value="MERCHANT" disabled={!detail.order.merchant_phone}>
                                المطعم / المتجر فقط {!detail.order.merchant_phone ? "(غير متاح)" : ""}
                              </option>
                            </select>
                          </div>
                          <div className="form-field">
                            <label className="form-label">قناة الإرسال</label>
                            <select
                              className="form-control"
                              value={mediateChannel}
                              onChange={(e) => setMediateChannel(e.target.value as typeof mediateChannel)}
                            >
                              <option value="PUSH">إشعار فوري داخل التطبيق (Push)</option>
                              <option value="SMS">رسالة نصية (SMS)</option>
                              <option value="EMAIL">بريد إلكتروني</option>
                            </select>
                          </div>
                        </div>

                        <input
                          className="form-control"
                          placeholder="عنوان التنبيه أو رسالة الوساطة..."
                          value={mediateTitle}
                          onChange={(e) => setMediateTitle(e.target.value)}
                          required
                        />
                        <textarea
                          rows={2}
                          className="form-control"
                          style={{ minHeight: "66px" }}
                          placeholder="اكتب رسالة التنسيق لحل المشكلة بين العميل والمطعم والمندوب..."
                          value={mediateBody}
                          onChange={(e) => setMediateBody(e.target.value)}
                          required
                        />

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px" }}>
                            <input
                              type="checkbox"
                              checked={postToChat}
                              onChange={(e) => setPostToChat(e.target.checked)}
                            />
                            <span>توثيق الرسالة داخل محادثة الطلب</span>
                          </label>
                          <button type="submit" className="btn btn-yellow" disabled={sendingMediation}>
                            <Send size={14} /> {sendingMediation ? "جارٍ الإرسال..." : "إرسال رسالة الوساطة"}
                          </button>
                        </div>
                      </form>

                      {/* Linked Disputes & Complaints */}
                      {(detail.disputes.length > 0 || detail.complaints.length > 0) && (
                        <div className="panel-card" style={{ padding: "14px", gap: "8px" }}>
                          <strong style={{ fontSize: "13px", color: "#F87171" }}>
                            الشكاوى والنزاعات المرتبطة بهذا الطلب
                          </strong>
                          {detail.disputes.map((d) => (
                            <div key={d.id} style={{ fontSize: "12.5px", padding: "8px", borderRadius: "8px", background: "var(--bg-card-elevated)" }}>
                              <strong>نزاع ({d.status})</strong> — المبلغ المتنازع عليه: {formatIQD(d.disputed_amount_iqd)}
                              {d.decision ? ` · القرار: ${d.decision}` : ""}
                            </div>
                          ))}
                          {detail.complaints.map((c) => (
                            <div key={c.id} style={{ fontSize: "12.5px", padding: "8px", borderRadius: "8px", background: "var(--bg-card-elevated)" }}>
                              <strong>شكوى ضد {c.against_type} ({c.status}):</strong> {c.description}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Live Order Chat Thread */}
                      <div className="panel-card" style={{ padding: "14px", gap: "8px" }}>
                        <strong style={{ fontSize: "13.5px" }}>سجل محادثة الطلب وتدخلات الإدارة ({detail.chat_messages.length})</strong>
                        {detail.chat_messages.length === 0 ? (
                          <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                            لا توجد رسائل في محادثة هذا الطلب حتى الآن.
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: "7px", maxHeight: "260px", overflowY: "auto" }}>
                            {detail.chat_messages.map((m) => (
                              <div
                                key={m.id}
                                style={{
                                  padding: "8px 10px",
                                  borderRadius: "10px",
                                  background: m.message_type === "SYSTEM" ? "rgba(255, 199, 0, 0.1)" : "var(--bg-card-elevated)",
                                  border: m.message_type === "SYSTEM" ? "1px solid var(--border-gold)" : "1px solid var(--border-subtle)",
                                  fontSize: "12.5px",
                                }}
                              >
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-secondary)", marginBottom: "3px" }}>
                                  <span><strong>{m.sender_name}</strong> ({m.sender_role})</span>
                                  <span>{new Date(m.created_at).toLocaleTimeString("ar-IQ")}</span>
                                </div>
                                <div>{m.body}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* TAB 2: Reassign Delayed / Troubled Rider */}
                  {drawerTab === "reassign" && (
                    <form onSubmit={handleReassignSubmit} className="panel-card" style={{ padding: "14px", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#FFC700" }}>
                        <ArrowLeftRight size={17} />
                        <strong style={{ fontSize: "14px" }}>تحويل الطلبية إلى مندوب بديل عن بُعد</strong>
                      </div>
                      <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-secondary)" }}>
                        في حال تأخر المندوب الحالي في قبول أو استلام الطلبية أو واجه مشكلة، اختر المندوب البديل أدناه وسيتم تحويل الطلبية فوراً وإشعار المندوب القديم والمندوب الجديد والعميل تلقائياً.
                      </p>

                      {detail.order.rider_name && (
                        <div style={{ padding: "8px 12px", borderRadius: "10px", background: "var(--bg-card-elevated)", fontSize: "12.5px" }}>
                          المندوب الحالي: <strong>{detail.order.rider_name}</strong> ({detail.order.rider_phone})
                        </div>
                      )}

                      <div className="form-field">
                        <label className="form-label">اختر المندوب البديل *</label>
                        <select
                          className="form-control"
                          value={reassignRiderId}
                          onChange={(e) => setReassignRiderId(e.target.value)}
                          required
                        >
                          <option value="">-- اختر مندوباً متاحاً --</option>
                          {detail.available_riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.is_online ? "🟢 متصل" : "⚪ غير متصل"} · {r.name} · {r.city_name || "بغداد"} (مهام حالية: {r.active_orders_count})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-field">
                        <label className="form-label">سبب التحويل (اختيار سريع أو كتابة السبب)</label>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                          {REASSIGN_REASONS.map((txt) => (
                            <button
                              key={txt}
                              type="button"
                              className={`btn ${reassignReason === txt ? "btn-yellow" : "btn-ghost"}`}
                              style={{ padding: "3px 9px", fontSize: "11px" }}
                              onClick={() => setReassignReason(txt)}
                            >
                              {txt}
                            </button>
                          ))}
                        </div>
                        <input
                          className="form-control"
                          value={reassignReason}
                          onChange={(e) => setReassignReason(e.target.value)}
                          required
                        />
                      </div>

                      <button type="submit" className="btn btn-yellow" disabled={reassigning || !reassignRiderId}>
                        <ArrowLeftRight size={15} /> {reassigning ? "جارٍ التحويل..." : "تحويل الطلبية للمندوب البديل الآن"}
                      </button>
                    </form>
                  )}

                  {/* TAB 3: Full Details, Cancellation & Automatic Timeline */}
                  {drawerTab === "timeline" && (
                    <>
                      <div className="form-grid-2">
                        <div className="panel-card" style={{ padding: "12px", gap: "4px" }}>
                          <span className="form-label">المشتريات + التوصيل</span>
                          <div style={{ fontSize: "12.5px" }}>
                            المشتريات: <strong>{formatIQD(detail.order.subtotal_iqd)}</strong> · التوصيل:{" "}
                            <strong>{formatIQD(detail.order.delivery_fee_iqd)}</strong>
                          </div>
                        </div>
                        <div className="panel-card" style={{ padding: "12px", gap: "4px" }}>
                          <span className="form-label">الإجمالي والدفع</span>
                          <strong style={{ fontSize: "16px", color: "#FFC700" }}>
                            {formatIQD(detail.order.total_iqd)} ({detail.order.payment_method})
                          </strong>
                        </div>
                      </div>

                      {detail.order.cancellation && (
                        <div className="toast-banner error">
                          <div>
                            <strong>تفاصيل الإلغاء:</strong> ألغاه <strong>{detail.order.cancellation.cancelled_by_role}</strong> في مرحلة{" "}
                            <strong>{STATUS_BADGE[detail.order.cancellation.stage_at_cancellation]?.label ?? detail.order.cancellation.stage_at_cancellation}</strong>{" "}
                            — السبب: {detail.order.cancellation.reason_text || detail.order.cancellation.reason_code}
                          </div>
                        </div>
                      )}

                      {detail.order.items.length > 0 && (
                        <div className="panel-card" style={{ padding: "12px", gap: "6px" }}>
                          <strong style={{ fontSize: "13px" }}>بنود الطلب ({detail.order.items.length})</strong>
                          {detail.order.items.map((it) => (
                            <div key={it.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px" }}>
                              <span>{it.item_name_snapshot} × {it.quantity}</span>
                              <strong>{formatIQD(it.unit_price_iqd * it.quantity)}</strong>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="panel-card" style={{ padding: "12px", gap: "6px" }}>
                        <strong style={{ fontSize: "13px" }}>السجل الزمني التلقائي للطلب</strong>
                        {detail.order.status_history.map((h) => (
                          <div
                            key={h.id}
                            style={{
                              fontSize: "12.5px",
                              padding: "7px 10px",
                              background: "var(--bg-card-elevated)",
                              borderRadius: "8px",
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "8px",
                            }}
                          >
                            <span>
                              <strong>{STATUS_BADGE[h.to_status]?.label ?? h.to_status}</strong>
                              {h.note ? ` — ${h.note}` : ""}
                            </span>
                            <span style={{ color: "var(--text-secondary)", fontSize: "11.5px", flexShrink: 0 }}>
                              {h.actor_role} · {new Date(h.created_at).toLocaleTimeString("ar-IQ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {/* TAB 4: Emergency Remote Intervention Only */}
                  {drawerTab === "emergency" && (
                    <div className="panel-card" style={{ padding: "14px", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#F87171" }}>
                        <ShieldAlert size={17} />
                        <strong style={{ fontSize: "14px" }}>تدخل طارئ لحل مشكلة مستعصية</strong>
                      </div>
                      <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-secondary)" }}>
                        تسير الطلبات وتغلق تلقائياً بدون تدخل منك. استخدم هذه الأدوات فقط عند تعذر الحل بالوساطة لفتح نزاع رسمي أو إلغاء الطلب وتوثيق السبب في سجل التدقيق.
                      </p>
                      <textarea
                        rows={3}
                        className="form-control"
                        style={{ minHeight: "80px" }}
                        placeholder="اكتب السبب الإداري الواضح لفتح النزاع أو الإلغاء الطارئ..."
                        value={emergencyReason}
                        onChange={(e) => setEmergencyReason(e.target.value)}
                      />
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {!["COMPLETED", "CANCELLED", "DISPUTED"].includes(detail.order.status) && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={executingEmergency || !emergencyReason.trim()}
                            onClick={() => void handleMarkDisputed()}
                          >
                            <Bell size={14} /> تحويل لقيد النزاع (DISPUTED)
                          </button>
                        )}
                        {!["COMPLETED", "CANCELLED"].includes(detail.order.status) && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={executingEmergency || !emergencyReason.trim()}
                            onClick={() => void handleEmergencyCancel()}
                          >
                            <XCircle size={14} /> إلغاء طارئ للطلب
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function MEDIATION_TEMPLATE_BTNS(
  setTargetParty: (v: "CUSTOMER" | "RIDER" | "MERCHANT" | "ALL") => void,
  setTitle: (v: string) => void,
  setBody: (v: string) => void
) {
  return MEDIATE_TEMPLATES.map((tpl) => (
    <button
      key={tpl.label}
      type="button"
      className="btn btn-ghost"
      style={{ padding: "4px 9px", fontSize: "11px" }}
      onClick={() => {
        setTargetParty(tpl.target);
        setTitle(tpl.title);
        setBody(tpl.body);
      }}
    >
      {tpl.label}
    </button>
  ));
}
