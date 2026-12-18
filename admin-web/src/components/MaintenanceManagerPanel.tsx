import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Eye,
  History,
  Power,
  Save,
  ShieldAlert,
  Upload,
  Wrench,
} from "lucide-react";

import { api } from "../api/client";
import type { AdminMaintenanceBundle, MaintenanceConfig, PublicMaintenancePayload } from "../types/landing";
import { MaintenanceScreen } from "./MaintenanceScreen";

interface MaintenanceManagerPanelProps {
  onToast: (kind: "success" | "error", text: string) => void;
  onStatusChanged?: (bundle: AdminMaintenanceBundle) => void;
}

const MAINT_ACTION_LABELS: Record<string, string> = {
  MAINTENANCE_ENABLED: "تفعيل وضع الصيانة",
  MAINTENANCE_DISABLED: "إيقاف وضع الصيانة",
  MAINTENANCE_UPDATED: "تعديل رسالة أو إعدادات الصيانة",
  MAINTENANCE_SCHEDULED: "تحديث جدولة الصيانة",
  MAINTENANCE_AUTO_DISABLED: "إيقاف تلقائي عند انتهاء وقت الجدولة",
};

function toDateTimeLocalBaghdad(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Format in Asia/Baghdad (+03:00) for datetime-local input
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Baghdad",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return parts.replace(" ", "T");
}

function fromDateTimeLocalBaghdad(localVal: string): string {
  if (!localVal.trim()) return "";
  return `${localVal.trim()}:00+03:00`;
}

