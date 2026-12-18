import React, { useState } from "react";
import { FloatingActionsMenu } from "../components/FloatingActionsMenu";
import {
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  X,
  LayoutGrid,
  Sparkles,
  Package,
} from "lucide-react";

export interface HomeCategoryButtonItem {
  id: string;
  labelAr: string;
  labelEn: string;
  iconKey: string;
  actionType: string; // all | courier | restaurants | markets | misc | new_today | contests | jobs | offers
  active: boolean;
  order: number;
}

export interface HomeHighlightButtonItem {
  id: string;
  labelAr: string;
  iconKey: string;
  ringColor: string;
  actionType: string; // new_today | contests | jobs | coupons | restaurants | courier | markets | misc
  active: boolean;
  order: number;
}

export interface MiscServiceButtonItem {
  id: string;
  titleAr: string;
  iconKey: string;
  colorHex: string;
  presetPlaceAr: string;
  active: boolean;
  order: number;
}

export const DEFAULT_HOME_CATEGORY_BUTTONS: HomeCategoryButtonItem[] = [
  { id: "cat_all", labelAr: "الكل", labelEn: "All", iconKey: "all", actionType: "all", active: true, order: 1 },
  { id: "cat_courier", labelAr: "طلب مندوب", labelEn: "Order Courier", iconKey: "courier", actionType: "courier", active: true, order: 2 },
  { id: "cat_restaurants", labelAr: "المطاعم", labelEn: "Food", iconKey: "restaurants", actionType: "restaurants", active: true, order: 3 },
  { id: "cat_markets", labelAr: "الأسواق والمتاجر", labelEn: "Markets & Stores", iconKey: "markets", actionType: "markets", active: true, order: 4 },
  { id: "cat_misc", labelAr: "طلبات متنوعة", labelEn: "Custom Orders", iconKey: "misc", actionType: "misc", active: true, order: 5 },
];

export const DEFAULT_HOME_HIGHLIGHTS: HomeHighlightButtonItem[] = [
  { id: "hl_new", labelAr: "جديدنا", iconKey: "fiber_new", ringColor: "#10B981", actionType: "new_today", active: true, order: 1 },
  { id: "hl_contests", labelAr: "مسابقات", iconKey: "emoji_events", ringColor: "#FFC700", actionType: "contests", active: true, order: 2 },
  { id: "hl_jobs", labelAr: "توظيف", iconKey: "badge", ringColor: "#0A2351", actionType: "jobs", active: true, order: 3 },
  { id: "hl_coupons", labelAr: "كوبونات", iconKey: "confirmation_number", ringColor: "#F59E0B", actionType: "coupons", active: true, order: 4 },
  { id: "hl_discount", labelAr: "خصم 50%", iconKey: "percent", ringColor: "#EF4444", actionType: "restaurants", active: true, order: 5 },
  { id: "hl_courier", labelAr: "مندوب سريع", iconKey: "delivery_dining", ringColor: "#0284C7", actionType: "courier", active: true, order: 6 },
];

export const DEFAULT_MISC_SERVICES: MiscServiceButtonItem[] = [
  { id: "misc_flowers", titleAr: "ورود وهدايا", iconKey: "local_florist", colorHex: "#EC4899", presetPlaceAr: "محل ورود وتنسيق هدايا قريب", active: true, order: 1 },
  { id: "misc_pharmacy", titleAr: "صيدلية ووصفات", iconKey: "medication", colorHex: "#169249", presetPlaceAr: "أقرب صيدلية مناوبة", active: true, order: 2 },
  { id: "misc_print", titleAr: "مكتبات وطباعة", iconKey: "print", colorHex: "#0284C7", presetPlaceAr: "مطبعة ومكتبة جامعية", active: true, order: 3 },
  { id: "misc_laundry", titleAr: "غسل وكي", iconKey: "dry_cleaning", colorHex: "#6366F1", presetPlaceAr: "مغسلة ملابس ومكواة بخار", active: true, order: 4 },
  { id: "misc_keys", titleAr: "مفاتيح وصيانة", iconKey: "key", colorHex: "#F59E0B", presetPlaceAr: "محل نسخ مفاتيح ومستلزمات", active: true, order: 5 },
  { id: "misc_anything", titleAr: "اطلب أي شيء", iconKey: "auto_awesome", colorHex: "#0A1F47", presetPlaceAr: "أي محل تحدده أنت", active: true, order: 6 },
];

