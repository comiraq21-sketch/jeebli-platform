import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  MapPin,
  PackagePlus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "./PaginationBar";
import type {
  AdminMerchantStoreRecord,
  CategoryRecord,
  CityRecord,
  CustomerRecord,
  DistrictRecord,
  OrderRecord,
  PaginationMeta,
  RiderRecord,
  RiderSubscriptionRecord,
  SubscriptionPlanRecord,
} from "../types/api";

function TabErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      style={{
        padding: "10px 14px",
        borderRadius: "10px",
        background: "rgba(239,68,68,0.08)",
        border: "1px solid rgba(239,68,68,0.28)",
        color: "#DC2626",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "10px",
        fontSize: "13px",
      }}
    >
      <span>{message}</span>
      <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={onRetry}>
        <RefreshCw size={12} /> إعادة المحاولة
      </button>
    </div>
  );
}

/* ============================================================================
 * 1. CATALOG TOOLS PANEL (Full CRUD: Categories, Inventory & Low-Stock, Variants, Options, Service Areas)
 * ========================================================================== */
export function CatalogToolsPanel({
  stores,
  onToast,
}: {
  stores: AdminMerchantStoreRecord[];
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"categories" | "inventory" | "variants" | "areas">("categories");
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [inventory, setInventory] = useState<Array<Record<string, unknown>>>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [variants, setVariants] = useState<Array<Record<string, unknown>>>([]);
  const [options, setOptions] = useState<Array<Record<string, unknown>>>([]);
  const [serviceAreas, setServiceAreas] = useState<Array<Record<string, unknown>>>([]);
  const [geofences, setGeofences] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [tabErrors, setTabErrors] = useState<Record<string, string | null>>({});

  // Forms state
  const [newCatName, setNewCatName] = useState("");
  const [varProductId, setVarProductId] = useState("");
  const [varNameAr, setVarNameAr] = useState("");
  const [varPriceDelta, setVarPriceDelta] = useState("0");
  const [optProductId, setOptProductId] = useState("");
  const [optGroupAr, setOptGroupAr] = useState("");
  const [optNameAr, setOptNameAr] = useState("");
  const [optPriceDelta, setOptPriceDelta] = useState("0");
  const [areaBranchId, setAreaBranchId] = useState("");
  const [areaGeofenceId, setAreaGeofenceId] = useState("");

  const activeStore = stores.find((s) => s.id === storeId);
  const storeBranches = activeStore?.branches ?? [];

  useEffect(() => {
    if (!storeId && stores[0]?.id) setStoreId(stores[0].id);
  }, [stores, storeId]);

  useEffect(() => {
    if (storeBranches[0]?.id && !storeBranches.some((b) => b.id === areaBranchId)) {
      setAreaBranchId(storeBranches[0].id);
    }
  }, [storeId, storeBranches, areaBranchId]);

  async function loadAll() {
    setLoading(true);
    const errs: Record<string, string | null> = {};
    const [catsRes, prodRes, invRes, varsRes, optsRes, areasRes, geoRes] = await Promise.allSettled([
      api.getCategories(storeId ? `store=${storeId}` : ""),
      storeId ? api.getStoreProducts(storeId) : Promise.resolve([]),
      lowStockOnly
        ? api.getLowStockInventory(areaBranchId ? `branch=${areaBranchId}` : "")
        : api.getInventory(storeId ? `product__store=${storeId}` : ""),
      api.getProductVariants(),
      api.getProductOptions(),
      api.getServiceAreas(areaBranchId ? `branch=${areaBranchId}` : ""),
      api.getGeofences(),
    ]);

    if (catsRes.status === "fulfilled") setCategories(catsRes.value);
    else errs.categories = catsRes.reason instanceof Error ? catsRes.reason.message : "تعذر تحميل التصنيفات.";

    if (prodRes.status === "fulfilled") {
      setProducts(prodRes.value);
      if (prodRes.value[0]?.id) {
        const firstId = String(prodRes.value[0].id);
        setVarProductId((p) => p || firstId);
        setOptProductId((p) => p || firstId);
      }
    }

    if (invRes.status === "fulfilled") setInventory(invRes.value);
    else errs.inventory = invRes.reason instanceof Error ? invRes.reason.message : "تعذر تحميل المخزون.";

    if (varsRes.status === "fulfilled") setVariants(varsRes.value);
    else errs.variants = varsRes.reason instanceof Error ? varsRes.reason.message : "تعذر تحميل المتغيرات.";

    if (optsRes.status === "fulfilled") setOptions(optsRes.value);
    else errs.variants = errs.variants || (optsRes.reason instanceof Error ? optsRes.reason.message : "تعذر تحميل الخيارات.");

    if (areasRes.status === "fulfilled") setServiceAreas(areasRes.value);
    else errs.areas = areasRes.reason instanceof Error ? areasRes.reason.message : "تعذر تحميل مناطق الخدمة.";

    if (geoRes.status === "fulfilled") {
      setGeofences(geoRes.value);
      if (geoRes.value[0]?.id) setAreaGeofenceId((g) => g || String(geoRes.value[0].id));
    }

    setTabErrors(errs);
    setLoading(false);
  }

  useEffect(() => {
    if (open) void loadAll();
  }, [open, storeId, lowStockOnly]);

  const lowStockCount = inventory.filter(
    (i) => Boolean(i.is_low_stock) || Number(i.quantity_on_hand ?? 0) <= Number(i.low_stock_threshold ?? 5)
  ).length;

  return (
    <section className="panel-card">
      <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h3 className="panel-title">
            <Boxes size={18} color="#FFC700" />
            <span>أدوات الكتالوج والمخزون المتقدمة (تصنيفات، استيراد/تصدير، متغيرات، خيارات، مناطق خدمة)</span>
          </h3>
          {lowStockCount > 0 && (
            <span className="status-badge badge-amber" style={{ marginTop: "4px" }}>
              <AlertTriangle size={12} /> تنبيه نقص مخزون: {lowStockCount} منتج
            </span>
          )}
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen((v) => !v)}>
          {open ? "إخفاء الأدوات" : "فتح أدوات الكتالوج"}
        </button>
      </div>

      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="form-control"
              style={{ maxWidth: "240px" }}
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name_ar}</option>
              ))}
            </select>
            {storeId && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void api.exportStoreProductsCsv(storeId).catch((e) => onToast("error", e.message))}
                >
                  <Download size={14} /> تصدير منتجات CSV
                </button>
                <label className="btn btn-yellow" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> استيراد منتجات CSV
                  <input
                    type="file"
                    accept=".csv,.xlsx"
                    style={{ display: "none" }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file || !storeId) return;
                      try {
                        const res = await api.importStoreProductsCsv(storeId, file);
                        onToast("success", `تم الاستيراد: ${res.created} جديد، ${res.updated} محدث.`);
                        void loadAll();
                      } catch (err) {
                        onToast("error", err instanceof Error ? err.message : "فشل الاستيراد.");
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              </>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => void loadAll()} disabled={loading}>
              <RefreshCw size={14} /> تحديث
            </button>
          </div>

          <div className="drawer-tabs">
            <button className={`drawer-tab ${tab === "categories" ? "active" : ""}`} onClick={() => setTab("categories")}>
              التصنيفات ({categories.length})
            </button>
            <button className={`drawer-tab ${tab === "inventory" ? "active" : ""}`} onClick={() => setTab("inventory")}>
              المخزون ونقص الكمية ({inventory.length})
            </button>
            <button className={`drawer-tab ${tab === "variants" ? "active" : ""}`} onClick={() => setTab("variants")}>
              المتغيرات والخيارات ({variants.length + options.length})
            </button>
            <button className={`drawer-tab ${tab === "areas" ? "active" : ""}`} onClick={() => setTab("areas")}>
              مناطق خدمة المتجر ({serviceAreas.length})
            </button>
          </div>

          {tabErrors[tab] && <TabErrorBanner message={tabErrors[tab]!} onRetry={() => void loadAll()} />}

          {/* TAB 1: CATEGORIES CRUD */}
          {tab === "categories" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  try {
                    await api.createCategory({ store: storeId || null, name_ar: newCatName.trim() });
                    setNewCatName("");
                    onToast("success", "تمت إضافة التصنيف.");
                    void loadAll();
                  } catch (err) {
                    onToast("error", err instanceof Error ? err.message : "تعذر إضافة التصنيف.");
                  }
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
              >
                <input
                  className="form-control"
                  style={{ maxWidth: "240px" }}
                  placeholder="اسم التصنيف الجديد..."
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة تصنيف</button>
              </form>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr><th>التصنيف</th><th>الحالة</th><th>إجراءات</th></tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => (
                      <tr key={cat.id}>
                        <td><strong>{cat.name_ar}</strong></td>
                        <td>{cat.is_active ? "فعال" : "موقوف"}</td>
                        <td style={{ display: "flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "4px 8px", fontSize: "12px" }}
                            onClick={async () => {
                              const nextName = window.prompt("الاسم الجديد للتصنيف:", cat.name_ar);
                              if (!nextName?.trim()) return;
                              try {
                                await api.updateCategory(cat.id, { name_ar: nextName.trim() });
                                onToast("success", "تم تعديل التصنيف.");
                                void loadAll();
                              } catch (e) {
                                onToast("error", e instanceof Error ? e.message : "تعذر التعديل.");
                              }
                            }}
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ padding: "4px 8px", fontSize: "12px" }}
                            onClick={async () => {
                              if (!window.confirm(`تأكيد حذف التصنيف «${cat.name_ar}»؟`)) return;
                              try {
                                await api.deleteCategory(cat.id);
                                onToast("success", "تم حذف التصنيف.");
                                void loadAll();
                              } catch (e) {
                                onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
                              }
                            }}
                          >
                            <Trash2 size={12} /> حذف
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: INVENTORY & LOW-STOCK */}
          {tab === "inventory" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <button
                  type="button"
                  className={`btn ${lowStockOnly ? "btn-yellow" : "btn-ghost"}`}
                  onClick={() => setLowStockOnly((v) => !v)}
                >
                  <AlertTriangle size={14} /> {lowStockOnly ? "عرض كل المخزون" : "عرض تنبيهات نقص المخزون فقط (low-stock)"}
                </button>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr><th>المنتج</th><th>الكمية المتوفرة</th><th>حد التنبيه</th><th>تتبع المخزون</th><th>إجراءات</th></tr>
                  </thead>
                  <tbody>
                    {inventory.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد سجلات مخزون مطابقة.</td></tr>
                    ) : (
                      inventory.map((inv) => {
                        const id = String(inv.id);
                        const qty = Number(inv.quantity_on_hand ?? 0);
                        const thr = Number(inv.low_stock_threshold ?? 5);
                        const tracked = Boolean(inv.track_inventory);
                        return (
                          <tr key={id}>
                            <td><strong>{String(inv.product_name_ar || inv.product || id)}</strong></td>
                            <td>
                              <span className={`status-badge ${qty <= thr ? "badge-red" : "badge-green"}`}>
                                {qty}
                              </span>
                            </td>
                            <td>{thr}</td>
                            <td>{tracked ? "مفعل" : "متوقف"}</td>
                            <td style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 8px", fontSize: "12px" }}
                                onClick={async () => {
                                  const nextQty = window.prompt("الكمية الجديدة (quantity_on_hand):", String(qty));
                                  if (nextQty === null) return;
                                  try {
                                    await api.updateInventory(id, { quantity_on_hand: Number(nextQty) });
                                    onToast("success", "تم تحديث الكمية.");
                                    void loadAll();
                                  } catch (e) {
                                    onToast("error", e instanceof Error ? e.message : "تعذر التحديث.");
                                  }
                                }}
                              >
                                تعديل الكمية
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 8px", fontSize: "12px" }}
                                onClick={async () => {
                                  const nextThr = window.prompt("حد تنبيه النقص الجديد (low_stock_threshold):", String(thr));
                                  if (nextThr === null) return;
                                  try {
                                    await api.updateInventory(id, { low_stock_threshold: Number(nextThr) });
                                    onToast("success", "تم تحديث حد تنبيه المخزون.");
                                    void loadAll();
                                  } catch (e) {
                                    onToast("error", e instanceof Error ? e.message : "تعذر التحديث.");
                                  }
                                }}
                              >
                                تعديل حد التنبيه
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: VARIANTS & OPTIONS FULL CRUD */}
          {tab === "variants" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: "13.5px" }}>متغيرات المنتجات (Variants)</h4>
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    if (!varProductId || !varNameAr.trim()) return;
                    try {
                      await api.createProductVariant({
                        product: varProductId,
                        name_ar: varNameAr.trim(),
                        price_delta_iqd: Number(varPriceDelta) || 0,
                        is_available: true,
                      });
                      setVarNameAr("");
                      setVarPriceDelta("0");
                      onToast("success", "تمت إضافة المتغير.");
                      void loadAll();
                    } catch (err) {
                      onToast("error", err instanceof Error ? err.message : "تعذر إضافة المتغير.");
                    }
                  }}
                  style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}
                >
                  <select className="form-control" style={{ maxWidth: "200px" }} value={varProductId} onChange={(e) => setVarProductId(e.target.value)}>
                    <option value="">اختر منتجاً...</option>
                    {products.map((p) => (
                      <option key={String(p.id)} value={String(p.id)}>{String(p.name_ar || p.id)}</option>
                    ))}
                  </select>
                  <input className="form-control" style={{ maxWidth: "180px" }} placeholder="اسم المتغير (مثلاً: حجم كبير)" value={varNameAr} onChange={(e) => setVarNameAr(e.target.value)} />
                  <input type="number" className="form-control" style={{ maxWidth: "130px" }} placeholder="فرق السعر د.ع" value={varPriceDelta} onChange={(e) => setVarPriceDelta(e.target.value)} />
                  <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة متغير</button>
                </form>
                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead><tr><th>المتغير</th><th>فرق السعر</th><th>التوفر</th><th>إجراءات</th></tr></thead>
                    <tbody>
                      {variants.length === 0 ? (
                        <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد متغيرات.</td></tr>
                      ) : (
                        variants.map((v) => {
                          const id = String(v.id);
                          return (
                            <tr key={id}>
                              <td><strong>{String(v.name_ar || "")}</strong></td>
                              <td>{Number(v.price_delta_iqd ?? 0).toLocaleString()} د.ع</td>
                              <td>{v.is_available ? "متاح" : "غير متاح"}</td>
                              <td style={{ display: "flex", gap: "6px" }}>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: "4px 8px", fontSize: "12px" }}
                                  onClick={async () => {
                                    const next = window.prompt("الاسم الجديد للمتغير:", String(v.name_ar || ""));
                                    if (!next?.trim()) return;
                                    try {
                                      await api.updateProductVariant(id, { name_ar: next.trim() });
                                      onToast("success", "تم تعديل المتغير.");
                                      void loadAll();
                                    } catch (e) {
                                      onToast("error", e instanceof Error ? e.message : "تعذر التعديل.");
                                    }
                                  }}
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  style={{ padding: "4px 8px", fontSize: "12px" }}
                                  onClick={async () => {
                                    if (!window.confirm("تأكيد حذف هذا المتغير؟")) return;
                                    try {
                                      await api.deleteProductVariant(id);
                                      onToast("success", "تم حذف المتغير.");
                                      void loadAll();
                                    } catch (e) {
                                      onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
                                    }
                                  }}
                                >
                                  حذف
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: "13.5px" }}>خيارات وإضافات المنتجات (Options)</h4>
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    if (!optProductId || !optGroupAr.trim() || !optNameAr.trim()) return;
                    try {
                      await api.createProductOption({
                        product: optProductId,
                        group_name_ar: optGroupAr.trim(),
                        option_name_ar: optNameAr.trim(),
                        price_delta_iqd: Number(optPriceDelta) || 0,
                        is_required: false,
                        max_select: 1,
                        is_available: true,
                      });
                      setOptGroupAr("");
                      setOptNameAr("");
                      setOptPriceDelta("0");
                      onToast("success", "تمت إضافة الخيار.");
                      void loadAll();
                    } catch (err) {
                      onToast("error", err instanceof Error ? err.message : "تعذر إضافة الخيار.");
                    }
                  }}
                  style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}
                >
                  <select className="form-control" style={{ maxWidth: "180px" }} value={optProductId} onChange={(e) => setOptProductId(e.target.value)}>
                    <option value="">اختر منتجاً...</option>
                    {products.map((p) => (
                      <option key={String(p.id)} value={String(p.id)}>{String(p.name_ar || p.id)}</option>
                    ))}
                  </select>
                  <input className="form-control" style={{ maxWidth: "150px" }} placeholder="المجموعة (مثلاً: إضافات)" value={optGroupAr} onChange={(e) => setOptGroupAr(e.target.value)} />
                  <input className="form-control" style={{ maxWidth: "150px" }} placeholder="الخيار (مثلاً: جبن إضافي)" value={optNameAr} onChange={(e) => setOptNameAr(e.target.value)} />
                  <input type="number" className="form-control" style={{ maxWidth: "110px" }} placeholder="السعر د.ع" value={optPriceDelta} onChange={(e) => setOptPriceDelta(e.target.value)} />
                  <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة خيار</button>
                </form>
                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead><tr><th>المجموعة</th><th>الخيار</th><th>فرق السعر</th><th>إجراءات</th></tr></thead>
                    <tbody>
                      {options.length === 0 ? (
                        <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد خيارات.</td></tr>
                      ) : (
                        options.map((o) => {
                          const id = String(o.id);
                          return (
                            <tr key={id}>
                              <td>{String(o.group_name_ar || "")}</td>
                              <td><strong>{String(o.option_name_ar || "")}</strong></td>
                              <td>{Number(o.price_delta_iqd ?? 0).toLocaleString()} د.ع</td>
                              <td style={{ display: "flex", gap: "6px" }}>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: "4px 8px", fontSize: "12px" }}
                                  onClick={async () => {
                                    const next = window.prompt("اسم الخيار الجديد:", String(o.option_name_ar || ""));
                                    if (!next?.trim()) return;
                                    try {
                                      await api.updateProductOption(id, { option_name_ar: next.trim() });
                                      onToast("success", "تم تعديل الخيار.");
                                      void loadAll();
                                    } catch (e) {
                                      onToast("error", e instanceof Error ? e.message : "تعذر التعديل.");
                                    }
                                  }}
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  style={{ padding: "4px 8px", fontSize: "12px" }}
                                  onClick={async () => {
                                    if (!window.confirm("تأكيد حذف هذا الخيار؟")) return;
                                    try {
                                      await api.deleteProductOption(id);
                                      onToast("success", "تم حذف الخيار.");
                                      void loadAll();
                                    } catch (e) {
                                      onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
                                    }
                                  }}
                                >
                                  حذف
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: STORE SERVICE AREAS FULL CRUD */}
          {tab === "areas" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  if (!areaBranchId || !areaGeofenceId) return;
                  try {
                    await api.createServiceArea({
                      branch: areaBranchId,
                      geofence: areaGeofenceId,
                      delivery_fee_override_iqd: null,
                      is_active: true,
                    });
                    onToast("success", "تمت إضافة منطقة خدمة المتجر (أجرة التوصيل تُدار من الزونات).");
                    void loadAll();
                  } catch (err) {
                    onToast("error", err instanceof Error ? err.message : "تعذر إضافة منطقة الخدمة.");
                  }
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
              >
                <select className="form-control" style={{ maxWidth: "200px" }} value={areaBranchId} onChange={(e) => setAreaBranchId(e.target.value)}>
                  <option value="">اختر الفرع...</option>
                  {storeBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <select className="form-control" style={{ maxWidth: "220px" }} value={areaGeofenceId} onChange={(e) => setAreaGeofenceId(e.target.value)}>
                  <option value="">اختر النطاق الجغرافي...</option>
                  {geofences.map((g) => (
                    <option key={String(g.id)} value={String(g.id)}>{String(g.name || g.id)}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-yellow"><Plus size={14} /> ربط منطقة خدمة</button>
              </form>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>الفرع</th><th>النطاق الجغرافي</th><th>أجرة التوصيل</th><th>الحالة</th><th>إجراءات</th></tr></thead>
                  <tbody>
                    {serviceAreas.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد مناطق خدمة مسجلة.</td></tr>
                    ) : (
                      serviceAreas.map((sa) => {
                        const id = String(sa.id);
                        const branchObj = storeBranches.find((b) => b.id === String(sa.branch));
                        const geoObj = geofences.find((g) => String(g.id) === String(sa.geofence));
                        const branchLabel = branchObj?.name || String(sa.branch_name || "فرع المتجر");
                        const geoLabel = String(geoObj?.name || sa.geofence_name || "نطاق جغرافي");
                        return (
                          <tr key={id}>
                            <td><strong>{branchLabel}</strong></td>
                            <td>{geoLabel}</td>
                            <td><span className="status-badge badge-slate">من الزونات وأجور التوصيل</span></td>
                            <td>{sa.is_active ? "فعال" : "موقوف"}</td>
                            <td style={{ display: "flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: "4px 8px", fontSize: "12px" }}
                                onClick={async () => {
                                  if (!window.confirm("تأكيد حذف منطقة الخدمة؟")) return;
                                  try {
                                    await api.deleteServiceArea(id);
                                    onToast("success", "تم حذف منطقة الخدمة.");
                                    void loadAll();
                                  } catch (e) {
                                    onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
                                  }
                                }}
                              >
                                حذف
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ============================================================================
 * 2. ORDERS TOOLS PANEL (Manual Order Create, Assign Rider, Pricing Rules CRUD, Server CSV Export & Invoice)
 * ========================================================================== */
export function OrdersToolsPanel({
  orders,
  exportQuery = "",
  onChanged,
  onToast,
}: {
  orders: OrderRecord[];
  exportQuery?: string;
  onChanged: () => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);

  const [pricingRules, setPricingRules] = useState<Array<Record<string, unknown>>>([]);
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [toolsError, setToolsError] = useState<string | null>(null);

  // Assign rider
  const [assignOrderId, setAssignOrderId] = useState("");
  const [assignRiderId, setAssignRiderId] = useState("");

  // Manual order creation form
  const [manualCustomerId, setManualCustomerId] = useState("");
  const [manualOrderType, setManualOrderType] = useState("CUSTOM_SHOPPING");
  const [manualPaymentMethod, setManualPaymentMethod] = useState("COD");
  const [manualItemName, setManualItemName] = useState("");
  const [manualItemQty, setManualItemQty] = useState("1");
  const [manualItemPrice, setManualItemPrice] = useState("5000");
  const [manualDropoff, setManualDropoff] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [creatingOrder, setCreatingOrder] = useState(false);

  async function loadTools() {
    setToolsError(null);
    const [rulesRes, ridersRes, custRes] = await Promise.allSettled([
      api.getPricingRules(),
      api.getAdminRiders("status=ACTIVE"),
      api.getCustomers("page=1&page_size=50"),
    ]);
    const errs: string[] = [];
    if (rulesRes.status === "fulfilled") setPricingRules(rulesRes.value);
    else errs.push("قواعد التسعير");
    if (ridersRes.status === "fulfilled") setRiders(ridersRes.value);
    else errs.push("المندوبين");
    if (custRes.status === "fulfilled") setCustomers(custRes.value);
    if (errs.length > 0) setToolsError(`تعذر تحميل: ${errs.join("، ")}`);
  }

  useEffect(() => {
    if (open || showManualModal) void loadTools();
  }, [open, showManualModal]);

  async function handleCreateManualOrder(e: FormEvent) {
    e.preventDefault();
    if (!manualDropoff.trim()) {
      onToast("error", "يرجى إدخال عنوان التوصيل.");
      return;
    }
    if (!window.confirm("تأكيد إنشاء هذا الطلب اليدوي من لوحة الإدارة؟")) return;
    setCreatingOrder(true);
    try {
      const payload: Record<string, unknown> = {
        order_type: manualOrderType,
        payment_method: manualPaymentMethod,
        task_description: manualNotes.trim() || manualItemName.trim() || "طلب يدوي من الإدارة",
        dropoff_address_snapshot: { address_text: manualDropoff.trim() },
        items: manualItemName.trim()
          ? [
              {
                item_name_snapshot: manualItemName.trim(),
                quantity: Math.max(1, Number(manualItemQty) || 1),
                unit_price_iqd: Math.max(0, Number(manualItemPrice) || 0),
              },
            ]
          : [],
      };
      if (manualCustomerId) payload.customer = manualCustomerId;
      const created = await api.createManualOrder(payload);
      onToast("success", `تم إنشاء الطلب اليدوي بنجاح #${created.order_number}`);
      setShowManualModal(false);
      setManualItemName("");
      setManualDropoff("");
      setManualNotes("");
      onChanged();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "تعذر إنشاء الطلب اليدوي.");
    } finally {
      setCreatingOrder(false);
    }
  }

  function printSingleInvoice(order: OrderRecord) {
    const win = window.open("", "_blank", "width=760,height=900");
    if (!win) return;
    const itemsRows = (order.items ?? [])
      .map(
        (it) =>
          `<tr><td>${it.item_name_snapshot}</td><td>${it.quantity}</td><td>${Number(it.unit_price_iqd).toLocaleString()} د.ع</td><td>${(it.quantity * it.unit_price_iqd).toLocaleString()} د.ع</td></tr>`
      )
      .join("");
    win.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>فاتورة الطلب #${order.order_number}</title>
      <style>body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#0A2351}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:right}th{background:#f8fafc}.totals{margin-top:16px;font-size:15px}</style>
      </head><body>
      <h2>منصة جيبلي (JEEBLI) — فاتورة طلب</h2>
      <p><strong>رقم الطلب:</strong> #${order.order_number} &nbsp;|&nbsp; <strong>التاريخ:</strong> ${new Date(order.created_at).toLocaleString("ar-IQ")}</p>
      <p><strong>العميل:</strong> ${order.customer_name || order.customer_phone} &nbsp;|&nbsp; <strong>المتجر:</strong> ${order.store_name || "طلب خاص"}</p>
      <p><strong>الحالة:</strong> ${order.status} &nbsp;|&nbsp; <strong>طريقة الدفع:</strong> ${order.payment_method}</p>
      <table><thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>المجموع</th></tr></thead><tbody>${itemsRows || '<tr><td colspan="4">لا توجد أصناف مفصلة</td></tr>'}</tbody></table>
      <div class="totals">
        <div>المجموع الفرعي: <strong>${Number(order.subtotal_iqd || 0).toLocaleString()} د.ع</strong></div>
        <div>أجرة التوصيل: <strong>${Number(order.delivery_fee_iqd || 0).toLocaleString()} د.ع</strong></div>
        <div>الخصم: <strong>${Number(order.discount_iqd || 0).toLocaleString()} د.ع</strong></div>
        <div style="font-size:18px;margin-top:6px">الإجمالي النهائي: <strong>${Number(order.total_iqd || 0).toLocaleString()} د.ع</strong></div>
      </div>
      <script>window.onload=()=>window.print();</script>
      </body></html>`);
    win.document.close();
  }

  return (
    <section className="panel-card">
      <div className="panel-header" style={{ flexWrap: "wrap", gap: "10px" }}>
        <h3 className="panel-title">
          <PackagePlus size={18} color="#FFC700" />
          <span>أدوات الطلبات المتقدمة (إنشاء يدوي، قواعد التسعير، تصدير خادمي، فاتورة)</span>
        </h3>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-yellow" onClick={() => setShowManualModal(true)}>
            <Plus size={14} /> إنشاء طلب يدوي
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              void api
                .exportOrdersServerCsv(exportQuery)
                .then(() => onToast("success", "تم تصدير جميع الطلبات المطابقة من الخادم."))
                .catch((e) => onToast("error", e instanceof Error ? e.message : "فشل التصدير."))
            }
          >
            <FileSpreadsheet size={14} /> تصدير CSV (كل النتائج)
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={orders.length === 0}
            onClick={() => setInvoiceOrder(orders[0] ?? null)}
          >
            <Printer size={14} /> فاتورة طلب
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen((v) => !v)}>
            {open ? "إخفاء الأدوات" : "قواعد التسعير وتعيين المندوب"}
          </button>
        </div>
      </div>

      {toolsError && <TabErrorBanner message={toolsError} onRetry={() => void loadTools()} />}

      {/* Invoice Selector Modal */}
      {invoiceOrder && (
        <div className="panel-card" style={{ borderColor: "#FFC700", background: "var(--bg-surface)", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "15px" }}>
              معاينة وطباعة فاتورة الطلب{" "}
              <span dir="ltr" style={{ unicodeBidi: "isolate", display: "inline-block" }}>#{invoiceOrder.order_number}</span>
            </strong>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", width: "100%", maxWidth: "440px", justifyContent: "flex-end" }}>
              <select
                className="form-control"
                aria-label="اختيار الطلب لمعاينة الفاتورة"
                style={{ flex: "1 1 200px", minWidth: "180px", maxWidth: "100%" }}
                value={invoiceOrder.id}
                onChange={(e) => {
                  const found = orders.find((o) => o.id === e.target.value);
                  if (found) setInvoiceOrder(found);
                }}
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>#{o.order_number} — {Number(o.total_iqd).toLocaleString("en-US")} د.ع</option>
                ))}
              </select>
              <button type="button" className="btn btn-yellow" style={{ minHeight: "40px" }} onClick={() => printSingleInvoice(invoiceOrder)}>
                <Printer size={14} /> طباعة الفاتورة
              </button>
              <button type="button" className="btn btn-ghost" aria-label="إغلاق معاينة الفاتورة" style={{ minHeight: "40px" }} onClick={() => setInvoiceOrder(null)}>
                <X size={14} />
              </button>
            </div>
          </div>

          <div style={{ fontSize: "13px", display: "flex", gap: "12px", flexWrap: "wrap", padding: "10px 12px", borderRadius: "10px", background: "var(--bg-card-elevated)" }}>
            <span>رقم الطلب: <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>#{invoiceOrder.order_number}</strong></span>
            <span>العميل: <strong>{invoiceOrder.customer_name || invoiceOrder.customer_phone}</strong></span>
            <span>المتجر: <strong>{invoiceOrder.store_name || "طلب خاص"}</strong></span>
            <span>الدفع: <strong>{invoiceOrder.payment_method === "COD" ? "الدفع عند الاستلام" : invoiceOrder.payment_method}</strong></span>
          </div>

          <div style={{ width: "100%" }}>
            <table className="data-table" style={{ width: "100%", minWidth: 0, tableLayout: "fixed", fontSize: "11.5px" }}>
              <thead>
                <tr>
                  <th style={{ width: "36%", padding: "8px 6px" }}>الصنف</th>
                  <th style={{ width: "14%", padding: "8px 4px", textAlign: "center" }}>الكمية</th>
                  <th style={{ width: "25%", padding: "8px 4px" }}>سعر الوحدة</th>
                  <th style={{ width: "25%", padding: "8px 4px" }}>الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {(invoiceOrder.items && invoiceOrder.items.length > 0) ? (
                  invoiceOrder.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td style={{ padding: "8px 6px", wordBreak: "normal", overflowWrap: "break-word" }}>
                        <strong>{it.item_name_snapshot}</strong>
                      </td>
                      <td style={{ padding: "8px 4px", textAlign: "center" }}>
                        <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{it.quantity}</span>
                      </td>
                      <td style={{ padding: "8px 4px" }}>
                        <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{Number(it.unit_price_iqd || 0).toLocaleString("en-US")} د.ع</span>
                      </td>
                      <td style={{ padding: "8px 4px" }}>
                        <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>{Number((it.quantity || 1) * (it.unit_price_iqd || 0)).toLocaleString("en-US")} د.ع</strong>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "10px 6px" }}>
                      {invoiceOrder.task_description || "طلب خدمة توصيل"} — المجموع الفرعي:{" "}
                      <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{Number(invoiceOrder.subtotal_iqd || 0).toLocaleString("en-US")} د.ع</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "12px 14px", borderRadius: "12px", background: "var(--bg-card-elevated)", border: "1px solid var(--border-subtle)", fontSize: "13.5px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>مجموع الأصناف (المجموع الفرعي):</span>
              <strong dir="ltr">{Number(invoiceOrder.subtotal_iqd || 0).toLocaleString("en-US")} د.ع</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>رسوم التوصيل:</span>
              <strong dir="ltr">{Number(invoiceOrder.delivery_fee_iqd || 0).toLocaleString("en-US")} د.ع</strong>
            </div>
            {Number(invoiceOrder.discount_iqd || 0) > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", color: "#10B981" }}>
                <span>الخصم:</span>
                <strong dir="ltr">-{Number(invoiceOrder.discount_iqd).toLocaleString("en-US")} د.ع</strong>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "6px", borderTop: "1px dashed var(--border-subtle)", fontSize: "15px", fontWeight: 900, color: "#FFC700" }}>
              <span>الإجمالي النهائي:</span>
              <span dir="ltr">{Number(invoiceOrder.total_iqd || 0).toLocaleString("en-US")} د.ع</span>
            </div>
          </div>
        </div>
      )}

      {/* Manual Order Modal */}
      {showManualModal && (
        <form onSubmit={handleCreateManualOrder} className="panel-card" style={{ borderColor: "#FFC700", display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>إنشاء طلب يدوي جديد (مع مفتاح Idempotency-Key وتأكيد)</strong>
            <button type="button" className="btn btn-ghost" onClick={() => setShowManualModal(false)}><X size={14} /></button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
            <select className="form-control" value={manualCustomerId} onChange={(e) => setManualCustomerId(e.target.value)}>
              <option value="">العميل (افتراضي: الحساب الحالي)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.full_name || c.phone} ({c.phone})</option>
              ))}
            </select>
            <select className="form-control" value={manualOrderType} onChange={(e) => setManualOrderType(e.target.value)}>
              <option value="CUSTOM_SHOPPING">تسوق خاص (CUSTOM_SHOPPING)</option>
              <option value="PARCEL">توصيل طرد (PARCEL)</option>
              <option value="PARTNER_STORE">متجر شريك (PARTNER_STORE)</option>
            </select>
            <select className="form-control" value={manualPaymentMethod} onChange={(e) => setManualPaymentMethod(e.target.value)}>
              <option value="COD">الدفع عند الاستلام (COD)</option>
              <option value="WALLET">المحفظة (WALLET)</option>
              <option value="ONLINE">إلكتروني (ONLINE)</option>
            </select>
            <input className="form-control" placeholder="عنوان التوصيل (مطلوب)..." value={manualDropoff} onChange={(e) => setManualDropoff(e.target.value)} required />
            <input className="form-control" placeholder="اسم الصنف (اختياري)" value={manualItemName} onChange={(e) => setManualItemName(e.target.value)} />
            <input type="number" className="form-control" placeholder="الكمية" value={manualItemQty} onChange={(e) => setManualItemQty(e.target.value)} />
            <input type="number" className="form-control" placeholder="سعر الوحدة د.ع" value={manualItemPrice} onChange={(e) => setManualItemPrice(e.target.value)} />
            <input className="form-control" placeholder="وصف المهمة / ملاحظات" value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} />
          </div>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-ghost" onClick={() => setShowManualModal(false)}>إلغاء</button>
            <button type="submit" className="btn btn-yellow" disabled={creatingOrder}>
              {creatingOrder ? "جارٍ الإنشاء..." : "تأكيد وإنشاء الطلب"}
            </button>
          </div>
        </form>
      )}

      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <select className="form-control" style={{ maxWidth: "220px" }} value={assignOrderId} onChange={(e) => setAssignOrderId(e.target.value)}>
              <option value="">اختر طلباً لتعيين مندوب...</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>#{o.order_number}</option>
              ))}
            </select>
            <select className="form-control" style={{ maxWidth: "220px" }} value={assignRiderId} onChange={(e) => setAssignRiderId(e.target.value)}>
              <option value="">اختر مندوباً...</option>
              {riders.map((r) => (
                <option key={r.id} value={r.id}>{r.full_name || r.phone}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-yellow"
              disabled={!assignOrderId || !assignRiderId}
              onClick={async () => {
                try {
                  await api.assignOrderRider(assignOrderId, assignRiderId);
                  onToast("success", "تم تعيين المندوب للطلب بنجاح.");
                  onChanged();
                } catch (e) {
                  onToast("error", e instanceof Error ? e.message : "تعذر تعيين المندوب.");
                }
              }}
            >
              تعيين المندوب
            </button>
          </div>

          <div style={{ padding: "11px 14px", borderRadius: "12px", background: "rgba(255, 199, 0, 0.12)", border: "1px solid rgba(255, 199, 0, 0.4)", fontSize: "12.5px", fontWeight: 700 }}>
            مصدر التسعير الوحيد القابل للتحرير هو صفحة «الزونات وأجور التوصيل» في القائمة الرئيسية؛ قواعد التسعير أدناه للعرض المرجعي فقط منعاً للتضارب.
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr><th>القاعدة</th><th>نوع الطلب</th><th>الأجرة الأساسية</th><th>لكل كم</th><th>الحالة</th></tr>
              </thead>
              <tbody>
                {pricingRules.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>تُعتمد أجور التوصيل مباشرة من صفحة «الزونات وأجور التوصيل».</td></tr>
                ) : (
                  pricingRules.map((pr) => {
                    const id = String(pr.id);
                    return (
                      <tr key={id}>
                        <td><strong>{String(pr.name || "")}</strong></td>
                        <td>{String(pr.order_type || "") === "PARTNER_STORE" ? "متجر شريك" : String(pr.order_type || "")}</td>
                        <td dir="ltr">{Number(pr.base_fee_iqd ?? 0).toLocaleString("en-US")} د.ع</td>
                        <td dir="ltr">{Number(pr.per_km_fee_iqd ?? 0).toLocaleString("en-US")} د.ع</td>
                        <td><span className={`status-badge ${pr.is_active ? "badge-green" : "badge-slate"}`}>{pr.is_active ? "فعال (مرجعي)" : "موقوف"}</span></td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

/* ============================================================================
 * 3. BILLING & SUBSCRIPTIONS PANEL (Plans CRUD, Manual Activate, Approve/Cancel, Paginated Commission Entries)
 * ========================================================================== */
export function BillingSubscriptionsPanel({
  onToast,
}: {
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [subs, setSubs] = useState<RiderSubscriptionRecord[]>([]);
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [commissions, setCommissions] = useState<Array<Record<string, unknown>>>([]);
  const [commPage, setCommPage] = useState(1);
  const [commPageSize, setCommPageSize] = useState(15);
  const [commSearch, setCommSearch] = useState("");
  const [commPagination, setCommPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Plan Create form
  const [planCode, setPlanCode] = useState("");
  const [planNameAr, setPlanNameAr] = useState("");
  const [planPrice, setPlanPrice] = useState("25000");
  const [planDays, setPlanDays] = useState("30");

  // Manual Activate form
  const [actRiderId, setActRiderId] = useState("");
  const [actPlanId, setActPlanId] = useState("");
  const [actAmount, setActAmount] = useState("");
  const [actMethod, setActMethod] = useState("CASH");
  const [actRef, setActRef] = useState("");

  async function loadBilling(targetPage = commPage, targetSize = commPageSize, targetSearch = commSearch) {
    setLoading(true);
    setError(null);
    const commParams = new URLSearchParams({ page: String(targetPage), page_size: String(targetSize) });
    if (targetSearch.trim()) commParams.set("search", targetSearch.trim());
    const [pRes, sRes, cRes, rRes] = await Promise.allSettled([
      api.getPlans(),
      api.getSubscriptions(),
      api.getCommissionEntries(commParams.toString()),
      api.getAdminRiders("status=ACTIVE"),
    ]);
    const errs: string[] = [];
    if (pRes.status === "fulfilled") {
      setPlans(pRes.value);
      if (pRes.value[0]?.id) setActPlanId((prev) => prev || pRes.value[0].id);
    } else errs.push("الباقات");
    if (sRes.status === "fulfilled") setSubs(sRes.value);
    else errs.push("الاشتراكات");
    if (cRes.status === "fulfilled") {
      setCommissions(cRes.value.items);
      setCommPagination(cRes.value.pagination);
    } else errs.push("قيود العمولات");
    if (rRes.status === "fulfilled") setRiders(rRes.value);
    if (errs.length > 0) setError(`تعذر تحميل: ${errs.join("، ")}`);
    setLoading(false);
  }

  useEffect(() => {
    void loadBilling(commPage, commPageSize, commSearch);
  }, [commPage, commPageSize]);

  if (loading && plans.length === 0 && subs.length === 0) {
    return <div style={{ padding: "20px", textAlign: "center", color: "var(--text-secondary)" }}>جارٍ تحميل الباقات والاشتراكات وقيود العمولات...</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {error && <TabErrorBanner message={error} onRetry={() => void loadBilling()} />}

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", fontSize: "13px" }}>
        <span className="status-badge badge-blue">الباقات: {plans.length}</span>
        <span className="status-badge badge-green">الاشتراكات: {subs.length}</span>
        <span className="status-badge badge-amber">قيود العمولات: {commPagination?.total_items ?? commissions.length}</span>
      </div>

      {/* 1. Subscription Plans Full CRUD */}
      <div className="panel-card" style={{ padding: "14px" }}>
        <h4 style={{ margin: "0 0 10px", fontSize: "14px" }}>إدارة باقات الاشتراك (Plans CRUD)</h4>
        <form
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            if (!planCode.trim() || !planNameAr.trim()) return;
            try {
              await api.createSubscriptionPlan({
                code: planCode.trim().toUpperCase(),
                name_ar: planNameAr.trim(),
                price_iqd: Number(planPrice) || 0,
                duration_days: Number(planDays) || 30,
                is_active: true,
              });
              setPlanCode("");
              setPlanNameAr("");
              onToast("success", "تم إنشاء الباقة بنجاح.");
              void loadBilling();
            } catch (err) {
              onToast("error", err instanceof Error ? err.message : "تعذر إنشاء الباقة.");
            }
          }}
          style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}
        >
          <input className="form-control" style={{ maxWidth: "140px" }} placeholder="الكود (PRO_30)" value={planCode} onChange={(e) => setPlanCode(e.target.value)} />
          <input className="form-control" style={{ maxWidth: "180px" }} placeholder="اسم الباقة (عربي)" value={planNameAr} onChange={(e) => setPlanNameAr(e.target.value)} />
          <input type="number" className="form-control" style={{ maxWidth: "130px" }} placeholder="السعر د.ع" value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} />
          <input type="number" className="form-control" style={{ maxWidth: "110px" }} placeholder="المدة (أيام)" value={planDays} onChange={(e) => setPlanDays(e.target.value)} />
          <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة باقة</button>
        </form>
        <div style={{ overflowX: "auto" }}>
          <table className="data-table">
            <thead><tr><th>الكود</th><th>الباقة</th><th>السعر</th><th>المدة</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td><code>{p.code}</code></td>
                  <td><strong>{p.name_ar}</strong></td>
                  <td>{Number(p.price_iqd).toLocaleString()} د.ع</td>
                  <td>{p.duration_days} يوم</td>
                  <td>{p.is_active ? "فعال" : "موقوف"}</td>
                  <td style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 8px", fontSize: "12px" }}
                      onClick={async () => {
                        const nextPrice = window.prompt("السعر الجديد للباقة (د.ع):", String(p.price_iqd));
                        if (nextPrice === null) return;
                        try {
                          await api.updateSubscriptionPlan(p.id, { price_iqd: Number(nextPrice) });
                          onToast("success", "تم تعديل الباقة.");
                          void loadBilling();
                        } catch (e) {
                          onToast("error", e instanceof Error ? e.message : "تعذر التعديل.");
                        }
                      }}
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "4px 8px", fontSize: "12px" }}
                      onClick={async () => {
                        if (!window.confirm(`تأكيد حذف الباقة «${p.name_ar}»؟`)) return;
                        try {
                          await api.deletePlan(p.id);
                          onToast("success", "تم حذف الباقة.");
                          void loadBilling();
                        } catch (e) {
                          onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
                        }
                      }}
                    >
                      حذف
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Manual Subscription Activation */}
      <div className="panel-card" style={{ padding: "14px" }}>
        <h4 style={{ margin: "0 0 10px", fontSize: "14px" }}>تفعيل اشتراك يدوي لمندوب (مع تأكيد وIdempotency-Key)</h4>
        <form
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            if (!actRiderId || !actPlanId) return;
            if (!window.confirm("تأكيد تفعيل الاشتراك اليدوي للمندوب المحدد؟")) return;
            try {
              const selectedPlan = plans.find((p) => p.id === actPlanId);
              await api.manualActivateSubscriptionJson({
                rider_id: actRiderId,
                plan_id: actPlanId,
                amount_iqd: actAmount ? Number(actAmount) : (selectedPlan?.price_iqd ?? 0),
                method: actMethod,
                transfer_reference: actRef.trim(),
              });
              setActRef("");
              onToast("success", "تم تفعيل الاشتراك اليدوي بنجاح.");
              void loadBilling();
            } catch (err) {
              onToast("error", err instanceof Error ? err.message : "تعذر تفعيل الاشتراك.");
            }
          }}
          style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
        >
          <select className="form-control" style={{ maxWidth: "200px" }} value={actRiderId} onChange={(e) => setActRiderId(e.target.value)} required>
            <option value="">اختر المندوب...</option>
            {riders.map((r) => (
              <option key={r.id} value={r.id}>{r.full_name || r.phone}</option>
            ))}
          </select>
          <select className="form-control" style={{ maxWidth: "180px" }} value={actPlanId} onChange={(e) => setActPlanId(e.target.value)} required>
            <option value="">اختر الباقة...</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>{p.name_ar} ({Number(p.price_iqd).toLocaleString()} د.ع)</option>
            ))}
          </select>
          <input type="number" className="form-control" style={{ maxWidth: "130px" }} placeholder="المبلغ (اختياري)" value={actAmount} onChange={(e) => setActAmount(e.target.value)} />
          <select className="form-control" style={{ maxWidth: "130px" }} value={actMethod} onChange={(e) => setActMethod(e.target.value)}>
            <option value="CASH">نقدي (CASH)</option>
            <option value="ZAINCASH">زين كاش</option>
            <option value="BANK_TRANSFER">تحويل بنكي</option>
          </select>
          <input className="form-control" style={{ maxWidth: "160px" }} placeholder="رقم الإيصال / المرجع" value={actRef} onChange={(e) => setActRef(e.target.value)} />
          <button type="submit" className="btn btn-yellow"><CheckCircle2 size={14} /> تفعيل الاشتراك</button>
        </form>
      </div>

      {/* 3. Active / Pending Subscriptions */}
      <div style={{ overflowX: "auto" }}>
        <table className="data-table">
          <thead>
            <tr><th>المندوب</th><th>الباقة</th><th>الحالة</th><th>الأيام المتبقية</th><th>إجراءات</th></tr>
          </thead>
          <tbody>
            {subs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد اشتراكات حالياً.</td></tr>
            ) : (
              subs.map((sub) => (
                <tr key={sub.id}>
                  <td><strong>{sub.rider_name || sub.rider_phone}</strong></td>
                  <td>{sub.plan_name_ar}</td>
                  <td><span className={`status-badge ${sub.status === "ACTIVE" ? "badge-green" : "badge-amber"}`}>{sub.status}</span></td>
                  <td>{sub.days_remaining} يوم</td>
                  <td style={{ display: "flex", gap: "6px" }}>
                    {sub.status !== "ACTIVE" && (
                      <button
                        type="button"
                        className="btn btn-yellow"
                        style={{ padding: "4px 10px", fontSize: "12px" }}
                        onClick={async () => {
                          if (!window.confirm("تأكيد اعتماد وتفعيل هذا الاشتراك المالي؟")) return;
                          try {
                            await api.approveSubscription(sub.id);
                            onToast("success", "تم اعتماد الاشتراك بنجاح.");
                            void loadBilling();
                          } catch (e) {
                            onToast("error", e instanceof Error ? e.message : "تعذر الاعتماد.");
                          }
                        }}
                      >
                        اعتماد
                      </button>
                    )}
                    {sub.status === "ACTIVE" && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: "4px 10px", fontSize: "12px" }}
                        onClick={async () => {
                          if (!window.confirm("تأكيد إلغاء هذا الاشتراك؟")) return;
                          try {
                            await api.cancelSubscription(sub.id);
                            onToast("success", "تم إلغاء الاشتراك.");
                            void loadBilling();
                          } catch (e) {
                            onToast("error", e instanceof Error ? e.message : "تعذر الإلغاء.");
                          }
                        }}
                      >
                        إلغاء
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Commission Entries (Server Search + Pagination) */}
      <div className="panel-card" style={{ padding: "14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
          <h4 style={{ margin: 0, fontSize: "14px" }}>قيود العمولات الفعلية</h4>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCommPage(1);
              void loadBilling(1, commPageSize, commSearch);
            }}
            style={{ display: "flex", gap: "6px" }}
          >
            <input className="form-control" style={{ maxWidth: "220px" }} placeholder="بحث برقم الطلب أو القاعدة..." value={commSearch} onChange={(e) => setCommSearch(e.target.value)} />
            <button type="submit" className="btn btn-ghost"><Search size={14} /> بحث</button>
          </form>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="data-table">
            <thead><tr><th>رقم الطلب</th><th>المبلغ الإجمالي</th><th>العمولة المستحقة</th><th>صافي التاجر/المندوب</th><th>التاريخ</th></tr></thead>
            <tbody>
              {commissions.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد قيود عمولات.</td></tr>
              ) : (
                commissions.map((ce) => (
                  <tr key={String(ce.id)}>
                    <td><strong>#{String(ce.order_number || ce.order || "")}</strong></td>
                    <td>{Number(ce.gross_amount_iqd ?? 0).toLocaleString()} د.ع</td>
                    <td><strong>{Number(ce.commission_amount_iqd ?? 0).toLocaleString()} د.ع</strong></td>
                    <td>{Number(ce.net_amount_iqd ?? 0).toLocaleString()} د.ع</td>
                    <td>{ce.created_at ? new Date(String(ce.created_at)).toLocaleDateString("ar-IQ") : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {commPagination && (
          <PaginationBar
            pagination={commPagination}
            onPageChange={(p) => setCommPage(p)}
            onPageSizeChange={(s) => {
              setCommPageSize(s);
              setCommPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. REGIONS MANAGEMENT PANEL (Full CRUD: Cities, Districts, Geofences, Addresses, Saved Locations)
 * ========================================================================== */
export function RegionsManagementPanel({
  onToast,
}: {
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [tab, setTab] = useState<"cities" | "districts" | "geofences" | "addresses" | "saved">("cities");
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [districts, setDistricts] = useState<DistrictRecord[]>([]);
  const [geofences, setGeofences] = useState<Array<Record<string, unknown>>>([]);
  const [addresses, setAddresses] = useState<Array<Record<string, unknown>>>([]);
  const [savedLocations, setSavedLocations] = useState<Array<Record<string, unknown>>>([]);
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  // Forms
  const [newCityAr, setNewCityAr] = useState("");
  const [newCityEn, setNewCityEn] = useState("");
  const [distCityId, setDistCityId] = useState("");
  const [distNameAr, setDistNameAr] = useState("");
  const [geoCityId, setGeoCityId] = useState("");
  const [geoName, setGeoName] = useState("");
  const [addrLabel, setAddrLabel] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrCityId, setAddrCityId] = useState("");
  const [savedTitle, setSavedTitle] = useState("");
  const [savedFormatted, setSavedFormatted] = useState("");
  const [savedLat, setSavedLat] = useState("33.3152");
  const [savedLng, setSavedLng] = useState("44.3661");

  async function loadRegions() {
    const errs: Record<string, string | null> = {};
    const [cRes, dRes, gRes, aRes, sRes] = await Promise.allSettled([
      api.getCities(),
      api.getDistricts(),
      api.getGeofences(),
      api.getAddresses(),
      api.getSavedLocations(),
    ]);
    if (cRes.status === "fulfilled") {
      setCities(cRes.value);
      if (cRes.value[0]?.id) {
        const cid = cRes.value[0].id;
        setDistCityId((p) => p || cid);
        setGeoCityId((p) => p || cid);
        setAddrCityId((p) => p || cid);
      }
    } else errs.cities = cRes.reason instanceof Error ? cRes.reason.message : "تعذر تحميل المدن.";

    if (dRes.status === "fulfilled") setDistricts(dRes.value);
    else errs.districts = dRes.reason instanceof Error ? dRes.reason.message : "تعذر تحميل الأقضية.";

    if (gRes.status === "fulfilled") setGeofences(gRes.value);
    else errs.geofences = gRes.reason instanceof Error ? gRes.reason.message : "تعذر تحميل المناطق الجغرافية.";

    if (aRes.status === "fulfilled") setAddresses(aRes.value);
    else errs.addresses = aRes.reason instanceof Error ? aRes.reason.message : "تعذر تحميل العناوين.";

    if (sRes.status === "fulfilled") setSavedLocations(sRes.value);
    else errs.saved = sRes.reason instanceof Error ? sRes.reason.message : "تعذر تحميل المواقع المحفوظة.";

    setErrors(errs);
  }

  useEffect(() => {
    void loadRegions();
  }, []);

  return (
    <section className="panel-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <div className="panel-header">
        <h3 className="panel-title">
          <Globe size={18} color="#FFC700" />
          <span>إدارة المناطق الجغرافية الكاملة (مدن، أقضية، مناطق جغرافية، عناوين، مواقع محفوظة)</span>
        </h3>
        <button type="button" className="btn btn-ghost" onClick={() => void loadRegions()}>
          <RefreshCw size={14} /> تحديث
        </button>
      </div>

      <div className="drawer-tabs">
        <button className={`drawer-tab ${tab === "cities" ? "active" : ""}`} onClick={() => setTab("cities")}>المدن ({cities.length})</button>
        <button className={`drawer-tab ${tab === "districts" ? "active" : ""}`} onClick={() => setTab("districts")}>الأقضية ({districts.length})</button>
        <button className={`drawer-tab ${tab === "geofences" ? "active" : ""}`} onClick={() => setTab("geofences")}>المناطق الجغرافية ({geofences.length})</button>
        <button className={`drawer-tab ${tab === "addresses" ? "active" : ""}`} onClick={() => setTab("addresses")}>العناوين ({addresses.length})</button>
        <button className={`drawer-tab ${tab === "saved" ? "active" : ""}`} onClick={() => setTab("saved")}>المواقع المحفوظة ({savedLocations.length})</button>
      </div>

      {errors[tab] && <TabErrorBanner message={errors[tab]!} onRetry={() => void loadRegions()} />}

      {/* CITIES CRUD */}
      {tab === "cities" && (
        <>
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (!newCityAr.trim()) return;
              try {
                await api.createCity({ name_ar: newCityAr.trim(), name_en: newCityEn.trim() || newCityAr.trim(), is_active: true });
                setNewCityAr("");
                setNewCityEn("");
                onToast("success", "تمت إضافة المدينة.");
                void loadRegions();
              } catch (err) {
                onToast("error", err instanceof Error ? err.message : "تعذر إضافة المدينة.");
              }
            }}
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
          >
            <input className="form-control" style={{ maxWidth: "200px" }} placeholder="اسم المدينة (عربي)" value={newCityAr} onChange={(e) => setNewCityAr(e.target.value)} />
            <input className="form-control" style={{ maxWidth: "200px" }} placeholder="City Name (EN)" value={newCityEn} onChange={(e) => setNewCityEn(e.target.value)} />
            <button type="submit" className="btn btn-yellow"><MapPin size={14} /> إضافة مدينة</button>
          </form>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>المدينة</th><th>الاسم الإنجليزي</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>
                {cities.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name_ar}</strong></td>
                    <td>{c.name_en}</td>
                    <td>{c.is_active ? "فعال" : "موقوف"}</td>
                    <td style={{ display: "flex", gap: "6px" }}>
                      <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                        const next = window.prompt("اسم المدينة الجديد:", c.name_ar);
                        if (!next?.trim()) return;
                        try { await api.updateCity(c.id, { name_ar: next.trim() }); onToast("success", "تم التعديل."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر التعديل."); }
                      }}>تعديل</button>
                      <button type="button" className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                        if (!window.confirm(`حذف المدينة «${c.name_ar}»؟`)) return;
                        try { await api.deleteCity(c.id); onToast("success", "تم الحذف."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر الحذف."); }
                      }}>حذف</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* DISTRICTS CRUD */}
      {tab === "districts" && (
        <>
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (!distCityId || !distNameAr.trim()) return;
              try {
                await api.createDistrict({ city: distCityId, name_ar: distNameAr.trim(), name_en: distNameAr.trim(), is_active: true });
                setDistNameAr("");
                onToast("success", "تمت إضافة القضاء.");
                void loadRegions();
              } catch (err) {
                onToast("error", err instanceof Error ? err.message : "تعذر الإضافة.");
              }
            }}
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
          >
            <select className="form-control" style={{ maxWidth: "180px" }} value={distCityId} onChange={(e) => setDistCityId(e.target.value)}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
            </select>
            <input className="form-control" style={{ maxWidth: "200px" }} placeholder="اسم القضاء / المنطقة" value={distNameAr} onChange={(e) => setDistNameAr(e.target.value)} />
            <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة قضاء</button>
          </form>
          <div style={{ width: "100%" }}>
            <table className="data-table" style={{ width: "100%", minWidth: 0, tableLayout: "fixed", fontSize: "12px" }}>
              <thead>
                <tr>
                  <th style={{ width: "32%", padding: "8px 6px" }}>القضاء</th>
                  <th style={{ width: "22%", padding: "8px 4px" }}>المدينة</th>
                  <th style={{ width: "16%", padding: "8px 4px" }}>الحالة</th>
                  <th style={{ width: "30%", padding: "8px 4px" }}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {districts.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name_ar}</strong></td>
                    <td>{d.city_name_ar || d.city}</td>
                    <td>{d.is_active ? "فعال" : "موقوف"}</td>
                    <td style={{ display: "flex", gap: "6px" }}>
                      <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                        const next = window.prompt("اسم القضاء الجديد:", d.name_ar);
                        if (!next?.trim()) return;
                        try { await api.updateDistrict(d.id, { name_ar: next.trim() }); onToast("success", "تم التعديل."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر التعديل."); }
                      }}>تعديل</button>
                      <button type="button" className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                        if (!window.confirm(`حذف القضاء «${d.name_ar}»؟`)) return;
                        try { await api.deleteDistrict(d.id); onToast("success", "تم الحذف."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر الحذف."); }
                      }}>حذف</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* GEOFENCES CRUD */}
      {tab === "geofences" && (
        <>
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (!geoCityId || !geoName.trim()) return;
              try {
                await api.createGeofence({
                  city: geoCityId,
                  name: geoName.trim(),
                  polygon_geojson: { type: "Polygon", coordinates: [[[44.34, 33.30], [44.38, 33.30], [44.38, 33.34], [44.34, 33.34], [44.34, 33.30]]] },
                  is_active: true,
                });
                setGeoName("");
                onToast("success", "تمت إضافة النطاق الجغرافي.");
                void loadRegions();
              } catch (err) {
                onToast("error", err instanceof Error ? err.message : "تعذر الإضافة.");
              }
            }}
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
          >
            <select className="form-control" style={{ maxWidth: "180px" }} value={geoCityId} onChange={(e) => setGeoCityId(e.target.value)}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
            </select>
            <input className="form-control" style={{ maxWidth: "220px" }} placeholder="اسم النطاق الجغرافي" value={geoName} onChange={(e) => setGeoName(e.target.value)} />
            <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة نطاق جغرافي</button>
          </form>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>الاسم</th><th>المدينة</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>
                {geofences.map((g) => {
                  const id = String(g.id);
                  return (
                    <tr key={id}>
                      <td><strong>{String(g.name || "")}</strong></td>
                      <td>{String(g.city_name_ar || cities.find((c) => c.id === String(g.city))?.name_ar || "—")}</td>
                      <td>{g.is_active ? "فعال" : "موقوف"}</td>
                      <td style={{ display: "flex", gap: "6px" }}>
                        <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          const next = window.prompt("اسم النطاق الجديد:", String(g.name || ""));
                          if (!next?.trim()) return;
                          try { await api.updateGeofence(id, { name: next.trim() }); onToast("success", "تم التعديل."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر التعديل."); }
                        }}>تعديل</button>
                        <button type="button" className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          if (!window.confirm("حذف هذا النطاق الجغرافي؟")) return;
                          try { await api.deleteGeofence(id); onToast("success", "تم الحذف."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر الحذف."); }
                        }}>حذف</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ADDRESSES CRUD */}
      {tab === "addresses" && (
        <>
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (!addrLabel.trim() || !addrStreet.trim()) return;
              try {
                await api.createAddress({
                  city: addrCityId || null,
                  label: addrLabel.trim(),
                  street: addrStreet.trim(),
                  lat: 33.3152,
                  lng: 44.3661,
                  is_default: false,
                });
                setAddrLabel("");
                setAddrStreet("");
                onToast("success", "تمت إضافة العنوان.");
                void loadRegions();
              } catch (err) {
                onToast("error", err instanceof Error ? err.message : "تعذر الإضافة.");
              }
            }}
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
          >
            <select className="form-control" style={{ maxWidth: "160px" }} value={addrCityId} onChange={(e) => setAddrCityId(e.target.value)}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
            </select>
            <input className="form-control" style={{ maxWidth: "160px" }} placeholder="التسمية (المنزل/العمل)" value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} />
            <input className="form-control" style={{ maxWidth: "220px" }} placeholder="الشارع / الوصف" value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} />
            <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة عنوان</button>
          </form>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>التسمية</th><th>الشارع</th><th>الإحداثيات</th><th>إجراءات</th></tr></thead>
              <tbody>
                {addresses.map((a) => {
                  const id = String(a.id);
                  return (
                    <tr key={id}>
                      <td><strong>{String(a.label || "")}</strong></td>
                      <td>{String(a.street || "")}</td>
                      <td>{String(a.lat || "")}, {String(a.lng || "")}</td>
                      <td style={{ display: "flex", gap: "6px" }}>
                        <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          const next = window.prompt("الشارع / الوصف الجديد:", String(a.street || ""));
                          if (!next?.trim()) return;
                          try { await api.updateAddress(id, { street: next.trim() }); onToast("success", "تم التعديل."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر التعديل."); }
                        }}>تعديل</button>
                        <button type="button" className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          if (!window.confirm("حذف هذا العنوان؟")) return;
                          try { await api.deleteAddress(id); onToast("success", "تم الحذف."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر الحذف."); }
                        }}>حذف</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* SAVED LOCATIONS CRUD */}
      {tab === "saved" && (
        <>
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (!savedTitle.trim()) return;
              try {
                await api.createSavedLocation({
                  title: savedTitle.trim(),
                  formatted_address: savedFormatted.trim() || savedTitle.trim(),
                  lat: Number(savedLat) || 33.3152,
                  lng: Number(savedLng) || 44.3661,
                });
                setSavedTitle("");
                setSavedFormatted("");
                onToast("success", "تمت إضافة الموقع المحفوظ.");
                void loadRegions();
              } catch (err) {
                onToast("error", err instanceof Error ? err.message : "تعذر الإضافة.");
              }
            }}
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
          >
            <input className="form-control" style={{ maxWidth: "180px" }} placeholder="اسم الموقع" value={savedTitle} onChange={(e) => setSavedTitle(e.target.value)} />
            <input className="form-control" style={{ maxWidth: "220px" }} placeholder="العنوان المنسق" value={savedFormatted} onChange={(e) => setSavedFormatted(e.target.value)} />
            <input type="number" step="any" className="form-control" style={{ maxWidth: "110px" }} value={savedLat} onChange={(e) => setSavedLat(e.target.value)} />
            <input type="number" step="any" className="form-control" style={{ maxWidth: "110px" }} value={savedLng} onChange={(e) => setSavedLng(e.target.value)} />
            <button type="submit" className="btn btn-yellow"><Plus size={14} /> إضافة موقع محفوظ</button>
          </form>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>الاسم</th><th>العنوان</th><th>الإحداثيات</th><th>إجراءات</th></tr></thead>
              <tbody>
                {savedLocations.map((sl) => {
                  const id = String(sl.id);
                  return (
                    <tr key={id}>
                      <td><strong>{String(sl.title || "")}</strong></td>
                      <td>{String(sl.formatted_address || "")}</td>
                      <td>{String(sl.lat || "")}, {String(sl.lng || "")}</td>
                      <td style={{ display: "flex", gap: "6px" }}>
                        <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          const next = window.prompt("الاسم الجديد للموقع:", String(sl.title || ""));
                          if (!next?.trim()) return;
                          try { await api.updateSavedLocation(id, { title: next.trim() }); onToast("success", "تم التعديل."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر التعديل."); }
                        }}>تعديل</button>
                        <button type="button" className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "12px" }} onClick={async () => {
                          if (!window.confirm("حذف هذا الموقع المحفوظ؟")) return;
                          try { await api.deleteSavedLocation(id); onToast("success", "تم الحذف."); void loadRegions(); } catch (e) { onToast("error", e instanceof Error ? e.message : "تعذر الحذف."); }
                        }}>حذف</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/* ============================================================================
 * 5. CMS UNIFIED MIGRATION BANNER (Single Source of Truth with Before/After Proof)
 * ========================================================================== */
export function CmsUnifiedMigrationBanner({
  onMigrated,
  onToast,
}: {
  onMigrated: () => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [migrating, setMigrating] = useState(false);
  const [lastReport, setLastReport] = useState<{
    before: { coupons: number; banners: number; faqs: number; pages: number };
    after: { coupons: number; banners: number; faqs: number; pages: number };
    migrated: { coupons: number; banners: number; faqs: number; pages: number };
    zero_loss_verified: boolean;
  } | null>(null);

  return (
    <div
      className="panel-card"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        borderColor: "rgba(255, 199, 0, 0.35)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <ShieldCheck size={20} color="#FFC700" />
          <div>
            <strong style={{ fontSize: "13.5px" }}>مصدر الحقيقة الموحد للمحتوى (CMS API)</strong>
            <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              تقرأ إعدادات تطبيق العميل الآن مباشرة من جداول CMS (الكوبونات، البنرات، الأسئلة الشائعة، الصفحات القانونية) بدل JSON المكرر.
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-yellow"
          disabled={migrating}
          onClick={async () => {
            setMigrating(true);
            try {
              const res = await api.migrateCmsFromCustomerApp();
              setLastReport(res);
              const m = res.migrated;
              onToast(
                "success",
                `تم الترحيل بدون فقدان (كوبونات: +${m.coupons}، بنرات: +${m.banners}، أسئلة: +${m.faqs}، صفحات: +${m.pages}).`
              );
              onMigrated();
            } catch (e) {
              onToast("error", e instanceof Error ? e.message : "تعذر تنفيذ الترحيل.");
            } finally {
              setMigrating(false);
            }
          }}
        >
          <CheckCircle2 size={14} />
          {migrating ? "جارٍ الترحيل..." : "ترحيل ومزامنة البيانات الحالية"}
        </button>
      </div>

      {lastReport && (
        <div style={{ fontSize: "12px", padding: "8px 12px", borderRadius: "8px", background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.25)", display: "flex", gap: "14px", flexWrap: "wrap" }}>
          <span><strong>التحقق بدون فقدان:</strong> {lastReport.zero_loss_verified ? "مؤكد ✓" : "مراجعة"}</span>
          <span>الكوبونات: {lastReport.before.coupons} → {lastReport.after.coupons}</span>
          <span>البنرات: {lastReport.before.banners} → {lastReport.after.banners}</span>
          <span>الأسئلة: {lastReport.before.faqs} → {lastReport.after.faqs}</span>
          <span>الصفحات: {lastReport.before.pages} → {lastReport.after.pages}</span>
        </div>
      )}
    </div>
  );
}
