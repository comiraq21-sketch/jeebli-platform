import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bike,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Search,
  Store,
  Users,
  X,
} from "lucide-react";

import { api } from "../api/client";
import type {
  MapBranchMarker,
  MapCustomerMarker,
  MapRiderMarker,
  MapSearchPlaceResult,
  MapSearchResponse,
} from "../types/api";

const RECENT_STORAGE_KEY = "jeebli_map_recent_searches";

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
  if (t === "restaurant" || t === "cafe" || t === "fast_food" || t === "middle eastern food") return "مطعم";
  if (t === "mall" || t === "supermarket" || t === "shop" || t === "grocery") return "سوق / متجر";
  if (t === "university" || t === "school") return "تعليمي";
  return "موقع في العراق";
}

function zoomForPlaceType(type: string): number {
  const t = (type || "").toLowerCase();
  if (["road", "street", "residential", "pedestrian", "primary", "secondary", "restaurant", "cafe", "fast_food", "supermarket", "shop", "mall", "grocery", "school", "university"].includes(t)) {
    return 16;
  }
  if (["suburb", "neighbourhood", "neighborhood", "quarter", "district", "subdistrict"].includes(t)) {
    return 14;
  }
  if (["city", "town", "village", "county"].includes(t)) {
    return 13;
  }
  return 12;
}

async function searchIraqPlacesDirect(query: string): Promise<MapSearchPlaceResult[]> {
  const results: MapSearchPlaceResult[] = [];
  const isDup = (lat: number, lng: number) =>
    results.some((p) => Math.abs(p.lat - lat) < 0.0015 && Math.abs(p.lng - lng) < 0.0015);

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
    arcgisRes.value.candidates.forEach((cand: any, idx: number) => {
      const lat = Number(cand?.location?.y);
      const lng = Number(cand?.location?.x);
      if (!inIraq(lat, lng) || isDup(lat, lng)) return;
      const attrs = cand?.attributes || {};
      const title = String(attrs.PlaceName || cand.address || query).trim();
      const addr = String(attrs.Place_addr || cand.address || "العراق").trim();
      const pType = String(attrs.Type || "place");
      results.push({
        id: `arcgis-fb-${idx}-${lat.toFixed(4)}`,
        title,
        subtitle: addr !== title ? addr : [attrs.City, attrs.Region, "العراق"].filter(Boolean).join("، "),
        display_name: addr || title,
        category: "place",
        type: pType,
        lat: +lat.toFixed(6),
        lng: +lng.toFixed(6),
        zoom: zoomForPlaceType(pType),
      });
    });
  }

  if (photonRes.status === "fulfilled" && photonRes.value && Array.isArray(photonRes.value.features)) {
    photonRes.value.features.forEach((feat: any, idx: number) => {
      const coords = feat?.geometry?.coordinates;
      const props = feat?.properties || {};
      const cc = String(props.countrycode || "").toUpperCase();
      if (cc && cc !== "IQ") return;
      if (!Array.isArray(coords) || coords.length < 2) return;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!inIraq(lat, lng) || isDup(lat, lng)) return;
      const title = String(props.name || props.city || props.state || query).trim();
      const subParts = [props.district, props.city, props.county, props.state, "العراق"].filter(
        (v) => v && String(v).trim() !== title
      );
      const subtitle = Array.from(new Set(subParts.map((v) => String(v).trim()))).slice(0, 3).join("، ");
      const pType = String(props.osm_value || props.type || "place");
      results.push({
        id: `photon-fb-${props.osm_id || idx}-${lat.toFixed(4)}`,
        title,
        subtitle: subtitle || "العراق",
        display_name: `${title}، ${subtitle || "العراق"}`,
        category: String(props.osm_key || "place"),
        type: pType,
        lat: +lat.toFixed(6),
        lng: +lng.toFixed(6),
        zoom: zoomForPlaceType(pType),
      });
    });
  }

  return results.slice(0, 12);
}

