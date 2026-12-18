import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type {
  MapBranchMarker,
  MapCustomerMarker,
  MapRiderMarker,
  MapsConfigRecord,
} from "../types/api";
import { loadGoogleMapsScript } from "../utils/googleMapsLoader";

export type MapLayerMode = "satellite" | "dark" | "streets" | "terrain";

export const STORE_TYPE_META: Record<
  string,
  { labelAr: string; color: string; short: string }
> = {
  RESTAURANT: { labelAr: "مطعم", color: "#F59E0B", short: "مطعم" },
  SUPERMARKET: { labelAr: "سوبر ماركت", color: "#10B981", short: "سوبر" },
  MARKET: { labelAr: "سوق", color: "#06B6D4", short: "سوق" },
  GROCERY: { labelAr: "بقالة", color: "#8B5CF6", short: "بقالة" },
  OTHER: { labelAr: "أخرى", color: "#FFC700", short: "أخرى" },
};

const VEHICLE_AR: Record<string, string> = {
  MOTORCYCLE: "دراجة نارية",
  CAR: "سيارة",
  BICYCLE: "دراجة هوائية",
  VAN: "فان",
};

const GOOGLE_DARK_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#0b1528" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0b1528" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#1e3a5f" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#2b4f82" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#061020" }] },
];

export interface SearchHighlightTarget {
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
}