export function MaintenanceManagerPanel({ onToast, onStatusChanged }: MaintenanceManagerPanelProps) {
  const [bundle, setBundle] = useState<AdminMaintenanceBundle | null>(null);
  const [cfg, setCfg] = useState<MaintenanceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ targetEnabled: boolean } | null>(null);

  async function loadData(silent = false) {
    if (!silent) setLoading(true);
    try {
      const data = await api.getAdminMaintenance();
      setBundle(data);
      setCfg(structuredClone(data.config));
      onStatusChanged?.(data);
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر تحميل إعدادات وضع الصيانة.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  function updateCfg(updater: (next: MaintenanceConfig) => void) {
    setCfg((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      updater(next);
      return next;
    });
  }

  async function handleSaveSettingsOnly() {
    if (!cfg) return;
    setBusy(true);
    try {
      await api.saveAdminMaintenance(cfg, false);
      onToast("success", "تم حفظ رسالة وإعدادات وجدولة الصيانة بنجاح.");
      await loadData(true);
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر حفظ إعدادات الصيانة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmToggle() {
    if (!cfg || !confirmModal) return;
    setBusy(true);
    try {
      const nextCfg = structuredClone(cfg);
      nextCfg.enabled = confirmModal.targetEnabled;
      if (!confirmModal.targetEnabled) {
        // If turning off manually while a schedule window is active, also disable schedule so system returns immediately
        nextCfg.schedule_enabled = false;
      }
      await api.saveAdminMaintenance(nextCfg, true);
      setConfirmModal(null);
      onToast(
        "success",
        confirmModal.targetEnabled
          ? "تم تفعيل «وضع النظام قيد الصيانة» على الموقع وبوابة المطعم وتطبيقي العميل والمندوب وAPI."
          : "تم إيقاف وضع الصيانة وعاد نظام جيبلي بالكامل للعمل فوراً."
      );
      await loadData(true);
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "فشل تغيير حالة وضع الصيانة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImageUpload(file: File | null | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadAdminLandingMedia(file);
      updateCfg((c) => {
        c.image_url = res.url;
      });
      onToast("success", "تم رفع صورة شاشة الصيانة وضغطها بنجاح — اضغط «حفظ الإعدادات» لتطبيقها.");
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "فشل رفع الصورة.");
    } finally {
      setUploading(false);
    }
  }

  if (loading || !bundle || !cfg) {
    return (
      <div className="panel-card" style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>
        جارٍ تحميل لوحة التحكم بوضع الصيانة...
      </div>
    );
  }

  const previewPayload: PublicMaintenancePayload = {
    active: true,
    title: cfg.title,
    message: cfg.message,
    image_url: cfg.image_url,
    logo_url: cfg.logo_url,
    show_eta: cfg.show_eta,
    show_countdown: cfg.show_countdown,
    eta_iso: cfg.eta_iso || (cfg.schedule_enabled ? cfg.schedule_end_iso : ""),
    retry_after_seconds: cfg.retry_after_seconds,
    contact_whatsapp: cfg.contact_whatsapp,
    contact_email: cfg.contact_email,
    contact_button_label: cfg.contact_button_label,
    social_links: cfg.social_links,
    timezone: "Asia/Baghdad",
  };

  if (previewOpen) {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, overflowY: "auto" }}>
        <MaintenanceScreen
          maintenance={previewPayload}
          previewMode
          onExitPreview={() => setPreviewOpen(false)}
        />
      </div>
    );
  }

  const isCurrentlyActive = bundle.is_active;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}>
      {/* Main Master Switch Banner */}
      <div
        className="panel-card"
        style={{
          padding: "20px",
          margin: 0,
          border: isCurrentlyActive ? "2px solid #EF4444" : "1px solid var(--border-color)",
          background: isCurrentlyActive ? "rgba(239, 68, 68, 0.06)" : undefined,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
              <Wrench size={20} color={isCurrentlyActive ? "#EF4444" : "#FFC700"} />
              <h3 style={{ margin: 0, fontSize: "18px" }}>وضع النظام قيد الصيانة (شامل لكل المنصة)</h3>
              <span
                className={isCurrentlyActive ? "badge-red" : "badge-green"}
                style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: 800 }}
              >
                {isCurrentlyActive ? "مفعّل حالياً (HTTP 503)" : "متوقف (النظام يعمل)"}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.7 }}>
              عند التفعيل يصبح الموقع (`jeebli.duckdns.org` و`/contact`) وبوابة المطعم وتطبيقا العميل والمندوب وAPI قيد الصيانة برسالة موحدة و`HTTP 503`، بينما تبقى لوحة الإدارة متاحة لك فقط بعد تسجيل الدخول وMFA.
            </p>
            <div style={{ marginTop: "8px", fontSize: "12.5px", fontWeight: 700, color: bundle.active_orders_count > 0 ? "#D97706" : "var(--text-secondary)" }}>
              الطلبات النشطة حالياً: <strong>{bundle.active_orders_count}</strong> (تُحفظ دون حذف أو إلغاء تلقائي)
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setPreviewOpen(true)}>
              <Eye size={15} />
              <span>معاينة شاشة الصيانة</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSaveSettingsOnly()}>
              <Save size={15} />
              <span>حفظ الإعدادات</span>
            </button>
            <button
              type="button"
              className={isCurrentlyActive ? "btn btn-yellow" : "btn btn-danger"}
              disabled={busy}
              onClick={() => setConfirmModal({ targetEnabled: !isCurrentlyActive })}
            >
              <Power size={15} />
              <span>{isCurrentlyActive ? "إيقاف وضع الصيانة وإعادة النظام" : "تفعيل وضع النظام قيد الصيانة"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content + Schedule + Contact Editors */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "18px" }}>
        {/* Message, Image, ETA & Countdown */}
        <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
          <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
            <h4 className="panel-title" style={{ fontSize: "15.5px" }}>محتوى شاشة الصيانة والوقت المتوقع</h4>
          </div>

          <div className="form-field">
            <label className="form-label">عنوان رسالة الصيانة</label>
            <input
              className="input-field"
              value={cfg.title}
              onChange={(e) => updateCfg((c) => { c.title = e.target.value; })}
            />
          </div>

          <div className="form-field" style={{ marginTop: "12px" }}>
            <label className="form-label">نص رسالة الصيانة</label>
            <textarea
              className="textarea-field"
              rows={3}
              value={cfg.message}
              onChange={(e) => updateCfg((c) => { c.message = e.target.value; })}
            />
          </div>

          <div className="form-field" style={{ marginTop: "12px" }}>
            <label className="form-label">صورة شاشة الصيانة</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <img
                src={cfg.image_url || "/jeebli-bike.png"}
                alt="معاينة"
                style={{ width: "42px", height: "42px", borderRadius: "10px", objectFit: "contain", background: "#061635", padding: "4px" }}
              />
              <input
                className="input-field"
                dir="ltr"
                value={cfg.image_url}
                onChange={(e) => updateCfg((c) => { c.image_url = e.target.value; })}
              />
              <label className="btn btn-ghost" style={{ cursor: "pointer", whiteSpace: "nowrap", margin: 0 }}>
                <Upload size={14} />
                <span>{uploading ? "رفع..." : "رفع"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => void handleImageUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="form-grid-2" style={{ marginTop: "14px" }}>
            <div className="form-field">
              <label className="form-label">وقت العودة المتوقع (اختياري — بغداد)</label>
              <input
                type="datetime-local"
                className="input-field"
                dir="ltr"
                value={toDateTimeLocalBaghdad(cfg.eta_iso)}
                onChange={(e) => updateCfg((c) => { c.eta_iso = fromDateTimeLocalBaghdad(e.target.value); })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">ترويسة Retry-After (بالثواني)</label>
              <input
                type="number"
                min={60}
                max={86400}
                className="input-field"
                dir="ltr"
                value={cfg.retry_after_seconds}
                onChange={(e) => updateCfg((c) => { c.retry_after_seconds = Number(e.target.value) || 1800; })}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginTop: "12px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfg.show_eta}
                onChange={(e) => updateCfg((c) => { c.show_eta = e.target.checked; })}
              />
              <span>إظهار وقت العودة المتوقع</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfg.show_countdown}
                onChange={(e) => updateCfg((c) => { c.show_countdown = e.target.checked; })}
              />
              <span>إظهار العدّاد التنازلي</span>
            </label>
          </div>
        </div>

        {/* Schedule + Real Support & Social Links */}
        <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
          <div className="panel-header" style={{ marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
            <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
              <CalendarClock size={16} color="#FFC700" />
              <span>الجدولة التلقائية (Asia/Baghdad) ووسائل التواصل</span>
            </h4>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800, fontSize: "13.5px", cursor: "pointer", marginBottom: "10px" }}>
            <input
              type="checkbox"
              checked={cfg.schedule_enabled}
              onChange={(e) => updateCfg((c) => { c.schedule_enabled = e.target.checked; })}
            />
            <span>تفعيل جدولة بدء وانتهاء الصيانة تلقائياً</span>
          </label>

          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">بداية الصيانة (توقيت بغداد)</label>
              <input
                type="datetime-local"
                className="input-field"
                dir="ltr"
                value={toDateTimeLocalBaghdad(cfg.schedule_start_iso)}
                onChange={(e) => updateCfg((c) => { c.schedule_start_iso = fromDateTimeLocalBaghdad(e.target.value); })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">نهاية الصيانة (توقيت بغداد)</label>
              <input
                type="datetime-local"
                className="input-field"
                dir="ltr"
                value={toDateTimeLocalBaghdad(cfg.schedule_end_iso)}
                onChange={(e) => updateCfg((c) => { c.schedule_end_iso = fromDateTimeLocalBaghdad(e.target.value); })}
              />
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "13px", cursor: "pointer", marginTop: "8px" }}>
            <input
              type="checkbox"
              checked={cfg.auto_disable_on_end}
              onChange={(e) => updateCfg((c) => { c.auto_disable_on_end = e.target.checked; })}
            />
            <span>إيقاف وضع الصيانة تلقائياً عند انتهاء الوقت المجدول</span>
          </label>

          <hr style={{ border: "none", borderTop: "1px solid var(--border-color)", margin: "16px 0" }} />

          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">واتساب الدعم (حقيقي فقط — اختياري)</label>
              <input
                className="input-field"
                dir="ltr"
                placeholder="+9647XXXXXXXXX"
                value={cfg.contact_whatsapp}
                onChange={(e) => updateCfg((c) => { c.contact_whatsapp = e.target.value; })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">بريد الدعم (حقيقي فقط — اختياري)</label>
              <input
                className="input-field"
                dir="ltr"
                placeholder="support@jeebli.iq"
                value={cfg.contact_email}
                onChange={(e) => updateCfg((c) => { c.contact_email = e.target.value; })}
              />
            </div>
          </div>

          <div className="form-grid-2" style={{ marginTop: "10px" }}>
            {(["instagram", "facebook", "telegram", "tiktok"] as const).map((sk) => (
              <div key={sk} className="form-field">
                <label className="form-label">رابط {sk}</label>
                <input
                  className="input-field"
                  dir="ltr"
                  placeholder="https://..."
                  value={cfg.social_links[sk] || ""}
                  onChange={(e) => updateCfg((c) => { c.social_links[sk] = e.target.value; })}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Maintenance Audit Log */}
      <div className="panel-card" style={{ padding: "20px", margin: 0 }}>
        <div className="panel-header" style={{ marginBottom: "12px", paddingBottom: "10px", borderBottom: "1px solid var(--border-color)" }}>
          <h4 className="panel-title" style={{ fontSize: "15.5px" }}>
            <History size={16} color="#FFC700" />
            <span>سجل تدقيق وضع الصيانة</span>
          </h4>
        </div>
        {bundle.audit_logs.length === 0 ? (
          <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "13px" }}>
            لا توجد عمليات مسجلة على وضع الصيانة حتى الآن.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {bundle.audit_logs.map((a) => (
              <div key={a.id} style={{ borderBottom: "1px solid var(--border-color)", paddingBottom: "8px", fontSize: "13px" }}>
                <strong>{MAINT_ACTION_LABELS[a.action] || a.action}</strong> — بواسطة: {a.actor_name}
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  {new Date(a.created_at).toLocaleString("ar-IQ", { timeZone: "Asia/Baghdad" })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal (with Active Orders Warning) */}
      {confirmModal && (
        <div className="modal-backdrop" onClick={() => !busy && setConfirmModal(null)}>
          <div className="modal-box" style={{ maxWidth: "500px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
              {confirmModal.targetEnabled ? (
                <ShieldAlert size={24} color="#EF4444" />
              ) : (
                <Power size={24} color="#16A34A" />
              )}
              <h3 style={{ margin: 0 }}>
                {confirmModal.targetEnabled
                  ? "تأكيد تفعيل وضع النظام قيد الصيانة"
                  : "تأكيد إيقاف وضع الصيانة وإعادة النظام"}
              </h3>
            </div>

            {confirmModal.targetEnabled ? (
              <>
                <p style={{ color: "var(--text-secondary)", lineHeight: 1.8, fontSize: "14px" }}>
                  سيتم إيقاف الوصول مؤقتاً لجميع المستخدمين على الموقع الرئيسي وصفحة التواصل وبوابة المطعم وتطبيقي العميل والمندوب وAPI، مع إرجاع <code>HTTP 503</code>. ستبقى لوحة الإدارة مفتوحة لك وحدك لإيقاف الصيانة لاحقاً.
                </p>
                {bundle.active_orders_count > 0 && (
                  <div
                    role="alert"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      background: "rgba(245, 158, 11, 0.14)",
                      border: "1px solid #F59E0B",
                      borderRadius: "12px",
                      padding: "12px",
                      color: "#B45309",
                      fontWeight: 700,
                      fontSize: "13.5px",
                      marginBottom: "14px",
                    }}
                  >
                    <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: "2px" }} />
                    <span>
                      تحذير: يوجد حالياً <strong>{bundle.active_orders_count}</strong> طلب نشط قيد التنفيذ. لن يتم حذف أو إلغاء أي طلب أو بيانات، لكن سيتم منع إنشاء أو قبول أو تغيير حالات الطلبات لحين إيقاف الصيانة.
                    </span>
                  </div>
                )}
              </>
            ) : (
              <p style={{ color: "var(--text-secondary)", lineHeight: 1.8, fontSize: "14px" }}>
                سيعود الموقع الرئيسي وصفحة التواصل وبوابة المطعم وتطبيقا العميل والمندوب وAPI للعمل فوراً بشكل طبيعي.
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirmModal(null)}>
                إلغاء
              </button>
              <button
                type="button"
                className={confirmModal.targetEnabled ? "btn btn-danger" : "btn btn-yellow"}
                disabled={busy}
                onClick={() => void handleConfirmToggle()}
              >
                {busy
                  ? "جارٍ التنفيذ..."
                  : confirmModal.targetEnabled
                  ? "نعم، فعّل وضع الصيانة الآن"
                  : "نعم، أوقف الصيانة وأعد النظام"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
