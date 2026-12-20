import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bike,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Coins,
  Download,
  Edit3,
  FileSpreadsheet,
  MapPin,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import type {
  CityRecord,
  PlatformExpensePayload,
  PlatformExpenseRecord,
  ReportsResponse,
} from "../types/api";

type ReportTab =
  | "pnl"
  | "expenses"
  | "cashflow"
  | "stores"
  | "riders"
  | "regions"
  | "orders";

type DatePreset = "ALL" | "TODAY" | "7D" | "30D" | "THIS_MONTH" | "LAST_MONTH";

type CsvSection = "orders" | "pnl" | "stores" | "riders" | "governorates" | "expenses";

const EXPENSE_CATEGORIES: Array<{
  value: PlatformExpenseRecord["category"];
  label: string;
}> = [
  { value: "MARKETING", label: "تسويق وإعلانات" },
  { value: "SALARIES", label: "رواتب وأجور" },
  { value: "SERVERS_TECH", label: "سيرفرات وتقنية وبرمجة" },
  { value: "OFFICE_RENT", label: "إيجار ومصاريف مكتب" },
  { value: "RIDER_INCENTIVES", label: "حوافز ومكافآت المناديب" },
  { value: "COMPENSATION_LOSS", label: "تعويضات وخسائر تشغيلية" },
  { value: "SUPPORT_OPS", label: "دعم فني وتشغيل يومي" },
  { value: "OTHER", label: "مصاريف أخرى" },
];

const EXPENSE_CHANNELS: Array<{
  value: PlatformExpenseRecord["payment_channel"];
  label: string;
}> = [
  { value: "CASH", label: "نقدي / صندوق" },
  { value: "ZAIN_CASH", label: "زين كاش" },
  { value: "MASTERCARD", label: "ماستر كارد / كي كارد" },
  { value: "BANK_TRANSFER", label: "تحويل مصرفي" },
  { value: "OTHER", label: "أخرى" },
];

const ORDER_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "COMPLETED", label: "مكتمل" },
  { value: "DELIVERED", label: "تم التوصيل" },
  { value: "CANCELLED", label: "ملغي" },
  { value: "FAILED", label: "متعذر" },
  { value: "DISPUTED", label: "قيد النزاع" },
  { value: "CREATED", label: "تم الإنشاء" },
  { value: "PREPARING", label: "قيد التجهيز" },
  { value: "EN_ROUTE_TO_CUSTOMER", label: "في الطريق للعميل" },
];

