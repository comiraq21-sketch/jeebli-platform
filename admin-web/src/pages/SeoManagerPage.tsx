import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Globe,
  History,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

import { api } from "../api/client";
import type {
  PageSeoMeta,
  PublicSitePageRecord,
  SeoAdminBundle,
  SeoAuditReport,
  SeoConfig,
  SeoNotFoundLogRecord,
  SeoRedirectRecord,
} from "../types/landing";

type SeoTab = "general" | "pages" | "audit" | "robots_sitemap" | "verification" | "redirects" | "versions";

const SEO_AUDIT_ACTION_LABELS: Record<string, string> = {
  SEO_DRAFT_SAVED: "حفظ مسودة إعدادات السيو",
  SEO_PUBLISHED: "نشر إعدادات السيو",
  SEO_ROLLBACK: "استرجاع نسخة سيو سابقة",
  SEO_SITEMAP_REGENERATED: "إعادة توليد Sitemap",
  SEO_REDIRECT_CREATED: "إضافة تحويل رابط",
  SEO_REDIRECT_UPDATED: "تحديث تحويل رابط",
  SEO_REDIRECT_DELETED: "حذف تحويل رابط",
  SEO_404_RESOLVED: "معالجة رابط مكسور 404 بتحويل 301",
  PUBLIC_PAGE_CREATED: "إنشاء صفحة عامة جديدة",
  PUBLIC_PAGE_UPDATED: "تحديث صفحة عامة",
  PUBLIC_PAGE_PUBLISHED: "نشر صفحة عامة",
  PUBLIC_PAGE_ROLLBACK: "استرجاع نسخة صفحة عامة",
  PUBLIC_PAGE_DELETED: "حذف صفحة عامة",
};

function isRobotsBlockingRoot(txt: string): boolean {
  const lines = (txt || "").split(/\r?\n/).map((l) => l.trim());
  let wildcard = false;
  for (const ln of lines) {
    const low = ln.toLowerCase();
    if (low.startsWith("user-agent:")) {
      wildcard = low.split(":")[1]?.trim() === "*";
    } else if (wildcard && low.startsWith("disallow:")) {
      const rule = ln.split(":")[1]?.trim();
      if (rule === "/" || rule === "/*") return true;
    }
  }
  return false;
}