const QUICK_GOVERNORATES: MapSearchPlaceResult[] = [
  { id: "gov-1", title: "بغداد", subtitle: "محافظة بغداد، العراق", display_name: "بغداد، العراق", category: "place", type: "governorate", lat: 33.3152, lng: 44.3661, zoom: 12 },
  { id: "gov-2", title: "البصرة", subtitle: "محافظة البصرة، العراق", display_name: "البصرة، العراق", category: "place", type: "governorate", lat: 30.5085, lng: 47.7804, zoom: 12 },
  { id: "gov-3", title: "نينوى", subtitle: "الموصل — محافظة نينوى، العراق", display_name: "نينوى، العراق", category: "place", type: "governorate", lat: 36.3489, lng: 43.1577, zoom: 11 },
  { id: "gov-4", title: "أربيل", subtitle: "محافظة أربيل، العراق", display_name: "أربيل، العراق", category: "place", type: "governorate", lat: 36.1911, lng: 44.0092, zoom: 12 },
  { id: "gov-5", title: "النجف", subtitle: "محافظة النجف الأشرف، العراق", display_name: "النجف، العراق", category: "place", type: "governorate", lat: 32.0000, lng: 44.3360, zoom: 11 },
  { id: "gov-6", title: "كربلاء", subtitle: "محافظة كربلاء المقدسة، العراق", display_name: "كربلاء، العراق", category: "place", type: "governorate", lat: 32.6160, lng: 44.0249, zoom: 11 },
  { id: "gov-7", title: "كركوك", subtitle: "محافظة كركوك، العراق", display_name: "كركوك، العراق", category: "place", type: "governorate", lat: 35.4681, lng: 44.3922, zoom: 11 },
  { id: "gov-8", title: "السليمانية", subtitle: "محافظة السليمانية، العراق", display_name: "السليمانية، العراق", category: "place", type: "governorate", lat: 35.5650, lng: 45.4329, zoom: 11 },
  { id: "gov-9", title: "دهوك", subtitle: "محافظة دهوك، العراق", display_name: "دهوك، العراق", category: "place", type: "governorate", lat: 36.8671, lng: 42.9885, zoom: 11 },
  { id: "gov-10", title: "الأنبار", subtitle: "الرمادي — محافظة الأنبار، العراق", display_name: "الأنبار، العراق", category: "place", type: "governorate", lat: 33.4258, lng: 43.2992, zoom: 11 },
  { id: "gov-11", title: "بابل", subtitle: "الحلة — محافظة بابل، العراق", display_name: "بابل، العراق", category: "place", type: "governorate", lat: 32.4722, lng: 44.4217, zoom: 11 },
  { id: "gov-12", title: "ديالى", subtitle: "بعقوبة — محافظة ديالى، العراق", display_name: "ديالى، العراق", category: "place", type: "governorate", lat: 33.7481, lng: 44.6436, zoom: 11 },
  { id: "gov-13", title: "ذي قار", subtitle: "الناصرية — محافظة ذي قار، العراق", display_name: "ذي قار، العراق", category: "place", type: "governorate", lat: 31.0439, lng: 46.2575, zoom: 11 },
  { id: "gov-14", title: "صلاح الدين", subtitle: "تكريت — محافظة صلاح الدين، العراق", display_name: "صلاح الدين، العراق", category: "place", type: "governorate", lat: 34.6158, lng: 43.6786, zoom: 11 },
  { id: "gov-15", title: "القادسية", subtitle: "الديوانية — محافظة القادسية، العراق", display_name: "القادسية، العراق", category: "place", type: "governorate", lat: 31.9929, lng: 44.9255, zoom: 11 },
  { id: "gov-16", title: "المثنى", subtitle: "السماوة — محافظة المثنى، العراق", display_name: "المثنى، العراق", category: "place", type: "governorate", lat: 31.3320, lng: 45.2944, zoom: 11 },
  { id: "gov-17", title: "ميسان", subtitle: "العمارة — محافظة ميسان، العراق", display_name: "ميسان، العراق", category: "place", type: "governorate", lat: 31.8356, lng: 47.1448, zoom: 11 },
  { id: "gov-18", title: "واسط", subtitle: "الكوت — محافظة واسط، العراق", display_name: "واسط، العراق", category: "place", type: "governorate", lat: 32.5128, lng: 45.8182, zoom: 11 },
];