const ICON_OPTIONS = [
  { value: "all", labelAr: "الكل (شبكة)" },
  { value: "courier", labelAr: "دراجة / مندوب" },
  { value: "restaurants", labelAr: "مطاعم / طعام" },
  { value: "markets", labelAr: "سلة / أسواق" },
  { value: "misc", labelAr: "صندوق / طلبات متنوعة" },
  { value: "local_florist", labelAr: "ورود وهدايا" },
  { value: "medication", labelAr: "صيدلية وأدوية" },
  { value: "print", labelAr: "مكتبات وطباعة" },
  { value: "dry_cleaning", labelAr: "غسل وكي" },
  { value: "key", labelAr: "مفاتيح وصيانة" },
  { value: "auto_awesome", labelAr: "نجمة / اطلب أي شيء" },
  { value: "fiber_new", labelAr: "جديد (NEW)" },
  { value: "emoji_events", labelAr: "كأس / مسابقات" },
  { value: "badge", labelAr: "بطاقة / توظيف" },
  { value: "confirmation_number", labelAr: "تذكرة / كوبونات" },
  { value: "percent", labelAr: "خصم (%)" },
  { value: "delivery_dining", labelAr: "مندوب سريع" },
  { value: "shopping_bag", labelAr: "حقيبة تسوق" },
  { value: "local_cafe", labelAr: "مقاهي وعصائر" },
  { value: "bakery_dining", labelAr: "مخابز وحلويات" },
  { value: "devices", labelAr: "إلكترونيات" },
  { value: "pets", labelAr: "مستلزمات حيوانات" },
  { value: "build", labelAr: "صيانة وأدوات" },
];

const ACTION_OPTIONS = [
  { value: "all", labelAr: "تبويب الكل" },
  { value: "courier", labelAr: "تبويب طلب مندوب" },
  { value: "restaurants", labelAr: "تبويب المطاعم" },
  { value: "markets", labelAr: "تبويب الأسواق والمتاجر" },
  { value: "misc", labelAr: "تبويب طلبات متنوعة" },
  { value: "new_today", labelAr: "صفحة جديدنا اليوم" },
  { value: "contests", labelAr: "صفحة المسابقات" },
  { value: "jobs", labelAr: "صفحة التوظيف" },
  { value: "coupons", labelAr: "صفحة الكوبونات والعروض" },
];

interface Props {
  isAr: boolean;
  categoryButtons: HomeCategoryButtonItem[];
  highlights: HomeHighlightButtonItem[];
  miscServices: MiscServiceButtonItem[];
  onChangeCategories: (items: HomeCategoryButtonItem[]) => void;
  onChangeHighlights: (items: HomeHighlightButtonItem[]) => void;
  onChangeMiscServices: (items: MiscServiceButtonItem[]) => void;
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  borderRadius: "10px",
  border: "1px solid var(--border-color)",
  background: "var(--bg-body)",
  color: "var(--text-main)",
  fontSize: "13px",
  fontFamily: "inherit",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "12px",
  fontWeight: 700,
  marginBottom: "6px",
  color: "var(--text-main)",
};

const thStyle: React.CSSProperties = {
  padding: "11px 12px",
  fontSize: "12px",
  fontWeight: 800,
  color: "var(--text-muted)",
  borderBottom: "1px solid var(--border-color)",
  textAlign: "right",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "11px 12px",
  fontSize: "13px",
  borderBottom: "1px solid var(--border-color)",
  verticalAlign: "middle",
};

