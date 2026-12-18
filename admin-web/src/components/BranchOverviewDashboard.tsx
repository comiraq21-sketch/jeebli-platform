import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  GitBranch,
  MapPin,
  PieChart,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";

interface BranchOverviewOrder {
  id: string;
  order_number: string;
  status: string;
  total_iqd: number;
  customer_name: string;
  created_at: string | null;
  items_count: number;
}

interface BranchOverviewInfo {
  id: string;
  name: string;
  city_name: string;
  district_name: string;
  address_text: string;
  prep_time_minutes: number;
  min_order_iqd: number;
  delivery_fee_iqd: number;
  is_paused: boolean;
  orders_count: number;
}

interface BranchOverviewStats {
  total_orders: number;
  pending_orders: number;
  today_revenue_iqd: number;
  total_revenue_iqd: number;
}

interface BranchOverviewDashboardProps {
  branch: BranchOverviewInfo | null;
  stats: BranchOverviewStats;
  orders: BranchOverviewOrder[];
  onGoToOrders: () => void;
  onGoToBranchInfo: () => void;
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

export const BranchOverviewDashboard: React.FC<BranchOverviewDashboardProps> = ({
  branch,
  stats,
  orders,
  onGoToOrders,
  onGoToBranchInfo,
}) => {
  const [chartMetric, setChartMetric] = useState<"revenue" | "orders">("revenue");
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // Build last-7-days time series from real branch orders
  const dailySeries = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: Array<{ key: string; label: string; shortDate: string; revenue: number; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      days.push({
        key,
        label: i === 0 ? "اليوم" : AR_WEEKDAYS[d.getDay()],
        shortDate: `${d.getDate()}/${d.getMonth() + 1}`,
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
        if (o.status !== "CANCELLED") {
          bucket.revenue += Number(o.total_iqd || 0);
        }
      }
    }
    return days;
  }, [orders]);

  // Status breakdown for Donut chart
  const statusBreakdown = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let readyOrDelivery = 0;
    let delivered = 0;
    let cancelled = 0;

    for (const o of orders) {
      if (o.status === "PENDING_MERCHANT") pending += 1;
      else if (o.status === "MERCHANT_ACCEPTED" || o.status === "PREPARING") preparing += 1;
      else if (o.status === "READY_FOR_PICKUP" || o.status === "PICKED_UP") readyOrDelivery += 1;
      else if (o.status === "DELIVERED") delivered += 1;
      else if (o.status === "CANCELLED") cancelled += 1;
    }

