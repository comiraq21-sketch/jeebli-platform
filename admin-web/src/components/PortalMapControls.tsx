import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Crosshair,
  GitBranch,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Search,
  X,
} from "lucide-react";

import type { MapBranchMarker } from "../types/api";

export interface PortalMapPlace {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  zoom: number;
  typeLabel: string;
}

const IRAQ_BOUNDS = {
  latMin: 29.0,
  latMax: 37.45,
  lngMin: 38.75,
  lngMax: 48.65,
};

function inIraq(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= IRAQ_BOUNDS.latMin &&
    lat <= IRAQ_BOUNDS.latMax &&
    lng >= IRAQ_BOUNDS.lngMin &&
    lng <= IRAQ_BOUNDS.lngMax
  );
}

function normalizeAr(text: string): string {
  return (text || "")
    .trim()
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ");
}

function placeTypeLabelAr(type: string): string {
  const t = (type || "").toLowerCase();
  if (t === "governorate") return "محافظة";
  if (t === "city" || t === "town" || t === "village" || t === "county") return "مدينة";
  if (t === "district" || t === "subdistrict" || t === "suburb" || t === "neighbourhood" || t === "neighborhood" || t === "quarter") return "منطقة / حي";
  if (t === "street" || t === "road" || t === "residential" || t === "pedestrian" || t === "primary" || t === "secondary") return "شارع";
  if (t === "restaurant" || t === "cafe" || t === "fast_food") return "مطعم";
  if (t === "mall" || t === "supermarket" || t === "shop") return "سوق / متجر";
  if (t === "university" || t === "school") return "تعليمي";
  return "موقع في العراق";
}

function zoomForPlaceType(type: string): number {
  const t = (type || "").toLowerCase();
  if (["road", "street", "residential", "pedestrian", "primary", "secondary", "restaurant", "cafe", "fast_food", "supermarket", "shop", "mall", "school", "university"].includes(t)) {
    return 16;
  }
  if (["suburb", "neighbourhood", "neighborhood", "quarter", "district", "subdistrict"].includes(t)) {
    return 15;
  }
  if (["city", "town", "village", "county"].includes(t)) {
    return 13;
  }
  return 12;
}

const QUICK_PLACES: PortalMapPlace[] = [
  { id: "qp-baghdad", title: "بغداد", subtitle: "محافظة بغداد، العراق", lat: 33.3152, lng: 44.3661, zoom: 12, typeLabel: "محافظة" },
  { id: "qp-mansour", title: "المنصور", subtitle: "بغداد، العراق", lat: 33.3128, lng: 44.3422, zoom: 15, typeLabel: "منطقة / حي" },
  { id: "qp-jamia", title: "حي الجامعة", subtitle: "بغداد، العراق", lat: 33.3219, lng: 44.2981, zoom: 15, typeLabel: "منطقة / حي" },
  { id: "qp-saidiya", title: "السيدية", subtitle: "بغداد، العراق", lat: 33.2494, lng: 44.3536, zoom: 15, typeLabel: "منطقة / حي" },
  { id: "qp-karrada", title: "الكرادة", subtitle: "بغداد، العراق", lat: 33.3026, lng: 44.4265, zoom: 15, typeLabel: "منطقة / حي" },
  { id: "qp-banook", title: "البنوك", subtitle: "بغداد، العراق", lat: 33.3941, lng: 44.4126, zoom: 15, typeLabel: "منطقة / حي" },
  { id: "qp-basra", title: "البصرة", subtitle: "محافظة البصرة، العراق", lat: 30.5085, lng: 47.7804, zoom: 12, typeLabel: "محافظة" },
  { id: "qp-erbil", title: "أربيل", subtitle: "محافظة أربيل، العراق", lat: 36.1911, lng: 44.0092, zoom: 12, typeLabel: "محافظة" },
  { id: "qp-mosul", title: "الموصل", subtitle: "محافظة نينوى، العراق", lat: 36.3489, lng: 43.1577, zoom: 12, typeLabel: "محافظة" },
  { id: "qp-najaf", title: "النجف", subtitle: "محافظة النجف الأشرف، العراق", lat: 32.0, lng: 44.336, zoom: 12, typeLabel: "محافظة" },
  { id: "qp-karbala", title: "كربلاء", subtitle: "محافظة كربلاء المقدسة، العراق", lat: 32.616, lng: 44.0249, zoom: 12, typeLabel: "محافظة" },
];

