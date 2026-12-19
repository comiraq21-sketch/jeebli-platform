import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookOpen,
  Code2,
  Edit3,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { api } from "../api/client";
import { PaginationBar } from "../components/PaginationBar";
import { CmsUnifiedMigrationBanner } from "../components/AdminApiHubPanels";
import type {
  CmsAppConfigRecord,
  CmsOnboardingSlide,
  CmsOverviewRecord,
  CMSPageRecord,
  CouponRecord,
  FAQRecord,
  PromotionBannerRecord,
} from "../types/api";

type CmsTab = "banners" | "coupons" | "pages" | "faqs" | "onboarding" | "branding";

function toLocalDateTimeInput(isoStr: string | undefined): string {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getBannerScheduleBadge(b: PromotionBannerRecord): { label: string; cls: string } {
  if (!b.is_active) return { label: "معطل", cls: "badge-red" };
  const now = Date.now();
  const s = new Date(b.starts_at).getTime();
  const e = new Date(b.ends_at).getTime();
  if (s > now) return { label: "مجدول", cls: "badge-amber" };
  if (e < now) return { label: "منتهي", cls: "badge-slate" };
  return { label: "نشط الآن", cls: "badge-green" };
}

export function CmsPage() {
  const [tab, setTab] = useState<CmsTab>("banners");
  const [overview, setOverview] = useState<CmsOverviewRecord | null>(null);
  const [config, setConfig] = useState<CmsAppConfigRecord | null>(null);
  const [banners, setBanners] = useState<PromotionBannerRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [pages, setPages] = useState<CMSPageRecord[]>([]);
  const [faqs, setFaqs] = useState<FAQRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Coupon create form
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponType, setNewCouponType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [newCouponValue, setNewCouponValue] = useState("10");
  const [newCouponMinOrder, setNewCouponMinOrder] = useState("0");

  // Filters
  const [bannerSearch, setBannerSearch] = useState("");
  const [bannerPlacementFilter, setBannerPlacementFilter] = useState("");
  const [bannerAudienceFilter, setBannerAudienceFilter] = useState("");
  const [pageSearch, setPageSearch] = useState("");
  const [pageTypeFilter, setPageTypeFilter] = useState("");
  const [faqSearch, setFaqSearch] = useState("");
  const [faqAudienceFilter, setFaqAudienceFilter] = useState("");
  const [cmsPage, setCmsPage] = useState(1);
  const [cmsPageSize, setCmsPageSize] = useState(20);

  // Banner Modal
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<PromotionBannerRecord | null>(null);
  const [bannerImageFile, setBannerImageFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState("");
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerForm, setBannerForm] = useState({
    title_ar: "",
    title_en: "",
    subtitle_ar: "",
    store: "",
    banner_url: "",
    placement: "HOME_SLIDER" as PromotionBannerRecord["placement"],
    target_audience: "ALL" as PromotionBannerRecord["target_audience"],
    action_type: "NONE" as PromotionBannerRecord["action_type"],
    action_value: "",
    sort_order: 0,
    starts_at: "",
    ends_at: "",
    is_active: true,
  });

  // Page Modal & Preview Modal
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<CMSPageRecord | null>(null);
  const [savingPage, setSavingPage] = useState(false);
  const [previewPage, setPreviewPage] = useState<CMSPageRecord | null>(null);
  const [pageForm, setPageForm] = useState({
    slug: "",
    page_type: "LEGAL" as NonNullable<CMSPageRecord["page_type"]>,
    title_ar: "",
    title_en: "",
    body_ar: "",
    body_en: "",
    show_in_footer: true,
    show_in_app_menu: true,
    is_published: true,
  });

  // FAQ Modal
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FAQRecord | null>(null);
  const [faqForm, setFaqForm] = useState({
    category_ar: "عام",
    target_audience: "ALL" as NonNullable<FAQRecord["target_audience"]>,
    question_ar: "",
    answer_ar: "",
    sort_order: 1,
    is_published: true,
  });

  // Onboarding New Slide Draft & Saving Config
  const [newSlide, setNewSlide] = useState<Omit<CmsOnboardingSlide, "id">>({
    title_ar: "",
    subtitle_ar: "",
    title_en: "",
    subtitle_en: "",
    image_url: "",
    badge_ar: "",
    target_app: "CUSTOMER",
    is_active: true,
  });
  const [savingConfig, setSavingConfig] = useState(false);

  // Public API Bundle Modal
  const [bundleModalOpen, setBundleModalOpen] = useState(false);
  const [bundleJson, setBundleJson] = useState("");

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    setLoadError(null);
    const [ovRes, cfgRes, bnsRes, cpnsRes, pgsRes, fqsRes] = await Promise.allSettled([
      api.getCmsOverview(),
      api.getCmsConfig(),
      api.getPromotions(),
      api.getCoupons(),
      api.getCmsPages(),
      api.getFaqs(),
    ]);
    const errs: string[] = [];
    if (ovRes.status === "fulfilled") setOverview(ovRes.value);
    else errs.push("إحصائيات المحتوى");
    if (cfgRes.status === "fulfilled") setConfig(cfgRes.value);
    else errs.push("إعدادات التطبيق");
    if (bnsRes.status === "fulfilled") setBanners(bnsRes.value);
    else errs.push("البنرات");
    if (cpnsRes.status === "fulfilled") setCoupons(cpnsRes.value);
    else errs.push("الكوبونات");
    if (pgsRes.status === "fulfilled") setPages(pgsRes.value);
    else errs.push("الصفحات");
    if (fqsRes.status === "fulfilled") setFaqs(fqsRes.value);
    else errs.push("الأسئلة الشائعة");

    if (errs.length > 0) {
      setLoadError(`تعذر تحميل: ${errs.join("، ")}`);
    }
    if (!silent) setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  // ==================== BANNERS HANDLERS ====================
  function openCreateBanner() {
    const now = new Date();
    const end = new Date(now.getTime() + 30 * 86400 * 1000);
    setEditingBanner(null);
    setBannerImageFile(null);
    setBannerPreviewUrl("");
    setBannerForm({
      title_ar: "",
      title_en: "",
      subtitle_ar: "",
      store: "",
      banner_url: "",
      placement: "HOME_SLIDER",
      target_audience: "ALL",
      action_type: "NONE",
      action_value: "",
      sort_order: banners.length + 1,
      starts_at: toLocalDateTimeInput(now.toISOString()),
      ends_at: toLocalDateTimeInput(end.toISOString()),
      is_active: true,
    });
    setBannerModalOpen(true);
  }

  function openEditBanner(b: PromotionBannerRecord) {
    setEditingBanner(b);
    setBannerImageFile(null);
    setBannerPreviewUrl(b.banner_display_url || "");
    setBannerForm({
      title_ar: b.title_ar,
      title_en: b.title_en || "",
      subtitle_ar: b.subtitle_ar || "",
      store: b.store || "",
      banner_url: b.banner_url || "",
      placement: b.placement,
      target_audience: b.target_audience,
      action_type: b.action_type,
      action_value: b.action_value || "",
      sort_order: b.sort_order,
      starts_at: toLocalDateTimeInput(b.starts_at),
      ends_at: toLocalDateTimeInput(b.ends_at),
      is_active: b.is_active,
    });
    setBannerModalOpen(true);
  }

  async function handleSaveBanner(e: FormEvent) {
    e.preventDefault();
    if (!bannerForm.title_ar.trim()) return;
    setSavingBanner(true);
    try {
      const fd = new FormData();
      fd.append("title_ar", bannerForm.title_ar.trim());
      fd.append("title_en", bannerForm.title_en.trim());
      fd.append("subtitle_ar", bannerForm.subtitle_ar.trim());
      if (bannerForm.store) fd.append("store", bannerForm.store);
      else if (editingBanner) fd.append("store", "");
      fd.append("banner_url", bannerForm.banner_url.trim());
      fd.append("placement", bannerForm.placement);
      fd.append("target_audience", bannerForm.target_audience);
      fd.append("action_type", bannerForm.action_type);
      fd.append("action_value", bannerForm.action_value.trim());
      fd.append("sort_order", String(bannerForm.sort_order || 0));
      fd.append("starts_at", new Date(bannerForm.starts_at).toISOString());
      fd.append("ends_at", new Date(bannerForm.ends_at).toISOString());
      fd.append("is_active", bannerForm.is_active ? "true" : "false");
      if (bannerImageFile) {
        fd.append("banner_image", bannerImageFile);
      }

      if (editingBanner) {
        await api.updatePromotion(editingBanner.id, fd);
        showToast("success", "تم تحديث البنر الإعلاني بنجاح.");
      } else {
        await api.createPromotion(fd);
        showToast("success", "تم إنشاء ونشر البنر الإعلاني بنجاح.");
      }
      setBannerModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ البنر الإعلاني.");
    } finally {
      setSavingBanner(false);
    }
  }

  async function handleToggleBanner(b: PromotionBannerRecord) {
    await api.updatePromotion(b.id, { is_active: !b.is_active });
    await loadAll(true);
  }

  async function handleDeleteBanner(b: PromotionBannerRecord) {
    if (!window.confirm(`حذف البنر الإعلاني "${b.title_ar}"؟`)) return;
    await api.deletePromotion(b.id);
    showToast("success", "تم حذف البنر الإعلاني.");
    await loadAll(true);
  }

  // ==================== PAGES HANDLERS ====================
  function openCreatePage() {
    setEditingPage(null);
    setPageForm({
      slug: "",
      page_type: "LEGAL",
      title_ar: "",
      title_en: "",
      body_ar: "",
      body_en: "",
      show_in_footer: true,
      show_in_app_menu: true,
      is_published: true,
    });
    setPageModalOpen(true);
  }

  function openEditPage(p: CMSPageRecord) {
    setEditingPage(p);
    setPageForm({
      slug: p.slug,
      page_type: p.page_type || "LEGAL",
      title_ar: p.title_ar,
      title_en: p.title_en || "",
      body_ar: p.body_ar,
      body_en: p.body_en || "",
      show_in_footer: p.show_in_footer ?? true,
      show_in_app_menu: p.show_in_app_menu ?? true,
      is_published: p.is_published,
    });
    setPageModalOpen(true);
  }

  async function handleSavePage(e: FormEvent) {
    e.preventDefault();
    if (!pageForm.title_ar.trim() || !pageForm.body_ar.trim()) return;
    setSavingPage(true);
    try {
      const sanitizedSlug = pageForm.slug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (editingPage) {
        await api.updateCmsPage(editingPage.slug, {
          page_type: pageForm.page_type,
          title_ar: pageForm.title_ar.trim(),
          title_en: pageForm.title_en.trim(),
          body_ar: pageForm.body_ar.trim(),
          body_en: pageForm.body_en.trim(),
          show_in_footer: pageForm.show_in_footer,
          show_in_app_menu: pageForm.show_in_app_menu,
          is_published: pageForm.is_published,
        });
        showToast("success", "تم تحديث الصفحة ورفع رقم الإصدار.");
      } else {
        if (!sanitizedSlug) {
          showToast("error", "يرجى إدخال معرف رابط (Slug) بالإنجليزية مثال: privacy-policy");
          setSavingPage(false);
          return;
        }
        await api.createCmsPage({
          slug: sanitizedSlug,
          page_type: pageForm.page_type,
          title_ar: pageForm.title_ar.trim(),
          title_en: pageForm.title_en.trim(),
          body_ar: pageForm.body_ar.trim(),
          body_en: pageForm.body_en.trim(),
          show_in_footer: pageForm.show_in_footer,
          show_in_app_menu: pageForm.show_in_app_menu,
          is_published: pageForm.is_published,
        });
        showToast("success", "تم إنشاء الصفحة الجديدة ونشرها.");
      }
      setPageModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ الصفحة.");
    } finally {
      setSavingPage(false);
    }
  }

  async function handleSeedDefaultPages() {
    try {
      const res = await api.seedDefaultCmsPages();
      showToast(
        "success",
        res.created_count > 0
          ? `تم توليد ${res.created_count} صفحة قانونية وتعريفية افتراضية بنجاح.`
          : "جميع الصفحات والسياسات الافتراضية موجودة بالفعل."
      );
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر توليد الصفحات الافتراضية.");
    }
  }

  async function handleDeletePage(p: CMSPageRecord) {
    if (!window.confirm(`حذف صفحة "${p.title_ar}" نهائياً؟`)) return;
    await api.deleteCmsPage(p.slug);
    showToast("success", `تم حذف الصفحة "${p.title_ar}".`);
    await loadAll(true);
  }

  // ==================== FAQS HANDLERS ====================
  function openCreateFaq() {
    setEditingFaq(null);
    setFaqForm({
      category_ar: "عام",
      target_audience: "ALL",
      question_ar: "",
      answer_ar: "",
      sort_order: faqs.length + 1,
      is_published: true,
    });
    setFaqModalOpen(true);
  }

  function openEditFaq(f: FAQRecord) {
    setEditingFaq(f);
    setFaqForm({
      category_ar: f.category_ar,
      target_audience: f.target_audience || "ALL",
      question_ar: f.question_ar,
      answer_ar: f.answer_ar,
      sort_order: f.sort_order,
      is_published: f.is_published,
    });
    setFaqModalOpen(true);
  }

  async function handleSaveFaq(e: FormEvent) {
    e.preventDefault();
    if (!faqForm.question_ar.trim() || !faqForm.answer_ar.trim()) return;
    try {
      if (editingFaq) {
        await api.updateFaq(editingFaq.id, faqForm);
        showToast("success", "تم تحديث السؤال الشائع.");
      } else {
        await api.createFaq(faqForm);
        showToast("success", "تمت إضافة السؤال الشائع.");
      }
      setFaqModalOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ السؤال.");
    }
  }

  // ==================== CONFIG / ONBOARDING / BRANDING ====================
  async function handleSaveConfig() {
    if (!config) return;
    setSavingConfig(true);
    try {
      const saved = await api.updateCmsConfig(config);
      setConfig(saved);
      showToast("success", "تم حفظ وتحديث إعدادات المحتوى والترحيب والهوية في التطبيقات.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSavingConfig(false);
    }
  }

  function handleAddSlide() {
    if (!config || !newSlide.title_ar.trim()) return;
    setConfig({
      ...config,
      onboarding_slides: [
        ...config.onboarding_slides,
        {
          ...newSlide,
          id: `slide-${Date.now()}`,
          title_ar: newSlide.title_ar.trim(),
          subtitle_ar: newSlide.subtitle_ar.trim(),
        },
      ],
    });
    setNewSlide({
      title_ar: "",
      subtitle_ar: "",
      title_en: "",
      subtitle_en: "",
      image_url: "",
      badge_ar: "",
      target_app: "CUSTOMER",
      is_active: true,
    });
  }

  async function handleInspectBundle() {
    try {
      const bundle = await api.getPublicContentBundle();
      setBundleJson(JSON.stringify(bundle, null, 2));
      setBundleModalOpen(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر جلب حزمة المحتوى.");
    }
  }

  const filteredBanners = useMemo(() => {
    const q = bannerSearch.trim().toLowerCase();
    return banners.filter((b) => {
      if (bannerPlacementFilter && b.placement !== bannerPlacementFilter) return false;
      if (bannerAudienceFilter && b.target_audience !== bannerAudienceFilter) return false;
      if (!q) return true;
      return (
        b.title_ar.toLowerCase().includes(q) ||
        (b.subtitle_ar || "").toLowerCase().includes(q) ||
        (b.store_name_ar || "").toLowerCase().includes(q)
      );
    });
  }, [banners, bannerSearch, bannerPlacementFilter, bannerAudienceFilter]);

  const filteredPages = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    return pages.filter((p) => {
      if (pageTypeFilter && p.page_type !== pageTypeFilter) return false;
      if (!q) return true;
      return (
        p.title_ar.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.body_ar.toLowerCase().includes(q)
      );
    });
  }, [pages, pageSearch, pageTypeFilter]);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return faqs.filter((f) => {
      if (faqAudienceFilter && f.target_audience !== faqAudienceFilter) return false;
      if (!q) return true;
      return (
        f.question_ar.toLowerCase().includes(q) ||
        f.answer_ar.toLowerCase().includes(q) ||
        f.category_ar.toLowerCase().includes(q)
      );
    });
  }, [faqs, faqSearch, faqAudienceFilter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && (
        <div className={`toast-banner ${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            className="btn btn-ghost"
            style={{ padding: "3px 8px", fontSize: "12px" }}
            onClick={() => setToast(null)}
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Top 4 Executive KPI Cards */}
      <CmsUnifiedMigrationBanner
        onMigrated={() => void loadAll(true)}
        onToast={showToast}
      />
      <section className="kpi-grid">
        <div className="kpi-card kpi-gold">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">البنرات والعروض الترويجية</div>
              <div className="kpi-value">{overview?.live_now_promotions ?? 0} نشط الآن</div>
            </div>
            <ImageIcon size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">الفعالة: {overview?.active_promotions ?? 0}</span>
            <span className="kpi-pill">الإجمالي: {overview?.total_promotions ?? banners.length}</span>
          </div>
        </div>

        <div className="kpi-card kpi-blue">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">الصفحات والسياسات القانونية</div>
              <div className="kpi-value">
                {overview?.published_pages ?? pages.filter((p) => p.is_published).length} منشور
              </div>
            </div>
            <FileText size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">الإجمالي: {overview?.total_pages ?? pages.length} صفحات</span>
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">الأسئلة الشائعة وقاعدة المعرفة</div>
              <div className="kpi-value">
                {overview?.published_faqs ?? faqs.filter((f) => f.is_published).length} سؤال
              </div>
            </div>
            <BookOpen size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">الإجمالي: {overview?.total_faqs ?? faqs.length}</span>
            <span className="kpi-pill">شاشات ترحيب: {overview?.onboarding_slides_count ?? 0}</span>
          </div>
        </div>

        <div className={`kpi-card ${overview?.maintenance_mode ? "kpi-red" : "kpi-purple"}`}>
          <div className="kpi-top">
            <div>
              <div className="kpi-label">حالة التطبيق والإعلانات الحية</div>
              <div className="kpi-value">
                {overview?.maintenance_mode ? "وضع الصيانة مفعل" : "يعمل بشكل طبيعي"}
              </div>
            </div>
            {overview?.maintenance_mode ? <AlertTriangle size={22} /> : <Megaphone size={22} />}
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">
              الشريط الإعلاني: {overview?.announcement_active ? "مفعل" : "متوقف"}
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Studio Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <Layers size={20} color="#FFC700" />
              <span>استوديو إدارة المحتوى الشامل والهوية</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              إدارة البنرات الإعلانية المرفوعة، الصفحات والسياسات القانونية، الأسئلة الشائعة، شريط الإعلانات، شاشات الترحيب، وروابط التطبيقات.
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button className="btn btn-ghost" onClick={() => void handleInspectBundle()}>
              <Code2 size={15} /> معاينة API التطبيقات
            </button>
            <button className="btn btn-ghost" onClick={() => void loadAll()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        <div className="drawer-tabs">
          {[
            { id: "banners", label: `البنرات والعروض (${banners.length})` },
            { id: "coupons", label: `الكوبونات (${coupons.length})` },
            { id: "pages", label: `الصفحات والسياسات (${pages.length})` },
            { id: "faqs", label: `الأسئلة الشائعة (${faqs.length})` },
            { id: "onboarding", label: "الشريط الإعلاني وشاشات الترحيب" },
            { id: "branding", label: "الهوية وروابط المتاجر" },
          ].map((x) => (
            <button
              key={x.id}
              className={`drawer-tab ${tab === x.id ? "active" : ""}`}
              onClick={() => setTab(x.id as CmsTab)}
            >
              {x.label}
            </button>
          ))}
        </div>

        {loadError && (
          <div style={{ padding: "10px 14px", borderRadius: "10px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.28)", color: "#DC2626", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", fontSize: "13px" }}>
            <span>{loadError}</span>
            <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadAll()}>
              <RefreshCw size={12} /> إعادة المحاولة
            </button>
          </div>
        )}

        {loading && pages.length === 0 && banners.length === 0 ? (
          <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل مركز إدارة المحتوى...
          </div>
        ) : (
          <>
            {/* TAB 1: PROMOTIONAL BANNERS */}
            {tab === "banners" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "200px" }}>
                    <Search
                      size={15}
                      style={{
                        position: "absolute",
                        top: "50%",
                        insetInlineStart: "11px",
                        transform: "translateY(-50%)",
                        color: "var(--text-muted)",
                      }}
                    />
                    <input
                      className="search-input"
                      style={{ width: "100%", paddingInlineStart: "32px" }}
                      placeholder="بحث بعنوان البنر أو المتجر..."
                      value={bannerSearch}
                      onChange={(e) => setBannerSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="search-input"
                    style={{ minWidth: "155px" }}
                    value={bannerPlacementFilter}
                    onChange={(e) => setBannerPlacementFilter(e.target.value)}
                  >
                    <option value="">كل أماكن الظهور</option>
                    <option value="HOME_SLIDER">السلايدر الرئيسي</option>
                    <option value="STORES_TOP">أعلى صفحة المتاجر</option>
                    <option value="POPUP_MODAL">نافذة منبثقة</option>
                    <option value="CHECKOUT_PROMO">صفحة السلة والدفع</option>
                  </select>
                  <select
                    className="search-input"
                    style={{ minWidth: "140px" }}
                    value={bannerAudienceFilter}
                    onChange={(e) => setBannerAudienceFilter(e.target.value)}
                  >
                    <option value="">كل الفئات</option>
                    <option value="ALL">الجميع</option>
                    <option value="CUSTOMER">العملاء</option>
                    <option value="RIDER">المندوبون</option>
                    <option value="MERCHANT">المتاجر</option>
                  </select>
                  <button className="btn btn-yellow" onClick={openCreateBanner}>
                    <Plus size={15} /> إضافة بنر إعلاني
                  </button>
                </div>

                {filteredBanners.length === 0 ? (
                  <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
                    لا توجد بنرات إعلانية بعد. اضغط على "إضافة بنر إعلاني" لرفع صورة عرض تظهر في التطبيقات.
                  </div>
                ) : (
                  <div className="cms-banner-grid">
                    {filteredBanners
                      .slice((cmsPage - 1) * cmsPageSize, cmsPage * cmsPageSize)
                      .map((b) => {
                      const badge = getBannerScheduleBadge(b);
                      return (
                        <article key={b.id} className="cms-banner-card">
                          <div className="cms-banner-media">
                            {b.banner_display_url ? (
                              <img src={b.banner_display_url} alt={b.title_ar} />
                            ) : (
                              <div style={{ textAlign: "center", padding: "16px" }}>
                                <Sparkles size={26} color="#FFC700" />
                                <div style={{ fontWeight: 800, marginTop: "6px" }}>{b.title_ar}</div>
                              </div>
                            )}
                            <span
                              className={`status-badge ${badge.cls}`}
                              style={{ position: "absolute", top: "10px", insetInlineEnd: "10px" }}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "8px", flex: 1 }}>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                              <span className="status-badge badge-blue">{b.placement_ar}</span>
                              <span className="status-badge badge-slate">{b.target_audience_ar}</span>
                              {b.store_name_ar && (
                                <span className="status-badge badge-amber">{b.store_name_ar}</span>
                              )}
                            </div>
                            <strong style={{ fontSize: "15px" }}>{b.title_ar}</strong>
                            {b.subtitle_ar && (
                              <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                                {b.subtitle_ar}
                              </div>
                            )}
                            <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "auto" }}>
                              من {new Date(b.starts_at).toLocaleDateString("ar-IQ")} إلى{" "}
                              {new Date(b.ends_at).toLocaleDateString("ar-IQ")} • الإجراء: {b.action_type_ar}
                            </div>
                            <div style={{ display: "flex", gap: "6px", paddingTop: "6px", borderTop: "1px solid var(--border-subtle)" }}>
                              <button
                                className="btn btn-ghost"
                                style={{ flex: 1, padding: "5px 8px", fontSize: "12px" }}
                                onClick={() => void handleToggleBanner(b)}
                              >
                                {b.is_active ? "إيقاف" : "تفعيل"}
                              </button>
                              <button className="icon-action-btn" title="تعديل" onClick={() => openEditBanner(b)}>
                                <Edit3 size={14} />
                              </button>
                              <button
                                className="icon-action-btn danger"
                                title="حذف"
                                onClick={() => void handleDeleteBanner(b)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                {filteredBanners.length > 0 && (
                  <PaginationBar
                    pagination={{
                      count: filteredBanners.length,
                      total_items: filteredBanners.length,
                      page: cmsPage,
                      page_size: cmsPageSize,
                      total_pages: Math.max(1, Math.ceil(filteredBanners.length / cmsPageSize)),
                      next: null,
                      previous: null,
                    }}
                    onPageChange={(p) => setCmsPage(p)}
                    onPageSizeChange={(sz) => {
                      setCmsPageSize(sz);
                      setCmsPage(1);
                    }}
                  />
                )}
              </div>
            )}

            {/* TAB 2: CMS PAGES & POLICIES */}
            {tab === "pages" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    className="search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="بحث بعنوان الصفحة، الرابط (slug)، أو المحتوى..."
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                  />
                  <select
                    className="search-input"
                    style={{ minWidth: "160px" }}
                    value={pageTypeFilter}
                    onChange={(e) => setPageTypeFilter(e.target.value)}
                  >
                    <option value="">كل التصنيفات</option>
                    <option value="LEGAL">قانوني وسياسات</option>
                    <option value="ABOUT">عن المنصة</option>
                    <option value="PARTNER">شروط الشركاء والمناديب</option>
                    <option value="GUIDE">دليل استخدام</option>
                    <option value="CUSTOM">صفحة مخصصة</option>
                  </select>
                  <button className="btn btn-ghost" onClick={() => void handleSeedDefaultPages()}>
                    <Sparkles size={15} /> توليد السياسات الافتراضية
                  </button>
                  <button className="btn btn-yellow" onClick={openCreatePage}>
                    <Plus size={15} /> صفحة جديدة
                  </button>
                </div>

                {filteredPages.length === 0 ? (
                  <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
                    لا توجد صفحات مسجلة. اضغط على "توليد السياسات الافتراضية" لإنشاء صفحات الخصوصية والشروط والمناديب والمتاجر بضغطة واحدة.
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: "14px" }}>
                    {filteredPages
                      .slice((cmsPage - 1) * cmsPageSize, cmsPage * cmsPageSize)
                      .map((p) => (
                      <article key={p.id} className="pnl-statement-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                          <div>
                            <strong>{p.title_ar}</strong>
                            <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }} dir="ltr">
                              /{p.slug} • v{p.version ?? 1}
                            </div>
                          </div>
                          <span className={`status-badge ${p.is_published ? "badge-green" : "badge-slate"}`}>
                            {p.is_published ? "منشور" : "مسودة"}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          {p.page_type_ar && <span className="status-badge badge-blue">{p.page_type_ar}</span>}
                          {p.show_in_app_menu && <span className="status-badge badge-slate">في قائمة التطبيق</span>}
                          {p.show_in_footer && <span className="status-badge badge-slate">في تذييل الموقع</span>}
                        </div>
                        <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>
                          {p.body_ar.slice(0, 145)}
                          {p.body_ar.length > 145 ? "..." : ""}
                        </p>
                        <div style={{ display: "flex", gap: "6px", marginTop: "auto", paddingTop: "8px", borderTop: "1px solid var(--border-subtle)" }}>
                          <button
                            className="btn btn-yellow"
                            style={{ flex: 1, padding: "5px 10px", fontSize: "12.5px" }}
                            onClick={() => openEditPage(p)}
                          >
                            <Edit3 size={13} /> تحرير
                          </button>
                          <button
                            className="icon-action-btn"
                            title="معاينة"
                            onClick={() => setPreviewPage(p)}
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            className="icon-action-btn danger"
                            title="حذف"
                            onClick={() => void handleDeletePage(p)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {filteredPages.length > 0 && (
                  <PaginationBar
                    pagination={{
                      count: filteredPages.length,
                      total_items: filteredPages.length,
                      page: cmsPage,
                      page_size: cmsPageSize,
                      total_pages: Math.max(1, Math.ceil(filteredPages.length / cmsPageSize)),
                      next: null,
                      previous: null,
                    }}
                    onPageChange={(p) => setCmsPage(p)}
                    onPageSizeChange={(sz) => {
                      setCmsPageSize(sz);
                      setCmsPage(1);
                    }}
                  />
                )}
              </div>
            )}

            {/* TAB 2B: COUPONS (UNIFIED CMS API) */}
            {tab === "coupons" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newCouponCode.trim()) return;
                    const now = new Date();
                    const end = new Date(now.getTime() + 90 * 86400 * 1000);
                    try {
                      await api.createCoupon({
                        code: newCouponCode.trim().toUpperCase(),
                        discount_type: newCouponType,
                        discount_value: Number(newCouponValue) || 0,
                        min_order_iqd: Number(newCouponMinOrder) || 0,
                        starts_at: now.toISOString(),
                        ends_at: end.toISOString(),
                        is_active: true,
                      });
                      setNewCouponCode("");
                      showToast("success", "تمت إضافة الكوبون في CMS API.");
                      void loadAll(true);
                    } catch (err) {
                      showToast("error", err instanceof Error ? err.message : "تعذر إنشاء الكوبون.");
                    }
                  }}
                  style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}
                >
                  <input className="search-input" style={{ maxWidth: "160px" }} placeholder="كود الخصم (JEEBLI20)" value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} />
                  <select className="search-input" style={{ maxWidth: "140px" }} value={newCouponType} onChange={(e) => setNewCouponType(e.target.value as "PERCENT" | "FIXED")}>
                    <option value="PERCENT">نسبة مئوية (%)</option>
                    <option value="FIXED">مبلغ ثابت (د.ع)</option>
                  </select>
                  <input type="number" className="search-input" style={{ maxWidth: "120px" }} placeholder="قيمة الخصم" value={newCouponValue} onChange={(e) => setNewCouponValue(e.target.value)} />
                  <input type="number" className="search-input" style={{ maxWidth: "140px" }} placeholder="أدنى طلب د.ع" value={newCouponMinOrder} onChange={(e) => setNewCouponMinOrder(e.target.value)} />
                  <button type="submit" className="btn btn-yellow">إضافة كوبون</button>
                </form>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr><th>الكود</th><th>النوع</th><th>القيمة</th><th>أدنى طلب</th><th>الحالة</th><th>إجراءات</th></tr>
                    </thead>
                    <tbody>
                      {coupons.length === 0 ? (
                        <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)" }}>لا توجد كوبونات مسجلة.</td></tr>
                      ) : (
                        coupons.map((cpn) => (
                          <tr key={cpn.id}>
                            <td><code><strong>{cpn.code}</strong></code></td>
                            <td>{cpn.discount_type === "PERCENT" ? "نسبة %" : "مبلغ ثابت"}</td>
                            <td>{cpn.discount_type === "PERCENT" ? `${cpn.discount_value}%` : `${Number(cpn.discount_value).toLocaleString()} د.ع`}</td>
                            <td>{Number(cpn.min_order_iqd).toLocaleString()} د.ع</td>
                            <td><span className={`status-badge ${cpn.is_active ? "badge-green" : "badge-red"}`}>{cpn.is_active ? "فعال" : "معطل"}</span></td>
                            <td style={{ display: "flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "4px 8px", fontSize: "12px" }}
                                onClick={async () => {
                                  try {
                                    await api.updateCoupon(cpn.id, { is_active: !cpn.is_active });
                                    showToast("success", "تم تحديث حالة الكوبون.");
                                    void loadAll(true);
                                  } catch (err) {
                                    showToast("error", err instanceof Error ? err.message : "تعذر التحديث.");
                                  }
                                }}
                              >
                                {cpn.is_active ? "تعطيل" : "تفعيل"}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: "4px 8px", fontSize: "12px" }}
                                onClick={async () => {
                                  if (!window.confirm(`حذف الكوبون «${cpn.code}»؟`)) return;
                                  try {
                                    await api.deleteCoupon(cpn.id);
                                    showToast("success", "تم حذف الكوبون.");
                                    void loadAll(true);
                                  } catch (err) {
                                    showToast("error", err instanceof Error ? err.message : "تعذر الحذف.");
                                  }
                                }}
                              >
                                حذف
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: FAQS */}
            {tab === "faqs" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    className="search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="بحث في الأسئلة والأجوبة..."
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                  />
                  <select
                    className="search-input"
                    style={{ minWidth: "150px" }}
                    value={faqAudienceFilter}
                    onChange={(e) => setFaqAudienceFilter(e.target.value)}
                  >
                    <option value="">كل الفئات</option>
                    <option value="ALL">الجميع</option>
                    <option value="CUSTOMER">العملاء</option>
                    <option value="RIDER">المندوبون</option>
                    <option value="MERCHANT">المتاجر</option>
                  </select>
                  <button className="btn btn-yellow" onClick={openCreateFaq}>
                    <Plus size={15} /> إضافة سؤال شائع
                  </button>
                </div>

                {filteredFaqs.length === 0 ? (
                  <div style={{ padding: "24px", textAlign: "center", color: "var(--text-secondary)" }}>
                    لا توجد أسئلة شائعة مطابقة للبحث.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {filteredFaqs.map((f) => (
                      <div key={f.id} className="inbox-alert-card">
                        <div style={{ flex: 1, minWidth: "240px" }}>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "5px" }}>
                            <span className="status-badge badge-blue">{f.category_ar}</span>
                            <span className="status-badge badge-amber">
                              {f.target_audience_ar || "الجميع"}
                            </span>
                            <span className={`status-badge ${f.is_published ? "badge-green" : "badge-slate"}`}>
                              {f.is_published ? "منشور" : "مخفي"}
                            </span>
                          </div>
                          <strong style={{ fontSize: "14.5px" }}>{f.question_ar}</strong>
                          <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
                            {f.answer_ar}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            className="btn btn-ghost"
                            style={{ padding: "4px 9px", fontSize: "12px" }}
                            onClick={() =>
                              void api
                                .updateFaq(f.id, { is_published: !f.is_published })
                                .then(() => loadAll(true))
                            }
                          >
                            {f.is_published ? "إخفاء" : "نشر"}
                          </button>
                          <button className="icon-action-btn" title="تعديل" onClick={() => openEditFaq(f)}>
                            <Edit3 size={14} />
                          </button>
                          <button
                            className="icon-action-btn danger"
                            title="حذف"
                            onClick={() => void api.deleteFaq(f.id).then(() => loadAll(true))}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: ANNOUNCEMENT BAR, MAINTENANCE & ONBOARDING SLIDES */}
            {tab === "onboarding" && config && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div className="reports-pnl-grid">
                  {/* Announcement & Maintenance */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Megaphone size={17} color="#FFC700" />
                      <span>الشريط الإعلاني الحي ووضع الصيانة</span>
                    </h3>

                    <div className={`cms-announcement-preview ${config.announcement.tone}`}>
                      <span>
                        {config.announcement.message_ar || "معاينة نص الشريط الإعلاني داخل التطبيق..."}
                      </span>
                      {config.announcement.action_label_ar && (
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            background: "rgba(0, 0, 0, 0.2)",
                            fontSize: "12px",
                          }}
                        >
                          {config.announcement.action_label_ar}
                        </span>
                      )}
                    </div>

                    <div className="form-grid-2">
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                        <input
                          type="checkbox"
                          checked={config.announcement.enabled}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, enabled: e.target.checked },
                            })
                          }
                        />
                        تفعيل الشريط الإعلاني في التطبيقات
                      </label>
                      <div className="form-field">
                        <label className="form-label">نمط الظهور</label>
                        <select
                          className="form-control"
                          value={config.announcement.tone}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: {
                                ...config.announcement,
                                tone: e.target.value as CmsAppConfigRecord["announcement"]["tone"],
                              },
                            })
                          }
                        >
                          <option value="PROMO">عرض ترويجي (ذهبي)</option>
                          <option value="INFO">تنبيه معلوماتي (أزرق)</option>
                          <option value="WARNING">تحذير مهم (برتقالي)</option>
                          <option value="DANGER">عاجل / طارئ (أحمر)</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-field">
                      <label className="form-label">نص الإعلان (بالعربية)</label>
                      <input
                        className="form-control"
                        placeholder="مثال: توصيل مجاني في بغداد اليوم باستخدام كود FREE24"
                        value={config.announcement.message_ar}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            announcement: { ...config.announcement, message_ar: e.target.value },
                          })
                        }
                      />
                    </div>

                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">نص زر الإجراء (اختياري)</label>
                        <input
                          className="form-control"
                          placeholder="اطلب الآن"
                          value={config.announcement.action_label_ar}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, action_label_ar: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">الرابط / الشاشة</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          placeholder="/offers"
                          value={config.announcement.action_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, action_url: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>

                    <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#F87171", fontWeight: 700 }}>
                        <input
                          type="checkbox"
                          checked={config.announcement.maintenance_mode}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, maintenance_mode: e.target.checked },
                            })
                          }
                        />
                        تفعيل وضع الصيانة المؤقت للتطبيقات
                      </label>
                      <input
                        className="form-control"
                        value={config.announcement.maintenance_message_ar}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            announcement: { ...config.announcement, maintenance_message_ar: e.target.value },
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Onboarding Slides */}
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Smartphone size={17} color="#38BDF8" />
                      <span>شاشات الترحيب الأولى (Onboarding)</span>
                    </h3>

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "260px", overflowY: "auto" }}>
                      {config.onboarding_slides.map((sl) => (
                        <div key={sl.id} className="cms-mobile-preview-card">
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <span className="status-badge badge-amber">{sl.target_app}</span>
                              {sl.badge_ar && <span className="status-badge badge-green">{sl.badge_ar}</span>}
                            </div>
                            <button
                              type="button"
                              className="icon-action-btn danger"
                              onClick={() =>
                                setConfig({
                                  ...config,
                                  onboarding_slides: config.onboarding_slides.filter((x) => x.id !== sl.id),
                                })
                              }
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <strong>{sl.title_ar}</strong>
                          <div style={{ fontSize: "12.5px", opacity: 0.85 }}>{sl.subtitle_ar}</div>
                        </div>
                      ))}
                    </div>

                    <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div className="form-grid-2">
                        <select
                          className="form-control"
                          value={newSlide.target_app}
                          onChange={(e) =>
                            setNewSlide((s) => ({
                              ...s,
                              target_app: e.target.value as CmsOnboardingSlide["target_app"],
                            }))
                          }
                        >
                          <option value="CUSTOMER">تطبيق العميل</option>
                          <option value="RIDER">تطبيق المندوب</option>
                          <option value="MERCHANT">تطبيق المتجر</option>
                        </select>
                        <input
                          className="form-control"
                          placeholder="شارة قصيرة (مثال: الأسرع بالعراق)"
                          value={newSlide.badge_ar}
                          onChange={(e) => setNewSlide((s) => ({ ...s, badge_ar: e.target.value }))}
                        />
                      </div>
                      <input
                        className="form-control"
                        placeholder="عنوان الشاشة الترحيبية..."
                        value={newSlide.title_ar}
                        onChange={(e) => setNewSlide((s) => ({ ...s, title_ar: e.target.value }))}
                      />
                      <input
                        className="form-control"
                        placeholder="الوصف التوضيحي..."
                        value={newSlide.subtitle_ar}
                        onChange={(e) => setNewSlide((s) => ({ ...s, subtitle_ar: e.target.value }))}
                      />
                      <button type="button" className="btn btn-ghost" onClick={handleAddSlide}>
                        <Plus size={14} /> إضافة شاشة ترحيب
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button className="btn btn-yellow" disabled={savingConfig} onClick={() => void handleSaveConfig()}>
                    {savingConfig ? "جارٍ الحفظ..." : "حفظ الشريط الإعلاني وشاشات الترحيب"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 5: BRANDING & APP STORE LINKS */}
            {tab === "branding" && config && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div className="reports-pnl-grid">
                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Globe size={17} color="#FFC700" />
                      <span>الهوية والشعار والتواصل الاجتماعي</span>
                    </h3>
                    <div className="form-field">
                      <label className="form-label">الشعار اللفظي للمنصة (عربي)</label>
                      <input
                        className="form-control"
                        value={config.brand_links.app_tagline_ar}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            brand_links: { ...config.brand_links, app_tagline_ar: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">الشعار اللفظي (إنجليزي)</label>
                      <input
                        className="form-control"
                        dir="ltr"
                        value={config.brand_links.app_tagline_en}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            brand_links: { ...config.brand_links, app_tagline_en: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">رابط الموقع الرسمي</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          placeholder="https://jeebli.iq"
                          value={config.brand_links.website_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, website_url: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">رابط إنستغرام</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.instagram_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, instagram_url: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">رابط فيسبوك</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.facebook_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, facebook_url: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">رابط تيك توك</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.tiktok_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, tiktok_url: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pnl-statement-card">
                    <h3 className="panel-title">
                      <Smartphone size={17} color="#34D399" />
                      <span>روابط المتاجر والتحديث الإجباري للإصدارات</span>
                    </h3>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">Google Play (العميل)</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.android_customer_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, android_customer_url: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">App Store (العميل)</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.ios_customer_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, ios_customer_url: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">Google Play (المندوب)</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.android_rider_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, android_rider_url: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">App Store (المندوب)</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.ios_rider_url}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, ios_rider_url: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <label className="form-label">أدنى إصدار Android</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.min_app_version_android}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, min_app_version_android: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">أدنى إصدار iOS</label>
                        <input
                          className="form-control"
                          dir="ltr"
                          value={config.brand_links.min_app_version_ios}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              brand_links: { ...config.brand_links, min_app_version_ios: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                      <input
                        type="checkbox"
                        checked={config.brand_links.force_update_enabled}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            brand_links: { ...config.brand_links, force_update_enabled: e.target.checked },
                          })
                        }
                      />
                      فرض التحديث الإجباري للنسخ الأقدم من الحد الأدنى
                    </label>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button className="btn btn-yellow" disabled={savingConfig} onClick={() => void handleSaveConfig()}>
                    {savingConfig ? "جارٍ الحفظ..." : "حفظ إعدادات الهوية والروابط"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ==================== MODAL: BANNER CREATE / EDIT ==================== */}
      {bannerModalOpen && (
        <div className="modal-backdrop" onClick={() => setBannerModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {editingBanner ? "تعديل البنر الإعلاني" : "إضافة بنر إعلاني جديد"}
              </h3>
              <button className="icon-action-btn" onClick={() => setBannerModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveBanner} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                {bannerPreviewUrl && (
                  <div className="cms-banner-media" style={{ borderRadius: "12px", height: "130px" }}>
                    <img src={bannerPreviewUrl} alt="معاينة" />
                  </div>
                )}

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">عنوان البنر (عربي) *</label>
                    <input
                      required
                      className="form-control"
                      value={bannerForm.title_ar}
                      onChange={(e) => setBannerForm((f) => ({ ...f, title_ar: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">العنوان (إنجليزي)</label>
                    <input
                      className="form-control"
                      dir="ltr"
                      value={bannerForm.title_en}
                      onChange={(e) => setBannerForm((f) => ({ ...f, title_en: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">نص فرعي / تفاصيل العرض</label>
                  <input
                    className="form-control"
                    value={bannerForm.subtitle_ar}
                    onChange={(e) => setBannerForm((f) => ({ ...f, subtitle_ar: e.target.value }))}
                  />
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">رفع صورة البنر (JPG/PNG)</label>
                    <label className="btn btn-ghost" style={{ justifyContent: "flex-start" }}>
                      <Upload size={14} /> {bannerImageFile ? bannerImageFile.name : "اختر صورة من جهازك..."}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          setBannerImageFile(file);
                          if (file) {
                            setBannerPreviewUrl(URL.createObjectURL(file));
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="form-field">
                    <label className="form-label">أو رابط صورة خارجي URL</label>
                    <input
                      className="form-control"
                      dir="ltr"
                      placeholder="https://..."
                      value={bannerForm.banner_url}
                      onChange={(e) => {
                        setBannerForm((f) => ({ ...f, banner_url: e.target.value }));
                        if (!bannerImageFile) setBannerPreviewUrl(e.target.value);
                      }}
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">مكان الظهور</label>
                    <select
                      className="form-control"
                      value={bannerForm.placement}
                      onChange={(e) =>
                        setBannerForm((f) => ({
                          ...f,
                          placement: e.target.value as PromotionBannerRecord["placement"],
                        }))
                      }
                    >
                      <option value="HOME_SLIDER">السلايدر الرئيسي</option>
                      <option value="STORES_TOP">أعلى صفحة المتاجر</option>
                      <option value="POPUP_MODAL">نافذة منبثقة</option>
                      <option value="CHECKOUT_PROMO">صفحة السلة والدفع</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">الجمهور المستهدف</label>
                    <select
                      className="form-control"
                      value={bannerForm.target_audience}
                      onChange={(e) =>
                        setBannerForm((f) => ({
                          ...f,
                          target_audience: e.target.value as PromotionBannerRecord["target_audience"],
                        }))
                      }
                    >
                      <option value="ALL">الجميع</option>
                      <option value="CUSTOMER">العملاء</option>
                      <option value="RIDER">المندوبون</option>
                      <option value="MERCHANT">المتاجر</option>
                    </select>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">إجراء عند النقر</label>
                    <select
                      className="form-control"
                      value={bannerForm.action_type}
                      onChange={(e) =>
                        setBannerForm((f) => ({
                          ...f,
                          action_type: e.target.value as PromotionBannerRecord["action_type"],
                        }))
                      }
                    >
                      <option value="NONE">عرض فقط</option>
                      <option value="STORE">فتح متجر محدد</option>
                      <option value="COUPON">تطبيق كوبون خصم</option>
                      <option value="SCREEN">شاشة داخل التطبيق</option>
                      <option value="EXTERNAL_URL">رابط خارجي</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">ربط بمتجر (اختياري)</label>
                    <select
                      className="form-control"
                      value={bannerForm.store}
                      onChange={(e) => setBannerForm((f) => ({ ...f, store: e.target.value }))}
                    >
                      <option value="">عام لكل المنصة</option>
                      {(overview?.stores ?? []).map((st) => (
                        <option key={st.id} value={st.id}>{st.name_ar}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {bannerForm.action_type === "COUPON" ? (
                  <div className="form-field">
                    <label className="form-label">اختر الكوبون</label>
                    <select
                      className="form-control"
                      value={bannerForm.action_value}
                      onChange={(e) => setBannerForm((f) => ({ ...f, action_value: e.target.value }))}
                    >
                      <option value="">اختر كود الكوبون...</option>
                      {(overview?.coupons ?? []).map((c) => (
                        <option key={c.id} value={c.code}>{c.code}</option>
                      ))}
                    </select>
                  </div>
                ) : bannerForm.action_type !== "NONE" ? (
                  <div className="form-field">
                    <label className="form-label">قيمة الرابط / الشاشة</label>
                    <input
                      className="form-control"
                      dir="ltr"
                      value={bannerForm.action_value}
                      onChange={(e) => setBannerForm((f) => ({ ...f, action_value: e.target.value }))}
                    />
                  </div>
                ) : null}

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">بداية العرض *</label>
                    <input
                      type="datetime-local"
                      required
                      className="form-control"
                      value={bannerForm.starts_at}
                      onChange={(e) => setBannerForm((f) => ({ ...f, starts_at: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">نهاية العرض *</label>
                    <input
                      type="datetime-local"
                      required
                      className="form-control"
                      value={bannerForm.ends_at}
                      onChange={(e) => setBannerForm((f) => ({ ...f, ends_at: e.target.value }))}
                    />
                  </div>
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input
                    type="checkbox"
                    checked={bannerForm.is_active}
                    onChange={(e) => setBannerForm((f) => ({ ...f, is_active: e.target.checked }))}
                  />
                  تفعيل البنر
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setBannerModalOpen(false)}>إلغاء</button>
                <button type="submit" className="btn btn-yellow" disabled={savingBanner}>
                  {savingBanner ? "جارٍ الحفظ..." : "حفظ البنر"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PAGE CREATE / EDIT ==================== */}
      {pageModalOpen && (
        <div className="modal-backdrop" onClick={() => setPageModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "600px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {editingPage ? `تحرير: ${editingPage.title_ar}` : "إنشاء صفحة محتوى جديدة"}
              </h3>
              <button className="icon-action-btn" onClick={() => setPageModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSavePage} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">معرف الرابط (Slug) *</label>
                    <input
                      required
                      disabled={Boolean(editingPage)}
                      dir="ltr"
                      className="form-control"
                      placeholder="privacy-policy"
                      value={pageForm.slug}
                      onChange={(e) => setPageForm((f) => ({ ...f, slug: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">تصنيف الصفحة</label>
                    <select
                      className="form-control"
                      value={pageForm.page_type}
                      onChange={(e) =>
                        setPageForm((f) => ({
                          ...f,
                          page_type: e.target.value as NonNullable<CMSPageRecord["page_type"]>,
                        }))
                      }
                    >
                      <option value="LEGAL">قانوني وسياسات</option>
                      <option value="ABOUT">عن المنصة</option>
                      <option value="PARTNER">شروط الشركاء والمناديب</option>
                      <option value="GUIDE">دليل استخدام</option>
                      <option value="CUSTOM">صفحة مخصصة</option>
                    </select>
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">العنوان (عربي) *</label>
                    <input
                      required
                      className="form-control"
                      value={pageForm.title_ar}
                      onChange={(e) => setPageForm((f) => ({ ...f, title_ar: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">العنوان (إنجليزي)</label>
                    <input
                      className="form-control"
                      dir="ltr"
                      value={pageForm.title_en}
                      onChange={(e) => setPageForm((f) => ({ ...f, title_en: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">المحتوى (عربي) *</label>
                  <textarea
                    required
                    rows={5}
                    className="form-control"
                    value={pageForm.body_ar}
                    onChange={(e) => setPageForm((f) => ({ ...f, body_ar: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">المحتوى (إنجليزي - اختياري)</label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    className="form-control"
                    value={pageForm.body_en}
                    onChange={(e) => setPageForm((f) => ({ ...f, body_en: e.target.value }))}
                  />
                </div>
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "13px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <input
                      type="checkbox"
                      checked={pageForm.is_published}
                      onChange={(e) => setPageForm((f) => ({ ...f, is_published: e.target.checked }))}
                    />
                    نشر الصفحة للعامة
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <input
                      type="checkbox"
                      checked={pageForm.show_in_app_menu}
                      onChange={(e) => setPageForm((f) => ({ ...f, show_in_app_menu: e.target.checked }))}
                    />
                    إظهار في قائمة التطبيق
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <input
                      type="checkbox"
                      checked={pageForm.show_in_footer}
                      onChange={(e) => setPageForm((f) => ({ ...f, show_in_footer: e.target.checked }))}
                    />
                    إظهار في تذييل الموقع
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setPageModalOpen(false)}>إلغاء</button>
                <button type="submit" className="btn btn-yellow" disabled={savingPage}>
                  {savingPage ? "جارٍ الحفظ..." : "حفظ الصفحة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PAGE PREVIEW ==================== */}
      {previewPage && (
        <div className="modal-backdrop" onClick={() => setPreviewPage(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>{previewPage.title_ar}</h3>
              <button className="icon-action-btn" onClick={() => setPreviewPage(null)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ lineHeight: 1.8, whiteSpace: "pre-wrap" }}>
              {previewPage.body_ar}
            </div>
            <div className="modal-footer">
              <button className="btn btn-yellow" onClick={() => setPreviewPage(null)}>إغلاق المعاينة</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: FAQ ==================== */}
      {faqModalOpen && (
        <div className="modal-backdrop" onClick={() => setFaqModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "500px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                {editingFaq ? "تعديل السؤال الشائع" : "إضافة سؤال شائع"}
              </h3>
              <button className="icon-action-btn" onClick={() => setFaqModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveFaq} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div className="modal-body">
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">التصنيف</label>
                    <input
                      className="form-control"
                      value={faqForm.category_ar}
                      onChange={(e) => setFaqForm((f) => ({ ...f, category_ar: e.target.value }))}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">الفئة المستهدفة</label>
                    <select
                      className="form-control"
                      value={faqForm.target_audience}
                      onChange={(e) =>
                        setFaqForm((f) => ({
                          ...f,
                          target_audience: e.target.value as NonNullable<FAQRecord["target_audience"]>,
                        }))
                      }
                    >
                      <option value="ALL">الجميع</option>
                      <option value="CUSTOMER">العملاء</option>
                      <option value="RIDER">المندوبون</option>
                      <option value="MERCHANT">المتاجر</option>
                    </select>
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">السؤال *</label>
                  <input
                    required
                    className="form-control"
                    value={faqForm.question_ar}
                    onChange={(e) => setFaqForm((f) => ({ ...f, question_ar: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">الإجابة *</label>
                  <textarea
                    required
                    rows={4}
                    className="form-control"
                    value={faqForm.answer_ar}
                    onChange={(e) => setFaqForm((f) => ({ ...f, answer_ar: e.target.value }))}
                  />
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input
                    type="checkbox"
                    checked={faqForm.is_published}
                    onChange={(e) => setFaqForm((f) => ({ ...f, is_published: e.target.checked }))}
                  />
                  نشر السؤال للعامة
                </label>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setFaqModalOpen(false)}>إلغاء</button>
                <button type="submit" className="btn btn-yellow">حفظ السؤال</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PUBLIC BUNDLE PREVIEW ==================== */}
      {bundleModalOpen && (
        <div className="modal-backdrop" onClick={() => setBundleModalOpen(false)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "660px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800 }}>
                حزمة المحتوى الموحدة لتطبيقات جيبلي (/api/v1/support/public/content-bundle/)
              </h3>
              <button className="icon-action-btn" onClick={() => setBundleModalOpen(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <pre
                dir="ltr"
                style={{
                  margin: 0,
                  padding: "12px",
                  borderRadius: "10px",
                  background: "var(--bg-canvas)",
                  fontSize: "12px",
                  overflow: "auto",
                  maxHeight: "400px",
                }}
              >
                {bundleJson}
              </pre>
            </div>
            <div className="modal-footer">
              <button className="btn btn-yellow" onClick={() => setBundleModalOpen(false)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
