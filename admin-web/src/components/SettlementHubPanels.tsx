import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bike,
  Building2,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from "lucide-react";

import type {
  MerchantPayableRecord,
  RiderCashDueRecord,
  SettlementChannelsConfig,
  SettlementHubPayload,
} from "../types/api";

const fmtIqd = (n: number) => `${Number(n || 0).toLocaleString("en-US")} د.ع`;

const PAY_MODE_META: Record<
  RiderCashDueRecord["pay_mode"],
  { label: string; bg: string; color: string }
> = {
  PER_ORDER: { label: "بالطلب (حسب المسافة)", bg: "#EFF6FF", color: "#1D4ED8" },
  MONTHLY_SALARY: { label: "راتب شهري ثابت", bg: "#FEF3C7", color: "#92400E" },
  HYBRID: { label: "مختلط (راتب + طلب)", bg: "#EDE9FE", color: "#6D28D9" },
};

const DEPOSIT_METHOD_AR: Record<string, string> = {
  CASH_OFFICE: "نقداً في المكتب",
  WHATSAPP: "اتفاق واتساب",
  ZAIN_CASH: "زين كاش (ZainCash)",
  BANK_TRANSFER: "تحويل مصرفي",
};

interface SettlementHubPanelsProps {
  activeSection: "rider_dues" | "merchant_payouts" | "channels_settings";
  hub: SettlementHubPayload;
  saving: boolean;
  onSaveConfig: (cfg: SettlementChannelsConfig) => Promise<void>;
  onSaveRiderOverride: (payload: {
    rider_id: string;
    pay_mode: "PER_ORDER" | "MONTHLY_SALARY" | "HYBRID";
    monthly_salary_iqd: number;
    cash_limit_iqd: number;
  }) => Promise<void>;
  onRecordRiderDeposit: (payload: {
    rider_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "WHATSAPP" | "ZAIN_CASH" | "BANK_TRANSFER";
    reference: string;
    note: string;
  }) => Promise<void>;
  onRecordMerchantPayout: (payload: {
    store_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "ZAIN_CASH" | "BANK_TRANSFER" | "WHATSAPP";
    reference: string;
    note: string;
  }) => Promise<void>;
}

