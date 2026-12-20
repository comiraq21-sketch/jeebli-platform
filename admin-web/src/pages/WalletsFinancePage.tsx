import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  Banknote,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Landmark,
  MessageCircle,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

import { api } from "../api/client";
import { BillingSubscriptionsPanel } from "../components/AdminApiHubPanels";
import { PaginationBar } from "../components/PaginationBar";
import { QuickTopUpModal } from "../components/QuickTopUpModal";
import { SettlementHubPanels } from "../components/SettlementHubPanels";
import type {
  CommissionRuleRecord,
  FinanceSettingsRecord,
  FinanceSummaryRecord,
  PaginationMeta,
  ReconciliationRecord,
  SettlementChannelsConfig,
  SettlementHubPayload,
  TopUpRecord,
  WalletLedgerRecord,
  WalletRecord,
} from "../types/api";

const WALLET_TYPE_AR: Record<string, { label: string; cls: string }> = {
  RIDER: { label: "محفظة مندوب", cls: "badge-amber" },
  MERCHANT: { label: "محفظة متجر", cls: "badge-green" },
  CUSTOMER: { label: "محفظة عميل", cls: "badge-slate" },
  PLATFORM_REVENUE: { label: "خزينة المنصة", cls: "badge-green" },
  PLATFORM_ESCROW: { label: "حساب الضمان", cls: "badge-slate" },
};

const METHOD_AR: Record<string, string> = {
  ZAIN_CASH: "زين كاش (ZainCash)",
  MASTERCARD: "ماستر كارد / كي كارد",
  WHATSAPP: "اتفاق واتساب",
  WEBSITE_TRANSFER: "تحويل عبر الموقع / التطبيق",
  CASH_OFFICE: "نقداً في المكتب",
  WALLET: "خصم من المحفظة",
  BANK_TRANSFER: "تحويل مصرفي",
  MANUAL_RECEIPT: "إيصال يدوي",
  PAYMENT_GATEWAY: "بوابة دفع",
};

const CHANNEL_AR: Record<string, string> = {
  WHATSAPP: "اتفاق واتساب",
  WEBSITE: "الموقع / التطبيق",
  ADMIN_MANUAL: "تعبئة يدوية",
  OFFICE: "المكتب المباشر",
};

const ENTRY_TYPE_AR: Record<string, string> = {
  TOPUP: "تعبئة / شحن",
  CREDIT: "إيداع",
  DEBIT: "خصم",
  HOLD: "حجز",
  RELEASE: "إطلاق محجوز",
  COMMISSION: "عمولة منصة",
  SETTLEMENT: "صرف تسوية",
  REFUND: "استرداد",
  ADJUSTMENT: "تسوية إدارية",
};

function formatIQD(value: number | null | undefined): string {
  return `${Number(value || 0).toLocaleString("en-US")} د.ع`;
}

