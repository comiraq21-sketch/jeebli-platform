import React, { useMemo, useState } from "react";
import {
  Bike,
  Calculator,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  Plus,
  Save,
  Trash2,
} from "lucide-react";

import { InteractiveMap } from "./InteractiveMap";
import type {
  DeliveryPricingConfig,
  DispatchZoneRecord,
  RiderRecord,
} from "../types/api";

interface RiderZonesPricingPanelProps {
  pricing: DeliveryPricingConfig;
  zones: DispatchZoneRecord[];
  riders: RiderRecord[];
  saving: boolean;
  onChangePricing: (next: DeliveryPricingConfig) => void;
  onChangeZones: (next: DispatchZoneRecord[]) => void;
  onSaveAll: (pricing: DeliveryPricingConfig, zones: DispatchZoneRecord[]) => Promise<void>;
}

const fmtIqd = (n: number) => `${Number(n || 0).toLocaleString("en-US")} د.ع`;

export const RiderZonesPricingPanel: React.FC<RiderZonesPricingPanelProps> = ({
  pricing,
  zones,
  riders,
  saving,
  onChangePricing,
  onChangeZones,
  onSaveAll,
}) => {
  const [simStraightKm, setSimStraightKm] = useState<number>(3.0);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneCity, setNewZoneCity] = useState("بغداد");
  const [newZoneRadius, setNewZoneRadius] = useState("4");
  const [newZoneLat, setNewZoneLat] = useState(33.3152);
  const [newZoneLng, setNewZoneLng] = useState(44.3661);

  // Live preview calculation matching the exact backend formula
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
    return { roadKm, withinRange, extraKm, extraFee, surge, finalFee, riderPayout, platformShare };
  }, [pricing, simStraightKm]);

  // Count how many riders are assigned to each zone
  const ridersCountByZone = useMemo(() => {
    const map = new Map<string, number>();
    for (const z of zones) {
      const target = z.name_ar.trim().toLowerCase();
      const count = riders.filter((r) =>
        (r.working_areas || []).some((a) => String(a).trim().toLowerCase() === target)
      ).length;
      map.set(z.id, count);
    }
    return map;
  }, [zones, riders]);

  function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    const name = newZoneName.trim();
    if (!name) return;
    const created: DispatchZoneRecord = {
      id: `zone-${Date.now()}`,
      name_ar: name,
      city_name: newZoneCity.trim() || "بغداد",
      center_lat: +newZoneLat.toFixed(6),
      center_lng: +newZoneLng.toFixed(6),
      radius_km: Math.max(0.5, Number(newZoneRadius) || 4),
      is_active: true,
    };
    const next = [...zones, created];
    onChangeZones(next);
    setNewZoneName("");
    void onSaveAll(pricing, next);
  }

  function handleToggleZone(id: string) {
    const next = zones.map((z) => (z.id === id ? { ...z, is_active: !z.is_active } : z));
    onChangeZones(next);
    void onSaveAll(pricing, next);
  }

  function handleDeleteZone(id: string) {
    const next = zones.filter((z) => z.id !== id);
    onChangeZones(next);
    void onSaveAll(pricing, next);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* ==================== CARD 1: DISTANCE-BASED DELIVERY PRICING ==================== */}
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
                يحسب النظام المسافة تلقائياً بين موقع الفرع وموقع العميل ويحدد أجرة التوصيل وصافي ربح المندوب بدقة
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              role="switch"
              aria-checked={pricing.enabled}
              onClick={() => onChangePricing({ ...pricing, enabled: !pricing.enabled })}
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
              <span>{pricing.enabled ? "التسعير بالمسافة مفعّل" : "متوقف (سعر الفرع الثابت)"}</span>
            </button>

            <button
              type="button"
              className="btn btn-yellow"
              disabled={saving}
              onClick={() => void onSaveAll(pricing, zones)}
              style={{ padding: "8px 16px", fontWeight: 900 }}
            >
              <Save size={15} />
              <span>{saving ? "جارٍ الحفظ..." : "حفظ الإعدادات"}</span>
            </button>
          </div>
        </div>

        {/* Formula Controls Grid */}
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
            <input
              type="number"
              step="0.5"
              min="0"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.base_distance_km}
              onChange={(e) => onChangePricing({ ...pricing, base_distance_km: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">الأجرة الأساسية (د.ع)</label>
            <input
              type="number"
              step="250"
              min="0"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.base_fee_iqd}
              onChange={(e) => onChangePricing({ ...pricing, base_fee_iqd: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">سعر كل 1 كم إضافي (د.ع)</label>
            <input
              type="number"
              step="100"
              min="0"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.per_km_fee_iqd}
              onChange={(e) => onChangePricing({ ...pricing, per_km_fee_iqd: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">معامل الطريق (شوارع/جسور)</label>
            <input
              type="number"
              step="0.05"
              min="1"
              max="2"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.road_factor}
              onChange={(e) => onChangePricing({ ...pricing, road_factor: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">التقريب لأقرب (د.ع)</label>
            <select
              className="form-control"
              value={pricing.round_step_iqd}
              onChange={(e) => onChangePricing({ ...pricing, round_step_iqd: Number(e.target.value) })}
            >
              <option value={250}>250 د.ع</option>
              <option value={500}>500 د.ع</option>
              <option value={100}>100 د.ع</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">الحد الأدنى للأجرة (د.ع)</label>
            <input
              type="number"
              step="250"
              min="0"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.min_fee_iqd}
              onChange={(e) => onChangePricing({ ...pricing, min_fee_iqd: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">الحد الأقصى للأجرة (د.ع)</label>
            <input
              type="number"
              step="250"
              min="500"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.max_fee_iqd}
              onChange={(e) => onChangePricing({ ...pricing, max_fee_iqd: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">أقصى مسافة توصيل (كم)</label>
            <input
              type="number"
              step="0.5"
              min="1"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.max_delivery_distance_km}
              onChange={(e) => onChangePricing({ ...pricing, max_delivery_distance_km: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">نسبة حصة المندوب (%)</label>
            <input
              type="number"
              step="5"
              min="0"
              max="100"
              className="form-control"
              style={{ direction: "ltr" }}
              value={pricing.rider_payout_percent}
              onChange={(e) => onChangePricing({ ...pricing, rider_payout_percent: Number(e.target.value) })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Flame size={13} color="#D97706" /> زيادة الذروة / المطر
              </span>
              <input
                type="checkbox"
                checked={pricing.surge_enabled}
                onChange={(e) => onChangePricing({ ...pricing, surge_enabled: e.target.checked })}
              />
            </label>
            <input
              type="number"
              step="250"
              min="0"
              disabled={!pricing.surge_enabled}
              className="form-control"
              style={{ direction: "ltr", opacity: pricing.surge_enabled ? 1 : 0.55 }}
              value={pricing.surge_extra_iqd}
              onChange={(e) => onChangePricing({ ...pricing, surge_extra_iqd: Number(e.target.value) })}
            />
          </div>
        </div>

        {/* Live Interactive Distance Fee Simulator */}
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
              <span>محاكي حاسبة التوصيل المباشر (جرّب تغيير المسافة)</span>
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

      {/* ==================== CARD 2: DISPATCH ZONES MANAGER ==================== */}
      <section className="panel-card" style={{ padding: "20px", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "13px",
                background: "rgba(255,199,0,0.2)",
                color: "#92400E",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MapPin size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                زونات عمل المندوبين ({zones.length})
              </h3>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                أضف زونات المناطق هنا ثم اخترها بضغطة زر لكل مندوب داخل نافذة «إضافة / تعديل مندوب» ليتلقى طلبات منطقته فقط
              </div>
            </div>
          </div>
        </div>

        {/* Add New Zone Form + Map Picker */}
        <form
          onSubmit={handleAddZone}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            gap: "16px",
            padding: "14px",
            borderRadius: "16px",
            background: "var(--bg-soft, #F8FAFC)",
            border: "1px solid var(--border, #E2E8F0)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ fontSize: "13px", fontWeight: 900, color: "#0A1D42" }}>+ إضافة زون منطقة جديد</div>
            <div className="form-field">
              <label className="form-label">اسم الزون / المنطقة *</label>
              <input
                className="form-control"
                placeholder="مثلاً: زيونة، الغزالية، العامرية، الفلوجة..."
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                required
              />
            </div>
            <div className="form-grid-2">
              <div className="form-field">
                <label className="form-label">المحافظة</label>
                <input
                  className="form-control"
                  value={newZoneCity}
                  onChange={(e) => setNewZoneCity(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">نصف القطر (كم)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="50"
                  className="form-control"
                  style={{ direction: "ltr" }}
                  value={newZoneRadius}
                  onChange={(e) => setNewZoneRadius(e.target.value)}
                />
              </div>
            </div>
            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
              📍 المركز المحدد: {newZoneLat.toFixed(5)}, {newZoneLng.toFixed(5)}
            </div>
            <button type="submit" className="btn btn-yellow" disabled={saving} style={{ marginTop: "auto", fontWeight: 900 }}>
              <Plus size={15} />
              <span>إضافة وحفظ الزون</span>
            </button>
          </div>

          <div>
            <div style={{ fontSize: "11.5px", fontWeight: 800, color: "var(--text-secondary)", marginBottom: "6px" }}>
              انقر على الخريطة لتحديد مركز الزون الجديد:
            </div>
            <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid var(--border, #CBD5E1)" }}>
              <InteractiveMap
                branches={[]}
                showBranches={false}
                showRiders={false}
                showCustomers={false}
                pickMode
                draftCoords={{ lat: newZoneLat, lng: newZoneLng }}
                onPickLocation={(lat, lng) => {
                  setNewZoneLat(lat);
                  setNewZoneLng(lng);
                }}
                centerTarget={{ lat: newZoneLat, lng: newZoneLng, zoom: 12 }}
                height={210}
                layerMode="streets"
              />
            </div>
          </div>
        </form>

        {/* Active Zones Cards Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: "12px" }}>
          {zones.map((z) => {
            const rCount = ridersCountByZone.get(z.id) || 0;
            return (
              <div
                key={z.id}
                style={{
                  padding: "14px",
                  borderRadius: "14px",
                  background: "var(--bg-surface, #FFFFFF)",
                  border: `1.5px solid ${z.is_active ? "var(--border, #E2E8F0)" : "#FECACA"}`,
                  borderTop: `4px solid ${z.is_active ? "#FFC700" : "#EF4444"}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div>
                    <div style={{ fontSize: "15px", fontWeight: 900 }}>{z.name_ar}</div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                      {z.city_name} · نطاق {z.radius_km} كم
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

                <div style={{ display: "flex", gap: "6px", marginTop: "4px" }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, padding: "5px 8px", fontSize: "11.5px" }}
                    onClick={() => handleToggleZone(z.id)}
                  >
                    <CheckCircle2 size={13} />
                    <span>{z.is_active ? "إيقاف" : "تفعيل"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ padding: "5px 9px", fontSize: "11.5px" }}
                    onClick={() => handleDeleteZone(z.id)}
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
    </div>
  );
};
