import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Maximize2 } from "lucide-react";

import type { DispatchZoneRecord } from "../types/api";

export type ZoneMapLayerMode = "streets" | "satellite" | "dark";

export interface DraftZoneShape {
  name: string;
  shape: "circle" | "polygon";
  lat: number;
  lng: number;
  radiusKm: number;
  polygon: Array<[number, number]>;
}

interface ZoneCircleMapProps {
  zones: DispatchZoneRecord[];
  selectedZoneId: string | null;
  draftZone: DraftZoneShape;
  centerTarget?: { lat: number; lng: number; zoom?: number } | null;
  height?: number;
  onSelectZone: (zone: DispatchZoneRecord) => void;
  onMoveDraftCenter: (lat: number, lng: number) => void;
  onChangeDraftPolygon: (next: Array<[number, number]>) => void;
}

const TILE_URLS: Record<ZoneMapLayerMode, { url: string; attribution: string }> = {
  streets: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "© Esri",
  },
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "© CARTO",
  },
};

const ZONE_PALETTE = ["#0A2351", "#2563EB", "#10B981", "#8B5CF6", "#D97706", "#0891B2"];

function esc(val: string): string {
  return val.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getPolygonCentroid(pts: Array<[number, number]>): [number, number] {
  if (pts.length === 0) return [33.3152, 44.3661];
  const lat = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const lng = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return [lat, lng];
}

export const ZoneCircleMap: React.FC<ZoneCircleMapProps> = ({
  zones,
  selectedZoneId,
  draftZone,
  centerTarget,
  height = 500,
  onSelectZone,
  onMoveDraftCenter,
  onChangeDraftPolygon,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);

  const [layerMode, setLayerMode] = useState<ZoneMapLayerMode>("streets");

  const onMoveRef = useRef(onMoveDraftCenter);
  onMoveRef.current = onMoveDraftCenter;
  const onSelectRef = useRef(onSelectZone);
  onSelectRef.current = onSelectZone;
  const onPolygonChangeRef = useRef(onChangeDraftPolygon);
  onPolygonChangeRef.current = onChangeDraftPolygon;
  const draftRef = useRef(draftZone);
  draftRef.current = draftZone;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [draftZone.lat || 33.3152, draftZone.lng || 44.3661],
      zoom: 12,
      zoomControl: true,
    });

    const initialTile = L.tileLayer(TILE_URLS.streets.url, {
      attribution: TILE_URLS.streets.attribution,
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = initialTile;

    zonesLayerRef.current = L.layerGroup().addTo(map);
    draftLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", (ev: L.LeafletMouseEvent) => {
      const lat = +ev.latlng.lat.toFixed(6);
      const lng = +ev.latlng.lng.toFixed(6);
      const cur = draftRef.current;
      if (cur.shape === "polygon") {
        onPolygonChangeRef.current([...cur.polygon, [lat, lng]]);
      } else {
        onMoveRef.current(lat, lng);
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update cursor style when switching between polygon drawing and circle mode
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = draftZone.shape === "polygon" ? "crosshair" : "";
  }, [draftZone.shape]);

  // Switch tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = L.tileLayer(TILE_URLS[layerMode].url, {
      attribution: TILE_URLS[layerMode].attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [layerMode]);

  // Smooth fly to centerTarget when search/GPS/edit triggers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !centerTarget) return;
    map.flyTo([centerTarget.lat, centerTarget.lng], centerTarget.zoom ?? 13, {
      duration: 0.75,
    });
  }, [centerTarget]);

  // Render all saved zones (both Polygon and Circle shapes)
  useEffect(() => {
    const group = zonesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    zones.forEach((z, idx) => {
      if (z.id === selectedZoneId) return; // Rendered in draftLayer while editing
      const color = z.is_active ? ZONE_PALETTE[idx % ZONE_PALETTE.length] : "#EF4444";
      const isPoly = z.shape === "polygon" && Array.isArray(z.polygon) && z.polygon.length >= 3;

      let labelPos: [number, number] = [z.center_lat, z.center_lng];
      let subLabel = `(${z.radius_km} كم)`;

      if (isPoly && z.polygon) {
        const poly = L.polygon(z.polygon, {
          color,
          weight: 2.5,
          fillColor: color,
          fillOpacity: z.is_active ? 0.16 : 0.08,
          dashArray: z.is_active ? undefined : "6 6",
        });
        poly.on("click", (e) => {
          // If user is currently drawing a polygon, allow placing points even near another zone edge
          if (draftRef.current.shape === "polygon" && draftRef.current.polygon.length > 0) {
            return;
          }
          L.DomEvent.stopPropagation(e);
          onSelectRef.current(z);
        });
        poly.addTo(group);
        labelPos = getPolygonCentroid(z.polygon);
        subLabel = `(مضلّع · ${z.polygon.length} نقاط)`;
      } else {
        const radiusMeters = Math.max(200, Number(z.radius_km || 2) * 1000);
        const circle = L.circle([z.center_lat, z.center_lng], {
          radius: radiusMeters,
          color,
          weight: 2.2,
          fillColor: color,
          fillOpacity: z.is_active ? 0.14 : 0.08,
          dashArray: z.is_active ? undefined : "6 6",
        });
        circle.on("click", (e) => {
          if (draftRef.current.shape === "polygon" && draftRef.current.polygon.length > 0) {
            return;
          }
          L.DomEvent.stopPropagation(e);
          onSelectRef.current(z);
        });
        circle.addTo(group);
      }

      // Badge at the center of the zone
      const badgeIcon = L.divIcon({
        className: "zone-circle-label-icon",
        html: `
          <div style="
            display:inline-flex;align-items:center;gap:6px;
            padding:4px 10px;border-radius:999px;
            background:${color};color:#fff;
            font-family:'Cairo',system-ui,sans-serif;font-size:11.5px;font-weight:800;
            white-space:nowrap;border:2px solid #fff;
            box-shadow:0 4px 12px rgba(0,0,0,0.28);
            transform:translate(-50%,-50%);
            cursor:pointer;
          ">
            <span style="width:8px;height:8px;border-radius:${isPoly ? "2px" : "50%"};background:#FFC700;display:inline-block;"></span>
            <span>${esc(z.name_ar)}</span>
            <span style="opacity:0.88;font-size:10.5px;">${subLabel}</span>
          </div>
        `,
        iconSize: [0, 0],
      });
      const marker = L.marker(labelPos, { icon: badgeIcon });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectRef.current(z);
      });
      marker.addTo(group);
    });
  }, [zones, selectedZoneId]);

  // Render active draft / editing zone (Polygon with draggable vertices + midpoints OR Circle)
  useEffect(() => {
    const group = draftLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (draftZone.shape === "polygon") {
      const pts = draftZone.polygon;
      let liveShape: L.Polygon | L.Polyline | null = null;
      let haloShape: L.Polygon | L.Polyline | null = null;

      if (pts.length >= 3) {
        liveShape = L.polygon(pts, {
          color: "#FFC700",
          weight: 3.5,
          fillColor: "#FFC700",
          fillOpacity: 0.24,
          interactive: false,
        }).addTo(group);

        haloShape = L.polygon(pts, {
          color: "#0A2351",
          weight: 1.6,
          fillOpacity: 0,
          dashArray: "6 5",
          interactive: false,
        }).addTo(group);

        // Centroid name badge
        const [cLat, cLng] = getPolygonCentroid(pts);
        const centerBadge = L.divIcon({
          className: "zone-draft-poly-label",
          html: `
            <div style="
              display:inline-flex;align-items:center;gap:6px;
              padding:4px 11px;border-radius:999px;
              background:rgba(10,35,81,0.92);color:#FFC700;
              font-family:'Cairo',system-ui,sans-serif;font-size:11.5px;font-weight:900;
              white-space:nowrap;border:2px solid #FFC700;
              box-shadow:0 6px 16px rgba(10,35,81,0.38);
              transform:translate(-50%,-50%);
              pointer-events:none;
            ">
              <span>${esc(draftZone.name.trim() || "مضلّع الزون")}</span>
              <span style="color:#fff;font-size:10.5px;">· ${pts.length} نقاط</span>
            </div>
          `,
          iconSize: [0, 0],
        });
        L.marker([cLat, cLng], { icon: centerBadge, interactive: false }).addTo(group);
      } else if (pts.length === 2) {
        liveShape = L.polyline(pts, {
          color: "#FFC700",
          weight: 3.5,
          dashArray: "7 5",
          interactive: false,
        }).addTo(group);
      }

      // Midpoint '+' handles to insert new vertices along any edge (when >= 3 points)
      if (pts.length >= 3) {
        for (let i = 0; i < pts.length; i++) {
          const p1 = pts[i];
          const p2 = pts[(i + 1) % pts.length];
          const midLat = +((p1[0] + p2[0]) / 2).toFixed(6);
          const midLng = +((p1[1] + p2[1]) / 2).toFixed(6);

          const midIcon = L.divIcon({
            className: "zone-poly-midpoint-icon",
            html: `
              <div title="انقر لإضافة نقطة جديدة على هذا الضلع" style="
                width:18px;height:18px;border-radius:50%;
                background:rgba(255,255,255,0.92);color:#0A2351;
                border:2px solid #0A2351;
                display:flex;align-items:center;justify-content:center;
                font-size:13px;font-weight:900;line-height:1;
                transform:translate(-50%,-50%);
                box-shadow:0 2px 6px rgba(0,0,0,0.28);
                cursor:copy;
              ">+</div>
            `,
            iconSize: [0, 0],
          });

          const midMarker = L.marker([midLat, midLng], { icon: midIcon }).addTo(group);
          const insertAt = i + 1;
          midMarker.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            const next = [...draftRef.current.polygon];
            next.splice(insertAt, 0, [midLat, midLng]);
            onPolygonChangeRef.current(next);
          });
        }
      }

      // Numbered draggable vertex handles
      pts.forEach((pt, idx) => {
        const vIcon = L.divIcon({
          className: "zone-poly-vertex-icon",
          html: `
            <div title="اسحب لتحريك النقطة • كليك يمين لحذفها" style="
              width:24px;height:24px;border-radius:50%;
              background:#0A2351;color:#FFC700;
              border:2.5px solid #FFC700;
              display:flex;align-items:center;justify-content:center;
              font-family:'Cairo',system-ui,sans-serif;font-size:10.5px;font-weight:900;
              transform:translate(-50%,-50%);
              box-shadow:0 3px 10px rgba(10,35,81,0.45);
              cursor:grab;
            ">${idx + 1}</div>
          `,
          iconSize: [0, 0],
        });

        const vMarker = L.marker(pt, { icon: vIcon, draggable: true }).addTo(group);

        vMarker.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
        });

        vMarker.on("contextmenu", (e) => {
          L.DomEvent.stopPropagation(e);
          if (e.originalEvent) L.DomEvent.preventDefault(e.originalEvent);
          const next = draftRef.current.polygon.filter((_, i) => i !== idx);
          onPolygonChangeRef.current(next);
        });

        vMarker.on("drag", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const updated = draftRef.current.polygon.map((p, i) =>
            i === idx ? ([+ll.lat.toFixed(6), +ll.lng.toFixed(6)] as [number, number]) : p
          );
          if (liveShape) liveShape.setLatLngs(updated);
          if (haloShape) haloShape.setLatLngs(updated);
        });

        vMarker.on("dragend", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const updated = draftRef.current.polygon.map((p, i) =>
            i === idx ? ([+ll.lat.toFixed(6), +ll.lng.toFixed(6)] as [number, number]) : p
          );
          onPolygonChangeRef.current(updated);
        });
      });

      return;
    }

    // Circle mode
    const radiusMeters = Math.max(200, Number(draftZone.radiusKm || 1.5) * 1000);

    const draftCircle = L.circle([draftZone.lat, draftZone.lng], {
      radius: radiusMeters,
      color: "#FFC700",
      weight: 3.5,
      fillColor: "#FFC700",
      fillOpacity: 0.22,
      dashArray: "8 6",
    }).addTo(group);

    L.circle([draftZone.lat, draftZone.lng], {
      radius: radiusMeters,
      color: "#0A2351",
      weight: 1.5,
      fillOpacity: 0,
      interactive: false,
    }).addTo(group);

    const handleIcon = L.divIcon({
      className: "zone-draft-center-icon",
      html: `
        <div style="
          display:inline-flex;align-items:center;gap:6px;
          padding:5px 12px;border-radius:999px;
          background:linear-gradient(135deg,#0A2351,#1E3A8A);color:#FFC700;
          font-family:'Cairo',system-ui,sans-serif;font-size:12px;font-weight:900;
          white-space:nowrap;border:2.5px solid #FFC700;
          box-shadow:0 8px 20px rgba(10,35,81,0.42);
          transform:translate(-50%,-50%);
          cursor:grab;
        ">
          <span style="width:10px;height:10px;border-radius:50%;background:#FFC700;box-shadow:0 0 0 3px rgba(255,199,0,0.3);display:inline-block;"></span>
          <span>${esc(draftZone.name.trim() || "دائرة الزون المحددة")}</span>
          <span style="color:#fff;font-size:11px;">· ${draftZone.radiusKm} كم</span>
        </div>
      `,
      iconSize: [0, 0],
    });

    const handle = L.marker([draftZone.lat, draftZone.lng], {
      icon: handleIcon,
      draggable: true,
    }).addTo(group);

    handle.on("drag", (ev) => {
      const ll = (ev.target as L.Marker).getLatLng();
      draftCircle.setLatLng(ll);
    });
    handle.on("dragend", (ev) => {
      const ll = (ev.target as L.Marker).getLatLng();
      onMoveRef.current(+ll.lat.toFixed(6), +ll.lng.toFixed(6));
    });
  }, [draftZone]);

  function handleFitAllZones() {
    const map = mapRef.current;
    if (!map) return;
    const pts: Array<[number, number]> = [];
    if (draftZone.shape === "polygon" && draftZone.polygon.length > 0) {
      pts.push(...draftZone.polygon);
    } else {
      pts.push([draftZone.lat, draftZone.lng]);
    }
    zones.forEach((z) => {
      if (z.shape === "polygon" && Array.isArray(z.polygon) && z.polygon.length >= 3) {
        pts.push(...z.polygon);
      } else {
        pts.push([z.center_lat, z.center_lng]);
      }
    });
    if (pts.length === 1) {
      map.flyTo(pts[0], 13, { duration: 0.6 });
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [55, 55], maxZoom: 14 });
    }
  }

  return (
    <div style={{ position: "relative", width: "100%", height: `${height}px`, borderRadius: "16px", overflow: "hidden", border: "1.5px solid var(--border, #CBD5E1)" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />

      {/* Top Hint Banner in Polygon Drawing Mode */}
      {draftZone.shape === "polygon" && (
        <div
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            zIndex: 400,
            background: "rgba(10, 35, 81, 0.92)",
            backdropFilter: "blur(6px)",
            color: "#FFFFFF",
            padding: "7px 13px",
            borderRadius: "12px",
            border: "1.5px solid #FFC700",
            fontSize: "12px",
            fontWeight: 800,
            boxShadow: "0 8px 20px rgba(0,0,0,0.28)",
            pointerEvents: "none",
            maxWidth: "calc(100% - 70px)",
          }}
        >
          <span style={{ color: "#FFC700" }}>✏️ وضع رسم المضلّع:</span> انقر على زوايا الشوارع • اسحب الأرقام للتعديل • اضغط <span style={{ color: "#FFC700" }}>+</span> لإضافة زاوية • كليك يمين لحذف نقطة
        </div>
      )}

      {/* Floating Map Layer & Fit Controls */}
      <div
        style={{
          position: "absolute",
          bottom: "14px",
          right: "14px",
          zIndex: 400,
          display: "flex",
          alignItems: "center",
          gap: "6px",
          background: "rgba(7, 23, 51, 0.88)",
          backdropFilter: "blur(6px)",
          padding: "5px 7px",
          borderRadius: "12px",
          border: "1px solid rgba(255, 199, 0, 0.35)",
          boxShadow: "0 8px 22px rgba(0,0,0,0.3)",
        }}
      >
        <Layers size={14} color="#FFC700" style={{ marginInlineStart: "4px" }} />
        {(
          [
            { key: "streets", label: "شوارع" },
            { key: "satellite", label: "قمر صناعي" },
            { key: "dark", label: "داكن" },
          ] as const
        ).map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setLayerMode(m.key)}
            style={{
              padding: "4px 9px",
              borderRadius: "8px",
              border: "none",
              background: layerMode === m.key ? "#FFC700" : "transparent",
              color: layerMode === m.key ? "#0A1D42" : "#E2E8F0",
              fontSize: "11.5px",
              fontWeight: 800,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {m.label}
          </button>
        ))}
        <button
          type="button"
          onClick={handleFitAllZones}
          title="إظهار جميع الزونات"
          style={{
            padding: "4px 8px",
            borderRadius: "8px",
            border: "1px solid rgba(255,255,255,0.2)",
            background: "rgba(255,255,255,0.1)",
            color: "#FFFFFF",
            fontSize: "11.5px",
            fontWeight: 700,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            fontFamily: "inherit",
          }}
        >
          <Maximize2 size={12} />
          <span>الكل</span>
        </button>
      </div>
    </div>
  );
};
