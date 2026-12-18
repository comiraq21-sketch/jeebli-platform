import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Bike,
  Camera,
  Clock,
  DollarSign,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Smartphone,
  Wrench,
} from "lucide-react";

import { api } from "../api/client";
import { emitActionFeedback } from "../utils/feedbackBus";

export interface RiderAppConfig {
  account_verification: {
    allow_self_registration: boolean;
    require_phone_otp: boolean;
    require_national_id: boolean;
    require_residence_card: boolean;
    require_vehicle_license: boolean;
    require_live_selfie: boolean;
    auto_suspend_on_expired_docs: boolean;
    suspension_reasons_ar: string[];
  };
  availability_zones: {
    allow_self_online_toggle: boolean;
    enforce_assigned_zones: boolean;
    max_idle_offline_minutes: number;
    pause_reasons_ar: string[];
  };
  offers_timeouts: {
    auto_dispatch_enabled: boolean;
    offer_accept_timeout_sec: number;
    offer_radius_km: number;
    max_concurrent_orders: number;
    reoffer_cooldown_sec: number;
    max_consecutive_rejections_before_pause: number;
  };
  navigation_location: {
    bg_location_interval_sec: number;
    min_gps_accuracy_meters: number;
    routing_provider: "leaflet_osrm" | "google";
    show_battery_optimization_guide: boolean;
    require_always_location_permission: boolean;
  };
  proof_of_delivery: {
    require_photo: boolean;
    require_pin: boolean;
    require_otp: boolean;
    allow_delivery_notes: boolean;
    require_cod_amount_confirmation: boolean;
  };
  cash_settlement: {
    rider_cash_limit_iqd: number;
    auto_block_on_cash_limit: boolean;
    settlement_cycle: "DAILY" | "WEEKLY" | "MONTHLY";
    warning_threshold_percent: number;
  };
  notifications: {
    push_enabled: boolean;
    sound_alert_on_new_offer: boolean;
    vibrate_on_new_offer: boolean;
    new_offer_title_ar: string;
    order_ready_title_ar: string;
    settlement_approved_title_ar: string;
  };
  support_safety: {
    emergency_phone: string;
    support_whatsapp: string;
    enable_live_location_share: boolean;
    enable_incident_reporting: boolean;
    safety_note_ar: string;
  };
  version_maintenance: {
    min_android_version: string;
    latest_android_version: string;
    min_ios_version: string;
    latest_ios_version: string;
    force_update: boolean;
    force_update_message_ar: string;
    maintenance_mode: boolean;
    maintenance_message_ar: string;
  };
}

type SectionKey =
  | "account_verification"
  | "availability_zones"
  | "offers_timeouts"
  | "navigation_location"
  | "proof_of_delivery"
  | "cash_settlement"
  | "notifications"
  | "support_safety"
  | "version_maintenance"
  | "audit";

const SECTIONS: Array<{ key: SectionKey; title: string; desc: string; icon: typeof Bike }> = [
  { key: "account_verification", title: "الحساب والتحقق", desc: "التسجيل، المستمسكات، والتعليق", icon: ShieldCheck },
  { key: "availability_zones", title: "التوفر والزونات", desc: "الاتصال وأسباب الإيقاف والزونات", icon: MapPin },
  { key: "offers_timeouts", title: "العروض والمهل", desc: "مهلة القبول، نصف القطر، والتوزيع", icon: Clock },
  { key: "navigation_location", title: "الملاحة والموقع", desc: "التتبع الخلفي، التوجيه، والبطارية", icon: Navigation },
  { key: "proof_of_delivery", title: "إثبات التسليم", desc: "الصورة، PIN، OTP، وتأكيد النقد", icon: Camera },
  { key: "cash_settlement", title: "النقد والتسوية", desc: "سقف الذمة النقدية ودورة التسوية", icon: DollarSign },
  { key: "notifications", title: "إشعارات المندوب", desc: "القنوات، الصوت، وقوالب الرسائل", icon: Bell },
  { key: "support_safety", title: "الدعم والسلامة", desc: "الطوارئ، مشاركة الموقع، والإبلاغ", icon: Shield },
  { key: "version_maintenance", title: "الإصدار والصيانة", desc: "الحد الأدنى للإصدار والتحديث الإجباري", icon: Smartphone },
  { key: "audit", title: "الصلاحيات والتدقيق", desc: "نطاق التعديل وسجل الحماية الأمنية", icon: Wrench },
];

