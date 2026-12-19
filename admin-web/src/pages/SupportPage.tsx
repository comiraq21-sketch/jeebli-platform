import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Headphones,
  MessageSquare,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import type {
  ComplaintRecord,
  DisputeRecord,
  NotificationRecipientOption,
  OrderChatMessageRecord,
  PaginationMeta,
  SupportDeskSettingsRecord,
  SupportStatsRecord,
  SupportTicketMessageRecord,
  SupportTicketRecord,
} from "../types/api";

type SupportTab = "tickets" | "complaints" | "disputes";

const TICKET_STATUS_AR: Record<string, { label: string; cls: string }> = {
  OPEN: { label: "مفتوحة", cls: "badge-red" },
  IN_PROGRESS: { label: "قيد المعالجة", cls: "badge-amber" },
  RESOLVED: { label: "تم الحل", cls: "badge-green" },
  CLOSED: { label: "مغلقة", cls: "badge-slate" },
};

const TICKET_PRIORITY_AR: Record<string, { label: string; cls: string }> = {
  LOW: { label: "منخفضة", cls: "badge-slate" },
  NORMAL: { label: "عادية", cls: "badge-blue" },
  MEDIUM: { label: "متوسطة", cls: "badge-blue" },
  HIGH: { label: "عالية", cls: "badge-amber" },
  URGENT: { label: "عاجلة", cls: "badge-red" },
};

const TICKET_CATEGORY_AR: Record<string, string> = {
  DELIVERY: "التوصيل",
  ORDER: "الطلبات",
  PAYMENT: "المدفوعات",
  WALLET: "المحفظة",
  ACCOUNT: "الحساب",
  MERCHANT: "المتاجر",
  RIDER: "المندوبون",
  TECHNICAL: "دعم تقني",
  GENERAL: "عام",
  OTHER: "أخرى",
};

const COMPLAINT_STATUS_AR: Record<string, { label: string; cls: string }> = {
  OPEN: { label: "مفتوحة", cls: "badge-red" },
  INVESTIGATING: { label: "قيد التحقيق", cls: "badge-amber" },
  RESOLVED: { label: "محلولة", cls: "badge-green" },
  DISMISSED: { label: "مرفوضة", cls: "badge-slate" },
};

const AGAINST_TYPE_AR: Record<string, string> = {
  RIDER: "مندوب",
  MERCHANT: "متجر / مطعم",
  CUSTOMER: "عميل",
  PLATFORM: "المنصة",
};

const DISPUTE_STATUS_AR: Record<string, { label: string; cls: string }> = {
  OPEN: { label: "مفتوح", cls: "badge-red" },
  UNDER_REVIEW: { label: "قيد المراجعة", cls: "badge-amber" },
  RESOLVED_REFUND: { label: "تم الحل باسترداد", cls: "badge-green" },
  RESOLVED_REJECTED: { label: "مغلق بدون استرداد", cls: "badge-slate" },
};

function fmtIqd(val: number | undefined | null): string {
  return `${Number(val ?? 0).toLocaleString("en-US")} د.ع`;
}

function isSlaBreached(
  t: SupportTicketRecord,
  cfg: SupportDeskSettingsRecord | null
): boolean {
  if (t.status === "RESOLVED" || t.status === "CLOSED") return false;
  const ageMin = (Date.now() - new Date(t.created_at).getTime()) / 60000;
  const urgentMax = cfg?.sla_urgent_minutes ?? 30;
  const normalMaxMin = (cfg?.sla_normal_hours ?? 4) * 60;
  return t.priority === "URGENT" ? ageMin > urgentMax : ageMin > normalMaxMin;
}

