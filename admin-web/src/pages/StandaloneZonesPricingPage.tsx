import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Calculator,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  Moon,
  Pencil,
  Pentagon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Wand2,
} from "lucide-react";

import { api } from "../api/client";
import { JeebliLogo } from "../components/JeebliLogo";
import { PortalMapControls, type PortalMapPlace } from "../components/PortalMapControls";
import { ZoneCircleMap } from "../components/ZoneCircleMap";
import type {
  DeliveryPricingConfig,
  DispatchZoneRecord,
  RiderRecord,
} from "../types/api";

interface StandaloneZonesPricingPageProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onBack: () => void;
}

const DEFAULT_PRICING: DeliveryPricingConfig = {
  enabled: true,
  base_distance_km: 2,
  base_fee_iqd: 2000,
  per_km_fee_iqd: 500,
  road_factor: 1.3,
  round_step_iqd: 250,
  min_fee_iqd: 2000,
  max_fee_iqd: 8000,
  max_delivery_distance_km: 12,
  rider_payout_percent: 100,
  surge_enabled: false,
  surge_extra_iqd: 500,
};

const fmtIqd = (n: number) => `${Number(n || 0).toLocaleString("en-US")} د.ع`;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/** Generate an 8-vertex editable polygon around (lat, lng) with radiusKm so existing circles can be reshaped immediately. */
function circleToEditablePolygon(lat: number, lng: number, radiusKm: number, sides = 8): Array<[number, number]> {
  const r = Math.max(0.3, Math.min(50, radiusKm || 1.5));
  const degLat = r / 111.32;
  const degLng = r / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides - Math.PI / 2;
    pts.push([
      +(lat + degLat * Math.sin(angle)).toFixed(6),
      +(lng + degLng * Math.cos(angle)).toFixed(6),
    ]);
  }
  return pts;
}