type SearchScope = "all" | "places" | "branches" | "riders" | "customers";

type FlatOption =
  | { kind: "coordinate"; item: MapSearchPlaceResult }
  | { kind: "branch"; item: MapBranchMarker }
  | { kind: "customer"; item: MapCustomerMarker }
  | { kind: "rider"; item: MapRiderMarker }
  | { kind: "place"; item: MapSearchPlaceResult };

interface MapSearchBarProps {
  branches: MapBranchMarker[];
  riders: MapRiderMarker[];
  customers?: MapCustomerMarker[];
  onSelectBranch: (branch: MapBranchMarker) => void;
  onSelectRider: (rider: MapRiderMarker) => void;
  onSelectCustomer?: (customer: MapCustomerMarker) => void;
  onSelectPlace: (place: MapSearchPlaceResult) => void;
  onAddStoreAtPlace: (place: MapSearchPlaceResult) => void;
}

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(query: string) {
  const q = query.trim();
  if (!q) return;
  try {
    const next = [q, ...loadRecent().filter((item) => item !== q)].slice(0, 5);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function MapSearchBar({
  branches,
  riders,
  customers = [],
  onSelectBranch,
  onSelectRider,
  onSelectCustomer,
  onSelectPlace,
  onAddStoreAtPlace,
}: MapSearchBarProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("all");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [remote, setRemote] = useState<MapSearchResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recent, setRecent] = useState<string[]>(() => loadRecent());

  const rootRef = useRef<HTMLDivElement | null>(null);
  const reqIdRef = useRef(0);

  const localMatches = useMemo(() => {
    const q = normalizeAr(query);
    if (!q) {
      return {
        branches: [] as MapBranchMarker[],
        riders: [] as MapRiderMarker[],
        customers: [] as MapCustomerMarker[],
        govs: [] as MapSearchPlaceResult[],
      };
    }
    const matchedBranches =
      scope === "all" || scope === "branches"
        ? branches
            .filter((b) =>
              normalizeAr(`${b.store_name} ${b.store_name_en} ${b.branch_name} ${b.city} ${b.address}`).includes(q)
            )
            .slice(0, 6)
        : [];
    const matchedRiders =
      scope === "all" || scope === "riders"
        ? riders
            .filter((r) => normalizeAr(`${r.name} ${r.phone} ${r.city_name} ${r.plate_number}`).includes(q))
            .slice(0, 6)
        : [];
    const matchedCustomers =
      scope === "all" || scope === "customers"
        ? customers
            .filter((c) => normalizeAr(`${c.name} ${c.phone} ${c.city_name} ${c.address}`).includes(q))
            .slice(0, 6)
        : [];
    const matchedGovs =
      scope === "all" || scope === "places"
        ? QUICK_GOVERNORATES.filter((g) => normalizeAr(`${g.title} ${g.subtitle}`).includes(q)).slice(0, 4)
        : [];
    return {
      branches: matchedBranches,
      riders: matchedRiders,
      customers: matchedCustomers,
      govs: matchedGovs,
    };
  }, [query, scope, branches, riders, customers]);

  async function executeSearch(searchTerm: string, searchScope: SearchScope) {
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      setRemote(null);
      setLoading(false);
      return;
    }
    const id = ++reqIdRef.current;
    setLoading(true);
    let backendRes: MapSearchResponse | null = null;
    try {
      backendRes = await api.searchMap(trimmed, searchScope);
    } catch {
      backendRes = null;
    }

    let finalRes: MapSearchResponse | null = backendRes;
    const needsPlaceFallback =
      (searchScope === "all" || searchScope === "places") &&
      trimmed.length >= 2 &&
      (!backendRes || (!backendRes.coordinates?.length && !backendRes.places?.length));

    if (needsPlaceFallback) {
      const fbPlaces = await searchIraqPlacesDirect(trimmed).catch(() => []);
      if (fbPlaces.length > 0) {
        finalRes = {
          query: trimmed,
          coordinates: backendRes?.coordinates ?? [],
          branches: backendRes?.branches ?? [],
          riders: backendRes?.riders ?? [],
          customers: backendRes?.customers ?? [],
          places: [...(backendRes?.places ?? []), ...fbPlaces],
        };
      }
    }

    if (id === reqIdRef.current) {
      setRemote(finalRes);
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    if (!query.trim()) {
      setRemote(null);
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void executeSearch(query, scope);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [query, scope, open]);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const mergedCoordinates = remote?.coordinates ?? [];
  const mergedBranches = useMemo(() => {
    if (!remote?.branches?.length) return localMatches.branches;
    const seen = new Set(remote.branches.map((b) => b.id));
    return [...remote.branches, ...localMatches.branches.filter((b) => !seen.has(b.id))].slice(0, 8);
  }, [remote, localMatches.branches]);

  const mergedRiders = useMemo(() => {
    if (!remote?.riders?.length) return localMatches.riders;
    const seen = new Set(remote.riders.map((r) => r.id));
    return [...remote.riders, ...localMatches.riders.filter((r) => !seen.has(r.id))].slice(0, 8);
  }, [remote, localMatches.riders]);

  const mergedCustomers = useMemo(() => {
    const remoteCusts = remote?.customers ?? [];
    if (!remoteCusts.length) return localMatches.customers;
    const seen = new Set(remoteCusts.map((c) => c.id));
    return [...remoteCusts, ...localMatches.customers.filter((c) => !seen.has(c.id))].slice(0, 8);
  }, [remote, localMatches.customers]);

  const mergedPlaces = useMemo(() => {
    const list: MapSearchPlaceResult[] = [];
    const pushUnique = (p: MapSearchPlaceResult) => {
      if (!inIraq(p.lat, p.lng)) return;
      const dup = list.some(
        (x) => x.id === p.id || (Math.abs(x.lat - p.lat) < 0.0015 && Math.abs(x.lng - p.lng) < 0.0015)
      );
      if (!dup) list.push(p);
    };
    (remote?.places ?? []).forEach(pushUnique);
    localMatches.govs.forEach(pushUnique);
    return list.slice(0, 15);
  }, [remote?.places, localMatches.govs]);

  const flatOptions: FlatOption[] = useMemo(() => {
    const list: FlatOption[] = [];
    mergedCoordinates.forEach((item) => list.push({ kind: "coordinate", item }));
    mergedBranches.forEach((item) => list.push({ kind: "branch", item }));
    mergedCustomers.forEach((item) => list.push({ kind: "customer", item }));
    mergedRiders.forEach((item) => list.push({ kind: "rider", item }));
    mergedPlaces.forEach((item) => list.push({ kind: "place", item }));
    return list;
  }, [mergedCoordinates, mergedBranches, mergedCustomers, mergedRiders, mergedPlaces]);

  useEffect(() => {
    setActiveIndex(flatOptions.length > 0 ? 0 : -1);
  }, [flatOptions.length, query]);

  function pickOption(opt: FlatOption) {
    if (query.trim()) {
      saveRecent(query.trim());
      setRecent(loadRecent());
    }
    setOpen(false);
    if (opt.kind === "branch") {
      onSelectBranch(opt.item);
    } else if (opt.kind === "customer") {
      onSelectCustomer?.(opt.item);
    } else if (opt.kind === "rider") {
      onSelectRider(opt.item);
    } else {
      onSelectPlace(opt.item);
    }
  }

  function handleSearchSubmit() {
    const trimmed = query.trim();
    if (!trimmed) {
      setOpen(true);
      return;
    }
    saveRecent(trimmed);
    setRecent(loadRecent());
    if (activeIndex >= 0 && flatOptions[activeIndex]) {
      pickOption(flatOptions[activeIndex]);
      return;
    }
    void executeSearch(trimmed, scope);
    setOpen(true);
  }

  let cursor = 0;

  return (
    <div ref={rootRef} className="map-search-wrapper">
      <div className="map-search-panel">
        {/* Main Input Row */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Search size={17} color="#FFC700" style={{ flexShrink: 0, marginInlineStart: "4px" }} />
          <input
            className="map-search-input"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) =>
                  flatOptions.length ? (prev + 1) % flatOptions.length : -1
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) =>
                  flatOptions.length ? (prev - 1 + flatOptions.length) % flatOptions.length : -1
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                handleSearchSubmit();
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder="ابحث عن أي مدينة، قضاء، حي، شارع، مطعم، سوق، أو معلم في العراق..."
          />
          {loading && (
            <Loader2
              size={15}
              color="#FFC700"
              style={{ flexShrink: 0 }}
            />
          )}
          {query && (
            <button
              type="button"
              title="مسح البحث"
              className="icon-action-btn"
              style={{ width: "28px", height: "28px" }}
              onClick={() => {
                setQuery("");
                setRemote(null);
              }}
            >
              <X size={13} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-yellow"
            style={{ padding: "6px 14px", fontSize: "12.5px", borderRadius: "9px", flexShrink: 0 }}
            onClick={handleSearchSubmit}
          >
            بحث
          </button>
        </div>

        {/* Scope Filter Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            flexWrap: "wrap",
            borderTop: "1px solid var(--border-subtle)",
            paddingTop: "6px",
          }}
        >
          <span style={{ fontSize: "11.5px", color: "var(--text-secondary)", fontWeight: 700 }}>
            نطاق البحث:
          </span>
          {(
            [
              { code: "all", label: "الكل" },
              { code: "places", label: "أماكن وشوارع" },
              { code: "branches", label: "مطاعم وأسواق" },
              { code: "customers", label: "العملاء" },
              { code: "riders", label: "مندوبون" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.code}
              type="button"
              className={`btn ${scope === tab.code ? "btn-yellow" : "btn-ghost"}`}
              style={{
                padding: "3px 10px",
                fontSize: "11.5px",
                borderRadius: "8px",
              }}
              onClick={() => {
                setScope(tab.code);
                setOpen(true);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Floating Suggestions Dropdown (Over Map Only When Open) */}
      {open && (
        <div className="map-search-dropdown-floating">
          {!query.trim() ? (
            <div style={{ padding: "10px 12px 12px" }}>
              {recent.length > 0 && (
                <div style={{ marginBottom: "10px" }}>
                  <div className="map-search-section-title" style={{ paddingInline: 2 }}>
                    <Clock size={11} style={{ verticalAlign: "middle" }} /> عمليات البحث الأخيرة
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", padding: "3px 0" }}>
                    {recent.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className="btn btn-ghost"
                        style={{
                          borderRadius: "999px",
                          padding: "3px 11px",
                          fontSize: "11.5px",
                        }}
                        onClick={() => {
                          setQuery(r);
                          void executeSearch(r, scope);
                        }}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="map-search-section-title" style={{ paddingInline: 2 }}>
                <Compass size={11} style={{ verticalAlign: "middle" }} /> انتقال سريع لمحافظات العراق (18 محافظة)
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "5px" }}>
                {QUICK_GOVERNORATES.map((gov) => (
                  <button
                    key={gov.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectPlace(gov);
                    }}
                    style={{
                      border: "1px solid var(--border-gold)",
                      background: "rgba(255, 199, 0, 0.12)",
                      color: "var(--text-primary)",
                      borderRadius: "8px",
                      padding: "4px 10px",
                      fontSize: "11.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {gov.title}
                  </button>
                ))}
              </div>
            </div>
          ) : flatOptions.length === 0 && !loading ? (
            <div style={{ padding: "18px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
              لم يتم العثور على نتائج مطابقة لـ «{query}»
            </div>
          ) : (
            <>
              {mergedCoordinates.length > 0 && (
                <div>
                  <div className="map-search-section-title">إحداثيات جغرافية</div>
                  {mergedCoordinates.map((c) => {
                    const idx = cursor++;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`map-search-item ${activeIndex === idx ? "active" : ""}`}
                        onClick={() => pickOption({ kind: "coordinate", item: c })}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <Navigation size={15} color="#FFC700" />
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: 700 }}>{c.title}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{c.subtitle}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {mergedBranches.length > 0 && (
                <div>
                  <div className="map-search-section-title">مطاعم وأسواق جيبلي ({mergedBranches.length})</div>
                  {mergedBranches.map((b) => {
                    const idx = cursor++;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`map-search-item ${activeIndex === idx ? "active" : ""}`}
                        onClick={() => pickOption({ kind: "branch", item: b })}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                          <Store size={15} color="#F59E0B" style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "13px", fontWeight: 700 }}>{b.store_name}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                              {b.branch_name} · {b.city} {b.address ? `— ${b.address}` : ""}
                            </div>
                          </div>
                        </div>
                        <span className="status-badge badge-amber" style={{ fontSize: "10.5px", flexShrink: 0 }}>
                          {b.store_type_ar}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mergedCustomers.length > 0 && (
                <div>
                  <div className="map-search-section-title">العملاء على الخريطة ({mergedCustomers.length})</div>
                  {mergedCustomers.map((cu) => {
                    const idx = cursor++;
                    return (
                      <button
                        key={cu.id}
                        type="button"
                        className={`map-search-item ${activeIndex === idx ? "active" : ""}`}
                        onClick={() => pickOption({ kind: "customer", item: cu })}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                          <Users size={15} color="#38BDF8" style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "13px", fontWeight: 700 }}>{cu.name}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                              {cu.phone} · {cu.city_name || "بغداد"}
                              {cu.address ? ` — ${cu.address}` : ""}
                            </div>
                          </div>
                        </div>
                        <span className="status-badge badge-blue" style={{ fontSize: "10.5px", flexShrink: 0 }}>
                          عميل
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mergedRiders.length > 0 && (
                <div>
                  <div className="map-search-section-title">المندوبون ({mergedRiders.length})</div>
                  {mergedRiders.map((r) => {
                    const idx = cursor++;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={`map-search-item ${activeIndex === idx ? "active" : ""}`}
                        onClick={() => pickOption({ kind: "rider", item: r })}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <Bike size={15} color={r.is_online ? "#34D399" : "#94A3B8"} />
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: 700 }}>{r.name}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                              {r.city_name || "بغداد"} · {r.phone}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`status-badge ${r.is_busy ? "badge-amber" : r.is_online ? "badge-green" : "badge-slate"}`}
                          style={{ fontSize: "10.5px" }}
                        >
                          {r.is_busy ? "في توصيل" : r.is_online ? "متصل" : "غير متصل"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mergedPlaces.length > 0 && (
                <div>
                  <div className="map-search-section-title">أماكن وشوارع ومعالم على الخريطة ({mergedPlaces.length})</div>
                  {mergedPlaces.map((p) => {
                    const idx = cursor++;
                    return (
                      <div
                        key={p.id}
                        className={`map-search-item ${activeIndex === idx ? "active" : ""}`}
                        onClick={() => pickOption({ kind: "place", item: p })}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flex: 1 }}>
                          <MapPin size={15} color="#38BDF8" style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "13px", fontWeight: 700 }}>{p.title}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{p.subtitle}</div>
                          </div>
                        </div>
                        <span className="status-badge badge-slate" style={{ fontSize: "10.5px", flexShrink: 0 }}>
                          {placeTypeLabelAr(p.type)}
                        </span>
                        <button
                          type="button"
                          title="إضافة مطعم أو سوق في هذا الموقع"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(false);
                            onAddStoreAtPlace(p);
                          }}
                          style={{
                            border: "1px solid var(--border-gold)",
                            background: "rgba(255, 199, 0, 0.16)",
                            color: "#FFC700",
                            borderRadius: "8px",
                            padding: "4px 9px",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                            flexShrink: 0,
                          }}
                        >
                          <Plus size={12} /> إضافة هنا
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
