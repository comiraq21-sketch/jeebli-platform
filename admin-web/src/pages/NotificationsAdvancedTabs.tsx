import React, { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Play, Save, Sparkles, Trash2, Zap } from "lucide-react";
import { getStoredAuth } from "../api/client";

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  "/api/v1";

export interface ScheduledCampaignItem {
  id: string;
  title_ar: string;
  body_ar: string;
  channel: string;
  audience_segment: string;
  city_name: string;
  zone_id: string;
  zone_name: string;
  priority: string;
  action_url: string;
  image_url: string;
  scheduled_for: string;
  status: "PENDING" | "SENT";
  sent_count: number;
  sent_at?: string;
}

export interface AutoTriggerRule {
  key: string;
  label_ar: string;
  desc_ar: string;
  enabled: boolean;
  channel: "PUSH" | "IN_APP" | "SMS";
  title_ar: string;
  body_ar: string;
  action_url: string;
}

async function notifFetch<T>(path: string, opts: { method?: string; body?: unknown; isFormData?: boolean } = {}): Promise<T> {
  const auth = getStoredAuth();
  const headers: Record<string, string> = {};
  if (auth?.access) headers["Authorization"] = `Bearer ${auth.access}`;
  if (!opts.isFormData) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body ? (opts.isFormData ? (opts.body as FormData) : JSON.stringify(opts.body)) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json?.error?.message || json?.detail || "حدث خطأ في الاتصال بالخادم.");
  }
  return (json.data ?? json) as T;
}

export async function uploadNotificationImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await notifFetch<{ url: string }>("/notifications/admin/media/", {
    method: "POST",
    body: fd,
    isFormData: true,
  });
  return res.url;
}

export async function sendAdvancedBroadcast(payload: {
  audience_segment: string;
  city_name?: string;
  zone_id?: string;
  zone_name?: string;
  user_ids?: string[];
  channel: "PUSH" | "IN_APP" | "SMS";
  priority: "NORMAL" | "HIGH" | "URGENT";
  action_url?: string;
  image_url?: string;
  title_ar: string;
  body_ar: string;
  scheduled_for?: string;
}) {
  return notifFetch<{ scheduled: boolean; sent_count?: number; batch_id?: string; item?: ScheduledCampaignItem }>(
    "/notifications/admin/broadcast-advanced/",
    { method: "POST", body: payload }
  );
}

