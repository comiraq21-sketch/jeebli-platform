import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bike,
  Crosshair,
  Edit3,
  ExternalLink,
  Layers,
  MapPin,
  Maximize2,
  Move,
  Navigation,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Route,
  Settings,
  ShieldAlert,
  ShoppingBasket,
  Store,
  Trash2,
  User,
  Users,
  Utensils,
  X,
} from "lucide-react";

import { api } from "../api/client";
import {
  InteractiveMap,
  STORE_TYPE_META,
  type MapLayerMode,
  type SearchHighlightTarget,
} from "../components/InteractiveMap";
import { MapSearchBar } from "../components/MapSearchBar";
import type {
  CityRecord,
  CustomerRecord,
  DashboardAnalytics,
  DistrictRecord,
  MapBranchMarker,
  MapCustomerMarker,
  MapRiderMarker,
  MapSearchPlaceResult,
  MapsConfigRecord,
  MerchantStore,
} from "../types/api";

const CITY_CENTERS: Record<string, { lat: number; lng: number; zoom: number }> = {
  Baghdad: { lat: 33.3152, lng: 44.3661, zoom: 12 },
  "بغداد": { lat: 33.3152, lng: 44.3661, zoom: 12 },
  Basra: { lat: 30.5085, lng: 47.7804, zoom: 12 },
  "البصرة": { lat: 30.5085, lng: 47.7804, zoom: 12 },
  Nineveh: { lat: 36.3489, lng: 43.1577, zoom: 11 },
  "نينوى": { lat: 36.3489, lng: 43.1577, zoom: 11 },
  Erbil: { lat: 36.1911, lng: 44.0092, zoom: 12 },
  "أربيل": { lat: 36.1911, lng: 44.0092, zoom: 12 },
  Najaf: { lat: 32.0000, lng: 44.3360, zoom: 11 },
  "النجف": { lat: 32.0000, lng: 44.3360, zoom: 11 },
  Karbala: { lat: 32.6160, lng: 44.0249, zoom: 11 },
  "كربلاء": { lat: 32.6160, lng: 44.0249, zoom: 11 },
  Kirkuk: { lat: 35.4681, lng: 44.3922, zoom: 11 },
  "كركوك": { lat: 35.4681, lng: 44.3922, zoom: 11 },
  Sulaymaniyah: { lat: 35.5650, lng: 45.4329, zoom: 11 },
  "السليمانية": { lat: 35.5650, lng: 45.4329, zoom: 11 },
  Duhok: { lat: 36.8671, lng: 42.9885, zoom: 11 },
  "دهوك": { lat: 36.8671, lng: 42.9885, zoom: 11 },
  Anbar: { lat: 33.4258, lng: 43.2992, zoom: 11 },
  "الأنبار": { lat: 33.4258, lng: 43.2992, zoom: 11 },
  Babylon: { lat: 32.4722, lng: 44.4217, zoom: 11 },
  "بابل": { lat: 32.4722, lng: 44.4217, zoom: 11 },
  Diyala: { lat: 33.7481, lng: 44.6436, zoom: 11 },
  "ديالى": { lat: 33.7481, lng: 44.6436, zoom: 11 },
  "Dhi Qar": { lat: 31.0439, lng: 46.2575, zoom: 11 },
  "ذي قار": { lat: 31.0439, lng: 46.2575, zoom: 11 },
  Saladin: { lat: 34.6158, lng: 43.6786, zoom: 11 },
  "صلاح الدين": { lat: 34.6158, lng: 43.6786, zoom: 11 },
  "Al-Qadisiyyah": { lat: 31.9929, lng: 44.9255, zoom: 11 },
  "القادسية": { lat: 31.9929, lng: 44.9255, zoom: 11 },
  Muthanna: { lat: 31.3320, lng: 45.2944, zoom: 11 },
  "المثنى": { lat: 31.3320, lng: 45.2944, zoom: 11 },
  Maysan: { lat: 31.8356, lng: 47.1448, zoom: 11 },
  "ميسان": { lat: 31.8356, lng: 47.1448, zoom: 11 },
  Wasit: { lat: 32.5128, lng: 45.8182, zoom: 11 },
  "واسط": { lat: 32.5128, lng: 45.8182, zoom: 11 },
};

const STORE_TYPES = [
  { code: "RESTAURANT", label: "مطاعم" },
  { code: "MARKET", label: "أسواق" },
  { code: "SUPERMARKET", label: "سوبر ماركت" },
  { code: "GROCERY", label: "بقالات" },
  { code: "OTHER", label: "أخرى" },
] as const;

const VEHICLE_AR: Record<string, string> = {
  MOTORCYCLE: "دراجة نارية",
  CAR: "سيارة",
  BICYCLE: "دراجة هوائية",
  VAN: "فان",
};

interface MapPageProps {
  data: DashboardAnalytics;
  onChanged?: () => void;
}

