import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Banknote,
  Bike,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  MessageCircle,
  Search,
  Send,
  Smartphone,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../api/client";
import type {
  CustomerRecord,
  FinanceSettingsRecord,
  RiderRecord,
  WalletRecord,
} from "../types/api";

export interface QuickTopUpTargetRider {
  id: string;
  full_name: string;
  phone: string;
  wallet_balance_iqd?: number;
}

interface QuickTopUpModalProps {
  open: boolean;
  onClose: () => void;
  preselectedRider?: QuickTopUpTargetRider | null;
  preselectedWallet?: WalletRecord | null;
  onSuccess: (message: string) => void;
}

type RecipientKind = "RIDER" | "CUSTOMER";

interface RecipientOption {
  kind: RecipientKind;
  id: string;
  wallet_id?: string | null;
  full_name: string;
  phone: string;
  balance_iqd: number;
  subtitle?: string;
}

const WALLET_METHODS = [
  { code: "ZAIN_CASH", label: "زين كاش", sub: "ZainCash", icon: Smartphone },
  { code: "MASTERCARD", label: "ماستر كارد", sub: "Master / QiCard", icon: CreditCard },
  { code: "WHATSAPP", label: "اتفاق واتساب", sub: "تحويل وتأكيد مباشر", icon: MessageCircle },
  { code: "WEBSITE_TRANSFER", label: "الموقع / التطبيق", sub: "إشعار تحويل إلكتروني", icon: Building2 },
  { code: "CASH_OFFICE", label: "نقداً في المكتب", sub: "استلام مباشر", icon: Banknote },
];

const CHANNEL_SOURCES = [
  { code: "WHATSAPP", label: "اتفاق عبر الواتساب" },
  { code: "WEBSITE", label: "عبر الموقع / التطبيق" },
  { code: "ADMIN_MANUAL", label: "تعبئة يدوية من الإدارة" },
  { code: "OFFICE", label: "المكتب المباشر" },
];

const QUICK_AMOUNTS = [10000, 25000, 50000, 100000, 250000];

function normalizePhoneSearch(value: string): string {
  const arabicDigits: Record<string, string> = {
    "٠": "0",
    "١": "1",
    "٢": "2",
    "٣": "3",
    "٤": "4",
    "٥": "5",
    "٦": "6",
    "٧": "7",
    "٨": "8",
    "٩": "9",
  };
  let normalized = value
    .replace(/[٠-٩]/g, (d) => arabicDigits[d] ?? d)
    .replace(/[\s\-()]+/g, "")
    .toLowerCase();
  if (normalized.startsWith("+964")) {
    normalized = "0" + normalized.slice(4);
  } else if (normalized.startsWith("00964")) {
    normalized = "0" + normalized.slice(5);
  } else if (normalized.startsWith("964") && normalized.length >= 12) {
    normalized = "0" + normalized.slice(3);
  }
  return normalized;
}

