import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";

import { api } from "../api/client";
import { hasAnyPermission, hasPermission } from "../auth/permissions";
import type { AdminUser } from "../types/api";
import type {
  AdminLandingBundle,
  AdminMaintenanceBundle,
  FooterCustomLink,
  LandingConfig,
  LandingContactMessageRecord,
  PublicSitePageRecord,
} from "../types/landing";
import { MaintenanceManagerPanel } from "../components/MaintenanceManagerPanel";
import { PageEditorPanel } from "../components/PageEditorPanel";
import { LandingSitePage } from "./LandingSitePage";

type ManagerTab =
  | "content"
  | "contact_page"
  | "downloads"
  | "privacy"
  | "terms"
  | "pages"
  | "contact"
  | "versions"
  | "maintenance";

const SECTION_LABELS: Record<string, string> = {
  hero: "القسم الرئيسي",
  about: "عن المنصة",
  services: "خدماتنا",
  features: "مزايانا",
  how_it_works: "كيف يعمل جيبلي (3 خطوات)",
  stats: "الإحصائيات الحقيقية",
  faqs: "الأسئلة الشائعة",
  final_cta: "الدعوة الأخيرة لتحميل التطبيقات",
};

const ACTION_LABELS: Record<string, string> = {
  LANDING_DRAFT_SAVED: "حفظ مسودة الصفحة",
  LANDING_PUBLISHED: "نشر إصدار جديد للموقع",
  LANDING_ROLLBACK: "استرجاع نسخة سابقة",
  LANDING_MEDIA_UPLOADED: "رفع صورة جديدة",
  LANDING_MESSAGE_UPDATED: "تحديث حالة رسالة تواصل",
};