export function MapPage({ data, onChanged }: MapPageProps) {
  const [branches, setBranches] = useState<MapBranchMarker[]>(data.map_markers.branches);
  const [riders, setRiders] = useState<MapRiderMarker[]>(data.map_markers.riders);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [stores, setStores] = useState<MerchantStore[]>([]);
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [districts, setDistricts] = useState<DistrictRecord[]>([]);
  const [mapsConfig, setMapsConfig] = useState<MapsConfigRecord>({
    provider: "leaflet_satellite",
    google_api_key: "",
    has_google_key: false,
  });

  // Map UI Controls
  const [layerMode, setLayerMode] = useState<MapLayerMode>("dark");
  const [showBranches, setShowBranches] = useState(true);
  const [showRiders, setShowRiders] = useState(true);
  const [showCustomers, setShowCustomers] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [liveTracking, setLiveTracking] = useState(true);

  // Filters & Selections
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [selectedCityId, setSelectedCityId] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [followingRiderId, setFollowingRiderId] = useState<string | null>(null);
  const [centerTarget, setCenterTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [searchHighlight, setSearchHighlight] = useState<SearchHighlightTarget | null>(null);
  const [fitBoundsTrigger, setFitBoundsTrigger] = useState(0);

  // Pick / Drag / Form state
  const [pickMode, setPickMode] = useState(false);
  const [draggingBranchId, setDraggingBranchId] = useState<string | null>(null);
  const [draggingCustomerId, setDraggingCustomerId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create_store" | "create_branch" | "edit_branch">("create_store");
  const [editingBranch, setEditingBranch] = useState<MapBranchMarker | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<MapBranchMarker | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Customer Pin Modal state
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [custModalMode, setCustModalMode] = useState<"create" | "assign_existing" | "edit">("create");
  const [custExistingId, setCustExistingId] = useState("");
  const [custEditingId, setCustEditingId] = useState<string | null>(null);
  const [custFullName, setCustFullName] = useState("");
  const [custPhone, setCustPhone] = useState("+9647");
  const [custCity, setCustCity] = useState("بغداد");
  const [custAddress, setCustAddress] = useState("");
  const [custLatStr, setCustLatStr] = useState("33.315200");
  const [custLngStr, setCustLngStr] = useState("44.366100");
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Form fields
  const [storeType, setStoreType] = useState<"RESTAURANT" | "MARKET" | "SUPERMARKET" | "GROCERY" | "OTHER">("RESTAURANT");
  const [existingStoreId, setExistingStoreId] = useState("");
  const [storeNameAr, setStoreNameAr] = useState("");
  const [storeNameEn, setStoreNameEn] = useState("");
  const [branchName, setBranchName] = useState("الفرع الرئيسي");
  const [cityId, setCityId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [addressText, setAddressText] = useState("");
  const [latStr, setLatStr] = useState("33.315200");
  const [lngStr, setLngStr] = useState("44.366100");
  const [deliveryFee, setDeliveryFee] = useState("2000");
  const [minOrder, setMinOrder] = useState("5000");
  const [prepTime, setPrepTime] = useState("20");

  // Google Maps config modal
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [cfgProvider, setCfgProvider] = useState<"google" | "leaflet_satellite">("leaflet_satellite");
  const [cfgApiKey, setCfgApiKey] = useState("");
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

  async function refreshAll() {
    setMapLoadError(null);
    const [dashRes, liveRidersRes, customersRes, storesRes, citiesRes, districtsRes, cfgRes] = await Promise.allSettled([
      api.getDashboardAnalytics(),
      api.getLiveRiders(),
      api.getCustomers("page_size=100"),
      api.getStores(),
      api.getCities(),
      api.getDistricts(),
      api.getMapsConfig(),
    ]);
    const errs: string[] = [];
    if (dashRes.status === "fulfilled") {
      setBranches(dashRes.value.map_markers.branches);
      if (liveRidersRes.status !== "fulfilled") {
        setRiders(dashRes.value.map_markers.riders);
      }
    } else errs.push("بيانات الخريطة");
    if (liveRidersRes.status === "fulfilled") setRiders(liveRidersRes.value);
    else errs.push("مواقع المندوبين المباشرة");
    if (customersRes.status === "fulfilled") setCustomers(customersRes.value);
    else errs.push("العملاء");
    if (storesRes.status === "fulfilled") {
      setStores(storesRes.value);
      if (!existingStoreId && storesRes.value.length > 0) setExistingStoreId(storesRes.value[0].id);
    } else errs.push("المتاجر");
    if (citiesRes.status === "fulfilled") {
      setCities(citiesRes.value);
      if (!cityId && citiesRes.value.length > 0) setCityId(citiesRes.value[0].id);
    } else errs.push("المدن");
    if (districtsRes.status === "fulfilled") setDistricts(districtsRes.value);
    else errs.push("الأقضية");
    if (cfgRes.status === "fulfilled") {
      setMapsConfig(cfgRes.value);
      setCfgProvider(cfgRes.value.provider);
      setCfgApiKey(cfgRes.value.google_api_key);
    } else errs.push("إعدادات الخرائط");
    if (errs.length > 0) {
      setMapLoadError(`تعذر تحميل: ${errs.join("، ")}.`);
    }
    onChanged?.();
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  // Live 5-second rider GPS polling
  useEffect(() => {
    if (!liveTracking) return;
    const timer = window.setInterval(() => {
      void api
        .getLiveRiders()
        .then((fresh) => {
          setRiders(fresh);
          if (followingRiderId) {
            const target = fresh.find((r) => r.id === followingRiderId);
            if (target) {
              setCenterTarget({ lat: target.lat, lng: target.lng, zoom: 15 });
            }
          }
        })
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [liveTracking, followingRiderId]);

  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      if (typeFilter && b.store_type !== typeFilter) return false;
      if (selectedCityId && b.city_id !== selectedCityId) return false;
      return true;
    });
  }, [branches, typeFilter, selectedCityId]);

  const customerMarkers = useMemo<MapCustomerMarker[]>(() => {
    if (customers.length === 0) return data.map_markers.customers ?? [];
    return customers
      .filter((c) => c.has_location && c.default_lat != null && c.default_lng != null)
      .map((c) => ({
        id: c.id,
        kind: "customer",
        name: c.full_name || c.phone,
        phone: c.phone,
        city_name: c.city_name,
        address: c.default_address,
        loyalty_tier: c.loyalty_tier,
        is_active: c.is_active,
        is_verified: c.is_verified,
        lat: c.default_lat as number,
        lng: c.default_lng as number,
      }));
  }, [customers, data.map_markers.customers]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );
  const selectedCustomerMarker = useMemo(
    () => customerMarkers.find((c) => c.id === selectedCustomerId) ?? null,
    [customerMarkers, selectedCustomerId],
  );
  const selectedCustomerRecord = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );
  const selectedRider = useMemo(
    () => riders.find((r) => r.id === selectedRiderId) ?? null,
    [riders, selectedRiderId],
  );

  const draftCoords = useMemo(() => {
    if (customerModalOpen) {
      const lat = parseFloat(custLatStr);
      const lng = parseFloat(custLngStr);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    if (!formOpen && !pickMode) return null;
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  }, [formOpen, pickMode, latStr, lngStr, customerModalOpen, custLatStr, custLngStr]);

  const onlineRidersCount = riders.filter((r) => r.is_online).length;
  const busyRidersCount = riders.filter((r) => r.is_busy).length;

  function startNewLocation(prefill?: { lat: number; lng: number; address?: string }) {
    setFormMode("create_store");
    setEditingBranch(null);
    setStoreType("RESTAURANT");
    setStoreNameAr("");
    setStoreNameEn("");
    setBranchName("الفرع الرئيسي");
    setAddressText(prefill?.address || "");
    setDeliveryFee("2000");
    setMinOrder("5000");
    setPrepTime("20");
    setLatStr((prefill?.lat ?? 33.3152).toFixed(6));
    setLngStr((prefill?.lng ?? 44.3661).toFixed(6));
    setPickMode(true);
    setFormOpen(true);
    setFeedback(null);
  }

  function startEditBranch(b: MapBranchMarker) {
    setFormMode("edit_branch");
    setEditingBranch(b);
    setStoreType(b.store_type);
    setStoreNameAr(b.store_name);
    setStoreNameEn(b.store_name_en || "");
    setBranchName(b.branch_name);
    setCityId(b.city_id);
    setDistrictId(b.district_id || "");
    setAddressText(b.address);
    setLatStr(b.lat.toFixed(6));
    setLngStr(b.lng.toFixed(6));
    setDeliveryFee(String(b.delivery_fee_iqd));
    setMinOrder(String(b.min_order_iqd));
    setPrepTime(String(b.prep_time_minutes));
    setSelectedBranchId(b.id);
    setCenterTarget({ lat: b.lat, lng: b.lng, zoom: 15 });
    setPickMode(true);
    setFormOpen(true);
    setFeedback(null);
  }

  function openCreateCustomerPinModal(prefill?: { lat: number; lng: number; address?: string }) {
    setCustModalMode("create");
    setCustExistingId(customers.find((c) => !c.has_location)?.id || customers[0]?.id || "");
    setCustEditingId(null);
    setCustFullName("");
    setCustPhone("+9647");
    setCustCity("بغداد");
    setCustAddress(prefill?.address || "");
    setCustLatStr((prefill?.lat ?? 33.3152).toFixed(6));
    setCustLngStr((prefill?.lng ?? 44.3661).toFixed(6));
    setCustomerModalOpen(true);
    setPickMode(true);
    setFeedback(null);
  }

  function openEditCustomerPinModal(c: Pick<CustomerRecord, "id" | "full_name" | "phone" | "city_name" | "default_address" | "default_lat" | "default_lng">) {
    setCustModalMode("edit");
    setCustEditingId(c.id);
    setCustFullName(c.full_name || "");
    setCustPhone(c.phone);
    setCustCity(c.city_name || "بغداد");
    setCustAddress(c.default_address || "");
    const lat = c.default_lat ?? 33.3152;
    const lng = c.default_lng ?? 44.3661;
    setCustLatStr(lat.toFixed(6));
    setCustLngStr(lng.toFixed(6));
    setSelectedCustomerId(c.id);
    setCenterTarget({ lat, lng, zoom: 15 });
    setCustomerModalOpen(true);
    setPickMode(true);
    setFeedback(null);
  }

  async function handleSaveCustomerPin(e: React.FormEvent) {
    e.preventDefault();
    setSavingCustomer(true);
    setFeedback(null);
    try {
      const lat = parseFloat(custLatStr);
      const lng = parseFloat(custLngStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error("يرجى تحديد إحداثيات صحيحة للعميل.");
      }
      if (custModalMode === "create") {
        const created = await api.createCustomer({
          full_name: custFullName.trim(),
          phone: custPhone.trim(),
          city_name: custCity.trim(),
          default_address: custAddress.trim(),
          default_lat: +lat.toFixed(6),
          default_lng: +lng.toFixed(6),
        });
        setSelectedCustomerId(created.id);
        setSelectedBranchId(null);
        setSelectedRiderId(null);
        setFeedback({ kind: "ok", text: `تم إضافة العميل «${created.full_name}» وتثبيت موقعه على الخريطة.` });
      } else if (custModalMode === "assign_existing") {
        if (!custExistingId) {
          throw new Error("يرجى اختيار العميل أولاً.");
        }
        const existing = customers.find((c) => c.id === custExistingId);
        const updated = await api.updateCustomer(custExistingId, {
          city_name: custCity.trim() || existing?.city_name || "بغداد",
          default_address: custAddress.trim() || existing?.default_address || "",
          default_lat: +lat.toFixed(6),
          default_lng: +lng.toFixed(6),
        });
        setSelectedCustomerId(updated.id);
        setSelectedBranchId(null);
        setSelectedRiderId(null);
        setFeedback({ kind: "ok", text: `تم تثبيت موقع العميل «${updated.full_name || updated.phone}» على الخريطة.` });
      } else if (custEditingId) {
        const updated = await api.updateCustomer(custEditingId, {
          full_name: custFullName.trim(),
          city_name: custCity.trim(),
          default_address: custAddress.trim(),
          default_lat: +lat.toFixed(6),
          default_lng: +lng.toFixed(6),
        });
        setSelectedCustomerId(updated.id);
        setSelectedBranchId(null);
        setSelectedRiderId(null);
        setFeedback({ kind: "ok", text: `تم تحديث موقع العميل «${updated.full_name || updated.phone}» على الخريطة.` });
      }
      setShowCustomers(true);
      setCenterTarget({ lat, lng, zoom: 15 });
      setCustomerModalOpen(false);
      setPickMode(false);
      await refreshAll();
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر حفظ موقع العميل.",
      });
    } finally {
      setSavingCustomer(false);
    }
  }

  async function handleDragCustomer(customerId: string, lat: number, lng: number) {
    try {
      await api.updateCustomer(customerId, {
        default_lat: +lat.toFixed(6),
        default_lng: +lng.toFixed(6),
      });
      setDraggingCustomerId(null);
      setFeedback({ kind: "ok", text: "تم تحريك دبوس العميل وتحديث موقعه في قاعدة البيانات." });
      await refreshAll();
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر تحديث موقع العميل.",
      });
    }
  }

  async function handleUnpinCustomer(c: { id: string; full_name?: string; name?: string; phone: string }) {
    try {
      await api.updateCustomer(c.id, { default_lat: null, default_lng: null });
      if (selectedCustomerId === c.id) setSelectedCustomerId(null);
      setFeedback({ kind: "ok", text: `تمت إزالة موقع «${c.full_name || c.name || c.phone}» من الخريطة مع بقاء حسابه.` });
      await refreshAll();
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر إزالة الموقع.",
      });
    }
  }

  function handlePickLocation(lat: number, lng: number) {
    if (customerModalOpen) {
      setCustLatStr(lat.toFixed(6));
      setCustLngStr(lng.toFixed(6));
      void api
        .reverseGeocode(lat, lng)
        .then((res) => {
          if (res.address_short) {
            setCustAddress((prev) => (prev.trim() ? prev : res.address_short));
          }
        })
        .catch(() => {});
      return;
    }

    setLatStr(lat.toFixed(6));
    setLngStr(lng.toFixed(6));
    if (!formOpen) {
      setFormMode("create_store");
      setFormOpen(true);
    }
    void api
      .reverseGeocode(lat, lng)
      .then((res) => {
        if (res.address_short) {
          setAddressText((prev) => (prev.trim() ? prev : res.address_short));
        }
      })
      .catch(() => {});
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const targetCity = cityId || cities[0]?.id;
      if (!targetCity) {
        throw new Error("يرجى إضافة أو اختيار مدينة أولاً.");
      }

      if (formMode === "edit_branch" && editingBranch) {
        await api.updateStore(editingBranch.store_id, {
          store_type: storeType,
          name_ar: storeNameAr.trim(),
          name_en: storeNameEn.trim(),
        });
        await api.updateBranch(editingBranch.id, {
          city: targetCity,
          district: districtId || null,
          name: branchName.trim(),
          address_text: addressText.trim(),
          lat: parseFloat(latStr).toFixed(6),
          lng: parseFloat(lngStr).toFixed(6),
          delivery_fee_iqd: parseInt(deliveryFee, 10) || 0,
          min_order_iqd: parseInt(minOrder, 10) || 0,
          prep_time_minutes: parseInt(prepTime, 10) || 20,
        });
        setFeedback({ kind: "ok", text: `تم تحديث موقع «${storeNameAr}» وحفظه بنجاح.` });
      } else {
        let targetStoreId = existingStoreId;
        if (formMode === "create_store") {
          if (!storeNameAr.trim()) throw new Error("اسم المطعم أو السوق مطلوب.");
          const createdStore = await api.createStore({
            store_type: storeType,
            name_ar: storeNameAr.trim(),
            name_en: storeNameEn.trim(),
            is_active: true,
          });
          targetStoreId = createdStore.id;
        }
        if (!targetStoreId) throw new Error("يرجى اختيار متجر.");
        const createdBranch = await api.createBranch({
          store: targetStoreId,
          city: targetCity,
          district: districtId || null,
          name: branchName.trim() || "الفرع الرئيسي",
          address_text: addressText.trim() || "بغداد",
          lat: parseFloat(latStr).toFixed(6),
          lng: parseFloat(lngStr).toFixed(6),
          delivery_fee_iqd: parseInt(deliveryFee, 10) || 2000,
          min_order_iqd: parseInt(minOrder, 10) || 0,
          prep_time_minutes: parseInt(prepTime, 10) || 20,
        });
        setSelectedBranchId(createdBranch.id);
        setCenterTarget({ lat: parseFloat(latStr), lng: parseFloat(lngStr), zoom: 15 });
        setFeedback({ kind: "ok", text: "تمت إضافة الموقع على الخريطة بنجاح." });
      }

      setFormOpen(false);
      setPickMode(false);
      setSearchHighlight(null);
      await refreshAll();
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر حفظ الموقع، تحقق من الحقول.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDragBranch(branchId: string, lat: number, lng: number) {
    try {
      await api.updateBranch(branchId, {
        lat: lat.toFixed(6),
        lng: lng.toFixed(6),
      });
      setDraggingBranchId(null);
      setFeedback({ kind: "ok", text: "تم تحريك الدبوس وتحديث الإحداثيات في قاعدة البيانات." });
      await refreshAll();
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر تحديث الإحداثيات.",
      });
    }
  }

  async function handleTogglePause(branchId: string) {
    await api.toggleBranchPause(branchId);
    await refreshAll();
  }

  async function handleConfirmDeleteBranch() {
    if (!deleteConfirmTarget) return;
    const target = deleteConfirmTarget;
    setDeleteConfirmTarget(null);
    await api.deleteBranch(target.id);
    if (selectedBranchId === target.id) setSelectedBranchId(null);
    setFeedback({ kind: "ok", text: `تم حذف «${target.name}» من الخريطة.` });
    await refreshAll();
  }

  async function handleSaveMapsConfig(e: React.FormEvent) {
    e.preventDefault();
    try {
      const saved = await api.updateMapsConfig({
        provider: cfgProvider,
        google_api_key: cfgApiKey.trim(),
      });
      setMapsConfig(saved);
      setConfigModalOpen(false);
      setFeedback({
        kind: "ok",
        text:
          saved.provider === "google"
            ? "تم تفعيل محرك خرائط Google بنجاح."
            : "تم ضبط الخريطة على الخرائط التفاعلية المفتوحة.",
      });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "تعذر حفظ إعدادات الخريطة.",
      });
    }
  }

  function handleSearchSelectPlace(place: MapSearchPlaceResult) {
    setSearchHighlight({
      lat: place.lat,
      lng: place.lng,
      title: place.title,
      subtitle: place.subtitle,
    });
    setFollowingRiderId(null);
    setCenterTarget({ lat: place.lat, lng: place.lng, zoom: place.zoom || 15 });
  }

  const cityDistricts = districts.filter((d) => !cityId || d.city === cityId);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {mapLoadError && (
        <div
          className="panel-card"
          style={{
            padding: "10px 14px",
            borderColor: "rgba(239,68,68,0.35)",
            background: "rgba(239,68,68,0.08)",
            color: "#DC2626",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            fontSize: "13px",
          }}
        >
          <span>{mapLoadError}</span>
          <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void refreshAll()}>
            إعادة المحاولة
          </button>
        </div>
      )}
      {/* Top Operations Telemetry & Controls Bar */}
      <section className="panel-card" style={{ padding: "14px 16px" }}>
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h2 className="panel-title">
              <MapPin size={20} color="#FFC700" />
              <span>مركز خرائط جيبلي والعمليات المباشرة</span>
            </h2>
            <span className="status-badge badge-blue" style={{ fontSize: "11px" }}>
              {mapsConfig.provider === "google" && mapsConfig.has_google_key
                ? "Google Maps"
                : "خرائط تفاعلية + قمر صناعي"}
            </span>
            <span className="status-badge badge-green" style={{ fontSize: "11px" }}>
              {onlineRidersCount} مندوب متصل
            </span>
            <span className="status-badge badge-amber" style={{ fontSize: "11px" }}>
              {busyRidersCount} في مهمة توصيل
            </span>
            <span className="status-badge badge-blue" style={{ fontSize: "11px" }}>
              {customerMarkers.length} عميل على الخريطة
            </span>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn ${liveTracking ? "btn-yellow" : "btn-ghost"}`}
              style={{ fontSize: "12.5px" }}
              onClick={() => setLiveTracking((v) => !v)}
            >
              <Activity size={15} /> {liveTracking ? "تتبع حي مفعّل (5ث)" : "تشغيل التتبع الحي"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfigModalOpen(true)}>
              <Settings size={15} /> إعدادات Google Maps
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void refreshAll()}>
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {/* Category Filter Chips & City Quick Jump */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn ${typeFilter === "" ? "btn-yellow" : "btn-ghost"}`}
              style={{ padding: "5px 12px", fontSize: "12.5px" }}
              onClick={() => setTypeFilter("")}
            >
              الكل ({branches.length})
            </button>
            {STORE_TYPES.map((st) => {
              const cnt = branches.filter((b) => b.store_type === st.code).length;
              const meta = STORE_TYPE_META[st.code];
              return (
                <button
                  key={st.code}
                  type="button"
                  className={`btn ${typeFilter === st.code ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 12px", fontSize: "12.5px" }}
                  onClick={() => setTypeFilter(st.code)}
                >
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: meta.color }} />
                  {st.label} ({cnt})
                </button>
              );
            })}
          </div>

          <select
            className="form-control"
            style={{ width: "auto", minWidth: "155px", minHeight: "34px" }}
            value={selectedCityId}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedCityId(cid);
              const cityObj = cities.find((c) => c.id === cid);
              const center =
                (cityObj && (CITY_CENTERS[cityObj.name_en] ?? CITY_CENTERS[cityObj.name_ar])) || null;
              if (center) {
                setCenterTarget(center);
              }
            }}
          >
            <option value="">كل المحافظات</option>
            {[...cities]
              .sort((a, b) => {
                if (a.name_en === "Baghdad") return -1;
                if (b.name_en === "Baghdad") return 1;
                return a.name_ar.localeCompare(b.name_ar, "ar");
              })
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_ar}
                </option>
              ))}
          </select>
        </div>

        {feedback && (
          <div className={`toast-banner ${feedback.kind === "ok" ? "success" : "error"}`}>
            <span>{feedback.text}</span>
            <button
              type="button"
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex" }}
              onClick={() => setFeedback(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {pickMode && (
          <div
            style={{
              background: "rgba(255, 199, 0, 0.14)",
              border: "1px solid rgba(255, 199, 0, 0.45)",
              color: "#FDE047",
              padding: "8px 14px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span>
              {customerModalOpen
                ? `وضع تحديد موقع العميل مفعّل: انقر على الخريطة لالتقاط الإحداثيات (${custLatStr}, ${custLngStr})`
                : `وضع التحديد مفعّل: انقر في أي مكان على الخريطة لالتقاط الإحداثيات (${latStr}, ${lngStr}) وسيتم جلب العنوان تلقائياً`}
            </span>
          </div>
        )}
      </section>

      {/* Full-Width Immersive Map Command Card + Built-In Selected Entity Inspector */}
      <section className="panel-card" style={{ padding: "14px", gap: "12px" }}>
        {/* Docked Top Controls: Dynamic Search + Layer & Filter Controls (Zero Overlap) */}
        <div className="map-toolbar-dock">
          <MapSearchBar
            branches={branches}
            riders={riders}
            customers={customerMarkers}
            onSelectBranch={(b) => {
              setShowBranches(true);
              setSelectedBranchId(b.id);
              setSelectedRiderId(null);
              setSelectedCustomerId(null);
              setFollowingRiderId(null);
              setSearchHighlight(null);
              setCenterTarget({ lat: b.lat, lng: b.lng, zoom: 16 });
            }}
            onSelectRider={(r) => {
              setShowRiders(true);
              setSelectedRiderId(r.id);
              setFollowingRiderId(r.id);
              setSelectedBranchId(null);
              setSelectedCustomerId(null);
              setSearchHighlight(null);
              setCenterTarget({ lat: r.lat, lng: r.lng, zoom: 15 });
            }}
            onSelectCustomer={(cu) => {
              setShowCustomers(true);
              setSelectedCustomerId(cu.id);
              setSelectedBranchId(null);
              setSelectedRiderId(null);
              setFollowingRiderId(null);
              setSearchHighlight(null);
              setCenterTarget({ lat: cu.lat, lng: cu.lng, zoom: 16 });
            }}
            onSelectPlace={handleSearchSelectPlace}
            onAddStoreAtPlace={(place) => {
              handleSearchSelectPlace(place);
                startNewLocation({ lat: place.lat, lng: place.lng, address: place.display_name || place.title });
              }}
            />

            {searchHighlight && (
              <div
                className="toast-banner"
                style={{
                  background: "rgba(255, 199, 0, 0.12)",
                  border: "1px solid var(--border-gold)",
                  color: "var(--text-primary)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#FFC700" }}>
                    {searchHighlight.title}
                  </div>
                  {searchHighlight.subtitle && (
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                      {searchHighlight.subtitle}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ padding: "5px 10px", fontSize: "11.5px" }}
                    onClick={() =>
                      startNewLocation({
                        lat: searchHighlight.lat,
                        lng: searchHighlight.lng,
                        address: searchHighlight.subtitle || searchHighlight.title,
                      })
                    }
                  >
                    <Plus size={13} /> إضافة متجر هنا
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "5px 10px", fontSize: "11.5px", borderColor: "rgba(56, 189, 248, 0.4)", color: "#38BDF8" }}
                    onClick={() =>
                      openCreateCustomerPinModal({
                        lat: searchHighlight.lat,
                        lng: searchHighlight.lng,
                        address: searchHighlight.subtitle || searchHighlight.title,
                      })
                    }
                  >
                    <MapPin size={13} /> تثبيت موقع عميل هنا
                  </button>
                  <a
                    className="btn btn-ghost"
                    style={{ padding: "5px 10px", fontSize: "11.5px", textDecoration: "none" }}
                    href={`https://www.google.com/maps/search/?api=1&query=${searchHighlight.lat},${searchHighlight.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={13} /> فتح في خريطة Google
                  </a>
                  <button
                    type="button"
                    className="icon-action-btn"
                    style={{ width: "28px", height: "28px" }}
                    onClick={() => setSearchHighlight(null)}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            <div className="map-controls-row">
              <div className="map-control-group">
                {(
                  [
                    { mode: "dark", label: "داكن" },
                    { mode: "satellite", label: "قمر صناعي" },
                    { mode: "streets", label: "شوارع" },
                    { mode: "terrain", label: "تفصيلي" },
                  ] as Array<{ mode: MapLayerMode; label: string }>
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    className={`btn ${layerMode === item.mode ? "btn-yellow" : "btn-ghost"}`}
                    style={{ padding: "5px 10px", fontSize: "11.5px" }}
                    onClick={() => setLayerMode(item.mode)}
                  >
                    <Layers size={12} /> {item.label}
                  </button>
                ))}
              </div>

              <div className="map-control-group">
                <button
                  type="button"
                  className={`btn ${showBranches ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 9px", fontSize: "11.5px" }}
                  onClick={() => setShowBranches((v) => !v)}
                >
                  <Store size={12} /> المواقع
                </button>
                <button
                  type="button"
                  className={`btn ${showCustomers ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 9px", fontSize: "11.5px" }}
                  onClick={() => setShowCustomers((v) => !v)}
                >
                  <Users size={12} /> العملاء ({customerMarkers.length})
                </button>
                <button
                  type="button"
                  className={`btn ${showRiders ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 9px", fontSize: "11.5px" }}
                  onClick={() => setShowRiders((v) => !v)}
                >
                  <Bike size={12} /> المندوبون ({riders.length})
                </button>
                <button
                  type="button"
                  className={`btn ${showTrails ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "5px 9px", fontSize: "11.5px" }}
                  onClick={() => setShowTrails((v) => !v)}
                >
                  <Route size={12} /> مسار الحركة
                </button>
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-yellow"
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() => startNewLocation()}
                >
                  <Plus size={14} /> إضافة مطعم / سوق
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "12px", borderColor: "rgba(56, 189, 248, 0.4)", color: "#38BDF8" }}
                  onClick={() => openCreateCustomerPinModal()}
                >
                  <Plus size={14} /> موقع عميل
                </button>
                <button
                  type="button"
                  className={`btn ${pickMode ? "btn-danger" : "btn-ghost"}`}
                  style={{ padding: "6px 11px", fontSize: "12px" }}
                  onClick={() => {
                    setPickMode((p) => !p);
                  }}
                >
                  <Crosshair size={13} /> {pickMode ? "إيقاف الالتقاط" : "تحديد بالنقر"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "6px 11px", fontSize: "12px" }}
                  onClick={() => setFitBoundsTrigger((n) => n + 1)}
                  title="احتواء كافة المواقع والمندوبين على الشاشة"
                >
                  <Maximize2 size={13} /> احتواء الكل
                </button>
              </div>
            </div>
          </div>

          {/* Clean Unobstructed Map Canvas */}
          <div className="map-command-canvas">
            <InteractiveMap
              branches={filteredBranches}
              riders={riders}
              customers={customerMarkers}
              showBranches={showBranches}
              showRiders={showRiders}
              showCustomers={showCustomers}
              showTrails={showTrails}
              selectedBranchId={selectedBranchId}
              onSelectBranch={(b) => {
                setSelectedBranchId(b.id);
                setSelectedRiderId(null);
                setSelectedCustomerId(null);
                setFollowingRiderId(null);
                setCenterTarget({ lat: b.lat, lng: b.lng, zoom: 15 });
              }}
              selectedRiderId={selectedRiderId}
              onSelectRider={(r) => {
                setSelectedRiderId(r.id);
                setSelectedBranchId(null);
                setSelectedCustomerId(null);
                setCenterTarget({ lat: r.lat, lng: r.lng, zoom: 15 });
              }}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={(cu) => {
                setSelectedCustomerId(cu.id);
                setSelectedBranchId(null);
                setSelectedRiderId(null);
                setFollowingRiderId(null);
                setCenterTarget({ lat: cu.lat, lng: cu.lng, zoom: 16 });
              }}
              pickMode={pickMode}
              onPickLocation={handlePickLocation}
              draftCoords={draftCoords}
              draggableBranchId={draggingBranchId}
              onDragBranchCoords={(id, lat, lng) => void handleDragBranch(id, lat, lng)}
              draggableCustomerId={draggingCustomerId}
              onDragCustomerCoords={(id, lat, lng) => void handleDragCustomer(id, lat, lng)}
              searchHighlight={searchHighlight}
              fitBoundsTrigger={fitBoundsTrigger}
              layerMode={layerMode}
              centerTarget={centerTarget}
              mapsConfig={mapsConfig}
              height={580}
            />
          </div>

          {/* Built-In Selected Entity Inspector (inside the Map Card itself) */}
          {selectedBranch && (
            <div className="map-inspector-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Store size={17} color="#FFC700" />
                    <strong style={{ fontSize: "15.5px" }}>{selectedBranch.store_name}</strong>
                    <span
                      className="status-badge"
                      style={{
                        background: `${(STORE_TYPE_META[selectedBranch.store_type] ?? STORE_TYPE_META.OTHER).color}26`,
                        color: (STORE_TYPE_META[selectedBranch.store_type] ?? STORE_TYPE_META.OTHER).color,
                        fontSize: "11px",
                      }}
                    >
                      {(STORE_TYPE_META[selectedBranch.store_type] ?? STORE_TYPE_META.OTHER).labelAr}
                    </span>
                    <span className={`status-badge ${selectedBranch.is_paused ? "badge-red" : "badge-green"}`} style={{ fontSize: "11px" }}>
                      {selectedBranch.is_paused ? "متوقف مؤقتاً" : "نشط ويستقبل الطلبات"}
                    </span>
                  </div>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    {selectedBranch.branch_name} · {selectedBranch.city}
                    {(() => {
                      const distName = selectedBranch.district_id
                        ? districts.find((d) => d.id === selectedBranch.district_id)?.name_ar
                        : "";
                      return distName ? ` (${distName})` : "";
                    })()}
                    {selectedBranch.address ? ` — ${selectedBranch.address}` : ""}
                  </div>
                  <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12px", color: "var(--text-muted)" }}>
                    <span>أجرة التوصيل: <strong style={{ color: "var(--text-primary)" }}>{selectedBranch.delivery_fee_iqd.toLocaleString("en-US")} د.ع</strong></span>
                    <span>الحد الأدنى: <strong style={{ color: "var(--text-primary)" }}>{selectedBranch.min_order_iqd.toLocaleString("en-US")} د.ع</strong></span>
                    <span>وقت التحضير: <strong style={{ color: "var(--text-primary)" }}>{selectedBranch.prep_time_minutes} دقيقة</strong></span>
                    <span style={{ direction: "ltr" }}>({selectedBranch.lat.toFixed(5)}, {selectedBranch.lng.toFixed(5)})</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  style={{ width: "30px", height: "30px" }}
                  onClick={() => {
                    setSelectedBranchId(null);
                    setDraggingBranchId(null);
                  }}
                  title="إغلاق التفاصيل"
                >
                  <X size={14} />
                </button>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" className="btn btn-yellow" style={{ padding: "6px 12px", fontSize: "12px" }} onClick={() => startEditBranch(selectedBranch)}>
                  <Edit3 size={13} /> تعديل
                </button>
                <button
                  type="button"
                  className={`btn ${draggingBranchId === selectedBranch.id ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() => {
                    const next = draggingBranchId === selectedBranch.id ? null : selectedBranch.id;
                    setDraggingBranchId(next);
                    setCenterTarget({ lat: selectedBranch.lat, lng: selectedBranch.lng, zoom: 16 });
                  }}
                >
                  <Move size={13} /> {draggingBranchId === selectedBranch.id ? "اسحب الدبوس على الخريطة" : "تحريك"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() => void handleTogglePause(selectedBranch.id)}
                >
                  {selectedBranch.is_paused ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                  {selectedBranch.is_paused ? "تشغيل" : "إيقاف"}
                </button>
                <a
                  className="btn btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "12px", textDecoration: "none" }}
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedBranch.lat},${selectedBranch.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={13} /> فتح في خريطة Google
                </a>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: "6px 12px", fontSize: "12px", marginInlineStart: "auto" }}
                  onClick={() => setDeleteConfirmTarget(selectedBranch)}
                >
                  <Trash2 size={13} /> حذف
                </button>
              </div>
            </div>
          )}

          {selectedCustomerMarker && (
            <div className="map-inspector-card" style={{ borderColor: "rgba(56, 189, 248, 0.36)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Users size={17} color="#38BDF8" />
                    <strong style={{ fontSize: "15.5px" }}>{selectedCustomerMarker.name}</strong>
                    <span className="status-badge badge-blue" style={{ fontSize: "11px" }}>
                      عميل · {selectedCustomerMarker.loyalty_tier}
                    </span>
                    <span className={`status-badge ${selectedCustomerMarker.is_active ? "badge-green" : "badge-red"}`} style={{ fontSize: "11px" }}>
                      {selectedCustomerMarker.is_active ? "حساب فعال" : "موقوف"}
                    </span>
                  </div>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    <span style={{ direction: "ltr", display: "inline-block" }}>{selectedCustomerMarker.phone}</span>
                    {" · "}
                    {selectedCustomerMarker.city_name || "بغداد"}
                    {selectedCustomerMarker.address ? ` — ${selectedCustomerMarker.address}` : ""}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", direction: "ltr", width: "fit-content" }}>
                    ({selectedCustomerMarker.lat.toFixed(5)}, {selectedCustomerMarker.lng.toFixed(5)})
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  style={{ width: "30px", height: "30px" }}
                  onClick={() => {
                    setSelectedCustomerId(null);
                    setDraggingCustomerId(null);
                  }}
                  title="إغلاق التفاصيل"
                >
                  <X size={14} />
                </button>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-yellow"
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() =>
                    openEditCustomerPinModal(
                      selectedCustomerRecord ?? {
                        id: selectedCustomerMarker.id,
                        full_name: selectedCustomerMarker.name,
                        phone: selectedCustomerMarker.phone,
                        city_name: selectedCustomerMarker.city_name,
                        default_address: selectedCustomerMarker.address,
                        default_lat: selectedCustomerMarker.lat,
                        default_lng: selectedCustomerMarker.lng,
                      },
                    )
                  }
                >
                  <Edit3 size={13} /> تعديل
                </button>
                <button
                  type="button"
                  className={`btn ${draggingCustomerId === selectedCustomerMarker.id ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() => {
                    const next = draggingCustomerId === selectedCustomerMarker.id ? null : selectedCustomerMarker.id;
                    setDraggingCustomerId(next);
                    setCenterTarget({ lat: selectedCustomerMarker.lat, lng: selectedCustomerMarker.lng, zoom: 16 });
                  }}
                >
                  <Move size={13} /> {draggingCustomerId === selectedCustomerMarker.id ? "اسحب الدبوس على الخريطة" : "تحريك"}
                </button>
                <a
                  className="btn btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "12px", textDecoration: "none" }}
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedCustomerMarker.lat},${selectedCustomerMarker.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={13} /> فتح في خريطة Google
                </a>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: "6px 12px", fontSize: "12px", marginInlineStart: "auto" }}
                  onClick={() => void handleUnpinCustomer(selectedCustomerRecord ?? selectedCustomerMarker)}
                >
                  <Trash2 size={13} /> حذف من الخريطة
                </button>
              </div>
            </div>
          )}

          {selectedRider && (
            <div className="map-inspector-card" style={{ borderColor: "rgba(16, 185, 129, 0.36)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <Bike size={17} color="#10B981" />
                    <strong style={{ fontSize: "15.5px" }}>{selectedRider.name}</strong>
                    <span
                      className={`status-badge ${
                        selectedRider.is_busy ? "badge-amber" : selectedRider.is_online ? "badge-green" : "badge-slate"
                      }`}
                      style={{ fontSize: "11px" }}
                    >
                      {selectedRider.is_busy ? "في مهمة توصيل" : selectedRider.is_online ? "متصل ومتاح" : "غير متصل"}
                    </span>
                    {selectedRider.active_order_number && (
                      <span className="status-badge badge-yellow" style={{ fontSize: "11px" }}>
                        طلب #{selectedRider.active_order_number}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    {selectedRider.city_name || "بغداد"} · {VEHICLE_AR[selectedRider.vehicle_type] ?? selectedRider.vehicle_type}
                    {selectedRider.plate_number ? ` (${selectedRider.plate_number})` : ""}
                    {" · "}
                    <span style={{ direction: "ltr", display: "inline-block" }}>{selectedRider.phone}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {selectedRider.has_live_gps ? `GPS مباشر · السرعة ${selectedRider.speed_kmh} كم/س` : "موقع مبدئي"}
                    {" · "}
                    <span style={{ direction: "ltr", display: "inline-block" }}>
                      ({selectedRider.lat.toFixed(5)}, {selectedRider.lng.toFixed(5)})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  style={{ width: "30px", height: "30px" }}
                  onClick={() => {
                    setSelectedRiderId(null);
                    setFollowingRiderId(null);
                  }}
                  title="إغلاق التفاصيل"
                >
                  <X size={14} />
                </button>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className={`btn ${followingRiderId === selectedRider.id ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                  onClick={() => {
                    const nextFollow = followingRiderId === selectedRider.id ? null : selectedRider.id;
                    setFollowingRiderId(nextFollow);
                    setCenterTarget({ lat: selectedRider.lat, lng: selectedRider.lng, zoom: 16 });
                  }}
                >
                  <Navigation size={13} /> {followingRiderId === selectedRider.id ? "إلغاء المتابعة التلقائية" : "تتبع مباشر على الخريطة"}
                </button>
                <a
                  className="btn btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "12px", textDecoration: "none" }}
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedRider.lat},${selectedRider.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={13} /> فتح في خريطة Google
                </a>
              </div>
            </div>
          )}

          {/* Clean Bottom Legend Footer (Zero Overlap with Zoom Controls) */}
          <div className="map-legend-footer">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#F59E0B", fontWeight: 700 }}>
                <Utensils size={13} /> مطعم
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#10B981", fontWeight: 700 }}>
                <ShoppingBasket size={13} /> سوبر ماركت
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#06B6D4", fontWeight: 700 }}>
                <ShoppingBasket size={13} /> سوق
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#8B5CF6", fontWeight: 700 }}>
                <Store size={13} /> بقالة
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#38BDF8", fontWeight: 700 }}>
                <User size={13} /> عميل
              </span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#10B981", fontWeight: 700 }}>
                <Bike size={13} /> مندوب متاح
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#F59E0B", fontWeight: 700 }}>
                <Bike size={13} /> في مهمة توصيل
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#94A3B8", fontWeight: 700 }}>
                <Bike size={13} /> غير متصل
              </span>
            </div>
          </div>
      </section>

      {/* Add / Edit Location Modal */}
      {formOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setFormOpen(false)}
          style={{
            background: "rgba(3, 8, 20, 0.72)",
            backdropFilter: "blur(6px)",
            padding: "18px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "650px",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              background: "var(--bg-card)",
              border: "1px solid var(--border-gold)",
              borderRadius: "24px",
              overflow: "hidden",
              boxShadow: "0 26px 68px rgba(3, 8, 20, 0.55)",
              color: "var(--text-primary)",
            }}
          >
            {/* Luxury Header Banner */}
            <div
              style={{
                position: "relative",
                background: "linear-gradient(135deg, #0D1B3E 0%, #172F66 60%, #09132B 100%)",
                padding: "20px 24px",
                color: "#FFFFFF",
                borderBottom: "1px solid rgba(255, 199, 0, 0.35)",
                display: "flex",
                alignItems: "center",
                gap: "14px",
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "15px",
                  background: "rgba(255, 199, 0, 0.16)",
                  border: "1px solid rgba(255, 199, 0, 0.55)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Store size={23} color="#FFC700" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>
                  {formMode === "edit_branch" ? "تعديل موقع مطعم / سوق" : "إضافة مطعم أو سوق على الخريطة"}
                </h3>
                <div style={{ fontSize: "12.5px", color: "rgba(255, 255, 255, 0.76)", marginTop: "3px" }}>
                  {formMode === "edit_branch"
                    ? "حدّث تفاصيل الفرع والإحداثيات وأجور التوصيل بدقة"
                    : "أضف متجراً جديداً أو فرعاً إضافياً ليظهر مباشرةً على الخريطة وفي تطبيق العميل"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  background: "rgba(255, 255, 255, 0.1)",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
                title="إغلاق"
              >
                <X size={17} />
              </button>
            </div>

            <form
              onSubmit={handleSaveForm}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
              }}
            >
              {/* Scrollable Body */}
              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "20px 24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                {/* Segmented Mode Switcher */}
                {formMode !== "edit_branch" && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "8px",
                      padding: "6px",
                      borderRadius: "14px",
                      background: "var(--bg-card-elevated)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setFormMode("create_store")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: formMode === "create_store" ? "1px solid rgba(255, 199, 0, 0.6)" : "1px solid transparent",
                        background: formMode === "create_store" ? "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)" : "transparent",
                        color: formMode === "create_store" ? "#0D1B3E" : "var(--text-secondary)",
                        fontWeight: 800,
                        fontSize: "13px",
                        cursor: "pointer",
                      }}
                    >
                      <Plus size={15} />
                      <span>متجر جديد + موقعه</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMode("create_branch")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: formMode === "create_branch" ? "1px solid rgba(255, 199, 0, 0.6)" : "1px solid transparent",
                        background: formMode === "create_branch" ? "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)" : "transparent",
                        color: formMode === "create_branch" ? "#0D1B3E" : "var(--text-secondary)",
                        fontWeight: 800,
                        fontSize: "13px",
                        cursor: "pointer",
                      }}
                    >
                      <MapPin size={15} />
                      <span>فرع إضافي لمتجر موجود</span>
                    </button>
                  </div>
                )}

                {/* Section 1: Store & Branch Details */}
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "16px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 800, color: "var(--yellow-hover)" }}>
                    <Utensils size={15} />
                    <span>بيانات المتجر والفرع</span>
                  </div>

                  {formMode === "create_branch" ? (
                    <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      اختر المتجر الموجود
                      <select
                        className="form-control"
                        style={{ marginTop: "6px" }}
                        value={existingStoreId}
                        onChange={(e) => setExistingStoreId(e.target.value)}
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name_ar} ({STORE_TYPE_META[s.store_type]?.labelAr ?? s.store_type})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <div className="form-grid-2">
                        <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          التصنيف (مطعم / سوق / صيدلية)
                          <select
                            className="form-control"
                            style={{ marginTop: "6px" }}
                            value={storeType}
                            onChange={(e) => setStoreType(e.target.value as typeof storeType)}
                          >
                            {STORE_TYPES.map((st) => (
                              <option key={st.code} value={st.code}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          الاسم بالعربية *
                          <input
                            className="form-control"
                            style={{ marginTop: "6px" }}
                            required
                            placeholder="مثال: مطعم البغدادي"
                            value={storeNameAr}
                            onChange={(e) => setStoreNameAr(e.target.value)}
                          />
                        </label>
                      </div>
                      <div className="form-grid-2">
                        <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          الاسم بالإنجليزية (اختياري)
                          <input
                            className="form-control"
                            style={{ marginTop: "6px" }}
                            dir="ltr"
                            placeholder="Al-Baghdadi Restaurant"
                            value={storeNameEn}
                            onChange={(e) => setStoreNameEn(e.target.value)}
                          />
                        </label>
                        <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          اسم الفرع *
                          <input
                            className="form-control"
                            style={{ marginTop: "6px" }}
                            required
                            placeholder="مثال: فرع الكرادة"
                            value={branchName}
                            onChange={(e) => setBranchName(e.target.value)}
                          />
                        </label>
                      </div>
                    </>
                  )}

                  {formMode === "create_branch" && (
                    <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      اسم الفرع *
                      <input
                        className="form-control"
                        style={{ marginTop: "6px" }}
                        required
                        placeholder="مثال: فرع المنصور"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                      />
                    </label>
                  )}
                </div>

                {/* Section 2: Address & GPS Coordinates */}
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "16px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 800, color: "#38BDF8" }}>
                    <MapPin size={15} />
                    <span>الموقع الجغرافي والإحداثيات</span>
                  </div>

                  <div className="form-grid-2">
                    <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      المدينة *
                      <select
                        className="form-control"
                        style={{ marginTop: "6px" }}
                        value={cityId}
                        onChange={(e) => {
                          setCityId(e.target.value);
                          setDistrictId("");
                        }}
                      >
                        {cities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name_ar}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      الحي / المنطقة
                      <select
                        className="form-control"
                        style={{ marginTop: "6px" }}
                        value={districtId}
                        onChange={(e) => setDistrictId(e.target.value)}
                      >
                        <option value="">— اختياري —</option>
                        {cityDistricts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name_ar}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)" }}>
                    العنوان التفصيلي *
                    <input
                      className="form-control"
                      style={{ marginTop: "6px" }}
                      required
                      placeholder="شارع 14 رمضان، المنصور"
                      value={addressText}
                      onChange={(e) => setAddressText(e.target.value)}
                    />
                  </label>

                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "12px",
                      background: "rgba(56, 189, 248, 0.08)",
                      border: "1px dashed rgba(56, 189, 248, 0.4)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div className="form-grid-2">
                      <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                        خط العرض (Latitude)
                        <input
                          className="form-control"
                          style={{ marginTop: "5px", direction: "ltr", fontFamily: "monospace" }}
                          value={latStr}
                          onChange={(e) => setLatStr(e.target.value)}
                          required
                        />
                      </label>
                      <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                        خط الطول (Longitude)
                        <input
                          className="form-control"
                          style={{ marginTop: "5px", direction: "ltr", fontFamily: "monospace" }}
                          value={lngStr}
                          onChange={(e) => setLngStr(e.target.value)}
                          required
                        />
                      </label>
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#38BDF8", display: "flex", alignItems: "center", gap: "6px", fontWeight: 600 }}>
                      <Crosshair size={13} />
                      <span>يمكنك سحب الدبوس الأصفر أو النقر مباشرةً على الخريطة لتحديد الموقع بدقة.</span>
                    </div>
                  </div>
                </div>

                {/* Section 3: Delivery & Prep Rules */}
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "16px",
                    background: "var(--bg-card-elevated)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 800, color: "#10B981" }}>
                    <Bike size={15} />
                    <span>إعدادات التوصيل ووقت التحضير</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      أجرة التوصيل (د.ع)
                      <input
                        type="number"
                        className="form-control"
                        style={{ marginTop: "5px" }}
                        value={deliveryFee}
                        onChange={(e) => setDeliveryFee(e.target.value)}
                      />
                    </label>
                    <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      الحد الأدنى للطلب (د.ع)
                      <input
                        type="number"
                        className="form-control"
                        style={{ marginTop: "5px" }}
                        value={minOrder}
                        onChange={(e) => setMinOrder(e.target.value)}
                      />
                    </label>
                    <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                      وقت التحضير (دقيقة)
                      <input
                        type="number"
                        className="form-control"
                        style={{ marginTop: "5px" }}
                        value={prepTime}
                        onChange={(e) => setPrepTime(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Sticky Footer Actions */}
              <div
                style={{
                  padding: "14px 24px",
                  borderTop: "1px solid var(--border-subtle)",
                  background: "var(--bg-card)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: "10px",
                }}
              >
                <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)}>
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "11px 22px",
                    borderRadius: "12px",
                    border: "none",
                    background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
                    color: "#0D1B3E",
                    fontWeight: 900,
                    fontSize: "13.5px",
                    cursor: saving ? "wait" : "pointer",
                    boxShadow: "0 8px 22px rgba(255, 199, 0, 0.28)",
                  }}
                >
                  <MapPin size={16} />
                  <span>
                    {saving ? "جارٍ الحفظ..." : formMode === "edit_branch" ? "حفظ التعديلات" : "إضافة الموقع على الخريطة"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Branch Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteConfirmTarget(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px", color: "#F87171" }}>
              <ShieldAlert size={22} />
              <h3 style={{ margin: 0 }}>تأكيد حذف الموقع</h3>
            </div>
            <p style={{ fontSize: "14px", margin: "0 0 16px" }}>
              هل أنت متأكد من حذف فرع <strong>«{deleteConfirmTarget.name}»</strong> من الخريطة؟
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteConfirmTarget(null)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void handleConfirmDeleteBranch()}>
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Maps Settings Modal */}
      {configModalOpen && (
        <div className="modal-backdrop" onClick={() => setConfigModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>إعدادات محرك الخرائط (Google Maps)</h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
              اختر تشغيل Google Maps الأصلي عبر مفتاح Google API، أو استخدام خرائط القمر الصناعي والشوارع التفاعلية بدون مفتاح.
            </p>
            <form onSubmit={handleSaveMapsConfig} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <label style={{ fontSize: "13px" }}>
                مزود الخرائط
                <select
                  className="form-control"
                  style={{ marginTop: "4px" }}
                  value={cfgProvider}
                  onChange={(e) => setCfgProvider(e.target.value as "google" | "leaflet_satellite")}
                >
                  <option value="leaflet_satellite">خرائط تفاعلية + قمر صناعي (مفتوحة بدون مفتاح)</option>
                  <option value="google">Google Maps JS API (مفتاح Google)</option>
                </select>
              </label>

              <label style={{ fontSize: "13px" }}>
                Google Maps API Key
                <input
                  className="form-control"
                  style={{ marginTop: "4px", direction: "ltr" }}
                  placeholder="AIzaSy..."
                  value={cfgApiKey}
                  onChange={(e) => setCfgApiKey(e.target.value)}
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setConfigModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow">
                  حفظ الإعدادات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Location Modal */}
      {customerModalOpen && (
        <div className="modal-backdrop" onClick={() => setCustomerModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "480px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveCustomerPin} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "16px" }}>
                  {custModalMode === "edit"
                    ? "تعديل موقع العميل على الخريطة"
                    : custModalMode === "assign_existing"
                      ? "تحديد موقع لعميل موجود"
                      : "إضافة عميل وموقعه على الخريطة"}
                </h3>
                <button type="button" className="icon-action-btn" onClick={() => setCustomerModalOpen(false)}>
                  <X size={15} />
                </button>
              </div>

              <div className="modal-body">
                {custModalMode !== "edit" && (
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className={`btn ${custModalMode === "create" ? "btn-yellow" : "btn-ghost"}`}
                      style={{ flex: 1, fontSize: "12.5px" }}
                      onClick={() => setCustModalMode("create")}
                    >
                      عميل جديد + موقعه
                    </button>
                    <button
                      type="button"
                      className={`btn ${custModalMode === "assign_existing" ? "btn-yellow" : "btn-ghost"}`}
                      style={{ flex: 1, fontSize: "12.5px" }}
                      onClick={() => setCustModalMode("assign_existing")}
                    >
                      تحديد موقع لعميل موجود
                    </button>
                  </div>
                )}

                {custModalMode === "assign_existing" ? (
                  <div className="form-grid-2" style={{ gap: "10px" }}>
                    <div className="form-field form-field-full">
                      <label className="form-label">اختر العميل *</label>
                      <select
                        className="form-control"
                        value={custExistingId}
                        onChange={(e) => {
                          const cid = e.target.value;
                          setCustExistingId(cid);
                          const match = customers.find((c) => c.id === cid);
                          if (match) {
                            setCustCity(match.city_name || "بغداد");
                            if (match.default_address) setCustAddress(match.default_address);
                            if (match.default_lat != null && match.default_lng != null) {
                              setCustLatStr(match.default_lat.toFixed(6));
                              setCustLngStr(match.default_lng.toFixed(6));
                            }
                          }
                        }}
                        required
                      >
                        <option value="">-- اختر عميلاً --</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {(c.full_name || c.phone)} · {c.phone} {c.has_location ? "(محدد)" : "(بدون موقع)"}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label">المدينة</label>
                      <input
                        className="form-control"
                        value={custCity}
                        onChange={(e) => setCustCity(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">العنوان التفصيلي</label>
                      <input
                        className="form-control"
                        placeholder="المنصور، شارع 14 رمضان..."
                        value={custAddress}
                        onChange={(e) => setCustAddress(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">خط العرض (Lat) *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={custLatStr}
                        onChange={(e) => setCustLatStr(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">خط الطول (Lng) *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={custLngStr}
                        onChange={(e) => setCustLngStr(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div className="form-grid-2" style={{ gap: "10px" }}>
                    <div className="form-field">
                      <label className="form-label">اسم العميل *</label>
                      <input
                        className="form-control"
                        placeholder="علي حسين"
                        value={custFullName}
                        onChange={(e) => setCustFullName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">رقم الهاتف *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={custPhone}
                        disabled={custModalMode === "edit"}
                        onChange={(e) => setCustPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">المدينة</label>
                      <input
                        className="form-control"
                        value={custCity}
                        onChange={(e) => setCustCity(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">العنوان التفصيلي</label>
                      <input
                        className="form-control"
                        placeholder="المنصور، شارع 14 رمضان..."
                        value={custAddress}
                        onChange={(e) => setCustAddress(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">خط العرض (Lat) *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={custLatStr}
                        onChange={(e) => setCustLatStr(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">خط الطول (Lng) *</label>
                      <input
                        className="form-control"
                        style={{ direction: "ltr" }}
                        value={custLngStr}
                        onChange={(e) => setCustLngStr(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}
                <div style={{ fontSize: "12px", color: "#38BDF8" }}>
                  تلميح: أثناء فتح هذه النافذة يمكنك النقر في أي مكان على الخريطة أو سحب الدبوس لالتقاط موقع العميل تلقائياً.
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setCustomerModalOpen(false)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingCustomer}>
                  {savingCustomer ? "جارٍ الحفظ..." : "حفظ موقع العميل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