export function QuickTopUpModal({
  open,
  onClose,
  preselectedRider = null,
  preselectedWallet = null,
  onSuccess,
}: QuickTopUpModalProps) {
  const [settings, setSettings] = useState<FinanceSettingsRecord | null>(null);
  const [riders, setRiders] = useState<RiderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  const [selectedRecipient, setSelectedRecipient] = useState<{
    kind: RecipientKind;
    id: string;
  } | null>(null);
  const [recipientFilter, setRecipientFilter] = useState<"ALL" | "CUSTOMER" | "RIDER">("ALL");
  const [recipientSearch, setRecipientSearch] = useState("");

  const [method, setMethod] = useState("ZAIN_CASH");
  const [channelSource, setChannelSource] = useState("WHATSAPP");
  const [amountIqd, setAmountIqd] = useState("25000");
  const [referenceNote, setReferenceNote] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [sendNotification, setSendNotification] = useState(true);
  const [submittingAction, setSubmittingAction] = useState<"instant" | "refer" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setMethod("ZAIN_CASH");
    setChannelSource("WHATSAPP");
    setReferenceNote("");
    setReceiptFile(null);
    setSendNotification(true);
    setRecipientSearch("");
    setRecipientFilter("ALL");
    setSelectedRecipient(
      preselectedRider ? { kind: "RIDER", id: preselectedRider.id } : null
    );
    setAmountIqd("25000");

    void api
      .getFinanceSettings()
      .then(setSettings)
      .catch(() => {});

    if (!preselectedRider && !preselectedWallet) {
      setLoadingRecipients(true);
      void Promise.allSettled([api.getAdminRiders(), api.getCustomers()])
        .then(([ridersRes, customersRes]) => {
          setRiders(ridersRes.status === "fulfilled" ? ridersRes.value : []);
          setCustomers(customersRes.status === "fulfilled" ? customersRes.value : []);
        })
        .finally(() => setLoadingRecipients(false));
    }
  }, [open, preselectedRider?.id, preselectedWallet?.id]);

  const allRecipients = useMemo<RecipientOption[]>(() => {
    const customerOptions: RecipientOption[] = customers.map((c) => ({
      kind: "CUSTOMER",
      id: c.id,
      wallet_id: c.wallet_id ?? null,
      full_name: c.full_name || "عميل",
      phone: c.phone || "",
      balance_iqd: Number(c.wallet_balance_iqd ?? 0),
      subtitle: c.city_name || undefined,
    }));
    const riderOptions: RecipientOption[] = riders.map((r) => ({
      kind: "RIDER",
      id: r.id,
      full_name: r.full_name || "مندوب",
      phone: r.phone || "",
      balance_iqd: Number(r.wallet_balance_iqd ?? 0),
      subtitle: r.vehicle_type || undefined,
    }));
    return [...customerOptions, ...riderOptions];
  }, [customers, riders]);

  const filteredRecipients = useMemo<RecipientOption[]>(() => {
    const rawQ = recipientSearch.trim().toLowerCase();
    const normQ = normalizePhoneSearch(recipientSearch.trim());

    return allRecipients.filter((item) => {
      if (recipientFilter === "CUSTOMER" && item.kind !== "CUSTOMER") return false;
      if (recipientFilter === "RIDER" && item.kind !== "RIDER") return false;
      if (!rawQ) return true;
      const nameMatch = item.full_name.toLowerCase().includes(rawQ);
      const phoneRawMatch = item.phone.toLowerCase().includes(rawQ);
      const phoneNormMatch =
        normQ.length > 0 && normalizePhoneSearch(item.phone).includes(normQ);
      const subMatch = (item.subtitle || "").toLowerCase().includes(rawQ);
      return nameMatch || phoneRawMatch || phoneNormMatch || subMatch;
    });
  }, [allRecipients, recipientFilter, recipientSearch]);

  const activeRecipient = useMemo<RecipientOption | null>(() => {
    if (preselectedRider) {
      return {
        kind: "RIDER",
        id: preselectedRider.id,
        full_name: preselectedRider.full_name || "مندوب",
        phone: preselectedRider.phone || "",
        balance_iqd: Number(preselectedRider.wallet_balance_iqd ?? 0),
      };
    }
    if (!selectedRecipient) return null;
    return (
      allRecipients.find(
        (item) =>
          item.kind === selectedRecipient.kind && item.id === selectedRecipient.id
      ) || null
    );
  }, [preselectedRider, selectedRecipient, allRecipients]);

  if (!open) return null;

  function copyValue(label: string, val: string) {
    void navigator.clipboard?.writeText(val);
    setCopiedLabel(label);
    window.setTimeout(() => setCopiedLabel(null), 1800);
  }

  async function submitTopUp(submitAsPending: boolean) {
    setErrorMsg(null);
    setSubmittingAction(submitAsPending ? "refer" : "instant");

    try {
      const amt = Number(amountIqd);
      if (!amt || amt < 1000) {
        setErrorMsg("الحد الأدنى لمبلغ التعبئة هو 1,000 د.ع.");
        setSubmittingAction(null);
        return;
      }

      const fd = new FormData();
      if (preselectedWallet) {
        fd.append("wallet_id", preselectedWallet.id);
      } else if (activeRecipient?.kind === "CUSTOMER") {
        if (activeRecipient.wallet_id) {
          fd.append("wallet_id", activeRecipient.wallet_id);
        }
        fd.append("customer_id", activeRecipient.id);
      } else if (activeRecipient?.kind === "RIDER") {
        fd.append("rider_id", activeRecipient.id);
      } else {
        setErrorMsg("يرجى البحث واختيار العميل أو المندوب المستهدف أولاً.");
        setSubmittingAction(null);
        return;
      }

      const targetLabel = preselectedWallet?.owner_name || activeRecipient?.full_name || "الحساب المحدد";
      const confirmMsg = submitAsPending
        ? `تأكيد إحالة طلب تعبئة رصيد «${targetLabel}» بمبلغ ${amt.toLocaleString("en-US")} د.ع للموافقة؟`
        : `تأكيد تنفيذ عملية مالية فورية: إضافة ${amt.toLocaleString("en-US")} د.ع إلى محفظة «${targetLabel}»؟`;
      if (!window.confirm(confirmMsg)) {
        setSubmittingAction(null);
        return;
      }

      fd.append("amount_iqd", String(amt));
      fd.append("method", method);
      fd.append("channel_source", channelSource);
      if (referenceNote.trim()) fd.append("reference_note", referenceNote.trim());
      fd.append("send_notification", String(sendNotification));
      fd.append("submit_as_pending", String(submitAsPending));
      if (receiptFile) fd.append("receipt_file", receiptFile);

      const res = await api.createManualTopUp(fd);
      if (submitAsPending) {
        onSuccess(
          `تمت إحالة طلب تعبئة «${res.wallet.owner_name}» بمبلغ ${amt.toLocaleString("en-US")} د.ع إلى تبويب «طلبات التعبئة» بانتظار موافقة صاحب المنصة.`
        );
      } else {
        onSuccess(
          `تمت تعبئة رصيد «${res.wallet.owner_name}» بمبلغ ${amt.toLocaleString("en-US")} د.ع بنجاح.`
        );
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تنفيذ العملية، يرجى التحقق والمحاولة.");
    } finally {
      setSubmittingAction(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submitTopUp(false);
  }

  return (
    <div className="modal-backdrop" style={{ zIndex: 110 }} onClick={onClose}>
      <div
        className="modal-box modal-box-structured"
        style={{
          maxWidth: "700px",
          borderRadius: "18px",
          overflow: "hidden",
          border: "1px solid rgba(15, 37, 84, 0.14)",
          boxShadow: "0 28px 65px rgba(7, 23, 51, 0.34)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}
        >
          {/* Executive Header */}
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
                  width: "42px",
                  height: "42px",
                  borderRadius: "12px",
                  background: "rgba(255, 199, 0, 0.16)",
                  border: "1px solid rgba(255, 199, 0, 0.42)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Wallet size={21} color="#FFC700" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: "16.5px", fontWeight: 800, color: "#FFFFFF" }}>
                  تعبئة رصيد محفظة
                </h3>
                <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.78)", marginTop: "2px" }}>
                  شحن فوري لمحفظة العملاء أو المندوبين مع التوثيق التلقائي في دفتر القيود
                </div>
              </div>
            </div>
            <button
              type="button"
              className="mp-drawer-close-btn"
              onClick={onClose}
              aria-label="إغلاق"
            >
              <X size={17} />
            </button>
          </div>

          <div className="modal-body" style={{ gap: "14px", padding: "18px 22px" }}>
            {errorMsg && <div className="toast-banner error">{errorMsg}</div>}

            {/* Quick reference bar of company payment numbers */}
            {settings && (
              <div
                className="finance-channel-bar"
                style={{
                  borderRadius: "12px",
                  padding: "8px 10px",
                  background: "rgba(255, 199, 0, 0.07)",
                  border: "1px solid rgba(255, 199, 0, 0.25)",
                }}
              >
                {settings.zaincash_enabled && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "4px 9px", fontSize: "11.5px" }}
                    onClick={() => copyValue("zain", settings.zaincash_wallet_number)}
                  >
                    <Smartphone size={12} color="#D97706" />
                    <span>زين كاش: {settings.zaincash_wallet_number}</span>
                    <Copy size={11} />
                    {copiedLabel === "zain" && <CheckCircle2 size={11} color="#10B981" />}
                  </button>
                )}
                {settings.mastercard_enabled && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "4px 9px", fontSize: "11.5px" }}
                    onClick={() => copyValue("mc", settings.mastercard_card_number)}
                  >
                    <CreditCard size={12} color="#D97706" />
                    <span>ماستر: {settings.mastercard_card_number}</span>
                    <Copy size={11} />
                    {copiedLabel === "mc" && <CheckCircle2 size={11} color="#10B981" />}
                  </button>
                )}
                {settings.whatsapp_enabled && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "4px 9px", fontSize: "11.5px" }}
                    onClick={() => copyValue("wa", settings.whatsapp_finance_phone)}
                  >
                    <MessageCircle size={12} color="#10B981" />
                    <span>واتساب: {settings.whatsapp_finance_phone}</span>
                    <Copy size={11} />
                    {copiedLabel === "wa" && <CheckCircle2 size={11} color="#10B981" />}
                  </button>
                )}
              </div>
            )}

            {/* Target Recipient / Wallet Section */}
            {preselectedWallet ? (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(16, 185, 129, 0.08)",
                  border: "1px solid rgba(16, 185, 129, 0.28)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>المحفظة المستهدفة</div>
                  <strong style={{ fontSize: "14px" }}>{preselectedWallet.owner_name}</strong>
                </div>
                <strong style={{ color: "#10B981", fontSize: "14px" }}>
                  الرصيد الحالي: {preselectedWallet.available_balance_iqd.toLocaleString("en-US")} د.ع
                </strong>
              </div>
            ) : preselectedRider ? (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(255, 199, 0, 0.08)",
                  border: "1px solid rgba(255, 199, 0, 0.35)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>المندوب المستهدف</div>
                  <div>
                    <strong>{preselectedRider.full_name || "مندوب"}</strong>{" "}
                    <span
                      style={{
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                        direction: "ltr",
                        display: "inline-block",
                      }}
                    >
                      ({preselectedRider.phone})
                    </span>
                  </div>
                </div>
                {preselectedRider.wallet_balance_iqd !== undefined && (
                  <strong style={{ color: "#10B981", fontSize: "14px" }}>
                    الرصيد الحالي: {preselectedRider.wallet_balance_iqd.toLocaleString("en-US")} د.ع
                  </strong>
                )}
              </div>
            ) : (
              <div
                style={{
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "14px",
                  padding: "12px",
                  background: "var(--bg-surface-2, rgba(15, 37, 84, 0.02))",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <label className="form-label" style={{ margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
                    <Users size={15} color="#0F2554" />
                    <span>اختر المستفيد (عميل أو مندوب) *</span>
                  </label>

                  <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
                    {[
                      { id: "ALL" as const, label: `الكل (${allRecipients.length})` },
                      { id: "CUSTOMER" as const, label: `العملاء (${customers.length})` },
                      { id: "RIDER" as const, label: `المندوبون (${riders.length})` },
                    ].map((tabItem) => (
                      <button
                        key={tabItem.id}
                        type="button"
                        onClick={() => setRecipientFilter(tabItem.id)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: "999px",
                          fontSize: "11.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                          border:
                            recipientFilter === tabItem.id
                              ? "1px solid #0F2554"
                              : "1px solid var(--border-subtle)",
                          background:
                            recipientFilter === tabItem.id ? "#0F2554" : "transparent",
                          color:
                            recipientFilter === tabItem.id
                              ? "#FFC700"
                              : "var(--text-secondary)",
                        }}
                      >
                        {tabItem.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Recipient Summary Banner */}
                {activeRecipient && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background:
                        activeRecipient.kind === "CUSTOMER"
                          ? "rgba(14, 165, 233, 0.1)"
                          : "rgba(255, 199, 0, 0.13)",
                      border:
                        activeRecipient.kind === "CUSTOMER"
                          ? "1px solid rgba(14, 165, 233, 0.35)"
                          : "1px solid rgba(255, 199, 0, 0.45)",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                      <div
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "9px",
                          background:
                            activeRecipient.kind === "CUSTOMER" ? "#0284C7" : "#0F2554",
                          color: activeRecipient.kind === "CUSTOMER" ? "#FFFFFF" : "#FFC700",
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                        }}
                      >
                        {activeRecipient.kind === "CUSTOMER" ? (
                          <User size={16} />
                        ) : (
                          <Bike size={16} />
                        )}
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <strong style={{ fontSize: "13.5px" }}>{activeRecipient.full_name}</strong>
                          <span
                            style={{
                              fontSize: "10.5px",
                              fontWeight: 800,
                              padding: "1px 7px",
                              borderRadius: "999px",
                              background:
                                activeRecipient.kind === "CUSTOMER"
                                  ? "rgba(2, 132, 199, 0.16)"
                                  : "rgba(15, 37, 84, 0.14)",
                              color:
                                activeRecipient.kind === "CUSTOMER" ? "#0369A1" : "#0F2554",
                            }}
                          >
                            {activeRecipient.kind === "CUSTOMER" ? "عميل" : "مندوب"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "var(--text-secondary)",
                            direction: "ltr",
                            textAlign: "right",
                          }}
                        >
                          {activeRecipient.phone}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <div style={{ textAlign: "left" }}>
                        <div style={{ fontSize: "10.5px", color: "var(--text-secondary)" }}>
                          الرصيد الحالي
                        </div>
                        <strong style={{ color: "#10B981", fontSize: "13px" }}>
                          {activeRecipient.balance_iqd.toLocaleString("en-US")} د.ع
                        </strong>
                      </div>
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="إلغاء الاختيار"
                        onClick={() => setSelectedRecipient(null)}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Dynamic Search Input (RTL-safe Flexbox) */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "0 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface, #FFFFFF)",
                    minHeight: "40px",
                  }}
                >
                  <Search size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder="ابحث باسم العميل أو المندوب أو رقم الهاتف (0780...)..."
                    style={{
                      flex: 1,
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      color: "inherit",
                      fontSize: "13px",
                      padding: "8px 0",
                    }}
                  />
                  {recipientSearch && (
                    <button
                      type="button"
                      onClick={() => setRecipientSearch("")}
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: "var(--text-secondary)",
                        display: "grid",
                        placeItems: "center",
                        padding: "2px",
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Scrollable Search Results */}
                <div
                  style={{
                    maxHeight: "185px",
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: "5px",
                    paddingLeft: "2px",
                  }}
                >
                  {loadingRecipients ? (
                    <div
                      style={{
                        padding: "16px",
                        textAlign: "center",
                        fontSize: "12.5px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      جارٍ تحميل قائمة العملاء والمندوبين...
                    </div>
                  ) : filteredRecipients.length === 0 ? (
                    <div
                      style={{
                        padding: "16px",
                        textAlign: "center",
                        fontSize: "12.5px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      لا توجد نتائج مطابقة للبحث «{recipientSearch}»
                    </div>
                  ) : (
                    filteredRecipients.slice(0, 60).map((item) => {
                      const isSelected =
                        selectedRecipient?.kind === item.kind &&
                        selectedRecipient?.id === item.id;
                      const isCustomer = item.kind === "CUSTOMER";
                      return (
                        <button
                          key={`${item.kind}-${item.id}`}
                          type="button"
                          onClick={() =>
                            setSelectedRecipient({ kind: item.kind, id: item.id })
                          }
                          style={{
                            width: "100%",
                            textAlign: "right",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            padding: "8px 11px",
                            borderRadius: "10px",
                            cursor: "pointer",
                            transition: "all 0.14s ease",
                            border: isSelected
                              ? "1.5px solid #0F2554"
                              : "1px solid var(--border-subtle)",
                            background: isSelected
                              ? "rgba(15, 37, 84, 0.08)"
                              : "var(--bg-surface, #FFFFFF)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
                            <div
                              style={{
                                width: "30px",
                                height: "30px",
                                borderRadius: "8px",
                                background: isCustomer
                                  ? "rgba(2, 132, 199, 0.12)"
                                  : "rgba(255, 199, 0, 0.18)",
                                color: isCustomer ? "#0284C7" : "#B45309",
                                display: "grid",
                                placeItems: "center",
                                flexShrink: 0,
                              }}
                            >
                              {isCustomer ? <User size={14} /> : <Bike size={14} />}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  flexWrap: "wrap",
                                }}
                              >
                                <span
                                  style={{
                                    fontWeight: 700,
                                    fontSize: "13px",
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {item.full_name}
                                </span>
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 800,
                                    padding: "1px 6px",
                                    borderRadius: "999px",
                                    background: isCustomer
                                      ? "rgba(2, 132, 199, 0.12)"
                                      : "rgba(15, 37, 84, 0.1)",
                                    color: isCustomer ? "#0369A1" : "#0F2554",
                                  }}
                                >
                                  {isCustomer ? "عميل" : "مندوب"}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: "11.5px",
                                  color: "var(--text-secondary)",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                }}
                              >
                                <span style={{ direction: "ltr" }}>{item.phone}</span>
                                {item.subtitle && <span>· {item.subtitle}</span>}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                            <span
                              style={{
                                fontSize: "12px",
                                fontWeight: 700,
                                color: item.balance_iqd > 0 ? "#10B981" : "var(--text-secondary)",
                              }}
                            >
                              {item.balance_iqd.toLocaleString("en-US")} د.ع
                            </span>
                            {isSelected && (
                              <span
                                style={{
                                  width: "20px",
                                  height: "20px",
                                  borderRadius: "999px",
                                  background: "#0F2554",
                                  color: "#FFC700",
                                  display: "grid",
                                  placeItems: "center",
                                }}
                              >
                                <Check size={12} />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Payment method */}
            <div className="form-field">
              <label className="form-label">وسيلة الدفع / التحويل *</label>
              <div className="payment-method-grid">
                {WALLET_METHODS.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.code}
                      type="button"
                      className={`payment-method-card ${method === m.code ? "active" : ""}`}
                      onClick={() => setMethod(m.code)}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontWeight: 800,
                          fontSize: "12.5px",
                        }}
                      >
                        <Icon size={14} color="#FFC700" />
                        <span>{m.label}</span>
                      </div>
                      <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                        {m.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Channel Source */}
            <div className="form-field">
              <label className="form-label">مصدر الاتفاق / الطلب</label>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {CHANNEL_SOURCES.map((src) => (
                  <button
                    key={src.code}
                    type="button"
                    className={`quick-amount-chip ${channelSource === src.code ? "active" : ""}`}
                    onClick={() => setChannelSource(src.code)}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Amount */}
            <div className="form-field">
              <label className="form-label">المبلغ المدفوع (د.ع) *</label>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`quick-amount-chip ${Number(amountIqd) === amt ? "active" : ""}`}
                    onClick={() => setAmountIqd(String(amt))}
                  >
                    {amt.toLocaleString("en-US")} د.ع
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="1000"
                className="form-control"
                value={amountIqd}
                onChange={(e) => setAmountIqd(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">ملاحظة الاتفاق (واتساب / الموقع / الإدارة)</label>
              <input
                className="form-control"
                placeholder="مثال: تم استلام الحوالة على زين كاش وتأكيدها عبر الواتساب..."
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label">إرفاق صورة إشعار التحويل (اختياري — JPG/PNG/PDF)</label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px dashed var(--border-subtle)",
                }}
              >
                <label
                  className="btn btn-ghost"
                  style={{ cursor: "pointer", padding: "6px 12px", fontSize: "12px" }}
                >
                  <Upload size={14} /> اختيار صورة الإشعار
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = "";
                      setReceiptFile(f);
                    }}
                  />
                </label>
                <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  {receiptFile ? receiptFile.name : "لم يتم اختيار ملف"}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px" }}>
                <input
                  type="checkbox"
                  checked={sendNotification}
                  onChange={(e) => setSendNotification(e.target.checked)}
                />
                إرسال إشعار فوري للمستفيد بالتأكيد
              </label>
            </div>
          </div>

          <div
            className="modal-footer"
            style={{
              padding: "14px 22px",
              borderTop: "1px solid var(--border-subtle)",
              background: "var(--bg-surface-2, rgba(15, 37, 84, 0.02))",
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submittingAction !== null}>
              إلغاء
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={submittingAction !== null}
              onClick={() => void submitTopUp(true)}
              style={{
                borderColor: "#0F2554",
                color: "#0F2554",
                background: "rgba(15, 37, 84, 0.06)",
                fontWeight: 800,
              }}
              title="إرسال الطلب إلى تبويب «طلبات التعبئة» ليقوم صاحب المنصة بالموافقة عليه أو رفضه"
            >
              <Send size={14} />
              {submittingAction === "refer" ? "جارٍ الإحالة..." : "إحالة للموافقة"}
            </button>
            <button type="submit" className="btn btn-yellow" disabled={submittingAction !== null}>
              <CheckCircle2 size={15} />
              {submittingAction === "instant" ? "جارٍ التنفيذ..." : "تأكيد التعبئة وإضافة الرصيد"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