async function searchIraqPlaces(query: string): Promise<PortalMapPlace[]> {
  const results: PortalMapPlace[] = [];
  const isDup = (lat: number, lng: number) =>
    results.some((p) => Math.abs(p.lat - lat) < 0.0012 && Math.abs(p.lng - lng) < 0.0012);

  const [arcgisRes, photonRes] = await Promise.allSettled([
    fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
        query
      )}&sourceCountry=IRQ&maxLocations=8&outFields=PlaceName,Place_addr,City,Region,Type&langCode=AR&f=json`
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(
        query
      )}&limit=8&bbox=${IRAQ_BOUNDS.lngMin},${IRAQ_BOUNDS.latMin},${IRAQ_BOUNDS.lngMax},${IRAQ_BOUNDS.latMax}`
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (arcgisRes.status === "fulfilled" && arcgisRes.value && Array.isArray(arcgisRes.value.candidates)) {
    arcgisRes.value.candidates.forEach((cand: Record<string, unknown>, idx: number) => {
      const loc = (cand.location || {}) as { x?: number; y?: number };
      const lat = Number(loc.y);
      const lng = Number(loc.x);
      if (!inIraq(lat, lng) || isDup(lat, lng)) return;
      const attrs = (cand.attributes || {}) as Record<string, string>;
      const title = String(attrs.PlaceName || cand.address || query).trim();
      const addr = String(attrs.Place_addr || cand.address || "العراق").trim();
      const pType = String(attrs.Type || "place");
      results.push({
        id: `arcgis-${idx}-${lat.toFixed(4)}`,
        title,
        subtitle: addr !== title ? addr : [attrs.City, attrs.Region, "العراق"].filter(Boolean).join("، "),
        lat: +lat.toFixed(6),
        lng: +lng.toFixed(6),
        zoom: zoomForPlaceType(pType),
        typeLabel: placeTypeLabelAr(pType),
      });
    });
  }

  if (photonRes.status === "fulfilled" && photonRes.value && Array.isArray(photonRes.value.features)) {
    photonRes.value.features.forEach((feat: Record<string, unknown>, idx: number) => {
      const geom = (feat.geometry || {}) as { coordinates?: number[] };
      const props = (feat.properties || {}) as Record<string, string | number>;
      const cc = String(props.countrycode || "").toUpperCase();
      if (cc && cc !== "IQ") return;
      if (!Array.isArray(geom.coordinates) || geom.coordinates.length < 2) return;
      const lng = Number(geom.coordinates[0]);
      const lat = Number(geom.coordinates[1]);
      if (!inIraq(lat, lng) || isDup(lat, lng)) return;
      const title = String(props.name || props.city || props.state || query).trim();
      const subParts = [props.district, props.city, props.county, props.state, "العراق"].filter(
        (v) => v && String(v).trim() !== title
      );
      const subtitle = Array.from(new Set(subParts.map((v) => String(v).trim()))).slice(0, 3).join("، ");
      const pType = String(props.osm_value || props.type || "place");
      results.push({
        id: `photon-${props.osm_id || idx}-${lat.toFixed(4)}`,
        title,
        subtitle: subtitle || "العراق",
        lat: +lat.toFixed(6),
        lng: +lng.toFixed(6),
        zoom: zoomForPlaceType(pType),
        typeLabel: placeTypeLabelAr(pType),
      });
    });
  }

  return results.slice(0, 10);
}