export function SeoManagerPage() {
  const [bundle, setBundle] = useState<SeoAdminBundle | null>(null);
  const [draft, setDraft] = useState<SeoConfig | null>(null);
  const [audit, setAudit] = useState<SeoAuditReport | null>(null);
  const [redirects, setRedirects] = useState<SeoRedirectRecord[]>([]);
  const [logs404, setLogs404] = useState<SeoNotFoundLogRecord[]>([]);
  const [tab, setTab] = useState<SeoTab>("general");
  const [selectedPageKey, setSelectedPageKey] = useState<string>("home");
  const [editingPageSeo, setEditingPageSeo] = useState<PageSeoMeta & { slug?: string }>({
    title: "",
    description: "",
    canonical: "",
    og_image_url: "",
    og_image_alt: "",
    index: true,
    follow: true,
    schema_json: "",
  });
  const [publishNote, setPublishNote] = useState("");
  const [confirmHomeNoindex, setConfirmHomeNoindex] = useState(false);
  const [confirmDangerRobots, setConfirmDangerRobots] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Redirect form
  const [newSrc, setNewSrc] = useState("");
  const [newTgt, setNewTgt] = useState("/");
  const [newCode, setNewCode] = useState<301 | 302>(301);
  const [newNote, setNewNote] = useState("");
  const [resolveTargets, setResolveTargets] = useState<Record<string, string>>({});

  function showToast(type: "ok" | "err", text: string) {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 5000);
  }

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    try {
      const [cfgRes, redRes, nfRes] = await Promise.all([
        api.getSeoAdminConfig(),
        api.getSeoRedirects(),
        api.getSeoNotFoundLogs(false),
      ]);
      setBundle(cfgRes);
      setDraft(structuredClone(cfgRes.draft));
      setAudit(cfgRes.audit);
      setRedirects(redRes.items);
      setLogs404(nfRes.items);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "تعذر تحميل إعدادات السيو والأرشفة.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  // Sync selected page SEO editor when switching pages
  useEffect(() => {
    if (!draft || !bundle) return;
    if (selectedPageKey === "home") {
      setEditingPageSeo({ ...draft.home_seo, slug: "" });
    } else if (selectedPageKey === "contact") {
      setEditingPageSeo({ ...draft.contact_seo, slug: "contact" });
    } else {
      const pg = bundle.pages.find((p) => p.id === selectedPageKey);
      if (pg) {
        setEditingPageSeo({ ...pg.seo, slug: pg.slug });
      }
    }
  }, [selectedPageKey, draft, bundle]);

  function updateDraft(mutator: (d: SeoConfig) => void) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      mutator(next);
      return next;
    });
  }

  const allPageTitlesAndDescs = useMemo(() => {
    if (!draft || !bundle) return [] as Array<{ key: string; label: string; title: string; description: string }>;
    return [
      { key: "home", label: "الصفحة الرئيسية", title: draft.home_seo.title, description: draft.home_seo.description },
      { key: "contact", label: "تواصل معنا", title: draft.contact_seo.title, description: draft.contact_seo.description },
      ...bundle.pages.map((p) => ({
        key: p.id,
        label: p.name,
        title: p.seo.title,
        description: p.seo.description,
      })),
    ];
  }, [draft, bundle]);

  const duplicateTitleWith = useMemo(() => {
    const t = (editingPageSeo.title || "").trim().toLowerCase();
    if (!t) return null;
    const hit = allPageTitlesAndDescs.find((x) => x.key !== selectedPageKey && x.title.trim().toLowerCase() === t);
    return hit ? hit.label : null;
  }, [editingPageSeo.title, allPageTitlesAndDescs, selectedPageKey]);

  const duplicateDescWith = useMemo(() => {
    const d = (editingPageSeo.description || "").trim().toLowerCase();
    if (!d) return null;
    const hit = allPageTitlesAndDescs.find((x) => x.key !== selectedPageKey && x.description.trim().toLowerCase() === d);
    return hit ? hit.label : null;
  }, [editingPageSeo.description, allPageTitlesAndDescs, selectedPageKey]);

  async function handleSaveSeoDraft() {
    if (!draft) return;
    if (!draft.home_seo.index && !confirmHomeNoindex) {
      showToast("err", "تحذير: تفعيل noindex على الصفحة الرئيسية يتطلب التأكيد الصريح من المربع أدناه.");
      return;
    }
    if (isRobotsBlockingRoot(draft.robots_txt) && !confirmDangerRobots) {
      showToast("err", "تحذير: قاعدة Disallow: / في robots.txt تمنع أرشفة الموقع بالكامل. يرجى التأكيد الصريح أولاً.");
      return;
    }
    setBusy(true);
    try {
      await api.saveSeoAdminDraft(draft, {
        confirm_home_noindex: confirmHomeNoindex,
        confirm_dangerous_robots: confirmDangerRobots,
      });
      showToast("ok", "تم حفظ مسودة إعدادات السيو بنجاح.");
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل حفظ المسودة.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishSeo() {
    if (!draft) return;
    if (!draft.home_seo.index && !confirmHomeNoindex) {
      showToast("err", "يرجى التأكيد الصريح قبل نشر noindex على الصفحة الرئيسية.");
      return;
    }
    if (isRobotsBlockingRoot(draft.robots_txt) && !confirmDangerRobots) {
      showToast("err", "يرجى التأكيد الصريح قبل نشر robots.txt يحظر الجذر /.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.publishSeoAdmin(draft, publishNote, {
        confirm_home_noindex: confirmHomeNoindex,
        confirm_dangerous_robots: confirmDangerRobots,
      });
      setPublishNote("");
      showToast("ok", `تم نشر إعدادات السيو والأرشفة (الإصدار #${res.version_number}) وتحديث الكاش فوراً.`);
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل نشر إعدادات السيو.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRollbackSeo(versionId?: string) {
    if (!window.confirm("هل تريد استرجاع نسخة السيو السابقة وتفعيلها فوراً؟")) return;
    setBusy(true);
    try {
      const res = await api.rollbackSeoAdmin(versionId);
      showToast("ok", `تم استرجاع إعدادات السيو من الإصدار #${res.restored_from_version}.`);
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل الاسترجاع.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSelectedPageSeo() {
    if (!draft || !bundle) return;
    setBusy(true);
    try {
      if (selectedPageKey === "home" || selectedPageKey === "contact") {
        const nextDraft = structuredClone(draft);
        const { slug: _ignore, ...metaOnly } = editingPageSeo;
        if (selectedPageKey === "home") {
          if (!metaOnly.index && !confirmHomeNoindex) {
            showToast("err", "يرجى تأكيد تفعيل noindex على الصفحة الرئيسية أولاً.");
            setBusy(false);
            return;
          }
          nextDraft.home_seo = metaOnly;
        } else {
          nextDraft.contact_seo = metaOnly;
        }
        setDraft(nextDraft);
        await api.publishSeoAdmin(nextDraft, `تحديث سيو ${selectedPageKey === "home" ? "الصفحة الرئيسية" : "صفحة تواصل معنا"}`, {
          confirm_home_noindex: confirmHomeNoindex,
          confirm_dangerous_robots: confirmDangerRobots,
        });
        showToast("ok", "تم حفظ ونشر إعدادات سيو الصفحة بنجاح.");
      } else {
        const res = await api.updatePublicPageAdmin(selectedPageKey, {
          seo_only: true,
          slug: editingPageSeo.slug,
          seo_title: editingPageSeo.title,
          seo_description: editingPageSeo.description,
          seo_canonical: editingPageSeo.canonical,
          seo_og_image_url: editingPageSeo.og_image_url,
          seo_og_image_alt: editingPageSeo.og_image_alt,
          seo_index: editingPageSeo.index,
          seo_follow: editingPageSeo.follow,
          seo_schema_json: editingPageSeo.schema_json,
        });
        const redirNote = res.auto_redirect_created ? ` (تم إنشاء تحويل 301 تلقائي من ${res.auto_redirect_created})` : "";
        showToast("ok", `تم حفظ إعدادات سيو الصفحة بنجاح.${redirNote}`);
      }
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل حفظ سيو الصفحة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRunAudit() {
    setBusy(true);
    try {
      const res = await api.runSeoAudit();
      setAudit(res);
      showToast("ok", `تم تحديث فحص السيو الداخلي — النتيجة الحالية: ${res.score}/100`);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "تعذر تنفيذ الفحص.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateSitemap() {
    setBusy(true);
    try {
      const res = await api.regenerateSeoSitemap();
      showToast("ok", `تمت إعادة توليد Sitemap بنجاح (${res.count} صفحات مفهرسة).`);
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل إعادة توليد Sitemap.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("ok", `تم نسخ ${label} بنجاح.`);
    } catch {
      showToast("err", "تعذر النسخ التلقائي.");
    }
  }

  async function handleUploadImage(key: string, file: File | undefined, onDone: (url: string) => void) {
    if (!file) return;
    setUploadingKey(key);
    try {
      const res = await api.uploadAdminLandingMedia(file);
      onDone(res.url);
      showToast("ok", "تم رفع الصورة وضغطها بصيغة WebP بنجاح.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل رفع الصورة.");
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleCreateRedirect() {
    if (!newSrc.trim() || !newTgt.trim()) {
      showToast("err", "أدخل الرابط القديم والرابط الجديد.");
      return;
    }
    setBusy(true);
    try {
      await api.createSeoRedirect({
        source_path: newSrc.trim(),
        target_url: newTgt.trim(),
        status_code: newCode,
        note: newNote.trim(),
      });
      setNewSrc("");
      setNewTgt("/");
      setNewNote("");
      showToast("ok", "تمت إضافة قاعدة التحويل بنجاح.");
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل إضافة التحويل.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRedirect(r: SeoRedirectRecord) {
    setBusy(true);
    try {
      await api.updateSeoRedirect(r.id, { is_active: !r.is_active });
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "تعذر تحديث التحويل.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRedirect(id: string) {
    if (!window.confirm("حذف قاعدة التحويل هذه؟")) return;
    setBusy(true);
    try {
      await api.deleteSeoRedirect(id);
      showToast("ok", "تم حذف قاعدة التحويل.");
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "فشل الحذف.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve404(log: SeoNotFoundLogRecord, action: "redirect" | "ignore") {
    setBusy(true);
    try {
      const target = resolveTargets[log.id] || "/";
      await api.resolveSeoNotFoundLog(log.id, { action, target_url: target });
      showToast("ok", action === "redirect" ? `تم تحويل ${log.path} إلى ${target} (301 دائم).` : "تم تجاهل الرابط.");
      await loadAll(true);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "تعذر معالجة الرابط.");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !draft || !bundle) {
    return (
      <div className="panel-card" style={{ padding: "36px", textAlign: "center" }}>
        جارٍ تحميل لوحة إدارة السيو والأرشفة...
      </div>
    );
  }

  const base = draft.site_url.replace(/\/$/, "");
  const previewPath =
    selectedPageKey === "home"
      ? "/"
      : selectedPageKey === "contact"
        ? "/contact"
        : `/${editingPageSeo.slug || ""}`;
  const previewUrl = `${base}${previewPath}`;
  const previewTitle = editingPageSeo.title || draft.default_title;
  const previewDesc = editingPageSeo.description || draft.default_description;
  const previewOgImg = editingPageSeo.og_image_url || draft.default_og_image_url || "/jeebli-og-1200x630.png";
  const selectedPageRecord: PublicSitePageRecord | undefined = bundle.pages.find((p) => p.id === selectedPageKey);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && <div className={`toast-banner ${toast.type === "err" ? "error" : ""}`}>{toast.text}</div>}

      {/* Top KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">درجة فحص السيو الداخلي</div>
          <div className="kpi-value" style={{ color: (audit?.score ?? 0) >= 85 ? "#16a34a" : (audit?.score ?? 0) >= 60 ? "#d97706" : "#dc2626" }}>
            {audit?.score ?? 0} / 100
          </div>
          <div className="kpi-meta">{audit?.critical_count ?? 0} حرج • {audit?.warning_count ?? 0} تحذير</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">صفحات Sitemap المفهرسة</div>
          <div className="kpi-value">{bundle.sitemap.count}</div>
          <div className="kpi-meta">عامة منشورة وIndex فقط</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">التحويلات النشطة (301/302)</div>
          <div className="kpi-value">{bundle.redirects_count}</div>
          <div className="kpi-meta">مع حماية ضد الحلقات</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">أخطاء الزحف (404) المفتوحة</div>
          <div className="kpi-value" style={{ color: bundle.unresolved_404_count > 0 ? "#d97706" : undefined }}>
            {bundle.unresolved_404_count}
          </div>
          <div className="kpi-meta">قابلة للتحويل بضغطة واحدة</div>
        </div>
      </div>

      {/* Main Header & Tabs Panel */}
      <section className="panel-card" style={{ padding: "20px" }}>
        <div className="panel-header" style={{ marginBottom: "14px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title" style={{ fontSize: "20px" }}>
              <Search size={20} color="#FFC700" />
              <span>إدارة السيو والأرشفة (SEO & Indexing)</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              تحكم كامل بأرشفة محركات البحث، العناوين والأوصاف، Open Graph، البيانات المنظمة JSON-LD، robots.txt، Sitemap، التحويلات 301، وأخطاء 404.
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <a href={bundle.sitemap.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ textDecoration: "none" }}>
              <ExternalLink size={14} />
              <span>Sitemap XML</span>
            </a>
            <a href={bundle.sitemap.robots_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ textDecoration: "none" }}>
              <FileCode2 size={14} />
              <span>robots.txt</span>
            </a>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void loadAll()}>
              <RefreshCw size={14} />
              <span>تحديث</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSaveSeoDraft()}>
              <Save size={14} />
              <span>حفظ مسودة</span>
            </button>
            <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handlePublishSeo()}>
              <Send size={14} />
              <span>{busy ? "جارٍ النشر..." : "نشر إعدادات السيو"}</span>
            </button>
          </div>
        </div>

        {/* Publish Note + Quick Rollback */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            borderRadius: "12px",
            background: "var(--bg-subtle, rgba(148,163,184,0.08))",
            border: "1px solid var(--border-color)",
            marginBottom: "14px",
          }}
        >
          <div style={{ flex: "1 1 260px", display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
              ملاحظة الإصدار:
            </span>
            <input
              className="input-field"
              placeholder="مثال: تحديث النطاق إلى jeebli.iq أو إضافة رمز تحقق Google..."
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
            />
          </div>
          {bundle.versions.length >= 2 && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleRollbackSeo()}>
              <RotateCcw size={14} />
              <span>الرجوع لآخر نسخة سيو</span>
            </button>
          )}
        </div>

        {/* Native Drawer Tabs */}
        <div className="drawer-tabs">
          {(
            [
              { id: "general", label: "الإعدادات العامة والمنظمة" },
              { id: "pages", label: "سيو الصفحات والمعاينة الحية" },
              { id: "audit", label: `فحص السيو الداخلي (${audit?.score ?? 0}%)` },
              { id: "robots_sitemap", label: "robots.txt و Sitemap" },
              { id: "verification", label: "التحقق والتتبع (GSC / Analytics)" },
              { id: "redirects", label: `التحويلات وأخطاء 404 (${bundle.unresolved_404_count})` },
              { id: "versions", label: `النسخ وسجل التدقيق (${bundle.versions.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`drawer-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ==================== TAB 1: General & Organization ==================== */}
        {tab === "general" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>
                  <Globe size={17} color="#FFC700" />
                  <span>النطاق والإعدادات العامة للسيو (جاهز للانتقال الفوري إلى jeebli.iq)</span>
                </h3>
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label">الرابط الرسمي للموقع (Site URL — يحدّث Canonical وSitemap وrobots وOG تلقائياً)</label>
                  <input
                    className="input-field"
                    dir="ltr"
                    placeholder="https://jeebli.duckdns.org أو https://jeebli.iq"
                    value={draft.site_url}
                    onChange={(e) => updateDraft((d) => { d.site_url = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">اسم الموقع (عربي / إنجليزي)</label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input className="input-field" value={draft.site_name_ar} onChange={(e) => updateDraft((d) => { d.site_name_ar = e.target.value; })} />
                    <input className="input-field" dir="ltr" value={draft.site_name_en} onChange={(e) => updateDraft((d) => { d.site_name_en = e.target.value; })} />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">العنوان الافتراضي (Default Title)</label>
                  <input className="input-field" value={draft.default_title} onChange={(e) => updateDraft((d) => { d.default_title = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">الكلمات المفتاحية الأساسية</label>
                  <input className="input-field" value={draft.primary_keywords} onChange={(e) => updateDraft((d) => { d.primary_keywords = e.target.value; })} />
                </div>
              </div>

              <div className="form-field" style={{ marginTop: "12px" }}>
                <label className="form-label">الوصف الافتراضي (Default Meta Description)</label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={draft.default_description}
                  onChange={(e) => updateDraft((d) => { d.default_description = e.target.value; })}
                />
              </div>

              <div className="form-grid-2" style={{ marginTop: "12px" }}>
                <div className="form-field">
                  <label className="form-label">صورة المشاركة الافتراضية (Open Graph 1200×630)</label>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input
                      className="input-field"
                      dir="ltr"
                      value={draft.default_og_image_url}
                      onChange={(e) => updateDraft((d) => { d.default_og_image_url = e.target.value; })}
                    />
                    <label className="btn btn-ghost" style={{ cursor: "pointer", margin: 0, whiteSpace: "nowrap" }}>
                      <Upload size={14} />
                      <span>{uploadingKey === "default_og" ? "رفع..." : "رفع صورة"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: "none" }}
                        onChange={(e) =>
                          void handleUploadImage("default_og", e.target.files?.[0], (url) =>
                            updateDraft((d) => { d.default_og_image_url = url; })
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">النص البديل (Alt) لصورة المشاركة</label>
                  <input
                    className="input-field"
                    value={draft.default_og_image_alt}
                    onChange={(e) => updateDraft((d) => { d.default_og_image_alt = e.target.value; })}
                  />
                </div>
              </div>
            </div>

            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>بيانات المنظمة (Organization & LocalBusiness JSON-LD — بيانات حقيقية فقط)</h3>
              </div>
              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label">الاسم الرسمي للمنظمة</label>
                  <input className="input-field" value={draft.organization.legal_name} onChange={(e) => updateDraft((d) => { d.organization.legal_name = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">رابط شعار المنظمة (Organization Logo)</label>
                  <input className="input-field" dir="ltr" value={draft.organization.logo_url} onChange={(e) => updateDraft((d) => { d.organization.logo_url = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">هاتف المنظمة الحقيقي (اختياري)</label>
                  <input className="input-field" dir="ltr" value={draft.organization.phone} onChange={(e) => updateDraft((d) => { d.organization.phone = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">بريد المنظمة الحقيقي (اختياري)</label>
                  <input className="input-field" dir="ltr" value={draft.organization.email} onChange={(e) => updateDraft((d) => { d.organization.email = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">العنوان الحقيقي (الشارع / المنطقة)</label>
                  <input className="input-field" value={draft.organization.street_address} onChange={(e) => updateDraft((d) => { d.organization.street_address = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">المدينة / المحافظة</label>
                  <input className="input-field" placeholder="مثال: بغداد" value={draft.organization.address_locality} onChange={(e) => updateDraft((d) => { d.organization.address_locality = e.target.value; })} />
                </div>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "12px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={draft.organization.enable_local_business}
                  onChange={(e) => updateDraft((d) => { d.organization.enable_local_business = e.target.checked; })}
                />
                <span>إصدار بيانات LocalBusiness المنظمة (تُضاف فقط عند إدخال العنوان والمدينة والهاتف الحقيقيين بالكامل)</span>
              </label>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: Per-Page SEO & Live Google/Social Preview ==================== */}
        {tab === "pages" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 0.34fr) 1fr", gap: "18px", marginTop: "18px" }}>
            {/* Page Picker */}
            <div className="panel-card" style={{ padding: "14px", margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
              <strong style={{ fontSize: "14px", marginBottom: "4px" }}>اختر الصفحة لتعديل السيو</strong>
              {[
                { key: "home", name: "الصفحة الرئيسية", path: "/", indexed: draft.home_seo.index },
                { key: "contact", name: "تواصل معنا", path: "/contact", indexed: draft.contact_seo.index },
                ...bundle.pages.map((p) => ({
                  key: p.id,
                  name: p.name,
                  path: `/${p.slug}`,
                  indexed: p.status === "PUBLISHED" && p.is_visible && p.seo.index,
                })),
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedPageKey(item.key)}
                  style={{
                    textAlign: "right",
                    padding: "10px 12px",
                    borderRadius: "12px",
                    border: selectedPageKey === item.key ? "1.5px solid #FFC700" : "1px solid var(--border-color)",
                    background: selectedPageKey === item.key ? "rgba(255,199,0,0.12)" : "transparent",
                    cursor: "pointer",
                    color: "inherit",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                    <strong style={{ fontSize: "13.5px" }}>{item.name}</strong>
                    <span className={item.indexed ? "badge-green" : "badge-slate"} style={{ padding: "2px 7px", borderRadius: "999px", fontSize: "10.5px" }}>
                      {item.indexed ? "Index" : "Noindex"}
                    </span>
                  </div>
                  <div dir="ltr" style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                    {item.path}
                  </div>
                </button>
              ))}
            </div>

            {/* Editor + Live Google & Share Previews */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
                <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                  <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
                    تحرير سيو: {selectedPageKey === "home" ? "الصفحة الرئيسية" : selectedPageKey === "contact" ? "تواصل معنا" : selectedPageRecord?.name}
                  </h4>
                  <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleSaveSelectedPageSeo()}>
                    <Save size={14} />
                    <span>حفظ ونشر سيو الصفحة</span>
                  </button>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">
                      عنوان السيو (Title) —{" "}
                      <span
                        style={{
                          color:
                            editingPageSeo.title.length === 0 || editingPageSeo.title.length > 65 || duplicateTitleWith
                              ? "#dc2626"
                              : editingPageSeo.title.length < 25
                                ? "#d97706"
                                : "#16a34a",
                        }}
                      >
                        {editingPageSeo.title.length} / 60 حرف
                      </span>
                    </label>
                    <input
                      className="input-field"
                      value={editingPageSeo.title}
                      onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, title: e.target.value }))}
                    />
                    {duplicateTitleWith && (
                      <span style={{ fontSize: "12px", color: "#dc2626", fontWeight: 700 }}>
                        تنبيه: العنوان مكرر مع صفحة «{duplicateTitleWith}»!
                      </span>
                    )}
                  </div>

                  {selectedPageKey !== "home" && selectedPageKey !== "contact" && (
                    <div className="form-field">
                      <label className="form-label">رابط الصفحة (Slug)</label>
                      <input
                        className="input-field"
                        dir="ltr"
                        value={editingPageSeo.slug || ""}
                        onChange={(e) =>
                          setEditingPageSeo((prev) => ({
                            ...prev,
                            slug: e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
                          }))
                        }
                      />
                    </div>
                  )}

                  <div className="form-field">
                    <label className="form-label">الرابط الأساسي (Canonical URL)</label>
                    <input
                      className="input-field"
                      dir="ltr"
                      placeholder={previewUrl}
                      value={editingPageSeo.canonical}
                      onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, canonical: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-field" style={{ marginTop: "12px" }}>
                  <label className="form-label">
                    الوصف التعريفي (Meta Description) —{" "}
                    <span
                      style={{
                        color:
                          editingPageSeo.description.length === 0 || editingPageSeo.description.length > 165 || duplicateDescWith
                            ? "#dc2626"
                            : editingPageSeo.description.length < 70
                              ? "#d97706"
                              : "#16a34a",
                      }}
                    >
                      {editingPageSeo.description.length} / 160 حرف
                    </span>
                  </label>
                  <textarea
                    className="textarea-field"
                    rows={2}
                    value={editingPageSeo.description}
                    onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, description: e.target.value }))}
                  />
                  {duplicateDescWith && (
                    <span style={{ fontSize: "12px", color: "#dc2626", fontWeight: 700 }}>
                      تنبيه: الوصف مكرر مع صفحة «{duplicateDescWith}»!
                    </span>
                  )}
                </div>

                <div className="form-grid-2" style={{ marginTop: "12px" }}>
                  <div className="form-field">
                    <label className="form-label">صورة المشاركة (OG Image 1200×630)</label>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <input
                        className="input-field"
                        dir="ltr"
                        value={editingPageSeo.og_image_url}
                        onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, og_image_url: e.target.value }))}
                      />
                      <label className="btn btn-ghost" style={{ cursor: "pointer", margin: 0, whiteSpace: "nowrap" }}>
                        <Upload size={14} />
                        <span>{uploadingKey === "page_og" ? "رفع..." : "رفع"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          style={{ display: "none" }}
                          onChange={(e) =>
                            void handleUploadImage("page_og", e.target.files?.[0], (url) =>
                              setEditingPageSeo((prev) => ({ ...prev, og_image_url: url }))
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                  <div className="form-field">
                    <label className="form-label">النص البديل لصورة المشاركة (Alt)</label>
                    <input
                      className="input-field"
                      value={editingPageSeo.og_image_alt}
                      onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, og_image_alt: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", marginTop: "12px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={editingPageSeo.index}
                      onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, index: e.target.checked }))}
                    />
                    <span>Index (السماح بالفهرسة في Google)</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={editingPageSeo.follow}
                      onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, follow: e.target.checked }))}
                    />
                    <span>Follow (تتبع الروابط)</span>
                  </label>
                </div>

                {selectedPageKey === "home" && !editingPageSeo.index && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "12px 14px",
                      borderRadius: "12px",
                      background: "rgba(220, 38, 38, 0.10)",
                      border: "1px solid rgba(220, 38, 38, 0.35)",
                    }}
                  >
                    <div style={{ fontWeight: 900, color: "#dc2626", fontSize: "13.5px", marginBottom: "6px" }}>
                      تحذير خطير: تفعيل noindex على الصفحة الرئيسية سيزيلها من نتائج محرك البحث Google!
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={confirmHomeNoindex}
                        onChange={(e) => setConfirmHomeNoindex(e.target.checked)}
                      />
                      <span>أؤكد بصراحة رغبتي في منع أرشفة الصفحة الرئيسية مؤقتاً</span>
                    </label>
                  </div>
                )}

                <div className="form-field" style={{ marginTop: "12px" }}>
                  <label className="form-label">بيانات منظمة إضافية خاصة بالصفحة (Custom JSON-LD — اختياري)</label>
                  <textarea
                    className="textarea-field"
                    dir="ltr"
                    rows={3}
                    placeholder='{"@context":"https://schema.org","@type":"AboutPage"}'
                    value={editingPageSeo.schema_json}
                    onChange={(e) => setEditingPageSeo((prev) => ({ ...prev, schema_json: e.target.value }))}
                  />
                </div>
              </div>

              {/* Live Google SERP & Social Share Previews */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
                {/* Google Search Preview */}
                <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 900, color: "var(--text-secondary)", marginBottom: "10px" }}>
                    معاينة النتيجة في بحث Google
                  </div>
                  <div style={{ background: "#ffffff", color: "#202124", padding: "16px", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                      <img src="/jeebli-logo.png" alt="JEEBLI" style={{ width: "22px", height: "22px", objectFit: "contain", borderRadius: "50%", background: "#0A2351", padding: "2px" }} />
                      <div>
                        <div style={{ fontSize: "13px", fontWeight: 700, color: "#202124" }}>{draft.site_name_ar} | {draft.site_name_en}</div>
                        <div dir="ltr" style={{ fontSize: "11.5px", color: "#4d5156" }}>{previewUrl}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: "18px", color: "#1a0dab", fontWeight: 700, lineHeight: 1.35, marginBottom: "4px" }}>
                      {previewTitle.slice(0, 65)}
                    </div>
                    <div style={{ fontSize: "13px", color: "#4d5156", lineHeight: 1.55 }}>
                      {previewDesc.slice(0, 165)}
                    </div>
                  </div>
                </div>

                {/* Facebook / WhatsApp / X Social Share Preview */}
                <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 900, color: "var(--text-secondary)", marginBottom: "10px" }}>
                    معاينة المشاركة في فيسبوك وواتساب وX (1200×630)
                  </div>
                  <div style={{ background: "#ffffff", color: "#0f172a", borderRadius: "14px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                    <div style={{ width: "100%", aspectRatio: "1200 / 630", background: "#0A2351", overflow: "hidden" }}>
                      <img
                        src={previewOgImg}
                        alt={editingPageSeo.og_image_alt || previewTitle}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    </div>
                    <div style={{ padding: "12px 14px", background: "#f8fafc" }}>
                      <div dir="ltr" style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase" }}>
                        {base.replace(/^https?:\/\//, "")}
                      </div>
                      <div style={{ fontSize: "14.5px", fontWeight: 900, color: "#0A2351", marginTop: "3px" }}>
                        {previewTitle}
                      </div>
                      <div style={{ fontSize: "12.5px", color: "#475569", marginTop: "3px", lineHeight: 1.5 }}>
                        {previewDesc.slice(0, 125)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: Internal SEO Audit ==================== */}
        {tab === "audit" && audit && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <strong style={{ fontSize: "16px" }}>تقرير فحص السيو الداخلي الشامل</strong>
                <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  تم فحص {audit.pages_audited} صفحات عامة منشورة • آخر فحص: {new Date(audit.audited_at).toLocaleString("ar-IQ")}
                </div>
              </div>
              <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleRunAudit()}>
                <Sparkles size={15} />
                <span>إعادة الفحص الآن</span>
              </button>
            </div>

            {audit.passed.length > 0 && (
              <div className="panel-card" style={{ padding: "16px", margin: 0, borderColor: "rgba(22,163,74,0.35)" }}>
                <strong style={{ color: "#16a34a", display: "block", marginBottom: "8px" }}>نقاط القوة المحققة</strong>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {audit.passed.map((p, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px" }}>
                      <CheckCircle2 size={16} color="#16a34a" />
                      <span>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audit.issues.length === 0 ? (
              <div className="panel-card" style={{ padding: "24px", textAlign: "center", color: "#16a34a", fontWeight: 800 }}>
                ممتاز! لم يتم العثور على أي أخطاء أو تنبيهات سيو حالياً.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {audit.issues.map((iss, idx) => (
                  <div
                    key={idx}
                    className="panel-card"
                    style={{
                      padding: "14px 16px",
                      margin: 0,
                      borderRight: `4px solid ${iss.severity === "critical" ? "#dc2626" : iss.severity === "warning" ? "#d97706" : "#2563eb"}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        {iss.severity === "critical" ? (
                          <ShieldAlert size={17} color="#dc2626" />
                        ) : iss.severity === "warning" ? (
                          <AlertTriangle size={17} color="#d97706" />
                        ) : (
                          <Info size={17} color="#2563eb" />
                        )}
                        <strong>{iss.page}</strong>
                      </div>
                      <span
                        className={iss.severity === "critical" ? "badge-red" : iss.severity === "warning" ? "badge-amber" : "badge-blue"}
                        style={{ padding: "2px 9px", borderRadius: "999px", fontSize: "11px" }}
                      >
                        {iss.severity === "critical" ? "حرج" : iss.severity === "warning" ? "تحذير" : "معلومة"}
                      </span>
                    </div>
                    <div style={{ fontSize: "13.5px", marginTop: "6px", fontWeight: 700 }}>{iss.message}</div>
                    <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      الحل المقترح: {iss.fix_hint}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: robots.txt & Sitemap ==================== */}
        {tab === "robots_sitemap" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>إدارة ملف robots.txt بأمان</h4>
                <button type="button" className="btn btn-ghost" onClick={() => void handleCopyText(bundle.sitemap.robots_url, "رابط robots.txt")}>
                  <Copy size={14} />
                  <span>نسخ الرابط</span>
                </button>
              </div>
              <textarea
                className="textarea-field"
                dir="ltr"
                rows={11}
                style={{ fontFamily: "monospace", fontSize: "13px" }}
                value={draft.robots_txt}
                onChange={(e) => updateDraft((d) => { d.robots_txt = e.target.value; })}
              />
              {isRobotsBlockingRoot(draft.robots_txt) && (
                <div style={{ marginTop: "10px", padding: "12px", borderRadius: "10px", background: "rgba(220,38,38,0.10)", border: "1px solid rgba(220,38,38,0.35)" }}>
                  <div style={{ color: "#dc2626", fontWeight: 900, fontSize: "13px", marginBottom: "6px" }}>
                    تحذير: يحتوي الملف على Disallow: / الذي يمنع أرشفة كامل الموقع!
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 700, cursor: "pointer" }}>
                    <input type="checkbox" checked={confirmDangerRobots} onChange={(e) => setConfirmDangerRobots(e.target.checked)} />
                    <span>أؤكد بصراحة رغبتي في تطبيق هذا الحظر</span>
                  </label>
                </div>
              )}
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "8px" }}>
                ملاحظة: لوحة الإدارة (admin) وبوابة المطعم (portal) وAPI محجوبة تلقائياً برأس X-Robots-Tag: noindex ولا تُفهرس أبداً.
              </div>
            </div>

            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>خريطة الموقع (Sitemap XML)</h4>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button type="button" className="btn btn-ghost" onClick={() => void handleCopyText(bundle.sitemap.url, "رابط Sitemap")}>
                    <Copy size={14} />
                    <span>نسخ الرابط لـ GSC/Bing</span>
                  </button>
                  <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleRegenerateSitemap()}>
                    <RefreshCw size={14} />
                    <span>إعادة توليد</span>
                  </button>
                </div>
              </div>

              <div dir="ltr" style={{ padding: "10px 12px", borderRadius: "10px", background: "var(--bg-subtle, rgba(148,163,184,0.08))", fontSize: "13px", fontWeight: 700, marginBottom: "12px" }}>
                {bundle.sitemap.url}
              </div>

              <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "10px" }}>
                الصفحات المدرجة حالياً ({bundle.sitemap.count} صفحات عامة منشورة فقط):
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "260px", overflowY: "auto" }}>
                {bundle.sitemap.entries.map((e) => (
                  <div
                    key={e.loc}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      fontSize: "12.5px",
                    }}
                  >
                    <div>
                      <strong>{e.label}</strong>
                      <div dir="ltr" style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{e.loc}</div>
                    </div>
                    <span className="badge-slate" style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                      {e.lastmod}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: Search Engine Verification & Optional Tracking ==================== */}
        {tab === "verification" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>رموز تحقق محركات البحث (بدون تعديل الكود)</h4>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="form-field">
                  <label className="form-label">Google Search Console (قيمة content فقط)</label>
                  <input className="input-field" dir="ltr" placeholder="xxxxxxxxxxxxxxxxxxxxxxxx" value={draft.verification.google} onChange={(e) => updateDraft((d) => { d.verification.google = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">Bing Webmaster Tools (msvalidate.01)</label>
                  <input className="input-field" dir="ltr" value={draft.verification.bing} onChange={(e) => updateDraft((d) => { d.verification.bing = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">Yandex Webmaster (اختياري)</label>
                  <input className="input-field" dir="ltr" value={draft.verification.yandex} onChange={(e) => updateDraft((d) => { d.verification.yandex = e.target.value; })} />
                </div>
              </div>
            </div>

            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>التحليلات والتتبع الاختياري (مع احترام موافقة الكوكيز)</h4>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="form-field">
                  <label className="form-label">Google Analytics 4 (GA4 Measurement ID)</label>
                  <input className="input-field" dir="ltr" placeholder="G-XXXXXXXXXX" value={draft.tracking.ga4_id} onChange={(e) => updateDraft((d) => { d.tracking.ga4_id = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">Google Tag Manager (GTM Container ID)</label>
                  <input className="input-field" dir="ltr" placeholder="GTM-XXXXXXX" value={draft.tracking.gtm_id} onChange={(e) => updateDraft((d) => { d.tracking.gtm_id = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">Meta Pixel ID (أرقام فقط)</label>
                  <input className="input-field" dir="ltr" placeholder="123456789012345" value={draft.tracking.meta_pixel_id} onChange={(e) => updateDraft((d) => { d.tracking.meta_pixel_id = e.target.value; })} />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={draft.tracking.require_cookie_consent}
                    onChange={(e) => updateDraft((d) => { d.tracking.require_cookie_consent = e.target.checked; })}
                  />
                  <span>احترام موافقة الكوكيز (لا يتم تحميل سكربتات التتبع إلا بعد موافقة الزائر)</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 6: Redirects (301/302) & 404 Broken Links ==================== */}
        {tab === "redirects" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
                  <ArrowRightLeft size={16} color="#FFC700" />
                  <span>إدارة التحويلات (301 / 302) مع منع الحلقات</span>
                </h4>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 120px 1fr auto", gap: "8px", alignItems: "end" }}>
                <div className="form-field">
                  <label className="form-label">الرابط القديم</label>
                  <input className="input-field" dir="ltr" placeholder="/old-page" value={newSrc} onChange={(e) => setNewSrc(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label">الرابط الجديد</label>
                  <input className="input-field" dir="ltr" placeholder="/new-page" value={newTgt} onChange={(e) => setNewTgt(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label">النوع</label>
                  <select className="input-field" value={newCode} onChange={(e) => setNewCode(Number(e.target.value) as 301 | 302)}>
                    <option value={301}>301 دائم</option>
                    <option value={302}>302 مؤقت</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">ملاحظة</label>
                  <input className="input-field" placeholder="سبب التحويل" value={newNote} onChange={(e) => setNewNote(e.target.value)} />
                </div>
                <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleCreateRedirect()}>
                  <Plus size={15} />
                  <span>إضافة</span>
                </button>
              </div>

              {redirects.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "14px" }}>لا توجد تحويلات مسجلة حالياً.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "14px" }}>
                  {redirects.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "1px solid var(--border-color)",
                      }}
                    >
                      <div>
                        <span className={r.status_code === 301 ? "badge-green" : "badge-blue"} style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px", marginLeft: "8px" }}>
                          {r.status_code}
                        </span>
                        <code dir="ltr">{r.source_path}</code> ← <code dir="ltr">{r.target_url}</code>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                          الاستخدام: {r.hit_count} مرة {r.last_used_at ? `• آخر استخدام: ${new Date(r.last_used_at).toLocaleString("ar-IQ")}` : ""} {r.note ? `• ${r.note}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button type="button" className="btn btn-ghost" onClick={() => void handleToggleRedirect(r)}>
                          {r.is_active ? "إيقاف" : "تفعيل"}
                        </button>
                        <button type="button" className="btn btn-danger" onClick={() => void handleDeleteRedirect(r.id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>سجل أخطاء الزحف والروابط المكسورة (404)</h4>
              </div>
              {logs404.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13px", margin: 0 }}>لا توجد أخطاء 404 مسجلة حالياً.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {logs404.map((l) => (
                    <div
                      key={l.id}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "1px solid var(--border-color)",
                      }}
                    >
                      <div>
                        <code dir="ltr" style={{ fontWeight: 800 }}>{l.path}</code>
                        <span className="badge-amber" style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px", marginRight: "8px" }}>
                          {l.hits} زيارة
                        </span>
                        {l.resolved_target_url && (
                          <span className="badge-green" style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px", marginRight: "6px" }}>
                            محوّل ← {l.resolved_target_url}
                          </span>
                        )}
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                          آخر رصد: {new Date(l.last_seen_at).toLocaleString("ar-IQ")}
                        </div>
                      </div>
                      {!l.resolved_target_url && (
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <input
                            className="input-field"
                            dir="ltr"
                            style={{ width: "180px" }}
                            placeholder="/"
                            value={resolveTargets[l.id] ?? "/"}
                            onChange={(e) => setResolveTargets((prev) => ({ ...prev, [l.id]: e.target.value }))}
                          />
                          <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleResolve404(l, "redirect")}>
                            تحويل 301
                          </button>
                          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleResolve404(l, "ignore")}>
                            تجاهل
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 7: Versions & Audit Log ==================== */}
        {tab === "versions" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
                  <History size={16} color="#FFC700" />
                  <span>نسخ إعدادات السيو المنشورة</span>
                </h4>
              </div>
              {bundle.versions.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13px" }}>لم تُنشر أي نسخة سيو مخصصة بعد.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {bundle.versions.map((v) => (
                    <div key={v.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--border-color)" }}>
                      <div>
                        <strong>الإصدار #{v.version_number}</strong>{" "}
                        <span className={v.status === "PUBLISHED" ? "badge-green" : "badge-slate"} style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                          {v.status === "PUBLISHED" ? "الحالي" : "مؤرشف"}
                        </span>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                          {v.note} • {v.created_by_name} • {new Date(v.created_at).toLocaleString("ar-IQ")}
                        </div>
                      </div>
                      {v.status !== "PUBLISHED" && (
                        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleRollbackSeo(v.id)}>
                          <RotateCcw size={14} />
                          <span>استرجاع</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel-card" style={{ padding: "18px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "15.5px" }}>سجل التدقيق لتعديلات السيو والصفحات</h4>
              </div>
              {bundle.audit_logs.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13px" }}>لا توجد سجلات بعد.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {bundle.audit_logs.map((a) => (
                    <div key={a.id} style={{ borderBottom: "1px solid var(--border-color)", paddingBottom: "8px", fontSize: "13px" }}>
                      <strong>{SEO_AUDIT_ACTION_LABELS[a.action] || a.action}</strong> — {a.actor_name}
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginTop: "2px" }}>
                        {new Date(a.created_at).toLocaleString("ar-IQ")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