export function RiderAppSettingsPage({
  onBack,
  onOpenZones,
  onOpenGeneralSettings,
}: {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onBack: () => void;
  onOpenZones?: () => void;
  onOpenGeneralSettings?: () => void;
}) {
  const [activeSection, setActiveSection] = useState<SectionKey>("offers_timeouts");
  const [sectionSearch, setSectionSearch] = useState("");
  const [cfg, setCfg] = useState<RiderAppConfig | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadConfig() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRiderAppConfig();
      setCfg(res.config as unknown as RiderAppConfig);
      setUpdatedAt(res.updated_at);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل إعدادات تطبيق المندوب.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadConfig();
  }, []);

  function updateSec<K extends keyof RiderAppConfig>(sec: K, patch: Partial<RiderAppConfig[K]>) {
    setCfg((prev) => (prev ? { ...prev, [sec]: { ...prev[sec], ...patch } } : prev));
  }

  async function handleSave() {
    if (!cfg) return;
    setSaving(true);
    try {
      const res = await api.saveRiderAppConfig(cfg as unknown as Record<string, unknown>);
      setCfg(res.config as unknown as RiderAppConfig);
      setUpdatedAt(res.updated_at);
      emitActionFeedback({
        kind: "save",
        title: "تم حفظ إعدادات تطبيق المندوب",
        message: "تم تطبيق التغييرات فوراً لتصل إلى تطبيق جيبلي مندوب دون إعادة بناء.",
        priority: "explicit",
      });
    } catch (e) {
      emitActionFeedback({
        kind: "error",
        title: "تعذر حفظ الإعدادات",
        message: e instanceof Error ? e.message : "حدث خطأ أثناء حفظ إعدادات تطبيق المندوب.",
        priority: "explicit",
      });
    } finally {
      setSaving(false);
    }
  }

  const filteredSections = SECTIONS.filter((s) => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return true;
    return s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (sectionSearch.trim() && filteredSections.length > 0 && !filteredSections.some((s) => s.key === activeSection)) {
      setActiveSection(filteredSections[0].key);
    }
  }, [sectionSearch, filteredSections, activeSection]);

  const activeMeta = SECTIONS.find((s) => s.key === activeSection) ?? SECTIONS[0];
  const ActiveIcon = activeMeta.icon;

  function renderSwitchControl(checked: boolean, onChange: (val: boolean) => void) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
        <span
          style={{
            fontSize: "11px",
            fontWeight: 800,
            padding: "2px 8px",
            borderRadius: "999px",
            background: checked ? "rgba(16, 185, 129, 0.16)" : "rgba(148, 163, 184, 0.18)",
            color: checked ? "#059669" : "var(--text-secondary)",
          }}
        >
          {checked ? "مفعّل" : "معطّل"}
        </span>
        <input
          type="checkbox"
          className="settings-switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      </span>
    );
  }

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-body)", color: "var(--text-primary)", display: "flex", flexDirection: "column" }}>
      {/* Top Executive Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 60,
          background: "linear-gradient(135deg, #0D1B3E 0%, #152B61 100%)",
          borderBottom: "1px solid rgba(255, 199, 0, 0.35)",
          padding: "12px 16px",
          color: "#FFFFFF",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <button
            type="button"
            className="header-contrast-btn"
            onClick={onBack}
            aria-label="العودة إلى لوحة الإدارة"
            style={{
              minHeight: "44px",
              padding: "0 14px",
              borderRadius: "12px",
              background: "#FFFFFF",
              color: "#0D1B3E",
              border: "1.5px solid #E2E8F0",
              fontWeight: 800,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            <ArrowRight size={16} color="#0D1B3E" />
            <span>عودة</span>
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
              <Bike size={18} color="#FFC700" />
              <strong style={{ fontSize: "15.5px", color: "#FFFFFF" }}>إعدادات تطبيق المندوب (جيبلي مندوب)</strong>
              <span style={{ padding: "2px 9px", borderRadius: "999px", background: "rgba(16, 185, 129, 0.22)", border: "1px solid rgba(16, 185, 129, 0.5)", color: "#6EE7B7", fontSize: "11px", fontWeight: 800 }}>
                مرتبط حياً بالتطبيق
              </span>
            </div>
            {updatedAt && (
              <div style={{ fontSize: "11.5px", color: "#CBD5E1", marginTop: "2px" }}>
                آخر تحديث: {new Date(updatedAt).toLocaleString("ar-IQ")}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="header-contrast-btn"
            aria-label="تحديث إعدادات تطبيق المندوب"
            style={{
              minHeight: "44px",
              padding: "0 14px",
              borderRadius: "12px",
              background: "#FFFFFF",
              color: "#0D1B3E",
              border: "1.5px solid #E2E8F0",
              fontWeight: 800,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
            onClick={() => void loadConfig()}
            disabled={loading}
          >
            <RefreshCw size={15} color="#0D1B3E" />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            className="btn btn-yellow"
            style={{ minHeight: "44px", padding: "0 16px", fontWeight: 900 }}
            disabled={saving || !cfg}
            onClick={() => void handleSave()}
          >
            <Save size={15} />
            {saving ? "جارٍ الحفظ..." : "حفظ ونشر للتطبيق"}
          </button>
        </div>
      </header>

      {/* Responsive Workspace Grid */}
      <div
        className="capp-workspace-grid"
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "1440px",
          margin: "0 auto",
          padding: "20px 18px 40px",
          display: "grid",
          gridTemplateColumns: "290px minmax(0, 1fr)",
          gap: "20px",
          alignItems: "start",
        }}
      >
        {/* Sections Navigation Rail */}
        <aside
          className="capp-sections-rail"
          style={{
            position: "sticky",
            top: "82px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "16px",
            padding: "12px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <input
            type="search"
            className="form-control"
            placeholder="ابحث في أقسام إعدادات المندوب..."
            aria-label="ابحث في أقسام إعدادات المندوب"
            value={sectionSearch}
            onChange={(e) => setSectionSearch(e.target.value)}
            style={{ fontSize: "12.5px", padding: "8px 11px" }}
          />
          <div className="capp-sections-list" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {filteredSections.map((sec) => {
              const Icon = sec.icon;
              const selected = sec.key === activeSection;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "12px",
                    border: `1px solid ${selected ? "#FFC700" : "transparent"}`,
                    background: selected ? "rgba(255, 199, 0, 0.14)" : "transparent",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "right",
                  }}
                >
                  <Icon size={17} color={selected ? "#FFC700" : "var(--text-secondary)"} style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "13px", fontWeight: selected ? 800 : 700 }}>{sec.title}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {sec.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <main style={{ display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 }}>
          <div
            style={{
              background: "linear-gradient(135deg, #0D1B3E 0%, #172B5E 100%)",
              borderRadius: "16px",
              padding: "16px 20px",
              color: "#FFFFFF",
              border: "1px solid rgba(255, 199, 0, 0.35)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <ActiveIcon size={22} color="#FFC700" />
              <div>
                <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>{activeMeta.title}</h2>
                <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "#CBD5E1" }}>{activeMeta.desc}</p>
              </div>
            </div>
            <span style={{ fontSize: "12px", color: "#FFC700", background: "rgba(255, 199, 0, 0.14)", border: "1px solid rgba(255, 199, 0, 0.35)", padding: "5px 12px", borderRadius: "999px", fontWeight: 800 }}>
              مزامنة فورية مع تطبيق جيبلي مندوب
            </span>
          </div>

          {loading ? (
            <div className="panel-card" style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
              جارٍ تحميل إعدادات تطبيق المندوب من الخادم...
            </div>
          ) : error || !cfg ? (
            <div className="panel-card" style={{ padding: "28px", textAlign: "center" }} role="alert">
              <div style={{ color: "#EF4444", fontWeight: 800, marginBottom: "10px" }}>{error || "تعذر التحميل"}</div>
              <button type="button" className="btn btn-yellow" onClick={() => void loadConfig()}>إعادة المحاولة</button>
            </div>
          ) : (
            <section className="panel-card" style={{ gap: "16px" }}>
              {activeSection === "account_verification" && (
                <div className="settings-toggle-grid">
                  {(
                    [
                      ["allow_self_registration", "السماح بتسجيل المندوبين الجدد من التطبيق"],
                      ["require_phone_otp", "إلزام التحقق برمز الهاتف (OTP) عند التسجيل"],
                      ["require_national_id", "إلزام رفع البطاقة الوطنية الموحدة"],
                      ["require_residence_card", "إلزام رفع بطاقة السكن"],
                      ["require_vehicle_license", "إلزام رفع إجازة السوق وسنوية المركبة"],
                      ["require_live_selfie", "إلزام صورة شخصية حية للتحقق (Selfie)"],
                      ["auto_suspend_on_expired_docs", "تعليق الحساب تلقائياً عند انتهاء صلاحية المستمسكات"],
                    ] as Array<[keyof RiderAppConfig["account_verification"], string]>
                  ).map(([k, lbl]) => (
                    <label key={k} className={`settings-toggle-card ${cfg.account_verification[k] ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>{lbl}</span>
                      {renderSwitchControl(Boolean(cfg.account_verification[k]), (val) =>
                        updateSec("account_verification", { [k]: val })
                      )}
                    </label>
                  ))}
                </div>
              )}

              {activeSection === "availability_zones" && (
                <>
                  <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(255,199,0,0.1)", border: "1px solid rgba(255,199,0,0.35)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "13px", fontWeight: 700 }}>
                      الزونات وأجور التوصيل تُدار من مصدر الحقيقة الوحيد (صفحة الزونات والتسعير) دون تكرار.
                    </span>
                    {onOpenZones && (
                      <button type="button" className="btn btn-yellow" style={{ padding: "6px 12px", fontSize: "12px" }} onClick={onOpenZones}>
                        <ExternalLink size={14} /> فتح الزونات والتسعير
                      </button>
                    )}
                  </div>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>إيقاف الاتصال التلقائي بعد الخمول (دقيقة)</label>
                      <input
                        type="number"
                        min={5}
                        max={480}
                        className="form-control"
                        value={cfg.availability_zones.max_idle_offline_minutes}
                        onChange={(e) => updateSec("availability_zones", { max_idle_offline_minutes: Number(e.target.value || 45) })}
                      />
                    </div>
                  </div>
                  <div className="settings-toggle-grid">
                    <label className={`settings-toggle-card ${cfg.availability_zones.allow_self_online_toggle ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>السماح للمندوب بتبديل حالة (متصل / غير متصل)</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.availability_zones.allow_self_online_toggle}
                        onChange={(e) => updateSec("availability_zones", { allow_self_online_toggle: e.target.checked })}
                      />
                    </label>
                    <label className={`settings-toggle-card ${cfg.availability_zones.enforce_assigned_zones ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تقييد العروض بالزونات المخصصة للمندوب فقط</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.availability_zones.enforce_assigned_zones}
                        onChange={(e) => updateSec("availability_zones", { enforce_assigned_zones: e.target.checked })}
                      />
                    </label>
                  </div>
                </>
              )}

              {activeSection === "offers_timeouts" && (
                <>
                  <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(255,199,0,0.1)", border: "1px solid rgba(255,199,0,0.35)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700 }}>
                      مصدر الحقيقة للقواعد التشغيلية المشتركة (مهلة قبول العرض ونصف قطر التوزيع) هو «الإعدادات العامة». القيم أدناه للعرض المرجعي مع إمكانية ضبط خصائص تطبيق المندوب الخاصة.
                    </span>
                    {onOpenGeneralSettings && (
                      <button type="button" className="btn btn-yellow" style={{ padding: "6px 12px", fontSize: "12px", minHeight: "36px" }} onClick={onOpenGeneralSettings}>
                        <ExternalLink size={14} /> عدّل في المصدر (الإعدادات العامة)
                      </button>
                    )}
                  </div>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>مهلة قبول العرض (قراءة من المصدر — ثانية)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        className="form-control"
                        style={{ opacity: 0.82, cursor: "not-allowed" }}
                        value={cfg.offers_timeouts.offer_accept_timeout_sec}
                      />
                    </div>
                    <div className="settings-field">
                      <label>نصف قطر إرسال العروض (قراءة من المصدر — كم)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        className="form-control"
                        style={{ opacity: 0.82, cursor: "not-allowed" }}
                        value={cfg.offers_timeouts.offer_radius_km}
                      />
                    </div>
                    <div className="settings-field">
                      <label>الحد الأقصى للطلبات المتزامنة للمندوب</label>
                      <input
                        type="number"
                        dir="ltr"
                        min={1}
                        max={15}
                        className="form-control"
                        value={cfg.offers_timeouts.max_concurrent_orders}
                        onChange={(e) => updateSec("offers_timeouts", { max_concurrent_orders: Number(e.target.value || 3) })}
                      />
                    </div>
                    <div className="settings-field">
                      <label>فاصل إعادة العرض (ثانية)</label>
                      <input
                        type="number"
                        dir="ltr"
                        min={5}
                        max={300}
                        className="form-control"
                        value={cfg.offers_timeouts.reoffer_cooldown_sec}
                        onChange={(e) => updateSec("offers_timeouts", { reoffer_cooldown_sec: Number(e.target.value || 20) })}
                      />
                    </div>
                  </div>
                  <label className={`settings-toggle-card ${cfg.offers_timeouts.auto_dispatch_enabled ? "is-on" : ""}`}>
                    <span style={{ fontSize: "13px", fontWeight: 700 }}>تفعيل التوزيع التلقائي للطلبات على أقرب مندوب متاح</span>
                    {renderSwitchControl(cfg.offers_timeouts.auto_dispatch_enabled, (val) =>
                      updateSec("offers_timeouts", { auto_dispatch_enabled: val })
                    )}
                  </label>
                </>
              )}

              {activeSection === "navigation_location" && (
                <>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>فاصل تحديث الموقع الخلفي (ثانية)</label>
                      <input
                        type="number"
                        min={3}
                        max={120}
                        className="form-control"
                        value={cfg.navigation_location.bg_location_interval_sec}
                        onChange={(e) => updateSec("navigation_location", { bg_location_interval_sec: Number(e.target.value || 10) })}
                      />
                    </div>
                    <div className="settings-field">
                      <label>أدنى دقة GPS مطلوبة (متر)</label>
                      <input
                        type="number"
                        min={5}
                        max={500}
                        className="form-control"
                        value={cfg.navigation_location.min_gps_accuracy_meters}
                        onChange={(e) => updateSec("navigation_location", { min_gps_accuracy_meters: Number(e.target.value || 50) })}
                      />
                    </div>
                    <div className="settings-field">
                      <label>مزود التوجيه والملاحة</label>
                      <select
                        className="form-control"
                        value={cfg.navigation_location.routing_provider}
                        onChange={(e) => updateSec("navigation_location", { routing_provider: e.target.value as "leaflet_osrm" | "google" })}
                      >
                        <option value="leaflet_osrm">خرائط Leaflet + OSRM (افتراضي)</option>
                        <option value="google">Google Navigation / Maps</option>
                      </select>
                    </div>
                  </div>
                  <div className="settings-toggle-grid">
                    <label className={`settings-toggle-card ${cfg.navigation_location.show_battery_optimization_guide ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>إظهار إرشادات استثناء البطارية في Android</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.navigation_location.show_battery_optimization_guide}
                        onChange={(e) => updateSec("navigation_location", { show_battery_optimization_guide: e.target.checked })}
                      />
                    </label>
                    <label className={`settings-toggle-card ${cfg.navigation_location.require_always_location_permission ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>طلب إذن الموقع الدائم أثناء العمل</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.navigation_location.require_always_location_permission}
                        onChange={(e) => updateSec("navigation_location", { require_always_location_permission: e.target.checked })}
                      />
                    </label>
                  </div>
                </>
              )}

              {activeSection === "proof_of_delivery" && (
                <div className="settings-toggle-grid">
                  {(
                    [
                      ["require_photo", "إلزام التقاط صورة إثبات التسليم"],
                      ["require_pin", "إلزام إدخال رمز تسليم (PIN) من العميل"],
                      ["require_otp", "إلزام رمز تحقق لمرة واحدة (OTP) عند التسليم"],
                      ["allow_delivery_notes", "السماح بإضافة ملاحظة تسليم نصية"],
                      ["require_cod_amount_confirmation", "تأكيد استلام مبلغ الدفع عند الاستلام (COD) قبل الإغلاق"],
                    ] as Array<[keyof RiderAppConfig["proof_of_delivery"], string]>
                  ).map(([k, lbl]) => (
                    <label key={k} className={`settings-toggle-card ${cfg.proof_of_delivery[k] ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>{lbl}</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={Boolean(cfg.proof_of_delivery[k])}
                        onChange={(e) => updateSec("proof_of_delivery", { [k]: e.target.checked })}
                      />
                    </label>
                  ))}
                </div>
              )}

              {activeSection === "cash_settlement" && (
                <>
                  <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(255,199,0,0.1)", border: "1px solid rgba(255,199,0,0.35)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "12.5px", fontWeight: 700 }}>
                      سقف الذمة النقدية الموحد للمندوبين (rider_cash_limit_iqd) يُدار من مصدر الحقيقة الوحيد في «الإعدادات العامة ← المالية والتسويات» لمنع التضارب.
                    </span>
                    {onOpenGeneralSettings && (
                      <button type="button" className="btn btn-yellow" style={{ padding: "6px 12px", fontSize: "12px", minHeight: "36px" }} onClick={onOpenGeneralSettings}>
                        <ExternalLink size={14} /> عدّل في المصدر (الإعدادات العامة)
                      </button>
                    )}
                  </div>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>سقف الذمة النقدية الموحد للمندوب (قراءة فقط — د.ع)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        className="form-control"
                        style={{ opacity: 0.82, cursor: "not-allowed" }}
                        value={cfg.cash_settlement.rider_cash_limit_iqd}
                      />
                    </div>
                    <div className="settings-field">
                      <label>دورة التسوية المالية</label>
                      <select
                        className="form-control"
                        style={{ height: "42px", padding: "6px 12px" }}
                        value={cfg.cash_settlement.settlement_cycle}
                        onChange={(e) => updateSec("cash_settlement", { settlement_cycle: e.target.value as "DAILY" | "WEEKLY" | "MONTHLY" })}
                      >
                        <option value="DAILY">يومي</option>
                        <option value="WEEKLY">أسبوعي</option>
                        <option value="MONTHLY">شهري</option>
                      </select>
                    </div>
                    <div className="settings-field">
                      <label>نسبة التنبيه قبل السقف (%)</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        className="form-control"
                        value={cfg.cash_settlement.warning_threshold_percent}
                        onChange={(e) => updateSec("cash_settlement", { warning_threshold_percent: Number(e.target.value || 80) })}
                      />
                    </div>
                  </div>
                  <label className={`settings-toggle-card ${cfg.cash_settlement.auto_block_on_cash_limit ? "is-on" : ""}`}>
                    <span style={{ fontSize: "13px", fontWeight: 700 }}>إيقاف استقبال عروض جديدة تلقائياً عند بلوغ سقف الذمة النقدية</span>
                    <input
                      type="checkbox"
                      className="settings-switch"
                      checked={cfg.cash_settlement.auto_block_on_cash_limit}
                      onChange={(e) => updateSec("cash_settlement", { auto_block_on_cash_limit: e.target.checked })}
                    />
                  </label>
                </>
              )}

              {activeSection === "notifications" && (
                <>
                  <div className="settings-toggle-grid">
                    <label className={`settings-toggle-card ${cfg.notifications.push_enabled ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تفعيل إشعارات تطبيق المندوب</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.notifications.push_enabled}
                        onChange={(e) => updateSec("notifications", { push_enabled: e.target.checked })}
                      />
                    </label>
                    <label className={`settings-toggle-card ${cfg.notifications.sound_alert_on_new_offer ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تنبيه صوتي عند وصول عرض توصيل جديد</span>
                      <input
                        type="checkbox"
                        className="settings-switch"
                        checked={cfg.notifications.sound_alert_on_new_offer}
                        onChange={(e) => updateSec("notifications", { sound_alert_on_new_offer: e.target.checked })}
                      />
                    </label>
                  </div>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>عنوان إشعار عرض جديد</label>
                      <input className="form-control" value={cfg.notifications.new_offer_title_ar} onChange={(e) => updateSec("notifications", { new_offer_title_ar: e.target.value })} />
                    </div>
                    <div className="settings-field">
                      <label>عنوان إشعار جاهزية الطلب</label>
                      <input className="form-control" value={cfg.notifications.order_ready_title_ar} onChange={(e) => updateSec("notifications", { order_ready_title_ar: e.target.value })} />
                    </div>
                    <div className="settings-field settings-field-wide">
                      <label>عنوان إشعار اعتماد التسوية المالية</label>
                      <input className="form-control" value={cfg.notifications.settlement_approved_title_ar} onChange={(e) => updateSec("notifications", { settlement_approved_title_ar: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {activeSection === "support_safety" && (
                <>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>رقم طوارئ المندوبين</label>
                      <input className="form-control" dir="ltr" value={cfg.support_safety.emergency_phone} onChange={(e) => updateSec("support_safety", { emergency_phone: e.target.value })} placeholder="+9647XXXXXXXXX" />
                    </div>
                    <div className="settings-field">
                      <label>واتساب دعم المندوبين</label>
                      <input className="form-control" dir="ltr" value={cfg.support_safety.support_whatsapp} onChange={(e) => updateSec("support_safety", { support_whatsapp: e.target.value })} />
                    </div>
                    <div className="settings-field settings-field-wide">
                      <label>رسالة السلامة للمندوبين</label>
                      <textarea className="form-control" rows={2} value={cfg.support_safety.safety_note_ar} onChange={(e) => updateSec("support_safety", { safety_note_ar: e.target.value })} />
                    </div>
                  </div>
                  <div className="settings-toggle-grid">
                    <label className={`settings-toggle-card ${cfg.support_safety.enable_live_location_share ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تفعيل مشاركة الموقع الحي مع العمليات عند الطوارئ</span>
                      <input type="checkbox" className="settings-switch" checked={cfg.support_safety.enable_live_location_share} onChange={(e) => updateSec("support_safety", { enable_live_location_share: e.target.checked })} />
                    </label>
                    <label className={`settings-toggle-card ${cfg.support_safety.enable_incident_reporting ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تفعيل زر الإبلاغ السريع عن حادث أو مشكلة</span>
                      <input type="checkbox" className="settings-switch" checked={cfg.support_safety.enable_incident_reporting} onChange={(e) => updateSec("support_safety", { enable_incident_reporting: e.target.checked })} />
                    </label>
                  </div>
                </>
              )}

              {activeSection === "version_maintenance" && (
                <>
                  <div className="settings-form-grid">
                    <div className="settings-field">
                      <label>أقل إصدار Android مسموح</label>
                      <input className="form-control" dir="ltr" value={cfg.version_maintenance.min_android_version} onChange={(e) => updateSec("version_maintenance", { min_android_version: e.target.value })} />
                    </div>
                    <div className="settings-field">
                      <label>أحدث إصدار Android</label>
                      <input className="form-control" dir="ltr" value={cfg.version_maintenance.latest_android_version} onChange={(e) => updateSec("version_maintenance", { latest_android_version: e.target.value })} />
                    </div>
                    <div className="settings-field">
                      <label>أقل إصدار iOS مسموح</label>
                      <input className="form-control" dir="ltr" value={cfg.version_maintenance.min_ios_version} onChange={(e) => updateSec("version_maintenance", { min_ios_version: e.target.value })} />
                    </div>
                    <div className="settings-field">
                      <label>أحدث إصدار iOS</label>
                      <input className="form-control" dir="ltr" value={cfg.version_maintenance.latest_ios_version} onChange={(e) => updateSec("version_maintenance", { latest_ios_version: e.target.value })} />
                    </div>
                    <div className="settings-field settings-field-wide">
                      <label>رسالة التحديث الإجباري</label>
                      <input className="form-control" value={cfg.version_maintenance.force_update_message_ar} onChange={(e) => updateSec("version_maintenance", { force_update_message_ar: e.target.value })} />
                    </div>
                    <div className="settings-field settings-field-wide">
                      <label>رسالة صيانة تطبيق المندوب</label>
                      <input className="form-control" value={cfg.version_maintenance.maintenance_message_ar} onChange={(e) => updateSec("version_maintenance", { maintenance_message_ar: e.target.value })} />
                    </div>
                  </div>
                  <div className="settings-toggle-grid">
                    <label className={`settings-toggle-card ${cfg.version_maintenance.force_update ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>تفعيل التحديث الإجباري للإصدارات الأقدم</span>
                      <input type="checkbox" className="settings-switch" checked={cfg.version_maintenance.force_update} onChange={(e) => updateSec("version_maintenance", { force_update: e.target.checked })} />
                    </label>
                    <label className={`settings-toggle-card ${cfg.version_maintenance.maintenance_mode ? "is-on" : ""}`}>
                      <span style={{ fontSize: "13px", fontWeight: 700 }}>إيقاف تطبيق المندوب مؤقتاً (وضع الصيانة)</span>
                      <input type="checkbox" className="settings-switch" checked={cfg.version_maintenance.maintenance_mode} onChange={(e) => updateSec("version_maintenance", { maintenance_mode: e.target.checked })} />
                    </label>
                  </div>
                </>
              )}

              {activeSection === "audit" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13.5px", lineHeight: 1.75, color: "var(--text-secondary)" }}>
                  <div style={{ padding: "12px 14px", borderRadius: "12px", background: "var(--bg-card-elevated)", border: "1px solid var(--border-subtle)" }}>
                    <strong style={{ color: "var(--text-primary)" }}>القابل للتعديل من لوحة الإدارة:</strong> المهل التشغيلية، أنصاف الأقطار، حدود النقد، قوالب إشعارات المندوب، خيارات إثبات التسليم، والحد الأدنى للإصدار — وتصل فوراً لتطبيق المندوب دون إعادة بناء.
                  </div>
                  <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
                    <strong style={{ color: "#10B981" }}>الثابت والمحمي في الخادم فقط:</strong> مفاتيح الأسرار، توقيعات الدفع، التحقق من رموز OTP/PIN، صحة الإحداثيات، وإنفاذ الصلاحيات. كل تعديل هنا يُسجل إلزامياً في سجل التدقيق تحت إجراء <code>RIDER_APP_CONFIG_UPDATED</code>.
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