function fmtIqd(n: number | undefined | null): string {
  const v = Number(n ?? 0);
  return `${v.toLocaleString("en-US")} د.ع`;
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getStatusBadgeClass(st: string): string {
  if (st === "COMPLETED" || st === "DELIVERED") return "badge-green";
  if (st === "CANCELLED" || st === "FAILED" || st === "DISPUTED") return "badge-red";
  if (st === "CREATED" || st === "PENDING_MERCHANT" || st === "SEARCHING_RIDER") return "badge-amber";
  return "badge-blue";
}

function DeltaPill({ value, invert = false }: { value?: number | null; invert?: boolean }) {
  if (value === undefined || value === null) return null;
  const isPositive = value >= 0;
  const isGood = invert ? !isPositive : isPositive;
  return (
    <span
      className="kpi-pill"
      style={{
        background: isGood ? "rgba(16, 185, 129, 0.25)" : "rgba(239, 68, 68, 0.28)",
        color: "#FFFFFF",
      }}
    >
      {isPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {isPositive ? `+${value}%` : `${value}%`} مقارنة بالسابق
    </span>
  );
}

function ProfitLossTimelineChart({
  series,
}: {
  series: ReportsResponse["daily_series"];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!series || series.length === 0) {
    return (
      <div style={{ padding: "24px", textAlign: "center", color: "var(--text-secondary)" }}>
        لا توجد بيانات زمنية كافية لعرض الرسم البياني في الفترة المحددة.
      </div>
    );
  }

  const count = series.length;
  const colW = Math.max(44, Math.min(72, Math.floor(820 / count)));
  const svgWidth = Math.max(640, count * colW + 84);
  const svgHeight = 250;
  const padTop = 22;
  const padBottom = 38;
  const padLeft = 56;
  const padRight = 20;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const maxMagnitude = Math.max(
    1,
    ...series.map((p) =>
      Math.max(p.revenues_iqd, p.losses_iqd + p.expenses_iqd, Math.abs(p.net_profit_iqd))
    )
  );
  const minNet = Math.min(0, ...series.map((p) => p.net_profit_iqd));
  const zeroY =
    minNet < 0
      ? padTop + (maxMagnitude / (maxMagnitude + Math.abs(minNet))) * plotH
      : padTop + plotH;

  const scalePos = (val: number) => (val / (maxMagnitude + Math.abs(minNet))) * plotH;
  const valueToY = (val: number) => zeroY - scalePos(val);

  const barW = Math.max(8, Math.min(18, colW * 0.28));
  const stepX = plotW / count;

  const polyPoints = series
    .map((p, idx) => {
      const cx = padLeft + idx * stepX + stepX / 2;
      const cy = valueToY(p.net_profit_iqd);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "12.5px", flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 11, height: 11, borderRadius: 3, background: "#10B981", display: "inline-block" }} />
            الإيرادات
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 11, height: 11, borderRadius: 3, background: "#EF4444", display: "inline-block" }} />
            الخسائر والمصاريف
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 14, height: 3, borderRadius: 2, background: "#FFC700", display: "inline-block" }} />
            صافي الربح / الخسارة
          </span>
        </div>

        {activePoint ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              padding: "5px 12px",
              borderRadius: "10px",
              background: "var(--bg-card-elevated)",
              border: "1px solid var(--border-gold)",
              fontSize: "12px",
            }}
          >
            <strong>{activePoint.date}</strong>
            <span>طلبات: {activePoint.orders}</span>
            <span style={{ color: "#34D399" }}>إيراد: {fmtIqd(activePoint.revenues_iqd)}</span>
            <span style={{ color: "#F87171" }}>
              خسائر/مصاريف: {fmtIqd(activePoint.losses_iqd + activePoint.expenses_iqd)}
            </span>
            <strong style={{ color: activePoint.net_profit_iqd >= 0 ? "#FFC700" : "#EF4444" }}>
              الصافي: {fmtIqd(activePoint.net_profit_iqd)}
            </strong>
          </div>
        ) : (
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
            مرّر المؤشر فوق أي عمود لعرض تفاصيل اليوم
          </span>
        )}
      </div>

      <div className="reports-chart-wrap">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ width: "100%", minWidth: "560px", height: "240px", display: "block" }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padTop + plotH * frac;
            return (
              <line
                key={frac}
                x1={padLeft}
                x2={svgWidth - padRight}
                y1={y}
                y2={y}
                stroke="rgba(148, 163, 184, 0.16)"
                strokeDasharray="4 4"
              />
            );
          })}

          <line
            x1={padLeft}
            x2={svgWidth - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke="rgba(148, 163, 184, 0.45)"
            strokeWidth={1.2}
          />
          <text
            x={padLeft - 8}
            y={zeroY + 4}
            textAnchor="end"
            fontSize="10"
            fill="currentColor"
            opacity={0.7}
          >
            0
          </text>
          <text
            x={padLeft - 8}
            y={padTop + 8}
            textAnchor="end"
            fontSize="10"
            fill="currentColor"
            opacity={0.7}
          >
            {maxMagnitude >= 1000 ? `${Math.round(maxMagnitude / 1000)}k` : maxMagnitude}
          </text>

          {series.map((p, idx) => {
            const cx = padLeft + idx * stepX + stepX / 2;
            const revH = Math.max(p.revenues_iqd > 0 ? 3 : 0, scalePos(p.revenues_iqd));
            const outTotal = p.losses_iqd + p.expenses_iqd;
            const outH = Math.max(outTotal > 0 ? 3 : 0, scalePos(outTotal));
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={p.date}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isHovered && (
                  <rect
                    x={padLeft + idx * stepX + 2}
                    y={padTop}
                    width={stepX - 4}
                    height={plotH}
                    rx={8}
                    fill="rgba(255, 199, 0, 0.08)"
                  />
                )}
                <rect
                  x={cx - barW - 1.5}
                  y={zeroY - revH}
                  width={barW}
                  height={revH}
                  rx={3}
                  fill="#10B981"
                  opacity={isHovered ? 1 : 0.85}
                />
                <rect
                  x={cx + 1.5}
                  y={zeroY - outH}
                  width={barW}
                  height={outH}
                  rx={3}
                  fill="#EF4444"
                  opacity={isHovered ? 1 : 0.85}
                />
                {(count <= 16 || idx % Math.ceil(count / 12) === 0 || idx === count - 1) && (
                  <text
                    x={cx}
                    y={svgHeight - 12}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="currentColor"
                    opacity={isHovered ? 1 : 0.72}
                    fontWeight={isHovered ? 700 : 500}
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}

          {series.length > 1 && (
            <polyline
              fill="none"
              stroke="#FFC700"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polyPoints}
            />
          )}

          {series.map((p, idx) => {
            const cx = padLeft + idx * stepX + stepX / 2;
            const cy = valueToY(p.net_profit_iqd);
            const isHovered = hoveredIdx === idx;
            return (
              <circle
                key={`pt-${p.date}`}
                cx={cx}
                cy={cy}
                r={isHovered ? 5.5 : 3.5}
                fill={p.net_profit_iqd >= 0 ? "#FFC700" : "#EF4444"}
                stroke="#0D1B3E"
                strokeWidth={1.5}
                style={{ pointerEvents: "none" }}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ReportsPage() {
  const [report, setReport] = useState<ReportsResponse | null>(null);
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ReportTab>("pnl");
  const [preset, setPreset] = useState<DatePreset>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [orderType, setOrderType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [cityId, setCityId] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersPageSize, setOrdersPageSize] = useState(20);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Operating expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<PlatformExpenseRecord | null>(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState<PlatformExpensePayload>({
    title: "",
    category: "OTHER",
    amount_iqd: 0,
    expense_date: isoDate(new Date()),
    payment_channel: "CASH",
    reference_no: "",
    notes: "",
  });

  function buildParams(
    overrides?: Partial<{
      dateFrom: string;
      dateTo: string;
      orderType: string;
      statusFilter: string;
      paymentMethod: string;
      cityId: string;
    }>
  ): string {
    const df = overrides?.dateFrom !== undefined ? overrides.dateFrom : dateFrom;
    const dt = overrides?.dateTo !== undefined ? overrides.dateTo : dateTo;
    const ot = overrides?.orderType !== undefined ? overrides.orderType : orderType;
    const st = overrides?.statusFilter !== undefined ? overrides.statusFilter : statusFilter;
    const pm = overrides?.paymentMethod !== undefined ? overrides.paymentMethod : paymentMethod;
    const cid = overrides?.cityId !== undefined ? overrides.cityId : cityId;

    const p = new URLSearchParams();
    if (df) p.set("date_from", df);
    if (dt) p.set("date_to", dt);
    if (ot) p.set("order_type", ot);
    if (st) p.set("status", st);
    if (pm) p.set("payment_method", pm);
    if (cid) p.set("city_id", cid);
    return p.toString();
  }

  async function load(customQuery?: string) {
    setLoading(true);
    setErrorMsg("");
    try {
      const q = customQuery !== undefined ? customQuery : buildParams();
      const data = await api.getReports(q);
      setReport(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تحميل بيانات التقرير.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    api
      .getCities()
      .then((list) => setCities(list))
      .catch(() => setCities([]));
  }, []);

  function applyPreset(nextPreset: DatePreset) {
    setPreset(nextPreset);
    const now = new Date();
    let df = "";
    let dt = "";
    if (nextPreset === "TODAY") {
      df = isoDate(now);
      dt = isoDate(now);
    } else if (nextPreset === "7D") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      df = isoDate(start);
      dt = isoDate(now);
    } else if (nextPreset === "30D") {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      df = isoDate(start);
      dt = isoDate(now);
    } else if (nextPreset === "THIS_MONTH") {
      df = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
      dt = isoDate(now);
    } else if (nextPreset === "LAST_MONTH") {
      const firstLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastLast = new Date(now.getFullYear(), now.getMonth(), 0);
      df = isoDate(firstLast);
      dt = isoDate(lastLast);
    }
    setDateFrom(df);
    setDateTo(dt);
    void load(buildParams({ dateFrom: df, dateTo: dt }));
  }

  function resetAllFilters() {
    setPreset("ALL");
    setDateFrom("");
    setDateTo("");
    setOrderType("");
    setStatusFilter("");
    setPaymentMethod("");
    setCityId("");
    setTableSearch("");
    void load("");
  }

  async function handleExport(section: CsvSection) {
    setExportMenuOpen(false);
    try {
      await api.downloadReportsCsv(buildParams(), section);
      setToast({ kind: "success", text: "تم تصدير ملف التقرير بصيغة CSV بنجاح." });
    } catch (err) {
      setToast({
        kind: "error",
        text: err instanceof Error ? err.message : "تعذر تصدير التقرير.",
      });
    }
  }

  function openCreateExpense() {
    setEditingExpense(null);
    setExpenseForm({
      title: "",
      category: "OTHER",
      amount_iqd: 0,
      expense_date: isoDate(new Date()),
      payment_channel: "CASH",
      reference_no: "",
      notes: "",
    });
    setExpenseModalOpen(true);
  }

  function openEditExpense(exp: PlatformExpenseRecord) {
    setEditingExpense(exp);
    setExpenseForm({
      title: exp.title,
      category: exp.category,
      amount_iqd: exp.amount_iqd,
      expense_date: exp.expense_date,
      payment_channel: exp.payment_channel,
      reference_no: exp.reference_no,
      notes: exp.notes,
    });
    setExpenseModalOpen(true);
  }

  async function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expenseForm.title.trim() || expenseForm.amount_iqd <= 0) {
      setToast({ kind: "error", text: "يرجى إدخال عنوان المصروف ومبلغ أكبر من صفر." });
      return;
    }
    setSavingExpense(true);
    try {
      if (editingExpense) {
        await api.updatePlatformExpense(editingExpense.id, expenseForm);
        setToast({ kind: "success", text: "تم تحديث المصروف التشغيلي وإعادة احتساب الأرباح." });
      } else {
        await api.createPlatformExpense(expenseForm);
        setToast({ kind: "success", text: "تم تسجيل المصروف التشغيلي وإدراجه في قائمة الأرباح والخسائر." });
      }
      setExpenseModalOpen(false);
      await load();
    } catch (err) {
      setToast({
        kind: "error",
        text: err instanceof Error ? err.message : "تعذر حفظ المصروف التشغيلي.",
      });
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(exp: PlatformExpenseRecord) {
    if (!window.confirm(`هل أنت متأكد من حذف المصروف "${exp.title}" (${fmtIqd(exp.amount_iqd)})؟`)) {
      return;
    }
    try {
      await api.deletePlatformExpense(exp.id);
      setToast({ kind: "success", text: "تم حذف المصروف وتحديث صافي الربح." });
      await load();
    } catch (err) {
      setToast({
        kind: "error",
        text: err instanceof Error ? err.message : "تعذر حذف المصروف.",
      });
    }
  }

  const filteredStores = useMemo(() => {
    if (!report) return [];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return report.top_stores;
    return report.top_stores.filter(
      (s) => s.name_ar.toLowerCase().includes(q) || s.city.toLowerCase().includes(q)
    );
  }, [report, tableSearch]);

  const filteredRiders = useMemo(() => {
    if (!report) return [];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return report.top_riders;
    return report.top_riders.filter(
      (r) => r.full_name.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q)
    );
  }, [report, tableSearch]);

  const filteredOrders = useMemo(() => {
    if (!report) return [];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return report.rows;
    return report.rows.filter(
      (r) =>
        r.order_number.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.store.toLowerCase().includes(q) ||
        r.rider.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q)
    );
  }, [report, tableSearch]);

  const periodLabel = useMemo(() => {
    if (dateFrom && dateTo) return `من ${dateFrom} إلى ${dateTo}`;
    if (dateFrom) return `من ${dateFrom} وحتى الآن`;
    if (dateTo) return `حتى ${dateTo}`;
    return "جميع الفترات المسجلة";
  }, [dateFrom, dateTo]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Print-only executive header */}
      <div className="print-only-header">
        <div>
          <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
            تقرير منصة جيبلي المالي والتشغيلي الشامل (P&amp;L)
          </h1>
          <div style={{ fontSize: "12.5px", marginTop: "4px" }}>
            النطاق الزمني: {periodLabel}
            {report?.filters_applied.city_name ? ` • المحافظة: ${report.filters_applied.city_name}` : ""}
          </div>
        </div>
        <div style={{ textAlign: "end", fontSize: "12px" }}>
          <div>تاريخ الطباعة: {new Date().toLocaleDateString("ar-IQ")}</div>
          <div>العملة المعتمدة: دينار عراقي (د.ع)</div>
        </div>
      </div>

      {toast && (
        <div className={`toast-banner ${toast.kind} no-print`}>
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

      {errorMsg && (
        <div className="toast-banner error no-print">
          <span>{errorMsg}</span>
          <button className="btn btn-ghost" onClick={() => void load()}>
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Top Executive Header & Filters */}
      <section className="panel-card no-print">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title" style={{ fontSize: "18px" }}>
              <BarChart3 size={21} color="#FFC700" />
              <span>مركز التقارير الشامل والأرباح والخسائر</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "4px" }}>
              تحليل محاسبي متكامل لإيرادات المنصة، الخسائر والخصومات، المصاريف التشغيلية، التدفقات النقدية، وأداء المحافظات والمتاجر والمناديب.
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <button className="btn btn-yellow" onClick={openCreateExpense}>
              <Plus size={15} /> تسجيل مصروف تشغيلي
            </button>

            <div className="reports-export-dropdown">
              <button
                className="btn btn-ghost"
                onClick={() => setExportMenuOpen((v) => !v)}
              >
                <FileSpreadsheet size={15} /> تصدير CSV <ChevronDown size={14} />
              </button>
              {exportMenuOpen && (
                <div className="reports-export-menu">
                  <button className="reports-export-item" onClick={() => void handleExport("pnl")}>
                    <span>قائمة الأرباح والخسائر (P&amp;L)</span>
                    <Download size={14} />
                  </button>
                  <button className="reports-export-item" onClick={() => void handleExport("orders")}>
                    <span>تقرير الطلبات التفصيلي</span>
                    <Download size={14} />
                  </button>
                  <button className="reports-export-item" onClick={() => void handleExport("stores")}>
                    <span>تقرير أداء المتاجر</span>
                    <Download size={14} />
                  </button>
                  <button className="reports-export-item" onClick={() => void handleExport("riders")}>
                    <span>تقرير أداء المناديب</span>
                    <Download size={14} />
                  </button>
                  <button className="reports-export-item" onClick={() => void handleExport("governorates")}>
                    <span>تقرير المحافظات</span>
                    <Download size={14} />
                  </button>
                  <button className="reports-export-item" onClick={() => void handleExport("expenses")}>
                    <span>سجل المصاريف التشغيلية</span>
                    <Download size={14} />
                  </button>
                </div>
              )}
            </div>

            <button className="btn btn-ghost" onClick={() => window.print()}>
              <Printer size={15} /> طباعة / PDF
            </button>
            <button className="btn btn-ghost" onClick={() => void load()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Date Presets */}
        <div className="reports-preset-bar">
          <span style={{ fontSize: "12.5px", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <Calendar size={14} /> الفترة:
          </span>
          {(
            [
              ["ALL", "كل الفترة"],
              ["TODAY", "اليوم"],
              ["7D", "آخر 7 أيام"],
              ["30D", "آخر 30 يوم"],
              ["THIS_MONTH", "هذا الشهر"],
              ["LAST_MONTH", "الشهر الماضي"],
            ] as Array<[DatePreset, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              className={`reports-preset-chip ${preset === key ? "active" : ""}`}
              onClick={() => applyPreset(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Multi-Dimensional Filters */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="date"
            dir="ltr"
            className="search-input"
            style={{ minWidth: "145px" }}
            value={dateFrom}
            onChange={(e) => {
              setPreset("ALL");
              setDateFrom(e.target.value);
            }}
            title="من تاريخ"
          />
          <input
            type="date"
            dir="ltr"
            className="search-input"
            style={{ minWidth: "145px" }}
            value={dateTo}
            onChange={(e) => {
              setPreset("ALL");
              setDateTo(e.target.value);
            }}
            title="إلى تاريخ"
          />
          <select
            className="search-input"
            style={{ minWidth: "160px" }}
            value={orderType}
            onChange={(e) => setOrderType(e.target.value)}
          >
            <option value="">كل أنواع الطلبات</option>
            <option value="PARTNER_STORE">متاجر ومطاعم</option>
            <option value="PRIVATE_RIDER">مندوب خاص</option>
            <option value="NON_PARTNER_PURCHASE">متجر غير مشترك</option>
          </select>
          <select
            className="search-input"
            style={{ minWidth: "155px" }}
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
          >
            <option value="">كل المحافظات (18)</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name_ar}
              </option>
            ))}
          </select>
          <select
            className="search-input"
            style={{ minWidth: "145px" }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">كل الحالات</option>
            {ORDER_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            className="search-input"
            style={{ minWidth: "150px" }}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="">كل طرق الدفع</option>
            <option value="COD">نقداً عند الاستلام</option>
            <option value="WALLET">المحفظة</option>
            <option value="ONLINE">دفع إلكتروني</option>
          </select>

          <button className="btn btn-yellow" onClick={() => void load()}>
            تطبيق الفلاتر
          </button>
          <button className="btn btn-ghost" onClick={resetAllFilters}>
            إعادة تعيين
          </button>
        </div>

        {report?.filters_applied.scoped_warning && (
          <div
            style={{
              fontSize: "12.5px",
              padding: "8px 12px",
              borderRadius: "10px",
              background: "rgba(245, 158, 11, 0.14)",
              border: "1px solid rgba(245, 158, 11, 0.35)",
              color: "#FBBF24",
            }}
          >
            تنبيه محاسبي: تم تطبيق فلاتر طلبات محددة (نوع/حالة/دفع/محافظة). بنود الاشتراكات والاستردادات والمصاريف العامة تتأثر بالنطاق الزمني فقط.
          </div>
        )}
      </section>

      {loading || !report ? (
        <section className="panel-card">
          <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ احتساب التقارير المالية وقائمة الأرباح والخسائر...
          </div>
        </section>
      ) : (
        <>
          {/* 4 High-Contrast Executive KPI Cards */}
          <div className="kpi-grid">
            <div className={`kpi-card ${report.summary.is_profitable ? "kpi-green" : "kpi-red"}`}>
              <div className="kpi-top">
                <div>
                  <div className="kpi-label">
                    {report.summary.is_profitable ? "صافي الربح المحاسبي" : "صافي الخسارة المحاسبية"}
                  </div>
                  <div className="kpi-value" style={{ fontSize: "24px" }}>
                    {fmtIqd(report.summary.net_profit_iqd)}
                  </div>
                </div>
                {report.summary.is_profitable ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                <span className="kpi-pill">هامش الربح: {report.summary.profit_margin_percent}%</span>
                {report.comparison.has_comparison && (
                  <DeltaPill value={report.comparison.net_profit_delta_pct} />
                )}
              </div>
            </div>

            <div className="kpi-card kpi-blue">
              <div className="kpi-top">
                <div>
                  <div className="kpi-label">إجمالي إيرادات المنصة</div>
                  <div className="kpi-value" style={{ fontSize: "24px" }}>
                    {fmtIqd(report.summary.total_revenues_iqd)}
                  </div>
                </div>
                <Coins size={24} />
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                <span className="kpi-pill">إجمالي قيمة الطلبات: {fmtIqd(report.summary.gross_sales_iqd)}</span>
                <span className="kpi-pill">نسبة الاستقطاع: {report.summary.take_rate_percent}%</span>
              </div>
            </div>

            <div className="kpi-card kpi-red">
              <div className="kpi-top">
                <div>
                  <div className="kpi-label">إجمالي الخسائر والمصاريف</div>
                  <div className="kpi-value" style={{ fontSize: "24px" }}>
                    {fmtIqd(report.summary.total_expenses_and_losses_iqd)}
                  </div>
                </div>
                <AlertTriangle size={24} />
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                <span className="kpi-pill">خسائر مباشرة: {fmtIqd(report.summary.total_direct_losses_iqd)}</span>
                <span className="kpi-pill">مصاريف تشغيل: {fmtIqd(report.summary.total_operating_expenses_iqd)}</span>
              </div>
            </div>

            <div className="kpi-card kpi-gold">
              <div className="kpi-top">
                <div>
                  <div className="kpi-label">كفاءة الطلبات والتشغيل</div>
                  <div className="kpi-value" style={{ fontSize: "24px" }}>
                    {report.summary.total_orders.toLocaleString("en-US")} طلب
                  </div>
                </div>
                <ShoppingBag size={24} />
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
                <span className="kpi-pill">الإنجاز: {report.summary.completion_rate_percent}%</span>
                <span className="kpi-pill">الإلغاء: {report.summary.cancellation_rate_percent}%</span>
                <span className="kpi-pill">متوسط الطلب: {fmtIqd(report.summary.average_order_value_iqd)}</span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <section className="panel-card" style={{ gap: "16px" }}>
            <div
              className="drawer-tabs no-print"
              style={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(
                  [
                    ["pnl", "الأرباح والخسائر"],
                    ["expenses", `المصاريف التشغيلية (${report.expenses.length})`],
                    ["cashflow", "التدفق النقدي والمحافظ"],
                    ["stores", `أداء المتاجر (${report.top_stores.length})`],
                    ["riders", `أداء المندوبين (${report.top_riders.length})`],
                    ["regions", "المحافظات والعملاء والإلغاءات"],
                    ["orders", `سجل الطلبات (${report.rows.length})`],
                  ] as Array<[ReportTab, string]>
                ).map(([tabKey, tabLabel]) => (
                  <button
                    key={tabKey}
                    className={`drawer-tab ${activeTab === tabKey ? "active" : ""}`}
                    onClick={() => setActiveTab(tabKey)}
                  >
                    {tabLabel}
                  </button>
                ))}
              </div>

              {(activeTab === "stores" || activeTab === "riders" || activeTab === "orders") && (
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
                    style={{ paddingInlineStart: "32px", minWidth: "220px", height: "36px" }}
                    placeholder="بحث في النتائج..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                  />
                </div>
              )}
            </div>

            {/* TAB 1: PROFIT & LOSS (P&L) */}
            {activeTab === "pnl" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                {/* Executive Verdict Banner */}
                <div className={`pnl-verdict-banner ${report.pnl.net.is_profitable ? "profit" : "loss"}`}>
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 700, opacity: 0.85 }}>
                      خلاصة المركز المالي ({periodLabel})
                    </div>
                    <div style={{ fontSize: "20px", fontWeight: 800, marginTop: "4px" }}>
                      {report.pnl.net.is_profitable
                        ? `المنصة تحقق صافي ربح قدره ${fmtIqd(report.pnl.net.net_profit_iqd)}`
                        : `المنصة تسجل صافي خسارة قدرها ${fmtIqd(Math.abs(report.pnl.net.net_profit_iqd))}`}
                    </div>
                    <div style={{ fontSize: "12.5px", marginTop: "4px", color: "var(--text-secondary)" }}>
                      الإيرادات ({fmtIqd(report.pnl.revenues.total_revenues_iqd)}) − الخسائر المباشرة ({fmtIqd(report.pnl.losses.total_direct_losses_iqd)}) − المصاريف التشغيلية ({fmtIqd(report.pnl.losses.operating_expenses_iqd)}) = {fmtIqd(report.pnl.net.net_profit_iqd)}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <div
                      style={{
                        padding: "8px 14px",
                        borderRadius: "12px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-subtle)",
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>الربح الإجمالي</div>
                      <strong style={{ fontSize: "15px" }}>{fmtIqd(report.pnl.net.gross_profit_iqd)}</strong>
                    </div>
                    <div
                      style={{
                        padding: "8px 14px",
                        borderRadius: "12px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-subtle)",
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>هامش صافي الربح</div>
                      <strong style={{ fontSize: "15px", color: "#FFC700" }}>
                        {report.pnl.net.profit_margin_percent}%
                      </strong>
                    </div>
                  </div>
                </div>

                {/* SVG Timeline Chart */}
                <div className="pnl-statement-card">
                  <div className="panel-header">
                    <h3 className="panel-title">
                      <TrendingUp size={17} color="#FFC700" />
                      <span>الأرباح والخسائر والإيرادات الزمنية</span>
                    </h3>
                  </div>
                  <ProfitLossTimelineChart series={report.daily_series} />
                </div>

                {/* Two-Column Formal P&L Accounting Statement */}
                <div className="reports-pnl-grid">
                  {/* Revenues Column */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title" style={{ color: "#34D399" }}>
                      <CheckCircle2 size={17} />
                      <span>أولاً: إيرادات المنصة</span>
                    </h3>
                    <div className="pnl-line-row">
                      <span>عمولات الطلبات المحصلة</span>
                      <strong>{fmtIqd(report.pnl.revenues.order_commissions_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>رسوم الخدمة على الطلبات المكتملة</span>
                      <strong>{fmtIqd(report.pnl.revenues.service_fees_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>إيرادات اشتراكات المناديب المدفوعة</span>
                      <strong>{fmtIqd(report.pnl.revenues.subscription_revenue_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>غرامات الإلغاء المستحقة للمنصة</span>
                      <strong>{fmtIqd(report.pnl.revenues.cancellation_penalties_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>قيود وتعديلات دائنة على محفظة المنصة</span>
                      <strong>{fmtIqd(report.pnl.revenues.other_platform_credits_iqd)}</strong>
                    </div>
                    <div className="pnl-total-row revenue">
                      <span>إجمالي إيرادات المنصة</span>
                      <span>{fmtIqd(report.pnl.revenues.total_revenues_iqd)}</span>
                    </div>
                  </div>

                  {/* Losses & Operating Expenses Column */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title" style={{ color: "#F87171" }}>
                      <AlertTriangle size={17} />
                      <span>ثانياً: الخسائر والخصومات والمصاريف</span>
                    </h3>
                    <div className="pnl-line-row">
                      <span>خصومات الكوبونات والعروض الممولة على الطلبات</span>
                      <strong>{fmtIqd(report.pnl.losses.order_discounts_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>استردادات المحافظ للعملاء</span>
                      <strong>{fmtIqd(report.pnl.losses.wallet_refunds_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>خسائر النزاعات المحسومة بالاسترداد</span>
                      <strong>{fmtIqd(report.pnl.losses.dispute_losses_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>خصومات وتعديلات مدينة على حساب المنصة</span>
                      <strong>{fmtIqd(report.pnl.losses.platform_debit_adjustments_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row" style={{ borderColor: "rgba(255, 199, 0, 0.35)" }}>
                      <span>المصاريف التشغيلية المسجلة (رواتب، تسويق، سيرفرات...)</span>
                      <strong>{fmtIqd(report.pnl.losses.operating_expenses_iqd)}</strong>
                    </div>
                    <div className="pnl-total-row loss">
                      <span>إجمالي الخسائر والمصاريف</span>
                      <span>{fmtIqd(report.pnl.losses.total_expenses_and_losses_iqd)}</span>
                    </div>
                  </div>
                </div>

                {/* Lost Opportunity & Risk Exposure + Order Mix */}
                <div className="reports-pnl-grid">
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <AlertTriangle size={17} color="#F59E0B" />
                      <span>تحليل الفرص الضائعة والمخاطر التشغيلية</span>
                    </h3>
                    <div className="pnl-line-row">
                      <span>مبيعات ضائعة بسبب الطلبات الملغاة ({report.summary.cancelled_orders} طلب)</span>
                      <strong style={{ color: "#F87171" }}>
                        {fmtIqd(report.pnl.opportunity_losses.cancelled_gmv_iqd)}
                      </strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>مبيعات ضائعة بسبب الطلبات المتعثرة ({report.summary.failed_orders} طلب)</span>
                      <strong style={{ color: "#F87171" }}>
                        {fmtIqd(report.pnl.opportunity_losses.failed_gmv_iqd)}
                      </strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>العمولات الضائعة المقدرة (متوسط {report.pnl.opportunity_losses.avg_commission_rate_percent}%)</span>
                      <strong style={{ color: "#FBBF24" }}>
                        {fmtIqd(report.pnl.opportunity_losses.estimated_lost_commission_iqd)}
                      </strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>نزاعات مفتوحة معرضة للخسارة ({report.pnl.opportunity_losses.open_disputes_count} نزاع)</span>
                      <strong>{fmtIqd(report.pnl.opportunity_losses.open_disputes_exposure_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>شكاوى وتذاكر مفتوحة / التقييم العام</span>
                      <strong>
                        {report.support_risk.open_complaints + report.support_risk.open_tickets} مفتوحة •{" "}
                        {report.support_risk.avg_rating} ★ ({report.support_risk.total_ratings})
                      </strong>
                    </div>
                  </div>

                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <ShoppingBag size={17} color="#38BDF8" />
                      <span>توزيع المبيعات حسب نوع الطلب والحالة</span>
                    </h3>
                    {report.by_type.length === 0 ? (
                      <div style={{ color: "var(--text-secondary)", fontSize: "13px" }}>
                        لا توجد طلبات ضمن الفلتر الحالي.
                      </div>
                    ) : (
                      report.by_type.map((t) => (
                        <div key={t.order_type} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                            <strong>{t.label_ar} ({t.count})</strong>
                            <span>
                              {fmtIqd(t.total_iqd)} • عمولة: {fmtIqd(t.commissions_iqd)} ({t.percent}%)
                            </span>
                          </div>
                          <div className="reports-bar-track">
                            <div
                              className="reports-bar-fill"
                              style={{ width: `${t.percent}%`, background: "#38BDF8" }}
                            />
                          </div>
                        </div>
                      ))
                    )}

                    <div style={{ marginTop: "6px", paddingTop: "8px", borderTop: "1px solid var(--border-subtle)" }}>
                      <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginBottom: "8px" }}>
                        ملخص الحالات:
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {report.by_status.map((s) => (
                          <span key={s.status} className={`status-badge ${getStatusBadgeClass(s.status)}`}>
                            {s.label_ar}: {s.count} ({s.percent}%)
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: OPERATING EXPENSES */}
            {activeTab === "expenses" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <h3 className="panel-title">
                      <Receipt size={18} color="#FFC700" />
                      <span>سجل المصاريف والتكاليف التشغيلية للمنصة</span>
                    </h3>
                    <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                      كل مصروف يتم تسجيله هنا يُخصم تلقائياً من الأرباح لحساب صافي الربح الحقيقي للمنصة.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button className="btn btn-ghost" onClick={() => void handleExport("expenses")}>
                      <Download size={14} /> تصدير CSV
                    </button>
                    <button className="btn btn-yellow" onClick={openCreateExpense}>
                      <Plus size={15} /> إضافة مصروف
                    </button>
                  </div>
                </div>

                {report.expenses_by_category.length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px" }}>
                    {report.expenses_by_category.map((cat) => (
                      <div
                        key={cat.category}
                        style={{
                          padding: "12px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px",
                        }}
                      >
                        <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                          {cat.label_ar} ({cat.count})
                        </div>
                        <strong style={{ fontSize: "16px", color: "#F87171" }}>{fmtIqd(cat.amount_iqd)}</strong>
                        <div className="reports-bar-track">
                          <div
                            className="reports-bar-fill"
                            style={{ width: `${cat.percent}%`, background: "#EF4444" }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>البيان / العنوان</th>
                        <th>التصنيف</th>
                        <th>طريقة الدفع</th>
                        <th>المرجع</th>
                        <th>المبلغ</th>
                        <th>بواسطة</th>
                        <th className="no-print">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.expenses.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد مصاريف تشغيلية مسجلة في هذه الفترة. اضغط على "إضافة مصروف" لتسجيل رواتب، تسويق، أو تكاليف تشغيلية.
                          </td>
                        </tr>
                      ) : (
                        report.expenses.map((exp) => (
                          <tr key={exp.id}>
                            <td>{exp.expense_date}</td>
                            <td>
                              <strong>{exp.title}</strong>
                              {exp.notes && (
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                                  {exp.notes}
                                </div>
                              )}
                            </td>
                            <td><span className="status-badge badge-amber">{exp.category_ar}</span></td>
                            <td>{exp.payment_channel_ar}</td>
                            <td>{exp.reference_no || "—"}</td>
                            <td><strong style={{ color: "#F87171" }}>{fmtIqd(exp.amount_iqd)}</strong></td>
                            <td>{exp.created_by_name}</td>
                            <td className="no-print">
                              <div style={{ display: "flex", gap: "6px" }}>
                                <button
                                  className="icon-action-btn"
                                  title="تعديل"
                                  onClick={() => openEditExpense(exp)}
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  className="icon-action-btn danger"
                                  title="حذف"
                                  onClick={() => void handleDeleteExpense(exp)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: CASHFLOW & WALLETS */}
            {activeTab === "cashflow" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div className="reports-pnl-grid">
                  {/* Payment methods & Subscriptions */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Coins size={17} color="#FFC700" />
                      <span>توزيع طرق الدفع في الطلبات</span>
                    </h3>
                    {report.by_payment_method.length === 0 ? (
                      <div style={{ color: "var(--text-secondary)", fontSize: "13px" }}>لا توجد بيانات دفع.</div>
                    ) : (
                      report.by_payment_method.map((pm) => (
                        <div key={pm.payment_method} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                            <strong>{pm.label_ar} ({pm.count} طلب)</strong>
                            <span>{fmtIqd(pm.total_iqd)} ({pm.percent}%)</span>
                          </div>
                          <div className="reports-bar-track">
                            <div
                              className="reports-bar-fill"
                              style={{ width: `${pm.percent}%`, background: "#FFC700" }}
                            />
                          </div>
                        </div>
                      ))
                    )}

                    <div style={{ marginTop: "8px", paddingTop: "10px", borderTop: "1px solid var(--border-subtle)" }}>
                      <h4 style={{ margin: "0 0 8px", fontSize: "14px" }}>اشتراكات المناديب والرسوم المدفوعة</h4>
                      <div className="pnl-line-row">
                        <span>الاشتراكات الفعالة حالياً</span>
                        <strong>{report.cashflow.subscriptions_active_count} اشتراك</strong>
                      </div>
                      <div className="pnl-line-row" style={{ marginTop: "6px" }}>
                        <span>إجمالي تحصيل الاشتراكات ({report.cashflow.subscriptions_paid_count} عملية)</span>
                        <strong style={{ color: "#34D399" }}>{fmtIqd(report.cashflow.subscriptions_paid_iqd)}</strong>
                      </div>
                      {report.cashflow.subscriptions_by_method.map((sm) => (
                        <div key={sm.method} className="pnl-line-row" style={{ marginTop: "6px" }}>
                          <span>طريقة الدفع: {sm.label_ar} ({sm.count})</span>
                          <strong>{fmtIqd(sm.amount_iqd)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Topups & Channels */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Wallet size={17} color="#34D399" />
                      <span>قنوات شحن المحافظ (زين كاش، ماستر كارد، واتساب...)</span>
                    </h3>
                    <div className="pnl-line-row">
                      <span>الشحنات المؤكدة ({report.cashflow.topups_approved_count} عملية)</span>
                      <strong style={{ color: "#34D399" }}>{fmtIqd(report.cashflow.topups_approved_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>طلبات شحن قيد المراجعة ({report.cashflow.topups_pending_count})</span>
                      <strong style={{ color: "#FBBF24" }}>{fmtIqd(report.cashflow.topups_pending_iqd)}</strong>
                    </div>
                    {report.cashflow.topups_by_method.map((tm) => (
                      <div key={tm.method} className="pnl-line-row">
                        <span>{tm.label_ar} ({tm.count})</span>
                        <strong>{fmtIqd(tm.amount_iqd)}</strong>
                      </div>
                    ))}

                    {report.cashflow.topups_by_channel.length > 0 && (
                      <div style={{ marginTop: "6px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {report.cashflow.topups_by_channel.map((ch) => (
                          <span key={ch.channel_source} className="status-badge badge-blue">
                            {ch.label_ar}: {fmtIqd(ch.amount_iqd)} ({ch.count})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Wallets Balance Sheet + Settlements + Latest Reconciliation */}
                <div className="reports-pnl-grid">
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Wallet size={17} color="#38BDF8" />
                      <span>أرصدة محافظ المنظومة الحية</span>
                    </h3>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>نوع المحفظة</th>
                          <th>العدد</th>
                          <th>الرصيد المتاح</th>
                          <th>المبلغ المحجوز</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.cashflow.wallet_balances_by_type.map((wb) => (
                          <tr key={wb.wallet_type}>
                            <td><strong>{wb.label_ar}</strong></td>
                            <td>{wb.count}</td>
                            <td><strong style={{ color: "#34D399" }}>{fmtIqd(wb.available_iqd)}</strong></td>
                            <td>{fmtIqd(wb.held_iqd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <CheckCircle2 size={17} color="#FFC700" />
                      <span>التسويات والمطابقة المالية</span>
                    </h3>
                    <div className="pnl-line-row">
                      <span>التسويات المكتملة</span>
                      <strong style={{ color: "#34D399" }}>{fmtIqd(report.cashflow.settlements_completed_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>التسويات المعلقة</span>
                      <strong style={{ color: "#FBBF24" }}>{fmtIqd(report.cashflow.settlements_pending_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>مدفوعات المتاجر المحولة</span>
                      <strong>{fmtIqd(report.cashflow.merchant_payouts_paid_iqd)}</strong>
                    </div>
                    <div className="pnl-line-row">
                      <span>مدفوعات المتاجر قيد الانتظار</span>
                      <strong>{fmtIqd(report.cashflow.merchant_payouts_pending_iqd)}</strong>
                    </div>

                    {report.cashflow.latest_reconciliation ? (
                      <div
                        style={{
                          marginTop: "6px",
                          padding: "12px",
                          borderRadius: "12px",
                          background: "var(--bg-card-elevated)",
                          border: "1px solid var(--border-subtle)",
                          fontSize: "13px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                          <strong>آخر مطابقة مالية ({report.cashflow.latest_reconciliation.run_date})</strong>
                          <span
                            className={`status-badge ${
                              report.cashflow.latest_reconciliation.status === "BALANCED"
                                ? "badge-green"
                                : "badge-red"
                            }`}
                          >
                            {report.cashflow.latest_reconciliation.status_ar}
                          </span>
                        </div>
                        <div style={{ color: "var(--text-secondary)" }}>
                          الدائن: {fmtIqd(report.cashflow.latest_reconciliation.total_credits_iqd)} • المدين:{" "}
                          {fmtIqd(report.cashflow.latest_reconciliation.total_debits_iqd)} • الفرق:{" "}
                          {fmtIqd(report.cashflow.latest_reconciliation.discrepancy_iqd)}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                        لم يتم تشغيل مطابقة مالية آلية بعد.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: STORES PERFORMANCE */}
            {activeTab === "stores" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <h3 className="panel-title">
                    <Building2 size={18} color="#FFC700" />
                    <span>تقرير أداء المطاعم والمتاجر</span>
                  </h3>
                  <button className="btn btn-ghost" onClick={() => void handleExport("stores")}>
                    <Download size={14} /> تصدير تقرير المتاجر CSV
                  </button>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المتجر / المطعم</th>
                        <th>التصنيف</th>
                        <th>المحافظة</th>
                        <th>الطلبات</th>
                        <th>نسبة الإنجاز</th>
                        <th>الملغاة</th>
                        <th>إجمالي المبيعات</th>
                        <th>عمولة المنصة</th>
                        <th>الخصومات</th>
                        <th>التقييم</th>
                        <th>رصيد المحفظة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStores.length === 0 ? (
                        <tr>
                          <td colSpan={11} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد مبيعات متاجر مطابقة للبحث أو الفلتر الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredStores.map((st) => (
                          <tr key={st.store_id}>
                            <td><strong>{st.name_ar}</strong></td>
                            <td>{st.store_type_ar}</td>
                            <td>{st.city}</td>
                            <td>{st.orders_count}</td>
                            <td><span className="status-badge badge-green">{st.completion_rate}%</span></td>
                            <td>{st.cancelled_count}</td>
                            <td><strong>{fmtIqd(st.gross_sales_iqd)}</strong></td>
                            <td style={{ color: "#34D399" }}><strong>{fmtIqd(st.commissions_iqd)}</strong></td>
                            <td>{fmtIqd(st.discounts_iqd)}</td>
                            <td>{st.rating_avg} ★</td>
                            <td>{fmtIqd(st.wallet_balance_iqd)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: RIDERS PERFORMANCE */}
            {activeTab === "riders" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <h3 className="panel-title">
                    <Bike size={18} color="#FFC700" />
                    <span>تقرير أداء المناديب والتوصيل</span>
                  </h3>
                  <button className="btn btn-ghost" onClick={() => void handleExport("riders")}>
                    <Download size={14} /> تصدير تقرير المناديب CSV
                  </button>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>المندوب</th>
                        <th>الهاتف</th>
                        <th>المركبة</th>
                        <th>الطلبات</th>
                        <th>المكتملة</th>
                        <th>الملغاة</th>
                        <th>نسبة الإنجاز</th>
                        <th>أجور التوصيل</th>
                        <th>قيمة الطلبات المنفذة</th>
                        <th>التقييم</th>
                        <th>الاشتراك</th>
                        <th>المحفظة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRiders.length === 0 ? (
                        <tr>
                          <td colSpan={12} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد عمليات توصيل مناديب مطابقة للبحث أو الفلتر الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredRiders.map((rd) => (
                          <tr key={rd.rider_id}>
                            <td><strong>{rd.full_name}</strong></td>
                            <td dir="ltr">{rd.phone}</td>
                            <td>{rd.vehicle_type}</td>
                            <td>{rd.orders_count}</td>
                            <td><strong style={{ color: "#34D399" }}>{rd.completed_count}</strong></td>
                            <td>{rd.cancelled_count}</td>
                            <td><span className="status-badge badge-blue">{rd.completion_rate}%</span></td>
                            <td><strong>{fmtIqd(rd.delivery_fees_iqd)}</strong></td>
                            <td>{fmtIqd(rd.gross_handled_iqd)}</td>
                            <td>{rd.rating_avg} ★</td>
                            <td>
                              <span
                                className={`status-badge ${
                                  rd.has_active_subscription ? "badge-green" : "badge-slate"
                                }`}
                              >
                                {rd.has_active_subscription ? "اشتراك فعال" : "بدون اشتراك"}
                              </span>
                            </td>
                            <td>{fmtIqd(rd.wallet_balance_iqd)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: GOVERNORATES, TOP CUSTOMERS & CANCELLATIONS */}
            {activeTab === "regions" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div className="pnl-statement-card">
                  <div className="panel-header">
                    <h3 className="panel-title">
                      <MapPin size={17} color="#FFC700" />
                      <span>التوزيع الجغرافي للمبيعات والطلبات حسب المحافظة</span>
                    </h3>
                    <button className="btn btn-ghost" onClick={() => void handleExport("governorates")}>
                      <Download size={14} /> تصدير CSV
                    </button>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>المحافظة</th>
                          <th>إجمالي الطلبات</th>
                          <th>المكتملة</th>
                          <th>الملغاة</th>
                          <th>نسبة الإنجاز</th>
                          <th>إجمالي قيمة الطلبات</th>
                          <th>أجور التوصيل</th>
                          <th>العمولات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.by_governorate.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                              لا توجد بيانات جغرافية في الفترة المحددة.
                            </td>
                          </tr>
                        ) : (
                          report.by_governorate.map((g) => (
                            <tr key={g.city_name}>
                              <td><strong>{g.city_name}</strong></td>
                              <td>{g.orders_count}</td>
                              <td style={{ color: "#34D399" }}>{g.completed_count}</td>
                              <td style={{ color: "#F87171" }}>{g.cancelled_count}</td>
                              <td><span className="status-badge badge-green">{g.completion_rate}%</span></td>
                              <td><strong>{fmtIqd(g.gmv_iqd)}</strong></td>
                              <td>{fmtIqd(g.delivery_fees_iqd)}</td>
                              <td style={{ color: "#38BDF8" }}><strong>{fmtIqd(g.commissions_iqd)}</strong></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="reports-pnl-grid">
                  {/* Top Customers */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Users size={17} color="#38BDF8" />
                      <span>أكثر العملاء إنفاقاً ونشاطاً</span>
                    </h3>
                    <div style={{ overflowX: "auto" }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>العميل</th>
                            <th>الفئة</th>
                            <th>الطلبات</th>
                            <th>الإنفاق الفعلي</th>
                            <th>المتوسط</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.top_customers.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                                لا توجد طلبات عملاء.
                              </td>
                            </tr>
                          ) : (
                            report.top_customers.map((cu) => (
                              <tr key={cu.customer_id}>
                                <td>
                                  <strong>{cu.full_name}</strong>
                                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }} dir="ltr">
                                    {cu.phone}
                                  </div>
                                </td>
                                <td><span className={`status-badge tier-badge-${cu.loyalty_tier}`}>{cu.loyalty_tier}</span></td>
                                <td>{cu.orders_count}</td>
                                <td><strong>{fmtIqd(cu.total_spent_iqd)}</strong></td>
                                <td>{fmtIqd(cu.avg_order_iqd)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Cancellation Reasons */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <AlertTriangle size={17} color="#F87171" />
                      <span>أسباب الإلغاء والخسائر المرتبطة</span>
                    </h3>
                    <div style={{ overflowX: "auto" }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>السبب</th>
                            <th>المبادر</th>
                            <th>العدد</th>
                            <th>الاسترداد</th>
                            <th>الغرامة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.cancellation_reasons.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                                لا توجد حالات إلغاء مسجلة في هذه الفترة.
                              </td>
                            </tr>
                          ) : (
                            report.cancellation_reasons.map((cr, idx) => (
                              <tr key={`${cr.reason_code}-${cr.cancelled_by_role}-${idx}`}>
                                <td><strong>{cr.reason_ar}</strong></td>
                                <td>{cr.role_ar}</td>
                                <td><span className="status-badge badge-red">{cr.count}</span></td>
                                <td>{fmtIqd(cr.refund_iqd)}</td>
                                <td style={{ color: "#34D399" }}>{fmtIqd(cr.penalty_iqd)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 7: DETAILED ORDERS LOG */}
            {activeTab === "orders" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <h3 className="panel-title">
                    <FileSpreadsheet size={18} color="#FFC700" />
                    <span>سجل الطلبات التفصيلي (حتى 200 طلب)</span>
                  </h3>
                  <button className="btn btn-ghost" onClick={() => void handleExport("orders")}>
                    <Download size={14} /> تصدير سجل الطلبات CSV
                  </button>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>رقم الطلب</th>
                        <th>المسار</th>
                        <th>العميل</th>
                        <th>المتجر</th>
                        <th>المندوب</th>
                        <th>المحافظة</th>
                        <th>طريقة الدفع</th>
                        <th>المجموع الفرعي</th>
                        <th>التوصيل</th>
                        <th>الخصم</th>
                        <th>العمولة</th>
                        <th>الإجمالي</th>
                        <th>الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={13} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "24px" }}>
                            لا توجد طلبات مطابقة للبحث أو الفلتر الحالي.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders
                          .slice((ordersPage - 1) * ordersPageSize, ordersPage * ordersPageSize)
                          .map((r) => (
                          <tr key={r.order_number}>
                            <td><strong>{r.order_number}</strong></td>
                            <td>{r.order_type_ar || r.order_type}</td>
                            <td>{r.customer}</td>
                            <td>{r.store}</td>
                            <td>{r.rider}</td>
                            <td>{r.city}</td>
                            <td>{r.payment_method_ar || r.payment_method}</td>
                            <td>{fmtIqd(r.subtotal_iqd)}</td>
                            <td>{fmtIqd(r.delivery_fee_iqd)}</td>
                            <td style={{ color: r.discount_iqd > 0 ? "#F87171" : undefined }}>
                              {fmtIqd(r.discount_iqd)}
                            </td>
                            <td style={{ color: "#34D399" }}>{fmtIqd(r.commission_iqd)}</td>
                            <td><strong>{fmtIqd(r.total_iqd)}</strong></td>
                            <td>
                              <span className={`status-badge ${getStatusBadgeClass(r.status)}`}>
                                {r.status_ar || r.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredOrders.length > 0 && (
                  <PaginationBar
                    pagination={{
                      count: filteredOrders.length,
                      total_items: filteredOrders.length,
                      page: ordersPage,
                      page_size: ordersPageSize,
                      total_pages: Math.max(1, Math.ceil(filteredOrders.length / ordersPageSize)),
                      next: null,
                      previous: null,
                    }}
                    onPageChange={(p) => setOrdersPage(p)}
                    onPageSizeChange={(sz) => {
                      setOrdersPageSize(sz);
                      setOrdersPage(1);
                    }}
                  />
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Create / Edit Platform Expense Modal */}
      {expenseModalOpen && (
        <div className="modal-backdrop no-print" onClick={() => setExpenseModalOpen(false)}>
          <div
            className="modal-box modal-box-structured"
            style={{ maxWidth: "540px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {editingExpense ? "تعديل مصروف تشغيلي" : "تسجيل مصروف تشغيلي جديد"}
              </h3>
              <button className="icon-action-btn" onClick={() => setExpenseModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-field">
                  <label className="form-label">عنوان / بيان المصروف *</label>
                  <input
                    className="form-control"
                    required
                    placeholder="مثال: حملة إعلانات فيسبوك شهر 11 أو رواتب الدعم الفني"
                    value={expenseForm.title}
                    onChange={(e) => setExpenseForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">التصنيف المحاسبي *</label>
                    <select
                      className="form-control"
                      value={expenseForm.category}
                      onChange={(e) =>
                        setExpenseForm((f) => ({
                          ...f,
                          category: e.target.value as PlatformExpenseRecord["category"],
                        }))
                      }
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">المبلغ (د.ع) *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      className="form-control"
                      value={expenseForm.amount_iqd || ""}
                      onChange={(e) =>
                        setExpenseForm((f) => ({ ...f, amount_iqd: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">تاريخ الصرف *</label>
                    <input
                      type="date"
                      dir="ltr"
                      required
                      className="form-control"
                      value={expenseForm.expense_date}
                      onChange={(e) => setExpenseForm((f) => ({ ...f, expense_date: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">قناة الدفع</label>
                    <select
                      className="form-control"
                      value={expenseForm.payment_channel}
                      onChange={(e) =>
                        setExpenseForm((f) => ({
                          ...f,
                          payment_channel: e.target.value as PlatformExpenseRecord["payment_channel"],
                        }))
                      }
                    >
                      {EXPENSE_CHANNELS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">رقم المرجع / الوصل (اختياري)</label>
                  <input
                    className="form-control"
                    placeholder="INV-2026-001"
                    value={expenseForm.reference_no || ""}
                    onChange={(e) => setExpenseForm((f) => ({ ...f, reference_no: e.target.value }))}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">ملاحظات</label>
                  <textarea
                    rows={2}
                    className="form-control"
                    placeholder="تفاصيل إضافية للمراجعة المالية..."
                    value={expenseForm.notes || ""}
                    onChange={(e) => setExpenseForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setExpenseModalOpen(false)}
                >
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingExpense}>
                  {savingExpense ? "جارٍ الحفظ..." : editingExpense ? "حفظ التعديل" : "تسجيل المصروف"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
