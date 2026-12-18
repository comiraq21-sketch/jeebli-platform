import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  History,
  RotateCcw,
  Save,
  Send,
  Upload,
  X,
} from "lucide-react";

import { api } from "../api/client";
import type { PublicSitePageDraft, PublicSitePageRecord } from "../types/landing";
import { RichTextEditor } from "./RichTextEditor";

interface PageEditorPanelProps {
  page: PublicSitePageRecord | null;
  isNew?: boolean;
  siteUrl?: string;
  canManage: boolean;
  onSaved: (page: PublicSitePageRecord, message: string) => void;
  onCancelNew?: () => void;
  onError: (message: string) => void;
}

function makeEmptyDraft(): PublicSitePageDraft {
  return {
    name: "",
    slug: "",
    h1_title: "",
    subtitle: "",
    body_html: "<p>اكتب محتوى الصفحة هنا...</p>",
    cover_image_url: "",
    cover_image_alt: "",
    last_updated_label: "",
    status: "DRAFT",
    is_visible: true,
    sort_order: 100,
    seo_title: "",
    seo_description: "",
    seo_canonical: "",
    seo_og_image_url: "/jeebli-og-1200x630.png",
    seo_og_image_alt: "",
    seo_index: true,
    seo_follow: true,
    seo_schema_json: "",
  };
}

function recordToDraft(page: PublicSitePageRecord): PublicSitePageDraft {
  if (page.draft) {
    return { ...makeEmptyDraft(), ...page.draft };
  }
  return {
    name: page.name,
    slug: page.slug,
    h1_title: page.h1_title,
    subtitle: page.subtitle,
    body_html: page.body_html,
    cover_image_url: page.cover_image_url,
    cover_image_alt: page.cover_image_alt,
    last_updated_label: page.last_updated_label,
    status: page.status,
    is_visible: page.is_visible,
    sort_order: page.sort_order,
    seo_title: page.seo.title,
    seo_description: page.seo.description,
    seo_canonical: page.seo.canonical,
    seo_og_image_url: page.seo.og_image_url,
    seo_og_image_alt: page.seo.og_image_alt,
    seo_index: page.seo.index,
    seo_follow: page.seo.follow,
    seo_schema_json: page.seo.schema_json,
  };
}

