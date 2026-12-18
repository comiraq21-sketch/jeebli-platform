import { useEffect, useRef, useState } from "react";
import { FloatingActionsMenu } from "../components/FloatingActionsMenu";
import {
  Clock,
  Copy,
  Edit3,
  Eye,
  Image,
  Layers,
  Megaphone,
  MoreVertical,
  PauseCircle,
  Percent,
  PlayCircle,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { api } from "../api/client";

export interface PromoSlideItem {
  id: string;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  imageUrl: string;
  actionType: "restaurants" | "markets" | "contests" | "jeebli_plus" | "store" | "url";
  actionTarget: string;
  accentColor: string;
  active: boolean;
}

export interface SecondaryPromoPopupConfig {
  enabled: boolean;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  promoCode: string;
  imageUrl: string;
  ctaLabelAr: string;
  actionType: "restaurants" | "contests" | "jeebli_plus" | "coupon" | "url";
  actionTarget: string;
  skipDelaySeconds: number;
}

export interface PromoPopupConfig {
  enabled: boolean;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  promoCode: string;
  imageUrl: string;
  ctaLabelAr: string;
  actionType: "restaurants" | "contests" | "jeebli_plus" | "coupon" | "url";
  actionTarget: string;
  frequency: "once_per_day" | "every_open" | "once_ever";
  delaySeconds: number;
  skipDelaySeconds: number;
  dismissible: boolean;
  startDate: string;
  endDate: string;
  secondaryAd: SecondaryPromoPopupConfig;
}

export interface CouponItem {
  id: string;
  code: string;
  titleAr: string;
  discountType: "percent" | "fixed_iqd" | "free_delivery";
  discountValue: number;
  minOrderIqd: number;
  maxDiscountIqd: number;
  usageLimit: number;
  audience: "all" | "new_users" | "jeebli_plus";
  expiryDate: string;
  active: boolean;
}

export interface CustomerAppAdsConfig {
  slides: PromoSlideItem[];
  popup: PromoPopupConfig;
  coupons: CouponItem[];
  firstOrderDiscountEnabled: boolean;
  firstOrderDiscountPercent: number;
  firstOrderMaxDiscountIqd: number;
  weekendFreeDeliveryEnabled: boolean;
  happyHourDiscountEnabled: boolean;
  happyHourPercent: number;
  happyHourStart: string;
  happyHourEnd: string;
}

export const DEFAULT_SECONDARY_POPUP: SecondaryPromoPopupConfig = {
  enabled: false,
  titleAr: "اشترك في جيبلي بلس واحصل على توصيل مجاني! 👑",
  subtitleAr: "توصيل مجاني غير محدود وكاش باك 5% على جميع طلباتك الشهرية",
  badgeAr: "عرض إضافي خاص ✨",
  promoCode: "PLUSVIP",
  imageUrl: "",
  ctaLabelAr: "اشترك في جيبلي بلس الآن",
  actionType: "jeebli_plus",
  actionTarget: "jeebli_plus",
  skipDelaySeconds: 2,
};

export const DEFAULT_ADS_CONFIG: CustomerAppAdsConfig = {
  slides: [],
  popup: {
    enabled: false,
    titleAr: "خصم 25% على طلبك القادم! 🎉",
    subtitleAr: "استخدم كود الخصم الحصري واحصل على تخفيض فوري وتوصيل سريع لباب بيتك",
    badgeAr: "عرض حصري اليوم",
    promoCode: "JEEBLI25",
    imageUrl: "",
    ctaLabelAr: "استفد من العرض الآن",
    actionType: "coupon",
    actionTarget: "JEEBLI25",
    frequency: "once_per_day",
    delaySeconds: 1.5,
    skipDelaySeconds: 3,
    dismissible: true,
    startDate: "2026-04-01",
    endDate: "2026-12-31",
    secondaryAd: DEFAULT_SECONDARY_POPUP,
  },
  coupons: [],
  firstOrderDiscountEnabled: false,
  firstOrderDiscountPercent: 20,
  firstOrderMaxDiscountIqd: 8000,
  weekendFreeDeliveryEnabled: false,
  happyHourDiscountEnabled: false,
  happyHourPercent: 15,
  happyHourStart: "14:00",
  happyHourEnd: "17:00",
};

async function compressImageToDataUrl(file: File, maxWidth = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => resolve(String(reader.result || ""));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        } catch {
          resolve(String(reader.result || ""));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function ImageUploaderField({
  isAr,
  value,
  onChange,
  inputStyle,
  labelStyle,
  buttonLabelAr = "إضافة صورة",
  buttonLabelEn = "Add Image",
}: {
  isAr: boolean;
  value: string;
  onChange: (nextUrl: string) => void;
  inputStyle: React.CSSProperties;
  labelStyle: React.CSSProperties;
  buttonLabelAr?: string;
  buttonLabelEn?: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadCustomerAppMedia(file);
      onChange(uploaded.url);
    } catch {
      const generatedUrl = await compressImageToDataUrl(file);
      onChange(generatedUrl);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleCopy() {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handleFileSelect(e)}
      />

      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "9px 16px",
            borderRadius: "11px",
            border: "1px solid rgba(255, 199, 0, 0.55)",
            background: "linear-gradient(135deg, #0D1B3E 0%, #1B336B 100%)",
            color: "#FFC700",
            fontWeight: 800,
            fontSize: "13px",
            cursor: uploading ? "wait" : "pointer",
          }}
        >
          <Upload size={15} />
          <span>
            {uploading
              ? isAr
                ? "جارٍ رفع الصورة..."
                : "Uploading..."
              : isAr
              ? buttonLabelAr
              : buttonLabelEn}
          </span>
        </button>

        {value && (
          <>
            <img
              src={value}
              alt="Preview"
              style={{
                width: "52px",
                height: "36px",
                borderRadius: "8px",
                objectFit: "cover",
                border: "1px solid var(--border-gold)",
              }}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={handleCopy}
              style={{ fontSize: "11.5px", fontWeight: 700, gap: "5px", paddingInline: "10px" }}
            >
              <Copy size={13} />
              <span>{copied ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ الرابط" : "Copy"}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onChange("")}
              style={{ color: "#EF4444" }}
            >
              <Trash2 size={14} />
            </button>
          </>
        )}
      </div>

      <div>
        <label style={labelStyle}>
          {isAr ? "رابط الصورة المُنشأ تلقائياً (Image URL)" : "Generated Image URL"}
        </label>
        <input
          style={inputStyle}
          dir="ltr"
          placeholder="https://..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

function RowActionsMenu({
  isAr,
  isActive,
  onView,
  onEdit,
  onToggle,
  onDelete,
}: {
  isAr: boolean;
  rowId: string;
  openMenuId: string | null;
  setOpenMenuId: (id: string | null) => void;
  isActive: boolean;
  onView: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <FloatingActionsMenu
      isAr={isAr}
      label={isAr ? "إجراءات" : "Actions"}
      items={[
        {
          key: "view",
          label: isAr ? "عرض" : "View",
          icon: <Eye size={14} color="#38BDF8" />,
          onClick: onView,
        },
        {
          key: "edit",
          label: isAr ? "تعديل" : "Edit",
          icon: <Edit3 size={14} color="#FFC700" />,
          onClick: onEdit,
        },
        {
          key: "toggle",
          label: isActive ? (isAr ? "إيقاف" : "Pause") : isAr ? "تفعيل" : "Activate",
          icon: isActive ? <PauseCircle size={14} /> : <PlayCircle size={14} />,
          color: isActive ? "#F59E0B" : "#10B981",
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
}

function menuBtnStyle(isAr: boolean, color: string): React.CSSProperties {
  return {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 10px",
    borderRadius: "9px",
    border: "none",
    background: "transparent",
    color,
    fontWeight: 700,
    fontSize: "12.5px",
    cursor: "pointer",
    textAlign: isAr ? "right" : "left",
  };
}

interface Props {
  isAr: boolean;
  ads: CustomerAppAdsConfig;
  onChange: (next: CustomerAppAdsConfig) => void;
  cardStyle: React.CSSProperties;
  inputStyle: React.CSSProperties;
  labelStyle: React.CSSProperties;
  renderToggleRow: (
    titleAr: string,
    titleEn: string,
    descAr: string,
    descEn: string,
    checked: boolean,
    onChange: (next: boolean) => void,
    badge?: string
  ) => JSX.Element;
}

const ACTION_LABELS_AR: Record<string, string> = {
  restaurants: "قسم المطاعم",
  markets: "الأسواق والمتاجر",
  contests: "صفحة المسابقات",
  jeebli_plus: "جيبلي بلس VIP",
  coupon: "نسخ الكوبون",
  store: "متجر محدد",
  url: "رابط خارجي",
};

const AUDIENCE_LABELS_AR: Record<string, string> = {
  all: "جميع العملاء",
  new_users: "العملاء الجدد",
  jeebli_plus: "أعضاء جيبلي بلس",
};

export function CustomerAppAdsSection({
  isAr,
  ads,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: Props) {
  const [subTab, setSubTab] = useState<"slideshow" | "popup" | "coupons">("slideshow");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Modals state
  const [editingSlide, setEditingSlide] = useState<PromoSlideItem | null>(null);
  const [viewingSlide, setViewingSlide] = useState<PromoSlideItem | null>(null);

  const [editingPopupStep, setEditingPopupStep] = useState<1 | 2 | null>(null);
  const [viewingPopupStep, setViewingPopupStep] = useState<1 | 2 | null>(null);

  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);
  const [viewingCoupon, setViewingCoupon] = useState<CouponItem | null>(null);

  useEffect(() => {
    function closeMenus() {
      setOpenMenuId(null);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setEditingSlide(null);
        setViewingSlide(null);
        setEditingPopupStep(null);
        setViewingPopupStep(null);
        setEditingCoupon(null);
        setViewingCoupon(null);
      }
    }
    document.addEventListener("click", closeMenus);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("click", closeMenus);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const secondaryAd: SecondaryPromoPopupConfig = {
    ...DEFAULT_SECONDARY_POPUP,
    ...(ads.popup.secondaryAd ?? {}),
  };

  function saveSlideDraft(draft: PromoSlideItem) {
    const exists = ads.slides.some((s) => s.id === draft.id);
    const nextSlides = exists
      ? ads.slides.map((s) => (s.id === draft.id ? draft : s))
      : [...ads.slides, draft];
    onChange({ ...ads, slides: nextSlides });
    setEditingSlide(null);
  }

  function saveCouponDraft(draft: CouponItem) {
    const exists = ads.coupons.some((c) => c.id === draft.id);
    const nextCoupons = exists
      ? ads.coupons.map((c) => (c.id === draft.id ? draft : c))
      : [draft, ...ads.coupons];
    onChange({ ...ads, coupons: nextCoupons });
    setEditingCoupon(null);
  }

  function updatePopup<K extends keyof PromoPopupConfig>(key: K, val: PromoPopupConfig[K]) {
    onChange({ ...ads, popup: { ...ads.popup, [key]: val } });
  }

  function updateSecondaryAd<K extends keyof SecondaryPromoPopupConfig>(
    key: K,
    val: SecondaryPromoPopupConfig[K]
  ) {
    onChange({
      ...ads,
      popup: {
        ...ads.popup,
        secondaryAd: { ...secondaryAd, [key]: val },
      },
    });
  }

  const thStyle: React.CSSProperties = {
    padding: "11px 12px",
    fontSize: "12px",
    fontWeight: 800,
    color: "var(--text-secondary)",
    borderBottom: "1px solid var(--border-subtle)",
    textAlign: isAr ? "right" : "left",
    whiteSpace: "nowrap",
  };

  const tdStyle: React.CSSProperties = {
    padding: "12px",
    fontSize: "13px",
    borderBottom: "1px solid var(--border-subtle)",
    verticalAlign: "middle",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Sub-Tabs Selector */}
      <div
        style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          background: "var(--bg-card)",
          padding: "10px",
          borderRadius: "16px",
          border: "1px solid var(--border-subtle)",
        }}
      >
        {[
          {
            id: "slideshow" as const,
            labelAr: `سلايد شو الرئيسية (${ads.slides.filter((s) => s.active).length}/${ads.slides.length})`,
            labelEn: `Home Slideshow (${ads.slides.filter((s) => s.active).length}/${ads.slides.length})`,
            icon: Image,
          },
          {
            id: "popup" as const,
            labelAr: `الإعلان المنبثق الاحترافي (${ads.popup.enabled ? "مفعّل" : "متوقف"})`,
            labelEn: `Promo Popup (${ads.popup.enabled ? "ON" : "OFF"})`,
            icon: Megaphone,
          },
          {
            id: "coupons" as const,
            labelAr: `الكوبونات والخصومات (${ads.coupons.filter((c) => c.active).length})`,
            labelEn: `Coupons & Discounts (${ads.coupons.filter((c) => c.active).length})`,
            icon: Percent,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              style={{
                flex: "1 1 200px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "11px 14px",
                borderRadius: "12px",
                border: `1px solid ${active ? "var(--yellow)" : "transparent"}`,
                background: active ? "#0D1B3E" : "var(--bg-card-elevated)",
                color: active ? "#FFC700" : "var(--text-primary)",
                fontWeight: 800,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              <Icon size={16} />
              <span>{isAr ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== 1. HOME SLIDESHOW TABLE ==================== */}
      {subTab === "slideshow" && (
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {isAr ? "قائمة شرائح سلايد شو الرئيسية" : "Home Slideshow Banners"}
              </h3>
              <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                {isAr ? "إدارة شرائح السلايدر المعروضة أعلى الشاشة الرئيسية لتطبيق العميل" : "Manage hero slideshow banners shown on Customer App home"}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingSlide({
                  id: `slide-${Date.now()}`,
                  titleAr: "",
                  subtitleAr: "",
                  badgeAr: "عرض خاص 🔥",
                  imageUrl: "",
                  actionType: "restaurants",
                  actionTarget: "restaurants",
                  accentColor: "#FFC700",
                  active: true,
                })
              }
              style={primaryGoldBtn}
            >
              <Plus size={16} />
              <span>{isAr ? "إضافة شريحة جديدة" : "Add Slide"}</span>
            </button>
          </div>

          {ads.slides.length === 0 ? (
            <div style={emptyBoxStyle}>
              <Image size={28} color="#FFC700" style={{ opacity: 0.7 }} />
              <div style={{ fontWeight: 800, marginTop: "6px" }}>
                {isAr ? "لا توجد شرائح سلايد شو حالياً" : "No slideshow banners yet"}
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                {isAr ? "اضغط على (إضافة شريحة جديدة) لإنشاء أول بانر ترويجي" : "Click Add Slide to create your first hero banner"}
              </div>
            </div>
          ) : (
            <div style={{ overflowX: "auto", paddingBottom: "80px", marginBottom: "-80px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={thStyle}>#</th>
                    <th style={thStyle}>{isAr ? "الصورة" : "Image"}</th>
                    <th style={thStyle}>{isAr ? "العنوان والوصف" : "Title & Subtitle"}</th>
                    <th style={thStyle}>{isAr ? "الشارة" : "Badge"}</th>
                    <th style={thStyle}>{isAr ? "الوجهة" : "Action"}</th>
                    <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                    <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {ads.slides.map((slide, idx) => (
                    <tr key={slide.id}>
                      <td style={tdStyle}><strong>{idx + 1}</strong></td>
                      <td style={tdStyle}>
                        {slide.imageUrl ? (
                          <img
                            src={slide.imageUrl}
                            alt={slide.titleAr}
                            style={{ width: 64, height: 40, borderRadius: 9, objectFit: "cover", border: "1px solid var(--border-gold)" }}
                          />
                        ) : (
                          <div style={{ width: 64, height: 40, borderRadius: 9, background: "var(--bg-card-elevated)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
                            <Image size={16} />
                          </div>
                        )}
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 800 }}>{slide.titleAr || "—"}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                          {slide.subtitleAr || "—"}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <span style={pillBadge("gold")}>{slide.badgeAr || "—"}</span>
                      </td>
                      <td style={tdStyle}>{ACTION_LABELS_AR[slide.actionType] || slide.actionType}</td>
                      <td style={tdStyle}>
                        <span style={pillBadge(slide.active ? "green" : "muted")}>
                          {slide.active ? (isAr ? "مفعّل" : "Active") : isAr ? "متوقف" : "Paused"}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <RowActionsMenu
                          isAr={isAr}
                          rowId={`slide-${slide.id}`}
                          openMenuId={openMenuId}
                          setOpenMenuId={setOpenMenuId}
                          isActive={slide.active}
                          onView={() => setViewingSlide(slide)}
                          onEdit={() => setEditingSlide({ ...slide })}
                          onToggle={() =>
                            onChange({
                              ...ads,
                              slides: ads.slides.map((s) =>
                                s.id === slide.id ? { ...s, active: !s.active } : s
                              ),
                            })
                          }
                          onDelete={() =>
                            onChange({
                              ...ads,
                              slides: ads.slides.filter((s) => s.id !== slide.id),
                            })
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== 2. PROMO POPUP TABLE ==================== */}
      {subTab === "popup" && (
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {isAr ? "جدول الإعلانات المنبثقة الاحترافية" : "Promotional Popups Table"}
              </h3>
              <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                {isAr
                  ? "تحكم بالإعلان المنبثق الأول والإعلان الثاني (بعد التخطي) ومدة زر التخطي من الجدول"
                  : "Manage primary popup, secondary popup on skip, and skip countdown timer"}
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setEditingPopupStep(1)}
                style={primaryGoldBtn}
              >
                <Edit3 size={15} />
                <span>{isAr ? "تعديل الإعلان الأول" : "Edit Primary Ad"}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditingPopupStep(2)}
                style={{ gap: "6px", fontSize: "13px" }}
              >
                <Layers size={15} color="#FFC700" />
                <span>{isAr ? "إعداد الإعلان الثاني (بعد التخطي)" : "Configure 2nd Ad"}</span>
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto", paddingBottom: "90px", marginBottom: "-90px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={thStyle}>{isAr ? "الترتيب" : "Order"}</th>
                  <th style={thStyle}>{isAr ? "الصورة" : "Image"}</th>
                  <th style={thStyle}>{isAr ? "العنوان والوصف" : "Headline"}</th>
                  <th style={thStyle}>{isAr ? "كود الخصم" : "Code"}</th>
                  <th style={thStyle}>{isAr ? "مدة زر التخطي" : "Skip Delay"}</th>
                  <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                  <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {/* Row 1: Primary Popup Ad */}
                <tr>
                  <td style={tdStyle}>
                    <span style={pillBadge("gold")}>{isAr ? "الإعلان 1 (الأساسي)" : "Ad 1 (Primary)"}</span>
                  </td>
                  <td style={tdStyle}>
                    {ads.popup.imageUrl ? (
                      <img src={ads.popup.imageUrl} alt="Ad 1" style={{ width: 58, height: 38, borderRadius: 9, objectFit: "cover", border: "1px solid var(--border-gold)" }} />
                    ) : (
                      <div style={{ width: 58, height: 38, borderRadius: 9, background: "#0D1B3E", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Megaphone size={16} color="#FFC700" />
                      </div>
                    )}
                  </td>
                  <td style={tdStyle}>
                    <div style={{ fontWeight: 800 }}>{ads.popup.titleAr || "—"}</div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {ads.popup.subtitleAr || "—"}
                    </div>
                  </td>
                  <td style={tdStyle}>
                    <code style={{ fontWeight: 800, color: "#FFC700" }}>{ads.popup.promoCode || "—"}</code>
                  </td>
                  <td style={tdStyle}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 }}>
                      <Clock size={13} color="#FFC700" /> {ads.popup.skipDelaySeconds ?? 3} {isAr ? "ث" : "s"}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <span style={pillBadge(ads.popup.enabled ? "green" : "muted")}>
                      {ads.popup.enabled ? (isAr ? "مفعّل" : "Active") : isAr ? "متوقف" : "Paused"}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <RowActionsMenu
                      isAr={isAr}
                      rowId="popup-primary"
                      openMenuId={openMenuId}
                      setOpenMenuId={setOpenMenuId}
                      isActive={ads.popup.enabled}
                      onView={() => setViewingPopupStep(1)}
                      onEdit={() => setEditingPopupStep(1)}
                      onToggle={() => updatePopup("enabled", !ads.popup.enabled)}
                      onDelete={() =>
                        onChange({
                          ...ads,
                          popup: {
                            ...ads.popup,
                            enabled: false,
                            titleAr: "",
                            subtitleAr: "",
                            promoCode: "",
                            imageUrl: "",
                          },
                        })
                      }
                    />
                  </td>
                </tr>

                {/* Row 2: Secondary Popup Ad (on Skip) */}
                <tr>
                  <td style={tdStyle}>
                    <span style={pillBadge("blue")}>{isAr ? "الإعلان 2 (بعد التخطي)" : "Ad 2 (On Skip)"}</span>
                  </td>
                  <td style={tdStyle}>
                    {secondaryAd.imageUrl ? (
                      <img src={secondaryAd.imageUrl} alt="Ad 2" style={{ width: 58, height: 38, borderRadius: 9, objectFit: "cover", border: "1px solid var(--border-gold)" }} />
                    ) : (
                      <div style={{ width: 58, height: 38, borderRadius: 9, background: "#0D1B3E", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Layers size={16} color="#38BDF8" />
                      </div>
                    )}
                  </td>
                  <td style={tdStyle}>
                    <div style={{ fontWeight: 800 }}>{secondaryAd.titleAr || "—"}</div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {secondaryAd.subtitleAr || "—"}
                    </div>
                  </td>
                  <td style={tdStyle}>
                    <code style={{ fontWeight: 800, color: "#38BDF8" }}>{secondaryAd.promoCode || "—"}</code>
                  </td>
                  <td style={tdStyle}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 }}>
                      <Clock size={13} color="#38BDF8" /> {secondaryAd.skipDelaySeconds ?? 2} {isAr ? "ث" : "s"}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <span style={pillBadge(secondaryAd.enabled ? "green" : "muted")}>
                      {secondaryAd.enabled ? (isAr ? "مفعّل" : "Active") : isAr ? "متوقف" : "Paused"}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <RowActionsMenu
                      isAr={isAr}
                      rowId="popup-secondary"
                      openMenuId={openMenuId}
                      setOpenMenuId={setOpenMenuId}
                      isActive={secondaryAd.enabled}
                      onView={() => setViewingPopupStep(2)}
                      onEdit={() => setEditingPopupStep(2)}
                      onToggle={() => updateSecondaryAd("enabled", !secondaryAd.enabled)}
                      onDelete={() =>
                        onChange({
                          ...ads,
                          popup: {
                            ...ads.popup,
                            secondaryAd: {
                              ...secondaryAd,
                              enabled: false,
                              titleAr: "",
                              subtitleAr: "",
                              promoCode: "",
                              imageUrl: "",
                            },
                          },
                        })
                      }
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 3. COUPONS & DISCOUNTS TABLE ==================== */}
      {subTab === "coupons" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                  {isAr ? "جدول أكواد الكوبونات والخصومات" : "Promo Coupons & Discounts Table"}
                </h3>
                <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  {isAr ? "أي إضافة أو تعديل أو حذف هنا ينعكس فوراً في تطبيق العميل بعد الحفظ" : "Any change here syncs live to the Customer App upon saving"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingCoupon({
                    id: `cpn-${Date.now()}`,
                    code: `JEEBLI${Math.floor(10 + Math.random() * 89)}`,
                    titleAr: "",
                    discountType: "percent",
                    discountValue: 15,
                    minOrderIqd: 15000,
                    maxDiscountIqd: 8000,
                    usageLimit: 200,
                    audience: "all",
                    expiryDate: "2026-12-31",
                    active: true,
                  })
                }
                style={primaryGoldBtn}
              >
                <Plus size={16} />
                <span>{isAr ? "إنشاء كوبون جديد" : "Create Coupon"}</span>
              </button>
            </div>

            {ads.coupons.length === 0 ? (
              <div style={emptyBoxStyle}>
                <Tag size={28} color="#FFC700" style={{ opacity: 0.7 }} />
                <div style={{ fontWeight: 800, marginTop: "6px" }}>
                  {isAr ? "لا توجد كوبونات خصم حالياً" : "No active coupons"}
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                  {isAr ? "اضغط (حفظ جميع الإعدادات) لتطبيق الحذف فوراً على تطبيق العميل، أو أنشئ كوبوناً جديداً" : "Click Save All Settings to sync, or create a new coupon"}
                </div>
              </div>
            ) : (
              <div style={{ overflowX: "auto", paddingBottom: "90px", marginBottom: "-90px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={thStyle}>{isAr ? "الكود" : "Code"}</th>
                      <th style={thStyle}>{isAr ? "الوصف" : "Title"}</th>
                      <th style={thStyle}>{isAr ? "قيمة الخصم" : "Discount"}</th>
                      <th style={thStyle}>{isAr ? "الحد الأدنى" : "Min Order"}</th>
                      <th style={thStyle}>{isAr ? "الفئة" : "Audience"}</th>
                      <th style={thStyle}>{isAr ? "الانتهاء" : "Expiry"}</th>
                      <th style={thStyle}>{isAr ? "الحالة" : "Status"}</th>
                      <th style={thStyle}>{isAr ? "الإجراءات" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ads.coupons.map((cpn) => (
                      <tr key={cpn.id}>
                        <td style={tdStyle}>
                          <span style={{ background: "#0D1B3E", color: "#FFC700", padding: "4px 10px", borderRadius: "8px", fontWeight: 900, letterSpacing: "1px", fontSize: "12.5px" }}>
                            {cpn.code}
                          </span>
                        </td>
                        <td style={tdStyle}><strong>{cpn.titleAr || "—"}</strong></td>
                        <td style={tdStyle}>
                          {cpn.discountType === "free_delivery"
                            ? isAr ? "توصيل مجاني" : "Free Delivery"
                            : cpn.discountType === "percent"
                            ? `${cpn.discountValue}%`
                            : `${cpn.discountValue.toLocaleString("en-US")} د.ع`}
                        </td>
                        <td style={tdStyle}>{cpn.minOrderIqd.toLocaleString("en-US")} د.ع</td>
                        <td style={tdStyle}>{AUDIENCE_LABELS_AR[cpn.audience] || cpn.audience}</td>
                        <td style={tdStyle} dir="ltr">{cpn.expiryDate}</td>
                        <td style={tdStyle}>
                          <span style={pillBadge(cpn.active ? "green" : "muted")}>
                            {cpn.active ? (isAr ? "مفعّل" : "Active") : isAr ? "متوقف" : "Paused"}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <RowActionsMenu
                            isAr={isAr}
                            rowId={`cpn-${cpn.id}`}
                            openMenuId={openMenuId}
                            setOpenMenuId={setOpenMenuId}
                            isActive={cpn.active}
                            onView={() => setViewingCoupon(cpn)}
                            onEdit={() => setEditingCoupon({ ...cpn })}
                            onToggle={() =>
                              onChange({
                                ...ads,
                                coupons: ads.coupons.map((c) =>
                                  c.id === cpn.id ? { ...c, active: !c.active } : c
                                ),
                              })
                            }
                            onDelete={() =>
                              onChange({
                                ...ads,
                                coupons: ads.coupons.filter((c) => c.id !== cpn.id),
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Automatic Discount Campaigns */}
          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 12px", fontSize: "15.5px", fontWeight: 800 }}>
              {isAr ? "قواعد الخصومات التلقائية" : "Automatic Discount Rules"}
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {renderToggleRow("خصم تلقائي على الطلب الأول للعملاء الجدد", "Automatic First-Order Discount", "يُطبق تلقائياً في السلة دون إدخال كوبون", "Applied automatically for first-time customers", ads.firstOrderDiscountEnabled, (v) => onChange({ ...ads, firstOrderDiscountEnabled: v }))}
              {renderToggleRow("حملة التوصيل المجاني لعطلة نهاية الأسبوع", "Weekend Free Delivery", "توصيل مجاني يومي الجمعة والسبت", "Zero delivery fee on Friday & Saturday", ads.weekendFreeDeliveryEnabled, (v) => onChange({ ...ads, weekendFreeDeliveryEnabled: v }))}
              {renderToggleRow("خصم الساعات السعيدة (Happy Hour)", "Happy Hour Discount", "تفعيل نسبة خصم تلقائية خلال ساعات محددة", "Scheduled automatic discount window", ads.happyHourDiscountEnabled, (v) => onChange({ ...ads, happyHourDiscountEnabled: v }))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT SLIDE ==================== */}
      {editingSlide && (
        <ModalShell
          title={isAr ? "تعديل / إضافة شريحة سلايد شو" : "Edit / Add Slide"}
          onClose={() => setEditingSlide(null)}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
            <div>
              <label style={labelStyle}>{isAr ? "عنوان الشريحة *" : "Slide Title *"}</label>
              <input style={inputStyle} value={editingSlide.titleAr} onChange={(e) => setEditingSlide({ ...editingSlide, titleAr: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "الشارة العلوية (Badge)" : "Badge"}</label>
              <input style={inputStyle} value={editingSlide.badgeAr} onChange={(e) => setEditingSlide({ ...editingSlide, badgeAr: e.target.value })} />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label style={labelStyle}>{isAr ? "الوصف الفرعي" : "Subtitle"}</label>
              <input style={inputStyle} value={editingSlide.subtitleAr} onChange={(e) => setEditingSlide({ ...editingSlide, subtitleAr: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "وجهة الضغط" : "Click Action"}</label>
              <select style={inputStyle} value={editingSlide.actionType} onChange={(e) => setEditingSlide({ ...editingSlide, actionType: e.target.value as PromoSlideItem["actionType"] })}>
                <option value="restaurants">قسم المطاعم</option>
                <option value="markets">الأسواق والمتاجر</option>
                <option value="contests">صفحة المسابقات</option>
                <option value="jeebli_plus">جيبلي بلس VIP</option>
                <option value="store">متجر محدد</option>
                <option value="url">رابط خارجي</option>
              </select>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <ImageUploaderField
                isAr={isAr}
                value={editingSlide.imageUrl}
                onChange={(url) => setEditingSlide({ ...editingSlide, imageUrl: url })}
                inputStyle={inputStyle}
                labelStyle={labelStyle}
                buttonLabelAr="إضافة صورة للشريحة"
                buttonLabelEn="Add Slide Image"
              />
            </div>
          </div>
          <div style={modalFooterStyle}>
            <button type="button" className="btn btn-ghost" onClick={() => setEditingSlide(null)}>
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button type="button" style={primaryGoldBtn} onClick={() => saveSlideDraft(editingSlide)}>
              {isAr ? "حفظ الشريحة" : "Save Slide"}
            </button>
          </div>
        </ModalShell>
      )}

      {/* ==================== MODAL: VIEW SLIDE ==================== */}
      {viewingSlide && (
        <ModalShell title={isAr ? "معاينة الشريحة" : "Slide Preview"} onClose={() => setViewingSlide(null)}>
          <div style={{ borderRadius: "18px", overflow: "hidden", background: "linear-gradient(135deg, #0D1B3E, #1B336B)", color: "#FFF", padding: "20px", border: "1px solid var(--border-gold)" }}>
            <span style={pillBadge("gold")}>{viewingSlide.badgeAr}</span>
            {viewingSlide.imageUrl && (
              <img src={viewingSlide.imageUrl} alt={viewingSlide.titleAr} style={{ width: "100%", height: "160px", objectFit: "cover", borderRadius: "12px", marginTop: "12px" }} />
            )}
            <h3 style={{ margin: "12px 0 4px" }}>{viewingSlide.titleAr}</h3>
            <p style={{ margin: 0, fontSize: "13px", opacity: 0.8 }}>{viewingSlide.subtitleAr}</p>
          </div>
        </ModalShell>
      )}

      {/* ==================== MODAL: EDIT POPUP (STEP 1 OR 2) ==================== */}
      {editingPopupStep !== null && (
        <ModalShell
          title={
            editingPopupStep === 1
              ? isAr ? "تعديل الإعلان المنبثق الأول (الأساسي)" : "Edit Primary Promo Popup"
              : isAr ? "تعديل الإعلان المنبثق الثاني (بعد التخطي)" : "Edit Secondary Promo Popup"
          }
          onClose={() => setEditingPopupStep(null)}
        >
          {editingPopupStep === 1 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                {renderToggleRow("تفعيل الإعلان المنبثق الأول", "Enable Primary Popup", "يظهر تلقائياً عند فتح تطبيق العميل", "Appears automatically when app opens", ads.popup.enabled, (v) => updatePopup("enabled", v))}
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "شارة العرض" : "Badge"}</label>
                <input style={inputStyle} value={ads.popup.badgeAr} onChange={(e) => updatePopup("badgeAr", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "كود الخصم (اختياري)" : "Promo Code"}</label>
                <input style={inputStyle} dir="ltr" value={ads.popup.promoCode} onChange={(e) => updatePopup("promoCode", e.target.value.toUpperCase())} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>{isAr ? "عنوان الإعلان" : "Headline"}</label>
                <input style={inputStyle} value={ads.popup.titleAr} onChange={(e) => updatePopup("titleAr", e.target.value)} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>{isAr ? "وصف العرض" : "Description"}</label>
                <textarea rows={2} style={inputStyle} value={ads.popup.subtitleAr} onChange={(e) => updatePopup("subtitleAr", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "نص زر الإجراء (CTA)" : "CTA Label"}</label>
                <input style={inputStyle} value={ads.popup.ctaLabelAr} onChange={(e) => updatePopup("ctaLabelAr", e.target.value)} />
              </div>
              <div>
                <label style={{ ...labelStyle, color: "var(--yellow-hover)" }}>{isAr ? "⏱️ مدة ظهور زر التخطي (ثانية)" : "⏱️ Skip Delay (sec)"}</label>
                <input type="number" min={0} max={30} style={inputStyle} value={ads.popup.skipDelaySeconds ?? 3} onChange={(e) => updatePopup("skipDelaySeconds", Math.max(0, Number(e.target.value) || 0))} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "تأخير الفتح (ثانية)" : "Open Delay (sec)"}</label>
                <input type="number" step={0.5} min={0} max={10} style={inputStyle} value={ads.popup.delaySeconds} onChange={(e) => updatePopup("delaySeconds", Number(e.target.value) || 0)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "تكرار الظهور" : "Frequency"}</label>
                <select style={inputStyle} value={ads.popup.frequency} onChange={(e) => updatePopup("frequency", e.target.value as PromoPopupConfig["frequency"])}>
                  <option value="once_per_day">مرة واحدة يومياً</option>
                  <option value="every_open">عند كل فتح للتطبيق</option>
                  <option value="once_ever">مرة واحدة لكل مستخدم</option>
                </select>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <ImageUploaderField
                  isAr={isAr}
                  value={ads.popup.imageUrl}
                  onChange={(url) => updatePopup("imageUrl", url)}
                  inputStyle={inputStyle}
                  labelStyle={labelStyle}
                  buttonLabelAr="إضافة صورة للإعلان الأول"
                  buttonLabelEn="Add Primary Ad Image"
                />
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                {renderToggleRow("تفعيل الإعلان الثاني عند الضغط على (تخطي)", "Enable 2nd Ad on Skip", "يظهر داخل نفس النافذة فور تخطي الإعلان الأول", "Shows inside same modal when Ad 1 is skipped", secondaryAd.enabled, (v) => updateSecondaryAd("enabled", v))}
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "شارة الإعلان الثاني" : "Badge"}</label>
                <input style={inputStyle} value={secondaryAd.badgeAr} onChange={(e) => updateSecondaryAd("badgeAr", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "كود الخصم الثاني" : "Promo Code"}</label>
                <input style={inputStyle} dir="ltr" value={secondaryAd.promoCode} onChange={(e) => updateSecondaryAd("promoCode", e.target.value.toUpperCase())} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>{isAr ? "عنوان الإعلان الثاني" : "Headline"}</label>
                <input style={inputStyle} value={secondaryAd.titleAr} onChange={(e) => updateSecondaryAd("titleAr", e.target.value)} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>{isAr ? "وصف الإعلان الثاني" : "Description"}</label>
                <textarea rows={2} style={inputStyle} value={secondaryAd.subtitleAr} onChange={(e) => updateSecondaryAd("subtitleAr", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "نص زر الإجراء" : "CTA Label"}</label>
                <input style={inputStyle} value={secondaryAd.ctaLabelAr} onChange={(e) => updateSecondaryAd("ctaLabelAr", e.target.value)} />
              </div>
              <div>
                <label style={{ ...labelStyle, color: "var(--yellow-hover)" }}>{isAr ? "⏱️ مدة زر التخطي (ثانية)" : "⏱️ Skip Delay (sec)"}</label>
                <input type="number" min={0} max={30} style={inputStyle} value={secondaryAd.skipDelaySeconds} onChange={(e) => updateSecondaryAd("skipDelaySeconds", Math.max(0, Number(e.target.value) || 0))} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <ImageUploaderField
                  isAr={isAr}
                  value={secondaryAd.imageUrl}
                  onChange={(url) => updateSecondaryAd("imageUrl", url)}
                  inputStyle={inputStyle}
                  labelStyle={labelStyle}
                  buttonLabelAr="إضافة صورة للإعلان الثاني"
                  buttonLabelEn="Add 2nd Ad Image"
                />
              </div>
            </div>
          )}
          <div style={modalFooterStyle}>
            <button type="button" style={primaryGoldBtn} onClick={() => setEditingPopupStep(null)}>
              {isAr ? "تطبيق التعديلات" : "Apply"}
            </button>
          </div>
        </ModalShell>
      )}

      {/* ==================== MODAL: VIEW POPUP PREVIEW ==================== */}
      {viewingPopupStep !== null && (
        <ModalShell
          title={viewingPopupStep === 1 ? (isAr ? "معاينة الإعلان المنبثق الأول" : "Primary Ad Preview") : (isAr ? "معاينة الإعلان المنبثق الثاني" : "2nd Ad Preview")}
          onClose={() => setViewingPopupStep(null)}
        >
          {(() => {
            const p = viewingPopupStep === 1 ? ads.popup : secondaryAd;
            return (
              <div
                style={{
                  borderRadius: "22px",
                  background: "linear-gradient(155deg, #0D1B3E 0%, #162B5C 60%, #09132B 100%)",
                  border: "1.5px solid rgba(255, 199, 0, 0.55)",
                  color: "#FFF",
                  textAlign: "center",
                  padding: "22px 18px",
                  maxWidth: "340px",
                  margin: "0 auto",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                  <span style={pillBadge("gold")}>
                    <Sparkles size={11} /> {p.badgeAr || "عرض خاص"}
                  </span>
                  <span style={{ fontSize: "11px", opacity: 0.85 }}>
                    ⏱️ تخطي ({p.skipDelaySeconds}ث)
                  </span>
                </div>
                {p.imageUrl ? (
                  <img src={p.imageUrl} alt="Popup" style={{ width: "100%", height: "135px", objectFit: "cover", borderRadius: "14px", marginBottom: "12px" }} />
                ) : (
                  <div style={{ width: 64, height: 64, margin: "0 auto 12px", borderRadius: 18, background: "#FFC700", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Megaphone size={28} color="#0D1B3E" />
                  </div>
                )}
                <div style={{ fontSize: "17px", fontWeight: 900 }}>{p.titleAr || "—"}</div>
                <div style={{ fontSize: "12.5px", opacity: 0.8, marginTop: "6px" }}>{p.subtitleAr || "—"}</div>
                {p.promoCode && (
                  <div style={{ marginTop: "12px", padding: "8px", borderRadius: "12px", border: "1.5px dashed #FFC700", color: "#FFC700", fontWeight: 900, letterSpacing: "1.5px" }}>
                    {p.promoCode}
                  </div>
                )}
                <div style={{ marginTop: "14px", padding: "11px", borderRadius: "12px", background: "#FFC700", color: "#0D1B3E", fontWeight: 900 }}>
                  {p.ctaLabelAr || "استفد الآن"}
                </div>
              </div>
            );
          })()}
        </ModalShell>
      )}

      {/* ==================== MODAL: EDIT COUPON ==================== */}
      {editingCoupon && (
        <ModalShell title={isAr ? "تعديل / إنشاء كوبون خصم" : "Edit / Create Coupon"} onClose={() => setEditingCoupon(null)}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
            <div>
              <label style={labelStyle}>{isAr ? "كود الكوبون *" : "Coupon Code *"}</label>
              <input style={inputStyle} dir="ltr" value={editingCoupon.code} onChange={(e) => setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "وصف الكوبون" : "Description"}</label>
              <input style={inputStyle} value={editingCoupon.titleAr} onChange={(e) => setEditingCoupon({ ...editingCoupon, titleAr: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "نوع الخصم" : "Discount Type"}</label>
              <select style={inputStyle} value={editingCoupon.discountType} onChange={(e) => setEditingCoupon({ ...editingCoupon, discountType: e.target.value as CouponItem["discountType"] })}>
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed_iqd">مبلغ ثابت (د.ع)</option>
                <option value="free_delivery">توصيل مجاني</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "القيمة" : "Value"}</label>
              <input type="number" style={inputStyle} disabled={editingCoupon.discountType === "free_delivery"} value={editingCoupon.discountValue} onChange={(e) => setEditingCoupon({ ...editingCoupon, discountValue: Number(e.target.value) || 0 })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "الحد الأدنى للطلب (د.ع)" : "Min Order (IQD)"}</label>
              <input type="number" style={inputStyle} value={editingCoupon.minOrderIqd} onChange={(e) => setEditingCoupon({ ...editingCoupon, minOrderIqd: Number(e.target.value) || 0 })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "أقصى خصم (د.ع)" : "Max Cap (IQD)"}</label>
              <input type="number" style={inputStyle} value={editingCoupon.maxDiscountIqd} onChange={(e) => setEditingCoupon({ ...editingCoupon, maxDiscountIqd: Number(e.target.value) || 0 })} />
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "الفئة المستهدفة" : "Audience"}</label>
              <select style={inputStyle} value={editingCoupon.audience} onChange={(e) => setEditingCoupon({ ...editingCoupon, audience: e.target.value as CouponItem["audience"] })}>
                <option value="all">جميع العملاء</option>
                <option value="new_users">العملاء الجدد</option>
                <option value="jeebli_plus">أعضاء جيبلي بلس VIP</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>{isAr ? "تاريخ الانتهاء" : "Expiry Date"}</label>
              <input type="date" style={inputStyle} value={editingCoupon.expiryDate} onChange={(e) => setEditingCoupon({ ...editingCoupon, expiryDate: e.target.value })} />
            </div>
          </div>
          <div style={modalFooterStyle}>
            <button type="button" className="btn btn-ghost" onClick={() => setEditingCoupon(null)}>
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button type="button" style={primaryGoldBtn} onClick={() => saveCouponDraft(editingCoupon)}>
              {isAr ? "حفظ الكوبون" : "Save Coupon"}
            </button>
          </div>
        </ModalShell>
      )}

      {/* ==================== MODAL: VIEW COUPON ==================== */}
      {viewingCoupon && (
        <ModalShell title={isAr ? "تفاصيل الكوبون" : "Coupon Details"} onClose={() => setViewingCoupon(null)}>
          <div style={{ padding: "18px", borderRadius: "16px", background: "var(--bg-card-elevated)", border: "1px dashed var(--border-gold)", textAlign: "center" }}>
            <div style={{ fontSize: "22px", fontWeight: 900, color: "#FFC700", letterSpacing: "2px" }}>{viewingCoupon.code}</div>
            <div style={{ fontSize: "14.5px", fontWeight: 700, marginTop: "6px" }}>{viewingCoupon.titleAr}</div>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "8px" }}>
              الحد الأدنى: {viewingCoupon.minOrderIqd.toLocaleString("en-US")} د.ع • الفئة: {AUDIENCE_LABELS_AR[viewingCoupon.audience]} • الانتهاء: {viewingCoupon.expiryDate}
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 260,
        background: "rgba(3, 8, 20, 0.72)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "640px",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          background: "var(--bg-card)",
          border: "1px solid var(--border-gold)",
          borderRadius: "22px",
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(3, 8, 20, 0.55)",
        }}
      >
        <div
          style={{
            background: "linear-gradient(135deg, #0D1B3E 0%, #172F66 100%)",
            padding: "16px 20px",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid rgba(255, 199, 0, 0.35)",
          }}
        >
          <strong style={{ fontSize: "16px", fontWeight: 800 }}>{title}</strong>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>
        </div>
        <div style={{ padding: "20px", overflowY: "auto" }}>{children}</div>
      </div>
    </div>
  );
}

const primaryGoldBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "7px",
  padding: "9px 16px",
  borderRadius: "11px",
  border: "none",
  background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
  color: "#0D1B3E",
  fontWeight: 800,
  fontSize: "13px",
  cursor: "pointer",
};

const emptyBoxStyle: React.CSSProperties = {
  padding: "32px 16px",
  textAlign: "center",
  borderRadius: "14px",
  background: "var(--bg-card-elevated)",
  border: "1px dashed var(--border-subtle)",
};

const modalFooterStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "flex-end",
  gap: "8px",
  marginTop: "18px",
  paddingTop: "14px",
  borderTop: "1px solid var(--border-subtle)",
};

function pillBadge(variant: "gold" | "green" | "blue" | "muted"): React.CSSProperties {
  const styles = {
    gold: { bg: "rgba(255, 199, 0, 0.16)", color: "#D99B00" },
    green: { bg: "rgba(16, 185, 129, 0.14)", color: "#10B981" },
    blue: { bg: "rgba(56, 189, 248, 0.14)", color: "#38BDF8" },
    muted: { bg: "rgba(148, 163, 184, 0.16)", color: "var(--text-secondary)" },
  }[variant];
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    padding: "3px 10px",
    borderRadius: "999px",
    background: styles.bg,
    color: styles.color,
    fontSize: "11.5px",
    fontWeight: 800,
    whiteSpace: "nowrap",
  };
}
