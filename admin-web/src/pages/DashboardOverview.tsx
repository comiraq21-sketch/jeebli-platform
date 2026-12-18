import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bike,
  ClipboardList,
  Clock,
  DollarSign,
  Headphones,
  MapPin,
  Percent,
  Phone,
  RefreshCw,
  Star,
  Store,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { api } from "../api/client";
import type { NavSection } from "../components/AdminLayout";
import type {
  AdminMerchantStoreRecord,
  CustomerRecord,
  DashboardAnalytics,
  RiderRecord,
} from "../types/api";

interface DashboardOverviewProps {
  data: DashboardAnalytics;
  onNavigate: (nav: NavSection) => void;
}

const STORE_TYPE_LABELS: Record<string, string> = {
  RESTAURANT: "مطعم",
  SUPERMARKET: "سوبرماركت",
  PHARMACY: "صيدلية",
  GROCERY: "بقالة",
  SWEETS: "حلويات",
  OTHER: "متجر متنوع",
};

const VEHICLE_LABELS: Record<string, string> = {
  MOTORCYCLE: "دراجة نارية",
  CAR: "سيارة",
  BICYCLE: "دراجة هوائية",
  VAN: "فان توصيل",
};

export function DashboardOverview({ data, onNavigate }: DashboardOverviewProps) {
  const { kpis, recent_orders } = data;

  const [onlineRiders, setOnlineRiders] = useState<RiderRecord[]>([]);
  const [newCustomers, setNewCustomers] = useState<CustomerRecord[]>([]);
  const [newStores, setNewStores] = useState<AdminMerchantStoreRecord[]>([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const fetchLiveCards = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setLiveError(null);
    try {
      const [ridersRes, customersRes, storesRes] = await Promise.all([
        api.getAdminRiders(),
        api.getCustomers(),
        api.getAdminStores(),
      ]);

      const activeOnline = ridersRes.filter((r) => Boolean(r.is_online));
      setOnlineRiders(activeOnline);
      setNewCustomers(customersRes.slice(0, 6));
      setNewStores(storesRes.slice(0, 6));
      setLastUpdated(
        new Date().toLocaleTimeString("ar-IQ", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch (err) {
      setLiveError(
        err instanceof Error ? err.message : "تعذر تحديث البطاقات الحية من الخادم."
      );
    } finally {
      setLiveLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveCards(false);
    const interval = window.setInterval(() => {
      void fetchLiveCards(false);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [fetchLiveCards]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {liveError && (
        <div
          className="toast-banner error"
          role="alert"
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}
        >
          <span>تعذر تحديث البطاقات الحية: {liveError}</span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "4px 10px", fontSize: "12px" }}
            onClick={() => void fetchLiveCards(true)}
          >
            إعادة المحاولة
          </button>
        </div>
      )}
      {/* TOP ROW: 4 Gradient KPI Cards */}
      <section className="kpi-grid">
        <article className="kpi-card kpi-cyan" onClick={() => onNavigate("riders")} style={{ cursor: "pointer" }}>
          <div className="kpi-top">
            <div style={{ minWidth: 0 }}>
              <div className="kpi-label">المندوبون النشطون</div>
              <div className="kpi-value">{kpis.active_riders.toLocaleString("en-US")}</div>
            </div>
            <Bike size={34} opacity={0.9} style={{ flexShrink: 0 }} />
          </div>
          <div className="kpi-footer">
            <span className="kpi-pill">
              <ArrowUpRight size={13} /> متصل الآن: {onlineRiders.length || kpis.online_riders}
            </span>
            <span className="kpi-meta-text">الإجمالي: {kpis.total_riders}</span>
          </div>
        </article>

        <article className="kpi-card kpi-gold" onClick={() => onNavigate("wallets")} style={{ cursor: "pointer" }}>
          <div className="kpi-top">
            <div style={{ minWidth: 0 }}>
              <div className="kpi-label">إجمالي الأرباح</div>
              <div className="kpi-value">{kpis.total_revenue_iqd.toLocaleString("en-US")} د.ع</div>
            </div>
            <div
              className="kpi-icon-circle"
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                background: "rgba(255,255,255,0.22)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <DollarSign size={22} />
            </div>
          </div>
          <div className="kpi-footer">
            <span className="kpi-pill">السجل المالي الحي</span>
            <span className="kpi-meta-text">IQD</span>
          </div>
        </article>

        <article className="kpi-card kpi-emerald" onClick={() => onNavigate("orders")} style={{ cursor: "pointer" }}>
          <div className="kpi-top">
            <div style={{ minWidth: 0 }}>
              <div className="kpi-label">إجمالي الطلبات</div>
              <div className="kpi-value">{kpis.total_orders.toLocaleString("en-US")}</div>
            </div>
            <ClipboardList size={34} opacity={0.9} style={{ flexShrink: 0 }} />
          </div>
          <div className="kpi-footer">
            <span className="kpi-pill">متابعة فورية</span>
            <span className="kpi-meta-text">المنتجات: {kpis.total_products}</span>
          </div>
        </article>

        <article className="kpi-card kpi-purple" onClick={() => onNavigate("customers")} style={{ cursor: "pointer" }}>
          <div className="kpi-top">
            <div style={{ minWidth: 0 }}>
              <div className="kpi-label">إجمالي المستخدمين</div>
              <div className="kpi-value">{kpis.total_users.toLocaleString("en-US")}</div>
            </div>
            <Users size={34} opacity={0.9} style={{ flexShrink: 0 }} />
          </div>
          <div className="kpi-footer">
            <span className="kpi-pill">العملاء: {kpis.total_customers}</span>
            <span className="kpi-meta-text">المتاجر: {kpis.active_stores}</span>
          </div>
        </article>
      </section>

      {/* LIVE ROW 1: Online Riders + New Customers Side by Side */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
          gap: "18px",
        }}
      >
        {/* CARD 1: ONLINE RIDERS (LIVE) */}
        <article
          className="panel-card"
          style={{
            border: "1px solid rgba(56, 189, 248, 0.28)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div className="panel-header" style={{ flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  background: "rgba(56, 189, 248, 0.14)",
                  border: "1px solid rgba(56, 189, 248, 0.35)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#38BDF8",
                }}
              >
                <Bike size={18} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <h2 className="panel-title" style={{ margin: 0, fontSize: "15.5px" }}>
                    المندوبون المتصلون الآن
                  </h2>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      fontSize: "11px",
                      fontWeight: 800,
                      padding: "2px 9px",
                      borderRadius: "999px",
                      background: "rgba(16, 185, 129, 0.14)",
                      color: "#10B981",
                    }}
                  >
                    ● مباشر ({onlineRiders.length})
                  </span>
                </div>
                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                  {lastUpdated ? `آخر تحديث فوري: ${lastUpdated}` : "جارٍ الاتصال بالخادم..."}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 9px", fontSize: "12px" }}
                onClick={() => void fetchLiveCards(true)}
                disabled={refreshing}
                title="تحديث فوري"
              >
                <RefreshCw size={13} />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: "12px" }}
                onClick={() => onNavigate("riders")}
              >
                إدارة المندوبين
              </button>
            </div>
          </div>

          {liveLoading ? (
            <div style={{ padding: "28px 0", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
              جارٍ تحميل المندوبين المتصلين...
            </div>
          ) : onlineRiders.length === 0 ? (
            <div
              style={{
                padding: "28px 16px",
                textAlign: "center",
                borderRadius: "14px",
                background: "var(--bg-card-elevated)",
                border: "1px dashed var(--border-subtle)",
              }}
            >
              <Bike size={28} color="#38BDF8" style={{ opacity: 0.65, marginBottom: "6px" }} />
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>لا يوجد مندوبون متصلون حالياً</div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                سيظهر أي مندوب فور اتصاله بالتطبيق بتحديث فوري وتلقائي
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "9px", maxHeight: "310px", overflowY: "auto" }}>
              {onlineRiders.map((rider) => (
                <div
                  key={rider.id}
                  onClick={() => onNavigate("riders")}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "13px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          background: "linear-gradient(135deg, #0D1B3E, #1B336B)",
                          color: "#FFC700",
                          fontWeight: 800,
                          fontSize: "14px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {(rider.full_name || "م").slice(0, 1)}
                      </div>
                      <span
                        style={{
                          position: "absolute",
                          bottom: -2,
                          insetInlineEnd: -2,
                          width: 11,
                          height: 11,
                          borderRadius: "50%",
                          background: "#10B981",
                          border: "2px solid var(--bg-card)",
                        }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "13.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {rider.full_name || rider.phone}
                      </div>
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span>{VEHICLE_LABELS[rider.vehicle_type] || rider.vehicle_type || "دراجة"}</span>
                        {rider.city_name && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                            <MapPin size={11} /> {rider.city_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "end", flexShrink: 0 }}>
                    <div style={{ fontSize: "12px", fontWeight: 800, color: "#FFC700", display: "inline-flex", alignItems: "center", gap: "3px" }}>
                      <Star size={12} fill="#FFC700" color="#FFC700" />
                      {Number(rider.rating_avg || 5).toFixed(1)}
                    </div>
                    <div style={{ fontSize: "11px", color: "#10B981", fontWeight: 700 }}>متصل الآن</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* CARD 2: NEW CUSTOMERS (LIVE) */}
        <article
          className="panel-card"
          style={{
            border: "1px solid rgba(139, 92, 246, 0.28)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div className="panel-header" style={{ flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  background: "rgba(139, 92, 246, 0.14)",
                  border: "1px solid rgba(139, 92, 246, 0.35)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#A78BFA",
                }}
              >
                <UserPlus size={18} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <h2 className="panel-title" style={{ margin: 0, fontSize: "15.5px" }}>
                    العملاء الجدد
                  </h2>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      fontSize: "11px",
                      fontWeight: 800,
                      padding: "2px 9px",
                      borderRadius: "999px",
                      background: "rgba(139, 92, 246, 0.16)",
                      color: "#A78BFA",
                    }}
                  >
                    ● تحديث فوري ({newCustomers.length})
                  </span>
                </div>
                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                  أحدث العملاء المسجلين فعلياً عبر تطبيق العميل
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "5px 10px", fontSize: "12px" }}
              onClick={() => onNavigate("customers")}
            >
              جميع العملاء
            </button>
          </div>

          {liveLoading ? (
            <div style={{ padding: "28px 0", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
              جارٍ تحميل العملاء الجدد...
            </div>
          ) : newCustomers.length === 0 ? (
            <div
              style={{
                padding: "28px 16px",
                textAlign: "center",
                borderRadius: "14px",
                background: "var(--bg-card-elevated)",
                border: "1px dashed var(--border-subtle)",
              }}
            >
              <UserPlus size={28} color="#A78BFA" style={{ opacity: 0.65, marginBottom: "6px" }} />
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>لا يوجد عملاء جدد مسجلون بعد</div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                بمجرد تسجيل أي عميل في تطبيق الهاتف سيظهر هنا فوراً
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "9px", maxHeight: "310px", overflowY: "auto" }}>
              {newCustomers.map((cust) => (
                <div
                  key={cust.id}
                  onClick={() => onNavigate("customers")}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "13px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        background: "linear-gradient(135deg, #4F46E5, #7C3AED)",
                        color: "#FFFFFF",
                        fontWeight: 800,
                        fontSize: "14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {(cust.full_name || cust.phone || "ع").slice(0, 1)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "13.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {cust.full_name || "عميل جديد"}
                      </div>
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "8px" }}>
                        <span dir="ltr" style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                          <Phone size={11} /> {cust.phone}
                        </span>
                        {cust.city_name && <span>· {cust.city_name}</span>}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "end", flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 800,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: cust.is_active ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.14)",
                        color: cust.is_active ? "#10B981" : "#EF4444",
                      }}
                    >
                      {cust.is_active ? "نشط" : "موقوف"}
                    </span>
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "3px" }}>
                      {cust.orders_count} طلب
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* LIVE ROW 2: NEW STORES (FULL WIDTH) */}
      <article
        className="panel-card"
        style={{
          border: "1px solid var(--border-gold)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: "rgba(255, 199, 0, 0.16)",
                border: "1px solid rgba(255, 199, 0, 0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFC700",
              }}
            >
              <Store size={19} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2 className="panel-title" style={{ margin: 0, fontSize: "16px" }}>
                  المتاجر الجدد
                </h2>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "2px 10px",
                    borderRadius: "999px",
                    background: "rgba(255, 199, 0, 0.16)",
                    color: "var(--yellow-hover)",
                  }}
                >
                  ● تحديث فوري ({newStores.length})
                </span>
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                أحدث المطاعم والأسواق والمتاجر المضافة إلى منصة جيبلي
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {lastUpdated && (
              <span style={{ fontSize: "11.5px", color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Clock size={12} /> {lastUpdated}
              </span>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "5px 10px", fontSize: "12px" }}
              onClick={() => onNavigate("merchants")}
            >
              إدارة المطاعم والمتاجر
            </button>
          </div>
        </div>

        {liveLoading ? (
          <div style={{ padding: "26px 0", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
            جارٍ تحميل المتاجر الجدد...
          </div>
        ) : newStores.length === 0 ? (
          <div
            style={{
              padding: "30px 16px",
              textAlign: "center",
              borderRadius: "14px",
              background: "var(--bg-card-elevated)",
              border: "1px dashed var(--border-subtle)",
            }}
          >
            <Store size={30} color="#FFC700" style={{ opacity: 0.7, marginBottom: "6px" }} />
            <div style={{ fontWeight: 800, fontSize: "14px" }}>لا توجد متاجر مضافة بعد</div>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "4px" }}>
              أضف أول مطعم أو متجر من قسم المطاعم والمتاجر ليظهر هنا وفي تطبيق العميل فوراً
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))",
              gap: "12px",
            }}
          >
            {newStores.map((st) => (
              <div
                key={st.id}
                onClick={() => onNavigate("merchants")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "13px 14px",
                  borderRadius: "14px",
                  background: "var(--bg-card-elevated)",
                  border: "1px solid var(--border-subtle)",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "11px", minWidth: 0 }}>
                  {st.logo_display_url || st.logo_url ? (
                    <img
                      src={st.logo_display_url || st.logo_url}
                      alt={st.name_ar}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        objectFit: "cover",
                        border: "1px solid var(--border-gold)",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: "linear-gradient(135deg, #0D1B3E, #1B336B)",
                        color: "#FFC700",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        border: "1px solid rgba(255, 199, 0, 0.45)",
                      }}
                    >
                      <Store size={20} />
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {st.name_ar}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {STORE_TYPE_LABELS[st.store_type] || st.store_type} {st.phone ? `· ${st.phone}` : ""}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: "end", flexShrink: 0 }}>
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: st.is_accepting_orders
                        ? "rgba(16, 185, 129, 0.14)"
                        : "rgba(245, 158, 11, 0.14)",
                      color: st.is_accepting_orders ? "#10B981" : "#F59E0B",
                    }}
                  >
                    {st.is_accepting_orders ? "يستقبل طلبات" : "متوقف"}
                  </span>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#FFC700", marginTop: "4px" }}>
                    ★ {Number(st.rating_avg || 5).toFixed(1)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* BOTTOM ROW: Quick Stats + Recent Orders */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          gap: "18px",
        }}
      >
        <article className="panel-card">
          <div className="panel-header">
            <h2 className="panel-title">
              <Star size={17} color="#FFC700" />
              <span>إحصائيات سريعة</span>
            </h2>
          </div>
          <div className="quick-stats-grid">
            <div className="mini-stat" style={{ background: "linear-gradient(135deg, #065F46, #059669)" }}>
              <Star size={20} color="#FFC700" />
              <strong style={{ fontSize: "22px" }}>{kpis.avg_rating || "—"}</strong>
              <span style={{ fontSize: "12px", opacity: 0.9 }}>متوسط التقييم</span>
            </div>
            <div className="mini-stat" style={{ background: "linear-gradient(135deg, #3730A3, #4F46E5)" }}>
              <Headphones size={20} color="#38BDF8" />
              <strong style={{ fontSize: "22px" }}>{kpis.open_complaints}</strong>
              <span style={{ fontSize: "12px", opacity: 0.9 }}>شكاوى جديدة</span>
            </div>
            <div className="mini-stat" style={{ background: "linear-gradient(135deg, #92400E, #D97706)" }}>
              <Wallet size={20} color="#FEF08A" />
              <strong style={{ fontSize: "18px" }}>{kpis.wallet_balance_iqd.toLocaleString("en-US")} د.ع</strong>
              <span style={{ fontSize: "12px", opacity: 0.9 }}>رصيد المحافظ</span>
            </div>
            <div className="mini-stat" style={{ background: "linear-gradient(135deg, #075985, #0284C7)" }}>
              <Percent size={20} color="#BAE6FD" />
              <strong style={{ fontSize: "22px" }}>{kpis.commission_rate_percent}%</strong>
              <span style={{ fontSize: "12px", opacity: 0.9 }}>نسبة العمولة</span>
            </div>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <h2 className="panel-title">
              <ClipboardList size={17} color="#FFC700" />
              <span>آخر الطلبات</span>
            </h2>
            <button className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: "12px" }} onClick={() => onNavigate("orders")}>
              مركز الطلبات
            </button>
          </div>
          {!recent_orders || recent_orders.length === 0 ? (
            <div style={{ color: "var(--text-secondary)", fontSize: "13.5px", padding: "24px 0", textAlign: "center" }}>
              لا توجد طلبات مسجلة بعد.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>رقم الطلب</th>
                    <th>العميل</th>
                    <th>النوع</th>
                    <th>الحالة</th>
                    <th>الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {recent_orders.map((ord) => (
                    <tr key={ord.id} onClick={() => onNavigate("orders")} style={{ cursor: "pointer" }}>
                      <td><strong>{ord.order_number}</strong></td>
                      <td>{ord.customer_name}</td>
                      <td>{ord.order_type_ar}</td>
                      <td>
                        <span className={`status-badge ${ord.status === "COMPLETED" || ord.status === "DELIVERED" ? "badge-green" : ord.status === "CANCELLED" ? "badge-red" : "badge-amber"}`}>
                          {ord.status_ar}
                        </span>
                      </td>
                      <td>{ord.total_iqd.toLocaleString("en-US")} د.ع</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
