import React, { useMemo, useState } from "react";
import {
  ArrowUpLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  GitBranch,
  Image as ImageIcon,
  Layers,
  MapPin,
  PieChart,
  Plus,
  Settings,
  ShoppingBag,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

interface OwnerOverviewBranch {
  id: string;
  name: string;
  city_name: string;
  district_name: string;
  is_paused: boolean;
  orders_count: number;
  manager: { full_name: string; phone: string; email: string; is_active: boolean } | null;
}

interface OwnerOverviewOrder {
  id: string;
  order_number: string;
  branch_id?: string;
  branch_name?: string;
  status: string;
  total_iqd: number;
  customer_name: string;
  created_at: string | null;
  items_count: number;
}

interface OwnerOverviewCategory {
  id: string;
  name_ar: string;
  products_count: number;
  is_active: boolean;
}

interface OwnerOverviewStats {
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
}

interface OwnerOverviewDashboardProps {
  stats: OwnerOverviewStats;
  branches: OwnerOverviewBranch[];
  orders: OwnerOverviewOrder[];
  categories: OwnerOverviewCategory[];
  onAddBranch: () => void;
  onAddProduct: () => void;
  onAddSlide: () => void;
  onOpenSettings: () => void;
  onGoToBranches: () => void;
  onGoToOrders: () => void;
  onGoToMenu: () => void;
}

const fmtIqd = (n: number) => `${Number(n || 0).toLocaleString("en-US")} د.ع`;
const AR_WEEKDAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  PENDING_MERCHANT: { label: "بانتظار القبول", bg: "#FEF3C7", color: "#B45309" },
  MERCHANT_ACCEPTED: { label: "تم القبول", bg: "#DBEAFE", color: "#1D4ED8" },
  PREPARING: { label: "قيد التحضير", bg: "#E0E7FF", color: "#4338CA" },
  READY_FOR_PICKUP: { label: "جاهز للمندوب", bg: "#DCFCE7", color: "#15803D" },
  PICKED_UP: { label: "مع المندوب", bg: "#E0F2FE", color: "#0369A1" },
  DELIVERED: { label: "تم التوصيل", bg: "#D1FAE5", color: "#047857" },
  CANCELLED: { label: "ملغي", bg: "#FEE2E2", color: "#B91C1C" },
};