export function SupportPage({ onChanged }: { onChanged?: () => void } = {}) {
  const [tab, setTab] = useState<SupportTab>("tickets");
  const [stats, setStats] = useState<SupportStatsRecord | null>(null);
  const [settings, setSettings] = useState<SupportDeskSettingsRecord | null>(null);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [ticketsPagination, setTicketsPagination] = useState<PaginationMeta | null>(null);
  const [ticketsPage, setTicketsPage] = useState(1);
  const [ticketsPageSize, setTicketsPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [complaintsPagination, setComplaintsPagination] = useState<PaginationMeta | null>(null);
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [disputesPagination, setDisputesPagination] = useState<PaginationMeta | null>(null);
  const [usersList, setUsersList] = useState<NotificationRecipientOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState("");
  const [ticketPriorityFilter, setTicketPriorityFilter] = useState("");
  const [complaintSearch, setComplaintSearch] = useState("");
  const [complaintStatusFilter, setComplaintStatusFilter] = useState("");
  const [complaintAgainstFilter, setComplaintAgainstFilter] = useState("");
  const [disputeSearch, setDisputeSearch] = useState("");
  const [disputeStatusFilter, setDisputeStatusFilter] = useState("");

  // Active Drawers: Ticket Conversation / Complaint Resolution / Dispute Arbitration
  const [activeTicket, setActiveTicket] = useState<SupportTicketRecord | null>(null);
  const [ticketMsgs, setTicketMsgs] = useState<SupportTicketMessageRecord[]>([]);
  const [ticketReplyBody, setTicketReplyBody] = useState("");
  const [ticketReplyInternal, setTicketReplyInternal] = useState(false);
  const [ticketNotifyUser, setTicketNotifyUser] = useState(true);
  const [sendingTicketReply, setSendingTicketReply] = useState(false);

  const [orderChatMsgs, setOrderChatMsgs] = useState<OrderChatMessageRecord[]>([]);
  const [orderChatOpen, setOrderChatOpen] = useState(false);
  const [orderChatReply, setOrderChatReply] = useState("");

  const [activeComplaint, setActiveComplaint] = useState<ComplaintRecord | null>(null);
  const [complaintResolveStatus, setComplaintResolveStatus] = useState<
    "INVESTIGATING" | "RESOLVED" | "DISMISSED"
  >("RESOLVED");
  const [complaintNote, setComplaintNote] = useState("");
  const [complaintCompIqd, setComplaintCompIqd] = useState("0");
  const [complaintNotify, setComplaintNotify] = useState(true);
  const [savingComplaint, setSavingComplaint] = useState(false);

  const [activeDispute, setActiveDispute] = useState<DisputeRecord | null>(null);
  const [disputeResolveStatus, setDisputeResolveStatus] = useState<
    "UNDER_REVIEW" | "RESOLVED_REFUND" | "RESOLVED_REJECTED"
  >("RESOLVED_REFUND");
  const [disputeRefundIqd, setDisputeRefundIqd] = useState("0");
  const [disputeExecRefund, setDisputeExecRefund] = useState(true);
  const [disputeDecision, setDisputeDecision] = useState("");
  const [disputeNotify, setDisputeNotify] = useState(true);
  const [savingDispute, setSavingDispute] = useState(false);

  // Create Ticket Modal
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [newTicketForm, setNewTicketForm] = useState({
    user_id: "",
    order: "",
    category: "GENERAL",
    priority: "MEDIUM",
    subject: "",
    description: "",
  });

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadAll(silent = false, nextPage = ticketsPage, nextPageSize = ticketsPageSize) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (ticketSearch.trim()) qs.set("search", ticketSearch.trim());
      if (ticketStatusFilter) qs.set("status", ticketStatusFilter);
      if (ticketPriorityFilter) qs.set("priority", ticketPriorityFilter);

      const compQs = new URLSearchParams({ page: "1", page_size: String(nextPageSize) });
      if (complaintStatusFilter) compQs.set("status", complaintStatusFilter);
      if (complaintAgainstFilter) compQs.set("against_type", complaintAgainstFilter);
      if (complaintSearch.trim()) compQs.set("search", complaintSearch.trim());
      const dispQs = new URLSearchParams({ page: "1", page_size: String(nextPageSize) });
      if (disputeStatusFilter) dispQs.set("status", disputeStatusFilter);
      if (disputeSearch.trim()) dispQs.set("search", disputeSearch.trim());

      const [stRes, cfgRes, tPage, cPage, dPage] = await Promise.all([
        api.getSupportStats().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
        api.getSupportSettings().then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, e })),
        api.getSupportTicketsPage(qs.toString()),
        api.getComplaintsPage(compQs.toString()),
        api.getDisputesPage(dispQs.toString()),
      ]);
      const secondaryErrs: string[] = [];
      if (stRes.ok) setStats(stRes.v);
      else secondaryErrs.push("إحصائيات الدعم");
      if (cfgRes.ok) setSettings(cfgRes.v);
      else secondaryErrs.push("إعدادات SLA");
      if (secondaryErrs.length > 0) {
        setLoadError(`تعذر تحميل: ${secondaryErrs.join(" و")}.`);
      }
      setTickets(tPage.items);
      setTicketsPagination(tPage.pagination);
      setTicketsPage(tPage.pagination.page);
      setTicketsPageSize(tPage.pagination.page_size);
      setComplaints(cPage.items);
      setComplaintsPagination(cPage.pagination);
      setDisputes(dPage.items);
      setDisputesPagination(dPage.pagination);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر تحميل مركز الدعم.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll(false, 1, ticketsPageSize);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    ticketSearch,
    ticketStatusFilter,
    ticketPriorityFilter,
    complaintSearch,
    complaintStatusFilter,
    complaintAgainstFilter,
    disputeSearch,
    disputeStatusFilter,
  ]);

  useEffect(() => {
    api
      .getNotificationRecipients("")
      .then(setUsersList)
      .catch(() => setUsersList([]));
  }, []);

  async function openTicketDrawer(ticket: SupportTicketRecord) {
    setActiveTicket(ticket);
    setTicketReplyBody("");
    setTicketReplyInternal(false);
    setOrderChatOpen(false);
    setOrderChatMsgs([]);
    try {
      const msgs = await api.getTicketMessages(ticket.id);
      setTicketMsgs(msgs);
    } catch {
      setTicketMsgs([]);
    }
  }

  async function loadLinkedOrderChat(orderId: string) {
    setOrderChatOpen(true);
    try {
      const res = await api.getOrderChatMessages(orderId);
      setOrderChatMsgs(res.messages);
    } catch {
      setOrderChatMsgs([]);
    }
  }

  async function handleSendOrderChatMessage(orderId: string) {
    if (!orderChatReply.trim()) return;
    try {
      await api.postOrderChatMessage(orderId, `[دعم جيبلي]: ${orderChatReply.trim()}`);
      setOrderChatReply("");
      await loadLinkedOrderChat(orderId);
      showToast("success", "تم إرسال رسالة الوساطة في محادثة الطلب.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إرسال رسالة الطلب.");
    }
  }

  async function handleSendTicketReply(resolveAfter = false) {
    if (!activeTicket || !ticketReplyBody.trim()) return;
    setSendingTicketReply(true);
    try {
      const res = await api.replyTicket(activeTicket.id, {
        body: ticketReplyBody.trim(),
        is_internal_note: resolveAfter ? false : ticketReplyInternal,
        status: resolveAfter ? "RESOLVED" : undefined,
        notify_user: ticketNotifyUser,
      });
      setActiveTicket(res.ticket);
      setTicketMsgs((prev) => [...prev, res.message]);
      setTicketReplyBody("");
      showToast(
        "success",
        resolveAfter
          ? "تم إرسال الرد وحل التذكرة وإشعار المستخدم."
          : ticketReplyInternal
            ? "تمت إضافة الملاحظة الداخلية للفريق."
            : "تم إرسال الرد إلى التذكرة وإشعار المستخدم."
      );
      await loadAll(true);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إرسال الرد.");
    } finally {
      setSendingTicketReply(false);
    }
  }

  async function handleUpdateTicketMeta(patch: Partial<SupportTicketRecord>) {
    if (!activeTicket) return;
    try {
      const updated = await api.updateTicket(activeTicket.id, patch);
      setActiveTicket(updated);
      showToast("success", "تم تحديث بيانات التذكرة.");
      await loadAll(true);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تحديث التذكرة.");
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    if (!newTicketForm.subject.trim() || !newTicketForm.description.trim()) return;
    try {
      const created = await api.createTicket({
        user_id: newTicketForm.user_id || undefined,
        order: newTicketForm.order || null,
        category: newTicketForm.category,
        priority: newTicketForm.priority,
        subject: newTicketForm.subject.trim(),
        description: newTicketForm.description.trim(),
      });
      setNewTicketOpen(false);
      setNewTicketForm({
        user_id: "",
        order: "",
        category: "GENERAL",
        priority: "MEDIUM",
        subject: "",
        description: "",
      });
      showToast("success", "تم إنشاء تذكرة الدعم بنجاح.");
      await loadAll(true);
      onChanged?.();
      void openTicketDrawer(created);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إنشاء التذكرة.");
    }
  }

  function openComplaintDrawer(c: ComplaintRecord) {
    setActiveComplaint(c);
    setComplaintResolveStatus(
      c.status === "DISMISSED" ? "DISMISSED" : "RESOLVED"
    );
    setComplaintNote(c.resolution_note || "");
    setComplaintCompIqd("0");
    setComplaintNotify(true);
    setOrderChatOpen(false);
    setOrderChatMsgs([]);
  }

  async function handleResolveComplaint(e: FormEvent) {
    e.preventDefault();
    if (!activeComplaint) return;
    const compIqd = parseInt(complaintCompIqd, 10) || 0;
    if (compIqd > 0) {
      if (
        !window.confirm(
          `تأكيد إيداع تعويض مالي بمبلغ ${compIqd.toLocaleString("en-US")} د.ع في محفظة المشتكي؟`
        )
      ) {
        return;
      }
    }
    setSavingComplaint(true);
    try {
      const res = await api.resolveComplaint(activeComplaint.id, {
        status: complaintResolveStatus,
        resolution_note: complaintNote.trim(),
        compensation_iqd: parseInt(complaintCompIqd, 10) || 0,
        notify_complainant: complaintNotify,
      });
      setActiveComplaint(res.complaint);
      showToast(
        "success",
        res.wallet_credited_iqd > 0
          ? `تمت معالجة الشكوى وإيداع تعويض ${fmtIqd(res.wallet_credited_iqd)} في محفظة المشتكي.`
          : "تم حفظ حالة الشكوى وإشعار المشتكي."
      );
      await loadAll(true);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ معالجة الشكوى.");
    } finally {
      setSavingComplaint(false);
    }
  }

  function openDisputeDrawer(d: DisputeRecord) {
    setActiveDispute(d);
    setDisputeResolveStatus(
      d.status === "RESOLVED_REJECTED" ? "RESOLVED_REJECTED" : "RESOLVED_REFUND"
    );
    setDisputeRefundIqd(String(d.disputed_amount_iqd || 0));
    setDisputeExecRefund(true);
    setDisputeDecision(d.decision || "");
    setDisputeNotify(true);
    setOrderChatOpen(false);
    setOrderChatMsgs([]);
  }

  async function handleResolveDispute(e: FormEvent) {
    e.preventDefault();
    if (!activeDispute) return;
    const refundIqd = parseInt(disputeRefundIqd, 10) || 0;
    if (disputeResolveStatus === "RESOLVED_REFUND" && disputeExecRefund && refundIqd > 0) {
      if (
        !window.confirm(
          `تأكيد تنفيذ استرداد مالي بمبلغ ${refundIqd.toLocaleString("en-US")} د.ع إلى محفظة صاحب النزاع؟`
        )
      ) {
        return;
      }
    }
    setSavingDispute(true);
    try {
      const res = await api.resolveDispute(activeDispute.id, {
        status: disputeResolveStatus,
        decision: disputeDecision.trim(),
        refund_amount_iqd: parseInt(disputeRefundIqd, 10) || 0,
        execute_wallet_refund: disputeExecRefund,
        notify_user: disputeNotify,
      });
      setActiveDispute(res.dispute);
      showToast(
        "success",
        res.wallet_refunded_iqd > 0
          ? `تم حسم النزاع واسترداد ${fmtIqd(res.wallet_refunded_iqd)} إلى المحفظة.`
          : "تم تحديث قرار النزاع وإشعار صاحب النزاع."
      );
      await loadAll(true);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إصدار قرار النزاع.");
    } finally {
      setSavingDispute(false);
    }
  }

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketStatusFilter && t.status !== ticketStatusFilter) return false;
      if (ticketPriorityFilter && t.priority !== ticketPriorityFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.user_name || "").toLowerCase().includes(q) ||
        (t.user_phone || "").toLowerCase().includes(q) ||
        (t.order_number || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketSearch, ticketStatusFilter, ticketPriorityFilter]);

  const filteredComplaints = useMemo(() => {
    const q = complaintSearch.trim().toLowerCase();
    return complaints.filter((c) => {
      if (complaintStatusFilter && c.status !== complaintStatusFilter) return false;
      if (complaintAgainstFilter && c.against_type !== complaintAgainstFilter) return false;
      if (!q) return true;
      return (
        c.description.toLowerCase().includes(q) ||
        (c.complainant_name || "").toLowerCase().includes(q) ||
        (c.complainant_phone || "").toLowerCase().includes(q) ||
        (c.order_number || "").toLowerCase().includes(q)
      );
    });
  }, [complaints, complaintSearch, complaintStatusFilter, complaintAgainstFilter]);

  const filteredDisputes = useMemo(() => {
    const q = disputeSearch.trim().toLowerCase();
    return disputes.filter((d) => {
      if (disputeStatusFilter && d.status !== disputeStatusFilter) return false;
      if (!q) return true;
      return (
        d.order_number.toLowerCase().includes(q) ||
        (d.opened_by_name || "").toLowerCase().includes(q) ||
        d.opened_by_phone.toLowerCase().includes(q) ||
        (d.decision || "").toLowerCase().includes(q)
      );
    });
  }, [disputes, disputeSearch, disputeStatusFilter]);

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

      {/* Top 3 Executive KPI Cards */}
      <section
        className="kpi-grid"
        style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}
      >
        <div className="kpi-card kpi-red">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">تذاكر الدعم والـ SLA</div>
              <div className="kpi-value">{(stats?.open_tickets ?? 0) + (stats?.in_progress_tickets ?? 0)} نشطة</div>
            </div>
            <ShieldAlert size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">عاجلة: {stats?.urgent_tickets ?? 0}</span>
            <span className="kpi-pill">تجاوزت المهلة: {stats?.sla_breached_count ?? 0}</span>
            <span className="kpi-pill">الإجمالي: {tickets.length}</span>
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">الشكاوى والبلاغات</div>
              <div className="kpi-value">
                {(stats?.open_complaints ?? 0) + (stats?.investigating_complaints ?? 0)} مفتوحة
              </div>
            </div>
            <AlertTriangle size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">قيد التحقيق: {stats?.investigating_complaints ?? 0}</span>
            <span className="kpi-pill">تم الحل: {stats?.resolved_complaints ?? 0}</span>
            <span className="kpi-pill">الإجمالي: {complaints.length}</span>
          </div>
        </div>

        <div className="kpi-card kpi-blue">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">النزاعات المالية والاسترداد</div>
              <div className="kpi-value">{stats?.open_disputes ?? 0} قيد التحكيم</div>
            </div>
            <Scale size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">معلق: {fmtIqd(stats?.open_disputes_amount_iqd)}</span>
            <span className="kpi-pill">مسترد: {fmtIqd(stats?.resolved_refund_amount_iqd)}</span>
          </div>
        </div>
      </section>

      {/* Main Command Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <Headphones size={20} color="#FFC700" />
              <span>مركز الدعم والمساعدة وحل النزاعات</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              إدارة المحادثات الحية للتذاكر، متابعة الشكاوى والبلاغات، وتحكيم النزاعات المالية بالاسترداد التلقائي للمحافظ.
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button className="btn btn-yellow" onClick={() => setNewTicketOpen(true)}>
              <Plus size={15} /> تذكرة جديدة
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => void api.downloadSupportCsv(tab)}
            >
              <Download size={15} /> تصدير CSV
            </button>
            <button className="btn btn-ghost" onClick={() => void loadAll()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Navigation Tabs (3 Core Operational Tabs) */}
        <div className="drawer-tabs">
          {[
            { id: "tickets", label: `التذاكر (${tickets.length})` },
            { id: "complaints", label: `الشكاوى والبلاغات (${complaints.length})` },
            { id: "disputes", label: `النزاعات المالية (${disputes.length})` },
          ].map((x) => (
            <button
              key={x.id}
              className={`drawer-tab ${tab === x.id ? "active" : ""}`}
              onClick={() => setTab(x.id as SupportTab)}
            >
              {x.label}
            </button>
          ))}
        </div>

        {loading && tickets.length === 0 ? (
          <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل بيانات مركز الدعم والمساعدة...
          </div>
        ) : (
          <>
            {/* TAB 1: TICKETS */}
            {tab === "tickets" && (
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
                      placeholder="بحث بالموضوع، اسم المستخدم، الهاتف، أو رقم الطلب..."
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="search-input"
                    style={{ minWidth: "150px" }}
                    value={ticketStatusFilter}
                    onChange={(e) => setTicketStatusFilter(e.target.value)}
                  >
                    <option value="">كل الحالات</option>
                    <option value="OPEN">مفتوحة</option>
                    <option value="IN_PROGRESS">قيد المعالجة</option>
                    <option value="RESOLVED">تم الحل</option>
                    <option value="CLOSED">مغلقة</option>
                  </select>
                  <select
                    className="search-input"
                    style={{ minWidth: "150px" }}
                    value={ticketPriorityFilter}
                    onChange={(e) => setTicketPriorityFilter(e.target.value)}
                  >
                    <option value="">كل الأولويات</option>
                    <option value="URGENT">عاجلة</option>
                    <option value="HIGH">عالية</option>
                    <option value="MEDIUM">متوسطة</option>
                    <option value="LOW">منخفضة</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المستخدم</th>
                        <th>الموضوع والتفاصيل</th>
                        <th>الطلب / القسم</th>
                        <th>الأولوية</th>
                        <th>المسؤول</th>
                        <th>الردود</th>
                        <th>الحالة</th>
                        <th>إجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTickets.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد تذاكر مطابقة للبحث الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredTickets.map((t) => {
                          const st = TICKET_STATUS_AR[t.status] ?? { label: t.status, cls: "badge-blue" };
                          const pr = TICKET_PRIORITY_AR[t.priority] ?? { label: t.priority, cls: "badge-slate" };
                          const breached = isSlaBreached(t, settings);
                          return (
                            <tr key={t.id}>
                              <td>
                                <strong>{t.user_name || "مستخدم"}</strong>
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }} dir="ltr">
                                  {t.user_phone}
                                </div>
                              </td>
                              <td>
                                <strong>{t.subject}</strong>
                                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                                  {t.description.slice(0, 95)}
                                  {t.description.length > 95 ? "..." : ""}
                                </div>
                              </td>
                              <td>
                                <div>{t.order_number ? `#${t.order_number}` : "عام"}</div>
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                                  {TICKET_CATEGORY_AR[t.category] ?? t.category}
                                </div>
                              </td>
                              <td>
                                <span className={`status-badge ${pr.cls}`}>{t.priority_ar || pr.label}</span>
                                {breached && (
                                  <div style={{ marginTop: "4px" }}>
                                    <span className="status-badge sla-badge-breached">
                                      <Clock size={11} /> تجاوز SLA
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td>{t.assigned_admin_name || "غير معيّن"}</td>
                              <td>
                                <span className="status-badge badge-slate">
                                  <MessageSquare size={12} /> {t.messages_count ?? 0}
                                </span>
                              </td>
                              <td><span className={`status-badge ${st.cls}`}>{t.status_ar || st.label}</span></td>
                              <td>
                                <button
                                  className="btn btn-yellow"
                                  style={{ padding: "5px 11px", fontSize: "12px" }}
                                  onClick={() => void openTicketDrawer(t)}
                                >
                                  <MessageSquare size={13} /> فتح ومحادثة
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {loadError && (
                  <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <span>تعذر تحميل التذاكر: {loadError}</span>
                    <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll(false)}>
                      إعادة المحاولة
                    </button>
                  </div>
                )}
                <PaginationBar
                  pagination={ticketsPagination}
                  loading={loading}
                  onPageChange={(p) => void loadAll(false, p, ticketsPageSize)}
                  onPageSizeChange={(ps) => void loadAll(false, 1, ps)}
                />
              </div>
            )}

            {/* TAB 2: COMPLAINTS */}
            {tab === "complaints" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    className="search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="بحث بالشكوى، المشتكي، الهاتف، أو رقم الطلب..."
                    value={complaintSearch}
                    onChange={(e) => setComplaintSearch(e.target.value)}
                  />
                  <select
                    className="search-input"
                    style={{ minWidth: "155px" }}
                    value={complaintAgainstFilter}
                    onChange={(e) => setComplaintAgainstFilter(e.target.value)}
                  >
                    <option value="">كل الجهات</option>
                    <option value="RIDER">ضد مندوب</option>
                    <option value="MERCHANT">ضد متجر</option>
                    <option value="CUSTOMER">ضد عميل</option>
                    <option value="PLATFORM">ضد المنصة</option>
                  </select>
                  <select
                    className="search-input"
                    style={{ minWidth: "150px" }}
                    value={complaintStatusFilter}
                    onChange={(e) => setComplaintStatusFilter(e.target.value)}
                  >
                    <option value="">كل الحالات</option>
                    <option value="OPEN">مفتوحة</option>
                    <option value="INVESTIGATING">قيد التحقيق</option>
                    <option value="RESOLVED">محلولة</option>
                    <option value="DISMISSED">مرفوضة</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المشتكي</th>
                        <th>ضد</th>
                        <th>الطلب</th>
                        <th>تفاصيل الشكوى</th>
                        <th>الحالة</th>
                        <th>إجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredComplaints.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد شكاوى مطابقة للبحث.
                          </td>
                        </tr>
                      ) : (
                        filteredComplaints.map((c) => {
                          const st = COMPLAINT_STATUS_AR[c.status] ?? { label: c.status, cls: "badge-amber" };
                          return (
                            <tr key={c.id}>
                              <td>
                                <strong>{c.complainant_name || "مستخدم"}</strong>
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }} dir="ltr">
                                  {c.complainant_phone}
                                </div>
                              </td>
                              <td><span className="status-badge badge-blue">{c.against_type_ar || AGAINST_TYPE_AR[c.against_type] || c.against_type}</span></td>
                              <td>{c.order_number ? `#${c.order_number}` : "—"}</td>
                              <td>
                                <div>{c.description}</div>
                                {c.resolution_note && (
                                  <div style={{ fontSize: "11.5px", color: "#34D399", marginTop: "3px" }}>
                                    القرار: {c.resolution_note}
                                  </div>
                                )}
                              </td>
                              <td><span className={`status-badge ${st.cls}`}>{c.status_ar || st.label}</span></td>
                              <td>
                                <button
                                  className="btn btn-yellow"
                                  style={{ padding: "5px 11px", fontSize: "12px" }}
                                  onClick={() => openComplaintDrawer(c)}
                                >
                                  <Wallet size={13} /> معالجة / تعويض
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {loadError && (
                  <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <span>تعذر تحميل التذاكر: {loadError}</span>
                    <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll(false)}>
                      إعادة المحاولة
                    </button>
                  </div>
                )}
                <PaginationBar
                  pagination={complaintsPagination}
                  loading={loading}
                  onPageChange={(p) =>
                    void api
                      .getComplaintsPage(
                        new URLSearchParams({
                          page: String(p),
                          page_size: String(ticketsPageSize),
                          ...(complaintStatusFilter ? { status: complaintStatusFilter } : {}),
                        }).toString()
                      )
                      .then((res) => {
                        setComplaints(res.items);
                        setComplaintsPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل الشكاوى."))
                  }
                />
              </div>
            )}

            {/* TAB 3: DISPUTES */}
            {tab === "disputes" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    className="search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="بحث برقم الطلب، صاحب النزاع، أو القرار..."
                    value={disputeSearch}
                    onChange={(e) => setDisputeSearch(e.target.value)}
                  />
                  <select
                    className="search-input"
                    style={{ minWidth: "165px" }}
                    value={disputeStatusFilter}
                    onChange={(e) => setDisputeStatusFilter(e.target.value)}
                  >
                    <option value="">كل حالات النزاع</option>
                    <option value="OPEN">مفتوح</option>
                    <option value="UNDER_REVIEW">قيد المراجعة</option>
                    <option value="RESOLVED_REFUND">تم الحل باسترداد</option>
                    <option value="RESOLVED_REJECTED">مغلق بدون استرداد</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>الطلب</th>
                        <th>صاحب النزاع</th>
                        <th>المبلغ المتنازع عليه</th>
                        <th>القرار الموثق</th>
                        <th>الحالة</th>
                        <th>إجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDisputes.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد نزاعات مالية مطابقة للفلتر الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredDisputes.map((d) => {
                          const st = DISPUTE_STATUS_AR[d.status] ?? { label: d.status, cls: "badge-amber" };
                          return (
                            <tr key={d.id}>
                              <td><strong>#{d.order_number}</strong></td>
                              <td>
                                <div>{d.opened_by_name || d.opened_by_phone}</div>
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }} dir="ltr">
                                  {d.opened_by_phone}
                                </div>
                              </td>
                              <td><strong style={{ color: "#FFC700" }}>{fmtIqd(d.disputed_amount_iqd)}</strong></td>
                              <td>{d.decision || "بانتظار قرار الإدارة"}</td>
                              <td><span className={`status-badge ${st.cls}`}>{d.status_ar || st.label}</span></td>
                              <td>
                                <button
                                  className="btn btn-yellow"
                                  style={{ padding: "5px 11px", fontSize: "12px" }}
                                  onClick={() => openDisputeDrawer(d)}
                                >
                                  <Scale size={13} /> تحكيم واسترداد
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {loadError && (
                  <div className="toast-banner error" role="alert" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <span>تعذر تحميل التذاكر: {loadError}</span>
                    <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll(false)}>
                      إعادة المحاولة
                    </button>
                  </div>
                )}
                <PaginationBar
                  pagination={disputesPagination}
                  loading={loading}
                  onPageChange={(p) =>
                    void api
                      .getDisputesPage(
                        new URLSearchParams({
                          page: String(p),
                          page_size: String(ticketsPageSize),
                          ...(disputeStatusFilter ? { status: disputeStatusFilter } : {}),
                        }).toString()
                      )
                      .then((res) => {
                        setDisputes(res.items);
                        setDisputesPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل النزاعات."))
                  }
                />
              </div>
            )}
          </>
        )}
      </section>

      {/* ==================== SLIDE-OVER DRAWER: TICKET CONVERSATION ==================== */}
      {activeTicket && (
        <div className="customer-drawer-backdrop" onClick={() => setActiveTicket(null)}>
          <div className="customer-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="customer-drawer-header">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>{activeTicket.subject}</h3>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    المستخدم: {activeTicket.user_name || "—"} ({activeTicket.user_phone})
                    {activeTicket.order_number ? ` • طلب #${activeTicket.order_number}` : ""}
                  </div>
                </div>
                <button className="icon-action-btn" onClick={() => setActiveTicket(null)}>
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <select
                  className="form-control"
                  style={{ flex: 1, minWidth: "130px" }}
                  value={activeTicket.status}
                  onChange={(e) => void handleUpdateTicketMeta({ status: e.target.value })}
                >
                  <option value="OPEN">مفتوحة</option>
                  <option value="IN_PROGRESS">قيد المعالجة</option>
                  <option value="RESOLVED">تم الحل</option>
                  <option value="CLOSED">مغلقة</option>
                </select>
                <select
                  className="form-control"
                  style={{ flex: 1, minWidth: "120px" }}
                  value={activeTicket.priority}
                  onChange={(e) => void handleUpdateTicketMeta({ priority: e.target.value })}
                >
                  <option value="LOW">منخفضة</option>
                  <option value="MEDIUM">متوسطة</option>
                  <option value="HIGH">عالية</option>
                  <option value="URGENT">عاجلة</option>
                </select>
                <select
                  className="form-control"
                  style={{ flex: 1, minWidth: "150px" }}
                  value={activeTicket.assigned_admin || ""}
                  onChange={(e) =>
                    void handleUpdateTicketMeta({ assigned_admin: e.target.value || null })
                  }
                >
                  <option value="">تعيين موظف دعم...</option>
                  {(stats?.admins ?? []).map((adm) => (
                    <option key={adm.id} value={adm.id}>
                      {adm.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="customer-drawer-body">
              <div
                style={{
                  padding: "11px 13px",
                  borderRadius: "12px",
                  background: "var(--bg-card-elevated)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "13px",
                }}
              >
                <strong>وصف التذكرة:</strong>
                <div style={{ marginTop: "4px", color: "var(--text-secondary)" }}>
                  {activeTicket.description}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="support-chat-thread">
                {ticketMsgs.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", fontSize: "12.5px", padding: "14px" }}>
                    لا توجد رسائل بعد على هذه التذكرة. أرسل أول رد أو ملاحظة داخلية أدناه.
                  </div>
                ) : (
                  ticketMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`support-msg-bubble ${
                        m.is_internal_note ? "internal" : m.is_admin_sender ? "admin" : "user"
                      }`}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", fontSize: "11.5px", color: "var(--text-secondary)" }}>
                        <strong>
                          {m.is_internal_note
                            ? `ملاحظة داخلية (${m.sender_name})`
                            : m.is_admin_sender
                              ? `فريق الدعم — ${m.sender_name}`
                              : m.sender_name}
                        </strong>
                        <span>{new Date(m.created_at).toLocaleString("ar-IQ")}</span>
                      </div>
                      <div>{m.body}</div>
                    </div>
                  ))
                )}
              </div>

              {/* Canned Replies */}
              {settings?.canned_replies && settings.canned_replies.length > 0 && (
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>ردود سريعة:</span>
                  {settings.canned_replies.map((cr) => (
                    <button
                      key={cr.id}
                      type="button"
                      className="canned-reply-chip"
                      onClick={() => setTicketReplyBody(cr.body)}
                    >
                      {cr.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Reply Box */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <textarea
                  rows={3}
                  className="form-control"
                  placeholder={ticketReplyInternal ? "اكتب ملاحظة داخلية للفريق (لن يراها العميل)..." : "اكتب ردك على التذكرة..."}
                  value={ticketReplyBody}
                  onChange={(e) => setTicketReplyBody(e.target.value)}
                />
                <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12.5px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={ticketReplyInternal}
                      onChange={(e) => setTicketReplyInternal(e.target.checked)}
                    />
                    ملاحظة داخلية للفريق فقط
                  </label>
                  {!ticketReplyInternal && (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={ticketNotifyUser}
                        onChange={(e) => setTicketNotifyUser(e.target.checked)}
                      />
                      إرسال إشعار فوري للمستخدم
                    </label>
                  )}
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    disabled={sendingTicketReply || !ticketReplyBody.trim()}
                    onClick={() => void handleSendTicketReply(false)}
                  >
                    <Send size={14} /> إرسال الرد
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={sendingTicketReply || !ticketReplyBody.trim()}
                    onClick={() => void handleSendTicketReply(true)}
                  >
                    <CheckCircle2 size={14} /> إرسال وحل التذكرة
                  </button>
                </div>
              </div>

              {/* Linked Order Live Chat */}
              {activeTicket.order && (
                <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      orderChatOpen
                        ? setOrderChatOpen(false)
                        : void loadLinkedOrderChat(activeTicket.order!)
                    }
                  >
                    <MessageSquare size={14} />
                    {orderChatOpen
                      ? `إخفاء محادثة الطلب #${activeTicket.order_number}`
                      : `معاينة والتدخل في محادثة الطلب #${activeTicket.order_number}`}
                  </button>
                  {orderChatOpen && (
                    <>
                      <div className="support-chat-thread" style={{ maxHeight: "180px" }}>
                        {orderChatMsgs.length === 0 ? (
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", textAlign: "center" }}>
                            لا توجد رسائل مسجلة بين العميل والمندوب على هذا الطلب.
                          </div>
                        ) : (
                          orderChatMsgs.map((m) => (
                            <div key={m.id} className="support-msg-bubble user">
                              <strong style={{ fontSize: "11.5px" }}>{m.sender_name || m.sender_phone}</strong>
                              <span>{m.body}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <input
                          className="form-control"
                          placeholder="إرسال رسالة تدخل / وساطة من الدعم داخل محادثة الطلب..."
                          value={orderChatReply}
                          onChange={(e) => setOrderChatReply(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-yellow"
                          onClick={() => void handleSendOrderChatMessage(activeTicket.order!)}
                        >
                          إرسال
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SLIDE-OVER DRAWER: COMPLAINT RESOLUTION ==================== */}
      {activeComplaint && (
        <div className="customer-drawer-backdrop" onClick={() => setActiveComplaint(null)}>
          <div className="customer-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="customer-drawer-header">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>معالجة الشكوى والتعويض</h3>
                <button className="icon-action-btn" onClick={() => setActiveComplaint(null)}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                المشتكي: {activeComplaint.complainant_name || "—"} ({activeComplaint.complainant_phone}) • ضد:{" "}
                {activeComplaint.against_type_ar || AGAINST_TYPE_AR[activeComplaint.against_type] || activeComplaint.against_type}
              </div>
            </div>

            <form className="customer-drawer-body" onSubmit={handleResolveComplaint}>
              <div className="pnl-statement-card">
                <strong>نص الشكوى:</strong>
                <div style={{ fontSize: "13.5px", color: "var(--text-secondary)" }}>
                  {activeComplaint.description}
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">الإجراء والحالة الجديدة</label>
                <select
                  className="form-control"
                  value={complaintResolveStatus}
                  onChange={(e) =>
                    setComplaintResolveStatus(
                      e.target.value as "INVESTIGATING" | "RESOLVED" | "DISMISSED"
                    )
                  }
                >
                  <option value="INVESTIGATING">قيد التحقيق والمراجعة</option>
                  <option value="RESOLVED">محلولة (تمت المعالجة)</option>
                  <option value="DISMISSED">مرفوضة / غير مطابقة</option>
                </select>
              </div>

              {complaintResolveStatus === "RESOLVED" && (
                <div className="form-field">
                  <label className="form-label">تعويض مالي فوري في محفظة المشتكي (د.ع — اختياري)</label>
                  <input
                    type="number"
                    min={0}
                    className="form-control"
                    value={complaintCompIqd}
                    onChange={(e) => setComplaintCompIqd(e.target.value)}
                  />
                </div>
              )}

              <div className="form-field">
                <label className="form-label">ملاحظة الحل والتوثيق</label>
                <textarea
                  rows={3}
                  className="form-control"
                  placeholder="تفاصيل القرار والإجراء المتخذ..."
                  value={complaintNote}
                  onChange={(e) => setComplaintNote(e.target.value)}
                />
              </div>

              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                <input
                  type="checkbox"
                  checked={complaintNotify}
                  onChange={(e) => setComplaintNotify(e.target.checked)}
                />
                إرسال إشعار فوري للمشتكي بنتيجة المعالجة
              </label>

              <button type="submit" className="btn btn-yellow" disabled={savingComplaint}>
                {savingComplaint ? "جارٍ التنفيذ..." : "حفظ القرار وتنفيذ الإجراء"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SLIDE-OVER DRAWER: DISPUTE ARBITRATION ==================== */}
      {activeDispute && (
        <div className="customer-drawer-backdrop" onClick={() => setActiveDispute(null)}>
          <div className="customer-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="customer-drawer-header">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                  التحكيم المالي للنزاع — #{activeDispute.order_number}
                </h3>
                <button className="icon-action-btn" onClick={() => setActiveDispute(null)}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                صاحب النزاع: {activeDispute.opened_by_name || activeDispute.opened_by_phone} • المبلغ المتنازع عليه:{" "}
                <strong style={{ color: "#FFC700" }}>{fmtIqd(activeDispute.disputed_amount_iqd)}</strong>
              </div>
            </div>

            <form className="customer-drawer-body" onSubmit={handleResolveDispute}>
              <div className="form-field">
                <label className="form-label">قرار التحكيم</label>
                <select
                  className="form-control"
                  value={disputeResolveStatus}
                  onChange={(e) =>
                    setDisputeResolveStatus(
                      e.target.value as "UNDER_REVIEW" | "RESOLVED_REFUND" | "RESOLVED_REJECTED"
                    )
                  }
                >
                  <option value="UNDER_REVIEW">إبقاء قيد المراجعة</option>
                  <option value="RESOLVED_REFUND">موافقة على الاسترداد (RESOLVED_REFUND)</option>
                  <option value="RESOLVED_REJECTED">رفض النزاع بدون استرداد</option>
                </select>
              </div>

              {disputeResolveStatus === "RESOLVED_REFUND" && (
                <>
                  <div className="form-field">
                    <label className="form-label">مبلغ الاسترداد المعتمد (د.ع)</label>
                    <input
                      type="number"
                      min={0}
                      className="form-control"
                      value={disputeRefundIqd}
                      onChange={(e) => setDisputeRefundIqd(e.target.value)}
                    />
                  </div>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                    <input
                      type="checkbox"
                      checked={disputeExecRefund}
                      onChange={(e) => setDisputeExecRefund(e.target.checked)}
                    />
                    تنفيذ الإيداع المالي الفوري في محفظة المستخدم (قيد WalletLedger محمي)
                  </label>
                </>
              )}

              <div className="form-field">
                <label className="form-label">حيثيات القرار</label>
                <textarea
                  rows={3}
                  className="form-control"
                  placeholder="مثال: تمت مراجعة فاتورة الطلب وموافقة الإدارة على استرداد المبلغ..."
                  value={disputeDecision}
                  onChange={(e) => setDisputeDecision(e.target.value)}
                />
              </div>

              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                <input
                  type="checkbox"
                  checked={disputeNotify}
                  onChange={(e) => setDisputeNotify(e.target.checked)}
                />
                إشعار المستخدم فوراً بقرار التحكيم
              </label>

              <button type="submit" className="btn btn-yellow" disabled={savingDispute}>
                {savingDispute ? "جارٍ التنفيذ..." : "اعتماد قرار النزاع"}
              </button>

              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "10px" }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    orderChatOpen ? setOrderChatOpen(false) : void loadLinkedOrderChat(activeDispute.order)
                  }
                >
                  <MessageSquare size={14} /> مراجعة محادثة الطلب #{activeDispute.order_number}
                </button>
                {orderChatOpen && (
                  <div className="support-chat-thread" style={{ marginTop: "8px", maxHeight: "170px" }}>
                    {orderChatMsgs.length === 0 ? (
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", textAlign: "center" }}>
                        لا توجد رسائل في محادثة هذا الطلب.
                      </div>
                    ) : (
                      orderChatMsgs.map((m) => (
                        <div key={m.id} className="support-msg-bubble user">
                          <strong style={{ fontSize: "11.5px" }}>{m.sender_name || m.sender_phone}</strong>
                          <span>{m.body}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CREATE TICKET ==================== */}
      {newTicketOpen && (
        <div className="modal-backdrop" onClick={() => setNewTicketOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>فتح تذكرة دعم جديدة</h3>
              <button className="icon-action-btn" onClick={() => setNewTicketOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateTicket} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">المستخدم المعني (عميل / مندوب / تاجر)</label>
                    <select
                      className="form-control"
                      value={newTicketForm.user_id}
                      onChange={(e) => setNewTicketForm((f) => ({ ...f, user_id: e.target.value }))}
                    >
                      <option value="">حساب الإدارة الحالي</option>
                      {usersList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({u.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">ربط بطلب (اختياري)</label>
                    <select
                      className="form-control"
                      value={newTicketForm.order}
                      onChange={(e) => setNewTicketForm((f) => ({ ...f, order: e.target.value }))}
                    >
                      <option value="">بدون طلب محدد</option>
                      {(stats?.recent_orders ?? []).map((o) => (
                        <option key={o.id} value={o.id}>
                          #{o.order_number} — {o.customer_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">التصنيف</label>
                    <select
                      className="form-control"
                      value={newTicketForm.category}
                      onChange={(e) => setNewTicketForm((f) => ({ ...f, category: e.target.value }))}
                    >
                      <option value="GENERAL">استفسار عام</option>
                      <option value="ORDER_DELAY">تأخر طلب</option>
                      <option value="WALLET_BILLING">محفظة ومدفوعات</option>
                      <option value="TECHNICAL">مشكلة تقنية</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">الأولوية</label>
                    <select
                      className="form-control"
                      value={newTicketForm.priority}
                      onChange={(e) => setNewTicketForm((f) => ({ ...f, priority: e.target.value }))}
                    >
                      <option value="LOW">منخفضة</option>
                      <option value="MEDIUM">متوسطة</option>
                      <option value="HIGH">عالية</option>
                      <option value="URGENT">عاجلة</option>
                    </select>
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">الموضوع *</label>
                  <input
                    required
                    className="form-control"
                    value={newTicketForm.subject}
                    onChange={(e) => setNewTicketForm((f) => ({ ...f, subject: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">التفاصيل *</label>
                  <textarea
                    required
                    rows={3}
                    className="form-control"
                    value={newTicketForm.description}
                    onChange={(e) => setNewTicketForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setNewTicketOpen(false)}>إلغاء</button>
                <button type="submit" className="btn btn-yellow">إنشاء التذكرة</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