export const CustomerAppHomeButtonsManager: React.FC<Props> = ({
  isAr,
  categoryButtons,
  highlights,
  miscServices,
  onChangeCategories,
  onChangeHighlights,
  onChangeMiscServices,
}) => {
  const [subTab, setSubTab] = useState<"categories" | "highlights" | "misc">("misc");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [editingCat, setEditingCat] = useState<HomeCategoryButtonItem | null>(null);
  const [editingHl, setEditingHl] = useState<HomeHighlightButtonItem | null>(null);
  const [editingMisc, setEditingMisc] = useState<MiscServiceButtonItem | null>(null);

  const renderStatusBadge = (active: boolean) => (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 10px",
        borderRadius: "999px",
        fontSize: "11.5px",
        fontWeight: 800,
        background: active ? "rgba(16,185,129,0.14)" : "rgba(100,116,139,0.15)",
        color: active ? "#059669" : "#64748b",
      }}
    >
      {active ? (isAr ? "مفعّل" : "Active") : isAr ? "متوقف" : "Paused"}
    </span>
  );

  const renderActionsDropdown = (
    _menuKey: string,
    active: boolean,
    onEdit: () => void,
    onToggle: () => void,
    onDelete: () => void
  ) => (
    <FloatingActionsMenu
      isAr={isAr}
      label={isAr ? "إجراءات" : "Actions"}
      items={[
        {
          key: "edit",
          label: isAr ? "تعديل" : "Edit",
          icon: <Edit3 size={14} color="#2563eb" />,
          onClick: onEdit,
        },
        {
          key: "toggle",
          label: active ? (isAr ? "إيقاف" : "Pause") : isAr ? "تفعيل" : "Activate",
          icon: active ? <PauseCircle size={14} /> : <PlayCircle size={14} />,
          color: active ? "#d97706" : "#059669",
          onClick: onToggle,
        },
        {
          key: "delete",
          label: isAr ? "حذف" : "Delete",
          icon: <Trash2 size={14} />,
          danger: true,
          onClick: onDelete,
        },
      ]}
    />
  );

  return (
    <div
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "18px",
        padding: "18px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
        <div>
          <h3 style={{ margin: "0 0 4px", fontSize: "15.5px", fontWeight: 800 }}>
            {isAr ? "إدارة أزرار الواجهة الرئيسية وأزرار «طلبات متنوعة»" : "Manage Home Screen & Custom Order Buttons"}
          </h3>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}>
            {isAr
              ? "أضف أو عدّل أو أوقف أو احذف أي زر في الشاشة الرئيسية أو داخل «طلبات متنوعة» وسيتحدّث تطبيق الهاتف مباشرةً بعد الحفظ."
              : "Add, edit, pause, or delete any button in the Home Screen or Custom Orders tab."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (subTab === "categories") {
              setEditingCat({
                id: `cat_${Date.now()}`,
                labelAr: "",
                labelEn: "",
                iconKey: "shopping_bag",
                actionType: "markets",
                active: true,
                order: categoryButtons.length + 1,
              });
            } else if (subTab === "highlights") {
              setEditingHl({
                id: `hl_${Date.now()}`,
                labelAr: "",
                iconKey: "auto_awesome",
                ringColor: "#10B981",
                actionType: "restaurants",
                active: true,
                order: highlights.length + 1,
              });
            } else {
              setEditingMisc({
                id: `misc_${Date.now()}`,
                titleAr: "",
                iconKey: "auto_awesome",
                colorHex: "#0284C7",
                presetPlaceAr: "",
                active: true,
                order: miscServices.length + 1,
              });
            }
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "9px 14px",
            borderRadius: "11px",
            border: "none",
            background: "linear-gradient(135deg, #0A2351, #1e3a8a)",
            color: "#FFC700",
            fontSize: "12.5px",
            fontWeight: 800,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          <Plus size={15} />
          <span>
            {subTab === "categories"
              ? isAr ? "إضافة زر تصنيف رئيسي" : "Add Home Button"
              : subTab === "highlights"
              ? isAr ? "إضافة اختصار دائري" : "Add Quick Highlight"
              : isAr ? "إضافة زر في طلبات متنوعة" : "Add Custom Service"}
          </span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {[
          { key: "misc" as const, label: isAr ? `أزرار طلبات متنوعة (${miscServices.length})` : `Custom Orders (${miscServices.length})`, icon: Package },
          { key: "categories" as const, label: isAr ? `الأزرار الرئيسية العليا (${categoryButtons.length})` : `Top Category Tabs (${categoryButtons.length})`, icon: LayoutGrid },
          { key: "highlights" as const, label: isAr ? `الاختصارات الدائرية (${highlights.length})` : `Quick Highlights (${highlights.length})`, icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setSubTab(t.key);
                setOpenMenuId(null);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "10px",
                border: active ? "1.5px solid #FFC700" : "1px solid var(--border-color)",
                background: active ? "rgba(255,199,0,0.14)" : "var(--bg-body)",
                color: "var(--text-main)",
                fontSize: "12.5px",
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== Table 1: Misc Services (طلبات متنوعة) ==================== */}
      {subTab === "misc" && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={thStyle}>{isAr ? "الترتيب" : "#"}</th>
                <th style={thStyle}>{isAr ? "اسم الزر" : "Title"}</th>
                <th style={thStyle}>{isAr ? "المكان المقترح عند الضغط" : "Preset Place"}</th>
                <th style={thStyle}>{isAr ? "اللون والأيقونة" : "Color & Icon"}</th>
                <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {miscServices.map((item, idx) => (
                <tr key={item.id}>
                  <td style={tdStyle}>{item.order || idx + 1}</td>
                  <td style={{ ...tdStyle, fontWeight: 800 }}>{item.titleAr}</td>
                  <td style={{ ...tdStyle, color: "var(--text-muted)" }}>{item.presetPlaceAr || "—"}</td>
                  <td style={tdStyle}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: 14, height: 14, borderRadius: "50%", background: item.colorHex, display: "inline-block" }} />
                      <code style={{ fontSize: "11.5px" }}>{item.iconKey}</code>
                    </span>
                  </td>
                  <td style={tdStyle}>{renderStatusBadge(item.active)}</td>
                  <td style={tdStyle}>
                    {renderActionsDropdown(
                      item.id,
                      item.active,
                      () => setEditingMisc({ ...item }),
                      () =>
                        onChangeMiscServices(
                          miscServices.map((m) => (m.id === item.id ? { ...m, active: !m.active } : m))
                        ),
                      () => onChangeMiscServices(miscServices.filter((m) => m.id !== item.id))
                    )}
                  </td>
                </tr>
              ))}
              {miscServices.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ ...tdStyle, textAlign: "center", color: "var(--text-muted)", padding: "24px" }}>
                    {isAr ? "لا توجد أزرار في طلبات متنوعة. اضغط على «إضافة زر في طلبات متنوعة»." : "No custom services configured."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== Table 2: Top Category Buttons ==================== */}
      {subTab === "categories" && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={thStyle}>{isAr ? "الترتيب" : "#"}</th>
                <th style={thStyle}>{isAr ? "الاسم بالعربية" : "Arabic Label"}</th>
                <th style={thStyle}>{isAr ? "الاسم بالإنجليزية" : "English Label"}</th>
                <th style={thStyle}>{isAr ? "الأيقونة" : "Icon"}</th>
                <th style={thStyle}>{isAr ? "التوجيه عند الضغط" : "Target Action"}</th>
                <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {categoryButtons.map((item, idx) => (
                <tr key={item.id}>
                  <td style={tdStyle}>{item.order || idx + 1}</td>
                  <td style={{ ...tdStyle, fontWeight: 800 }}>{item.labelAr}</td>
                  <td style={tdStyle}>{item.labelEn || "—"}</td>
                  <td style={tdStyle}><code style={{ fontSize: "11.5px" }}>{item.iconKey}</code></td>
                  <td style={tdStyle}>
                    {ACTION_OPTIONS.find((a) => a.value === item.actionType)?.labelAr || item.actionType}
                  </td>
                  <td style={tdStyle}>{renderStatusBadge(item.active)}</td>
                  <td style={tdStyle}>
                    {renderActionsDropdown(
                      item.id,
                      item.active,
                      () => setEditingCat({ ...item }),
                      () =>
                        onChangeCategories(
                          categoryButtons.map((c) => (c.id === item.id ? { ...c, active: !c.active } : c))
                        ),
                      () => onChangeCategories(categoryButtons.filter((c) => c.id !== item.id))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== Table 3: Quick Highlights ==================== */}
      {subTab === "highlights" && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={thStyle}>{isAr ? "الترتيب" : "#"}</th>
                <th style={thStyle}>{isAr ? "اسم الاختصار" : "Label"}</th>
                <th style={thStyle}>{isAr ? "اللون والأيقونة" : "Color & Icon"}</th>
                <th style={thStyle}>{isAr ? "التوجيه عند الضغط" : "Target Action"}</th>
                <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {highlights.map((item, idx) => (
                <tr key={item.id}>
                  <td style={tdStyle}>{item.order || idx + 1}</td>
                  <td style={{ ...tdStyle, fontWeight: 800 }}>{item.labelAr}</td>
                  <td style={tdStyle}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: 14, height: 14, borderRadius: "50%", background: item.ringColor, display: "inline-block" }} />
                      <code style={{ fontSize: "11.5px" }}>{item.iconKey}</code>
                    </span>
                  </td>
                  <td style={tdStyle}>
                    {ACTION_OPTIONS.find((a) => a.value === item.actionType)?.labelAr || item.actionType}
                  </td>
                  <td style={tdStyle}>{renderStatusBadge(item.active)}</td>
                  <td style={tdStyle}>
                    {renderActionsDropdown(
                      item.id,
                      item.active,
                      () => setEditingHl({ ...item }),
                      () =>
                        onChangeHighlights(
                          highlights.map((h) => (h.id === item.id ? { ...h, active: !h.active } : h))
                        ),
                      () => onChangeHighlights(highlights.filter((h) => h.id !== item.id))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== Modal: Add/Edit Misc Service ==================== */}
      {editingMisc && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.55)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "var(--bg-card)",
              borderRadius: "18px",
              border: "1px solid var(--border-color)",
              padding: "20px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800 }}>
                {isAr ? "تعديل / إضافة زر في «طلبات متنوعة»" : "Edit / Add Custom Order Service"}
              </h4>
              <button type="button" onClick={() => setEditingMisc(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={labelStyle}>{isAr ? "اسم الزر (مثال: ورود وهدايا)" : "Button Title"}</label>
                <input style={inputStyle} value={editingMisc.titleAr} onChange={(e) => setEditingMisc({ ...editingMisc, titleAr: e.target.value })} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "المكان المقترح التلقائي عند الضغط" : "Preset Place Text"}</label>
                <input style={inputStyle} value={editingMisc.presetPlaceAr} onChange={(e) => setEditingMisc({ ...editingMisc, presetPlaceAr: e.target.value })} placeholder="مثال: أقرب صيدلية مناوبة" />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "الأيقونة" : "Icon"}</label>
                  <select style={inputStyle} value={editingMisc.iconKey} onChange={(e) => setEditingMisc({ ...editingMisc, iconKey: e.target.value })}>
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.value} value={ic.value}>{ic.labelAr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "لون الأيقونة" : "Accent Color"}</label>
                  <input type="color" style={{ ...inputStyle, height: "38px", padding: "3px" }} value={editingMisc.colorHex} onChange={(e) => setEditingMisc({ ...editingMisc, colorHex: e.target.value })} />
                </div>
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "الترتيب" : "Order"}</label>
                <input type="number" style={inputStyle} value={editingMisc.order} onChange={(e) => setEditingMisc({ ...editingMisc, order: Number(e.target.value) || 1 })} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" onClick={() => setEditingMisc(null)} style={{ padding: "8px 14px", borderRadius: "10px", border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-main)", cursor: "pointer", fontFamily: "inherit" }}>
                  {isAr ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingMisc.titleAr.trim()) return;
                    const exists = miscServices.some((m) => m.id === editingMisc.id);
                    const next = exists
                      ? miscServices.map((m) => (m.id === editingMisc.id ? editingMisc : m))
                      : [...miscServices, editingMisc];
                    onChangeMiscServices(next.sort((a, b) => a.order - b.order));
                    setEditingMisc(null);
                  }}
                  style={{ padding: "8px 18px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}
                >
                  {isAr ? "حفظ الزر" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== Modal: Add/Edit Category Button ==================== */}
      {editingCat && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.55)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "var(--bg-card)",
              borderRadius: "18px",
              border: "1px solid var(--border-color)",
              padding: "20px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800 }}>
                {isAr ? "تعديل / إضافة زر في الواجهة الرئيسية" : "Edit / Add Home Category Button"}
              </h4>
              <button type="button" onClick={() => setEditingCat(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "الاسم بالعربية" : "Arabic Label"}</label>
                  <input style={inputStyle} value={editingCat.labelAr} onChange={(e) => setEditingCat({ ...editingCat, labelAr: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الاسم بالإنجليزية" : "English Label"}</label>
                  <input style={inputStyle} value={editingCat.labelEn} onChange={(e) => setEditingCat({ ...editingCat, labelEn: e.target.value })} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "الأيقونة" : "Icon"}</label>
                  <select style={inputStyle} value={editingCat.iconKey} onChange={(e) => setEditingCat({ ...editingCat, iconKey: e.target.value })}>
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.value} value={ic.value}>{ic.labelAr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "التوجيه عند الضغط" : "Target Action"}</label>
                  <select style={inputStyle} value={editingCat.actionType} onChange={(e) => setEditingCat({ ...editingCat, actionType: e.target.value })}>
                    {ACTION_OPTIONS.map((a) => (
                      <option key={a.value} value={a.value}>{a.labelAr}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "الترتيب" : "Order"}</label>
                <input type="number" style={inputStyle} value={editingCat.order} onChange={(e) => setEditingCat({ ...editingCat, order: Number(e.target.value) || 1 })} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" onClick={() => setEditingCat(null)} style={{ padding: "8px 14px", borderRadius: "10px", border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-main)", cursor: "pointer", fontFamily: "inherit" }}>
                  {isAr ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingCat.labelAr.trim()) return;
                    const exists = categoryButtons.some((c) => c.id === editingCat.id);
                    const next = exists
                      ? categoryButtons.map((c) => (c.id === editingCat.id ? editingCat : c))
                      : [...categoryButtons, editingCat];
                    onChangeCategories(next.sort((a, b) => a.order - b.order));
                    setEditingCat(null);
                  }}
                  style={{ padding: "8px 18px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}
                >
                  {isAr ? "حفظ الزر" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== Modal: Add/Edit Quick Highlight ==================== */}
      {editingHl && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.55)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "var(--bg-card)",
              borderRadius: "18px",
              border: "1px solid var(--border-color)",
              padding: "20px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 800 }}>
                {isAr ? "تعديل / إضافة اختصار دائري في الرئيسية" : "Edit / Add Quick Highlight"}
              </h4>
              <button type="button" onClick={() => setEditingHl(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={labelStyle}>{isAr ? "اسم الاختصار" : "Label"}</label>
                <input style={inputStyle} value={editingHl.labelAr} onChange={(e) => setEditingHl({ ...editingHl, labelAr: e.target.value })} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "الأيقونة" : "Icon"}</label>
                  <select style={inputStyle} value={editingHl.iconKey} onChange={(e) => setEditingHl({ ...editingHl, iconKey: e.target.value })}>
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.value} value={ic.value}>{ic.labelAr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "لون الإطار" : "Ring Color"}</label>
                  <input type="color" style={{ ...inputStyle, height: "38px", padding: "3px" }} value={editingHl.ringColor} onChange={(e) => setEditingHl({ ...editingHl, ringColor: e.target.value })} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "التوجيه عند الضغط" : "Target Action"}</label>
                  <select style={inputStyle} value={editingHl.actionType} onChange={(e) => setEditingHl({ ...editingHl, actionType: e.target.value })}>
                    {ACTION_OPTIONS.map((a) => (
                      <option key={a.value} value={a.value}>{a.labelAr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الترتيب" : "Order"}</label>
                  <input type="number" style={inputStyle} value={editingHl.order} onChange={(e) => setEditingHl({ ...editingHl, order: Number(e.target.value) || 1 })} />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" onClick={() => setEditingHl(null)} style={{ padding: "8px 14px", borderRadius: "10px", border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-main)", cursor: "pointer", fontFamily: "inherit" }}>
                  {isAr ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingHl.labelAr.trim()) return;
                    const exists = highlights.some((h) => h.id === editingHl.id);
                    const next = exists
                      ? highlights.map((h) => (h.id === editingHl.id ? editingHl : h))
                      : [...highlights, editingHl];
                    onChangeHighlights(next.sort((a, b) => a.order - b.order));
                    setEditingHl(null);
                  }}
                  style={{ padding: "8px 18px", borderRadius: "10px", border: "none", background: "#0A2351", color: "#FFC700", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}
                >
                  {isAr ? "حفظ الاختصار" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