export const ScheduledCampaignsTab: React.FC<{
  onToast: (kind: "success" | "error", text: string) => void;
  onRefreshParent: () => void;
}> = ({ onToast, onRefreshParent }) => {
  const [items, setItems] = useState<ScheduledCampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await notifFetch<ScheduledCampaignItem[]>("/notifications/admin/scheduled/");
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر تحميل الحملات المجدولة.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  async function handleSendNow(id: string) {
    setBusyId(id);
    try {
      const res = await notifFetch<{ sent_count: number }>(`/notifications/admin/scheduled/${id}/`, { method: "POST" });
      onToast("success", `تم إرسال الحملة المجدولة الآن إلى ${res.sent_count} مستلم ✅`);
      await load();
      onRefreshParent();
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر إرسال الحملة.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("هل تريد حذف/إلغاء هذه الحملة المجدولة؟")) return;
    setBusyId(id);
    try {
      await notifFetch(`/notifications/admin/scheduled/${id}/`, { method: "DELETE" });
      onToast("success", "تم حذف الحملة المجدولة.");
      await load();
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر الحذف.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="panel-card" style={{ padding: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <CalendarClock size={18} color="#FFC700" />
          <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>
            الحملات المجدولة تلقائياً ({items.length})
          </h3>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>
          تحديث القائمة
        </button>
      </div>

      {loading ? (
        <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>جاري التحميل...</div>
      ) : items.length === 0 ? (
        <div style={{ padding: "32px", textAlign: "center", color: "var(--text-secondary)" }}>
          لا توجد حملات مجدولة حالياً. يمكنك جدولة أي حملة من تبويب «إرسال وبث للمستخدمين».
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>الإشعار والصورة</th>
                <th>الزون / الجمهور</th>
                <th>موعد الإرسال</th>
                <th>التوجيه (Deep Link)</th>
                <th>الحالة</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      {it.image_url && (
                        <img
                          src={it.image_url}
                          alt=""
                          style={{ width: 44, height: 34, borderRadius: 8, objectFit: "cover" }}
                        />
                      )}
                      <div>
                        <div style={{ fontWeight: 800 }}>{it.title_ar}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {it.body_ar}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{it.audience_segment}</div>
                    {it.zone_name && <span className="status-badge badge-info">زون: {it.zone_name}</span>}
                  </td>
                  <td style={{ direction: "ltr", fontSize: "12px", fontWeight: 700 }}>
                    {new Date(it.scheduled_for).toLocaleString("ar-IQ")}
                  </td>
                  <td style={{ direction: "ltr", fontSize: "11.5px" }}>{it.action_url || "—"}</td>
                  <td>
                    <span className={`status-badge ${it.status === "SENT" ? "badge-success" : "badge-warning"}`}>
                      {it.status === "SENT" ? `تم الإرسال (${it.sent_count})` : "مجدولة بالانتظار"}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "6px" }}>
                      {it.status === "PENDING" && (
                        <button
                          type="button"
                          className="btn btn-yellow"
                          style={{ padding: "5px 10px", fontSize: "11.5px" }}
                          disabled={busyId === it.id}
                          onClick={() => void handleSendNow(it.id)}
                        >
                          <Play size={13} /> إرسال الآن
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "5px 8px", color: "#DC2626" }}
                        disabled={busyId === it.id}
                        onClick={() => void handleDelete(it.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const AutoTriggersTab: React.FC<{
  onToast: (kind: "success" | "error", text: string) => void;
}> = ({ onToast }) => {
  const [rules, setRules] = useState<AutoTriggerRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const data = await notifFetch<AutoTriggerRule[]>("/notifications/admin/auto-triggers/");
        setRules(Array.isArray(data) ? data : []);
      } catch (e) {
        onToast("error", e instanceof Error ? e.message : "تعذر تحميل قواعد الإشعارات التلقائية.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const saved = await notifFetch<AutoTriggerRule[]>("/notifications/admin/auto-triggers/", {
        method: "PUT",
        body: { triggers: rules },
      });
      setRules(saved);
      onToast("success", "تم حفظ قواعد الإشعارات التلقائية وتفعيلها فوراً ✅");
    } catch (e) {
      onToast("error", e instanceof Error ? e.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel-card" style={{ padding: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
        <div>
          <h3 style={{ margin: "0 0 4px", fontSize: "15.5px", fontWeight: 900, display: "flex", alignItems: "center", gap: "8px" }}>
            <Zap size={18} color="#FFC700" />
            <span>الإشعارات التلقائية للأحداث (Auto-Triggers)</span>
          </h3>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--text-secondary)" }}>
            تُرسل تلقائياً لحظة وقوع الحدث (متغيرات متاحة: <code>{"{name}"}</code>، <code>{"{order_number}"}</code>، <code>{"{store_name}"}</code>، <code>{"{plan_name}"}</code>).
          </p>
        </div>
        <button type="button" className="btn btn-yellow" disabled={saving} onClick={() => void handleSave()}>
          <Save size={15} /> {saving ? "جاري الحفظ..." : "حفظ الإشعارات التلقائية"}
        </button>
      </div>

      {loading ? (
        <div style={{ padding: "28px", textAlign: "center", color: "var(--text-secondary)" }}>جاري التحميل...</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "14px" }}>
          {rules.map((r, idx) => (
            <div
              key={r.key}
              style={{
                padding: "14px",
                borderRadius: "14px",
                border: r.enabled ? "1.5px solid rgba(255,199,0,0.6)" : "1px solid var(--border-subtle)",
                background: "var(--bg-surface, #FFFFFF)",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <div>
                  <div style={{ fontWeight: 900, fontSize: "13.5px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Sparkles size={14} color={r.enabled ? "#F59E0B" : "#94A3B8"} />
                    <span>{r.label_ar}</span>
                  </div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{r.desc_ar}</div>
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: 800, fontSize: "12px" }}>
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    onChange={(e) =>
                      setRules((prev) => prev.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x)))
                    }
                  />
                  <span>{r.enabled ? "مفعّل" : "متوقف"}</span>
                </label>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "11.5px" }}>عنوان الإشعار</label>
                <input
                  className="form-control"
                  value={r.title_ar}
                  onChange={(e) =>
                    setRules((prev) => prev.map((x, i) => (i === idx ? { ...x, title_ar: e.target.value } : x)))
                  }
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: "11.5px" }}>نص الإشعار</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={r.body_ar}
                  onChange={(e) =>
                    setRules((prev) => prev.map((x, i) => (i === idx ? { ...x, body_ar: e.target.value } : x)))
                  }
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="form-label" style={{ fontSize: "11.5px" }}>القناة</label>
                  <select
                    className="form-control"
                    value={r.channel}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, channel: e.target.value as AutoTriggerRule["channel"] } : x))
                      )
                    }
                  >
                    <option value="IN_APP">داخل التطبيق</option>
                    <option value="PUSH">إشعار فوري (Push)</option>
                    <option value="SMS">رسالة SMS</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: "11.5px" }}>التوجيه (Deep Link)</label>
                  <select
                    className="form-control"
                    value={r.action_url}
                    onChange={(e) =>
                      setRules((prev) => prev.map((x, i) => (i === idx ? { ...x, action_url: e.target.value } : x)))
                    }
                  >
                    <option value="">بدون توجيه</option>
                    <option value="jeebli://offers">العروض والكوبونات</option>
                    <option value="jeebli://orders">طلباتي</option>
                    <option value="jeebli://vip">جيبلي بلس VIP</option>
                    <option value="jeebli://cart">سلة المشتريات</option>
                    <option value="jeebli://wallet">المحفظة</option>
                  </select>
                </div>
              </div>

              <div style={{ fontSize: "11px", color: "#059669", display: "flex", alignItems: "center", gap: "4px" }}>
                <CheckCircle2 size={12} /> يعمل تلقائياً مع تطبيق الهاتف والخادم
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