export const SettlementHubPanels: React.FC<SettlementHubPanelsProps> = ({
  activeSection,
  hub,
  saving,
  onSaveConfig,
  onSaveRiderOverride,
  onRecordRiderDeposit,
  onRecordMerchantPayout,
}) => {
  const [riderSearch, setRiderSearch] = useState("");
  const [merchantSearch, setMerchantSearch] = useState("");

  // Local editable copy of config
  const [cfgDraft, setCfgDraft] = useState<SettlementChannelsConfig>(hub.config);
  React.useEffect(() => {
    setCfgDraft(hub.config);
  }, [hub.config]);

  // Rider Deposit Modal
  const [depositRider, setDepositRider] = useState<RiderCashDueRecord | null>(null);
  const [depAmount, setDepAmount] = useState("");
  const [depMethod, setDepMethod] = useState<"CASH_OFFICE" | "WHATSAPP" | "ZAIN_CASH" | "BANK_TRANSFER">("CASH_OFFICE");
  const [depRef, setDepRef] = useState("");
  const [depNote, setDepNote] = useState("");

  // Rider Pay-Mode & Cash-Limit Modal
  const [overrideRider, setOverrideRider] = useState<RiderCashDueRecord | null>(null);
  const [ovPayMode, setOvPayMode] = useState<"PER_ORDER" | "MONTHLY_SALARY" | "HYBRID">("PER_ORDER");
  const [ovSalary, setOvSalary] = useState("0");
  const [ovLimit, setOvLimit] = useState("150000");

  // Merchant Payout Modal
  const [payoutStore, setPayoutStore] = useState<MerchantPayableRecord | null>(null);
  const [poAmount, setPoAmount] = useState("");
  const [poMethod, setPoMethod] = useState<"CASH_OFFICE" | "ZAIN_CASH" | "BANK_TRANSFER" | "WHATSAPP">("CASH_OFFICE");
  const [revealFinancePhones, setRevealFinancePhones] = useState(false);
  const [poRef, setPoRef] = useState("");
  const [poNote, setPoNote] = useState("");

  const filteredRiders = useMemo(() => {
    const q = riderSearch.trim().toLowerCase();
    if (!q) return hub.rider_dues;
    return hub.rider_dues.filter(
      (r) => r.full_name.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q)
    );
  }, [hub.rider_dues, riderSearch]);

  const filteredMerchants = useMemo(() => {
    const q = merchantSearch.trim().toLowerCase();
    if (!q) return hub.merchant_payables;
    return hub.merchant_payables.filter(
      (m) =>
        m.name_ar.toLowerCase().includes(q) ||
        m.owner_name.toLowerCase().includes(q) ||
        m.owner_phone.toLowerCase().includes(q)
    );
  }, [hub.merchant_payables, merchantSearch]);

  // ==================== 1. RIDER CASH DUES (COD) ====================
  if (activeSection === "rider_dues") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <section className="panel-card" style={{ padding: "18px", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, display: "flex", alignItems: "center", gap: "8px" }}>
                <Bike size={18} color="#D97706" />
                <span>الذمة النقدية المطلوبة من المندوبين (COD)</span>
              </h3>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                دورة التوريد الحالية: <strong>{hub.config.settlement_cycle === "MONTHLY" ? "شهري" : "أسبوعي"}</strong> · السقف النقدي الافتراضي:{" "}
                <strong>{fmtIqd(hub.config.rider_cash_limit_iqd)}</strong>
              </div>
            </div>
            <div style={{ position: "relative", minWidth: "240px" }}>
              <Search size={14} style={{ position: "absolute", top: "50%", insetInlineStart: "11px", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                className="search-input"
                style={{ width: "100%", paddingInlineStart: "34px" }}
                placeholder="بحث باسم المندوب أو هاتفه..."
                value={riderSearch}
                onChange={(e) => setRiderSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>المندوب</th>
                  <th>نظام الدفع</th>
                  <th>المستلم نقداً (COD)</th>
                  <th>حصة التوصيل</th>
                  <th>المودع للمنصة</th>
                  <th>المطلوب للتوريد / السقف</th>
                  <th style={{ textAlign: "center" }}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredRiders.map((r) => {
                  const pm = PAY_MODE_META[r.pay_mode];
                  return (
                    <tr key={r.rider_id}>
                      <td>
                        <div style={{ fontWeight: 800 }}>{r.full_name}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                          {r.phone} · {r.completed_cod_orders} طلب نقدي
                        </div>
                      </td>
                      <td>
                        <span style={{ padding: "3px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 800, background: pm.bg, color: pm.color }}>
                          {pm.label}
                        </span>
                        {r.monthly_salary_iqd > 0 && (
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "3px" }}>
                            راتب: {fmtIqd(r.monthly_salary_iqd)}
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700 }}>{fmtIqd(r.cash_collected_iqd)}</td>
                      <td style={{ color: "#15803D", fontWeight: 700 }}>{fmtIqd(r.rider_delivery_earnings_iqd)}</td>
                      <td style={{ color: "#0369A1", fontWeight: 700 }}>{fmtIqd(r.deposited_iqd)}</td>
                      <td style={{ minWidth: "180px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                          <strong style={{ color: r.limit_exceeded ? "#DC2626" : r.cash_due_iqd > 0 ? "#B45309" : "#15803D", fontSize: "13.5px" }}>
                            {fmtIqd(r.cash_due_iqd)}
                          </strong>
                          {r.limit_exceeded && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", fontSize: "10.5px", fontWeight: 900, color: "#DC2626" }}>
                              <AlertTriangle size={12} /> تجاوز السقف
                            </span>
                          )}
                        </div>
                        <div style={{ height: "6px", borderRadius: "999px", background: "#E2E8F0", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${r.utilization_percent}%`,
                              height: "100%",
                              borderRadius: "999px",
                              background: r.limit_exceeded ? "#DC2626" : r.utilization_percent >= 75 ? "#F59E0B" : "#10B981",
                            }}
                          />
                        </div>
                        <div style={{ fontSize: "10.5px", color: "var(--text-secondary)", marginTop: "3px" }}>
                          السقف: {fmtIqd(r.cash_limit_iqd)} ({r.utilization_percent}%)
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px", justifyContent: "center", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-yellow"
                            style={{ padding: "5px 10px", fontSize: "11.5px", fontWeight: 800 }}
                            onClick={() => {
                              setDepositRider(r);
                              setDepAmount(r.cash_due_iqd > 0 ? String(r.cash_due_iqd) : "");
                              setDepMethod("CASH_OFFICE");
                              setDepRef("");
                              setDepNote("");
                            }}
                          >
                            <Wallet size={13} /> تسجيل إيداع
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "5px 9px", fontSize: "11.5px" }}
                            onClick={() => {
                              setOverrideRider(r);
                              setOvPayMode(r.pay_mode);
                              setOvSalary(String(r.monthly_salary_iqd || 0));
                              setOvLimit(String(r.cash_limit_iqd || hub.config.rider_cash_limit_iqd));
                            }}
                          >
                            <Settings2 size={13} /> الدفع والسقف
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredRiders.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: "28px", color: "var(--text-secondary)" }}>
                      لا يوجد مندوبون مطابقون للبحث.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Deposits Log */}
        <section className="panel-card" style={{ padding: "18px", gap: "12px" }}>
          <h4 style={{ margin: 0, fontSize: "14.5px", fontWeight: 900 }}>سجل أحدث الإيداعات المستلمة من المندوبين</h4>
          {hub.recent_deposits.length === 0 ? (
            <div style={{ padding: "18px", textAlign: "center", color: "var(--text-secondary)", fontSize: "12.5px" }}>
              لم يتم تسجيل أي إيداع نقدي من المندوبين بعد.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المندوب</th>
                    <th>المبلغ المودع</th>
                    <th>القناة / الطريقة</th>
                    <th>رقم المرجع</th>
                    <th>المسجّل</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {hub.recent_deposits.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.rider_name}</strong>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>{d.rider_phone}</div>
                      </td>
                      <td style={{ fontWeight: 900, color: "#15803D" }}>{fmtIqd(d.amount_iqd)}</td>
                      <td>{DEPOSIT_METHOD_AR[d.method] || d.method}</td>
                      <td style={{ direction: "ltr" }}>{d.reference || "—"}</td>
                      <td>{d.recorded_by}</td>
                      <td style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                        {new Date(d.created_at).toLocaleString("ar-IQ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Modal: Record Rider Deposit */}
        {depositRider && (
          <div className="modal-backdrop" onClick={() => setDepositRider(null)}>
            <div className="modal-box modal-box-structured" style={{ maxWidth: "460px", padding: 0, overflow: "hidden", borderRadius: "20px" }} onClick={(e) => e.stopPropagation()}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onRecordRiderDeposit({
                    rider_id: depositRider.rider_id,
                    amount_iqd: Number(depAmount) || 0,
                    method: depMethod,
                    reference: depRef.trim(),
                    note: depNote.trim(),
                  });
                  setDepositRider(null);
                }}
              >
                <div style={{ background: "linear-gradient(135deg, #071733, #163775)", color: "#fff", padding: "16px 20px", borderBottom: "3px solid #FFC700", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#fff" }}>تسجيل إيداع نقدي من مندوب</h3>
                    <div style={{ fontSize: "11.5px", color: "#CBD5E1", marginTop: "2px" }}>
                      {depositRider.full_name} · المطلوب حالياً: {fmtIqd(depositRider.cash_due_iqd)}
                    </div>
                  </div>
                  <button type="button" className="mp-drawer-close-btn" onClick={() => setDepositRider(null)}>
                    <X size={15} />
                  </button>
                </div>
                <div className="modal-body" style={{ padding: "18px 20px", gap: "12px" }}>
                  <div className="form-field">
                    <label className="form-label">المبلغ المستلم (د.ع) *</label>
                    <input type="number" min={1000} step={250} required className="form-control" style={{ direction: "ltr", fontWeight: 900 }} value={depAmount} onChange={(e) => setDepAmount(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">طريقة الإيداع *</label>
                    <select className="form-control" value={depMethod} onChange={(e) => setDepMethod(e.target.value as typeof depMethod)}>
                      <option value="CASH_OFFICE">نقداً في المكتب</option>
                      <option value="ZAIN_CASH">زين كاش (ZainCash)</option>
                      <option value="WHATSAPP">اتفاق ومراسلة واتساب</option>
                      <option value="BANK_TRANSFER">تحويل مصرفي</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">رقم العملية / الإيصال (اختياري)</label>
                    <input className="form-control" style={{ direction: "ltr" }} placeholder="ZC-2026-..." value={depRef} onChange={(e) => setDepRef(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">ملاحظة</label>
                    <input className="form-control" placeholder="تسوية أسبوعية..." value={depNote} onChange={(e) => setDepNote(e.target.value)} />
                  </div>
                </div>
                <div className="modal-footer" style={{ padding: "12px 20px" }}>
                  <button type="button" className="btn btn-ghost" onClick={() => setDepositRider(null)}>إلغاء</button>
                  <button type="submit" className="btn btn-yellow" disabled={saving} style={{ fontWeight: 900 }}>
                    {saving ? "جارٍ التسجيل..." : "تأكيد استلام الإيداع"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Rider Pay Mode & Cash Limit */}
        {overrideRider && (
          <div className="modal-backdrop" onClick={() => setOverrideRider(null)}>
            <div className="modal-box modal-box-structured" style={{ maxWidth: "460px", padding: 0, overflow: "hidden", borderRadius: "20px" }} onClick={(e) => e.stopPropagation()}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onSaveRiderOverride({
                    rider_id: overrideRider.rider_id,
                    pay_mode: ovPayMode,
                    monthly_salary_iqd: Number(ovSalary) || 0,
                    cash_limit_iqd: Number(ovLimit) || hub.config.rider_cash_limit_iqd,
                  });
                  setOverrideRider(null);
                }}
              >
                <div style={{ background: "linear-gradient(135deg, #071733, #163775)", color: "#fff", padding: "16px 20px", borderBottom: "3px solid #FFC700", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#fff" }}>نظام الدفع والسقف النقدي للمندوب</h3>
                    <div style={{ fontSize: "11.5px", color: "#CBD5E1", marginTop: "2px" }}>{overrideRider.full_name}</div>
                  </div>
                  <button type="button" className="mp-drawer-close-btn" onClick={() => setOverrideRider(null)}>
                    <X size={15} />
                  </button>
                </div>
                <div className="modal-body" style={{ padding: "18px 20px", gap: "12px" }}>
                  <div className="form-field">
                    <label className="form-label">نظام حساب المندوب</label>
                    <select className="form-control" value={ovPayMode} onChange={(e) => setOvPayMode(e.target.value as typeof ovPayMode)}>
                      <option value="PER_ORDER">بالطلب حسب المسافة (الموصى به)</option>
                      <option value="MONTHLY_SALARY">راتب شهري ثابت</option>
                      <option value="HYBRID">مختلط (راتب أساسي + أجر بالطلب)</option>
                    </select>
                  </div>
                  {(ovPayMode === "MONTHLY_SALARY" || ovPayMode === "HYBRID") && (
                    <div className="form-field">
                      <label className="form-label">الراتب الشهري (د.ع)</label>
                      <input type="number" min={0} step={25000} className="form-control" style={{ direction: "ltr", fontWeight: 800 }} value={ovSalary} onChange={(e) => setOvSalary(e.target.value)} />
                    </div>
                  )}
                  <div className="form-field">
                    <label className="form-label">السقف النقدي الأقصى لهذا المندوب (د.ع)</label>
                    <input type="number" min={10000} step={10000} className="form-control" style={{ direction: "ltr", fontWeight: 800 }} value={ovLimit} onChange={(e) => setOvLimit(e.target.value)} />
                  </div>
                </div>
                <div className="modal-footer" style={{ padding: "12px 20px" }}>
                  <button type="button" className="btn btn-ghost" onClick={() => setOverrideRider(null)}>إلغاء</button>
                  <button type="submit" className="btn btn-yellow" disabled={saving} style={{ fontWeight: 900 }}>
                    {saving ? "جارٍ الحفظ..." : "حفظ إعدادات المندوب"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 2. MERCHANT WEEKLY / MONTHLY PAYABLES ====================
  if (activeSection === "merchant_payouts") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <section className="panel-card" style={{ padding: "18px", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900, display: "flex", alignItems: "center", gap: "8px" }}>
                <Store size={18} color="#10B981" />
                <span>مستحقات وتسويات المطاعم والمتاجر</span>
              </h3>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
                دورة التسوية الافتراضية للمطاعم: <strong>{hub.config.default_merchant_cycle === "MONTHLY" ? "شهري" : "أسبوعي"}</strong> · إجمالي المستحق حالياً:{" "}
                <strong style={{ color: "#15803D" }}>{fmtIqd(hub.summary.total_merchant_payable_iqd)}</strong>
              </div>
            </div>
            <div style={{ position: "relative", minWidth: "240px" }}>
              <Search size={14} style={{ position: "absolute", top: "50%", insetInlineStart: "11px", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                className="search-input"
                style={{ width: "100%", paddingInlineStart: "34px" }}
                placeholder="بحث باسم المطعم أو المالك..."
                value={merchantSearch}
                onChange={(e) => setMerchantSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>المطعم / المتجر</th>
                  <th>الطلبات المكتملة</th>
                  <th>إجمالي مبيعات المنتجات</th>
                  <th>المصروف سابقاً</th>
                  <th>المستحق للصرف الآن</th>
                  <th style={{ textAlign: "center" }}>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {filteredMerchants.map((m) => (
                  <tr key={m.store_id}>
                    <td>
                      <div style={{ fontWeight: 800 }}>{m.name_ar}</div>
                      <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                        {m.owner_name} · <span dir="ltr">{m.owner_phone}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 700 }}>{m.completed_orders} طلب</td>
                    <td style={{ fontWeight: 700 }}>{fmtIqd(m.gross_sales_iqd)}</td>
                    <td style={{ color: "#0369A1", fontWeight: 700 }}>{fmtIqd(m.paid_out_iqd)}</td>
                    <td>
                      <strong style={{ color: m.payable_balance_iqd > 0 ? "#15803D" : "var(--text-secondary)", fontSize: "14px" }}>
                        {fmtIqd(m.payable_balance_iqd)}
                      </strong>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <button
                        type="button"
                        className="btn btn-yellow"
                        style={{ padding: "5px 12px", fontSize: "12px", fontWeight: 800 }}
                        onClick={() => {
                          setPayoutStore(m);
                          setPoAmount(m.payable_balance_iqd > 0 ? String(m.payable_balance_iqd) : "");
                          setPoMethod("CASH_OFFICE");
                          setPoRef("");
                          setPoNote("");
                        }}
                      >
                        <CheckCircle2 size={13} /> صرف تسوية
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredMerchants.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "28px", color: "var(--text-secondary)" }}>
                      لا توجد مطاعم مطابقة للبحث.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Merchant Payouts Log */}
        <section className="panel-card" style={{ padding: "18px", gap: "12px" }}>
          <h4 style={{ margin: 0, fontSize: "14.5px", fontWeight: 900 }}>سجل أحدث التسويات المصروفة للمطاعم</h4>
          {hub.recent_merchant_payouts.length === 0 ? (
            <div style={{ padding: "18px", textAlign: "center", color: "var(--text-secondary)", fontSize: "12.5px" }}>
              لم يتم تسجيل أي تسوية مصروفة للمطاعم بعد.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>المطعم / المتجر</th>
                    <th>المبلغ المصروف</th>
                    <th>الطريقة</th>
                    <th>رقم المرجع</th>
                    <th>المسجّل</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {hub.recent_merchant_payouts.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.store_name}</strong></td>
                      <td style={{ fontWeight: 900, color: "#0A2351" }}>{fmtIqd(p.amount_iqd)}</td>
                      <td>{DEPOSIT_METHOD_AR[p.method] || p.method}</td>
                      <td style={{ direction: "ltr" }}>{p.reference || "—"}</td>
                      <td>{p.recorded_by}</td>
                      <td style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                        {new Date(p.created_at).toLocaleString("ar-IQ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Modal: Record Merchant Payout */}
        {payoutStore && (
          <div className="modal-backdrop" onClick={() => setPayoutStore(null)}>
            <div className="modal-box modal-box-structured" style={{ maxWidth: "460px", padding: 0, overflow: "hidden", borderRadius: "20px" }} onClick={(e) => e.stopPropagation()}>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onRecordMerchantPayout({
                    store_id: payoutStore.store_id,
                    amount_iqd: Number(poAmount) || 0,
                    method: poMethod,
                    reference: poRef.trim(),
                    note: poNote.trim(),
                  });
                  setPayoutStore(null);
                }}
              >
                <div style={{ background: "linear-gradient(135deg, #071733, #163775)", color: "#fff", padding: "16px 20px", borderBottom: "3px solid #FFC700", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900, color: "#fff" }}>صرف تسوية مستحقات مطعم</h3>
                    <div style={{ fontSize: "11.5px", color: "#CBD5E1", marginTop: "2px" }}>
                      {payoutStore.name_ar} · المستحق: {fmtIqd(payoutStore.payable_balance_iqd)}
                    </div>
                  </div>
                  <button type="button" className="mp-drawer-close-btn" onClick={() => setPayoutStore(null)}>
                    <X size={15} />
                  </button>
                </div>
                <div className="modal-body" style={{ padding: "18px 20px", gap: "12px" }}>
                  <div className="form-field">
                    <label className="form-label">المبلغ المصروف للمطعم (د.ع) *</label>
                    <input type="number" min={1000} step={250} required className="form-control" style={{ direction: "ltr", fontWeight: 900 }} value={poAmount} onChange={(e) => setPoAmount(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">طريقة التسليم / التحويل *</label>
                    <select className="form-control" value={poMethod} onChange={(e) => setPoMethod(e.target.value as typeof poMethod)}>
                      <option value="CASH_OFFICE">نقداً (في المكتب / تسليم مباشر)</option>
                      <option value="ZAIN_CASH">تحويل زين كاش</option>
                      <option value="BANK_TRANSFER">تحويل مصرفي</option>
                      <option value="WHATSAPP">اتفاق واتساب</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">رقم الإيصال / المرجع</label>
                    <input className="form-control" style={{ direction: "ltr" }} value={poRef} onChange={(e) => setPoRef(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-label">ملاحظة</label>
                    <input className="form-control" placeholder="تسوية أسبوعية..." value={poNote} onChange={(e) => setPoNote(e.target.value)} />
                  </div>
                </div>
                <div className="modal-footer" style={{ padding: "12px 20px" }}>
                  <button type="button" className="btn btn-ghost" onClick={() => setPayoutStore(null)}>إلغاء</button>
                  <button type="submit" className="btn btn-yellow" disabled={saving} style={{ fontWeight: 900 }}>
                    {saving ? "جارٍ الصرف..." : "تأكيد صرف التسوية"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 3. DEPOSIT CHANNELS & CASH LIMIT SETTINGS ====================
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Top Save Bar + Cycle & Cash Limit Rules */}
      <section className="panel-card" style={{ padding: "20px", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "42px", height: "42px", borderRadius: "13px", background: "linear-gradient(135deg, #0A2351, #1E3A8A)", color: "#FFC700", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>إعدادات السقف النقدي وقنوات إيداع المندوبين</h3>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                تُزامَن هذه الإعدادات تلقائياً مع تطبيق المندوب (زين كاش / واتساب / المكتب)
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-yellow"
            disabled={saving}
            onClick={() => void onSaveConfig(cfgDraft)}
            style={{ padding: "9px 18px", fontWeight: 900 }}
          >
            <Save size={15} />
            <span>{saving ? "جارٍ الحفظ..." : "حفظ جميع الإعدادات"}</span>
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px" }}>
          <div className="form-field">
            <label className="form-label">دورة توريد المندوبين</label>
            <select
              className="form-control"
              value={cfgDraft.settlement_cycle}
              onChange={(e) => setCfgDraft((c) => ({ ...c, settlement_cycle: e.target.value as "WEEKLY" | "MONTHLY" }))}
            >
              <option value="WEEKLY">أسبوعي (الموصى به)</option>
              <option value="MONTHLY">شهري</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">السقف النقدي الأقصى للمندوب (د.ع)</label>
            <input
              type="number"
              step={10000}
              min={10000}
              className="form-control"
              style={{ direction: "ltr", fontWeight: 800 }}
              value={cfgDraft.rider_cash_limit_iqd}
              onChange={(e) => setCfgDraft((c) => ({ ...c, rider_cash_limit_iqd: Number(e.target.value) }))}
            />
          </div>
          <div className="form-field">
            <label className="form-label">دورة تسوية مستحقات المطاعم</label>
            <select
              className="form-control"
              value={cfgDraft.default_merchant_cycle}
              onChange={(e) => setCfgDraft((c) => ({ ...c, default_merchant_cycle: e.target.value as "WEEKLY" | "MONTHLY" }))}
            >
              <option value="WEEKLY">أسبوعي</option>
              <option value="MONTHLY">شهري</option>
            </select>
          </div>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 12px",
              borderRadius: "12px",
              background: cfgDraft.auto_block_on_cash_limit ? "rgba(255,199,0,0.12)" : "var(--bg-soft)",
              border: "1px solid var(--border)",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
              alignSelf: "end",
            }}
          >
            <input
              type="checkbox"
              checked={cfgDraft.auto_block_on_cash_limit}
              onChange={(e) => setCfgDraft((c) => ({ ...c, auto_block_on_cash_limit: e.target.checked }))}
            />
            <span>تنبيه/إيقاف تلقائي عند تجاوز السقف النقدي</span>
          </label>
        </div>
      </section>

      {/* 3 Deposit Channels Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: "16px" }}>
        {/* Channel 1: Office Cash Deposit */}
        <section className="panel-card" style={{ padding: "18px", gap: "12px", borderTop: `4px solid ${cfgDraft.office.enabled ? "#0A2351" : "#94A3B8"}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 900, fontSize: "14.5px" }}>
              <Building2 size={18} color="#0A2351" />
              <span>1. الإيداع اليدوي في المكتب</span>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfgDraft.office.enabled}
                onChange={(e) => setCfgDraft((c) => ({ ...c, office: { ...c.office, enabled: e.target.checked } }))}
              />
              <span>{cfgDraft.office.enabled ? "مفعّل" : "متوقف"}</span>
            </label>
          </div>
          <div className="form-field">
            <label className="form-label">عنوان مكتب المنصة</label>
            <input className="form-control" value={cfgDraft.office.address} onChange={(e) => setCfgDraft((c) => ({ ...c, office: { ...c.office, address: e.target.value } }))} />
          </div>
          <div className="form-field">
            <label className="form-label">أوقات الدوام</label>
            <input className="form-control" value={cfgDraft.office.working_hours} onChange={(e) => setCfgDraft((c) => ({ ...c, office: { ...c.office, working_hours: e.target.value } }))} />
          </div>
          <div className="form-field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="form-label">رقم هاتف المكتب</label>
              <button type="button" className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: "11px" }} onClick={() => setRevealFinancePhones((v) => !v)}>
                {revealFinancePhones ? "إخفاء" : "كشف وتعديل"}
              </button>
            </div>
            {revealFinancePhones ? (
              <input className="form-control" style={{ direction: "ltr" }} value={cfgDraft.office.phone} onChange={(e) => setCfgDraft((c) => ({ ...c, office: { ...c.office, phone: e.target.value } }))} />
            ) : (
              <input className="form-control" dir="ltr" readOnly style={{ opacity: 0.8 }} value={cfgDraft.office.phone && cfgDraft.office.phone.length > 6 ? `${cfgDraft.office.phone.slice(0, 5)}•••••${cfgDraft.office.phone.slice(-3)}` : "غير مضبوط"} />
            )}
          </div>
        </section>

        {/* Channel 2: WhatsApp Agreement */}
        <section className="panel-card" style={{ padding: "18px", gap: "12px", borderTop: `4px solid ${cfgDraft.whatsapp.enabled ? "#10B981" : "#94A3B8"}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 900, fontSize: "14.5px" }}>
              <MessageCircle size={18} color="#10B981" />
              <span>2. الإيداع عبر مراسلة الواتساب</span>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfgDraft.whatsapp.enabled}
                onChange={(e) => setCfgDraft((c) => ({ ...c, whatsapp: { ...c.whatsapp, enabled: e.target.checked } }))}
              />
              <span>{cfgDraft.whatsapp.enabled ? "مفعّل" : "متوقف"}</span>
            </label>
          </div>
          <div className="form-field">
            <label className="form-label">رقم واتساب المالية</label>
            {revealFinancePhones ? (
              <input className="form-control" style={{ direction: "ltr" }} placeholder="+9647XXXXXXXXX" value={cfgDraft.whatsapp.phone} onChange={(e) => setCfgDraft((c) => ({ ...c, whatsapp: { ...c.whatsapp, phone: e.target.value } }))} />
            ) : (
              <input className="form-control" dir="ltr" readOnly style={{ opacity: 0.8 }} value={cfgDraft.whatsapp.phone && cfgDraft.whatsapp.phone.length > 6 ? `${cfgDraft.whatsapp.phone.slice(0, 5)}•••••${cfgDraft.whatsapp.phone.slice(-3)}` : "غير مضبوط"} />
            )}
          </div>
          <div className="form-field">
            <label className="form-label">قالب رسالة المندوب التلقائية</label>
            <textarea
              rows={3}
              className="form-control"
              value={cfgDraft.whatsapp.message_template}
              onChange={(e) => setCfgDraft((c) => ({ ...c, whatsapp: { ...c.whatsapp, message_template: e.target.value } }))}
            />
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "3px" }}>
              المتغيرات المتاحة: <code dir="ltr">{"{name}"}</code> <code dir="ltr">{"{phone}"}</code> <code dir="ltr">{"{amount}"}</code>
            </div>
          </div>
        </section>

        {/* Channel 3: ZainCash */}
        <section className="panel-card" style={{ padding: "18px", gap: "12px", borderTop: `4px solid ${cfgDraft.zaincash.enabled ? "#FFC700" : "#94A3B8"}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 900, fontSize: "14.5px" }}>
              <CreditCard size={18} color="#D97706" />
              <span>3. الإيداع عبر زين كاش (ZainCash)</span>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfgDraft.zaincash.enabled}
                onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, enabled: e.target.checked } }))}
              />
              <span>{cfgDraft.zaincash.enabled ? "مفعّل" : "متوقف"}</span>
            </label>
          </div>
          <div className="form-field">
            <label className="form-label">وضع التشغيل</label>
            <select
              className="form-control"
              value={cfgDraft.zaincash.mode}
              onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, mode: e.target.value as "MANUAL_RECEIPT" | "API_AUTO" } }))}
            >
              <option value="MANUAL_RECEIPT">تحويل لمحفظة المنصة + إيصال (جاهز فوراً)</option>
              <option value="API_AUTO">ربط بوابة ZainCash API تلقائي</option>
            </select>
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">رقم محفظة زين كاش</label>
              <input className="form-control" style={{ direction: "ltr" }} value={cfgDraft.zaincash.wallet_number} onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, wallet_number: e.target.value } }))} />
            </div>
            <div className="form-field">
              <label className="form-label">اسم صاحب المحفظة</label>
              <input className="form-control" value={cfgDraft.zaincash.wallet_holder_name} onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, wallet_holder_name: e.target.value } }))} />
            </div>
          </div>
          {cfgDraft.zaincash.mode === "API_AUTO" && (
            <div className="form-field">
              <label className="form-label">Merchant ID (معرّف التاجر من زين كاش)</label>
              <input className="form-control" style={{ direction: "ltr" }} placeholder="5ffacf66..." value={cfgDraft.zaincash.merchant_id} onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, merchant_id: e.target.value } }))} />
            </div>
          )}
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label">الحد الأدنى للإيداع (د.ع)</label>
              <input type="number" step={1000} className="form-control" style={{ direction: "ltr" }} value={cfgDraft.zaincash.min_deposit_iqd} onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, min_deposit_iqd: Number(e.target.value) } }))} />
            </div>
            <div className="form-field">
              <label className="form-label">الحد الأقصى للإيداع (د.ع)</label>
              <input type="number" step={50000} className="form-control" style={{ direction: "ltr" }} value={cfgDraft.zaincash.max_deposit_iqd} onChange={(e) => setCfgDraft((c) => ({ ...c, zaincash: { ...c.zaincash, max_deposit_iqd: Number(e.target.value) } }))} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
