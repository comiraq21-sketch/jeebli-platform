import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  ExternalLink,
  MapPin,
  Moon,
  RefreshCw,
  Store,
  Sun,
  Users,
} from "lucide-react";

import { JeebliLogo } from "../components/JeebliLogo";
import type { AdminUser, DashboardAnalytics } from "../types/api";
import { MapPage } from "./MapPage";

interface StandaloneMapPageProps {
  user: AdminUser;
  data: DashboardAnalytics;
  onChanged: () => Promise<void> | void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onToggleLang: () => void;
  onBack: () => void;
}

export function StandaloneMapPage({
  user,
  data,
  onChanged,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  onBack,
}: StandaloneMapPageProps) {
  const isAr = lang === "ar";
  const [refreshing, setRefreshing] = useState(false);

  const ridersCount = data.map_markers.riders.length;
  const branchesCount = data.map_markers.branches.length;
  const customersCount = (data.map_markers.customers ?? []).length;

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onChanged();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg-canvas)",
        color: "var(--text-primary)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Executive Standalone Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 45,
          background: "var(--bg-topbar)",
          borderBottom: "1px solid var(--border-subtle)",
          padding: "12px 22px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "14px",
          flexWrap: "wrap",
          boxShadow: "0 4px 18px rgba(3, 8, 20, 0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              padding: "9px 14px",
              borderRadius: "12px",
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-card-elevated)",
              color: "var(--text-primary)",
              fontWeight: 700,
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            {isAr ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
            <span>{isAr ? "العودة للوحة التحكم" : "Back to Dashboard"}</span>
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: "11px" }}>
            <JeebliLogo variant={theme === "dark" ? "dark" : "light"} size="sm" />
            <div style={{ height: "28px", width: "1px", background: "var(--border-subtle)" }} />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <MapPin size={17} color="#38BDF8" />
                <h1 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                  {isAr ? "خريطة العمليات والتتبع الحي" : "Live Operations Map"}
                </h1>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "2px 9px",
                    borderRadius: "999px",
                    background: "rgba(16, 185, 129, 0.14)",
                    color: "#10B981",
                  }}
                >
                  ● {isAr ? "بث مباشر" : "LIVE"}
                </span>
              </div>
              <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "1px" }}>
                {isAr
                  ? `غرفة مراقبة مستقلة للعمليات الميدانية • ${user.full_name || user.phone}`
                  : `Standalone Field Operations Room • ${user.full_name || user.phone}`}
              </div>
            </div>
          </div>
        </div>

        {/* Live Telemetry Pills + Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "12px",
              padding: "6px 13px",
              borderRadius: "12px",
              background: "var(--bg-card-elevated)",
              border: "1px solid var(--border-subtle)",
              fontSize: "12px",
              fontWeight: 800,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#38BDF8" }}>
              <Bike size={14} /> {ridersCount} {isAr ? "مندوب" : "Riders"}
            </span>
            <span style={{ opacity: 0.3 }}>|</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#FFC700" }}>
              <Store size={14} /> {branchesCount} {isAr ? "فرع" : "Branches"}
            </span>
            <span style={{ opacity: 0.3 }}>|</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#10B981" }}>
              <Users size={14} /> {customersCount} {isAr ? "عميل" : "Customers"}
            </span>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            title={isAr ? "تحديث الخريطة" : "Refresh Map"}
            style={{ gap: "6px", paddingInline: "11px" }}
          >
            <RefreshCw
              size={15}
              style={{
                animation: refreshing ? "spin 0.9s linear infinite" : undefined,
              }}
            />
            <span style={{ fontSize: "12.5px", fontWeight: 700 }}>
              {isAr ? "تحديث" : "Refresh"}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              const url = new URL(window.location.href);
              url.searchParams.set("view", "live-map");
              window.open(url.toString(), "_blank", "noopener,noreferrer");
            }}
            title={isAr ? "فتح في تبويب مستقل جديد" : "Open in new tab"}
          >
            <ExternalLink size={15} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleLang}
            style={{ fontSize: "12.5px", fontWeight: 700 }}
          >
            {isAr ? "EN" : "AR"}
          </button>

          <button type="button" className="icon-btn" onClick={onToggleTheme}>
            {theme === "dark" ? <Sun size={16} color="#FFC700" /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {/* Full-Viewport Map Workspace */}
      <main
        style={{
          flex: 1,
          width: "100%",
          padding: "18px 22px 28px",
        }}
      >
        <MapPage data={data} onChanged={() => void onChanged()} />
      </main>
    </div>
  );
}