const BRANCH_COLORS = ["#0A2351", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899"];

export const OwnerOverviewDashboard: React.FC<OwnerOverviewDashboardProps> = ({
  stats,
  branches,
  orders,
  categories,
  onAddBranch,
  onAddProduct,
  onAddSlide,
  onOpenSettings,
  onGoToBranches,
  onGoToOrders,
  onGoToMenu,
}) => {
  const [chartMetric, setChartMetric] = useState<"revenue" | "orders">("revenue");
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [bottomPanelTab, setBottomPanelTab] = useState<"orders" | "categories">("orders");

  // 7-day chain performance
  const dailySeries = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: Array<{ key: string; label: string; revenue: number; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      days.push({
        key,
        label: i === 0 ? "اليوم" : AR_WEEKDAYS[d.getDay()],
        revenue: 0,
        count: 0,
      });
    }
    const map = new Map(days.map((x) => [x.key, x]));
    for (const o of orders) {
      if (!o.created_at) continue;
      const dt = new Date(o.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.count += 1;
        if (o.status !== "CANCELLED") bucket.revenue += Number(o.total_iqd || 0);
      }
    }
    return days;
  }, [orders]);

  // Per-branch stats & revenue computed from branches + recent orders
  const branchAnalytics = useMemo(() => {
    const revByBranch = new Map<string, number>();
    for (const o of orders) {
      if (o.branch_id && o.status !== "CANCELLED") {
        revByBranch.set(o.branch_id, (revByBranch.get(o.branch_id) || 0) + Number(o.total_iqd || 0));
      }
    }
    const items = branches.map((br, idx) => ({
      ...br,
      revenue: revByBranch.get(br.id) || 0,
      color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
    }));
    const sorted = [...items].sort((a, b) => b.orders_count - a.orders_count || b.revenue - a.revenue);
    const totalOrdersAll = sorted.reduce((s, b) => s + b.orders_count, 0);
    const maxOrders = Math.max(1, ...sorted.map((b) => b.orders_count));
    return { items: sorted, totalOrdersAll, maxOrders };
  }, [branches, orders]);

  // Status breakdown for Donut chart
  const statusBreakdown = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let delivery = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const o of orders) {
      if (o.status === "PENDING_MERCHANT") pending += 1;
      else if (o.status === "MERCHANT_ACCEPTED" || o.status === "PREPARING") preparing += 1;
      else if (o.status === "READY_FOR_PICKUP" || o.status === "PICKED_UP") delivery += 1;
      else if (o.status === "DELIVERED") delivered += 1;
      else if (o.status === "CANCELLED") cancelled += 1;
    }
    const segments = [
      { key: "delivered", label: "تم التوصيل", count: delivered, color: "#10B981" },
      { key: "preparing", label: "قيد التحضير", count: preparing, color: "#3B82F6" },
      { key: "pending", label: "بانتظار القبول", count: pending, color: "#F59E0B" },
      { key: "delivery", label: "جاهز / مع المندوب", count: delivery, color: "#8B5CF6" },
      { key: "cancelled", label: "ملغي", count: cancelled, color: "#EF4444" },
    ];
    const total = segments.reduce((s, x) => s + x.count, 0);
    const completionRate = total > 0 ? Math.round((delivered / total) * 100) : 0;
    return { segments, total, completionRate };
  }, [orders]);

  const avgOrderIqd = useMemo(() => {
    const valid = orders.filter((o) => o.status !== "CANCELLED");
    if (!valid.length) return 0;
    return Math.round(valid.reduce((a, b) => a + Number(b.total_iqd || 0), 0) / valid.length);
  }, [orders]);

  const activeBranches = stats.active_branches ?? branches.filter((b) => !b.is_paused).length;
  const totalBranches = stats.total_branches ?? branches.length;
  const pausedBranches = Math.max(0, totalBranches - activeBranches);

  // SVG Area Chart Geometry
  const chartW = 560;
  const chartH = 215;
  const padX = 34;
  const padTop = 24;
  const padBottom = 34;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padTop - padBottom;

  const seriesValues = dailySeries.map((d) => (chartMetric === "revenue" ? d.revenue : d.count));
  const maxVal = Math.max(chartMetric === "revenue" ? 10000 : 4, ...seriesValues);

  const points = dailySeries.map((d, i) => {
    const val = chartMetric === "revenue" ? d.revenue : d.count;
    const x = padX + (i / Math.max(1, dailySeries.length - 1)) * plotW;
    const y = padTop + plotH - (val / maxVal) * plotH;
    return { x, y, val, day: d };
  });

  const linePath = points
    .map((p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`;
      const prev = points[idx - 1];
      const cx = (prev.x + p.x) / 2;
      return `C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : "";

  const weekTotal = seriesValues.reduce((a, b) => a + b, 0);

  // Donut Ring Geometry
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  const cardStyle: React.CSSProperties = {
    background: "#FFFFFF",
    borderRadius: "20px",
    border: "1px solid #E2E8F0",
    padding: "20px",
    boxShadow: "0 6px 24px rgba(15,23,42,0.04)",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* ==================== QUICK EXECUTIVE ACTIONS BAR ==================== */}
      <div
        style={{
          ...cardStyle,
          padding: "14px 18px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ fontSize: "13.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              width: "10px",
              height: "10px",
              borderRadius: "50%",
              background: "#FFC700",
              boxShadow: "0 0 0 4px rgba(255,199,0,0.22)",
            }}
          />
          <span>إجراءات سريعة لإدارة السلسلة والفروع</span>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={onAddBranch}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "11px",
              border: "none",
              background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
              color: "#FFC700",
              fontSize: "12.5px",
              fontWeight: 900,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <GitBranch size={15} />
            <span>فتح فرع جديد</span>
          </button>
          <button
            type="button"
            onClick={onAddProduct}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "11px",
              border: "1px solid #FDE68A",
              background: "#FFFBEB",
              color: "#92400E",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <Plus size={15} />
            <span>إضافة وجبة</span>
          </button>
          <button
            type="button"
            onClick={onAddSlide}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "11px",
              border: "1px solid #E2E8F0",
              background: "#F8FAFC",
              color: "#0A2351",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <ImageIcon size={15} />
            <span>إعلان سلايد شو</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              borderRadius: "11px",
              border: "1px solid #E2E8F0",
              background: "#FFFFFF",
              color: "#475569",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <Settings size={15} />
            <span>إعدادات المطعم</span>
          </button>
        </div>
      </div>

      {/* ==================== ROW 1: 6 EXECUTIVE KPI CARDS ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "15px" }}>
        {[
          {
            label: "الفروع النشطة",
            value: `${activeBranches} / ${totalBranches}`,
            sub: pausedBranches > 0 ? `${pausedBranches} فرع متوقف مؤقتاً` : "جميع الفروع تعمل بنشاط",
            accent: "#0A2351",
            iconBg: "linear-gradient(135deg, #0A2351, #1E3A8A)",
            iconColor: "#FFC700",
            icon: GitBranch,
          },
          {
            label: "إجمالي الطلبات (كل الفروع)",
            value: String(stats.total_orders),
            sub: `معدل الإنجاز ${statusBreakdown.completionRate}%`,
            accent: "#3B82F6",
            iconBg: "linear-gradient(135deg, #DBEAFE, #BFDBFE)",
            iconColor: "#1D4ED8",
            icon: ShoppingBag,
          },
          {
            label: "الطلبات قيد التنفيذ",
            value: String(stats.pending_orders),
            sub: "بانتظار القبول أو التجهيز",
            accent: "#F59E0B",
            iconBg: "linear-gradient(135deg, #FEF3C7, #FDE68A)",
            iconColor: "#B45309",
            icon: Clock,
          },
          {
            label: "مبيعات اليوم",
            value: fmtIqd(stats.today_revenue_iqd),
            sub: `متوسط الطلب: ${fmtIqd(avgOrderIqd)}`,
            accent: "#0EA5E9",
            iconBg: "linear-gradient(135deg, #E0F2FE, #BAE6FD)",
            iconColor: "#0369A1",
            icon: TrendingUp,
          },
          {
            label: "إجمالي المبيعات",
            value: fmtIqd(stats.total_revenue_iqd),
            sub: `عبر ${totalBranches} فرع`,
            accent: "#10B981",
            iconBg: "linear-gradient(135deg, #DCFCE7, #BBF7D0)",
            iconColor: "#15803D",
            icon: Wallet,
          },
          {
            label: "الوجبات والإعلانات",
            value: `${stats.available_products} / ${stats.total_products}`,
            sub: `${stats.total_categories} قسم · ${stats.active_slides} إعلان نشط`,
            accent: "#8B5CF6",
            iconBg: "linear-gradient(135deg, #EDE9FE, #DDD6FE)",
            iconColor: "#6D28D9",
            icon: UtensilsCrossed,
          },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={idx}
              style={{
                ...cardStyle,
                position: "relative",
                overflow: "hidden",
                paddingTop: "20px",
              }}
            >
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "4px", background: kpi.accent }} />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#64748B", marginBottom: "7px" }}>{kpi.label}</div>
                  <div style={{ fontSize: "22px", fontWeight: 900, color: "#0A1D42", lineHeight: 1.15 }}>{kpi.value}</div>
                  <div style={{ fontSize: "11px", color: "#64748B", marginTop: "7px", fontWeight: 700 }}>{kpi.sub}</div>
                </div>
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "13px",
                    background: kpi.iconBg,
                    color: kpi.iconColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icon size={20} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ==================== ROW 2: 7-DAY CURVE + BRANCHES COMPARISON ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
        {/* CHART 1: 7-Day Performance Curve */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
                <BarChart3 size={18} color="#0A2351" />
                <span>أداء السلسلة خلال آخر 7 أيام</span>
              </h3>
              <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                إجمالي الأسبوع:{" "}
                <strong style={{ color: "#0A2351" }}>
                  {chartMetric === "revenue" ? fmtIqd(weekTotal) : `${weekTotal} طلب`}
                </strong>
              </div>
            </div>

            <div style={{ display: "inline-flex", background: "#F1F5F9", padding: "3px", borderRadius: "10px", gap: "3px" }}>
              <button
                type="button"
                onClick={() => setChartMetric("revenue")}
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "none",
                  background: chartMetric === "revenue" ? "#0A2351" : "transparent",
                  color: chartMetric === "revenue" ? "#FFC700" : "#475569",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                المبيعات
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("orders")}
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "none",
                  background: chartMetric === "orders" ? "#0A2351" : "transparent",
                  color: chartMetric === "orders" ? "#FFC700" : "#475569",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                الطلبات
              </button>
            </div>
          </div>

          <div style={{ width: "100%", overflowX: "auto" }}>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: "100%", height: "auto", display: "block" }}>
              <defs>
                <linearGradient id="ownerAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0A2351" stopOpacity="0.25" />
                  <stop offset="70%" stopColor="#FFC700" stopOpacity="0.11" />
                  <stop offset="100%" stopColor="#FFC700" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="ownerBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFC700" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#FFC700" stopOpacity="0.06" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                const y = padTop + plotH * (1 - frac);
                return (
                  <line
                    key={idx}
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={idx === 0 ? undefined : "4 4"}
                    strokeWidth={1}
                  />
                );
              })}

              {points.map((p, idx) => {
                const barH = Math.max(4, padTop + plotH - p.y);
                return (
                  <rect
                    key={`obar-${idx}`}
                    x={p.x - 11}
                    y={padTop + plotH - barH}
                    width={22}
                    height={barH}
                    rx={6}
                    fill="url(#ownerBarGrad)"
                  />
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#ownerAreaGrad)" />}
              {linePath && (
                <path d={linePath} fill="none" stroke="#0A2351" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
              )}

              {points.map((p, idx) => {
                const active = hoveredDayIdx === idx;
                return (
                  <g
                    key={`opt-${idx}`}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle cx={p.x} cy={p.y} r={active ? 7 : 5} fill="#FFC700" stroke="#0A2351" strokeWidth={2.5} />
                    {(active || p.val > 0) && (
                      <text x={p.x} y={Math.max(14, p.y - 11)} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0A2351">
                        {chartMetric === "revenue" ? `${Math.round(p.val / 1000)}k` : p.val}
                      </text>
                    )}
                    <text
                      x={p.x}
                      y={chartH - 12}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={idx === points.length - 1 ? "900" : "700"}
                      fill={idx === points.length - 1 ? "#0A2351" : "#64748B"}
                    >
                      {p.day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* CHART 2: Branches Performance & Statistics Comparison */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
                <GitBranch size={18} color="#0A2351" />
                <span>إحصائيات ومقارنة الفروع ({branches.length})</span>
              </h3>
              <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                حالة كل فرع وحصته من الطلبات والمبيعات
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToBranches}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "6px 12px",
                borderRadius: "10px",
                border: "1px solid #CBD5E1",
                background: "#F8FAFC",
                color: "#0A2351",
                fontSize: "12px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <span>إدارة الفروع</span>
              <ArrowUpLeft size={14} />
            </button>
          </div>

          {branchAnalytics.items.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", color: "#64748B", fontSize: "13px", background: "#F8FAFC", borderRadius: "14px", border: "1px dashed #CBD5E1" }}>
              لا توجد فروع مضافة بعد. اضغط على «فتح فرع جديد» لإضافة أول فرع.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "250px", overflowY: "auto", paddingLeft: "4px" }}>
              {branchAnalytics.items.map((br) => {
                const sharePct =
                  branchAnalytics.totalOrdersAll > 0
                    ? Math.round((br.orders_count / branchAnalytics.totalOrdersAll) * 100)
                    : 0;
                const barWidth =
                  br.orders_count > 0 ? Math.max(8, Math.round((br.orders_count / branchAnalytics.maxOrders) * 100)) : 4;
                return (
                  <div
                    key={br.id}
                    style={{
                      padding: "11px 13px",
                      borderRadius: "14px",
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                        <span
                          style={{
                            width: "9px",
                            height: "9px",
                            borderRadius: "50%",
                            background: br.is_paused ? "#EF4444" : "#10B981",
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: "13px", fontWeight: 900, color: "#0A1D42", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {br.name}
                          </div>
                          <div style={{ fontSize: "11px", color: "#64748B", display: "flex", alignItems: "center", gap: "4px" }}>
                            <MapPin size={11} />
                            <span>
                              {br.city_name}
                              {br.district_name ? ` — ${br.district_name}` : ""}
                            </span>
                            {br.manager && (
                              <span style={{ color: "#1D4ED8", fontWeight: 700 }}>· حساب مفعّل</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: "left", flexShrink: 0 }}>
                        <div style={{ fontSize: "12.5px", fontWeight: 900, color: "#0A2351" }}>
                          {br.orders_count} طلب <span style={{ fontSize: "11px", color: "#64748B", fontWeight: 700 }}>({sharePct}%)</span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#15803D", fontWeight: 800 }}>
                          {fmtIqd(br.revenue)}
                        </div>
                      </div>
                    </div>
                    <div style={{ height: "7px", borderRadius: "999px", background: "#E2E8F0", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${barWidth}%`,
                          height: "100%",
                          borderRadius: "999px",
                          background: br.is_paused ? "#94A3B8" : br.color,
                          transition: "width 0.35s ease",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ==================== ROW 3: STATUS DONUT + ORDERS / CATEGORIES FEED ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
        {/* CHART 3: Order Status Donut */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ marginBottom: "14px" }}>
            <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
              <PieChart size={18} color="#0A2351" />
              <span>توزيع حالات الطلبات (جميع الفروع)</span>
            </h3>
            <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
              ملخص مباشر لحالات التوصيل والتحضير في كامل المطعم
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around", flexWrap: "wrap", gap: "18px", flex: 1 }}>
            <div style={{ position: "relative", width: "168px", height: "168px", flexShrink: 0 }}>
              <svg viewBox="0 0 168 168" style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}>
                <circle cx="84" cy="84" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
                {statusBreakdown.total > 0 &&
                  statusBreakdown.segments.map((seg) => {
                    if (seg.count === 0) return null;
                    const frac = seg.count / statusBreakdown.total;
                    const dash = frac * circumference;
                    const offset = -cumulativeFraction * circumference;
                    cumulativeFraction += frac;
                    return (
                      <circle
                        key={seg.key}
                        cx="84"
                        cy="84"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="18"
                        strokeDasharray={`${dash} ${circumference - dash}`}
                        strokeDashoffset={offset}
                      />
                    );
                  })}
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: "26px", fontWeight: 900, color: "#0A1D42", lineHeight: 1 }}>{statusBreakdown.total}</div>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#64748B", marginTop: "4px" }}>إجمالي الطلبات</div>
              </div>
            </div>

            <div style={{ flex: "1 1 180px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {statusBreakdown.segments.map((seg) => {
                const pct = statusBreakdown.total > 0 ? Math.round((seg.count / statusBreakdown.total) * 100) : 0;
                return (
                  <div key={seg.key}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "4px" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", fontWeight: 800, color: "#1E293B" }}>
                        <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: seg.color }} />
                        <span>{seg.label}</span>
                      </span>
                      <span style={{ fontWeight: 900, color: "#0A1D42" }}>
                        {seg.count} <span style={{ fontSize: "11px", color: "#64748B", fontWeight: 700 }}>({pct}%)</span>
                      </span>
                    </div>
                    <div style={{ height: "6px", borderRadius: "999px", background: "#F1F5F9", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", borderRadius: "999px", background: seg.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* PANEL 4: Switchable Latest Orders / Menu Categories Breakdown */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "inline-flex", background: "#F1F5F9", padding: "3px", borderRadius: "10px", gap: "3px" }}>
              <button
                type="button"
                onClick={() => setBottomPanelTab("orders")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "none",
                  background: bottomPanelTab === "orders" ? "#0A2351" : "transparent",
                  color: bottomPanelTab === "orders" ? "#FFC700" : "#475569",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <CheckCircle2 size={14} />
                <span>أحدث الطلبات</span>
              </button>
              <button
                type="button"
                onClick={() => setBottomPanelTab("categories")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "none",
                  background: bottomPanelTab === "categories" ? "#0A2351" : "transparent",
                  color: bottomPanelTab === "categories" ? "#FFC700" : "#475569",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <Layers size={14} />
                <span>توزيع المنيو ({categories.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={bottomPanelTab === "orders" ? onGoToOrders : onGoToMenu}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "6px 12px",
                borderRadius: "10px",
                border: "none",
                background: "#F8FAFC",
                color: "#0A2351",
                fontSize: "12px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <span>{bottomPanelTab === "orders" ? "كل الطلبات" : "إدارة المنيو"}</span>
              <ArrowUpLeft size={14} />
            </button>
          </div>

          {bottomPanelTab === "orders" ? (
            orders.length === 0 ? (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "28px 16px", borderRadius: "14px", background: "#F8FAFC", border: "1px dashed #CBD5E1", textAlign: "center", color: "#64748B", fontSize: "13px" }}>
                <ShoppingBag size={28} color="#94A3B8" style={{ marginBottom: "8px" }} />
                <div style={{ fontWeight: 800, color: "#334155", marginBottom: "4px" }}>لا توجد طلبات واردة حالياً</div>
                <div style={{ fontSize: "12px" }}>ستظهر الطلبات الجديدة من جميع الفروع هنا مباشرةً.</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {orders.slice(0, 5).map((o) => {
                  const st = STATUS_META[o.status] || { label: o.status, bg: "#F1F5F9", color: "#334155" };
                  return (
                    <div
                      key={o.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "10px 12px",
                        borderRadius: "12px",
                        background: "#F8FAFC",
                        border: "1px solid #E2E8F0",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <span>#{o.order_number} · {o.customer_name}</span>
                          {o.branch_name && (
                            <span style={{ fontSize: "10.5px", padding: "2px 7px", borderRadius: "6px", background: "#EFF6FF", color: "#1E3A8A", fontWeight: 800 }}>
                              {o.branch_name}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#64748B", marginTop: "2px" }}>
                          {o.items_count} صنف · <strong style={{ color: "#0A2351" }}>{fmtIqd(o.total_iqd)}</strong>
                        </div>
                      </div>
                      <span style={{ padding: "4px 10px", borderRadius: "999px", fontSize: "11px", fontWeight: 800, background: st.bg, color: st.color, whiteSpace: "nowrap" }}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : categories.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", color: "#64748B", fontSize: "13px", background: "#F8FAFC", borderRadius: "14px", border: "1px dashed #CBD5E1" }}>
              لا توجد أقسام مضافة في قائمة الطعام بعد.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {categories.slice(0, 6).map((cat, idx) => {
                const maxCat = Math.max(1, ...categories.map((c) => c.products_count));
                const pct = Math.max(8, Math.round((cat.products_count / maxCat) * 100));
                return (
                  <div key={cat.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "4px" }}>
                      <span style={{ fontWeight: 800, color: "#0A1D42" }}>{cat.name_ar}</span>
                      <span style={{ fontWeight: 900, color: "#0A2351" }}>{cat.products_count} وجبة</span>
                    </div>
                    <div style={{ height: "7px", borderRadius: "999px", background: "#F1F5F9", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${cat.products_count === 0 ? 4 : pct}%`,
                          height: "100%",
                          borderRadius: "999px",
                          background: BRANCH_COLORS[idx % BRANCH_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