interface InteractiveMapProps {
  branches: MapBranchMarker[];
  riders?: MapRiderMarker[];
  customers?: MapCustomerMarker[];
  showBranches?: boolean;
  showRiders?: boolean;
  showCustomers?: boolean;
  showTrails?: boolean;
  selectedBranchId?: string | null;
  onSelectBranch?: (branch: MapBranchMarker) => void;
  selectedRiderId?: string | null;
  onSelectRider?: (rider: MapRiderMarker) => void;
  selectedCustomerId?: string | null;
  onSelectCustomer?: (customer: MapCustomerMarker) => void;
  pickMode?: boolean;
  onPickLocation?: (lat: number, lng: number) => void;
  draftCoords?: { lat: number; lng: number } | null;
  draggableBranchId?: string | null;
  onDragBranchCoords?: (branchId: string, lat: number, lng: number) => void;
  draggableCustomerId?: string | null;
  onDragCustomerCoords?: (customerId: string, lat: number, lng: number) => void;
  searchHighlight?: SearchHighlightTarget | null;
  fitBoundsTrigger?: number;
  layerMode?: MapLayerMode;
  centerTarget?: { lat: number; lng: number; zoom?: number } | null;
  mapsConfig?: MapsConfigRecord | null;
  height?: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildStoreGlyphSvg(storeType: string, color: string): string {
  if (storeType === "RESTAURANT") {
    // Restaurant: crisp fork & knife + plate
    return `
      <g stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M16.5 13.5v4.2a2.2 2.2 0 0 0 2 2.2v6.6"/>
        <path d="M15 13.5v3.2M18 13.5v3.2M20 13.5v3.2"/>
        <path d="M25.5 13.5v13"/>
        <path d="M25.5 13.5c2 0 3.2 2 3.2 4.8 0 1.9-1.2 2.9-3.2 2.9"/>
      </g>
    `;
  }
  if (storeType === "SUPERMARKET" || storeType === "MARKET") {
    // Supermarket & Market: classic shopping basket ("سلة")
    return `
      <g fill="none" stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17.5 18.5L20 14M26.5 18.5L24 14"/>
        <path d="M14.2 18.5h15.6l-1.5 7.2a1.4 1.4 0 0 1-1.4 1.1H17.1a1.4 1.4 0 0 1-1.4-1.1l-1.5-7.2z" fill="${color}" fill-opacity="0.16"/>
        <path d="M19 21.3v3M22 21.3v3M25 21.3v3"/>
      </g>
    `;
  }
  if (storeType === "GROCERY") {
    // Grocery ("بقالة"): charming shop with striped awning
    return `
      <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14.8 18.2l1.4-3.7h11.6l1.4 3.7a2 2 0 0 1-1.9 2.3 2 2 0 0 1-1.9-1.3 2 2 0 0 1-1.8 1.3 2 2 0 0 1-1.6-1 2 2 0 0 1-1.6 1 2 2 0 0 1-1.8-1.3 2 2 0 0 1-1.9 1.3 2 2 0 0 1-1.9-2.3z" fill="${color}" fill-opacity="0.18"/>
        <path d="M16.2 20.5v6h11.6v-6"/>
        <path d="M20.3 26.5v-3.5h3.4v3.5"/>
      </g>
    `;
  }
  // Other store badge
  return `
    <path d="M22 13.5l2.3 4.6 5.1.7-3.7 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.7-3.6 5.1-.7z"
          fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="1.7" stroke-linejoin="round"/>
  `;
}

function buildMarkerSvg(storeType: string, color: string, paused: boolean, selected: boolean): string {
  const ring = paused ? "#EF4444" : selected ? "#FFC700" : "#FFFFFF";
  const strokeW = selected ? "3.2" : "2.4";
  const glyph = buildStoreGlyphSvg(storeType, color);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="44" height="54" viewBox="0 0 44 54">
      <defs>
        <filter id="pinShadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#020617" flood-opacity="0.45"/>
        </filter>
      </defs>
      <path d="M22 2C11.5 2 3 10.5 3 21c0 13.2 19 30 19 30s19-16.8 19-30C41 10.5 32.5 2 22 2z"
            fill="${color}" stroke="${ring}" stroke-width="${strokeW}" filter="url(#pinShadow)"/>
      <circle cx="22" cy="20" r="12.5" fill="#FFFFFF" stroke="${color}" stroke-width="1.2"/>
      ${glyph}
      ${paused ? '<circle cx="36" cy="9" r="5.5" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.8"/>' : ""}
    </svg>
  `;
}

function getRiderColor(r: MapRiderMarker): string {
  if (!r.is_online) return "#64748B";
  if (r.is_busy) return "#F59E0B";
  return "#10B981";
}

function buildRiderSvg(r: MapRiderMarker, selected: boolean): string {
  const color = getRiderColor(r);
  const border = selected ? "#FFC700" : "#FFFFFF";
  const angle = Number.isFinite(r.heading) ? r.heading : 0;
  const pulse = r.is_online
    ? `<circle cx="28" cy="28" r="18" fill="${color}" opacity="0.28" class="rider-pulse-ring"/>`
    : "";
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56">
      ${pulse}
      <g transform="rotate(${angle} 28 28)">
        <polygon points="28,2 34,12 22,12" fill="${selected ? "#FFC700" : color}" stroke="#0D1B3E" stroke-width="1.4"/>
      </g>
      <circle cx="28" cy="28" r="17.5" fill="#0D1B3E" stroke="${border}" stroke-width="${selected ? "3" : "2.4"}"/>
      <circle cx="28" cy="28" r="14.5" fill="${color}"/>
      <!-- Crisp Delivery Motorcycle Icon -->
      <g fill="none" stroke="#0D1B3E" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="20.5" cy="33.5" r="3.4" stroke-width="2" fill="#FFFFFF" fill-opacity="0.9"/>
        <circle cx="35.5" cy="33.5" r="3.4" stroke-width="2" fill="#FFFFFF" fill-opacity="0.9"/>
        <rect x="17" y="21.5" width="6.2" height="5" rx="1.2" fill="#FFC700" stroke-width="1.4"/>
        <path d="M20.5 33.5l4-6.5h6.5l4.5 6.5" stroke-width="2"/>
        <path d="M28.5 27l2.2-4.8h3.4" stroke-width="2"/>
        <path d="M24 27h4.2" stroke-width="2.2"/>
        <circle cx="35.2" cy="24.4" r="1.4" fill="#FFFFFF" stroke="none"/>
      </g>
    </svg>
  `;
}

function buildBranchTooltipHtml(b: MapBranchMarker): string {
  const meta = STORE_TYPE_META[b.store_type] ?? STORE_TYPE_META.OTHER;
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 155px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <strong style="font-size:13px; color:#FFFFFF;">${escapeHtml(b.store_name)}</strong>
        <span style="background:${meta.color}; color:#0D1B3E; font-weight:800; font-size:10px; padding:1px 6px; border-radius:999px;">
          ${escapeHtml(meta.labelAr)}
        </span>
      </div>
      <div style="font-size:11px; color:#CBD5E1; margin-top:2px;">${escapeHtml(b.branch_name)} · ${escapeHtml(b.city)}</div>
      <div style="font-size:11px; margin-top:2px; color:${b.is_paused ? "#F87171" : "#34D399"}; font-weight:700;">
        ${b.is_paused ? "● متوقف" : "● نشط"} · توصيل ${b.delivery_fee_iqd.toLocaleString("en-US")} د.ع
      </div>
    </div>
  `;
}

function buildRiderTooltipHtml(r: MapRiderMarker): string {
  const statusLabel = !r.is_online ? "غير متصل" : r.is_busy ? "في مهمة توصيل" : "متصل ومتاح";
  const statusColor = !r.is_online ? "#94A3B8" : r.is_busy ? "#FBBF24" : "#34D399";
  const vehicle = VEHICLE_AR[r.vehicle_type] ?? r.vehicle_type;
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 155px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <strong style="font-size:13px; color:#FFFFFF;">${escapeHtml(r.name)}</strong>
        <span style="color:${statusColor}; font-weight:800; font-size:10.5px;">● ${statusLabel}</span>
      </div>
      <div style="font-size:11px; color:#CBD5E1; margin-top:2px;">
        ${escapeHtml(vehicle)}${r.plate_number ? ` · ${escapeHtml(r.plate_number)}` : ""}
      </div>
      <div style="font-size:11px; color:#FFC700; margin-top:2px;">
        ${r.active_order_number ? `طلب #${escapeHtml(r.active_order_number)} · ` : ""}${r.speed_kmh} كم/س
      </div>
    </div>
  `;
}

function buildCustomerTooltipHtml(c: MapCustomerMarker): string {
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 150px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <strong style="font-size:13px; color:#FFFFFF;">${escapeHtml(c.name)}</strong>
        <span style="background:#38BDF8; color:#0D1B3E; font-weight:800; font-size:10px; padding:1px 6px; border-radius:999px;">
          عميل
        </span>
      </div>
      <div style="font-size:11px; color:#CBD5E1; margin-top:2px;">
        ${escapeHtml(c.city_name || "بغداد")}${c.address ? ` — ${escapeHtml(c.address)}` : ""}
      </div>
      <div style="font-size:11px; color:#7DD3FC; direction:ltr; text-align:right; margin-top:2px;">
        ${escapeHtml(c.phone)}
      </div>
    </div>
  `;
}

function buildBranchPopupHtml(b: MapBranchMarker): string {
  const meta = STORE_TYPE_META[b.store_type] ?? STORE_TYPE_META.OTHER;
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 195px; color: #0D1B3E;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <strong style="font-size:14px;">${escapeHtml(b.store_name)}</strong>
        <span style="background:${meta.color}; color:#0D1B3E; font-weight:700; font-size:11px; padding:2px 7px; border-radius:999px;">
          ${escapeHtml(meta.labelAr)}
        </span>
      </div>
      <div style="font-size:12.5px; color:#334155;">الفرع: <strong>${escapeHtml(b.branch_name)}</strong></div>
      <div style="font-size:12px; color:#475569; margin-top:2px;">${escapeHtml(b.city)}${b.address ? ` — ${escapeHtml(b.address)}` : ""}</div>
      <div style="font-size:11.5px; color:#334155; margin-top:3px;">أجرة التوصيل: <strong>${b.delivery_fee_iqd.toLocaleString("en-US")} د.ع</strong></div>
      <div style="font-size:11.5px; margin-top:5px; color:${b.is_paused ? "#DC2626" : "#059669"}; font-weight:700;">
        ${b.is_paused ? "● متوقف مؤقتاً" : "● نشط ويستقبل الطلبات"}
      </div>
    </div>
  `;
}

function buildRiderPopupHtml(r: MapRiderMarker): string {
  const statusLabel = !r.is_online ? "غير متصل" : r.is_busy ? "في مهمة توصيل" : "متصل ومتاح";
  const statusColor = !r.is_online ? "#64748B" : r.is_busy ? "#D97706" : "#059669";
  const vehicle = VEHICLE_AR[r.vehicle_type] ?? r.vehicle_type;
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 205px; color: #0D1B3E;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <strong style="font-size:14px;">${escapeHtml(r.name)}</strong>
        <span style="background:${statusColor}; color:#FFFFFF; font-weight:700; font-size:11px; padding:2px 8px; border-radius:999px;">
          ${statusLabel}
        </span>
      </div>
      <div style="font-size:12px; color:#334155; direction:ltr; text-align:right;">${escapeHtml(r.phone)}</div>
      <div style="font-size:12px; color:#475569; margin-top:2px;">${escapeHtml(r.city_name || "بغداد")} · ${escapeHtml(vehicle)}${r.plate_number ? ` (${escapeHtml(r.plate_number)})` : ""}</div>
      ${r.active_order_number ? `<div style="font-size:12px; color:#B45309; font-weight:700; margin-top:3px;">طلب جاري: #${escapeHtml(r.active_order_number)}</div>` : ""}
      <div style="font-size:11px; color:#64748B; margin-top:4px; display:flex; justify-content:space-between;">
        <span>${r.has_live_gps ? "GPS مباشر" : "موقع افتراضي"}</span>
        <span>السرعة: ${r.speed_kmh} كم/س</span>
      </div>
    </div>
  `;
}

function buildCustomerMarkerSvg(selected: boolean, isActive: boolean): string {
  const fill = isActive ? "#0284C7" : "#64748B";
  const accent = isActive ? "#38BDF8" : "#94A3B8";
  const ring = selected ? "#FFC700" : "#FFFFFF";
  const strokeW = selected ? "3.2" : "2.4";
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="44" height="54" viewBox="0 0 44 54">
      <defs>
        <filter id="boyPinShadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#020617" flood-opacity="0.45"/>
        </filter>
      </defs>
      <path d="M22 2C11.5 2 3 10.5 3 21c0 13.2 19 30 19 30s19-16.8 19-30C41 10.5 32.5 2 22 2z"
            fill="${accent}" stroke="${ring}" stroke-width="${strokeW}" filter="url(#boyPinShadow)"/>
      <circle cx="22" cy="20" r="12.5" fill="#FFFFFF" stroke="${fill}" stroke-width="1.2"/>
      <!-- Friendly Boy Avatar ("أيقونة ولد") -->
      <path d="M16.5 17.5c0-3.5 2.4-5.6 5.5-5.6s5.5 2.1 5.5 5.6c-1.1-1.3-2.9-2-5.5-2s-4.4.7-5.5 2z" fill="#0D1B3E"/>
      <circle cx="22" cy="18.2" r="4.2" fill="#FDE68A" stroke="#0D1B3E" stroke-width="1.2"/>
      <circle cx="20.6" cy="18" r="0.7" fill="#0D1B3E"/>
      <circle cx="23.4" cy="18" r="0.7" fill="#0D1B3E"/>
      <path d="M20.6 19.9c.8.7 2 .7 2.8 0" fill="none" stroke="#0D1B3E" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M15.6 28c.5-3.1 3-4.7 6.4-4.7s5.9 1.6 6.4 4.7z" fill="${fill}" stroke="#0D1B3E" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>
  `;
}

function buildCustomerPopupHtml(c: MapCustomerMarker): string {
  const tierLabels: Record<string, string> = {
    VIP: "VIP",
    GOLD: "ذهبي",
    SILVER: "فضي",
    STANDARD: "عادي",
  };
  return `
    <div dir="rtl" style="font-family: Cairo, sans-serif; min-width: 195px; color: #0D1B3E;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <strong style="font-size:14px;">${escapeHtml(c.name)}</strong>
        <span style="background:#38BDF8; color:#0D1B3E; font-weight:700; font-size:11px; padding:2px 7px; border-radius:999px;">
          عميل • ${escapeHtml(tierLabels[c.loyalty_tier] || c.loyalty_tier)}
        </span>
      </div>
      <div style="font-size:12px; color:#334155; direction:ltr; text-align:right;">${escapeHtml(c.phone)}</div>
      <div style="font-size:12px; color:#475569; margin-top:2px;">
        ${escapeHtml(c.city_name || "بغداد")}${c.address ? ` — ${escapeHtml(c.address)}` : ""}
      </div>
      <div style="font-size:11.5px; margin-top:5px; color:${c.is_active ? "#0284C7" : "#DC2626"}; font-weight:700;">
        ${c.is_active ? "● موقع توصيل العميل" : "● حساب موقوف"}
      </div>
    </div>
  `;
}

export function InteractiveMap({
  branches,
  riders = [],
  customers = [],
  showBranches = true,
  showRiders = true,
  showCustomers = true,
  showTrails = true,
  selectedBranchId = null,
  onSelectBranch,
  selectedRiderId = null,
  onSelectRider,
  selectedCustomerId = null,
  onSelectCustomer,
  pickMode = false,
  onPickLocation,
  draftCoords = null,
  draggableBranchId = null,
  onDragBranchCoords,
  draggableCustomerId = null,
  onDragCustomerCoords,
  searchHighlight = null,
  fitBoundsTrigger = 0,
  layerMode = "satellite",
  centerTarget = null,
  mapsConfig = null,
  height = 540,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletTileRef = useRef<L.TileLayer | null>(null);
  const leafletLabelsRef = useRef<L.TileLayer | null>(null);
  const leafletBranchGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletCustomerGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletTrailGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletRiderGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletHighlightGroupRef = useRef<L.LayerGroup | null>(null);
  const riderMarkersMapRef = useRef<Map<string, L.Marker>>(new Map());

  const googleMapRef = useRef<any>(null);
  const googleMarkersRef = useRef<any[]>([]);
  const googleCustomerMarkersRef = useRef<any[]>([]);
  const googleRiderMarkersRef = useRef<any[]>([]);
  const googleRiderPolylinesRef = useRef<any[]>([]);
  const googleHighlightMarkerRef = useRef<any>(null);
  const googleDraftMarkerRef = useRef<any>(null);
  const googleClickListenerRef = useRef<any>(null);

  const [googleFailed, setGoogleFailed] = useState(false);

  const useGoogle = Boolean(
    mapsConfig?.provider === "google" && mapsConfig?.google_api_key?.trim() && !googleFailed
  );

  useEffect(() => {
    setGoogleFailed(false);
  }, [mapsConfig?.provider, mapsConfig?.google_api_key]);

  // ==================== GOOGLE MAPS ENGINE ====================
  useEffect(() => {
    if (!useGoogle || !containerRef.current || !mapsConfig?.google_api_key) return;
    let cancelled = false;

    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      riderMarkersMapRef.current.clear();
    }

    loadGoogleMapsScript(mapsConfig.google_api_key)
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.maps) return;
        const gmaps = window.google.maps;
        const mapTypeId =
          layerMode === "satellite"
            ? gmaps.MapTypeId.HYBRID
            : layerMode === "terrain"
              ? gmaps.MapTypeId.TERRAIN
              : gmaps.MapTypeId.ROADMAP;

        const map = new gmaps.Map(containerRef.current, {
          center: centerTarget
            ? { lat: centerTarget.lat, lng: centerTarget.lng }
            : { lat: 33.3152, lng: 44.3661 },
          zoom: centerTarget?.zoom ?? 12,
          minZoom: 6,
          restriction: {
            latLngBounds: { north: 38.0, south: 28.4, east: 49.4, west: 38.0 },
            strictBounds: false,
          },
          mapTypeId,
          styles: layerMode === "dark" ? GOOGLE_DARK_STYLES : undefined,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        });
        googleMapRef.current = map;

        const infoWin = new gmaps.InfoWindow();
        const hoverWin = new gmaps.InfoWindow({ disableAutoPan: true });

        // Branches
        googleMarkersRef.current.forEach((m) => m.setMap(null));
        googleMarkersRef.current = [];
        if (showBranches) {
          googleMarkersRef.current = branches.map((b) => {
            const meta = STORE_TYPE_META[b.store_type] ?? STORE_TYPE_META.OTHER;
            const isDrag = draggableBranchId === b.id;
            const svg = buildMarkerSvg(b.store_type, meta.color, b.is_paused, selectedBranchId === b.id);
            const marker = new gmaps.Marker({
              position: { lat: b.lat, lng: b.lng },
              map,
              title: b.store_name,
              draggable: isDrag,
              icon: {
                url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
                scaledSize: new gmaps.Size(42, 50),
                anchor: new gmaps.Point(21, 48),
              },
            });
            marker.addListener("mouseover", () => {
              hoverWin.setContent(buildBranchTooltipHtml(b).replace(/#FFFFFF/g, "#0D1B3E").replace(/#CBD5E1/g, "#475569"));
              hoverWin.open(map, marker);
            });
            marker.addListener("mouseout", () => {
              hoverWin.close();
            });
            marker.addListener("click", () => {
              hoverWin.close();
              infoWin.setContent(buildBranchPopupHtml(b));
              infoWin.open(map, marker);
              onSelectBranch?.(b);
            });
            if (isDrag) {
              marker.addListener("dragend", (ev: any) => {
                onDragBranchCoords?.(b.id, +ev.latLng.lat().toFixed(6), +ev.latLng.lng().toFixed(6));
              });
            }
            return marker;
          });
        }

        // Customers
        googleCustomerMarkersRef.current.forEach((m) => m.setMap(null));
        googleCustomerMarkersRef.current = [];
        if (showCustomers) {
          googleCustomerMarkersRef.current = customers.map((c) => {
            const isDrag = draggableCustomerId === c.id;
            const svg = buildCustomerMarkerSvg(selectedCustomerId === c.id, c.is_active);
            const marker = new gmaps.Marker({
              position: { lat: c.lat, lng: c.lng },
              map,
              title: c.name,
              draggable: isDrag,
              icon: {
                url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
                scaledSize: new gmaps.Size(42, 50),
                anchor: new gmaps.Point(21, 48),
              },
            });
            marker.addListener("mouseover", () => {
              hoverWin.setContent(buildCustomerTooltipHtml(c).replace(/#FFFFFF/g, "#0D1B3E").replace(/#CBD5E1/g, "#475569").replace(/#7DD3FC/g, "#0284C7"));
              hoverWin.open(map, marker);
            });
            marker.addListener("mouseout", () => {
              hoverWin.close();
            });
            marker.addListener("click", () => {
              hoverWin.close();
              infoWin.setContent(buildCustomerPopupHtml(c));
              infoWin.open(map, marker);
              onSelectCustomer?.(c);
            });
            if (isDrag) {
              marker.addListener("dragend", (ev: any) => {
                onDragCustomerCoords?.(c.id, +ev.latLng.lat().toFixed(6), +ev.latLng.lng().toFixed(6));
              });
            }
            return marker;
          });
        }

        // Riders & Trails
        googleRiderMarkersRef.current.forEach((m) => m.setMap(null));
        googleRiderMarkersRef.current = [];
        googleRiderPolylinesRef.current.forEach((p) => p.setMap(null));
        googleRiderPolylinesRef.current = [];
        if (showRiders) {
          riders.forEach((r) => {
            if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
            const rColor = getRiderColor(r);
            if (showTrails && r.trail && r.trail.length >= 2) {
              const line = new gmaps.Polyline({
                path: r.trail.map(([lat, lng]) => ({ lat, lng })),
                geodesic: true,
                strokeColor: rColor,
                strokeOpacity: 0.75,
                strokeWeight: 3,
                map,
              });
              googleRiderPolylinesRef.current.push(line);
            }
            const rSvg = buildRiderSvg(r, selectedRiderId === r.id);
            const marker = new gmaps.Marker({
              position: { lat: r.lat, lng: r.lng },
              map,
              title: r.name,
              icon: {
                url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(rSvg)}`,
                scaledSize: new gmaps.Size(50, 50),
                anchor: new gmaps.Point(25, 25),
              },
            });
            marker.addListener("mouseover", () => {
              hoverWin.setContent(buildRiderTooltipHtml(r).replace(/#FFFFFF/g, "#0D1B3E").replace(/#CBD5E1/g, "#475569").replace(/#FFC700/g, "#B45309"));
              hoverWin.open(map, marker);
            });
            marker.addListener("mouseout", () => {
              hoverWin.close();
            });
            marker.addListener("click", () => {
              hoverWin.close();
              infoWin.setContent(buildRiderPopupHtml(r));
              infoWin.open(map, marker);
              onSelectRider?.(r);
            });
            googleRiderMarkersRef.current.push(marker);
          });
        }

        // Spotlight marker
        if (googleHighlightMarkerRef.current) {
          googleHighlightMarkerRef.current.setMap(null);
          googleHighlightMarkerRef.current = null;
        }
        if (searchHighlight) {
          const hl = new gmaps.Marker({
            position: { lat: searchHighlight.lat, lng: searchHighlight.lng },
            map,
            title: searchHighlight.title,
            animation: gmaps.Animation.BOUNCE,
          });
          googleHighlightMarkerRef.current = hl;
        }

        // Draft marker
        if (googleDraftMarkerRef.current) {
          googleDraftMarkerRef.current.setMap(null);
          googleDraftMarkerRef.current = null;
        }
        if (draftCoords) {
          const draftPin = new gmaps.Marker({
            position: draftCoords,
            map,
            draggable: true,
            animation: gmaps.Animation.DROP,
          });
          draftPin.addListener("dragend", (ev: any) => {
            onPickLocation?.(+ev.latLng.lat().toFixed(6), +ev.latLng.lng().toFixed(6));
          });
          googleDraftMarkerRef.current = draftPin;
        }

        if (googleClickListenerRef.current) {
          gmaps.event.removeListener(googleClickListenerRef.current);
        }
        googleClickListenerRef.current = map.addListener("click", (ev: any) => {
          if (pickMode && onPickLocation) {
            onPickLocation(+ev.latLng.lat().toFixed(6), +ev.latLng.lng().toFixed(6));
          }
        });
      })
      .catch(() => {
        if (!cancelled) setGoogleFailed(true);
      });

    return () => {
      cancelled = true;
      googleMarkersRef.current.forEach((m) => m.setMap(null));
      googleMarkersRef.current = [];
      googleCustomerMarkersRef.current.forEach((m) => m.setMap(null));
      googleCustomerMarkersRef.current = [];
      googleRiderMarkersRef.current.forEach((m) => m.setMap(null));
      googleRiderMarkersRef.current = [];
      googleRiderPolylinesRef.current.forEach((p) => p.setMap(null));
      googleRiderPolylinesRef.current = [];
      if (googleHighlightMarkerRef.current) {
        googleHighlightMarkerRef.current.setMap(null);
        googleHighlightMarkerRef.current = null;
      }
      if (googleDraftMarkerRef.current) {
        googleDraftMarkerRef.current.setMap(null);
        googleDraftMarkerRef.current = null;
      }
    };
  }, [
    useGoogle,
    mapsConfig?.google_api_key,
    layerMode,
    branches,
    riders,
    customers,
    showBranches,
    showRiders,
    showCustomers,
    showTrails,
    selectedBranchId,
    selectedRiderId,
    selectedCustomerId,
    pickMode,
    draftCoords,
    draggableBranchId,
    draggableCustomerId,
    searchHighlight,
  ]);

  useEffect(() => {
    if (!useGoogle || !googleMapRef.current || !centerTarget) return;
    googleMapRef.current.panTo({ lat: centerTarget.lat, lng: centerTarget.lng });
    if (centerTarget.zoom) {
      googleMapRef.current.setZoom(centerTarget.zoom);
    }
  }, [useGoogle, centerTarget]);

  // ==================== LEAFLET INTERACTIVE ENGINE ====================
  useEffect(() => {
    if (useGoogle || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: [33.3152, 44.3661],
      zoom: 12,
      minZoom: 6,
      maxBounds: L.latLngBounds([28.4, 38.0], [38.0, 49.4]),
      maxBoundsViscosity: 0.85,
      zoomControl: false,
    });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    leafletMapRef.current = map;

    leafletTrailGroupRef.current = L.layerGroup().addTo(map);
    leafletBranchGroupRef.current = L.layerGroup().addTo(map);
    leafletCustomerGroupRef.current = L.layerGroup().addTo(map);
    leafletRiderGroupRef.current = L.layerGroup().addTo(map);
    leafletHighlightGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletTileRef.current = null;
      leafletLabelsRef.current = null;
      leafletBranchGroupRef.current = null;
      leafletCustomerGroupRef.current = null;
      leafletTrailGroupRef.current = null;
      leafletRiderGroupRef.current = null;
      leafletHighlightGroupRef.current = null;
      riderMarkersMapRef.current.clear();
    };
  }, [useGoogle]);

  // Tile Layers (Fixed Dark Mode via OSM + CSS Filter — Zero CartoDB!)
  useEffect(() => {
    if (useGoogle || !leafletMapRef.current) return;
    const map = leafletMapRef.current;
    const container = map.getContainer();

    if (leafletTileRef.current) {
      map.removeLayer(leafletTileRef.current);
      leafletTileRef.current = null;
    }
    if (leafletLabelsRef.current) {
      map.removeLayer(leafletLabelsRef.current);
      leafletLabelsRef.current = null;
    }

    if (layerMode === "dark") {
      container.classList.add("jeebli-dark-tiles");
    } else {
      container.classList.remove("jeebli-dark-tiles");
    }

    if (layerMode === "satellite") {
      leafletTileRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri", maxZoom: 19 }
      ).addTo(map);
      leafletLabelsRef.current = L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 }
      ).addTo(map);
    } else if (layerMode === "terrain") {
      leafletTileRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri", maxZoom: 19 }
      ).addTo(map);
    } else {
      leafletTileRef.current = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        { attribution: "&copy; OpenStreetMap", maxZoom: 19 }
      ).addTo(map);
    }
  }, [useGoogle, layerMode]);

  // Pick mode listener
  useEffect(() => {
    if (useGoogle || !leafletMapRef.current) return;
    const map = leafletMapRef.current;
    const container = map.getContainer();
    container.style.cursor = pickMode ? "crosshair" : "";

    const handleClick = (ev: L.LeafletMouseEvent) => {
      if (pickMode && onPickLocation) {
        onPickLocation(+ev.latlng.lat.toFixed(6), +ev.latlng.lng.toFixed(6));
      }
    };
    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
      container.style.cursor = "";
    };
  }, [useGoogle, pickMode, onPickLocation]);

  // Center & zoom animation
  useEffect(() => {
    if (useGoogle || !leafletMapRef.current || !centerTarget) return;
    leafletMapRef.current.flyTo([centerTarget.lat, centerTarget.lng], centerTarget.zoom ?? 14, {
      duration: 0.65,
    });
  }, [useGoogle, centerTarget]);

  // Fit bounds on demand
  useEffect(() => {
    if (useGoogle || !leafletMapRef.current || !fitBoundsTrigger) return;
    const pts: Array<[number, number]> = [];
    if (showBranches) {
      branches.forEach((b) => {
        if (Number.isFinite(b.lat) && Number.isFinite(b.lng)) pts.push([b.lat, b.lng]);
      });
    }
    if (showRiders) {
      riders.forEach((r) => {
        if (Number.isFinite(r.lat) && Number.isFinite(r.lng)) pts.push([r.lat, r.lng]);
      });
    }
    if (showCustomers) {
      customers.forEach((c) => {
        if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) pts.push([c.lat, c.lng]);
      });
    }
    if (pts.length > 0) {
      leafletMapRef.current.fitBounds(L.latLngBounds(pts), { padding: [55, 55], maxZoom: 15 });
    }
  }, [fitBoundsTrigger]);

  // Sync Branch & Draft Markers
  useEffect(() => {
    if (useGoogle || !leafletBranchGroupRef.current) return;
    const group = leafletBranchGroupRef.current;
    group.clearLayers();

    if (showBranches) {
      branches.forEach((b) => {
        if (!Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return;
        const meta = STORE_TYPE_META[b.store_type] ?? STORE_TYPE_META.OTHER;
        const isSelected = selectedBranchId === b.id;
        const isDrag = draggableBranchId === b.id;

        const icon = L.divIcon({
          className: "jeebli-map-pin",
          html: buildMarkerSvg(b.store_type, meta.color, b.is_paused, isSelected),
          iconSize: [44, 54],
          iconAnchor: [22, 52],
          popupAnchor: [0, -48],
        });

        const marker = L.marker([b.lat, b.lng], { icon, draggable: isDrag });
        marker.bindTooltip(buildBranchTooltipHtml(b), {
          direction: "top",
          offset: [0, -48],
          opacity: 0.98,
          className: "jeebli-map-tooltip",
        });
        marker.bindPopup(buildBranchPopupHtml(b));
        marker.on("click", () => onSelectBranch?.(b));
        if (isDrag) {
          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            onDragBranchCoords?.(b.id, +pos.lat.toFixed(6), +pos.lng.toFixed(6));
          });
        }
        marker.addTo(group);
        if (isSelected) {
          marker.openPopup();
        }
      });
    }

    if (draftCoords) {
      const draftIcon = L.divIcon({
        className: "jeebli-map-pin",
        html: `
          <svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 36 44">
            <path d="M18 2C9.7 2 3 8.7 3 17c0 10.6 15 25 15 25s15-14.4 15-25C33 8.7 26.3 2 18 2z"
                  fill="#FFC700" stroke="#FFFFFF" stroke-width="3"/>
            <circle cx="18" cy="17" r="6" fill="#0D1B3E"/>
          </svg>
        `,
        iconSize: [40, 48],
        iconAnchor: [20, 46],
      });
      const draftMarker = L.marker([draftCoords.lat, draftCoords.lng], {
        icon: draftIcon,
        draggable: true,
      });
      draftMarker.bindTooltip("اسحب لتعديل الإحداثيات", { direction: "top" });
      draftMarker.on("dragend", () => {
        const pos = draftMarker.getLatLng();
        onPickLocation?.(+pos.lat.toFixed(6), +pos.lng.toFixed(6));
      });
      draftMarker.addTo(group);
    }
  }, [
    useGoogle,
    branches,
    showBranches,
    selectedBranchId,
    draftCoords,
    draggableBranchId,
    onSelectBranch,
    onPickLocation,
    onDragBranchCoords,
  ]);

  // Sync Customer Location Markers in Leaflet
  useEffect(() => {
    if (useGoogle || !leafletCustomerGroupRef.current) return;
    const group = leafletCustomerGroupRef.current;
    group.clearLayers();
    if (!showCustomers) return;

    customers.forEach((c) => {
      if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
      const isSelected = selectedCustomerId === c.id;
      const isDrag = draggableCustomerId === c.id;

      const icon = L.divIcon({
        className: "jeebli-map-pin",
        html: buildCustomerMarkerSvg(isSelected, c.is_active),
        iconSize: [44, 54],
        iconAnchor: [22, 52],
        popupAnchor: [0, -48],
      });

      const marker = L.marker([c.lat, c.lng], { icon, draggable: isDrag });
      marker.bindTooltip(buildCustomerTooltipHtml(c), {
        direction: "top",
        offset: [0, -48],
        opacity: 0.98,
        className: "jeebli-map-tooltip",
      });
      marker.bindPopup(buildCustomerPopupHtml(c));
      marker.on("click", () => onSelectCustomer?.(c));
      if (isDrag) {
        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          onDragCustomerCoords?.(c.id, +pos.lat.toFixed(6), +pos.lng.toFixed(6));
        });
      }
      marker.addTo(group);
      if (isSelected) {
        marker.openPopup();
      }
    });
  }, [
    useGoogle,
    customers,
    showCustomers,
    selectedCustomerId,
    draggableCustomerId,
    onSelectCustomer,
    onDragCustomerCoords,
  ]);

  // Smooth Incremental Sync for Live Riders & Movement Trails
  useEffect(() => {
    if (useGoogle || !leafletRiderGroupRef.current || !leafletTrailGroupRef.current) return;
    const riderGroup = leafletRiderGroupRef.current;
    const trailGroup = leafletTrailGroupRef.current;

    trailGroup.clearLayers();

    if (!showRiders) {
      riderGroup.clearLayers();
      riderMarkersMapRef.current.clear();
      return;
    }

    const activeIds = new Set<string>();
    riders.forEach((r) => {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
      activeIds.add(r.id);

      const color = getRiderColor(r);
      if (showTrails && r.trail && r.trail.length >= 2) {
        L.polyline(r.trail, {
          color,
          weight: selectedRiderId === r.id ? 4.5 : 3,
          opacity: 0.78,
          dashArray: "7 6",
        }).addTo(trailGroup);
      }

      const icon = L.divIcon({
        className: "jeebli-rider-pin",
        html: buildRiderSvg(r, selectedRiderId === r.id),
        iconSize: [56, 56],
        iconAnchor: [28, 28],
        popupAnchor: [0, -26],
      });

      const tooltipHtml = buildRiderTooltipHtml(r);
      const existing = riderMarkersMapRef.current.get(r.id);
      if (existing) {
        existing.setLatLng([r.lat, r.lng]);
        existing.setIcon(icon);
        existing.setTooltipContent(tooltipHtml);
        existing.setPopupContent(buildRiderPopupHtml(r));
        if (selectedRiderId === r.id) {
          existing.openPopup();
        }
      } else {
        const marker = L.marker([r.lat, r.lng], { icon });
        marker.bindTooltip(tooltipHtml, {
          direction: "top",
          offset: [0, -24],
          opacity: 0.98,
          className: "jeebli-map-tooltip",
        });
        marker.bindPopup(buildRiderPopupHtml(r));
        marker.on("click", () => onSelectRider?.(r));
        marker.addTo(riderGroup);
        riderMarkersMapRef.current.set(r.id, marker);
        if (selectedRiderId === r.id) {
          marker.openPopup();
        }
      }
    });

    // Remove riders no longer present
    Array.from(riderMarkersMapRef.current.entries()).forEach(([rid, marker]) => {
      if (!activeIds.has(rid)) {
        riderGroup.removeLayer(marker);
        riderMarkersMapRef.current.delete(rid);
      }
    });
  }, [useGoogle, riders, showRiders, showTrails, selectedRiderId, onSelectRider]);

  // Search Spotlight Pin
  useEffect(() => {
    if (useGoogle || !leafletHighlightGroupRef.current) return;
    const group = leafletHighlightGroupRef.current;
    group.clearLayers();
    if (!searchHighlight) return;

    const icon = L.divIcon({
      className: "jeebli-spotlight-pin",
      html: `
        <svg xmlns="http://www.w3.org/2000/svg" width="44" height="52" viewBox="0 0 44 52">
          <circle cx="22" cy="44" r="7" fill="#FFC700" opacity="0.35" class="rider-pulse-ring"/>
          <path d="M22 4C12.6 4 5 11.6 5 21c0 12.2 17 25 17 25s17-12.8 17-25C39 11.6 31.4 4 22 4z"
                fill="#0D1B3E" stroke="#FFC700" stroke-width="3.2"/>
          <circle cx="22" cy="21" r="6.5" fill="#FFC700"/>
        </svg>
      `,
      iconSize: [44, 52],
      iconAnchor: [22, 48],
      popupAnchor: [0, -44],
    });
    const m = L.marker([searchHighlight.lat, searchHighlight.lng], { icon });
    m.bindTooltip(
      `<div dir="rtl" style="font-family:Cairo,sans-serif;"><strong style="color:#FFC700;">${escapeHtml(searchHighlight.title)}</strong></div>`,
      { direction: "top", offset: [0, -44], opacity: 0.98, className: "jeebli-map-tooltip" }
    );
    m.bindPopup(
      `<div dir="rtl" style="font-family:Cairo,sans-serif; color:#0D1B3E;">
        <strong style="font-size:13.5px;">${escapeHtml(searchHighlight.title)}</strong>
        ${searchHighlight.subtitle ? `<div style="font-size:11.5px; color:#475569; margin-top:2px;">${escapeHtml(searchHighlight.subtitle)}</div>` : ""}
      </div>`
    );
    m.addTo(group);
    m.openPopup();
  }, [useGoogle, searchHighlight]);

  return (
    <div style={{ position: "relative", width: "100%", height: `${height}px`, borderRadius: "14px", overflow: "hidden" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />
      {googleFailed && (
        <div
          style={{
            position: "absolute",
            bottom: 58,
            insetInlineStart: 14,
            zIndex: 425,
            background: "rgba(185, 28, 28, 0.92)",
            color: "#FFFFFF",
            padding: "6px 12px",
            borderRadius: "10px",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          تعذر تحميل Google Maps بالمفتاح الحالي — تم التحويل تلقائياً إلى خريطة الأقمار الصناعية.
        </div>
      )}
    </div>
  );
}