export function WalletsFinancePage({ onChanged }: { onChanged?: () => void }) {
  const [tab, setTab] = useState<
    | "wallets"
    | "rider_dues"
    | "merchant_payouts"
    | "channels_settings"
    | "topups"
    | "ledger"
    | "commissions"
    | "settings"
  >("wallets");

  const [summary, setSummary] = useState<FinanceSummaryRecord | null>(null);
  const [wallets, setWallets] = useState<WalletRecord[]>([]);
  const [walletsPagination, setWalletsPagination] = useState<PaginationMeta | null>(null);
  const [walletsPageSize, setWalletsPageSize] = useState<number>(() => {
    try { return Number(window.localStorage.getItem("jeebli_ps_wallets")) || 20; } catch { return 20; }
  });
  const [topups, setTopups] = useState<TopUpRecord[]>([]);
  const [topupsPagination, setTopupsPagination] = useState<PaginationMeta | null>(null);
  const [topupsPageSize, setTopupsPageSize] = useState<number>(() => {
    try { return Number(window.localStorage.getItem("jeebli_ps_topups")) || 20; } catch { return 20; }
  });
  const [globalLedger, setGlobalLedger] = useState<WalletLedgerRecord[]>([]);
  const [ledgerPagination, setLedgerPagination] = useState<PaginationMeta | null>(null);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState<number>(() => {
    try { return Number(window.localStorage.getItem("jeebli_ps_ledger")) || 20; } catch { return 20; }
  });
  const [rules, setRules] = useState<CommissionRuleRecord[]>([]);
  const [recons, setRecons] = useState<ReconciliationRecord[]>([]);
  const [settings, setSettings] = useState<FinanceSettingsRecord | null>(null);
  const [settlementHub, setSettlementHub] = useState<SettlementHubPayload | null>(null);
  const [savingHub, setSavingHub] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Filters
  const [walletSearch, setWalletSearch] = useState("");
  const [walletTypeFilter, setWalletTypeFilter] = useState("");
  const [topupStatusFilter, setTopupStatusFilter] = useState("");
  const [topupMethodFilter, setTopupMethodFilter] = useState("");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerEntryFilter, setLedgerEntryFilter] = useState("");

  // Quick TopUp Modal
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [quickTargetWallet, setQuickTargetWallet] = useState<WalletRecord | null>(null);

  // Wallet Ledger Drawer / Modal & Credit Settings
  const [ledgerWallet, setLedgerWallet] = useState<WalletRecord | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<WalletLedgerRecord[]>([]);
  const [adjType, setAdjType] = useState<"CREDIT" | "DEBIT" | "ADJUSTMENT">("CREDIT");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjDesc, setAdjDesc] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const [creditWallet, setCreditWallet] = useState<WalletRecord | null>(null);
  const [creditAllow, setCreditAllow] = useState(false);
  const [creditLimit, setCreditLimit] = useState("0");
  const [savingCredit, setSavingCredit] = useState(false);

  // Receipt Preview & Top-Up Review Decision Modal
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [decisionTopup, setDecisionTopup] = useState<TopUpRecord | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [processingDecision, setProcessingDecision] = useState<"approve" | "reject" | null>(null);

  // Commission rule form
  const [ruleName, setRuleName] = useState("");
  const [ruleOrderType, setRuleOrderType] = useState<"PARTNER_STORE" | "PRIVATE_RIDER" | "NON_PARTNER_PURCHASE">("PARTNER_STORE");
  const [ruleFeeType, setRuleFeeType] = useState<"PERCENT" | "FIXED" | "HYBRID">("PERCENT");
  const [rulePct, setRulePct] = useState("10");
  const [ruleFixed, setRuleFixed] = useState("0");
  const [savingRule, setSavingRule] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadLedgerPage(nextPage = ledgerPage, nextPageSize = ledgerPageSize) {
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        page_size: String(nextPageSize),
      });
      if (ledgerSearch.trim()) qs.set("search", ledgerSearch.trim());
      if (ledgerEntryFilter) qs.set("entry_type", ledgerEntryFilter);
      const glRes = await api.getGlobalLedgerPage(qs.toString());
      setGlobalLedger(glRes.items);
      setLedgerPagination(glRes.pagination);
      setLedgerPage(glRes.pagination.page);
      setLedgerPageSize(glRes.pagination.page_size);
      try { window.localStorage.setItem("jeebli_ps_ledger", String(glRes.pagination.page_size)); } catch { /* ignore */ }
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحميل دفتر القيود.");
    }
  }

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({
        page: String(ledgerPage),
        page_size: String(ledgerPageSize),
      });
      const wQs = new URLSearchParams({ page: "1", page_size: String(walletsPageSize) });
      if (walletSearch.trim()) wQs.set("search", walletSearch.trim());
      if (walletTypeFilter) wQs.set("wallet_type", walletTypeFilter);

      const tQs = new URLSearchParams({ page: "1", page_size: String(topupsPageSize) });
      if (topupStatusFilter) tQs.set("status", topupStatusFilter);
      if (topupMethodFilter) tQs.set("method", topupMethodFilter);

      const [sum, wPage, tPage, glRes, r, rc, cfg, hubData] = await Promise.all([
        api.getFinanceSummary(),
        api.getWalletsPage(wQs.toString()),
        api.getTopUpsPage(tQs.toString()),
        api.getGlobalLedgerPage(qs.toString()),
        api.getCommissionRules(),
        api.getReconciliations(),
        api.getFinanceSettings(),
        api.getSettlementHub(),
      ]);
      setSummary(sum);
      setWallets(wPage.items);
      setWalletsPagination(wPage.pagination);
      setTopups(tPage.items);
      setTopupsPagination(tPage.pagination);
      setGlobalLedger(glRes.items);
      setLedgerPagination(glRes.pagination);
      setRules(r);
      setRecons(rc);
      setSettings(cfg);
      setSettlementHub(hubData);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "تعذر تحميل بيانات المحافظ والمالية.";
      setLoadError(msg);
      showToast("error", msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll(wallets.length > 0);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [walletSearch, walletTypeFilter, topupStatusFilter, topupMethodFilter]);

  async function handleSaveSettlementConfig(cfg: SettlementChannelsConfig) {
    setSavingHub(true);
    try {
      const updated = await api.saveSettlementHub({ config: cfg });
      setSettlementHub(updated);
      showToast("success", "تم حفظ إعدادات السقف النقدي وقنوات الإيداع بنجاح.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSavingHub(false);
    }
  }

  async function handleSaveRiderOverride(payload: {
    rider_id: string;
    pay_mode: "PER_ORDER" | "MONTHLY_SALARY" | "HYBRID";
    monthly_salary_iqd: number;
    cash_limit_iqd: number;
  }) {
    setSavingHub(true);
    try {
      const updated = await api.saveSettlementHub({ rider_override: payload });
      setSettlementHub(updated);
      showToast("success", "تم تحديث نظام الدفع والسقف النقدي للمندوب بنجاح.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تحديث إعدادات المندوب.");
    } finally {
      setSavingHub(false);
    }
  }

  async function handleRecordRiderDeposit(payload: {
    rider_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "WHATSAPP" | "ZAIN_CASH" | "BANK_TRANSFER";
    reference: string;
    note: string;
  }) {
    if (
      !window.confirm(
        `تأكيد تسجيل إيداع نقدي بمبلغ ${Number(payload.amount_iqd).toLocaleString("en-US")} د.ع لتسوية ذمة المندوب؟`
      )
    ) {
      return;
    }
    setSavingHub(true);
    try {
      const res = await api.recordRiderDeposit(payload);
      setSettlementHub(res.hub);
      showToast("success", "تم تسجيل الإيداع النقدي وتحديث ذمة المندوب بنجاح.");
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تسجيل الإيداع.");
    } finally {
      setSavingHub(false);
    }
  }

  async function handleRecordMerchantPayout(payload: {
    store_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "ZAIN_CASH" | "BANK_TRANSFER" | "WHATSAPP";
    reference: string;
    note: string;
  }) {
    if (
      !window.confirm(
        `تأكيد صرف تسوية مالية للمطعم بمبلغ ${Number(payload.amount_iqd).toLocaleString("en-US")} د.ع؟`
      )
    ) {
      return;
    }
    setSavingHub(true);
    try {
      const res = await api.recordMerchantPayout(payload);
      setSettlementHub(res.hub);
      showToast("success", "تم تسجيل صرف تسوية المطعم بنجاح.");
      onChanged?.();
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "تعذر تسجيل صرف التسوية.");
    } finally {
      setSavingHub(false);
    }
  }

  const filteredWallets = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    return wallets.filter((w) => {
      if (walletTypeFilter && w.wallet_type !== walletTypeFilter) return false;
      if (!q) return true;
      return (
        w.owner_name.toLowerCase().includes(q) ||
        (w.owner_phone || "").toLowerCase().includes(q) ||
        w.wallet_type.toLowerCase().includes(q)
      );
    });
  }, [wallets, walletSearch, walletTypeFilter]);

  const filteredTopups = useMemo(() => {
    return topups.filter((t) => {
      if (topupStatusFilter && t.status !== topupStatusFilter) return false;
      if (topupMethodFilter && t.method !== topupMethodFilter) return false;
      return true;
    });
  }, [topups, topupStatusFilter, topupMethodFilter]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return globalLedger.filter((row) => {
      if (ledgerEntryFilter && row.entry_type !== ledgerEntryFilter) return false;
      if (!q) return true;
      return (
        (row.owner_name || "").toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.reference_id.toLowerCase().includes(q)
      );
    });
  }, [globalLedger, ledgerSearch, ledgerEntryFilter]);

  async function openLedger(w: WalletRecord) {
    setLedgerWallet(w);
    const entries = await api.getWalletLedger(w.id);
    setLedgerEntries(entries);
  }

  async function handleAdjust(e: FormEvent) {
    e.preventDefault();
    if (!ledgerWallet || !adjAmount || !adjDesc.trim()) return;
    const raw = Math.abs(parseInt(adjAmount, 10));
    if (!raw) return;
    const signed = adjType === "DEBIT" ? -raw : raw;
    const opLabel = adjType === "DEBIT" ? "خصم" : "إضافة";
    if (
      !window.confirm(
        `تأكيد قيد مالي (${opLabel}) بمبلغ ${raw.toLocaleString("en-US")} د.ع على محفظة «${ledgerWallet.owner_name}»؟`
      )
    ) {
      return;
    }
    setAdjusting(true);
    try {
      await api.adjustWallet(ledgerWallet.id, {
        entry_type: adjType,
        amount_iqd: signed,
        description: adjDesc.trim(),
      });
      setAdjAmount("");
      setAdjDesc("");
      showToast("success", "تم تنفيذ القيد المالي بنجاح.");
      await loadAll(true);
      await openLedger(ledgerWallet);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تنفيذ القيد المالي.");
    } finally {
      setAdjusting(false);
    }
  }

  async function handleSaveCreditSettings(e: FormEvent) {
    e.preventDefault();
    if (!creditWallet) return;
    setSavingCredit(true);
    try {
      await api.updateWalletSettings(creditWallet.id, {
        allow_credit: creditAllow,
        credit_limit_iqd: creditAllow ? Number(creditLimit) || 0 : 0,
      });
      showToast("success", `تم تحديث سقف الائتمان لمحفظة «${creditWallet.owner_name}».`);
      setCreditWallet(null);
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ إعدادات المحفظة.");
    } finally {
      setSavingCredit(false);
    }
  }

  async function handleTopupAction(id: string, approve: boolean, reasonNote?: string) {
    const ok = window.confirm(
      approve
        ? "تأكيد الموافقة المالية وإضافة مبلغ التعبئة إلى المحفظة؟"
        : "تأكيد رفض طلب التعبئة وإلغائه؟"
    );
    if (!ok) return;
    setProcessingDecision(approve ? "approve" : "reject");
    try {
      if (approve) await api.approveTopUp(id);
      else await api.rejectTopUp(id, (reasonNote || "").trim() || "مرفوض من قسم المالية");
      showToast(
        "success",
        approve ? "تمت الموافقة على الطلب وإضافة الرصيد للمحفظة بنجاح." : "تم رفض طلب التعبئة وإلغاؤه."
      );
      setDecisionTopup(null);
      setDecisionNote("");
      await loadAll(true);
      onChanged?.();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر معالجة طلب الشحن.");
    } finally {
      setProcessingDecision(null);
    }
  }

  async function handleAddRule(e: FormEvent) {
    e.preventDefault();
    if (!ruleName.trim()) return;
    setSavingRule(true);
    try {
      await api.createCommissionRule({
        name: ruleName.trim(),
        order_type: ruleOrderType,
        fee_type: ruleFeeType,
        percent_rate: rulePct || "0",
        fixed_iqd: Number(ruleFixed) || 0,
        is_active: true,
      });
      setRuleName("");
      showToast("success", "تمت إضافة قاعدة العمولة.");
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر إضافة القاعدة.");
    } finally {
      setSavingRule(false);
    }
  }

  async function handleToggleRule(r: CommissionRuleRecord) {
    await api.updateCommissionRule(r.id, { is_active: !r.is_active });
    await loadAll(true);
  }

  async function handleDeleteRule(r: CommissionRuleRecord) {
    if (!window.confirm(`حذف قاعدة «${r.name}»؟`)) return;
    await api.deleteCommissionRule(r.id);
    showToast("success", "تم حذف القاعدة.");
    await loadAll(true);
  }

  async function handleReconcile() {
    try {
      const recon = await api.runReconciliation();
      showToast(
        recon.status === "BALANCED" ? "success" : "error",
        recon.status === "BALANCED"
          ? "المطابقة المالية متوازنة 100% بدون أي فروقات."
          : `تنبيه: تم رصد فرق بقيمة ${formatIQD(recon.discrepancy_iqd)}`
      );
      await loadAll(true);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر تشغيل المطابقة.");
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const updated = await api.updateFinanceSettings(settings);
      setSettings(updated);
      showToast("success", "تم حفظ إعدادات الدفع اليدوي (زين كاش / ماستر / واتساب) بنجاح.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {toast && <div className={`toast-banner ${toast.kind}`}>{toast.text}</div>}

      {/* Top 4 Executive Financial KPIs */}
      <section className="kpi-grid">
        <div className="kpi-card kpi-blue">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">إيرادات وخزينة المنصة</span>
            <Landmark size={20} />
          </div>
          <div className="kpi-value">{formatIQD(summary?.platform_revenue_iqd ?? 0)}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            حساب الضمان: {formatIQD(summary?.platform_escrow_iqd ?? 0)} · العمولات:{" "}
            {formatIQD(summary?.total_commissions_iqd ?? 0)}
          </div>
        </div>

        <div className="kpi-card kpi-gold">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">أرصدة المندوبين والمتاجر</span>
            <Wallet size={20} />
          </div>
          <div className="kpi-value">{formatIQD(summary?.total_riders_balance_iqd ?? 0)}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            محافظ المتاجر: {formatIQD(summary?.total_merchants_balance_iqd ?? 0)} · المحجوز:{" "}
            {formatIQD(summary?.total_held_balance_iqd ?? 0)}
          </div>
        </div>

        <div className="kpi-card kpi-purple">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">التعبئة والشحن اليدوي</span>
            <Smartphone size={20} />
          </div>
          <div className="kpi-value">{formatIQD(summary?.approved_topups_month_iqd ?? 0)}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            شحن اليوم: {formatIQD(summary?.approved_topups_today_iqd ?? 0)} · بانتظار المراجعة:{" "}
            {summary?.pending_topups_count ?? 0}
          </div>
        </div>

        <div className="kpi-card kpi-green">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kpi-label">الذمة النقدية وتسويات المطاعم</span>
            <CreditCard size={20} />
          </div>
          <div className="kpi-value">{formatIQD(settlementHub?.summary.total_rider_cash_due_iqd ?? 0)}</div>
          <div style={{ fontSize: "12.5px", opacity: 0.92 }}>
            مستحقات المطاعم: {formatIQD(settlementHub?.summary.total_merchant_payable_iqd ?? 0)}
          </div>
        </div>
      </section>

      {/* Main Finance Hub Panel */}
      <section className="panel-card">
        <div className="panel-header" style={{ flexWrap: "wrap", gap: "12px" }}>
          <h2 className="panel-title">
            <Wallet size={19} color="#FFC700" />
            <span>مركز المحافظ والمالية وإعدادات التحويل (زين كاش / ماستر كارد / واتساب)</span>
          </h2>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-yellow"
              onClick={() => {
                setQuickTargetWallet(null);
                setQuickModalOpen(true);
              }}
            >
              <Plus size={15} /> تعبئة رصيد محفظة
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void api.downloadLedgerCsv()}>
              <Download size={15} /> تصدير القيود
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void loadAll()}>
              <RefreshCw size={15} /> تحديث
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {[
            { id: "wallets", label: `المحافظ (${wallets.length})` },
            { id: "rider_dues", label: `الذمة النقدية للمندوبين (${settlementHub?.rider_dues.length ?? 0})` },
            { id: "merchant_payouts", label: `تسويات المطاعم (${settlementHub?.merchant_payables.length ?? 0})` },
            { id: "channels_settings", label: "إعدادات الإيداع والسقف" },
            {
              id: "topups",
              label: `طلبات التعبئة (${topups.filter((t) => t.status === "PENDING").length} معلق)`,
            },
            { id: "ledger", label: `دفتر القيود (${ledgerPagination?.total_items ?? globalLedger.length})` },
            { id: "commissions", label: "العمولات والمطابقة" },
            { id: "settings", label: "إعدادات الدفع والمالية" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn ${tab === item.id ? "btn-yellow" : "btn-ghost"}`}
              style={{ padding: "6px 12px", fontSize: "12.5px" }}
              onClick={() => setTab(item.id as typeof tab)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ padding: "32px 0", textAlign: "center", color: "var(--text-secondary)" }}>
            جارٍ تحميل البيانات المالية...
          </div>
        ) : loadError ? (
          <div style={{ padding: "28px 16px", textAlign: "center" }} role="alert">
            <div style={{ color: "#EF4444", fontWeight: 800, marginBottom: "8px" }}>
              تعذر تحميل البيانات المالية من الخادم
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "14px" }}>
              {loadError}
            </div>
            <button type="button" className="btn btn-yellow" onClick={() => void loadAll()}>
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <>
            {(tab === "rider_dues" || tab === "merchant_payouts" || tab === "channels_settings") && settlementHub && (
              <SettlementHubPanels
                activeSection={tab}
                hub={settlementHub}
                saving={savingHub}
                onSaveConfig={handleSaveSettlementConfig}
                onSaveRiderOverride={handleSaveRiderOverride}
                onRecordRiderDeposit={handleRecordRiderDeposit}
                onRecordMerchantPayout={handleRecordMerchantPayout}
              />
            )}

            {/* ==================== TAB 1: WALLETS ==================== */}
            {tab === "wallets" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
                    <Search
                      size={15}
                      style={{
                        position: "absolute",
                        top: "50%",
                        insetInlineStart: "12px",
                        transform: "translateY(-50%)",
                        color: "var(--text-secondary)",
                      }}
                    />
                    <input
                      className="form-control"
                      style={{ paddingInlineStart: "34px" }}
                      placeholder="بحث باسم المندوب / المتجر / الهاتف..."
                      value={walletSearch}
                      onChange={(e) => setWalletSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "160px" }}
                    value={walletTypeFilter}
                    onChange={(e) => setWalletTypeFilter(e.target.value)}
                  >
                    <option value="">كل المحافظ</option>
                    <option value="RIDER">محافظ المندوبين</option>
                    <option value="MERCHANT">محافظ المتاجر</option>
                    <option value="CUSTOMER">محافظ العملاء</option>
                    <option value="PLATFORM_REVENUE">خزينة المنصة</option>
                    <option value="PLATFORM_ESCROW">حساب الضمان</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>نوع المحفظة</th>
                        <th>المالك / الحساب</th>
                        <th>الرصيد المتاح</th>
                        <th>المحجوز</th>
                        <th>سقف الآجل</th>
                        <th>إجراءات التعبئة والقيود</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWallets.map((w) => {
                        const meta = WALLET_TYPE_AR[w.wallet_type] ?? {
                          label: w.wallet_type,
                          cls: "badge-slate",
                        };
                        return (
                          <tr key={w.id}>
                            <td>
                              <span className={`status-badge ${meta.cls}`}>{meta.label}</span>
                            </td>
                            <td>
                              <strong>{w.owner_name}</strong>
                              {w.owner_phone && (
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "start" }}>
                                  {w.owner_phone}
                                </div>
                              )}
                            </td>
                            <td>
                              <strong style={{ color: "#34D399" }}>{formatIQD(w.available_balance_iqd)}</strong>
                            </td>
                            <td>{formatIQD(w.held_balance_iqd)}</td>
                            <td>
                              {w.allow_credit ? (
                                <span className="status-badge badge-amber">
                                  حتى {formatIQD(w.credit_limit_iqd ?? 0)}
                                </span>
                              ) : (
                                <span className="status-badge badge-slate">غير مفعل</span>
                              )}
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  className="btn btn-yellow"
                                  style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                  onClick={() => {
                                    setQuickTargetWallet(w);
                                    setQuickModalOpen(true);
                                  }}
                                >
                                  <Plus size={13} /> تعبئة
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                  onClick={() => void openLedger(w)}
                                >
                                  <FileSpreadsheet size={13} /> كشف القيود
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                  onClick={() => {
                                    setCreditWallet(w);
                                    setCreditAllow(w.allow_credit);
                                    setCreditLimit(String(w.credit_limit_iqd ?? 25000));
                                  }}
                                  title="إعدادات السماح بالرصيد السالب / الآجل"
                                >
                                  <SlidersHorizontal size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  pagination={walletsPagination}
                  loading={loading}
                  onPageChange={(p) => {
                    const q = new URLSearchParams({ page: String(p), page_size: String(walletsPageSize) });
                    if (walletSearch.trim()) q.set("search", walletSearch.trim());
                    if (walletTypeFilter) q.set("wallet_type", walletTypeFilter);
                    void api
                      .getWalletsPage(q.toString())
                      .then((res) => {
                        setWallets(res.items);
                        setWalletsPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل المحافظ."));
                  }}
                  onPageSizeChange={(size) => {
                    setWalletsPageSize(size);
                    try { window.localStorage.setItem("jeebli_ps_wallets", String(size)); } catch { /* ignore */ }
                    const q = new URLSearchParams({ page: "1", page_size: String(size) });
                    if (walletSearch.trim()) q.set("search", walletSearch.trim());
                    if (walletTypeFilter) q.set("wallet_type", walletTypeFilter);
                    void api
                      .getWalletsPage(q.toString())
                      .then((res) => {
                        setWallets(res.items);
                        setWalletsPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل المحافظ."));
                  }}
                />
              </div>
            )}

            {/* ==================== TAB 2: TOPUPS ==================== */}
            {tab === "topups" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "150px" }}
                    value={topupStatusFilter}
                    onChange={(e) => setTopupStatusFilter(e.target.value)}
                  >
                    <option value="">كل الحالات</option>
                    <option value="PENDING">بانتظار الاعتماد</option>
                    <option value="APPROVED">تمت التعبئة والاعتماد</option>
                    <option value="REJECTED">مرفوض</option>
                  </select>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "170px" }}
                    value={topupMethodFilter}
                    onChange={(e) => setTopupMethodFilter(e.target.value)}
                  >
                    <option value="">كل وسائل الدفع</option>
                    <option value="ZAIN_CASH">زين كاش (ZainCash)</option>
                    <option value="MASTERCARD">ماستر كارد / كي كارد</option>
                    <option value="WHATSAPP">اتفاق واتساب</option>
                    <option value="WEBSITE_TRANSFER">الموقع / التطبيق</option>
                    <option value="CASH_OFFICE">نقداً في المكتب</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ marginInlineStart: "auto" }}
                    onClick={() => {
                      setQuickTargetWallet(null);
                      setQuickModalOpen(true);
                    }}
                  >
                    <Plus size={14} /> تعبئة فورية جديدة
                  </button>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>صاحب المحفظة</th>
                        <th>المبلغ</th>
                        <th>الوسيلة والمصدر</th>
                        <th>المرجع والإشعار</th>
                        <th>الحالة</th>
                        <th>الإجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTopups.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", color: "var(--text-secondary)" }}>
                            لا توجد عمليات شحن أو تعبئة مطابقة.
                          </td>
                        </tr>
                      ) : (
                        filteredTopups.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <strong>{t.owner_store_name || t.owner_name || t.owner_phone || "—"}</strong>
                              {t.owner_phone && (
                                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "start" }}>
                                  {t.owner_phone}
                                </div>
                              )}
                            </td>
                            <td>
                              <strong style={{ color: "#FFC700" }}>{formatIQD(t.amount_iqd)}</strong>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, fontSize: "12.5px" }}>
                                {t.method_label || METHOD_AR[t.method] || t.method}
                              </div>
                              <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                                {t.channel_source_label || CHANNEL_AR[t.channel_source || ""] || t.channel_source || "—"}
                              </div>
                            </td>
                            <td>
                              {t.transfer_reference && <div style={{ fontSize: "12px" }}>مرجع: {t.transfer_reference}</div>}
                              {t.sender_phone_or_card && <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>من: {t.sender_phone_or_card}</div>}
                              {t.reference_note && <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>{t.reference_note}</div>}
                              {t.receipt_display_url && (
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: "2px 7px", fontSize: "11px", marginTop: "3px" }}
                                  onClick={() => setPreviewReceiptUrl(t.receipt_display_url || null)}
                                >
                                  <ExternalLink size={11} /> عرض الإشعار
                                </button>
                              )}
                            </td>
                            <td>
                              <span
                                className={`status-badge ${
                                  t.status === "APPROVED"
                                    ? "badge-green"
                                    : t.status === "REJECTED"
                                      ? "badge-red"
                                      : "badge-amber"
                                }`}
                              >
                                {t.status === "APPROVED" ? "موافق عليها" : t.status === "REJECTED" ? "مرفوضة" : "قيد المراجعة"}
                              </span>
                            </td>
                            <td>
                              {t.status === "PENDING" ? (
                                <button
                                  type="button"
                                  className="btn btn-yellow"
                                  style={{ padding: "5px 12px", fontSize: "12px", fontWeight: 800 }}
                                  onClick={() => {
                                    setDecisionTopup(t);
                                    setDecisionNote("");
                                  }}
                                >
                                  <SlidersHorizontal size={13} /> اتخاذ قرار
                                </button>
                              ) : (
                                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="btn btn-ghost"
                                    style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                    onClick={() => {
                                      setDecisionTopup(t);
                                      setDecisionNote("");
                                    }}
                                  >
                                    التفاصيل
                                  </button>
                                  {t.reviewed_by_name && (
                                    <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                                      {t.reviewed_by_name}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  pagination={topupsPagination}
                  loading={loading}
                  onPageChange={(p) => {
                    const q = new URLSearchParams({ page: String(p), page_size: String(topupsPageSize) });
                    if (topupStatusFilter) q.set("status", topupStatusFilter);
                    if (topupMethodFilter) q.set("method", topupMethodFilter);
                    void api
                      .getTopUpsPage(q.toString())
                      .then((res) => {
                        setTopups(res.items);
                        setTopupsPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل طلبات التعبئة."));
                  }}
                  onPageSizeChange={(size) => {
                    setTopupsPageSize(size);
                    try { window.localStorage.setItem("jeebli_ps_topups", String(size)); } catch { /* ignore */ }
                    const q = new URLSearchParams({ page: "1", page_size: String(size) });
                    if (topupStatusFilter) q.set("status", topupStatusFilter);
                    if (topupMethodFilter) q.set("method", topupMethodFilter);
                    void api
                      .getTopUpsPage(q.toString())
                      .then((res) => {
                        setTopups(res.items);
                        setTopupsPagination(res.pagination);
                      })
                      .catch((e) => showToast("error", e instanceof Error ? e.message : "تعذر تحميل طلبات التعبئة."));
                  }}
                />
              </div>
            )}

            {/* ==================== TAB 4: GLOBAL LEDGER ==================== */}
            {tab === "ledger" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
                    <Search
                      size={15}
                      style={{
                        position: "absolute",
                        top: "50%",
                        insetInlineStart: "12px",
                        transform: "translateY(-50%)",
                        color: "var(--text-secondary)",
                      }}
                    />
                    <input
                      className="form-control"
                      style={{ paddingInlineStart: "34px" }}
                      placeholder="بحث بالوصف، المالك، المرجع..."
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="form-control"
                    style={{ width: "auto", minWidth: "160px" }}
                    value={ledgerEntryFilter}
                    onChange={(e) => setLedgerEntryFilter(e.target.value)}
                  >
                    <option value="">كل القيود</option>
                    <option value="TOPUP">تعبئة / شحن</option>
                    <option value="CREDIT">إيداع</option>
                    <option value="DEBIT">خصم</option>
                    <option value="COMMISSION">عمولة</option>
                    <option value="SETTLEMENT">صرف تسوية</option>
                    <option value="ADJUSTMENT">تسوية إدارية</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>المحفظة / المالك</th>
                        <th>النوع</th>
                        <th>المبلغ</th>
                        <th>الرصيد بعد</th>
                        <th>الوصف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLedger.map((entry) => (
                        <tr key={entry.id}>
                          <td style={{ fontSize: "11.5px" }}>{new Date(entry.created_at).toLocaleString("ar-IQ")}</td>
                          <td>
                            <strong>{entry.owner_name || "—"}</strong>
                            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                              {(WALLET_TYPE_AR[entry.wallet_type || ""]?.label) || entry.wallet_type}
                            </div>
                          </td>
                          <td>{ENTRY_TYPE_AR[entry.entry_type] || entry.entry_type}</td>
                          <td style={{ color: entry.amount_iqd >= 0 ? "#34D399" : "#F87171", fontWeight: 800 }}>
                            {formatIQD(entry.amount_iqd)}
                          </td>
                          <td>{formatIQD(entry.balance_after_iqd)}</td>
                          <td style={{ fontSize: "12.5px" }}>{entry.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  pagination={ledgerPagination}
                  loading={loading}
                  onPageChange={(p) => void loadLedgerPage(p, ledgerPageSize)}
                  onPageSizeChange={(ps) => void loadLedgerPage(1, ps)}
                />
              </div>
            )}

            {/* ==================== TAB 6: COMMISSIONS & RECONCILIATION ==================== */}
            {tab === "commissions" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <BillingSubscriptionsPanel onToast={showToast} />
                <form onSubmit={handleAddRule} className="panel-card" style={{ padding: "14px", gap: "10px" }}>
                  <strong style={{ fontSize: "14px" }}>إضافة قاعدة عمولة جديدة للمنصة</strong>
                  <div className="form-grid-2">
                    <input
                      className="form-control"
                      placeholder="اسم القاعدة (مثلاً: عمولة المطاعم 12%)"
                      value={ruleName}
                      onChange={(e) => setRuleName(e.target.value)}
                      required
                    />
                    <select
                      className="form-control"
                      value={ruleOrderType}
                      onChange={(e) => setRuleOrderType(e.target.value as typeof ruleOrderType)}
                    >
                      <option value="PARTNER_STORE">طلبات المطاعم والمتاجر</option>
                      <option value="PRIVATE_RIDER">طلبات المندوب الخاص</option>
                      <option value="NON_PARTNER_PURCHASE">شراء من متاجر غير مشتركة</option>
                    </select>
                    <select
                      className="form-control"
                      value={ruleFeeType}
                      onChange={(e) => setRuleFeeType(e.target.value as typeof ruleFeeType)}
                    >
                      <option value="PERCENT">نسبة مئوية (%)</option>
                      <option value="FIXED">مبلغ ثابت (د.ع)</option>
                      <option value="HYBRID">نسبة + مبلغ ثابت</option>
                    </select>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <input
                        type="number"
                        step="0.5"
                        className="form-control"
                        placeholder="النسبة %"
                        value={rulePct}
                        onChange={(e) => setRulePct(e.target.value)}
                      />
                      <input
                        type="number"
                        className="form-control"
                        placeholder="ثابت د.ع"
                        value={ruleFixed}
                        onChange={(e) => setRuleFixed(e.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-yellow" disabled={savingRule}>
                    <Plus size={15} /> {savingRule ? "جارٍ الإضافة..." : "حفظ قاعدة العمولة"}
                  </button>
                </form>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الاسم</th>
                      <th>مسار الطلب</th>
                      <th>النوع</th>
                      <th>القيمة</th>
                      <th>الحالة</th>
                      <th>تحكم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.name}</strong></td>
                        <td>{r.order_type}</td>
                        <td>{r.fee_type}</td>
                        <td>{r.percent_rate}% (+{r.fixed_iqd.toLocaleString("en-US")} د.ع)</td>
                        <td>
                          <span className={`status-badge ${r.is_active ? "badge-green" : "badge-slate"}`}>
                            {r.is_active ? "فعالة" : "معطلة"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "3px 9px", fontSize: "11px" }}
                              onClick={() => void handleToggleRule(r)}
                            >
                              {r.is_active ? "تعطيل" : "تفعيل"}
                            </button>
                            <button
                              type="button"
                              className="icon-action-btn danger"
                              onClick={() => void handleDeleteRule(r)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <strong style={{ fontSize: "14px" }}>سجل المطابقة المالية الشاملة (التدقيق المحاسبي)</strong>
                  <button type="button" className="btn btn-yellow" onClick={() => void handleReconcile()}>
                    <Scale size={15} /> تشغيل المطابقة المالية الآن
                  </button>
                </div>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>إجمالي الدائن</th>
                      <th>إجمالي المدين</th>
                      <th>الفارق</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recons.map((rc) => (
                      <tr key={rc.id}>
                        <td>{rc.run_date}</td>
                        <td>{formatIQD(rc.total_credits_iqd)}</td>
                        <td>{formatIQD(rc.total_debits_iqd)}</td>
                        <td>{formatIQD(rc.discrepancy_iqd)}</td>
                        <td>
                          <span className={`status-badge ${rc.status === "BALANCED" ? "badge-green" : "badge-red"}`}>
                            {rc.status === "BALANCED" ? "متطابق 100%" : "يوجد فرق"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ==================== TAB 7: FINANCE & PAYMENT SETTINGS ==================== */}
            {tab === "settings" && settings && (
              <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  تحكم كامل في حسابات التحويل اليدوي (زين كاش، ماستر كارد، واتساب المالية) وقواعد الشحن والسقف الائتماني.
                </div>

                <div className="form-grid-2">
                  {/* ZainCash Settings */}
                  <div className="finance-channel-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Smartphone size={15} color="#FFC700" /> محفظة زين كاش (ZainCash)
                      </strong>
                      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                        <input
                          type="checkbox"
                          checked={settings.zaincash_enabled}
                          onChange={(e) => setSettings({ ...settings, zaincash_enabled: e.target.checked })}
                        />
                        مفعلة
                      </label>
                    </div>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="رقم محفظة زين كاش (مثال: 0780...)"
                      value={settings.zaincash_wallet_number}
                      onChange={(e) => setSettings({ ...settings, zaincash_wallet_number: e.target.value })}
                    />
                    <input
                      className="form-control"
                      placeholder="اسم صاحب المحفظة"
                      value={settings.zaincash_account_name}
                      onChange={(e) => setSettings({ ...settings, zaincash_account_name: e.target.value })}
                    />
                  </div>

                  {/* MasterCard Settings */}
                  <div className="finance-channel-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <CreditCard size={15} color="#FFC700" /> بطاقة ماستر كارد / كي كارد
                      </strong>
                      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                        <input
                          type="checkbox"
                          checked={settings.mastercard_enabled}
                          onChange={(e) => setSettings({ ...settings, mastercard_enabled: e.target.checked })}
                        />
                        مفعلة
                      </label>
                    </div>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="رقم البطاقة"
                      value={settings.mastercard_card_number}
                      onChange={(e) => setSettings({ ...settings, mastercard_card_number: e.target.value })}
                    />
                    <input
                      className="form-control"
                      placeholder="الاسم على البطاقة"
                      value={settings.mastercard_holder_name}
                      onChange={(e) => setSettings({ ...settings, mastercard_holder_name: e.target.value })}
                    />
                  </div>

                  {/* WhatsApp Finance Settings */}
                  <div className="finance-channel-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <MessageCircle size={15} color="#34D399" /> واتساب اتفاقات الشحن والاشتراكات
                      </strong>
                      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                        <input
                          type="checkbox"
                          checked={settings.whatsapp_enabled}
                          onChange={(e) => setSettings({ ...settings, whatsapp_enabled: e.target.checked })}
                        />
                        مفعل
                      </label>
                    </div>
                    <input
                      className="form-control"
                      style={{ direction: "ltr" }}
                      placeholder="+964780..."
                      value={settings.whatsapp_finance_phone}
                      onChange={(e) => setSettings({ ...settings, whatsapp_finance_phone: e.target.value })}
                    />
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px" }}>
                      <input
                        type="checkbox"
                        checked={settings.website_transfer_enabled}
                        onChange={(e) => setSettings({ ...settings, website_transfer_enabled: e.target.checked })}
                      />
                      استقبال طلبات التحويل عبر الموقع والتطبيق
                    </label>
                  </div>

                  {/* Cash Office Settings */}
                  <div className="finance-channel-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <Banknote size={15} color="#FFC700" /> الاستلام النقدي في المكتب
                      </strong>
                      <label style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                        <input
                          type="checkbox"
                          checked={settings.cash_office_enabled}
                          onChange={(e) => setSettings({ ...settings, cash_office_enabled: e.target.checked })}
                        />
                        مفعل
                      </label>
                    </div>
                    <input
                      className="form-control"
                      placeholder="عنوان مكتب المالية"
                      value={settings.cash_office_address}
                      onChange={(e) => setSettings({ ...settings, cash_office_address: e.target.value })}
                    />
                  </div>
                </div>

                {/* Limits & Rules (Read-only outside dedicated financial authority) */}
                <div className="finance-channel-card">
                  <strong style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <Settings size={15} color="#FFC700" /> حدود الشحن والائتمان والعمولة الافتراضية
                    <span className="status-badge badge-slate" style={{ fontSize: "11px" }}>للقراءة فقط — محمية مالياً</span>
                  </strong>
                  <div className="form-grid-2">
                    <div className="form-field">
                      <label className="form-label">الحد الأدنى للشحن (د.ع)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        disabled
                        style={{ opacity: 0.78, cursor: "not-allowed" }}
                        className="form-control"
                        value={settings.min_topup_iqd}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">الحد الأقصى للشحن (د.ع)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        disabled
                        style={{ opacity: 0.78, cursor: "not-allowed" }}
                        className="form-control"
                        value={settings.max_topup_iqd}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">سقف الرصيد الآجل الافتراضي للمندوب (د.ع)</label>
                      <input
                        type="number"
                        dir="ltr"
                        readOnly
                        disabled
                        style={{ opacity: 0.78, cursor: "not-allowed" }}
                        className="form-control"
                        value={settings.default_rider_credit_limit_iqd}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">نسبة العمولة الافتراضية (%)</label>
                      <input
                        type="number"
                        dir="ltr"
                        step="0.5"
                        readOnly
                        disabled
                        style={{ opacity: 0.78, cursor: "not-allowed" }}
                        className="form-control"
                        value={settings.default_commission_percent}
                      />
                    </div>
                  </div>
                  <div className="form-field">
                    <label className="form-label">تعليمات التحويل الظاهرة للمندوب والمتجر</label>
                    <textarea
                      rows={2}
                      className="form-control"
                      style={{ minHeight: "64px" }}
                      value={settings.transfer_instructions_ar}
                      onChange={(e) => setSettings({ ...settings, transfer_instructions_ar: e.target.value })}
                    />
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px" }}>
                    <input
                      type="checkbox"
                      checked={settings.auto_notify_on_topup}
                      onChange={(e) => setSettings({ ...settings, auto_notify_on_topup: e.target.checked })}
                    />
                    إرسال إشعار تلقائي للمندوب أو المتجر فور تعبئة المحفظة
                  </label>
                </div>

                <button type="submit" className="btn btn-yellow" disabled={savingSettings}>
                  <CheckCircle2 size={15} /> {savingSettings ? "جارٍ الحفظ..." : "حفظ جميع إعدادات المالية"}
                </button>
              </form>
            )}
          </>
        )}
      </section>

      {/* ==================== LEDGER & MANUAL ADJUSTMENT MODAL ==================== */}
      {ledgerWallet && (
        <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={() => setLedgerWallet(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "740px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: "16px" }}>دفتر قيود: {ledgerWallet.owner_name}</h3>
                <div style={{ fontSize: "12px", color: "#34D399", marginTop: "3px" }}>
                  الرصيد المتاح الآن: {formatIQD(ledgerWallet.available_balance_iqd)}
                </div>
              </div>
              <button type="button" className="icon-action-btn" onClick={() => setLedgerWallet(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ gap: "12px" }}>
              <form onSubmit={handleAdjust} className="panel-card" style={{ padding: "12px", gap: "8px" }}>
                <strong style={{ fontSize: "13px" }}>إضافة قيد إداري يدوي</strong>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <select
                    className="form-control"
                    style={{ width: "auto" }}
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as typeof adjType)}
                  >
                    <option value="CREDIT">إيداع (+)</option>
                    <option value="DEBIT">خصم (-)</option>
                    <option value="ADJUSTMENT">تسوية (+)</option>
                  </select>
                  <input
                    className="form-control"
                    style={{ width: "140px" }}
                    type="number"
                    min="1"
                    placeholder="المبلغ (د.ع)"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    required
                  />
                  <input
                    className="form-control"
                    style={{ flex: 1, minWidth: "180px" }}
                    placeholder="وصف / سبب القيد..."
                    value={adjDesc}
                    onChange={(e) => setAdjDesc(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-yellow" disabled={adjusting}>
                    {adjusting ? "جارٍ الحفظ..." : "تنفيذ القيد"}
                  </button>
                </div>
              </form>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>النوع</th>
                    <th>المبلغ</th>
                    <th>الرصيد بعد</th>
                    <th>الوصف</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{ENTRY_TYPE_AR[entry.entry_type] || entry.entry_type}</td>
                      <td style={{ color: entry.amount_iqd >= 0 ? "#34D399" : "#F87171", fontWeight: 700 }}>
                        {formatIQD(entry.amount_iqd)}
                      </td>
                      <td>{formatIQD(entry.balance_after_iqd)}</td>
                      <td>{entry.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CREDIT LIMIT SETTINGS MODAL ==================== */}
      {creditWallet && (
        <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={() => setCreditWallet(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "440px" }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveCreditSettings} style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, fontSize: "15.5px" }}>إعدادات سقف الآجل: {creditWallet.owner_name}</h3>
                <button type="button" className="icon-action-btn" onClick={() => setCreditWallet(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="modal-body" style={{ gap: "12px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                  <input type="checkbox" checked={creditAllow} onChange={(e) => setCreditAllow(e.target.checked)} />
                  السماح بالرصيد السالب (العمل بالآجل)
                </label>
                {creditAllow && (
                  <div className="form-field">
                    <label className="form-label">الحد الأقصى للآجل (د.ع)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={creditLimit}
                      onChange={(e) => setCreditLimit(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setCreditWallet(null)}>
                  إلغاء
                </button>
                <button type="submit" className="btn btn-yellow" disabled={savingCredit}>
                  {savingCredit ? "جارٍ الحفظ..." : "حفظ الإعداد"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TOP-UP REVIEW & DECISION MODAL ==================== */}
      {decisionTopup && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 115 }}
          onClick={() => {
            if (!processingDecision) setDecisionTopup(null);
          }}
        >
          <div
            className="modal-box modal-box-structured"
            style={{
              maxWidth: "560px",
              borderRadius: "18px",
              overflow: "hidden",
              border: "1px solid rgba(15, 37, 84, 0.16)",
              boxShadow: "0 28px 65px rgba(7, 23, 51, 0.34)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: "linear-gradient(135deg, #071733 0%, #102A5C 55%, #163775 100%)",
                color: "#FFFFFF",
                padding: "18px 22px",
                borderBottom: "3px solid #FFC700",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "12px",
                    background: "rgba(255, 199, 0, 0.16)",
                    border: "1px solid rgba(255, 199, 0, 0.42)",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <Wallet size={20} color="#FFC700" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#FFFFFF" }}>
                    مراجعة طلب تعبئة المحفظة
                  </h3>
                  <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.78)", marginTop: "2px" }}>
                    {decisionTopup.status === "PENDING"
                      ? "راجع تفاصيل الطلب واختر الموافقة لإضافة الرصيد أو الرفض"
                      : "تفاصيل وحالة قرار طلب التعبئة"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="mp-drawer-close-btn"
                onClick={() => setDecisionTopup(null)}
                disabled={processingDecision !== null}
                aria-label="إغلاق"
              >
                <X size={17} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: "18px 22px", gap: "14px" }}>
              {/* Amount & Status Highlight */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "12px",
                  padding: "14px 16px",
                  borderRadius: "14px",
                  background: "rgba(15, 37, 84, 0.04)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>مبلغ التعبئة المطلوب</div>
                  <div style={{ fontSize: "22px", fontWeight: 900, color: "#0F2554", marginTop: "2px" }}>
                    {formatIQD(decisionTopup.amount_iqd)}
                  </div>
                </div>
                <span
                  className={`status-badge ${
                    decisionTopup.status === "APPROVED"
                      ? "badge-green"
                      : decisionTopup.status === "REJECTED"
                        ? "badge-red"
                        : "badge-amber"
                  }`}
                  style={{ fontSize: "12.5px", padding: "5px 12px" }}
                >
                  {decisionTopup.status === "APPROVED"
                    ? "موافق عليها"
                    : decisionTopup.status === "REJECTED"
                      ? "مرفوضة"
                      : "قيد المراجعة"}
                </span>
              </div>

              {/* Details Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>صاحب المحفظة</div>
                  <strong style={{ fontSize: "13.5px", display: "block", marginTop: "2px" }}>
                    {decisionTopup.owner_store_name || decisionTopup.owner_name || decisionTopup.owner_phone || "—"}
                  </strong>
                  {decisionTopup.owner_phone && (
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                      {decisionTopup.owner_phone}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>نوع المحفظة</div>
                  <strong style={{ fontSize: "13px", display: "block", marginTop: "2px" }}>
                    {WALLET_TYPE_AR[decisionTopup.wallet_type]?.label || decisionTopup.wallet_type}
                  </strong>
                </div>

                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>وسيلة الدفع والمصدر</div>
                  <strong style={{ fontSize: "13px", display: "block", marginTop: "2px" }}>
                    {decisionTopup.method_label || METHOD_AR[decisionTopup.method] || decisionTopup.method}
                  </strong>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                    {decisionTopup.channel_source_label ||
                      CHANNEL_AR[decisionTopup.channel_source || ""] ||
                      decisionTopup.channel_source ||
                      "—"}
                  </div>
                </div>

                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>تاريخ الإحالة / الطلب</div>
                  <strong style={{ fontSize: "12.5px", display: "block", marginTop: "2px" }}>
                    {new Date(decisionTopup.created_at).toLocaleString("ar-IQ")}
                  </strong>
                </div>
              </div>

              {decisionTopup.reference_note && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "rgba(255, 199, 0, 0.08)",
                    border: "1px solid rgba(255, 199, 0, 0.3)",
                    fontSize: "12.5px",
                  }}
                >
                  <strong style={{ display: "block", fontSize: "11.5px", marginBottom: "3px" }}>
                    ملاحظة الإحالة / الاتفاق:
                  </strong>
                  <span>{decisionTopup.reference_note}</span>
                </div>
              )}

              {decisionTopup.receipt_display_url && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", marginBottom: "8px", textAlign: "right" }}>
                    صورة إشعار التحويل المرفقة
                  </div>
                  <img
                    src={decisionTopup.receipt_display_url}
                    alt="إشعار التحويل"
                    style={{
                      maxWidth: "100%",
                      maxHeight: "200px",
                      borderRadius: "8px",
                      objectFit: "contain",
                      cursor: "pointer",
                    }}
                    onClick={() => setPreviewReceiptUrl(decisionTopup.receipt_display_url || null)}
                  />
                </div>
              )}

              {decisionTopup.status === "PENDING" ? (
                <div className="form-field" style={{ marginBottom: 0 }}>
                  <label className="form-label">ملاحظة / سبب الرفض (اختياري عند الرفض)</label>
                  <input
                    className="form-control"
                    placeholder="مثال: لم يتم استلام الحوالة أو المبلغ غير مطابق..."
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                  />
                </div>
              ) : (
                decisionTopup.reviewed_by_name && (
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    تم اتخاذ القرار بواسطة: <strong>{decisionTopup.reviewed_by_name}</strong>
                    {decisionTopup.reviewed_at && (
                      <> · {new Date(decisionTopup.reviewed_at).toLocaleString("ar-IQ")}</>
                    )}
                  </div>
                )
              )}
            </div>

            <div
              className="modal-footer"
              style={{
                padding: "14px 22px",
                borderTop: "1px solid var(--border-subtle)",
                background: "var(--bg-surface-2, rgba(15, 37, 84, 0.02))",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDecisionTopup(null)}
                disabled={processingDecision !== null}
              >
                إغلاق
              </button>

              {decisionTopup.status === "PENDING" && (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={processingDecision !== null}
                    onClick={() => void handleTopupAction(decisionTopup.id, false, decisionNote)}
                    style={{ fontWeight: 800, padding: "8px 16px" }}
                  >
                    <XCircle size={15} />
                    {processingDecision === "reject" ? "جارٍ الرفض..." : "مرفوضة"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-yellow"
                    disabled={processingDecision !== null}
                    onClick={() => void handleTopupAction(decisionTopup.id, true)}
                    style={{ fontWeight: 800, padding: "8px 18px" }}
                  >
                    <CheckCircle2 size={15} />
                    {processingDecision === "approve" ? "جارٍ الاعتماد..." : "موافق عليها (إضافة الرصيد)"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== RECEIPT PREVIEW MODAL ==================== */}
      {previewReceiptUrl && (
        <div className="modal-backdrop" style={{ zIndex: 90 }} onClick={() => setPreviewReceiptUrl(null)}>
          <div className="modal-box modal-box-structured" style={{ maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: "15.5px" }}>معاينة إشعار التحويل المالي</h3>
              <button type="button" className="icon-action-btn" onClick={() => setPreviewReceiptUrl(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body" style={{ textAlign: "center" }}>
              <img
                src={previewReceiptUrl}
                alt="إشعار التحويل"
                style={{ maxWidth: "100%", maxHeight: "420px", borderRadius: "10px", objectFit: "contain" }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== SHARED QUICK TOP-UP MODAL ==================== */}
      <QuickTopUpModal
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        preselectedWallet={quickTargetWallet}
        onSuccess={(msg) => {
          showToast("success", msg);
          void loadAll(true);
          onChanged?.();
        }}
      />

      {/* Keep unused icon guard clean if needed */}
      <span style={{ display: "none" }}>
        <Activity size={1} />
        <BookOpen size={1} />
        <ShieldAlert size={1} />
      </span>
    </div>
  );
}