/** Approximate geographic area of a polygon in km² using equirectangular projection + Shoelace formula. */
function polygonAreaKm2(pts: Array<[number, number]>): number {
  if (pts.length < 3) return 0;
  const meanLat = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const kx = 111.32 * Math.cos((meanLat * Math.PI) / 180);
  const ky = 111.32;
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const x1 = pts[i][1] * kx;
    const y1 = pts[i][0] * ky;
    const x2 = pts[j][1] * kx;
    const y2 = pts[j][0] * ky;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

export function StandaloneZonesPricingPage({
  theme,
  onToggleTheme,
  lang,
  onBack,
}: StandaloneZonesPricingPageProps) {
  const isAr = lang === "ar";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const [pricing, setPricing] = useState<DeliveryPricingConfig>(DEFAULT_PRICING);
  const [zones, setZones] = useState<DispatchZoneRecord[]>([]);
  const [riders, setRiders] = useState<RiderRecord[]>([]);

  // Active zone draft / editor state
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [zoneName, setZoneName] = useState("");
  const [zoneCity, setZoneCity] = useState("بغداد");
  const [zoneShape, setZoneShape] = useState<"polygon" | "circle">("polygon");
  const [zonePolygon, setZonePolygon] = useState<Array<[number, number]>>([]);
  const [zoneRadiusKm, setZoneRadiusKm] = useState<number>(1.5);
  const [zoneLat, setZoneLat] = useState<number>(33.3152);
  const [zoneLng, setZoneLng] = useState<number>(44.3661);
  const [mapCenterTarget, setMapCenterTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  // Live delivery fee simulator
  const [simStraightKm, setSimStraightKm] = useState<number>(3.0);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [pz, ridersList] = await Promise.all([
        api.getDeliveryPricingAndZones(),
        api.getAdminRiders().catch(() => [] as RiderRecord[]),
      ]);
      setPricing(pz.pricing);
      setZones(pz.zones);
      setRiders(Array.isArray(ridersList) ? ridersList : []);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحميل بيانات الزونات وأجور التوصيل.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function persistAll(nextPricing: DeliveryPricingConfig, nextZones: DispatchZoneRecord[], msg?: string) {
    setSaving(true);
    try {
      const saved = await api.saveDeliveryPricingAndZones({
        pricing: nextPricing,
        zones: nextZones,
      });
      setPricing(saved.pricing);
      setZones(saved.zones);
      showToast("success", msg || "تم حفظ إعدادات الزونات وأجور التوصيل بنجاح.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSaving(false);
    }
  }

  function resetDraft() {
    setEditingZoneId(null);
    setZoneName("");
    setZoneCity("بغداد");
    setZoneShape("polygon");
    setZonePolygon([]);
    setZoneRadiusKm(1.5);
  }

  function startEditZone(z: DispatchZoneRecord) {
    const isPoly = z.shape === "polygon" && Array.isArray(z.polygon) && z.polygon.length >= 3;
    setEditingZoneId(z.id);
    setZoneName(z.name_ar);
    setZoneCity(z.city_name || "بغداد");
    setZoneShape(isPoly ? "polygon" : "circle");
    setZonePolygon(isPoly && z.polygon ? z.polygon.map((p) => [p[0], p[1]] as [number, number]) : []);
    setZoneRadiusKm(Number(z.radius_km || 1.8));
    setZoneLat(Number(z.center_lat));
    setZoneLng(Number(z.center_lng));
    const zoom = z.radius_km >= 40 ? 9 : z.radius_km >= 15 ? 11 : z.radius_km >= 6 ? 12 : 14;
    setMapCenterTarget({ lat: z.center_lat, lng: z.center_lng, zoom });
  }

  function handleSaveZoneForm(e: React.FormEvent) {
    e.preventDefault();
    const name = zoneName.trim();
    if (!name) {
      showToast("error", "يرجى إدخال اسم الزون أولاً.");
      return;
    }

    if (zoneShape === "polygon" && zonePolygon.length < 3) {
      showToast("error", "يرجى تحديد 3 نقاط على الأقل على الخريطة لرسم حدود المضلّع.");
      return;
    }

    let finalLat = +zoneLat.toFixed(6);
    let finalLng = +zoneLng.toFixed(6);
    let safeRadius = Math.max(0.2, Math.min(500, Number(zoneRadiusKm) || 1.5));

    if (zoneShape === "polygon" && zonePolygon.length >= 3) {
      finalLat = +(zonePolygon.reduce((s, p) => s + p[0], 0) / zonePolygon.length).toFixed(6);
      finalLng = +(zonePolygon.reduce((s, p) => s + p[1], 0) / zonePolygon.length).toFixed(6);
      const maxD = Math.max(...zonePolygon.map((p) => haversineKm(finalLat, finalLng, p[0], p[1])));
      safeRadius = Math.max(0.2, Math.min(500, +maxD.toFixed(2)));
    }

    const shapePayload = {
      shape: zoneShape,
      polygon: zoneShape === "polygon" ? zonePolygon : [],
      center_lat: finalLat,
      center_lng: finalLng,
      radius_km: safeRadius,
    };

    let nextZones: DispatchZoneRecord[];
    if (editingZoneId) {
      nextZones = zones.map((z) =>
        z.id === editingZoneId
          ? {
              ...z,
              name_ar: name,
              city_name: zoneCity.trim() || "بغداد",
              ...shapePayload,
            }
          : z
      );
      setZones(nextZones);
      resetDraft();
      void persistAll(
        pricing,
        nextZones,
        zoneShape === "polygon"
          ? `تم حفظ حدود مضلّع «${name}» (${zonePolygon.length} نقاط) بدقة الشوارع.`
          : `تم تحديث زون «${name}» (نصف قطر ${safeRadius} كم) بنجاح.`
      );
    } else {
      const created: DispatchZoneRecord = {
        id: `zone-${Date.now()}`,
        name_ar: name,
        city_name: zoneCity.trim() || "بغداد",
        ...shapePayload,
        is_active: true,
      };
      nextZones = [...zones, created];
      setZones(nextZones);
      resetDraft();
      void persistAll(
        pricing,
        nextZones,
        zoneShape === "polygon"
          ? `تمت إضافة مضلّع «${name}» (${zonePolygon.length} نقاط) على الخريطة بنجاح.`
          : `تمت إضافة زون «${name}» على الخريطة بنجاح.`
      );
    }
  }

  function handleToggleZone(id: string) {
    const next = zones.map((z) => (z.id === id ? { ...z, is_active: !z.is_active } : z));
    setZones(next);
    void persistAll(pricing, next, "تم تحديث حالة الزون.");
  }

  function handleDeleteZone(z: DispatchZoneRecord) {
    if (!window.confirm(`هل أنت متأكد من حذف زون "${z.name_ar}"؟`)) return;
    const next = zones.filter((item) => item.id !== z.id);
    if (editingZoneId === z.id) resetDraft();
    setZones(next);
    void persistAll(pricing, next, `تم حذف زون «${z.name_ar}».`);
  }

  // Riders count per zone
  const ridersCountByZone = useMemo(() => {
    const map = new Map<string, number>();
    for (const z of zones) {
      const target = z.name_ar.trim().toLowerCase();
      const cnt = riders.filter((r) =>
        (r.working_areas || []).some((a) => String(a).trim().toLowerCase() === target)
      ).length;
      map.set(z.id, cnt);
    }
    return map;
  }, [zones, riders]);

  // Live preview calculation
  const preview = useMemo(() => {
    const roadKm = +(simStraightKm * (pricing.road_factor || 1.3)).toFixed(2);
    const withinRange = roadKm <= (pricing.max_delivery_distance_km || 12);
    const extraKm = Math.max(0, +(roadKm - (pricing.base_distance_km || 0)).toFixed(2));
    const extraFee = Math.round(extraKm * (pricing.per_km_fee_iqd || 0));
    const surge = pricing.surge_enabled ? Number(pricing.surge_extra_iqd || 0) : 0;
    const rawTotal = Number(pricing.base_fee_iqd || 0) + extraFee + surge;
    const step = Math.max(50, Number(pricing.round_step_iqd || 250));
    const rounded = Math.round(rawTotal / step) * step;
    const finalFee = Math.max(
      Number(pricing.min_fee_iqd || 0),
      Math.min(Number(pricing.max_fee_iqd || 100000), rounded)
    );
    const riderPayout = Math.round((finalFee * Number(pricing.rider_payout_percent ?? 100)) / 100);
    const platformShare = Math.max(0, finalFee - riderPayout);
    return { roadKm, withinRange, finalFee, riderPayout, platformShare };
  }, [pricing, simStraightKm]);

  const activeZonesCount = zones.filter((z) => z.is_active).length;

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
          zIndex: 600,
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
              padding: "8px 14px",
              borderRadius: "10px",
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-card)",
              color: "var(--text-primary)",
              fontWeight: 700,
              fontSize: "13px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {isAr ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
            <span>{isAr ? "العودة للوحة الإدارة" : "Back to Dashboard"}</span>
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <JeebliLogo variant={theme === "dark" ? "dark" : "light"} size="sm" />
            <div>
              <div style={{ fontSize: "15.5px", fontWeight: 900, display: "flex", alignItems: "center", gap: "6px" }}>
                <Circle size={15} color="#FFC700" fill="rgba(255,199,0,0.28)" />
                <span>الزونات وأجور التوصيل</span>
              </div>
              <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                تحديد دوائر مناطق التغطية للمندوبين وحساب أجور التوصيل حسب المسافة
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span className="status-badge badge-amber" style={{ fontSize: "12px", padding: "5px 10px" }}>
            <Circle size={12} fill="#FFC700" /> {activeZonesCount} / {zones.length} زون نشط
          </span>
          <span className="status-badge badge-green" style={{ fontSize: "12px", padding: "5px 10px" }}>
            <Bike size={13} /> {riders.length} مندوب
          </span>
          <button
            type="button"
            className="btn btn-yellow"
            disabled={saving}
            onClick={() => void persistAll(pricing, zones)}
            style={{ padding: "8px 15px", fontWeight: 900 }}
          >
            <Save size={15} />
            <span>{saving ? "جارٍ الحفظ..." : "حفظ الكل"}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void loadAll()}
            title="تحديث البيانات"
          >
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            title={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ padding: "20px 24px 36px", display: "flex", flexDirection: "column", gap: "20px", maxWidth: "1480px", width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {toast && (
          <div className={`toast-banner ${toast.kind}`} style={{ margin: 0 }}>
            {toast.text}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px", color: "var(--text-secondary)", fontWeight: 700 }}>
            جارٍ تحميل خريطة الزونات وإعدادات أجور التوصيل...
          </div>
        ) : (
          <>
            {/* ==================== SECTION 1: INTERACTIVE CIRCLE ZONES MAP ==================== */}
            <section className="panel-card" style={{ padding: "20px", gap: "16px" }}>
              {/* Advanced Dynamic Search Bar + GPS Locator */}
              <PortalMapControls
                placeholder="ابحث عن أي منطقة أو حي أو محافظة في العراق (مثلاً: السيدية، المنصور، حي الجامعة، البنوك، الفلوجة...)"
                onSelectPlace={(pl: PortalMapPlace) => {
                  setZoneLat(pl.lat);
                  setZoneLng(pl.lng);
                  if (!editingZoneId && !zoneName.trim()) {
                    setZoneName(pl.title);
                  }
                  setMapCenterTarget({ lat: pl.lat, lng: pl.lng, zoom: Math.max(12, pl.zoom - 1) });
                }}
                onLocateUser={({ lat, lng }) => {
                  setZoneLat(lat);
                  setZoneLng(lng);
                  setMapCenterTarget({ lat, lng, zoom: 14 });
                  showToast("success", "تم تحديد موقعك الحالي كمركز لدائرة الزون.");
                }}
                onLocateError={(msg) => showToast("error", msg)}
              />

              {/* Split Layout: Zone Circle Form + Live Scaled Circle Map */}
              <div style={{ display: "grid", gridTemplateColumns: "minmax(310px, 370px) 1fr", gap: "18px", alignItems: "start" }}>
                {/* Zone Circle Controls Card */}
                <form
                  onSubmit={handleSaveZoneForm}
                  style={{
                    padding: "16px",
                    borderRadius: "16px",
                    background: "var(--bg-soft, #F8FAFC)",
                    border: editingZoneId ? "2px solid #FFC700" : "1px solid var(--border, #E2E8F0)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14.5px", fontWeight: 900 }}>
                      {zoneShape === "polygon" ? (
                        <Pentagon size={16} color="#FFC700" fill="rgba(255,199,0,0.3)" />
                      ) : (
                        <Circle size={16} color="#FFC700" fill="rgba(255,199,0,0.3)" />
                      )}
                      <span>{editingZoneId ? "تعديل حدود الزون المحدد" : "رسم وإضافة زون جديد على الخريطة"}</span>
                    </div>
                    {editingZoneId && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "3px 9px", fontSize: "11px" }}
                        onClick={resetDraft}
                      >
                        زون جديد
                      </button>
                    )}
                  </div>

                  {/* Shape Mode Segmented Selector: Freehand Polygon vs Circle */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "6px",
                      padding: "4px",
                      borderRadius: "12px",
                      background: "var(--bg-surface, #FFFFFF)",
                      border: "1px solid var(--border, #E2E8F0)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setZoneShape("polygon")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "8px 10px",
                        borderRadius: "9px",
                        border: "none",
                        background: zoneShape === "polygon" ? "#0A2351" : "transparent",
                        color: zoneShape === "polygon" ? "#FFC700" : "var(--text-secondary)",
                        fontSize: "12px",
                        fontWeight: 900,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      <Pentagon size={14} />
                      <span>مضلّع (حدود شوارع)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoneShape("circle")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "8px 10px",
                        borderRadius: "9px",
                        border: "none",
                        background: zoneShape === "circle" ? "#0A2351" : "transparent",
                        color: zoneShape === "circle" ? "#FFC700" : "var(--text-secondary)",
                        fontSize: "12px",
                        fontWeight: 900,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      <Circle size={14} />
                      <span>دائرة (نصف قطر)</span>
                    </button>
                  </div>

                  <div className="form-field">
                    <label className="form-label">اسم الزون / المنطقة *</label>
                    <input
                      className="form-control"
                      placeholder="مثلاً: السيدية، المنصور، حي الجامعة..."
                      value={zoneName}
                      onChange={(e) => setZoneName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="form-label">المحافظة / المدينة</label>
                    <input
                      className="form-control"
                      placeholder="بغداد"
                      value={zoneCity}
                      onChange={(e) => setZoneCity(e.target.value)}
                    />
                  </div>

                  {/* Polygon Drawing Controls OR Dynamic Circle Radius Control */}
                  {zoneShape === "polygon" ? (
                    <div
                      style={{
                        padding: "12px",
                        borderRadius: "13px",
                        background: "var(--bg-surface, #FFFFFF)",
                        border: "1px solid var(--border, #E2E8F0)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <label className="form-label" style={{ margin: 0, fontWeight: 900 }}>
                          نقاط حدود المضلّع (Polygon)
                        </label>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            background: zonePolygon.length >= 3 ? "#0A2351" : "rgba(245, 158, 11, 0.16)",
                            color: zonePolygon.length >= 3 ? "#FFC700" : "#B45309",
                            fontSize: "11.5px",
                            fontWeight: 900,
                          }}
                        >
                          {zonePolygon.length} نقطة {zonePolygon.length >= 3 ? `· ${polygonAreaKm2(zonePolygon).toFixed(2)} كم²` : "(الحد الأدنى 3)"}
                        </span>
                      </div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={() => {
                            const oct = circleToEditablePolygon(zoneLat, zoneLng, zoneRadiusKm || 1.4, 8);
                            setZonePolygon(oct);
                            setMapCenterTarget({ lat: zoneLat, lng: zoneLng, zoom: 14 });
                            showToast("success", "تم إنشاء مضلّع من 8 نقاط حول المركز — اسحب النقاط لتطابق حدود الشوارع.");
                          }}
                          style={{
                            flex: "1 1 100%",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "6px",
                            padding: "7px 10px",
                            borderRadius: "9px",
                            border: "1px solid #0A2351",
                            background: "rgba(10, 35, 81, 0.08)",
                            color: "#0A2351",
                            fontSize: "12px",
                            fontWeight: 800,
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          <Wand2 size={14} />
                          <span>توليد 8 نقاط جاهزة حول المركز (للتعديل السريع)</span>
                        </button>

                        <button
                          type="button"
                          disabled={zonePolygon.length === 0}
                          onClick={() => setZonePolygon((prev) => prev.slice(0, -1))}
                          className="btn btn-ghost"
                          style={{ flex: 1, padding: "6px 10px", fontSize: "11.5px" }}
                        >
                          <RotateCcw size={13} />
                          <span>تراجع عن نقطة</span>
                        </button>

                        <button
                          type="button"
                          disabled={zonePolygon.length === 0}
                          onClick={() => setZonePolygon([])}
                          className="btn btn-danger"
                          style={{ flex: 1, padding: "6px 10px", fontSize: "11.5px" }}
                        >
                          <Trash2 size={13} />
                          <span>مسح الكل</span>
                        </button>
                      </div>

                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", lineHeight: 1.65 }}>
                        • <strong>انقر على الخريطة</strong> على زوايا شوارع المنطقة بالترتيب.<br />
                        • <strong>اسحب أي رقم</strong> لتحريك الزاوية على الشارع بدقة.<br />
                        • اضغط علامة <strong>(+)</strong> بين أي نقطتين لإضافة زاوية جديدة، أو <strong>كليك يمين</strong> على أي رقم لحذفه.
                      </div>
                    </div>
                  ) : (
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "13px",
                      background: "var(--bg-surface, #FFFFFF)",
                      border: "1px solid var(--border, #E2E8F0)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <label className="form-label" style={{ margin: 0, fontWeight: 900 }}>
                        حجم دائرة الزون (نصف القطر بالكم)
                      </label>
                      <span
                        style={{
                          padding: "3px 10px",
                          borderRadius: "999px",
                          background: "#0A2351",
                          color: "#FFC700",
                          fontSize: "12px",
                          fontWeight: 900,
                        }}
                      >
                        {zoneRadiusKm} كم
                      </span>
                    </div>

                    <input
                      type="range"
                      min={0.3}
                      max={15}
                      step={0.1}
                      value={Math.min(15, zoneRadiusKm)}
                      onChange={(e) => setZoneRadiusKm(Number(e.target.value))}
                      style={{ width: "100%", accentColor: "#0A2351", cursor: "pointer" }}
                    />

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <input
                        type="number"
                        step="0.1"
                        min="0.2"
                        max="500"
                        className="form-control"
                        style={{ direction: "ltr", fontWeight: 800 }}
                        value={zoneRadiusKm}
                        onChange={(e) => setZoneRadiusKm(Math.max(0.2, Math.min(500, Number(e.target.value) || 0.2)))}
                      />
                      <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                        كم (قطر {(zoneRadiusKm * 2).toFixed(1)} كم)
                      </span>
                    </div>

                    {/* Quick Neighborhood Radius Presets */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                      {[0.5, 1, 1.5, 2, 3, 5, 10].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setZoneRadiusKm(r)}
                          style={{
                            padding: "3px 8px",
                            borderRadius: "999px",
                            border: zoneRadiusKm === r ? "1px solid #0A2351" : "1px solid var(--border, #CBD5E1)",
                            background: zoneRadiusKm === r ? "#0A2351" : "var(--bg-soft, #F8FAFC)",
                            color: zoneRadiusKm === r ? "#FFC700" : "var(--text-secondary, #475569)",
                            fontSize: "11px",
                            fontWeight: 800,
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          {r} كم
                        </button>
                      ))}
                    </div>

                    {/* One-click convert current circle to editable polygon */}
                    <button
                      type="button"
                      onClick={() => {
                        const oct = circleToEditablePolygon(zoneLat, zoneLng, zoneRadiusKm || 1.5, 8);
                        setZonePolygon(oct);
                        setZoneShape("polygon");
                        setMapCenterTarget({ lat: zoneLat, lng: zoneLng, zoom: 14 });
                        showToast("success", "تم تحويل الدائرة إلى مضلّع من 8 نقاط — اسحب النقاط لضبط حدود الشوارع.");
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "7px 10px",
                        borderRadius: "9px",
                        border: "1px dashed #0A2351",
                        background: "rgba(255, 199, 0, 0.14)",
                        color: "#0A2351",
                        fontSize: "11.5px",
                        fontWeight: 800,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      <Pentagon size={13} />
                      <span>تحويل هذه الدائرة إلى مضلّع قابل للسحب على الشوارع</span>
                    </button>

                    {/* Smart Overlap Detector & One-Click Non-Overlap Auto-Fit */}
                    {(() => {
                      const overlaps = zones
                        .filter((z) => z.is_active && z.id !== editingZoneId && z.shape !== "polygon")
                        .map((z) => {
                          const dist = haversineKm(zoneLat, zoneLng, z.center_lat, z.center_lng);
                          const overlapKm = zoneRadiusKm + Number(z.radius_km || 0) - dist;
                          const maxSafe = Math.max(0.3, +(dist - Number(z.radius_km || 0) - 0.1).toFixed(1));
                          return { z, dist, overlapKm, maxSafe };
                        })
                        .filter((o) => o.overlapKm > 0.05)
                        .sort((a, b) => b.overlapKm - a.overlapKm);

                      if (overlaps.length === 0) return null;
                      const worst = overlaps[0];
                      const minSafeRadius = Math.max(
                        0.3,
                        +Math.min(...overlaps.map((o) => o.maxSafe)).toFixed(1)
                      );
                      return (
                        <div
                          style={{
                            padding: "9px 11px",
                            borderRadius: "10px",
                            background: "rgba(245, 158, 11, 0.12)",
                            border: "1px solid rgba(245, 158, 11, 0.45)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          }}
                        >
                          <div style={{ fontSize: "11.5px", fontWeight: 800, color: "#B45309" }}>
                            ⚠️ الدائرة تتداخل مع زون «{worst.z.name_ar}» ({worst.overlapKm.toFixed(1)} كم تداخل)
                          </div>
                          <button
                            type="button"
                            onClick={() => setZoneRadiusKm(minSafeRadius)}
                            style={{
                              alignSelf: "flex-start",
                              padding: "4px 10px",
                              borderRadius: "8px",
                              border: "none",
                              background: "#0A2351",
                              color: "#FFC700",
                              fontSize: "11px",
                              fontWeight: 800,
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            ضبط الحجم تلقائياً بدون تداخل ({minSafeRadius} كم)
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                  )}

                  {zoneShape === "circle" && (
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                      💡 <strong>انقر على أي نقطة في الخريطة</strong> أو <strong>اسحب مركز الدائرة الذهبية</strong> لتحديد الموقع، أو حوّلها إلى <strong>مضلّع</strong> لتطابق حدود الشوارع.
                    </div>
                  )}

                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                    📍 {zoneLat.toFixed(5)}, {zoneLng.toFixed(5)}
                  </div>

                  <button type="submit" className="btn btn-yellow" disabled={saving} style={{ padding: "10px", fontWeight: 900 }}>
                    {editingZoneId ? <Save size={15} /> : <Plus size={15} />}
                    <span>
                      {editingZoneId
                        ? zoneShape === "polygon"
                          ? "حفظ تعديلات حدود المضلّع"
                          : "حفظ تعديلات دائرة الزون"
                        : zoneShape === "polygon"
                        ? "إضافة وحفظ المضلّع على الخريطة"
                        : "إضافة وحفظ الزون على الخريطة"}
                    </span>
                  </button>
                </form>

                {/* Real Scaled Geographic Polygon & Circle Map */}
                <ZoneCircleMap
                  zones={zones}
                  selectedZoneId={editingZoneId}
                  draftZone={{
                    name: zoneName,
                    shape: zoneShape,
                    lat: zoneLat,
                    lng: zoneLng,
                    radiusKm: zoneRadiusKm,
                    polygon: zonePolygon,
                  }}
                  centerTarget={mapCenterTarget}
                  height={530}
                  onSelectZone={startEditZone}
                  onMoveDraftCenter={(lat, lng) => {
                    setZoneLat(lat);
                    setZoneLng(lng);
                  }}
                  onChangeDraftPolygon={(next) => {
                    setZonePolygon(next);
                    if (next.length > 0) {
                      const cLat = +(next.reduce((s, p) => s + p[0], 0) / next.length).toFixed(6);
                      const cLng = +(next.reduce((s, p) => s + p[1], 0) / next.length).toFixed(6);
                      setZoneLat(cLat);
                      setZoneLng(cLng);
                    }
                  }}
                />
              </div>

              {/* Saved Zones Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(245px, 1fr))", gap: "12px", marginTop: "4px" }}>
                {zones.map((z) => {
                  const rCount = ridersCountByZone.get(z.id) || 0;
                  const isSelected = editingZoneId === z.id;
                  return (
                    <div
                      key={z.id}
                      style={{
                        padding: "14px",
                        borderRadius: "14px",
                        background: "var(--bg-surface, #FFFFFF)",
                        border: isSelected ? "2px solid #FFC700" : `1.5px solid ${z.is_active ? "var(--border, #E2E8F0)" : "#FECACA"}`,
                        borderTop: `4px solid ${z.is_active ? "#FFC700" : "#EF4444"}`,
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              width: "30px",
                              height: "30px",
                              borderRadius: "50%",
                              background: z.is_active ? "rgba(255,199,0,0.22)" : "rgba(239,68,68,0.14)",
                              border: `2px solid ${z.is_active ? "#FFC700" : "#EF4444"}`,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {z.shape === "polygon" && (z.polygon?.length ?? 0) >= 3 ? (
                              <Pentagon size={13} color={z.is_active ? "#0A2351" : "#DC2626"} fill={z.is_active ? "#FFC700" : "#FCA5A5"} />
                            ) : (
                              <Circle size={12} color={z.is_active ? "#0A2351" : "#DC2626"} fill={z.is_active ? "#FFC700" : "#FCA5A5"} />
                            )}
                          </span>
                          <div>
                            <div style={{ fontSize: "14.5px", fontWeight: 900 }}>{z.name_ar}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                              {z.city_name} ·{" "}
                              {z.shape === "polygon" && (z.polygon?.length ?? 0) >= 3
                                ? `مضلّع (${z.polygon!.length} نقاط)`
                                : `دائرة ${z.radius_km} كم`}
                            </div>
                          </div>
                        </div>
                        <span className={`status-badge ${z.is_active ? "badge-green" : "badge-red"}`}>
                          {z.is_active ? "مفعّل" : "متوقف"}
                        </span>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 800, color: "#1D4ED8" }}>
                        <Bike size={14} />
                        <span>المندوبون المعيّنون: {rCount}</span>
                      </div>

                      <div style={{ display: "flex", gap: "6px", marginTop: "2px" }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ flex: 1, padding: "5px 8px", fontSize: "11.5px" }}
                          onClick={() => startEditZone(z)}
                        >
                          <Pencil size={12} />
                          <span>{z.shape === "polygon" ? "تعديل المضلّع" : "تعديل الحدود"}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "5px 8px", fontSize: "11.5px" }}
                          onClick={() => handleToggleZone(z.id)}
                          title={z.is_active ? "إيقاف" : "تفعيل"}
                        >
                          <CheckCircle2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "5px 8px", fontSize: "11.5px" }}
                          onClick={() => handleDeleteZone(z)}
                          title="حذف الزون"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ==================== SECTION 2: DISTANCE-BASED DELIVERY PRICING ==================== */}
            <section className="panel-card" style={{ padding: "20px", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "13px",
                      background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
                      color: "#FFC700",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Calculator size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                      تسعير التوصيل الذكي حسب المسافة وحصة المندوب
                    </h3>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      يحسب النظام المسافة الفعلية بين الفرع وموقع العميل ويحدد أجرة التوصيل وحصة المندوب تلقائياً
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pricing.enabled}
                    onClick={() => setPricing((p) => ({ ...p, enabled: !p.enabled }))}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "6px 12px 6px 8px",
                      borderRadius: "999px",
                      border: `1.5px solid ${pricing.enabled ? "#10B981" : "#CBD5E1"}`,
                      background: pricing.enabled ? "#DCFCE7" : "#F1F5F9",
                      color: pricing.enabled ? "#15803D" : "#475569",
                      fontSize: "12px",
                      fontWeight: 900,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        width: "34px",
                        height: "20px",
                        borderRadius: "999px",
                        background: pricing.enabled ? "#10B981" : "#94A3B8",
                        position: "relative",
                        display: "inline-block",
                      }}
                    >
                      <span
                        style={{
                          position: "absolute",
                          top: "2px",
                          left: pricing.enabled ? "16px" : "2px",
                          width: "16px",
                          height: "16px",
                          borderRadius: "50%",
                          background: "#FFFFFF",
                          transition: "left 0.2s ease",
                        }}
                      />
                    </span>
                    <span>{pricing.enabled ? "التسعير بالمسافة مفعّل" : "متوقف"}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-yellow"
                    disabled={saving}
                    onClick={() => void persistAll(pricing, zones, "تم حفظ إعدادات تسعير التوصيل بنجاح.")}
                    style={{ padding: "8px 16px", fontWeight: 900 }}
                  >
                    <Save size={15} />
                    <span>{saving ? "جارٍ الحفظ..." : "حفظ التسعير"}</span>
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
                  gap: "12px",
                  opacity: pricing.enabled ? 1 : 0.6,
                }}
              >
                <div className="form-field">
                  <label className="form-label">المسافة الأساسية (كم)</label>
                  <input type="number" step="0.5" min="0" className="form-control" style={{ direction: "ltr" }} value={pricing.base_distance_km} onChange={(e) => setPricing((p) => ({ ...p, base_distance_km: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">الأجرة الأساسية (د.ع)</label>
                  <input type="number" step="250" min="0" className="form-control" style={{ direction: "ltr" }} value={pricing.base_fee_iqd} onChange={(e) => setPricing((p) => ({ ...p, base_fee_iqd: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">سعر كل 1 كم إضافي (د.ع)</label>
                  <input type="number" step="100" min="0" className="form-control" style={{ direction: "ltr" }} value={pricing.per_km_fee_iqd} onChange={(e) => setPricing((p) => ({ ...p, per_km_fee_iqd: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">معامل الطريق (شوارع/جسور)</label>
                  <input type="number" step="0.05" min="1" max="2" className="form-control" style={{ direction: "ltr" }} value={pricing.road_factor} onChange={(e) => setPricing((p) => ({ ...p, road_factor: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">التقريب لأقرب (د.ع)</label>
                  <select className="form-control" value={pricing.round_step_iqd} onChange={(e) => setPricing((p) => ({ ...p, round_step_iqd: Number(e.target.value) }))}>
                    <option value={250}>250 د.ع</option>
                    <option value={500}>500 د.ع</option>
                    <option value={100}>100 د.ع</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">الحد الأدنى للأجرة (د.ع)</label>
                  <input type="number" step="250" min="0" className="form-control" style={{ direction: "ltr" }} value={pricing.min_fee_iqd} onChange={(e) => setPricing((p) => ({ ...p, min_fee_iqd: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">الحد الأقصى للأجرة (د.ع)</label>
                  <input type="number" step="250" min="500" className="form-control" style={{ direction: "ltr" }} value={pricing.max_fee_iqd} onChange={(e) => setPricing((p) => ({ ...p, max_fee_iqd: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">أقصى مسافة توصيل (كم)</label>
                  <input type="number" step="0.5" min="1" className="form-control" style={{ direction: "ltr" }} value={pricing.max_delivery_distance_km} onChange={(e) => setPricing((p) => ({ ...p, max_delivery_distance_km: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label">نسبة حصة المندوب (%)</label>
                  <input type="number" step="5" min="0" max="100" className="form-control" style={{ direction: "ltr" }} value={pricing.rider_payout_percent} onChange={(e) => setPricing((p) => ({ ...p, rider_payout_percent: Number(e.target.value) }))} />
                </div>
                <div className="form-field">
                  <label className="form-label" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      <Flame size={13} color="#D97706" /> زيادة الذروة / المطر
                    </span>
                    <input type="checkbox" checked={pricing.surge_enabled} onChange={(e) => setPricing((p) => ({ ...p, surge_enabled: e.target.checked }))} />
                  </label>
                  <input type="number" step="250" min="0" disabled={!pricing.surge_enabled} className="form-control" style={{ direction: "ltr", opacity: pricing.surge_enabled ? 1 : 0.55 }} value={pricing.surge_extra_iqd} onChange={(e) => setPricing((p) => ({ ...p, surge_extra_iqd: Number(e.target.value) }))} />
                </div>
              </div>

              {/* Live Distance Simulator */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: "16px",
                  background: "linear-gradient(135deg, #071733 0%, #0D2554 60%, #163775 100%)",
                  color: "#FFFFFF",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ fontSize: "13.5px", fontWeight: 900, color: "#FFC700", display: "flex", alignItems: "center", gap: "7px" }}>
                    <Compass size={16} />
                    <span>محاكي حاسبة التوصيل المباشر</span>
                  </div>
                  <div style={{ fontSize: "12.5px", color: "#E2E8F0", fontWeight: 700 }}>
                    المسافة على الخريطة: <strong style={{ color: "#FFC700" }}>{simStraightKm.toFixed(1)} كم</strong> ← مسافة الطريق الفعلية:{" "}
                    <strong style={{ color: "#6EE7B7" }}>{preview.roadKm} كم</strong>
                  </div>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={Math.max(12, pricing.max_delivery_distance_km)}
                  step={0.5}
                  value={simStraightKm}
                  onChange={(e) => setSimStraightKm(Number(e.target.value))}
                  style={{ width: "100%", accentColor: "#FFC700", cursor: "pointer" }}
                />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px" }}>
                  <div style={{ padding: "10px 12px", borderRadius: "12px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
                    <div style={{ fontSize: "11px", color: "#CBD5E1" }}>أجرة التوصيل على العميل</div>
                    <div style={{ fontSize: "20px", fontWeight: 900, color: "#FFC700", marginTop: "3px" }}>
                      {preview.withinRange ? fmtIqd(preview.finalFee) : "خارج النطاق"}
                    </div>
                  </div>
                  <div style={{ padding: "10px 12px", borderRadius: "12px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
                    <div style={{ fontSize: "11px", color: "#CBD5E1" }}>صافي حصة المندوب ({pricing.rider_payout_percent}%)</div>
                    <div style={{ fontSize: "20px", fontWeight: 900, color: "#6EE7B7", marginTop: "3px" }}>
                      {fmtIqd(preview.riderPayout)}
                    </div>
                  </div>
                  <div style={{ padding: "10px 12px", borderRadius: "12px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
                    <div style={{ fontSize: "11px", color: "#CBD5E1" }}>حصة المنصة من التوصيل</div>
                    <div style={{ fontSize: "20px", fontWeight: 900, color: "#93C5FD", marginTop: "3px" }}>
                      {fmtIqd(preview.platformShare)}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