export function LandingManagerPage({ user }: { user?: AdminUser | null }) {
  const canManageMaintenance = hasPermission(user, "maintenance.manage");
  const canManagePages = hasAnyPermission(user, ["pages.manage", "cms.manage"]);
  const [bundle, setBundle] = useState<AdminLandingBundle | null>(null);
  const [maintenanceState, setMaintenanceState] = useState<AdminMaintenanceBundle | null>(null);
  const [draft, setDraft] = useState<LandingConfig | null>(null);
  const [publicPages, setPublicPages] = useState<PublicSitePageRecord[]>([]);
  const [pageSearch, setPageSearch] = useState("");
  const [creatingNewPage, setCreatingNewPage] = useState(false);
  const [editingCustomPageId, setEditingCustomPageId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LandingContactMessageRecord[]>([]);
  const [msgCounts, setMsgCounts] = useState({ total: 0, new: 0, read: 0, replied: 0 });
  const [msgFilter, setMsgFilter] = useState<string>("");
  const [tab, setTab] = useState<ManagerTab>("content");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [revealLandingContacts, setRevealLandingContacts] = useState(false);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }

  async function loadAll(filterStatus = msgFilter, silent = false) {
    if (!silent) setLoading(true);
    try {
      const [cfgRes, msgRes, pagesRes] = await Promise.all([
        api.getAdminLandingConfig(),
        api.getAdminLandingMessages(filterStatus || undefined),
        api.listPublicPagesAdmin(),
      ]);
      setBundle(cfgRes);
      setDraft(structuredClone(cfgRes.draft));
      setMessages(msgRes.items);
      setMsgCounts(msgRes.counts);
      setPublicPages(pagesRes.items);
      if (canManageMaintenance) {
        api.getAdminMaintenance().then(setMaintenanceState).catch(() => {});
      }
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحميل إعدادات إدارة الصفحة.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function handleDeleteCustomPage(page: PublicSitePageRecord) {
    if (!canManagePages) return;
    if (!window.confirm(`هل أنت متأكد من حذف الصفحة «${page.name}» (/${page.slug}) نهائياً؟`)) return;
    setBusy(true);
    try {
      await api.deletePublicPageAdmin(page.id);
      if (editingCustomPageId === page.id) setEditingCustomPageId(null);
      showToast("success", `تم حذف الصفحة «${page.name}» بنجاح (سيُخفى أي رابط يشير إليها تلقائياً في الموقع).`);
      await loadAll(msgFilter, true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حذف الصفحة.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadAll("");
  }, []);

  function updateDraft(updater: (next: LandingConfig) => void) {
    setDraft((prev) => {
      if (!prev) return prev;
      const copy = structuredClone(prev);
      updater(copy);
      return copy;
    });
  }

  async function handleSaveDraft() {
    if (!draft) return;
    setBusy(true);
    try {
      const res = await api.saveAdminLandingDraft(draft);
      setDraft(structuredClone(res.draft));
      showToast("success", "تم حفظ المسودة بنجاح — يمكنك معاينتها قبل النشر.");
      await loadAll(msgFilter, true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "فشل حفظ المسودة.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!draft) return;
    setBusy(true);
    try {
      const res = await api.publishAdminLanding(draft, publishNote.trim());
      setPublishNote("");
      showToast("success", `تم نشر الإصدار #${res.version_number} بنجاح وظهرت التغييرات فوراً على الموقع.`);
      await loadAll(msgFilter, true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "فشل نشر التغييرات.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(versionId?: string) {
    setBusy(true);
    try {
      const res = await api.rollbackAdminLanding(versionId);
      showToast("success", `تم استرجاع النسخة #${res.restored_from_version} ونشرها كإصدار #${res.version_number}.`);
      await loadAll(msgFilter, true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر الرجوع للنسخة السابقة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImageUpload(
    key: string,
    file: File | null | undefined,
    onUrl: (url: string) => void
  ) {
    if (!file) return;
    setUploadingKey(key);
    try {
      const res = await api.uploadAdminLandingMedia(file);
      onUrl(res.url);
      showToast("success", "تم رفع الصورة وضغطها بنجاح (WebP) — احفظ المسودة أو انشر للتطبيق.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "فشل رفع الصورة.");
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleUpdateMessage(id: string, status: "NEW" | "READ" | "REPLIED", admin_note?: string) {
    try {
      await api.updateAdminLandingMessage(id, { status, admin_note });
      showToast("success", "تم تحديث حالة الرسالة بنجاح.");
      await loadAll(msgFilter, true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحديث حالة الرسالة.");
    }
  }

  function moveSection(index: number, dir: -1 | 1) {
    updateDraft((d) => {
      const arr = [...d.section_order];
      const nextIdx = index + dir;
      if (nextIdx < 0 || nextIdx >= arr.length) return;
      [arr[index], arr[nextIdx]] = [arr[nextIdx], arr[index]];
      d.section_order = arr;
    });
  }

  if (previewOpen && draft) {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, overflowY: "auto", background: "#fff" }}>
        <LandingSitePage previewConfig={draft} onExitPreview={() => setPreviewOpen(false)} />
      </div>
    );
  }

  if (loading || !draft || !bundle) {
    return (
      <div className="panel-card" style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
        جارٍ تحميل استوديو إدارة الصفحة الرئيسية...
      </div>
    );
  }

  const enabledSectionsCount = draft.section_order.filter(
    (k) => draft.sections_visibility[k] !== false
  ).length;
  const activeDownloadLinksCount = (["customer_app", "rider_app"] as const).reduce((acc, appKey) => {
    const links = draft.download_modal[appKey].links;
    return (
      acc +
      (["google_play", "apk", "app_store"] as const).filter(
        (k) => links[k].enabled && links[k].url.trim()
      ).length
    );
  }, 0);
  const liveSiteUrl = draft.seo.canonical_url || "https://jeebli.duckdns.org";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && (
        <div className={`toast-banner ${toast.kind}`}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "3px 8px", fontSize: "12px" }}
            onClick={() => setToast(null)}
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Top 4 Executive KPI Cards matching the Admin Design System */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-gold">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">الإصدار المنشور حالياً</div>
              <div className="kpi-value">
                {bundle.published_version ? `#${bundle.published_version}` : "الافتراضي"}
              </div>
            </div>
            <Globe size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">النسخ المحفوظة: {bundle.versions.length}</span>
          </div>
        </div>

        <div className="kpi-card kpi-blue">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">أقسام الصفحة الرئيسية</div>
              <div className="kpi-value">
                {enabledSectionsCount} / {draft.section_order.length} مفعل
              </div>
            </div>
            <Layers size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">الأسئلة الشائعة: {draft.faqs.items.length}</span>
            <span className="kpi-pill">الإحصائيات: {draft.stats.items.length}</span>
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">روابط تحميل التطبيقات</div>
              <div className="kpi-value">
                {activeDownloadLinksCount > 0 ? `${activeDownloadLinksCount} رابط تحميل مفعّل` : "بانتظار روابط المتاجر"}
              </div>
            </div>
            <Smartphone size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">العميل: v{draft.download_modal.customer_app.version}</span>
            <span className="kpi-pill">المندوب: v{draft.download_modal.rider_app.version}</span>
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div className="kpi-top">
            <div>
              <div className="kpi-label">رسائل تواصل معنا</div>
              <div className="kpi-value">{msgCounts.new} رسالة جديدة</div>
            </div>
            <Mail size={22} />
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" }}>
            <span className="kpi-pill">الإجمالي: {msgCounts.total}</span>
            <span className="kpi-pill">تم الرد: {msgCounts.replied}</span>
          </div>
        </div>
      </section>

      {/* Main Studio Panel matching CmsPage / SettingsPage */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h2 className="panel-title">
              <Globe size={20} color="#FFC700" />
              <span>إدارة الصفحة الرئيسية وصفحة التواصل وتحميل التطبيقات</span>
            </h2>
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
              تحكم كامل بالموقع العام لمنصة جيبلي: الهوية، الأقسام، النصوص، الصور، نافذة التحميل وQR، ورسائل التواصل مع معاينة فورية ورجوع للنسخ السابقة.
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <a
              href={liveSiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
              style={{ textDecoration: "none" }}
            >
              <ExternalLink size={15} />
              <span>فتح الموقع</span>
            </a>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void loadAll(msgFilter)}>
              <RefreshCw size={15} />
              <span>تحديث</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setPreviewOpen(true)}>
              <Eye size={15} />
              <span>معاينة قبل النشر</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSaveDraft()}>
              <Save size={15} />
              <span>حفظ مسودة</span>
            </button>
            <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handlePublish()}>
              <Send size={15} />
              <span>{busy ? "جارٍ النشر..." : "نشر التغييرات"}</span>
            </button>
          </div>
        </div>

        {/* Publish Note + Rollback Compact Bar */}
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
          <div style={{ flex: "1 1 280px", display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
              ملاحظة الإصدار:
            </span>
            <input
              type="text"
              className="input-field"
              placeholder="مثال: تحديث روابط تحميل التطبيقات وإضافة بيانات التواصل..."
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
            />
          </div>
          {bundle.versions.length >= 2 && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleRollback()}>
              <RotateCcw size={14} />
              <span>الرجوع لآخر نسخة سابقة</span>
            </button>
          )}
        </div>

        {/* Native System Drawer Tabs */}
        <div className="drawer-tabs">
          {(
            [
              { id: "content", label: "الصفحة الرئيسية" },
              { id: "contact_page", label: `تواصل معنا (${msgCounts.new} رسائل)` },
              { id: "downloads", label: `نافذة تحميل التطبيقات (${activeDownloadLinksCount})` },
              { id: "privacy", label: "إعدادات صفحة سياسة الخصوصية" },
              { id: "terms", label: "إعدادات صفحة الشروط والأحكام" },
              { id: "pages", label: `إنشاء الصفحات (${publicPages.filter((p) => p.page_kind === "CUSTOM").length})` },
              { id: "contact", label: "التواصل والتذييل والواتساب" },
              { id: "versions", label: `النسخ وسجل التدقيق (${bundle.versions.length})` },
              ...(canManageMaintenance
                ? [
                    {
                      id: "maintenance" as const,
                      label: maintenanceState?.is_active
                        ? "وضع النظام قيد الصيانة (مفعّل)"
                        : "وضع النظام قيد الصيانة",
                    },
                  ]
                : []),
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

        {/* ==================== TAB 1: Brand, SEO, Sections & Content ==================== */}
        {tab === "content" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "18px" }}>
              {/* Card A: Brand Identity, Colors & Media */}
              <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
                <div className="panel-header" style={{ marginBottom: "16px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                  <h3 className="panel-title" style={{ fontSize: "16px" }}>
                    <ImageIcon size={17} color="#FFC700" />
                    <span>الهوية البصرية والألوان والصور</span>
                  </h3>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">اسم المنصة (عربي)</label>
                    <input
                      className="input-field"
                      value={draft.brand.name_ar}
                      onChange={(e) => updateDraft((d) => { d.brand.name_ar = e.target.value; })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">اسم المنصة (إنجليزي)</label>
                    <input
                      className="input-field"
                      dir="ltr"
                      value={draft.brand.name_en}
                      onChange={(e) => updateDraft((d) => { d.brand.name_en = e.target.value; })}
                    />
                  </div>
                </div>

                <div className="form-field" style={{ marginTop: "12px" }}>
                  <label className="form-label">الشعار النصي التعريفي</label>
                  <input
                    className="input-field"
                    value={draft.brand.tagline_ar}
                    onChange={(e) => updateDraft((d) => { d.brand.tagline_ar = e.target.value; })}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", marginTop: "14px" }}>
                  {(
                    [
                      { k: "primary_color", label: "اللون الأساسي" },
                      { k: "secondary_color", label: "اللون الثانوي" },
                      { k: "accent_color", label: "اللون الأصفر" },
                    ] as const
                  ).map((c) => (
                    <div key={c.k} className="form-field">
                      <label className="form-label">{c.label}</label>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "6px 10px",
                          borderRadius: "10px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-input, transparent)",
                        }}
                      >
                        <input
                          type="color"
                          value={draft.brand[c.k]}
                          onChange={(e) => updateDraft((d) => { d.brand[c.k] = e.target.value; })}
                          style={{ width: "30px", height: "28px", border: "none", background: "none", cursor: "pointer", padding: 0 }}
                        />
                        <code dir="ltr" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          {draft.brand[c.k].toUpperCase()}
                        </code>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "16px" }}>
                  {(
                    [
                      { key: "logo_url", label: "شعار المنصة (Logo)" },
                      { key: "rider_image_url", label: "صورة سائق التوصيل في القسم الرئيسي" },
                      { key: "og_image_url", label: "صورة المشاركة في الشبكات" },
                    ] as const
                  ).map((imgField) => (
                    <div
                      key={imgField.key}
                      style={{
                        border: "1px solid var(--border-color)",
                        borderRadius: "12px",
                        padding: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <label className="form-label" style={{ margin: 0 }}>{imgField.label}</label>
                      <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                        <img
                          src={draft.brand[imgField.key] || "/jeebli-logo.png"}
                          alt={imgField.label}
                          style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "10px",
                            objectFit: "contain",
                            background: "#061635",
                            padding: "4px",
                            flexShrink: 0,
                          }}
                        />
                        <input
                          className="input-field"
                          dir="ltr"
                          value={draft.brand[imgField.key]}
                          onChange={(e) => updateDraft((d) => { d.brand[imgField.key] = e.target.value; })}
                        />
                        <label className="btn btn-ghost" style={{ cursor: "pointer", whiteSpace: "nowrap", margin: 0 }}>
                          <Upload size={14} />
                          <span>{uploadingKey === imgField.key ? "رفع..." : "رفع صورة"}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            style={{ display: "none" }}
                            onChange={(e) =>
                              void handleImageUpload(imgField.key, e.target.files?.[0], (url) =>
                                updateDraft((d) => { d.brand[imgField.key] = url; })
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card B: Section Visibility & Order + SEO */}
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
                  <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                    <h3 className="panel-title" style={{ fontSize: "16px" }}>
                      <Layers size={17} color="#FFC700" />
                      <span>ترتيب وإظهار/إخفاء أقسام الصفحة</span>
                    </h3>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {draft.section_order.map((secKey, idx) => {
                      const visible = draft.sections_visibility[secKey] !== false;
                      return (
                        <div
                          key={secKey}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 14px",
                            borderRadius: "12px",
                            border: "1px solid var(--border-color)",
                            background: visible ? "transparent" : "rgba(148,163,184,0.06)",
                          }}
                        >
                          <label style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 700, cursor: "pointer", fontSize: "13.5px" }}>
                            <input
                              type="checkbox"
                              checked={visible}
                              onChange={(e) =>
                                updateDraft((d) => {
                                  d.sections_visibility[secKey] = e.target.checked;
                                })
                              }
                            />
                            <span>{SECTION_LABELS[secKey] || secKey}</span>
                            <span className={visible ? "badge-green" : "badge-slate"} style={{ fontSize: "11px", padding: "2px 8px", borderRadius: "999px" }}>
                              {visible ? "ظاهر" : "مخفي"}
                            </span>
                          </label>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "5px 8px" }}
                              disabled={idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              aria-label="تحريك لأعلى"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "5px 8px" }}
                              disabled={idx === draft.section_order.length - 1}
                              onClick={() => moveSection(idx, 1)}
                              aria-label="تحريك لأسفل"
                            >
                              <ArrowDown size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SEO Card */}
                <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
                  <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                    <h3 className="panel-title" style={{ fontSize: "16px" }}>
                      <Globe size={17} color="#FFC700" />
                      <span>إعدادات محركات البحث (SEO)</span>
                    </h3>
                  </div>

                  <div className="form-field">
                    <label className="form-label">عنوان الصفحة في المتصفح ومحركات البحث</label>
                    <input
                      className="input-field"
                      value={draft.seo.title}
                      onChange={(e) => updateDraft((d) => { d.seo.title = e.target.value; })}
                    />
                  </div>
                  <div className="form-field" style={{ marginTop: "12px" }}>
                    <label className="form-label">الوصف التعريفي (Meta Description)</label>
                    <textarea
                      className="textarea-field"
                      rows={3}
                      value={draft.seo.description}
                      onChange={(e) => updateDraft((d) => { d.seo.description = e.target.value; })}
                    />
                  </div>
                  <div className="form-field" style={{ marginTop: "12px" }}>
                    <label className="form-label">الرابط الرسمي (Canonical URL)</label>
                    <input
                      className="input-field"
                      dir="ltr"
                      value={draft.seo.canonical_url}
                      onChange={(e) => updateDraft((d) => { d.seo.canonical_url = e.target.value; })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Hero, About, Services, Features & Footer Texts */}
            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "16px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>نصوص القسم الرئيسي وعن المنصة والأقسام والتذييل</h3>
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label">نص زر التحميل العلوي</label>
                  <input
                    className="input-field"
                    value={draft.navbar.download_button_label}
                    onChange={(e) => updateDraft((d) => { d.navbar.download_button_label = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">الشارة العلوية للقسم الرئيسي</label>
                  <input
                    className="input-field"
                    value={draft.hero.badge}
                    onChange={(e) => updateDraft((d) => { d.hero.badge = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان القسم الرئيسي</label>
                  <input
                    className="input-field"
                    value={draft.hero.title}
                    onChange={(e) => updateDraft((d) => { d.hero.title = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان قسم «عن المنصة»</label>
                  <input
                    className="input-field"
                    value={draft.about.title}
                    onChange={(e) => updateDraft((d) => { d.about.title = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">الوصف التعريفي للقسم الرئيسي</label>
                  <textarea
                    className="textarea-field"
                    rows={3}
                    value={draft.hero.subtitle}
                    onChange={(e) => updateDraft((d) => { d.hero.subtitle = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">نص «عن المنصة»</label>
                  <textarea
                    className="textarea-field"
                    rows={3}
                    value={draft.about.body}
                    onChange={(e) => updateDraft((d) => { d.about.body = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان قسم الخدمات</label>
                  <input
                    className="input-field"
                    value={draft.services.title}
                    onChange={(e) => updateDraft((d) => { d.services.title = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان قسم المزايا</label>
                  <input
                    className="input-field"
                    value={draft.features.title}
                    onChange={(e) => updateDraft((d) => { d.features.title = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان الدعوة الأخيرة لتحميل التطبيقات</label>
                  <input
                    className="input-field"
                    value={draft.final_cta.title}
                    onChange={(e) => updateDraft((d) => { d.final_cta.title = e.target.value; })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">نص حقوق النشر في التذييل</label>
                  <input
                    className="input-field"
                    value={draft.footer.copyright}
                    onChange={(e) => updateDraft((d) => { d.footer.copyright = e.target.value; })}
                  />
                </div>
              </div>

              <div className="form-field" style={{ marginTop: "12px" }}>
                <label className="form-label">وصف التذييل</label>
                <textarea
                  className="textarea-field"
                  rows={2}
                  value={draft.footer.description}
                  onChange={(e) => updateDraft((d) => { d.footer.description = e.target.value; })}
                />
              </div>
            </div>

            {/* Stats & FAQs Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "18px" }}>
              <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
                <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                  <h3 className="panel-title" style={{ fontSize: "16px" }}>الإحصائيات الحقيقية</h3>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() =>
                      updateDraft((d) => {
                        d.stats.items.push({ value: "", label: "" });
                        d.sections_visibility.stats = true;
                      })
                    }
                  >
                    <Plus size={14} />
                    <span>إضافة رقم</span>
                  </button>
                </div>
                {draft.stats.items.length === 0 ? (
                  <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13px" }}>
                    لا توجد إحصائيات مضافة حالياً (يبقى القسم مخفياً بصدق حتى تضيف أرقاماً حقيقية).
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {draft.stats.items.map((st, idx) => (
                      <div key={idx} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <input
                          className="input-field"
                          placeholder="القيمة (مثلاً: 15+)"
                          value={st.value}
                          onChange={(e) => updateDraft((d) => { d.stats.items[idx].value = e.target.value; })}
                        />
                        <input
                          className="input-field"
                          placeholder="الوصف (مثلاً: مطعم شريك)"
                          value={st.label}
                          onChange={(e) => updateDraft((d) => { d.stats.items[idx].label = e.target.value; })}
                        />
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "8px 10px" }}
                          onClick={() => updateDraft((d) => { d.stats.items.splice(idx, 1); })}
                          aria-label="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
                <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                  <h3 className="panel-title" style={{ fontSize: "16px" }}>الأسئلة الشائعة</h3>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ padding: "6px 12px", fontSize: "12.5px" }}
                    onClick={() => updateDraft((d) => { d.faqs.items.push({ question: "", answer: "" }); })}
                  >
                    <Plus size={14} />
                    <span>إضافة سؤال</span>
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {draft.faqs.items.map((faq, idx) => (
                    <div
                      key={idx}
                      style={{
                        border: "1px solid var(--border-color)",
                        borderRadius: "12px",
                        padding: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <input
                        className="input-field"
                        placeholder="السؤال"
                        value={faq.question}
                        onChange={(e) => updateDraft((d) => { d.faqs.items[idx].question = e.target.value; })}
                      />
                      <textarea
                        className="textarea-field"
                        rows={2}
                        placeholder="الإجابة"
                        value={faq.answer}
                        onChange={(e) => updateDraft((d) => { d.faqs.items[idx].answer = e.target.value; })}
                      />
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          onClick={() => updateDraft((d) => { d.faqs.items.splice(idx, 1); })}
                        >
                          <Trash2 size={13} />
                          <span>حذف السؤال</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: Download Modal & App Links + QR ==================== */}
        {tab === "downloads" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div className="form-grid-2">
              <div className="form-field">
                <label className="form-label">عنوان النافذة المنبثقة</label>
                <input
                  className="input-field"
                  value={draft.download_modal.title}
                  onChange={(e) => updateDraft((d) => { d.download_modal.title = e.target.value; })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">النص التعريفي للنافذة</label>
                <input
                  className="input-field"
                  value={draft.download_modal.subtitle}
                  onChange={(e) => updateDraft((d) => { d.download_modal.subtitle = e.target.value; })}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "18px" }}>
              {(["customer_app", "rider_app"] as const).map((appKey) => {
                const app = draft.download_modal[appKey];
                return (
                  <div key={appKey} className="panel-card" style={{ padding: "20px", margin: 0 }}>
                    <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                      <h3 className="panel-title" style={{ fontSize: "16px" }}>
                        <Download size={17} color="#FFC700" />
                        <span>{appKey === "customer_app" ? "بطاقة تطبيق العميل" : "بطاقة تطبيق المندوب"}</span>
                      </h3>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      <div className="form-field">
                        <label className="form-label">اسم التطبيق</label>
                        <input
                          className="input-field"
                          value={app.name}
                          onChange={(e) => updateDraft((d) => { d.download_modal[appKey].name = e.target.value; })}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">وصف قصير</label>
                        <textarea
                          className="textarea-field"
                          rows={2}
                          value={app.description}
                          onChange={(e) => updateDraft((d) => { d.download_modal[appKey].description = e.target.value; })}
                        />
                      </div>
                      <div className="form-grid-2">
                        <div className="form-field">
                          <label className="form-label">رقم الإصدار</label>
                          <input
                            className="input-field"
                            dir="ltr"
                            value={app.version}
                            onChange={(e) => updateDraft((d) => { d.download_modal[appKey].version = e.target.value; })}
                          />
                        </div>
                        <div className="form-field">
                          <label className="form-label">حجم الملف</label>
                          <input
                            className="input-field"
                            dir="ltr"
                            value={app.file_size}
                            onChange={(e) => updateDraft((d) => { d.download_modal[appKey].file_size = e.target.value; })}
                          />
                        </div>
                      </div>

                      <div className="form-field">
                        <label className="form-label">أيقونة / صورة التطبيق</label>
                        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                          <img
                            src={app.image_url || "/jeebli-logo.png"}
                            alt={app.name}
                            style={{ width: "42px", height: "42px", borderRadius: "10px", objectFit: "contain", background: "#061635", padding: "4px" }}
                          />
                          <input
                            className="input-field"
                            dir="ltr"
                            value={app.image_url}
                            onChange={(e) => updateDraft((d) => { d.download_modal[appKey].image_url = e.target.value; })}
                          />
                          <label className="btn btn-ghost" style={{ cursor: "pointer", whiteSpace: "nowrap", margin: 0 }}>
                            <Upload size={14} />
                            <span>رفع</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              style={{ display: "none" }}
                              onChange={(e) =>
                                void handleImageUpload(appKey, e.target.files?.[0], (url) =>
                                  updateDraft((d) => { d.download_modal[appKey].image_url = url; })
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>

                      {(
                        [
                          { k: "google_play", label: "رابط Google Play" },
                          { k: "apk", label: "رابط تحميل APK مباشر" },
                          { k: "app_store", label: "رابط App Store" },
                        ] as const
                      ).map((st) => (
                        <div key={st.k} className="form-field">
                          <label className="form-label" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <input
                              type="checkbox"
                              checked={app.links[st.k].enabled}
                              onChange={(e) =>
                                updateDraft((d) => { d.download_modal[appKey].links[st.k].enabled = e.target.checked; })
                              }
                            />
                            <span>{st.label}</span>
                          </label>
                          <input
                            className="input-field"
                            dir="ltr"
                            placeholder="https://..."
                            value={app.links[st.k].url}
                            onChange={(e) =>
                              updateDraft((d) => { d.download_modal[appKey].links[st.k].url = e.target.value; })
                            }
                          />
                        </div>
                      ))}

                      <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px" }}>
                        <input
                          type="checkbox"
                          checked={app.qr_enabled}
                          onChange={(e) =>
                            updateDraft((d) => { d.download_modal[appKey].qr_enabled = e.target.checked; })
                          }
                        />
                        <span>توليد وعرض QR Code تلقائياً عند توفر رابط مفعّل</span>
                      </label>

                      {app.qr_enabled && app.qr_svg_data_uri && (
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px", borderRadius: "12px", border: "1px solid var(--border-color)" }}>
                          <img src={app.qr_svg_data_uri} alt="QR" width={72} height={72} style={{ background: "#fff", padding: "4px", borderRadius: "8px" }} />
                          <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                            QR Code مولّد تلقائياً وجاهز للعرض في نافذة التحميل.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB: Contact Page + Incoming Messages ==================== */}
        {tab === "contact_page" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>
                  <Mail size={17} color="#FFC700" />
                  <span>إعدادات صفحة «تواصل معنا» (/contact) والروابط المرفقة بها</span>
                </h3>
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label">عنوان الصفحة (H1)</label>
                  <input className="input-field" value={draft.contact.title} onChange={(e) => updateDraft((d) => { d.contact.title = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">عنوان نموذج إرسال الرسالة</label>
                  <input className="input-field" value={draft.contact.form_title} onChange={(e) => updateDraft((d) => { d.contact.form_title = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">وصف صفحة التواصل</label>
                  <textarea className="textarea-field" rows={2} value={draft.contact.subtitle} onChange={(e) => updateDraft((d) => { d.contact.subtitle = e.target.value; })} />
                </div>
                <div className="form-field">
                  <label className="form-label">الوصف أسفل عنوان النموذج</label>
                  <textarea className="textarea-field" rows={2} value={draft.contact.form_subtitle} onChange={(e) => updateDraft((d) => { d.contact.form_subtitle = e.target.value; })} />
                </div>
              </div>

              {/* Extra page links shown on /contact */}
              <div className="panel-header" style={{ marginTop: "18px", marginBottom: "10px", paddingBottom: "8px", borderBottom: "1px solid var(--border-color)" }}>
                <h4 className="panel-title" style={{ fontSize: "14.5px" }}>ربط صفحات إضافية داخل صفحة «تواصل معنا»</h4>
                <button
                  type="button"
                  className="btn btn-yellow"
                  style={{ padding: "6px 12px", fontSize: "12.5px" }}
                  onClick={() =>
                    updateDraft((d) => {
                      d.contact.extra_page_links = d.contact.extra_page_links || [];
                      d.contact.extra_page_links.push({
                        id: `cl-${Date.now()}`,
                        label: "",
                        page_id: "",
                        page_slug: "",
                        href: "",
                        enabled: true,
                        open_in_new_tab: false,
                      });
                    })
                  }
                >
                  <Plus size={14} />
                  <span>إضافة رابط لصفحة في تواصل معنا</span>
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(draft.contact.extra_page_links || []).map((cl, idx) => (
                  <div key={cl.id || idx} style={{ display: "grid", gridTemplateColumns: "auto 1fr 1fr 1fr auto", gap: "8px", alignItems: "center" }}>
                    <input
                      type="checkbox"
                      checked={cl.enabled !== false}
                      onChange={(e) => updateDraft((d) => { if (d.contact.extra_page_links) d.contact.extra_page_links[idx].enabled = e.target.checked; })}
                    />
                    <select
                      className="input-field"
                      value={cl.page_slug || ""}
                      onChange={(e) => {
                        const slug = e.target.value;
                        const found = publicPages.find((p) => p.slug === slug);
                        updateDraft((d) => {
                          if (!d.contact.extra_page_links) return;
                          d.contact.extra_page_links[idx].page_slug = slug;
                          d.contact.extra_page_links[idx].page_id = found?.id || "";
                          if (found) {
                            d.contact.extra_page_links[idx].href = `/${found.slug}`;
                            if (!d.contact.extra_page_links[idx].label) d.contact.extra_page_links[idx].label = found.name;
                          }
                        });
                      }}
                    >
                      <option value="">-- اختر صفحة --</option>
                      {publicPages.map((p) => (
                        <option key={p.id} value={p.slug}>{p.name} (/{p.slug})</option>
                      ))}
                    </select>
                    <input
                      className="input-field"
                      placeholder="عنوان الرابط"
                      value={cl.label}
                      onChange={(e) => updateDraft((d) => { if (d.contact.extra_page_links) d.contact.extra_page_links[idx].label = e.target.value; })}
                    />
                    <input
                      className="input-field"
                      dir="ltr"
                      placeholder="/about-us"
                      value={cl.href}
                      onChange={(e) => updateDraft((d) => { if (d.contact.extra_page_links) d.contact.extra_page_links[idx].href = e.target.value; })}
                    />
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "8px 10px" }}
                      onClick={() => {
                        if (!window.confirm("حذف هذا الرابط من صفحة التواصل؟")) return;
                        updateDraft((d) => { d.contact.extra_page_links?.splice(idx, 1); });
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Incoming Contact Messages Inbox */}
            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                <h3 style={{ margin: 0, fontSize: "16px" }}>صندوق رسائل «تواصل معنا» الواردة</h3>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {[
                    { k: "", label: `الكل (${msgCounts.total})` },
                    { k: "NEW", label: `جديدة (${msgCounts.new})` },
                    { k: "READ", label: `مقروءة (${msgCounts.read})` },
                    { k: "REPLIED", label: `تم الرد (${msgCounts.replied})` },
                  ].map((f) => (
                    <button
                      key={f.k}
                      type="button"
                      className={msgFilter === f.k ? "btn btn-yellow" : "btn btn-ghost"}
                      onClick={() => {
                        setMsgFilter(f.k);
                        void loadAll(f.k, true);
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {messages.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-secondary)" }}>
                  لا توجد رسائل مطابقة حالياً.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {messages.map((m) => (
                    <div key={m.id} style={{ border: "1px solid var(--border-color)", borderRadius: "12px", padding: "14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                        <strong style={{ fontSize: "14.5px" }}>{m.subject} — {m.full_name}</strong>
                        <span
                          className={m.status === "NEW" ? "badge-amber" : m.status === "READ" ? "badge-blue" : "badge-green"}
                          style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 700 }}
                        >
                          {m.status === "NEW" ? "جديدة" : m.status === "READ" ? "مقروءة" : "تم الرد"}
                        </span>
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "5px 0 8px" }}>
                        بيانات التواصل: <strong>{m.contact_value}</strong> • {new Date(m.created_at).toLocaleString("ar-IQ")}
                      </div>
                      <p style={{ margin: "0 0 10px", whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{m.message}</p>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button type="button" className="btn btn-ghost" onClick={() => void handleUpdateMessage(m.id, "READ")}>
                          <CheckCircle2 size={14} />
                          <span>تعليم كمقروءة</span>
                        </button>
                        <button type="button" className="btn btn-yellow" onClick={() => void handleUpdateMessage(m.id, "REPLIED")}>
                          <Send size={14} />
                          <span>تعليم كتم الرد</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB: Privacy Policy Settings ==================== */}
        {tab === "privacy" && (
          <div style={{ marginTop: "18px" }}>
            <PageEditorPanel
              page={publicPages.find((p) => p.page_kind === "PRIVACY") || null}
              siteUrl={liveSiteUrl}
              canManage={canManagePages}
              onSaved={(_pg, msg) => {
                showToast("success", msg);
                void loadAll(msgFilter, true);
              }}
              onError={(msg) => showToast("error", msg)}
            />
          </div>
        )}

        {/* ==================== TAB: Terms & Conditions Settings ==================== */}
        {tab === "terms" && (
          <div style={{ marginTop: "18px" }}>
            <PageEditorPanel
              page={publicPages.find((p) => p.page_kind === "TERMS") || null}
              siteUrl={liveSiteUrl}
              canManage={canManagePages}
              onSaved={(_pg, msg) => {
                showToast("success", msg);
                void loadAll(msgFilter, true);
              }}
              onError={(msg) => showToast("error", msg)}
            />
          </div>
        )}

        {/* ==================== TAB: Create & Manage Pages (إنشاء الصفحات) ==================== */}
        {tab === "pages" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "18px 20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 className="panel-title" style={{ fontSize: "16.5px" }}>
                    <FileText size={18} color="#FFC700" />
                    <span>إنشاء وإدارة الصفحات الإضافية (بدون تعديل الكود)</span>
                  </h3>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                    أنشئ صفحات مثل: من نحن، سياسة الاسترجاع، الأسئلة الشائعة، انضم كمندوب، انضم كمطعم أو متجر — ثم اربطها مباشرة بالتذييل من تبويب «التواصل والتذييل والواتساب».
                  </div>
                </div>
                {canManagePages && (
                  <button
                    type="button"
                    className="btn btn-yellow"
                    onClick={() => {
                      setEditingCustomPageId(null);
                      setCreatingNewPage(true);
                    }}
                  >
                    <Plus size={16} />
                    <span>إضافة صفحة جديدة</span>
                  </button>
                )}
              </div>

              {/* Search Bar */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                <div style={{ position: "relative", flex: "1 1 280px" }}>
                  <input
                    className="input-field"
                    placeholder="ابحث باسم الصفحة أو الرابط (Slug)..."
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* List of Created Custom Pages */}
              {(() => {
                const customList = publicPages.filter((p) => {
                  if (p.page_kind !== "CUSTOM") return false;
                  const q = pageSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    p.name.toLowerCase().includes(q) ||
                    p.slug.toLowerCase().includes(q) ||
                    p.h1_title.toLowerCase().includes(q)
                  );
                });
                if (customList.length === 0) {
                  return (
                    <div
                      style={{
                        padding: "24px",
                        borderRadius: "12px",
                        border: "1px dashed var(--border-color)",
                        textAlign: "center",
                        color: "var(--text-secondary)",
                        fontSize: "13.5px",
                      }}
                    >
                      لا توجد صفحات إضافية منشأة بعد. اضغط على زر <strong>«إضافة صفحة جديدة»</strong> لإنشاء أول صفحة.
                    </div>
                  );
                }
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {customList.map((pg) => (
                      <div
                        key={pg.id}
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          padding: "12px 14px",
                          borderRadius: "12px",
                          border: editingCustomPageId === pg.id ? "1.5px solid #FFC700" : "1px solid var(--border-color)",
                          background: editingCustomPageId === pg.id ? "rgba(255,199,0,0.08)" : "transparent",
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "15px" }}>{pg.name}</strong>
                            <span
                              className={pg.status === "PUBLISHED" ? "badge-green" : "badge-amber"}
                              style={{ padding: "2px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 800 }}
                            >
                              {pg.status === "PUBLISHED" ? "منشورة" : "مسودة"}
                            </span>
                            {!pg.is_visible && (
                              <span className="badge-slate" style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                                مخفية
                              </span>
                            )}
                            <span className={pg.seo.index ? "badge-blue" : "badge-slate"} style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                              {pg.seo.index ? "Index" : "Noindex"}
                            </span>
                          </div>
                          <div dir="ltr" style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                            /{pg.slug} • الترتيب: {pg.sort_order}
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          {pg.status === "PUBLISHED" && pg.is_visible && (
                            <a
                              href={`${liveSiteUrl.replace(/\/$/, "")}/${pg.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-ghost"
                              style={{ textDecoration: "none" }}
                            >
                              <ExternalLink size={14} />
                              <span>معاينة</span>
                            </a>
                          )}
                          <button
                            type="button"
                            className="btn btn-yellow"
                            onClick={() => {
                              setCreatingNewPage(false);
                              setEditingCustomPageId(pg.id);
                            }}
                          >
                            <Search size={14} />
                            <span>تعديل</span>
                          </button>
                          {canManagePages && (
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={busy}
                              onClick={() => void handleDeleteCustomPage(pg)}
                            >
                              <Trash2 size={14} />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {(creatingNewPage || editingCustomPageId) && (
              <PageEditorPanel
                page={creatingNewPage ? null : publicPages.find((p) => p.id === editingCustomPageId) || null}
                isNew={creatingNewPage}
                siteUrl={liveSiteUrl}
                canManage={canManagePages}
                onSaved={(savedPg, msg) => {
                  showToast("success", msg);
                  setCreatingNewPage(false);
                  setEditingCustomPageId(savedPg.id);
                  void loadAll(msgFilter, true);
                }}
                onCancelNew={() => setCreatingNewPage(false)}
                onError={(msg) => showToast("error", msg)}
              />
            )}
          </div>
        )}

        {/* ==================== TAB: التواصل والتذييل والواتساب ==================== */}
        {tab === "contact" && (
          <div className="panel-card" style={{ padding: "20px", marginTop: "18px" }}>
            <div className="panel-header" style={{ marginBottom: "16px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
              <h3 className="panel-title" style={{ fontSize: "16px" }}>
                <Mail size={17} color="#FFC700" />
                <span>التواصل والتذييل والواتساب (مع إظهار/إخفاء كل وسيلة وربط الصفحات)</span>
              </h3>
            </div>

            {/* Contact Channels with Individual Show/Hide Toggles */}
            <div className="form-grid-2">
              <div className="form-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="form-label">رقم الهاتف الرسمي</label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={draft.contact.visibility?.phone !== false}
                      onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), phone: e.target.checked }; })}
                    />
                    <span>إظهار</span>
                  </label>
                  <button type="button" className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: "11px" }} onClick={() => setRevealLandingContacts((v) => !v)}>
                    {revealLandingContacts ? "إخفاء الأرقام" : "كشف وتعديل"}
                  </button>
                </div>
                {revealLandingContacts ? (
                  <input className="input-field" dir="ltr" placeholder="+9647XXXXXXXXX" value={draft.contact.phone} onChange={(e) => updateDraft((d) => { d.contact.phone = e.target.value; })} />
                ) : (
                  <input className="input-field" dir="ltr" readOnly style={{ opacity: 0.8 }} value={draft.contact.phone && draft.contact.phone.length > 6 ? `${draft.contact.phone.slice(0, 5)}•••••${draft.contact.phone.slice(-3)}` : "••••"} />
                )}
              </div>

              <div className="form-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="form-label">رقم واتساب الرسمي (الشريط العلوي والتذييل والتواصل)</label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={draft.contact.visibility?.whatsapp !== false}
                      onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), whatsapp: e.target.checked }; })}
                    />
                    <span>إظهار</span>
                  </label>
                </div>
                {revealLandingContacts ? (
                  <input
                    className="input-field"
                    dir="ltr"
                    placeholder="07XXXXXXXXX"
                    value={draft.contact.whatsapp}
                    onChange={(e) =>
                      updateDraft((d) => {
                        d.contact.whatsapp = e.target.value;
                        if (d.social_links) d.social_links.whatsapp = "";
                      })
                    }
                  />
                ) : (
                  <input className="input-field" dir="ltr" readOnly style={{ opacity: 0.8 }} value={draft.contact.whatsapp && draft.contact.whatsapp.length > 6 ? `${draft.contact.whatsapp.slice(0, 5)}•••••${draft.contact.whatsapp.slice(-3)}` : "••••"} />
                )}
              </div>

              <div className="form-field">
                <label className="form-label">رابط واتساب مخصص (اختياري — يتولد تلقائياً من الرقم أعلاه)</label>
                {revealLandingContacts ? (
                  <input className="input-field" dir="ltr" placeholder="https://wa.me/9647XXXXXXXXX" value={draft.contact.whatsapp_url || ""} onChange={(e) => updateDraft((d) => { d.contact.whatsapp_url = e.target.value; })} />
                ) : (
                  <input className="input-field" dir="ltr" readOnly style={{ opacity: 0.8 }} value={draft.contact.whatsapp_url ? "https://wa.me/•••••" : "يتولد تلقائياً"} />
                )}
              </div>

              <div className="form-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="form-label">البريد الإلكتروني الرسمي</label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={draft.contact.visibility?.email !== false}
                      onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), email: e.target.checked }; })}
                    />
                    <span>إظهار</span>
                  </label>
                </div>
                {revealLandingContacts ? (
                  <input className="input-field" dir="ltr" placeholder="support@jeebli.iq" value={draft.contact.email} onChange={(e) => updateDraft((d) => { d.contact.email = e.target.value; })} />
                ) : (
                  <input className="input-field" dir="ltr" readOnly style={{ opacity: 0.8 }} value={draft.contact.email && draft.contact.email.includes("@") ? `${draft.contact.email.slice(0, 2)}•••@${draft.contact.email.split("@")[1]}` : "••••"} />
                )}
              </div>

              <div className="form-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="form-label">ساعات العمل</label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={draft.contact.visibility?.working_hours !== false}
                      onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), working_hours: e.target.checked }; })}
                    />
                    <span>إظهار</span>
                  </label>
                </div>
                <input className="input-field" placeholder="مثال: يومياً 09:00 صباحاً - 12:00 منتصف الليل" value={draft.contact.working_hours} onChange={(e) => updateDraft((d) => { d.contact.working_hours = e.target.value; })} />
              </div>

              <div className="form-field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="form-label">رابط الموقع على الخريطة (Google Maps)</label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={draft.contact.visibility?.map_url !== false}
                      onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), map_url: e.target.checked }; })}
                    />
                    <span>إظهار</span>
                  </label>
                </div>
                <input className="input-field" dir="ltr" placeholder="https://maps.google.com/..." value={draft.contact.map_url} onChange={(e) => updateDraft((d) => { d.contact.map_url = e.target.value; })} />
              </div>
            </div>

            <div className="form-field" style={{ marginTop: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="form-label">العنوان الحقيقي</label>
                <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={draft.contact.visibility?.address !== false}
                    onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), address: e.target.checked }; })}
                  />
                  <span>إظهار</span>
                </label>
              </div>
              <input className="input-field" value={draft.contact.address} onChange={(e) => updateDraft((d) => { d.contact.address = e.target.value; })} />
            </div>

            {/* Desktop Navbar WhatsApp + Optional Floating WhatsApp */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "14px", marginTop: "16px" }}>
              <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid var(--border-color)", display: "flex", flexDirection: "column", gap: "10px" }}>
                <strong style={{ fontSize: "14px" }}>زر واتساب في الشريط العلوي (كمبيوتر فقط — مخفي على شريط الهاتف)</strong>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={draft.navbar.show_whatsapp_desktop !== false}
                    onChange={(e) => updateDraft((d) => { d.navbar.show_whatsapp_desktop = e.target.checked; })}
                  />
                  <span>إظهار زر «واتساب» مع الرقم بجانب زر تحميل التطبيقات</span>
                </label>
                <div className="form-field">
                  <label className="form-label">نص تسمية زر واتساب العلوي</label>
                  <input className="input-field" value={draft.navbar.whatsapp_label || "واتساب"} onChange={(e) => updateDraft((d) => { d.navbar.whatsapp_label = e.target.value; })} />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "12.5px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={draft.navbar.show_phone_desktop !== false}
                    onChange={(e) => updateDraft((d) => { d.navbar.show_phone_desktop = e.target.checked; })}
                  />
                  <span>إظهار هاتف خدمة العملاء على الكمبيوتر (بديل عند إغلاق واتساب)</span>
                </label>
              </div>

              <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid var(--border-color)", display: "flex", flexDirection: "column", gap: "10px" }}>
                <strong style={{ fontSize: "14px" }}>زر واتساب العائم (اختياري — لا يظهر بدون رقم حقيقي)</strong>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.floating_whatsapp?.enabled)}
                    onChange={(e) =>
                      updateDraft((d) => {
                        d.floating_whatsapp = {
                          enabled: e.target.checked,
                          number: d.floating_whatsapp?.number || d.contact.whatsapp || "",
                          message: d.floating_whatsapp?.message || "مرحباً فريق جيبلي، لدي استفسار.",
                          position: d.floating_whatsapp?.position || "bottom-right",
                        };
                      })
                    }
                  />
                  <span>تفعيل زر واتساب العائم في أسفل الشاشة</span>
                </label>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">رقم الزر العائم</label>
                    {revealLandingContacts ? (
                      <input
                        className="input-field"
                        dir="ltr"
                        placeholder="07XXXXXXXXX"
                        value={draft.floating_whatsapp?.number || ""}
                        onChange={(e) =>
                          updateDraft((d) => {
                            d.floating_whatsapp = {
                              enabled: Boolean(d.floating_whatsapp?.enabled),
                              number: e.target.value,
                              message: d.floating_whatsapp?.message || "",
                              position: d.floating_whatsapp?.position || "bottom-right",
                            };
                          })
                        }
                      />
                    ) : (
                      <input
                        className="input-field"
                        dir="ltr"
                        readOnly
                        style={{ opacity: 0.8 }}
                        value={
                          draft.floating_whatsapp?.number && draft.floating_whatsapp.number.length > 6
                            ? `${draft.floating_whatsapp.number.slice(0, 5)}•••••${draft.floating_whatsapp.number.slice(-3)}`
                            : "••••"
                        }
                      />
                    )}
                  </div>
                  <div className="form-field">
                    <label className="form-label">موقع الزر</label>
                    <select
                      className="input-field"
                      value={draft.floating_whatsapp?.position || "bottom-right"}
                      onChange={(e) =>
                        updateDraft((d) => {
                          d.floating_whatsapp = {
                            enabled: Boolean(d.floating_whatsapp?.enabled),
                            number: d.floating_whatsapp?.number || "",
                            message: d.floating_whatsapp?.message || "",
                            position: e.target.value as "bottom-right" | "bottom-left",
                          };
                        })
                      }
                    >
                      <option value="bottom-right">أسفل اليمين</option>
                      <option value="bottom-left">أسفل اليسار</option>
                    </select>
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label">نص الرسالة الجاهزة</label>
                  <input
                    className="input-field"
                    value={draft.floating_whatsapp?.message || ""}
                    onChange={(e) =>
                      updateDraft((d) => {
                        d.floating_whatsapp = {
                          enabled: Boolean(d.floating_whatsapp?.enabled),
                          number: d.floating_whatsapp?.number || "",
                          message: e.target.value,
                          position: d.floating_whatsapp?.position || "bottom-right",
                        };
                      })
                    }
                  />
                </div>
              </div>
            </div>

            {/* Social Media Links */}
            <div className="panel-header" style={{ marginTop: "22px", marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
              <h4 className="panel-title" style={{ fontSize: "15.5px" }}>أزرار التواصل الاجتماعي (تحت الشعار في التذييل وفي صفحة تواصل معنا)</h4>
              <label style={{ fontSize: "13px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={draft.contact.visibility?.social_links !== false}
                  onChange={(e) => updateDraft((d) => { d.contact.visibility = { ...(d.contact.visibility || {}), social_links: e.target.checked }; })}
                />
                <span>إظهار أزرار التواصل</span>
              </label>
            </div>
            <div className="form-grid-2">
              {(
                [
                  { k: "instagram", label: "إنستغرام (Instagram URL)" },
                  { k: "facebook", label: "فيسبوك (Facebook URL)" },
                  { k: "telegram", label: "تيليغرام (Telegram URL)" },
                  { k: "tiktok", label: "تيك توك (TikTok URL)" },
                  { k: "youtube", label: "يوتيوب (YouTube URL)" },
                ] as const
              ).map((s) => (
                <div key={s.k} className="form-field">
                  <label className="form-label">{s.label}</label>
                  <input
                    className="input-field"
                    dir="ltr"
                    placeholder="https://..."
                    value={draft.social_links?.[s.k] || ""}
                    onChange={(e) =>
                      updateDraft((d) => {
                        d.social_links = d.social_links || {};
                        d.social_links[s.k] = e.target.value;
                      })
                    }
                  />
                </div>
              ))}
            </div>

            {/* Top Navbar & Platform Links (supports attaching created pages + desktop/mobile visibility) */}
            <div className="panel-header" style={{ marginTop: "22px", marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
              <h4 className="panel-title" style={{ fontSize: "15.5px" }}>روابط المنصة في القائمة العلوية والتذييل</h4>
              <button
                type="button"
                className="btn btn-yellow"
                style={{ padding: "6px 12px", fontSize: "12.5px" }}
                onClick={() =>
                  updateDraft((d) => {
                    d.navbar.links.push({
                      label: "رابط جديد",
                      href: "#hero",
                      enabled: true,
                      show_desktop: true,
                      show_mobile: true,
                      open_in_new_tab: false,
                    });
                  })
                }
              >
                <Plus size={14} />
                <span>إضافة رابط للقائمة</span>
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {draft.navbar.links.map((lnk, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={lnk.enabled !== false}
                    title="إظهار/إخفاء"
                    onChange={(e) => updateDraft((d) => { d.navbar.links[idx].enabled = e.target.checked; })}
                  />
                  <input
                    className="input-field"
                    style={{ flex: "1 1 130px" }}
                    placeholder="اسم الرابط"
                    value={lnk.label}
                    onChange={(e) => updateDraft((d) => { d.navbar.links[idx].label = e.target.value; })}
                  />
                  <select
                    className="input-field"
                    style={{ flex: "1 1 150px" }}
                    value={lnk.page_slug || ""}
                    onChange={(e) => {
                      const slug = e.target.value;
                      if (!slug) {
                        updateDraft((d) => { d.navbar.links[idx].page_slug = ""; d.navbar.links[idx].page_id = ""; });
                        return;
                      }
                      const pg = publicPages.find((p) => p.slug === slug);
                      updateDraft((d) => {
                        d.navbar.links[idx].page_slug = slug;
                        d.navbar.links[idx].page_id = pg?.id || "";
                        d.navbar.links[idx].href = slug === "contact" ? "/contact" : `/${slug}`;
                        if (pg && (!d.navbar.links[idx].label || d.navbar.links[idx].label === "رابط جديد")) {
                          d.navbar.links[idx].label = pg.name;
                        }
                      });
                    }}
                  >
                    <option value="">رابط مخصص / قسم</option>
                    <option value="contact">تواصل معنا (/contact)</option>
                    {publicPages.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name} (/{p.slug}){p.status !== "PUBLISHED" ? " [مسودة]" : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input-field"
                    dir="ltr"
                    style={{ flex: "1 1 140px" }}
                    placeholder="#services أو /about-us"
                    value={lnk.href}
                    onChange={(e) => updateDraft((d) => { d.navbar.links[idx].href = e.target.value; })}
                  />
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <input
                      type="checkbox"
                      checked={lnk.show_desktop !== false}
                      onChange={(e) => updateDraft((d) => { d.navbar.links[idx].show_desktop = e.target.checked; })}
                    />
                    <span>كمبيوتر</span>
                  </label>
                  <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <input
                      type="checkbox"
                      checked={lnk.show_mobile !== false}
                      onChange={(e) => updateDraft((d) => { d.navbar.links[idx].show_mobile = e.target.checked; })}
                    />
                    <span>هاتف</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "5px 7px" }}
                    disabled={idx === 0}
                    onClick={() =>
                      updateDraft((d) => {
                        [d.navbar.links[idx - 1], d.navbar.links[idx]] = [d.navbar.links[idx], d.navbar.links[idx - 1]];
                      })
                    }
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "5px 7px" }}
                    disabled={idx === draft.navbar.links.length - 1}
                    onClick={() =>
                      updateDraft((d) => {
                        [d.navbar.links[idx + 1], d.navbar.links[idx]] = [d.navbar.links[idx], d.navbar.links[idx + 1]];
                      })
                    }
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ padding: "6px 8px" }}
                    onClick={() => {
                      if (!window.confirm("حذف هذا الرابط من القائمة (لن تُحذف الصفحة نفسها)؟")) return;
                      updateDraft((d) => { d.navbar.links.splice(idx, 1); });
                    }}
                    aria-label="حذف"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* ==================== FOOTER POLICIES & ADD PAGE LINK BUTTON ==================== */}
            <div className="panel-header" style={{ marginTop: "24px", marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
              <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
                <Link2 size={16} color="#FFC700" />
                <span>روابط السياسات والصفحات في التذييل (أسفل الموقع)</span>
              </h4>
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label className="form-label">عنوان رابط سياسة الخصوصية</label>
                <input
                  className="input-field"
                  value={draft.footer.privacy_label}
                  onChange={(e) => updateDraft((d) => { d.footer.privacy_label = e.target.value; })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">رابط سياسة الخصوصية (يشير لصفحة سياسة الخصوصية)</label>
                <input
                  className="input-field"
                  dir="ltr"
                  value={draft.footer.privacy_url}
                  onChange={(e) => updateDraft((d) => { d.footer.privacy_url = e.target.value; })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">عنوان رابط الشروط والأحكام</label>
                <input
                  className="input-field"
                  value={draft.footer.terms_label}
                  onChange={(e) => updateDraft((d) => { d.footer.terms_label = e.target.value; })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">رابط الشروط والأحكام (يشير لصفحة الشروط والأحكام)</label>
                <input
                  className="input-field"
                  dir="ltr"
                  value={draft.footer.terms_url}
                  onChange={(e) => updateDraft((d) => { d.footer.terms_url = e.target.value; })}
                />
              </div>
            </div>

            {/* Dynamic Custom Footer Page Links (added via «إضافة رابط لصفحة») */}
            {(draft.footer.custom_links || []).length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "16px" }}>
                {(draft.footer.custom_links || []).map((cl: FooterCustomLink, idx: number, arr: FooterCustomLink[]) => {
                  const linkedPage = cl.page_slug ? publicPages.find((p) => p.slug === cl.page_slug) : undefined;
                  const isBrokenOrUnpublished = Boolean(
                    cl.page_slug &&
                      cl.page_slug !== "contact" &&
                      (!linkedPage || linkedPage.status !== "PUBLISHED" || !linkedPage.is_visible)
                  );
                  return (
                    <div
                      key={cl.id || idx}
                      style={{
                        border: isBrokenOrUnpublished ? "1.5px solid #f59e0b" : "1px solid var(--border-color)",
                        borderRadius: "14px",
                        padding: "14px",
                        background: "var(--bg-subtle, rgba(148,163,184,0.05))",
                      }}
                    >
                      {isBrokenOrUnpublished && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            color: "#b45309",
                            fontSize: "12px",
                            fontWeight: 800,
                            marginBottom: "10px",
                          }}
                        >
                          <AlertTriangle size={14} />
                          <span>
                            تنبيه: الصفحة المرتبطة بهذا الرابط محذوفة أو مسودة أو مخفية — سيُخفى الرابط تلقائياً في الموقع حتى لا يكون مكسوراً.
                          </span>
                        </div>
                      )}

                      <div className="form-grid-2">
                        <div className="form-field">
                          <label className="form-label">عنوان الرابط الظاهر في التذييل</label>
                          <input
                            className="input-field"
                            placeholder="مثال: من نحن / سياسة الاسترجاع"
                            value={cl.label}
                            onChange={(e) =>
                              updateDraft((d) => {
                                if (d.footer.custom_links) d.footer.custom_links[idx].label = e.target.value;
                              })
                            }
                          />
                        </div>
                        <div className="form-field">
                          <label className="form-label">اختر الصفحة (من الصفحات المنشأة أو القانونية)</label>
                          <select
                            className="input-field"
                            value={cl.page_slug || ""}
                            onChange={(e) => {
                              const slug = e.target.value;
                              updateDraft((d) => {
                                if (!d.footer.custom_links) return;
                                d.footer.custom_links[idx].page_slug = slug;
                                if (slug === "contact") {
                                  d.footer.custom_links[idx].page_id = "";
                                  d.footer.custom_links[idx].href = "/contact";
                                  if (!d.footer.custom_links[idx].label) d.footer.custom_links[idx].label = "تواصل معنا";
                                  return;
                                }
                                const pg = publicPages.find((p) => p.slug === slug);
                                d.footer.custom_links[idx].page_id = pg?.id || "";
                                if (pg) {
                                  d.footer.custom_links[idx].href = `/${pg.slug}`;
                                  if (!d.footer.custom_links[idx].label) d.footer.custom_links[idx].label = pg.name;
                                }
                              });
                            }}
                          >
                            <option value="">-- اختر الصفحة أو أدخل رابطاً يدوياً --</option>
                            {publicPages
                              .filter((p) => p.page_kind === "CUSTOM")
                              .map((p) => (
                                <option key={p.id} value={p.slug}>
                                  {p.name} (/{p.slug}){p.status !== "PUBLISHED" ? " [مسودة]" : ""}
                                </option>
                              ))}
                            {publicPages
                              .filter((p) => p.page_kind !== "CUSTOM")
                              .map((p) => (
                                <option key={p.id} value={p.slug}>
                                  {p.name} (/{p.slug})
                                </option>
                              ))}
                            <option value="contact">تواصل معنا (/contact)</option>
                          </select>
                        </div>
                      </div>

                      <div className="form-field" style={{ marginTop: "10px" }}>
                        <label className="form-label">رابط الصفحة (يمتلئ تلقائياً ويمكن تعديله يدوياً)</label>
                        <input
                          className="input-field"
                          dir="ltr"
                          placeholder="/about-us"
                          value={cl.href}
                          onChange={(e) =>
                            updateDraft((d) => {
                              if (d.footer.custom_links) d.footer.custom_links[idx].href = e.target.value;
                            })
                          }
                        />
                      </div>

                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          marginTop: "10px",
                        }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "center" }}>
                          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 700, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={cl.enabled !== false}
                              onChange={(e) =>
                                updateDraft((d) => {
                                  if (d.footer.custom_links) d.footer.custom_links[idx].enabled = e.target.checked;
                                })
                              }
                            />
                            <span>إظهار في التذييل</span>
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={Boolean(cl.open_in_new_tab)}
                              onChange={(e) =>
                                updateDraft((d) => {
                                  if (d.footer.custom_links) d.footer.custom_links[idx].open_in_new_tab = e.target.checked;
                                })
                              }
                            />
                            <span>فتح في نافذة جديدة</span>
                          </label>
                        </div>

                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "6px 9px" }}
                            disabled={idx === 0}
                            title="تحريك لأعلى"
                            onClick={() =>
                              updateDraft((d) => {
                                if (!d.footer.custom_links) return;
                                [d.footer.custom_links[idx - 1], d.footer.custom_links[idx]] = [
                                  d.footer.custom_links[idx],
                                  d.footer.custom_links[idx - 1],
                                ];
                              })
                            }
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "6px 9px" }}
                            disabled={idx === arr.length - 1}
                            title="تحريك لأسفل"
                            onClick={() =>
                              updateDraft((d) => {
                                if (!d.footer.custom_links) return;
                                [d.footer.custom_links[idx + 1], d.footer.custom_links[idx]] = [
                                  d.footer.custom_links[idx],
                                  d.footer.custom_links[idx + 1],
                                ];
                              })
                            }
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ padding: "6px 10px" }}
                            onClick={() => {
                              if (!window.confirm("حذف هذا الرابط من التذييل؟ (لن تُحذف الصفحة نفسها)")) return;
                              updateDraft((d) => {
                                d.footer.custom_links?.splice(idx, 1);
                              });
                            }}
                          >
                            <Trash2 size={14} />
                            <span>حذف الرابط</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Prominent «إضافة رابط لصفحة» button directly below Privacy & Terms fields */}
            <div style={{ marginTop: "16px" }}>
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() =>
                  updateDraft((d) => {
                    d.footer.custom_links = d.footer.custom_links || [];
                    d.footer.custom_links.push({
                      id: `fl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      label: "",
                      page_id: "",
                      page_slug: "",
                      href: "",
                      enabled: true,
                      open_in_new_tab: false,
                    });
                  })
                }
              >
                <Plus size={16} />
                <span>إضافة رابط لصفحة</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: Versions & Audit Log ==================== */}
        {tab === "versions" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "18px", marginTop: "18px" }}>
            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>
                  <History size={17} color="#FFC700" />
                  <span>النسخ المنشورة (الرجوع الفوري)</span>
                </h3>
              </div>
              {bundle.versions.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13.5px" }}>لم يُنشر أي إصدار مخصص بعد.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {bundle.versions.map((v) => (
                    <div
                      key={v.id}
                      style={{
                        border: "1px solid var(--border-color)",
                        borderRadius: "12px",
                        padding: "12px 14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <strong>الإصدار #{v.version_number}</strong>
                          <span
                            className={v.status === "PUBLISHED" ? "badge-green" : "badge-slate"}
                            style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}
                          >
                            {v.status === "PUBLISHED" ? "المنشور حالياً" : "مؤرشف"}
                          </span>
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                          {v.note} • بواسطة: {v.created_by_name} • {new Date(v.created_at).toLocaleString("ar-IQ")}
                        </div>
                      </div>
                      {v.status !== "PUBLISHED" && (
                        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleRollback(v.id)}>
                          <RotateCcw size={14} />
                          <span>استرجاع</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
              <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
                <h3 className="panel-title" style={{ fontSize: "16px" }}>سجل التدقيق لتعديلات الصفحة</h3>
              </div>
              {bundle.audit_logs.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", fontSize: "13.5px" }}>لا توجد سجلات تعديل بعد.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {bundle.audit_logs.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        borderBottom: "1px solid var(--border-color)",
                        paddingBottom: "10px",
                        fontSize: "13px",
                      }}
                    >
                      <strong>{ACTION_LABELS[a.action] || a.action}</strong> — {a.actor_name}
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                        {new Date(a.created_at).toLocaleString("ar-IQ")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 6: Global Maintenance Mode (Permission-Gated) ==================== */}
        {tab === "maintenance" && canManageMaintenance && (
          <MaintenanceManagerPanel
            onToast={showToast}
            onStatusChanged={setMaintenanceState}
          />
        )}
      </section>
    </div>
  );
}
