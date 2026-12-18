import { useEffect, useState } from "react";
import { Bike, Layers, Users } from "lucide-react";

import { api } from "../api/client";
import type { DashboardAnalytics, MapCustomerMarker, MapsConfigRecord } from "../types/api";
import { InteractiveMap, type MapLayerMode } from "./InteractiveMap";

interface OperationalMapProps {
  branches: DashboardAnalytics["map_markers"]["branches"];
  riders: DashboardAnalytics["map_markers"]["riders"];
  customers?: MapCustomerMarker[];
  height?: number;
}

export function OperationalMap({ branches, riders, customers = [], height = 270 }: OperationalMapProps) {
  const [layerMode, setLayerMode] = useState<MapLayerMode>("dark");
  const [selectedId, setSelectedId] = useState<string | null>(branches[0]?.id ?? null);
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [mapsConfig, setMapsConfig] = useState<MapsConfigRecord | null>(null);

  useEffect(() => {
    void api.getMapsConfig().then(setMapsConfig).catch(() => {});
  }, []);

  return (
    <div style={{ position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", gap: "8px", flexWrap: "wrap" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
          <span>الفروع: <strong style={{ color: "#FFC700" }}>{branches.length}</strong></span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Users size={13} color="#38BDF8" /> العملاء: {customers.length}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Bike size={13} color="#34D399" /> المندوبون المتصلون: {riders.filter((r) => r.is_online).length} / {riders.length}
          </span>
        </div>
        <div style={{ display: "inline-flex", gap: "4px" }}>
          {(["satellite", "dark", "streets", "terrain"] as MapLayerMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`btn ${layerMode === mode ? "btn-yellow" : "btn-ghost"}`}
              style={{ padding: "3px 8px", fontSize: "11px" }}
              onClick={() => setLayerMode(mode)}
            >
              <Layers size={11} />
              {mode === "satellite" ? "قمر صناعي" : mode === "dark" ? "داكن" : mode === "streets" ? "شوارع" : "تفصيلي"}
            </button>
          ))}
        </div>
      </div>
      <InteractiveMap
        branches={branches}
        riders={riders}
        customers={customers}
        showBranches={true}
        showRiders={true}
        showCustomers={true}
        showTrails={true}
        selectedBranchId={selectedId}
        onSelectBranch={(b) => setSelectedId(b.id)}
        selectedRiderId={selectedRiderId}
        onSelectRider={(r) => setSelectedRiderId(r.id)}
        selectedCustomerId={selectedCustomerId}
        onSelectCustomer={(c) => setSelectedCustomerId(c.id)}
        layerMode={layerMode}
        mapsConfig={mapsConfig}
        height={height}
      />
    </div>
  );
}
