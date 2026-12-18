import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  Globe,
  History,
  Image as ImageIcon,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
} from "lucide-react";

import { api } from "../api/client";
import type {
  AdminLandingBundle,
  LandingConfig,
  LandingContactMessageRecord,
} from "../types/landing";
import { LandingSitePage } from "./LandingSitePage";

type ManagerTab = "content" | "downloads" | "contact" | "messages" | "versions";

const SECTION_LABELS: Record<string, string> = {
  hero: "القسم الرئيسي (Hero)",
  about: "عن المنصة",
  services: "خدماتنا",
  features: "مزايانا",
  how_it_works: "كيف يعمل جيبلي (3 خطوات)",
  stats: "الإحصائيات الحقيقية",
  faqs: "الأسئلة الشائعة",
  final_cta: "الدعوة الأخيرة لتحميل التطبيقات",
};

export function LandingManagerPage() {
  const [bundle, setBundle] = useState<AdminLandingBundle | null>(null);
  const [draft, setDraft] = useState<LandingConfig | null>(null);
  const [messages, setMessages] = useState<LandingContactMessageRecord[]>([]);
  const [msgCounts, setMsgCounts] = useState({ total: 0, new: 0, read: 0, replied: 0 });
  const [msgFilter, setMsgFilter] = useState<string>("");
  const [tab, setTab] = useState<ManagerTab>("content");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishNote, setPublishNote] = useState("");

  async function loadAll(filterStatus = msgFilter) {
    setLoading(true);
    try {
      const [cfgRes, msgRes] = await Promise.all([
        api.getAdminLandingConfig(),
        api.getAdminLandingMessages(filterStatus || undefined),
      ]);
      setBundle(cfgRes);
      setDraft(structuredClone(cfgRes.draft));
      setMessages(msgRes.items);
      setMsgCounts(msgRes.counts);
    } catch (e) {
      setNotice({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر تحميل إعدادات إدارة الصفحة.",
      });
    } finally {
      setLoading(false);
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
    setNotice(null);
    try {
      const res = await api.saveAdminLandingDraft(draft);
      setDraft(structuredClone(res.draft));
      setNotice({ type: "ok", text: "تم حفظ المسودة بنجاح (يمكنك المعاينة قبل النشر)." });
      await loadAll();
    } catch (e) {
      setNotice({ type: "err", text: e instanceof Error ? e.message : "فشل حفظ المسودة." });
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!draft) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.publishAdminLanding(draft, publishNote.trim());
      setPublishNote("");
      setNotice({
        type: "ok",
        text: `تم نشر الإصدار #${res.version_number} بنجاح وظهرت التغييرات فوراً على الموقع.`,
      });
      await loadAll();
    } catch (e) {
      setNotice({ type: "err", text: e instanceof Error ? e.message : "فشل نشر التغييرات." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(versionId?: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.rollbackAdminLanding(versionId);
      setNotice({
        type: "ok",
        text: `تم استرجاع النسخة #${res.restored_from_version} ونشرها كإصدار #${res.version_number}.`,
      });
      await loadAll();
    } catch (e) {
      setNotice({ type: "err", text: e instanceof Error ? e.message : "تعذر الرجوع للنسخة السابقة." });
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
    setNotice(null);
    try {
      const res = await api.uploadAdminLandingMedia(file);
      onUrl(res.url);
      setNotice({ type: "ok", text: "تم رفع الصورة وضغطها بنجاح (احفظ المسودة أو انشر للتطبيق)." });
    } catch (e) {
      setNotice({ type: "err", text: e instanceof Error ? e.message : "فشل رفع الصورة." });
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleUpdateMessage(id: string, status: "NEW" | "READ" | "REPLIED", admin_note?: string) {
    try {
      await api.updateAdminLandingMessage(id, { status, admin_note });
      await loadAll();
    } catch (e) {
      setNotice({ type: "err", text: e instanceof Error ? e.message : "تعذر تحديث حالة الرسالة." });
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
      <div className="panel-card" style={{ padding: "32px", textAlign: "center" }}>
        جارٍ تحميل لوحة إدارة الصفحة الرئيسية...
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Top Action Header */}
      <div className="panel-card" style={{ padding: "20px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "14px" }}>
          <div>
            <h2 style={{ margin: "0 0 4px", display: "flex", alignItems: "center", gap: "8px" }}>
              <Globe size={22} />
              <span>إدارة الصفحة الرئيسية وصفحة التواصل وتحميل التطبيقات</span>
            </h2>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13px" }}>
              الإصدار المنشور حالياً: <strong>#{bundle.published_version || "الافتراضي"}</strong> • الرسائل الجديدة:{" "}
              <strong>{msgCounts.new}</strong>
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            <input
              type="text"
              placeholder="ملاحظة النشر (اختياري)"
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
              style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid var(--border-color)", minWidth: "180px" }}
            />
            <button type="button" className="btn" disabled={busy} onClick={() => setPreviewOpen(true)}>
              <Eye size={16} />
              <span>معاينة قبل النشر</span>
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void handleSaveDraft()}>
              <Save size={16} />
              <span>حفظ مسودة</span>
            </button>
            <button type="button" className="btn btn-yellow" disabled={busy} onClick={() => void handlePublish()}>
              <Send size={16} />
              <span>نشر التغييرات</span>
            </button>
            {bundle.versions.length >= 2 && (
              <button type="button" className="btn" disabled={busy} onClick={() => void handleRollback()}>
                <RotateCcw size={16} />
                <span>الرجوع للنسخة السابقة</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            style={{
              marginTop: "14px",
              padding: "10px 14px",
              borderRadius: "10px",
              fontWeight: 700,
              fontSize: "13.5px",
              background: notice.type === "ok" ? "rgba(22,163,74,0.14)" : "rgba(239,68,68,0.14)",
              color: notice.type === "ok" ? "#16a34a" : "#ef4444",
            }}
          >
            {notice.text}
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "16px" }}>
          {(
            [
              { id: "content", label: "الهوية والأقسام والنصوص", icon: Globe },
              { id: "downloads", label: "نافذة تحميل التطبيقات وQR", icon: Download },
              { id: "contact", label: "بيانات وصفحة تواصل معنا", icon: Mail },
              { id: "messages", label: `رسائل التواصل (${msgCounts.new} جديدة)`, icon: CheckCircle2 },
              { id: "versions", label: "النسخ وسجل التدقيق", icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={tab === t.id ? "btn btn-yellow" : "btn"}
                onClick={() => setTab(t.id)}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Brand, SEO, Sections Order/Visibility & Content */}
      {tab === "content" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
          <div className="panel-card" style={{ padding: "20px" }}>
            <h3 style={{ marginTop: 0 }}>الهوية والألوان والصور وSEO</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label>
                اسم المنصة (عربي)
                <input
                  className="input"
                  value={draft.brand.name_ar}
                  onChange={(e) => updateDraft((d) => { d.brand.name_ar = e.target.value; })}
                />
              </label>
              <label>
                الشعار النصي
                <input
                  className="input"
                  value={draft.brand.tagline_ar}
                  onChange={(e) => updateDraft((d) => { d.brand.tagline_ar = e.target.value; })}
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                <label>
                  اللون الكحلي
                  <input
                    type="color"
                    value={draft.brand.primary_color}
                    onChange={(e) => updateDraft((d) => { d.brand.primary_color = e.target.value; })}
                    style={{ width: "100%", height: "38px" }}
                  />
                </label>
                <label>
                  اللون الثانوي
                  <input
                    type="color"
                    value={draft.brand.secondary_color}
                    onChange={(e) => updateDraft((d) => { d.brand.secondary_color = e.target.value; })}
                    style={{ width: "100%", height: "38px" }}
                  />
                </label>
                <label>
                  اللون الأصفر
                  <input
                    type="color"
                    value={draft.brand.accent_color}
                    onChange={(e) => updateDraft((d) => { d.brand.accent_color = e.target.value; })}
                    style={{ width: "100%", height: "38px" }}
                  />
                </label>
              </div>

              {(
                [
                  { key: "logo_url", label: "شعار المنصة (Logo)" },
                  { key: "rider_image_url", label: "صورة سائق التوصيل في القسم الرئيسي" },
                  { key: "og_image_url", label: "صورة المشاركة (OG Image)" },
                ] as const
              ).map((imgField) => (
                <div key={imgField.key} style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "10px" }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 700, marginBottom: "6px" }}>{imgField.label}</div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input
                      className="input"
                      value={draft.brand[imgField.key]}
                      onChange={(e) => updateDraft((d) => { d.brand[imgField.key] = e.target.value; })}
                    />
                    <label className="btn" style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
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

              <label>
                عنوان SEO
                <input
                  className="input"
                  value={draft.seo.title}
                  onChange={(e) => updateDraft((d) => { d.seo.title = e.target.value; })}
                />
              </label>
              <label>
                وصف SEO
                <textarea
                  className="input"
                  rows={2}
                  value={draft.seo.description}
                  onChange={(e) => updateDraft((d) => { d.seo.description = e.target.value; })}
                />
              </label>
              <label>
                الرابط القانوني (Canonical URL)
                <input
                  className="input"
                  dir="ltr"
                  value={draft.seo.canonical_url}
                  onChange={(e) => updateDraft((d) => { d.seo.canonical_url = e.target.value; })}
                />
              </label>
            </div>
          </div>

          <div className="panel-card" style={{ padding: "20px" }}>
            <h3 style={{ marginTop: 0 }}>ترتيب وإظهار/إخفاء الأقسام</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "18px" }}>
              {draft.section_order.map((secKey, idx) => (
                <div
                  key={secKey}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={draft.sections_visibility[secKey] !== false}
                      onChange={(e) =>
                        updateDraft((d) => {
                          d.sections_visibility[secKey] = e.target.checked;
                        })
                      }
                    />
                    <span>{SECTION_LABELS[secKey] || secKey}</span>
                  </label>
                  <div style={{ display: "flex", gap: "4px" }}>
                    <button type="button" className="btn" onClick={() => moveSection(idx, -1)} aria-label="أعلى">
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className="btn" onClick={() => moveSection(idx, 1)} aria-label="أسفل">
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <h3 style={{ marginTop: "8px" }}>القسم الرئيسي (Hero) وعن المنصة</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label>
                نص زر التحميل العلوي
                <input
                  className="input"
                  value={draft.navbar.download_button_label}
                  onChange={(e) => updateDraft((d) => { d.navbar.download_button_label = e.target.value; })}
                />
              </label>
              <label>
                عنوان القسم الرئيسي
                <input
                  className="input"
                  value={draft.hero.title}
                  onChange={(e) => updateDraft((d) => { d.hero.title = e.target.value; })}
                />
              </label>
              <label>
                الوصف التعريفي للقسم الرئيسي
                <textarea
                  className="input"
                  rows={3}
                  value={draft.hero.subtitle}
                  onChange={(e) => updateDraft((d) => { d.hero.subtitle = e.target.value; })}
                />
              </label>
              <label>
                عنوان قسم «عن المنصة»
                <input
                  className="input"
                  value={draft.about.title}
                  onChange={(e) => updateDraft((d) => { d.about.title = e.target.value; })}
                />
              </label>
              <label>
                نص «عن المنصة»
                <textarea
                  className="input"
                  rows={3}
                  value={draft.about.body}
                  onChange={(e) => updateDraft((d) => { d.about.body = e.target.value; })}
                />
              </label>
            </div>
          </div>

          {/* Real Stats & FAQs Editor */}
          <div className="panel-card" style={{ padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>الإحصائيات الحقيقية (تظهر فقط عند الإضافة والتفعيل)</h3>
              <button
                type="button"
                className="btn"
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
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
              {draft.stats.items.map((st, idx) => (
                <div key={idx} style={{ display: "flex", gap: "8px" }}>
                  <input
                    className="input"
                    placeholder="القيمة (مثلاً: 15+)"
                    value={st.value}
                    onChange={(e) => updateDraft((d) => { d.stats.items[idx].value = e.target.value; })}
                  />
                  <input
                    className="input"
                    placeholder="الوصف (مثلاً: مطعم شريك)"
                    value={st.label}
                    onChange={(e) => updateDraft((d) => { d.stats.items[idx].label = e.target.value; })}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => updateDraft((d) => { d.stats.items.splice(idx, 1); })}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
              <h3 style={{ margin: 0 }}>الأسئلة الشائعة</h3>
              <button
                type="button"
                className="btn"
                onClick={() => updateDraft((d) => { d.faqs.items.push({ question: "", answer: "" }); })}
              >
                <Plus size={14} />
                <span>إضافة سؤال</span>
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
              {draft.faqs.items.map((faq, idx) => (
                <div key={idx} style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "10px" }}>
                  <input
                    className="input"
                    placeholder="السؤال"
                    value={faq.question}
                    onChange={(e) => updateDraft((d) => { d.faqs.items[idx].question = e.target.value; })}
                  />
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="الإجابة"
                    style={{ marginTop: "6px" }}
                    value={faq.answer}
                    onChange={(e) => updateDraft((d) => { d.faqs.items[idx].answer = e.target.value; })}
                  />
                  <button
                    type="button"
                    className="btn"
                    style={{ marginTop: "6px" }}
                    onClick={() => updateDraft((d) => { d.faqs.items.splice(idx, 1); })}
                  >
                    <Trash2 size={14} />
                    <span>حذف</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Services, Features, Steps & Footer */}
          <div className="panel-card" style={{ padding: "20px" }}>
            <h3 style={{ marginTop: 0 }}>الخدمات والمزايا والخطوات والتذييل</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label>
                عنوان قسم الخدمات
                <input
                  className="input"
                  value={draft.services.title}
                  onChange={(e) => updateDraft((d) => { d.services.title = e.target.value; })}
                />
              </label>
              <label>
                عنوان قسم المزايا
                <input
                  className="input"
                  value={draft.features.title}
                  onChange={(e) => updateDraft((d) => { d.features.title = e.target.value; })}
                />
              </label>
              <label>
                عنوان الدعوة الأخيرة لتحميل التطبيقات
                <input
                  className="input"
                  value={draft.final_cta.title}
                  onChange={(e) => updateDraft((d) => { d.final_cta.title = e.target.value; })}
                />
              </label>
              <label>
                وصف التذييل
                <textarea
                  className="input"
                  rows={2}
                  value={draft.footer.description}
                  onChange={(e) => updateDraft((d) => { d.footer.description = e.target.value; })}
                />
              </label>
              <label>
                نص حقوق النشر
                <input
                  className="input"
                  value={draft.footer.copyright}
                  onChange={(e) => updateDraft((d) => { d.footer.copyright = e.target.value; })}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Download Modal & App Links + QR */}
      {tab === "downloads" && (
        <div className="panel-card" style={{ padding: "20px" }}>
          <h3 style={{ marginTop: 0 }}>إدارة نافذة تحميل التطبيقات وروابط المتاجر وQR</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "18px" }}>
            <label>
              عنوان النافذة المنبثقة
              <input
                className="input"
                value={draft.download_modal.title}
                onChange={(e) => updateDraft((d) => { d.download_modal.title = e.target.value; })}
              />
            </label>
            <label>
              النص التعريفي للنافذة
              <input
                className="input"
                value={draft.download_modal.subtitle}
                onChange={(e) => updateDraft((d) => { d.download_modal.subtitle = e.target.value; })}
              />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "18px" }}>
            {(["customer_app", "rider_app"] as const).map((appKey) => {
              const app = draft.download_modal[appKey];
              return (
                <div key={appKey} style={{ border: "1px solid var(--border-color)", borderRadius: "14px", padding: "16px" }}>
                  <h4 style={{ marginTop: 0 }}>{appKey === "customer_app" ? "بطاقة تطبيق العميل" : "بطاقة تطبيق المندوب"}</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <label>
                      الاسم
                      <input
                        className="input"
                        value={app.name}
                        onChange={(e) => updateDraft((d) => { d.download_modal[appKey].name = e.target.value; })}
                      />
                    </label>
                    <label>
                      الوصف
                      <textarea
                        className="input"
                        rows={2}
                        value={app.description}
                        onChange={(e) => updateDraft((d) => { d.download_modal[appKey].description = e.target.value; })}
                      />
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                      <label>
                        الإصدار
                        <input
                          className="input"
                          value={app.version}
                          onChange={(e) => updateDraft((d) => { d.download_modal[appKey].version = e.target.value; })}
                        />
                      </label>
                      <label>
                        حجم الملف
                        <input
                          className="input"
                          value={app.file_size}
                          onChange={(e) => updateDraft((d) => { d.download_modal[appKey].file_size = e.target.value; })}
                        />
                      </label>
                    </div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <input
                        className="input"
                        value={app.image_url}
                        onChange={(e) => updateDraft((d) => { d.download_modal[appKey].image_url = e.target.value; })}
                      />
                      <label className="btn" style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
                        <ImageIcon size={14} />
                        <span>رفع أيقونة</span>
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

                    {(
                      [
                        { k: "google_play", label: "رابط Google Play" },
                        { k: "apk", label: "رابط APK مباشر" },
                        { k: "app_store", label: "رابط App Store" },
                      ] as const
                    ).map((st) => (
                      <div key={st.k} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={app.links[st.k].enabled}
                          onChange={(e) =>
                            updateDraft((d) => { d.download_modal[appKey].links[st.k].enabled = e.target.checked; })
                          }
                        />
                        <input
                          className="input"
                          dir="ltr"
                          placeholder={st.label}
                          value={app.links[st.k].url}
                          onChange={(e) =>
                            updateDraft((d) => { d.download_modal[appKey].links[st.k].url = e.target.value; })
                          }
                        />
                      </div>
                    ))}

                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={app.qr_enabled}
                        onChange={(e) =>
                          updateDraft((d) => { d.download_modal[appKey].qr_enabled = e.target.checked; })
                        }
                      />
                      <span>توليد وعرض QR Code تلقائياً عند توفر رابط مفعّل</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Contact Page Config */}
      {tab === "contact" && (
        <div className="panel-card" style={{ padding: "20px", maxWidth: "760px" }}>
          <h3 style={{ marginTop: 0 }}>إعدادات صفحة «تواصل معنا» (اترك أي حقل فارغاً لإخفائه)</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <label>
              عنوان الصفحة
              <input className="input" value={draft.contact.title} onChange={(e) => updateDraft((d) => { d.contact.title = e.target.value; })} />
            </label>
            <label>
              الوصف
              <textarea className="input" rows={2} value={draft.contact.subtitle} onChange={(e) => updateDraft((d) => { d.contact.subtitle = e.target.value; })} />
            </label>
            <label>
              رقم الهاتف الرسمي
              <input className="input" dir="ltr" value={draft.contact.phone} onChange={(e) => updateDraft((d) => { d.contact.phone = e.target.value; })} />
            </label>
            <label>
              رقم واتساب الرسمي
              <input className="input" dir="ltr" value={draft.contact.whatsapp} onChange={(e) => updateDraft((d) => { d.contact.whatsapp = e.target.value; })} />
            </label>
            <label>
              البريد الإلكتروني الرسمي
              <input className="input" dir="ltr" value={draft.contact.email} onChange={(e) => updateDraft((d) => { d.contact.email = e.target.value; })} />
            </label>
            <label>
              العنوان الحقيقي
              <input className="input" value={draft.contact.address} onChange={(e) => updateDraft((d) => { d.contact.address = e.target.value; })} />
            </label>
            <label>
              ساعات العمل
              <input className="input" value={draft.contact.working_hours} onChange={(e) => updateDraft((d) => { d.contact.working_hours = e.target.value; })} />
            </label>
            <label>
              رابط الموقع على الخريطة (Google Maps URL حقيقي فقط)
              <input className="input" dir="ltr" value={draft.contact.map_url} onChange={(e) => updateDraft((d) => { d.contact.map_url = e.target.value; })} />
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: Incoming Contact Messages */}
      {tab === "messages" && (
        <div className="panel-card" style={{ padding: "20px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
            <h3 style={{ margin: 0 }}>رسائل نموذج «تواصل معنا»</h3>
            <div style={{ display: "flex", gap: "6px" }}>
              {[
                { k: "", label: `الكل (${msgCounts.total})` },
                { k: "NEW", label: `جديدة (${msgCounts.new})` },
                { k: "READ", label: `مقروءة (${msgCounts.read})` },
                { k: "REPLIED", label: `تم الرد (${msgCounts.replied})` },
              ].map((f) => (
                <button
                  key={f.k}
                  type="button"
                  className={msgFilter === f.k ? "btn btn-yellow" : "btn"}
                  onClick={() => {
                    setMsgFilter(f.k);
                    void loadAll(f.k);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {messages.length === 0 ? (
            <p style={{ color: "var(--text-secondary)" }}>لا توجد رسائل مطابقة حالياً.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {messages.map((m) => (
                <div key={m.id} style={{ border: "1px solid var(--border-color)", borderRadius: "12px", padding: "14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                    <strong>{m.subject} — {m.full_name}</strong>
                    <span className="badge">{m.status === "NEW" ? "جديدة" : m.status === "READ" ? "مقروءة" : "تم الرد"}</span>
                  </div>
                  <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", margin: "4px 0 8px" }}>
                    التواصل: {m.contact_value} • {new Date(m.created_at).toLocaleString("ar-IQ")}
                  </div>
                  <p style={{ margin: "0 0 10px", whiteSpace: "pre-wrap" }}>{m.message}</p>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button type="button" className="btn" onClick={() => void handleUpdateMessage(m.id, "READ")}>
                      تعليم كمقروءة
                    </button>
                    <button type="button" className="btn btn-yellow" onClick={() => void handleUpdateMessage(m.id, "REPLIED")}>
                      تعليم كتم الرد
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Versions & Audit Log */}
      {tab === "versions" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "18px" }}>
          <div className="panel-card" style={{ padding: "20px" }}>
            <h3 style={{ marginTop: 0 }}>النسخ المنشورة (إمكانية الرجوع الفوري)</h3>
            {bundle.versions.length === 0 ? (
              <p style={{ color: "var(--text-secondary)" }}>لم يُنشر أي إصدار مخصص بعد.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {bundle.versions.map((v) => (
                  <div key={v.id} style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <div>
                      <strong>الإصدار #{v.version_number}</strong> ({v.status === "PUBLISHED" ? "المنشور حالياً" : "مؤرشف"})
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        {v.note} • بواسطة: {v.created_by_name} • {new Date(v.created_at).toLocaleString("ar-IQ")}
                      </div>
                    </div>
                    {v.status !== "PUBLISHED" && (
                      <button type="button" className="btn" disabled={busy} onClick={() => void handleRollback(v.id)}>
                        <RotateCcw size={14} />
                        <span>استرجاع</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel-card" style={{ padding: "20px" }}>
            <h3 style={{ marginTop: 0 }}>سجل التدقيق لتعديلات الصفحة</h3>
            {bundle.audit_logs.length === 0 ? (
              <p style={{ color: "var(--text-secondary)" }}>لا توجد سجلات تعديل بعد.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {bundle.audit_logs.map((a) => (
                  <div key={a.id} style={{ borderBottom: "1px solid var(--border-color)", paddingBottom: "8px", fontSize: "13px" }}>
                    <strong>{a.action}</strong> — {a.actor_name}
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      {new Date(a.created_at).toLocaleString("ar-IQ")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