async function reverseGeocodeIraq(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${lng},${lat}&langCode=AR&f=json`
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data?.address?.Match_addr || data?.address?.LongLabel || data?.address?.ShortLabel;
      if (addr && typeof addr === "string") return addr;
    }
  } catch {
    // ignore
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

interface PortalMapControlsProps {
  branches?: MapBranchMarker[];
  placeholder?: string;
  compact?: boolean;
  onSelectPlace: (place: PortalMapPlace) => void;
  onSelectBranch?: (branch: MapBranchMarker) => void;
  onAddBranchAtPlace?: (place: PortalMapPlace) => void;
  onLocateUser: (coords: { lat: number; lng: number; address?: string }) => void;
  onLocateError?: (message: string) => void;
}

export const PortalMapControls: React.FC<PortalMapControlsProps> = ({
  branches = [],
  placeholder = "ابحث عن منطقة، حي، شارع، فرع، أو إحداثيات (مثلاً: حي الجامعة، السيدية، المنصور...)",
  compact = false,
  onSelectPlace,
  onSelectBranch,
  onAddBranchAtPlace,
  onLocateUser,
  onLocateError,
}) => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [remotePlaces, setRemotePlaces] = useState<PortalMapPlace[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const reqIdRef = useRef(0);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Parse direct coordinates like "33.3152, 44.3661"
  const coordinateMatch = useMemo<PortalMapPlace | null>(() => {
    const m = query.trim().match(/^(-?\d{1,2}\.\d+)\s*[,،\s]\s*(-?\d{1,3}\.\d+)$/);
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return null;
    }
    return {
      id: `coord-${lat}-${lng}`,
      title: `إحداثيات مباشرة: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      subtitle: "انتقال مباشر إلى النقطة المحددة",
      lat: +lat.toFixed(6),
      lng: +lng.toFixed(6),
      zoom: 16,
      typeLabel: "إحداثيات",
    };
  }, [query]);

  // Local branch & quick-place matches
  const localMatches = useMemo(() => {
    const q = normalizeAr(query);
    if (!q) {
      return {
        branches: branches.slice(0, 4),
        quick: QUICK_PLACES.slice(0, 6),
      };
    }
    const matchedBranches = branches
      .filter((br) => {
        const hay = normalizeAr(`${br.branch_name} ${br.store_name} ${br.city} ${br.district || ""} ${br.address}`);
        return hay.includes(q);
      })
      .slice(0, 5);
    const matchedQuick = QUICK_PLACES.filter((p) => {
      const hay = normalizeAr(`${p.title} ${p.subtitle}`);
      return hay.includes(q);
    }).slice(0, 5);
    return { branches: matchedBranches, quick: matchedQuick };
  }, [query, branches]);

  // Dynamic remote search with debounce
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || coordinateMatch) {
      setRemotePlaces([]);
      setSearching(false);
      return;
    }
    const currentReq = ++reqIdRef.current;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchIraqPlaces(trimmed);
        if (reqIdRef.current === currentReq) {
          setRemotePlaces(res);
        }
      } catch {
        if (reqIdRef.current === currentReq) {
          setRemotePlaces([]);
        }
      } finally {
        if (reqIdRef.current === currentReq) {
          setSearching(false);
        }
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [query, coordinateMatch]);

  // Merged deduplicated places list
  const mergedPlaces = useMemo(() => {
    const out: PortalMapPlace[] = [];
    const seen = (lat: number, lng: number) =>
      out.some((p) => Math.abs(p.lat - lat) < 0.0012 && Math.abs(p.lng - lng) < 0.0012);
    if (coordinateMatch) out.push(coordinateMatch);
    for (const p of localMatches.quick) {
      if (!seen(p.lat, p.lng)) out.push(p);
    }
    for (const p of remotePlaces) {
      if (!seen(p.lat, p.lng)) out.push(p);
    }
    return out.slice(0, 10);
  }, [coordinateMatch, localMatches.quick, remotePlaces]);

  type FlatOption =
    | { kind: "branch"; branch: MapBranchMarker }
    | { kind: "place"; place: PortalMapPlace };

  const flatOptions = useMemo<FlatOption[]>(() => {
    const list: FlatOption[] = [];
    if (query.trim()) {
      localMatches.branches.forEach((b) => list.push({ kind: "branch", branch: b }));
    }
    mergedPlaces.forEach((p) => list.push({ kind: "place", place: p }));
    return list;
  }, [query, localMatches.branches, mergedPlaces]);

  function handleChooseOption(opt: FlatOption) {
    if (opt.kind === "branch") {
      setQuery(opt.branch.branch_name);
      setOpen(false);
      onSelectBranch?.(opt.branch);
    } else {
      setQuery(opt.place.title);
      setOpen(false);
      onSelectPlace(opt.place);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, flatOptions.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatOptions[activeIndex >= 0 ? activeIndex : 0];
      if (target) handleChooseOption(target);
    }
  }

  function handleLocateMe() {
    if (!navigator.geolocation) {
      onLocateError?.("المتصفح الحالي لا يدعم خدمة تحديد الموقع الجغرافي (GPS).");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = +pos.coords.latitude.toFixed(6);
        const lng = +pos.coords.longitude.toFixed(6);
        const address = await reverseGeocodeIraq(lat, lng);
        setLocating(false);
        setQuery(address);
        setOpen(false);
        onLocateUser({ lat, lng, address });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          onLocateError?.("تم رفض إذن الوصول للموقع. يرجى السماح للمتصفح بتحديد موقعك الحالي.");
        } else if (err.code === err.TIMEOUT) {
          onLocateError?.("انتهت مهلة تحديد الموقع. تأكد من تفعيل خدمة الموقع وحاول مرة أخرى.");
        } else {
          onLocateError?.("تعذر تحديد موقعك الحالي حالياً. يرجى المحاولة مجدداً.");
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  return (
    <div
      ref={rootRef}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "stretch",
        gap: "8px",
        flexWrap: "wrap",
        marginBottom: compact ? "8px" : "12px",
        zIndex: 500,
      }}
    >
      {/* Dynamic Search Input Box */}
      <div style={{ position: "relative", flex: "1 1 260px", minWidth: "220px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: compact ? "42px" : "46px",
            borderRadius: "13px",
            border: open ? "1.5px solid #FFC700" : "1.5px solid #CBD5E1",
            background: "#FFFFFF",
            boxShadow: open
              ? "0 0 0 4px rgba(255,199,0,0.18), 0 8px 22px rgba(10,35,81,0.10)"
              : "0 2px 8px rgba(15,23,42,0.05)",
            padding: "0 12px",
            gap: "8px",
            transition: "border-color 0.18s ease, box-shadow 0.18s ease",
          }}
        >
          {searching ? (
            <Loader2 size={17} color="#0A2351" style={{ flexShrink: 0, animation: "spin 1s linear infinite" }} />
          ) : (
            <Search size={17} color="#0A2351" style={{ flexShrink: 0 }} />
          )}

          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(-1);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            style={{
              flex: 1,
              minWidth: 0,
              border: "none",
              outline: "none",
              background: "transparent",
              fontSize: compact ? "12.5px" : "13.5px",
              fontWeight: 600,
              color: "#0F172A",
              fontFamily: "inherit",
            }}
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setRemotePlaces([]);
                setActiveIndex(-1);
              }}
              aria-label="مسح البحث"
              style={{
                width: "26px",
                height: "26px",
                borderRadius: "8px",
                border: "none",
                background: "#F1F5F9",
                color: "#475569",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <X size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(true);
              if (flatOptions[0]) handleChooseOption(flatOptions[0]);
            }}
            style={{
              height: compact ? "30px" : "32px",
              padding: "0 12px",
              borderRadius: "9px",
              border: "none",
              background: "linear-gradient(135deg, #0A2351, #1E3A8A)",
              color: "#FFC700",
              fontSize: "12px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            بحث
          </button>
        </div>

        {/* Dynamic Dropdown Results */}
        {open && (
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              right: 0,
              left: 0,
              background: "#FFFFFF",
              borderRadius: "16px",
              border: "1px solid #E2E8F0",
              boxShadow: "0 18px 46px rgba(10,29,66,0.20)",
              maxHeight: "320px",
              overflowY: "auto",
              zIndex: 1000,
              padding: "8px",
            }}
          >
            {!query.trim() && (
              <div style={{ padding: "6px 8px 8px" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#64748B", marginBottom: "8px", display: "flex", alignItems: "center", gap: "5px" }}>
                  <Compass size={13} color="#D97706" />
                  <span>انتقال سريع لمناطق ومحافظات العراق</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {QUICK_PLACES.map((qp) => (
                    <button
                      key={qp.id}
                      type="button"
                      onClick={() => handleChooseOption({ kind: "place", place: qp })}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "999px",
                        border: "1px solid #E2E8F0",
                        background: "#F8FAFC",
                        color: "#0A2351",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      {qp.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {query.trim() && localMatches.branches.length > 0 && (
              <div style={{ marginBottom: "6px" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#64748B", padding: "4px 8px" }}>
                  فروع مطعمك المطابقة
                </div>
                {localMatches.branches.map((br, i) => {
                  const isActive = activeIndex === i;
                  return (
                    <button
                      key={br.id}
                      type="button"
                      onClick={() => handleChooseOption({ kind: "branch", branch: br })}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "8px 10px",
                        borderRadius: "10px",
                        border: "none",
                        background: isActive ? "#EFF6FF" : "transparent",
                        cursor: "pointer",
                        textAlign: "right",
                        fontFamily: "inherit",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
                        <span style={{ width: "30px", height: "30px", borderRadius: "9px", background: "#FEF3C7", color: "#B45309", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <GitBranch size={15} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#0A1D42" }}>{br.branch_name}</div>
                          <div style={{ fontSize: "11.5px", color: "#64748B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {br.city} {br.district ? `— ${br.district}` : ""} · {br.address}
                          </div>
                        </div>
                      </div>
                      <Navigation size={14} color="#0A2351" style={{ flexShrink: 0 }} />
                    </button>
                  );
                })}
              </div>
            )}

            {query.trim() && (
              <div>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#64748B", padding: "4px 8px", display: "flex", justifyContent: "space-between" }}>
                  <span>نتائج الخريطة في العراق</span>
                  {searching && <span style={{ color: "#2563EB" }}>جارٍ البحث...</span>}
                </div>
                {mergedPlaces.map((pl, idx) => {
                  const flatIdx = localMatches.branches.length + idx;
                  const isActive = activeIndex === flatIdx;
                  return (
                    <div
                      key={pl.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        padding: "7px 8px",
                        borderRadius: "10px",
                        background: isActive ? "#FFFBEB" : "transparent",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleChooseOption({ kind: "place", place: pl })}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: "flex",
                          alignItems: "center",
                          gap: "9px",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          textAlign: "right",
                          padding: 0,
                          fontFamily: "inherit",
                        }}
                      >
                        <span style={{ width: "30px", height: "30px", borderRadius: "9px", background: "#EFF6FF", color: "#1D4ED8", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <MapPin size={15} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#0F172A", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                            <span>{pl.title}</span>
                            <span style={{ fontSize: "10.5px", fontWeight: 800, padding: "1px 7px", borderRadius: "999px", background: "#F1F5F9", color: "#475569" }}>
                              {pl.typeLabel}
                            </span>
                          </div>
                          <div style={{ fontSize: "11.5px", color: "#64748B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {pl.subtitle}
                          </div>
                        </div>
                      </button>

                      {onAddBranchAtPlace && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(false);
                            onAddBranchAtPlace(pl);
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "5px 9px",
                            borderRadius: "8px",
                            border: "1px solid #FDE68A",
                            background: "#FFFBEB",
                            color: "#92400E",
                            fontSize: "11px",
                            fontWeight: 800,
                            cursor: "pointer",
                            fontFamily: "inherit",
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                          }}
                        >
                          <Plus size={12} />
                          <span>فرع هنا</span>
                        </button>
                      )}
                    </div>
                  );
                })}

                {!searching && mergedPlaces.length === 0 && localMatches.branches.length === 0 && (
                  <div style={{ padding: "16px", textAlign: "center", fontSize: "12.5px", color: "#64748B" }}>
                    لم يتم العثور على نتائج مطابقة لـ «{query}». جرّب كتابة اسم الحي أو المدينة (مثلاً: المنصور، السيدية، البصرة).
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Locate My Current Position (GPS) Button */}
      <button
        type="button"
        onClick={handleLocateMe}
        disabled={locating}
        title="تحديد موقعك الحالي عبر GPS"
        style={{
          height: compact ? "42px" : "46px",
          padding: compact ? "0 13px" : "0 16px",
          borderRadius: "13px",
          border: "1.5px solid #FDE68A",
          background: locating
            ? "#FEF3C7"
            : "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)",
          color: "#0A1D42",
          fontSize: compact ? "12px" : "13px",
          fontWeight: 900,
          cursor: locating ? "wait" : "pointer",
          fontFamily: "inherit",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "7px",
          whiteSpace: "nowrap",
          boxShadow: "0 2px 8px rgba(245,158,11,0.16)",
        }}
      >
        {locating ? (
          <Loader2 size={16} color="#D97706" style={{ animation: "spin 1s linear infinite" }} />
        ) : (
          <Crosshair size={16} color="#D97706" />
        )}
        <span>{locating ? "جارٍ تحديد موقعك..." : "تحديد موقعي الحالي"}</span>
      </button>
    </div>
  );
};