export function PageEditorPanel({
  page,
  isNew = false,
  siteUrl = "https://jeebli.duckdns.org",
  canManage,
  onSaved,
  onCancelNew,
  onError,
}: PageEditorPanelProps) {
  const [form, setForm] = useState<PublicSitePageDraft>(() =>
    page ? recordToDraft(page) : makeEmptyDraft()
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setForm(page ? recordToDraft(page) : makeEmptyDraft());
    setNote("");
  }, [page?.id, isNew]);

  function setField<K extends keyof PublicSitePageDraft>(key: K, val: PublicSitePageDraft[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleUpload(field: "cover_image_url" | "seo_og_image_url", file?: File) {
    if (!file || !canManage) return;
    setUploadingField(field);
    try {
      const res = await api.uploadAdminLandingMedia(file);
      setField(field, res.url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "فشل رفع الصورة.");
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSave(mode: "draft" | "publish") {
    if (!canManage) {
      onError("ليس لديك الصلاحية الكافية لتعديل الصفحات.");
      return;
    }
    setBusy(true);
    try {
      if (isNew || !page) {
        const res = await api.createPublicPageAdmin({
          ...form,
          status: mode === "publish" ? "PUBLISHED" : "DRAFT",
          publish_now: mode === "publish",
          note: note || (mode === "publish" ? "إنشاء ونشر صفحة جديدة" : "إنشاء مسودة صفحة"),
        });
        onSaved(
          res.page,
          mode === "publish"
            ? `تم إنشاء ونشر الصفحة «${res.page.name}» بنجاح على الرابط /${res.page.slug}.`
            : `تم حفظ مسودة الصفحة «${res.page.name}».`
        );
      } else if (mode === "publish") {
        const res = await api.publishPublicPageAdmin(page.id, {
          page: { ...form, status: "PUBLISHED" },
          note: note || undefined,
        });
        const redirMsg = res.auto_redirect_created
          ? ` (تم إنشاء تحويل 301 تلقائي من ${res.auto_redirect_created})`
          : "";
        onSaved(res.page, `تم نشر الصفحة «${res.page.name}» (الإصدار #${res.page.version_number}) بنجاح.${redirMsg}`);
      } else {
        const res = await api.updatePublicPageAdmin(page.id, {
          ...form,
          mode: "draft",
          note: note || undefined,
        });
        onSaved(res.page, `تم حفظ المسودة للصفحة «${res.page.name}» بنجاح.`);
      }
      setNote("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "تعذر حفظ الصفحة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(versionId?: string) {
    if (!page || !canManage) return;
    if (!window.confirm("هل تريد استرجاع هذه النسخة السابقة ونشرها فوراً؟")) return;
    setBusy(true);
    try {
      const res = await api.rollbackPublicPageAdmin(page.id, versionId);
      setForm(recordToDraft(res.page));
      onSaved(res.page, `تم استرجاع الصفحة من الإصدار #${res.restored_from_version} بنجاح.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "تعذر استرجاع النسخة السابقة.");
    } finally {
      setBusy(false);
    }
  }

  const base = siteUrl.replace(/\/$/, "");
  const cleanSlugPreview = (form.slug || "").replace(/^\/+/, "");
  const fullUrlPreview = `${base}/${cleanSlugPreview || "your-page"}`;
  const titleLen = (form.seo_title || "").trim().length;
  const descLen = (form.seo_description || "").trim().length;
  const isSystemLegal = page?.page_kind === "PRIVACY" || page?.page_kind === "TERMS";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Action Header Bar */}
      <div
        className="panel-card"
        style={{
          padding: "16px 20px",
          margin: 0,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "16px" }}>
              {isNew ? "إنشاء صفحة جديدة" : form.name || page?.name}
            </strong>
            {!isNew && page && (
              <>
                <span
                  className={page.status === "PUBLISHED" ? "badge-green" : "badge-amber"}
                  style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 800 }}
                >
                  {page.status === "PUBLISHED" ? "منشورة" : "مسودة"}
                </span>
                <span className="badge-blue" style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 700 }}>
                  الإصدار #{page.version_number}
                </span>
                {page.has_unpublished_changes && (
                  <span className="badge-amber" style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "11.5px" }}>
                    تغييرات مسودة غير منشورة
                  </span>
                )}
              </>
            )}
          </div>
          <div dir="ltr" style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
            {fullUrlPreview}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          {!isNew && page?.status === "PUBLISHED" && (
            <a
              href={fullUrlPreview}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
              style={{ textDecoration: "none" }}
            >
              <ExternalLink size={14} />
              <span>فتح الصفحة</span>
            </a>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setPreviewOpen(true)}>
            <Eye size={14} />
            <span>معاينة قبل النشر</span>
          </button>
          {canManage && (
            <>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSave("draft")}>
                <Save size={14} />
                <span>حفظ مسودة</span>
              </button>
              <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handleSave("publish")}>
                <Send size={14} />
                <span>{busy ? "جارٍ النشر..." : "نشر الصفحة"}</span>
              </button>
            </>
          )}
          {isNew && onCancelNew && (
            <button type="button" className="btn btn-ghost" onClick={onCancelNew}>
              <X size={14} />
              <span>إلغاء</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Card */}
      <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
        <div className="form-grid-2">
          <div className="form-field">
            <label className="form-label">اسم الصفحة *</label>
            <input
              className="input-field"
              placeholder="مثال: من نحن / سياسة الاسترجاع / انضم كمندوب"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label">رابط الصفحة (Slug — إنجليزي نظيف) *</label>
            <input
              className="input-field"
              dir="ltr"
              placeholder="about-us"
              value={form.slug}
              onChange={(e) =>
                setField(
                  "slug",
                  e.target.value
                    .toLowerCase()
                    .replace(/\s+/g, "-")
                    .replace(/[^a-z0-9-]/g, "")
                )
              }
            />
            <span style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
              ممنوع استخدام روابط النظام (admin, portal, api, contact). تغيير رابط صفحة منشورة ينشئ تحويل 301 تلقائياً.
            </span>
          </div>
          <div className="form-field">
            <label className="form-label">العنوان الرئيسي في الصفحة (H1 وحيد) *</label>
            <input
              className="input-field"
              placeholder="العنوان الرئيسي الظاهر للزائر ومحركات البحث"
              value={form.h1_title}
              onChange={(e) => setField("h1_title", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label">تاريخ آخر تحديث (اختياري)</label>
            <input
              className="input-field"
              placeholder="مثال: 18 كانون الأول 2026"
              value={form.last_updated_label}
              onChange={(e) => setField("last_updated_label", e.target.value)}
            />
          </div>
        </div>

        <div className="form-field" style={{ marginTop: "12px" }}>
          <label className="form-label">وصف تمهيدي قصير أسفل العنوان</label>
          <input
            className="input-field"
            value={form.subtitle}
            onChange={(e) => setField("subtitle", e.target.value)}
          />
        </div>

        <div className="form-field" style={{ marginTop: "14px" }}>
          <label className="form-label">محتوى الصفحة (محرر نصوص منسق آمن — يمنع حقن السكربتات)</label>
          <RichTextEditor value={form.body_html} onChange={(html) => setField("body_html", html)} />
        </div>

        <div className="form-grid-2" style={{ marginTop: "14px" }}>
          <div className="form-field">
            <label className="form-label">صورة الصفحة (اختياري)</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input
                className="input-field"
                dir="ltr"
                placeholder="/media/landing/..."
                value={form.cover_image_url}
                onChange={(e) => setField("cover_image_url", e.target.value)}
              />
              {canManage && (
                <label className="btn btn-ghost" style={{ cursor: "pointer", whiteSpace: "nowrap", margin: 0 }}>
                  <Upload size={14} />
                  <span>{uploadingField === "cover_image_url" ? "رفع..." : "رفع"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => void handleUpload("cover_image_url", e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
          </div>
          <div className="form-field">
            <label className="form-label">النص البديل لصورة الصفحة (Alt)</label>
            <input
              className="input-field"
              placeholder="وصف دقيق للصورة لمحركات البحث"
              value={form.cover_image_alt}
              onChange={(e) => setField("cover_image_alt", e.target.value)}
            />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
            alignItems: "center",
            marginTop: "14px",
            padding: "12px 14px",
            borderRadius: "12px",
            border: "1px solid var(--border-color)",
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={form.is_visible}
              onChange={(e) => setField("is_visible", e.target.checked)}
            />
            <span>إظهار الصفحة للزوار (إلغاء التفعيل يخفيها ويزيلها من Sitemap)</span>
          </label>
          {!isSystemLegal && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <label className="form-label" style={{ margin: 0 }}>الترتيب:</label>
              <input
                type="number"
                className="input-field"
                style={{ width: "86px" }}
                value={form.sort_order}
                onChange={(e) => setField("sort_order", Number(e.target.value) || 0)}
              />
            </div>
          )}
          <div style={{ flex: "1 1 220px" }}>
            <input
              className="input-field"
              placeholder="ملاحظة الإصدار عند النشر (اختياري)..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Per-Page SEO Card */}
      <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
        <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
          <h4 className="panel-title" style={{ fontSize: "15.5px" }}>إعدادات السيو (SEO) الخاصة بهذه الصفحة</h4>
        </div>

        <div className="form-grid-2">
          <div className="form-field">
            <label className="form-label">
              عنوان السيو (Title) — <span style={{ color: titleLen > 60 ? "#dc2626" : "#16a34a" }}>{titleLen} / 60</span>
            </label>
            <input
              className="input-field"
              placeholder="عنوان فريد يظهر في نتائج Google"
              value={form.seo_title}
              onChange={(e) => setField("seo_title", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label">الرابط الأساسي (Canonical — اتركه فارغاً للتوليد التلقائي)</label>
            <input
              className="input-field"
              dir="ltr"
              placeholder={fullUrlPreview}
              value={form.seo_canonical}
              onChange={(e) => setField("seo_canonical", e.target.value)}
            />
          </div>
        </div>

        <div className="form-field" style={{ marginTop: "12px" }}>
          <label className="form-label">
            الوصف التعريفي (Meta Description) — <span style={{ color: descLen > 160 ? "#dc2626" : "#16a34a" }}>{descLen} / 160</span>
          </label>
          <textarea
            className="textarea-field"
            rows={2}
            placeholder="وصف فريد وجذاب يظهر أسفل العنوان في Google..."
            value={form.seo_description}
            onChange={(e) => setField("seo_description", e.target.value)}
          />
        </div>

        <div className="form-grid-2" style={{ marginTop: "12px" }}>
          <div className="form-field">
            <label className="form-label">صورة المشاركة (Open Graph 1200×630)</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input
                className="input-field"
                dir="ltr"
                value={form.seo_og_image_url}
                onChange={(e) => setField("seo_og_image_url", e.target.value)}
              />
              {canManage && (
                <label className="btn btn-ghost" style={{ cursor: "pointer", whiteSpace: "nowrap", margin: 0 }}>
                  <Upload size={14} />
                  <span>{uploadingField === "seo_og_image_url" ? "رفع..." : "رفع"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => void handleUpload("seo_og_image_url", e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
          </div>
          <div className="form-field">
            <label className="form-label">نص Alt لصورة المشاركة</label>
            <input
              className="input-field"
              value={form.seo_og_image_alt}
              onChange={(e) => setField("seo_og_image_alt", e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", marginTop: "12px" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={form.seo_index}
              onChange={(e) => setField("seo_index", e.target.checked)}
            />
            <span>السماح بالفهرسة في محركات البحث (Index — وإدراجها في Sitemap)</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={form.seo_follow}
              onChange={(e) => setField("seo_follow", e.target.checked)}
            />
            <span>تتبع الروابط (Follow)</span>
          </label>
        </div>
      </div>

      {/* Revision History & Rollback */}
      {!isNew && page && page.versions && page.versions.length > 0 && (
        <div className="panel-card" style={{ padding: "18px 20px", margin: 0 }}>
          <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
            <h4 className="panel-title" style={{ fontSize: "15px" }}>
              <History size={16} color="#FFC700" />
              <span>سجل نسخ هذه الصفحة والرجوع لنسخة سابقة</span>
            </h4>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {page.versions.map((v, idx) => (
              <div
                key={v.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <strong>الإصدار #{v.version_number}</strong>
                    {idx === 0 && (
                      <span className="badge-green" style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                        <CheckCircle2 size={11} style={{ marginLeft: "4px" }} />
                        الحالي
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                    {v.note} • {v.created_by_name} • {new Date(v.created_at).toLocaleString("ar-IQ")}
                  </div>
                </div>
                {idx > 0 && canManage && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => void handleRollback(v.id)}
                  >
                    <RotateCcw size={14} />
                    <span>استرجاع</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Branded Live Preview Modal */}
      {previewOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 220,
            background: "rgba(6, 22, 53, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
          onClick={() => setPreviewOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "860px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              color: "#0A2351",
              borderRadius: "22px",
              boxShadow: "0 24px 64px rgba(0,0,0,0.38)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: "#0A2351",
                color: "#FFFFFF",
                padding: "16px 22px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontWeight: 900, fontSize: "15px" }}>معاينة الصفحة قبل النشر</div>
                <div dir="ltr" style={{ fontSize: "12px", color: "#FFC700" }}>{fullUrlPreview}</div>
              </div>
              <button type="button" className="btn btn-yellow" onClick={() => setPreviewOpen(false)}>
                إغلاق المعاينة
              </button>
            </div>
            <div style={{ padding: "28px 30px" }} dir="rtl">
              <div style={{ fontSize: "12.5px", color: "#64748b", marginBottom: "8px" }}>
                الرئيسية / {form.name || "صفحة جديدة"}
              </div>
              <h1 style={{ margin: "0 0 10px", fontSize: "30px", fontWeight: 900, color: "#0A2351" }}>
                {form.h1_title || form.name || "عنوان الصفحة"}
              </h1>
              {form.subtitle && (
                <p style={{ margin: "0 0 14px", fontSize: "15.5px", color: "#475569", lineHeight: 1.8 }}>
                  {form.subtitle}
                </p>
              )}
              {form.last_updated_label && (
                <div style={{ fontSize: "12.5px", color: "#64748b", marginBottom: "16px" }}>
                  آخر تحديث: {form.last_updated_label}
                </div>
              )}
              {form.cover_image_url && (
                <img
                  src={form.cover_image_url}
                  alt={form.cover_image_alt || form.h1_title}
                  style={{ width: "100%", maxHeight: "340px", objectFit: "cover", borderRadius: "16px", marginBottom: "18px" }}
                />
              )}
              <div
                style={{ lineHeight: 1.95, fontSize: "15px", color: "#1e293b" }}
                dangerouslySetInnerHTML={{
                  __html: (form.body_html || "")
                    .replace(/<script[\s\S]*?<\/script>/gi, "")
                    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, ""),
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