    const segments = [
      { key: "delivered", label: "تم التوصيل", count: delivered, color: "#10B981" },
      { key: "preparing", label: "قيد التحضير", count: preparing, color: "#3B82F6" },
      { key: "pending", label: "بانتظار القبول", count: pending, color: "#F59E0B" },
      { key: "delivery", label: "جاهز / مع المندوب", count: readyOrDelivery, color: "#8B5CF6" },
      { key: "cancelled", label: "ملغي", count: cancelled, color: "#EF4444" },
    ];
    const total = segments.reduce((s, x) => s + x.count, 0);
    const completionRate = total > 0 ? Math.round((delivered / total) * 100) : 0;
    return { segments, total, completionRate };
  }, [orders]);

  // Peak time-slot distribution (5 periods of the day)
  const peakSlots = useMemo(() => {
    const slots = [
      { label: "الصباح", sub: "6ص - 12م", count: 0 },
      { label: "الظهر", sub: "12م - 4م", count: 0 },
      { label: "العصر", sub: "4م - 7م", count: 0 },
      { label: "المساء", sub: "7م - 11م", count: 0 },
      { label: "منتصف الليل", sub: "11م - 6ص", count: 0 },
    ];
    for (const o of orders) {
      if (!o.created_at) continue;
      const h = new Date(o.created_at).getHours();
      if (h >= 6 && h < 12) slots[0].count += 1;
      else if (h >= 12 && h < 16) slots[1].count += 1;
      else if (h >= 16 && h < 19) slots[2].count += 1;
      else if (h >= 19 && h < 23) slots[3].count += 1;
      else slots[4].count += 1;
    }
    const maxSlot = Math.max(1, ...slots.map((s) => s.count));
    return { slots, maxSlot };
  }, [orders]);

  const avgOrderIqd = useMemo(() => {
    const valid = orders.filter((o) => o.status !== "CANCELLED");
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, o) => acc + Number(o.total_iqd || 0), 0);
    return Math.round(sum / valid.length);
  }, [orders]);

  // SVG Area Chart Geometry
  const chartW = 560;
  const chartH = 210;
  const padX = 34;
  const padTop = 22;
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
      {/* ==================== ROW 1: EXECUTIVE BRANCH KPI CARDS ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: "16px" }}>
        {[
          {
            label: "إجمالي طلبات الفرع",
            value: String(stats.total_orders),
            sub: `معدل الإنجاز ${statusBreakdown.completionRate}%`,
            accent: "#0A2351",
            iconBg: "linear-gradient(135deg, #0A2351, #1E3A8A)",
            iconColor: "#FFC700",
            icon: ShoppingBag,
          },
          {
            label: "الطلبات قيد التنفيذ",
            value: String(stats.pending_orders),
            sub: branch?.is_paused ? "الفرع متوقف مؤقتاً" : "جاهز لاستقبال الطلبات",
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
            label: "إجمالي مبيعات الفرع",
            value: fmtIqd(stats.total_revenue_iqd),
            sub: "",
            accent: "#10B981",
            iconBg: "linear-gradient(135deg, #DCFCE7, #BBF7D0)",
            iconColor: "#15803D",
            icon: Wallet,
          },
        ].map((kpi, i) => {
          const Icon = kpi.icon;
          return (
            <div
              key={i}
              style={{
                ...cardStyle,
                position: "relative",
                overflow: "hidden",
                paddingTop: "22px",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "4px",
                  background: kpi.accent,
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#64748B", marginBottom: "8px" }}>
                    {kpi.label}
                  </div>
                  <div style={{ fontSize: "24px", fontWeight: 900, color: "#0A1D42", lineHeight: 1.15 }}>
                    {kpi.value}
                  </div>
                  {kpi.sub && (
                    <div style={{ fontSize: "11.5px", color: "#64748B", marginTop: "8px", fontWeight: 700 }}>
                      {kpi.sub}
                    </div>
                  )}
                </div>
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "14px",
                    background: kpi.iconBg,
                    color: kpi.iconColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icon size={21} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ==================== ROW 2: ANALYTICS CHARTS ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
        {/* CHART 1: 7-Day Performance Area + Bar Chart */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
                <BarChart3 size={18} color="#0A2351" />
                <span>أداء الفرع خلال آخر 7 أيام</span>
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
                <linearGradient id="branchAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0A2351" stopOpacity="0.24" />
                  <stop offset="70%" stopColor="#FFC700" stopOpacity="0.10" />
                  <stop offset="100%" stopColor="#FFC700" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="branchBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFC700" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#FFC700" stopOpacity="0.06" />
                </linearGradient>
              </defs>

              {/* Horizontal dashed grid lines */}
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

              {/* Subtle vertical bars behind each day */}
              {points.map((p, idx) => {
                const barH = Math.max(4, padTop + plotH - p.y);
                return (
                  <rect
                    key={`bar-${idx}`}
                    x={p.x - 11}
                    y={padTop + plotH - barH}
                    width={22}
                    height={barH}
                    rx={6}
                    fill="url(#branchBarGrad)"
                  />
                );
              })}

              {/* Area fill + Smooth curve */}
              {areaPath && <path d={areaPath} fill="url(#branchAreaGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#0A2351"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data dots + labels */}
              {points.map((p, idx) => {
                const active = hoveredDayIdx === idx;
                return (
                  <g
                    key={`pt-${idx}`}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={active ? 7 : 5}
                      fill="#FFC700"
                      stroke="#0A2351"
                      strokeWidth={2.5}
                    />
                    {(active || p.val > 0) && (
                      <text
                        x={p.x}
                        y={Math.max(14, p.y - 11)}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="800"
                        fill="#0A2351"
                      >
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

        {/* CHART 2: Order Status Distribution Donut Chart */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ marginBottom: "14px" }}>
            <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
              <PieChart size={18} color="#0A2351" />
              <span>توزيع حالات طلبات الفرع</span>
            </h3>
            <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
              نظرة فورية على نسب التوصيل والتحضير والطلبات النشطة
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around", flexWrap: "wrap", gap: "18px", flex: 1 }}>
            {/* Donut SVG */}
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
                        strokeLinecap="butt"
                      />
                    );
                  })}
              </svg>
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "26px", fontWeight: 900, color: "#0A1D42", lineHeight: 1 }}>
                  {statusBreakdown.total}
                </div>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#64748B", marginTop: "4px" }}>
                  إجمالي الطلبات
                </div>
              </div>
            </div>

            {/* Legend */}
            <div style={{ flex: "1 1 180px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {statusBreakdown.segments.map((seg) => {
                const pct = statusBreakdown.total > 0 ? Math.round((seg.count / statusBreakdown.total) * 100) : 0;
                return (
                  <div key={seg.key}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12.5px", marginBottom: "4px" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", fontWeight: 800, color: "#1E293B" }}>
                        <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: seg.color }} />
                        <span>{seg.label}</span>
                      </span>
                      <span style={{ fontWeight: 900, color: "#0A1D42" }}>
                        {seg.count} <span style={{ fontSize: "11px", color: "#64748B", fontWeight: 700 }}>({pct}%)</span>
                      </span>
                    </div>
                    <div style={{ height: "6px", borderRadius: "999px", background: "#F1F5F9", overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", borderRadius: "999px", background: seg.color, transition: "width 0.35s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== ROW 3: PEAK HOURS CHART + RECENT BRANCH ORDERS ==================== */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
        {/* Peak Hours Bar Chart + Branch Operational Summary */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
                <Flame size={18} color="#F59E0B" />
                <span>أوقات الذروة لطلبات الفرع</span>
              </h3>
              <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                توزيع كثافة الطلبات على فترات اليوم
              </div>
            </div>
            <Activity size={18} color="#94A3B8" />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "10px", alignItems: "end", height: "140px", paddingTop: "12px" }}>
            {peakSlots.slots.map((slot, i) => {
              const pct = Math.max(10, Math.round((slot.count / peakSlots.maxSlot) * 100));
              const isPeak = slot.count > 0 && slot.count === peakSlots.maxSlot;
              return (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", height: "100%", justifyContent: "flex-end", gap: "6px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 900, color: isPeak ? "#B45309" : "#64748B" }}>
                    {slot.count}
                  </span>
                  <div
                    style={{
                      width: "100%",
                      maxWidth: "38px",
                      height: `${slot.count === 0 ? 12 : pct}%`,
                      borderRadius: "10px 10px 4px 4px",
                      background: isPeak
                        ? "linear-gradient(180deg, #FFC700, #F59E0B)"
                        : "linear-gradient(180deg, #1E3A8A, #0A2351)",
                      opacity: slot.count === 0 ? 0.18 : 1,
                      transition: "height 0.3s ease",
                    }}
                  />
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: "11px", fontWeight: 800, color: "#1E293B" }}>{slot.label}</div>
                    <div style={{ fontSize: "9.5px", color: "#94A3B8" }}>{slot.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {branch && (
            <div
              style={{
                marginTop: "auto",
                padding: "12px 14px",
                borderRadius: "14px",
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "#334155" }}>
                <MapPin size={15} color="#0A2351" />
                <span>
                  <strong>{branch.name}</strong> — {branch.city_name}
                  {branch.district_name ? ` / ${branch.district_name}` : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToBranchInfo}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "6px 12px",
                  borderRadius: "9px",
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#0A2351",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <GitBranch size={13} />
                <span>تفاصيل وحالة الفرع</span>
              </button>
            </div>
          )}
        </div>

        {/* Latest Branch Orders Feed */}
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#0A1D42", display: "flex", alignItems: "center", gap: "7px" }}>
                <CheckCircle2 size={18} color="#10B981" />
                <span>أحدث طلبات الفرع</span>
              </h3>
              <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                آخر {Math.min(5, orders.length)} طلبات واردة لهذا الفرع
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToOrders}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "7px 12px",
                borderRadius: "10px",
                border: "none",
                background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                color: "#FFC700",
                fontSize: "12px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <span>كل الطلبات</span>
              <ArrowUpLeft size={14} />
            </button>
          </div>

          {orders.length === 0 ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "28px 16px",
                borderRadius: "14px",
                background: "#F8FAFC",
                border: "1px dashed #CBD5E1",
                textAlign: "center",
                color: "#64748B",
                fontSize: "13px",
              }}
            >
              <ShoppingBag size={28} color="#94A3B8" style={{ marginBottom: "8px" }} />
              <div style={{ fontWeight: 800, color: "#334155", marginBottom: "4px" }}>لا توجد طلبات واردة حالياً</div>
              <div style={{ fontSize: "12px" }}>سيظهر كل طلب جديد هنا فور إرساله إلى فرعك.</div>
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
                      <div style={{ fontSize: "13px", fontWeight: 900, color: "#0A1D42" }}>
                        #{o.order_number} · {o.customer_name}
                      </div>
                      <div style={{ fontSize: "11.5px", color: "#64748B", marginTop: "2px" }}>
                        {o.items_count} صنف · <strong style={{ color: "#0A2351" }}>{fmtIqd(o.total_iqd)}</strong>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "11px",
                        fontWeight: 800,
                        background: st.bg,
                        color: st.color,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {st.label}
                    </span>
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
