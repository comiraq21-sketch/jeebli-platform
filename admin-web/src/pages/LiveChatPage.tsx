import { useEffect, useRef, useState } from "react";
import {
  Bike,
  CheckCheck,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  PanelLeft,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Store,
  Sun,
  Ticket,
  Trash2,
  User,
  UserCheck,
  Wallet,
  X,
  XCircle,
  Zap,
} from "lucide-react";

import { api } from "../api/client";
import { MaskedPhone } from "../components/MaskedPhone";
import type {
  AdminUser,
  LiveChatContactRecord,
  LiveChatMessageRecord,
  LiveChatSummaryRecord,
  LiveChatThreadRecord,
  LiveChatUserContext,
} from "../types/api";

const CANNED_REPLIES = [
  "أهلاً بك في دعم جيبلي، كيف يمكننا مساعدتك اليوم؟",
  "تم استلام ملاحظتك وجارٍ المتابعة مع القسم المختص فوراً.",
  "تم التحقق من الطلب وتحديث حالته، يرجى التحقق الآن.",
  "تم إرسال التوجيه للمندوب، سيصلك التحديث خلال دقائق.",
  "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.",
];

const STORE_TYPE_LABELS: Record<string, string> = {
  RESTAURANT: "مطعم",
  SUPERMARKET: "سوبر ماركت",
  MARKET: "سوق",
  GROCERY: "بقالة",
  OTHER: "متجر",
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  CREATED: "جديد",
  PENDING_MERCHANT: "بانتظار المتجر",
  MERCHANT_ACCEPTED: "قيد التجهيز",
  READY_FOR_PICKUP: "جاهز للاستلام",
  RIDER_ASSIGNED: "تم تعيين مندوب",
  PICKED_UP: "تم الاستلام",
  OUT_FOR_DELIVERY: "قيد التوصيل",
  DELIVERED: "تم التسليم",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
};

function participantBadgeClass(type: string): string {
  switch (type) {
    case "RESTAURANT":
    case "SUPERMARKET":
    case "MARKET":
    case "GROCERY":
    case "MERCHANT":
      return "badge-amber";
    case "RIDER":
      return "badge-blue";
    default:
      return "badge-green";
  }
}

function participantKind(type: string): "store" | "rider" | "customer" {
  if (["RESTAURANT", "SUPERMARKET", "MARKET", "GROCERY", "MERCHANT"].includes(type)) return "store";
  if (type === "RIDER") return "rider";
  return "customer";
}

function ParticipantAvatar({ type }: { type: string }) {
  const kind = participantKind(type);
  return (
    <span className={`livechat-avatar ${kind}`}>
      {kind === "store" ? <Store size={17} /> : kind === "rider" ? <Bike size={17} /> : <User size={17} />}
    </span>
  );
}

function formatDuration(sec?: number | null): string {
  const total = Math.max(0, Math.round(Number(sec || 0)));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function LiveChatPage({
  user,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  initialThreadId,
}: {
  user: AdminUser;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onToggleLang: () => void;
  initialThreadId?: string | null;
}) {
  const [summary, setSummary] = useState<LiveChatSummaryRecord | null>(null);
  const [threads, setThreads] = useState<LiveChatThreadRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialThreadId || null);
  const [activeThread, setActiveThread] = useState<LiveChatThreadRecord | null>(null);
  const [messages, setMessages] = useState<LiveChatMessageRecord[]>([]);
  const [userContext, setUserContext] = useState<LiveChatUserContext | null>(null);

  const [participantFilter, setParticipantFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");
  const [searchText, setSearchText] = useState("");
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [replyBody, setReplyBody] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [showCanned, setShowCanned] = useState(false);
  const [showContextPane, setShowContextPane] = useState(true);
  const [contextInitialized, setContextInitialized] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [endConfirmThread, setEndConfirmThread] = useState<LiveChatThreadRecord | null>(null);
  const [endingChat, setEndingChat] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesBoxRef = useRef<HTMLDivElement | null>(null);
  const prevUnreadRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceActionRef = useRef<"send" | "cancel">("send");
  const voiceSecondsRef = useRef(0);

  const chatSettings = summary?.chat_settings;
  const pageTitleAr = chatSettings?.page_title_ar || "مركز الدردشة المباشرة";
  const accentColor = chatSettings?.chat_accent_color || "#0D1B3E";
  const pollMs = Math.max(2000, Number(chatSettings?.polling_interval_sec || 4) * 1000);
  const maxVoiceSec = Math.max(10, Number(chatSettings?.max_voice_duration_sec || 120));
  const voiceEnabled = chatSettings?.allow_voice_messages !== false;
  const cannedReplies =
    chatSettings?.canned_replies && chatSettings.canned_replies.length > 0
      ? chatSettings.canned_replies
      : CANNED_REPLIES;

  function cleanupRecorderMedia() {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const tr of mediaStreamRef.current.getTracks()) {
        tr.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    voiceChunksRef.current = [];
    setRecordingVoice(false);
    setVoiceSeconds(0);
    voiceSecondsRef.current = 0;
  }

  useEffect(() => {
    return () => {
      voiceActionRef.current = "cancel";
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      cleanupRecorderMedia();
    };
  }, [selectedId]);

  async function startVoiceRecording() {
    if (!activeThread || !voiceEnabled || recordingVoice) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setFeedback({
        type: "err",
        text: "متصفحك أو الجهاز الحالي لا يدعم تسجيل الصوت المباشر.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
      const mimeType = preferredTypes.find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      voiceActionRef.current = "send";
      voiceSecondsRef.current = 0;
      setVoiceSeconds(0);
      setRecordingVoice(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldSend = voiceActionRef.current === "send";
        const recordedDuration = Math.max(1, voiceSecondsRef.current);
        const chunks = [...voiceChunksRef.current];
        const actualMime = recorder.mimeType || "audio/webm";
        cleanupRecorderMedia();

        if (!shouldSend || chunks.length === 0 || !activeThread) return;
        const blob = new Blob(chunks, { type: actualMime });
        const ext = actualMime.includes("ogg") ? "ogg" : actualMime.includes("mp4") ? "m4a" : "webm";
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: actualMime });

        setSending(true);
        void api
          .sendLiveChatMessage(activeThread.id, {
            attachment: file,
            duration_seconds: recordedDuration,
            client_msg_id: `voice-${Date.now()}`,
          })
          .then((res) => {
            setMessages((prev) => [...prev, res.message]);
            setActiveThread(res.thread);
            return loadQueue(true);
          })
          .catch((e) => {
            setFeedback({
              type: "err",
              text: e instanceof Error ? e.message : "تعذر إرسال البصمة الصوتية.",
            });
          })
          .finally(() => setSending(false));
      };

      recorder.start(250);
      voiceTimerRef.current = window.setInterval(() => {
        voiceSecondsRef.current += 1;
        setVoiceSeconds(voiceSecondsRef.current);
        if (voiceSecondsRef.current >= maxVoiceSec) {
          stopVoiceRecording("send");
        }
      }, 1000);
    } catch {
      cleanupRecorderMedia();
      setFeedback({
        type: "err",
        text: "يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح لإرسال البصمة الصوتية.",
      });
    }
  }

  function stopVoiceRecording(action: "send" | "cancel") {
    voiceActionRef.current = action;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorderMedia();
    }
  }

  function playAlertChime() {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 780;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
    } catch {
      // ignore autoplay blocks
    }
  }

  const [showNewModal, setShowNewModal] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [contactTypeFilter, setContactTypeFilter] = useState("ALL");
  const [contacts, setContacts] = useState<LiveChatContactRecord[]>([]);
  const [newSubject, setNewSubject] = useState("");
  const [newInitialMsg, setNewInitialMsg] = useState("");

  async function loadQueue(preserveSelection = true) {
    try {
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== "ALL") params.set("status", statusFilter);
      if (participantFilter === "STORES_NON_REST") {
        params.set("participant_type", "STORES_ALL");
      } else if (participantFilter !== "ALL") {
        params.set("participant_type", participantFilter);
      }
      if (searchText.trim()) params.set("q", searchText.trim());

      const [sumRes, listRes] = await Promise.all([
        api.getLiveChatSummary(),
        api.getLiveChatThreads(params.toString()),
      ]);
      setSummary(sumRes);
      if (sumRes.chat_settings) {
        if (!contextInitialized) {
          setShowContextPane(sumRes.chat_settings.show_user_context_by_default);
          setContextInitialized(true);
        }
        document.title = `${sumRes.chat_settings.page_title_ar || "مركز الدردشة المباشرة"} | جيبلي JEEBLI`;
        if (
          sumRes.chat_settings.sound_alerts_enabled &&
          prevUnreadRef.current !== null &&
          sumRes.total_unread_messages > prevUnreadRef.current
        ) {
          playAlertChime();
        }
      }
      prevUnreadRef.current = sumRes.total_unread_messages;
      const filteredList =
        participantFilter === "STORES_NON_REST"
          ? listRes.filter((t) =>
              ["SUPERMARKET", "MARKET", "GROCERY", "MERCHANT"].includes(t.participant_type)
            )
          : listRes;
      setThreads(filteredList);

      if (!preserveSelection || (!selectedId && filteredList.length > 0)) {
        setSelectedId(filteredList[0]?.id ?? null);
      }
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر تحديث قائمة الدردشة.",
      });
    } finally {
      setLoadingQueue(false);
    }
  }

  async function loadThreadDetail(threadId: string, silent = false) {
    if (!silent) setLoadingDetail(true);
    try {
      const detail = await api.getAdminLiveChatDetail(threadId);
      setActiveThread(detail.thread);
      setMessages(detail.messages);
      setUserContext(detail.user_context);
      setThreads((prev) => prev.map((t) => (t.id === detail.thread.id ? detail.thread : t)));
    } catch (e) {
      if (!silent) {
        setFeedback({
          type: "err",
          text: e instanceof Error ? e.message : "تعذر تحميل المحادثة.",
        });
      }
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }

  useEffect(() => {
    void loadQueue(true);
  }, [participantFilter, statusFilter, searchText]);

  useEffect(() => {
    if (!selectedId) {
      setActiveThread(null);
      setMessages([]);
      setUserContext(null);
      return;
    }
    void loadThreadDetail(selectedId, false);
  }, [selectedId]);

  useEffect(() => {
    const queueTimer = window.setInterval(() => {
      void loadQueue(true);
    }, 8000);
    return () => window.clearInterval(queueTimer);
  }, [participantFilter, statusFilter, searchText]);

  useEffect(() => {
    if (!selectedId) return;
    const msgTimer = window.setInterval(() => {
      void loadThreadDetail(selectedId, true);
    }, pollMs);
    return () => window.clearInterval(msgTimer);
  }, [selectedId, pollMs]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [messages.length, selectedId]);

  useEffect(() => {
    if (!showNewModal) return;
    const params = new URLSearchParams();
    if (contactSearch.trim()) params.set("q", contactSearch.trim());
    if (contactTypeFilter !== "ALL") params.set("participant_type", contactTypeFilter);
    void api
      .getLiveChatContacts(params.toString())
      .then(setContacts)
      .catch(() => setContacts([]));
  }, [showNewModal, contactSearch, contactTypeFilter]);

  async function handleSend() {
    if (!activeThread || (!replyBody.trim() && !attachmentFile)) return;
    setSending(true);
    try {
      const res = await api.sendLiveChatMessage(activeThread.id, {
        body: replyBody.trim(),
        is_internal_note: isInternalNote,
        attachment: attachmentFile,
        client_msg_id: `tab-${Date.now()}`,
      });
      setMessages((prev) => [...prev, res.message]);
      setActiveThread(res.thread);
      setReplyBody("");
      setShowCanned(false);
      setAttachmentFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadQueue(true);
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر إرسال الرسالة.",
      });
    } finally {
      setSending(false);
    }
  }

  async function handlePatchThread(
    patch: Partial<{
      status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
      priority: "NORMAL" | "HIGH" | "URGENT";
      assigned_admin: string | null;
    }>
  ) {
    if (!activeThread) return;
    try {
      const updated = await api.updateAdminLiveChatThread(activeThread.id, patch);
      setActiveThread(updated);
      await loadThreadDetail(updated.id, true);
      await loadQueue(true);
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر تحديث حالة المحادثة.",
      });
    }
  }

  async function handleEscalateTicket() {
    if (!activeThread) return;
    try {
      const res = await api.convertLiveChatToTicket(activeThread.id);
      setFeedback({
        type: "ok",
        text: `تم تصعيد المحادثة إلى تذكرة دعم رسمية (#${res.ticket_id.slice(0, 8)}).`,
      });
      await loadThreadDetail(activeThread.id, true);
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر تصعيد المحادثة إلى تذكرة.",
      });
    }
  }

  async function handleConfirmEndChat() {
    if (!endConfirmThread) return;
    const farewellMsg =
      chatSettings?.closing_message_ar || "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت.";
    setEndingChat(true);
    try {
      const res = await api.endAdminLiveChat(endConfirmThread.id, farewellMsg);
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      if (activeThread?.id === res.thread.id) {
        setActiveThread(res.thread);
        await loadThreadDetail(res.thread.id, true);
      }
      setFeedback({
        type: "ok",
        text: `تم إنهاء الدردشة مع (${res.thread.store_name || res.thread.user_name}) وإرسال رسالة الشكر التلقائية.`,
      });
      setEndConfirmThread(null);
      await loadQueue(true);
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر إنهاء الدردشة.",
      });
    } finally {
      setEndingChat(false);
    }
  }

  async function handleStartChatWith(c: LiveChatContactRecord) {
    try {
      const res = await api.startAdminLiveChat({
        user_id: c.user_id,
        subject: newSubject.trim() || `تواصل مباشر مع ${c.store_name || c.full_name}`,
        initial_message: newInitialMsg.trim() || undefined,
      });
      setShowNewModal(false);
      setNewSubject("");
      setNewInitialMsg("");
      setStatusFilter("ALL");
      setSelectedId(res.thread.id);
      await loadQueue(true);
    } catch (e) {
      setFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "تعذر بدء المحادثة.",
      });
    }
  }

  return (
    <div className="livechat-shell">
      {/* Compact Single-Row 58px Topbar */}
      <header className="livechat-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <img
            src="/jeebli-logo.png"
            alt="JEEBLI"
            style={{ height: "36px", width: "auto", objectFit: "contain", flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#10B981",
                  boxShadow: "0 0 0 3px rgba(16, 185, 129, 0.25)",
                  flexShrink: 0,
                }}
              />
              <strong style={{ fontSize: "15px", whiteSpace: "nowrap" }}>
                {pageTitleAr}
              </strong>
              <span
                style={{
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                • {user.full_name || user.phone}
              </span>
            </div>
          </div>
        </div>

        {summary && (
          <div className="livechat-kpi-strip">
            <span className="status-badge badge-blue">مفتوحة: {summary.open_count}</span>
            <span className="status-badge badge-red">غير مقروءة: {summary.total_unread_messages}</span>
            <span className="status-badge badge-amber">عاجلة: {summary.urgent_count}</span>
            <span className="status-badge badge-green">محلولة اليوم: {summary.resolved_today_count}</span>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-yellow"
            style={{ padding: "6px 12px", fontSize: "12.5px" }}
            onClick={() => setShowNewModal(true)}
          >
            <Plus size={14} />
            محادثة جديدة
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: "34px", height: "34px" }}
            title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <Sun size={16} color="#FFC700" /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ height: "34px", padding: "0 10px", fontSize: "12px", fontWeight: 700 }}
            onClick={onToggleLang}
          >
            {lang === "ar" ? "EN" : "AR"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "6px 11px", fontSize: "12.5px" }}
            onClick={() => {
              window.location.href = "/";
            }}
          >
            <ExternalLink size={14} />
            لوحة الإدارة
          </button>
        </div>
      </header>

      {feedback && (
        <div
          style={{
            flexShrink: 0,
            padding: "7px 16px",
            fontSize: "12.5px",
            fontWeight: 700,
            background: feedback.type === "ok" ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.16)",
            color: feedback.type === "ok" ? "#10B981" : "#EF4444",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", fontWeight: 800 }}
            onClick={() => setFeedback(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* 3-Column Full-Height Workspace — Clean Mobile Pane Switching */}
      <div
        className={`livechat-workspace ${showContextPane ? "" : "context-hidden"} ${
          activeThread ? "mobile-chat-active" : "mobile-list-active"
        }`}
      >
        {/* Queue Pane */}
        <aside className="livechat-queue-pane">
          <div className="livechat-queue-header">
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <div className="livechat-search-wrap">
                <Search size={15} />
                <input
                  className="form-control"
                  style={{ minHeight: "38px", padding: "6px 11px", fontSize: "12.5px" }}
                  placeholder="بحث بالاسم، المتجر، الهاتف..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="icon-action-btn"
                title="تحديث القائمة"
                onClick={() => void loadQueue(true)}
              >
                <RefreshCw size={14} />
              </button>
            </div>

            <div className="livechat-filter-chips">
              {(
                [
                  ["ALL", "الكل"],
                  ["RESTAURANT", "مطاعم"],
                  ["STORES_NON_REST", "سوبر ماركت/أسواق"],
                  ["RIDER", "مناديب"],
                  ["CUSTOMER", "عملاء"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`livechat-chip ${participantFilter === k ? "active" : ""}`}
                  onClick={() => setParticipantFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <select
                className="form-control"
                style={{ minHeight: "34px", padding: "4px 10px 4px 30px", fontSize: "12px" }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ACTIVE">الحالة: المحادثات النشطة</option>
                <option value="OPEN">الحالة: مفتوحة</option>
                <option value="PENDING">الحالة: بانتظار الرد</option>
                <option value="RESOLVED">الحالة: تم الحل</option>
                <option value="CLOSED">الحالة: منتهية / مغلقة</option>
                <option value="ALL">الحالة: عرض جميع المحادثات</option>
              </select>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
            {loadingQueue && threads.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
                جارٍ تحميل المحادثات...
              </div>
            ) : threads.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
                لا توجد محادثات مطابقة للتصفية الحالية.
              </div>
            ) : (
              threads.map((t) => (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  className={`livechat-thread-item ${selectedId === t.id ? "active" : ""}`}
                  onClick={() => setSelectedId(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(t.id);
                    }
                  }}
                >
                  <ParticipantAvatar type={t.participant_type} />
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0, flex: 1 }}>
                        <strong style={{ fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {t.store_name || t.user_name}
                        </strong>
                        {t.status !== "CLOSED" ? (
                          <button
                            type="button"
                            className="livechat-end-btn"
                            title="إنهاء الدردشة وإرسال رسالة الشكر"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEndConfirmThread(t);
                            }}
                          >
                            <XCircle size={12} />
                            إنهاء الدردشة
                          </button>
                        ) : (
                          <span className="status-badge badge-slate" style={{ fontSize: "10px", padding: "1px 6px", flexShrink: 0 }}>
                            منتهية
                          </span>
                        )}
                      </div>
                      {t.unread_admin_count > 0 ? (
                        <span className="livechat-unread-pill">{t.unread_admin_count}</span>
                      ) : (
                        <span style={{ fontSize: "10.5px", color: "var(--text-muted)", flexShrink: 0 }}>
                          {new Date(t.last_message_at).toLocaleTimeString("ar-IQ", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.last_message_preview || t.subject}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className={`status-badge ${participantBadgeClass(t.participant_type)}`} style={{ fontSize: "10px", padding: "1px 6px" }}>
                        {t.participant_type_ar}
                      </span>
                      <span style={{ fontSize: "10.5px", color: "var(--text-muted)" }}>{t.status_ar}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Chat Stream Pane */}
        <section className="livechat-stream-pane">
          {!activeThread ? (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "10px", color: "var(--text-secondary)", padding: "24px" }}>
              <MessageCircle size={48} color="#FFC700" />
              <strong style={{ fontSize: "16px", color: "var(--text-primary)" }}>
                اختر محادثة من القائمة أو ابدأ محادثة جديدة
              </strong>
              <span style={{ fontSize: "13px" }}>
                تصل هنا جميع المحادثات المباشرة من المطاعم، السوبر ماركت، الأسواق، المندوبين والعملاء.
              </span>
              <button type="button" className="btn btn-yellow" onClick={() => setShowNewModal(true)}>
                <Plus size={15} />
                بدء محادثة جديدة الآن
              </button>
            </div>
          ) : (
            <>
              {/* Single Compact Thread Header */}
              <div className="livechat-thread-header">
                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                  <button
                    type="button"
                    className="btn btn-ghost livechat-mobile-back-btn"
                    aria-label="العودة إلى قائمة المحادثات"
                    style={{ minHeight: "36px", padding: "4px 10px", fontSize: "12px", flexShrink: 0 }}
                    onClick={() => setSelectedId(null)}
                  >
                    المحادثات
                  </button>
                  <ParticipantAvatar type={activeThread.participant_type} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "14.5px" }}>
                        {activeThread.store_name || activeThread.user_name}
                      </strong>
                      <span className={`status-badge ${participantBadgeClass(activeThread.participant_type)}`} style={{ fontSize: "10.5px", padding: "2px 7px" }}>
                        {activeThread.participant_type_ar}
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        <MaskedPhone userId={activeThread.user_id} phone={activeThread.user_phone} />
                      </span>
                    </div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <span>{activeThread.subject}</span>
                      {activeThread.order_number && (
                        <a
                          href={`/?nav=orders&order=${encodeURIComponent(activeThread.order_number)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            color: "#FFC700",
                            fontWeight: 800,
                            textDecoration: "underline",
                            direction: "ltr",
                            unicodeBidi: "isolate",
                          }}
                        >
                          طلب #{activeThread.order_number}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                  <select
                    className="form-control"
                    style={{ width: "auto", minHeight: "34px", padding: "4px 10px 4px 28px", fontSize: "12px" }}
                    value={activeThread.status}
                    onChange={(e) =>
                      void handlePatchThread({
                        status: e.target.value as LiveChatThreadRecord["status"],
                      })
                    }
                  >
                    <option value="OPEN">مفتوحة</option>
                    <option value="PENDING">بانتظار الرد</option>
                    <option value="RESOLVED">تم الحل</option>
                    <option value="CLOSED">مغلقة</option>
                  </select>

                  <select
                    className="form-control"
                    style={{ width: "auto", minHeight: "34px", padding: "4px 10px 4px 28px", fontSize: "12px" }}
                    value={activeThread.priority}
                    onChange={(e) =>
                      void handlePatchThread({
                        priority: e.target.value as LiveChatThreadRecord["priority"],
                      })
                    }
                  >
                    <option value="NORMAL">عادية</option>
                    <option value="HIGH">عالية</option>
                    <option value="URGENT">عاجلة</option>
                  </select>

                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: "12px", padding: "5px 10px" }}
                    onClick={() => void handlePatchThread({ assigned_admin: "me" })}
                  >
                    <UserCheck size={14} />
                    {activeThread.assigned_admin_id === user.id
                      ? "مستلمة منك"
                      : activeThread.assigned_admin_name || "استلام"}
                  </button>

                  {chatSettings?.allow_ticket_escalation !== false && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: "12px", padding: "5px 10px" }}
                      onClick={() => void handleEscalateTicket()}
                      title="تصعيد إلى تذكرة دعم رسمية"
                    >
                      <Ticket size={14} />
                      تذكرة
                    </button>
                  )}

                  <button
                    type="button"
                    className="icon-action-btn"
                    title={showContextPane ? "إخفاء لوحة البيانات الجانبية" : "إظهار لوحة البيانات الجانبية"}
                    onClick={() => setShowContextPane((v) => !v)}
                  >
                    <PanelLeft size={15} />
                  </button>
                </div>
              </div>

              {/* Spacious Messages Canvas */}
              <div ref={messagesBoxRef} className="livechat-messages-scroll">
                {loadingDetail && messages.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", margin: "auto" }}>
                    جارٍ تحميل الرسائل...
                  </div>
                ) : messages.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", margin: "auto", fontSize: "13px" }}>
                    لا توجد رسائل بعد في هذه المحادثة. اكتب رسالة للبدء الآن.
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`livechat-bubble ${
                        m.sender_side === "SYSTEM"
                          ? "from-system"
                          : m.is_internal_note
                            ? "from-internal"
                            : m.sender_side === "ADMIN"
                              ? "from-admin"
                              : "from-user"
                      }`}
                      style={
                        m.sender_side === "ADMIN" && !m.is_internal_note
                          ? { background: accentColor, borderColor: accentColor }
                          : undefined
                      }
                    >
                      {m.sender_side !== "SYSTEM" && (
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "14px", fontSize: "11px", fontWeight: 700, opacity: 0.82 }}>
                          <span>
                            {m.sender_name}
                            {m.is_internal_note ? " • ملاحظة داخلية" : ""}
                          </span>
                          <span>
                            {new Date(m.created_at).toLocaleTimeString("ar-IQ", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      )}
                      {m.body && <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>}
                      {m.attachment_url && (
                        <div style={{ marginTop: "4px" }}>
                          {m.message_type === "AUDIO" ? (
                            <div className="livechat-audio-wrap">
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700 }}>
                                <Mic size={13} color="#FFC700" />
                                <span>بصمة صوتية</span>
                                {m.attachment_duration_seconds != null && (
                                  <span style={{ opacity: 0.8 }}>({formatDuration(m.attachment_duration_seconds)})</span>
                                )}
                              </div>
                              <audio
                                controls
                                preload="metadata"
                                className="livechat-audio-player"
                                src={m.attachment_url}
                              />
                            </div>
                          ) : m.message_type === "IMAGE" ? (
                            <a href={m.attachment_url} target="_blank" rel="noreferrer">
                              <img
                                src={m.attachment_url}
                                alt={m.attachment_name}
                                style={{ maxWidth: "240px", borderRadius: "10px", border: "1px solid var(--border-subtle)" }}
                              />
                            </a>
                          ) : (
                            <a
                              href={m.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#FFC700", fontWeight: 700, fontSize: "12.5px" }}
                            >
                              📎 {m.attachment_name || "تنزيل المرفق"}
                            </a>
                          )}
                        </div>
                      )}
                      {chatSettings?.show_read_receipts !== false &&
                        m.sender_side === "ADMIN" &&
                        m.read_at &&
                        !m.is_internal_note && (
                          <div style={{ display: "flex", justifyContent: "flex-end", opacity: 0.85 }}>
                            <CheckCheck size={13} color="#34D399" />
                          </div>
                        )}
                    </div>
                  ))
                )}
              </div>

              {/* Compact Sleek Composer + Collapsible Canned Replies Popover */}
              <div className="livechat-composer">
                {showCanned && (
                  <div className="livechat-canned-popover">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", fontWeight: 800, color: "#FFC700" }}>
                      <span>اختر رداً جاهزاً للإدراج السريع</span>
                      <button
                        type="button"
                        style={{ padding: "2px 8px", width: "auto" }}
                        onClick={() => setShowCanned(false)}
                      >
                        إغلاق
                      </button>
                    </div>
                    {cannedReplies.map((txt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setReplyBody((prev) => (prev ? `${prev} ${txt}` : txt));
                          setShowCanned(false);
                        }}
                      >
                        {txt}
                      </button>
                    ))}
                  </div>
                )}

                {attachmentFile && (
                  <div style={{ fontSize: "12px", color: "#FFC700", display: "flex", gap: "8px", alignItems: "center" }}>
                    <span>📎 {attachmentFile.name}</span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "2px 8px", fontSize: "11px" }}
                      onClick={() => {
                        setAttachmentFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      إزالة
                    </button>
                  </div>
                )}

                {recordingVoice ? (
                  <div className="livechat-voice-bar">
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span className="livechat-voice-dot" />
                      <strong style={{ fontSize: "13px", color: "#EF4444" }}>
                        جارٍ تسجيل البصمة الصوتية...
                      </strong>
                      <span style={{ fontSize: "13px", fontWeight: 800, direction: "ltr" }}>
                        {formatDuration(voiceSeconds)} / {formatDuration(maxVoiceSec)}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "6px 11px", fontSize: "12px" }}
                        onClick={() => stopVoiceRecording("cancel")}
                      >
                        <Trash2 size={14} />
                        إلغاء
                      </button>
                      <button
                        type="button"
                        className="btn btn-yellow"
                        style={{ padding: "6px 14px", fontSize: "12.5px" }}
                        onClick={() => stopVoiceRecording("send")}
                      >
                        <Send size={14} />
                        إرسال البصمة
                      </button>
                    </div>
                  </div>
                ) : (
                <div className={`livechat-composer-box ${isInternalNote ? "internal-active" : ""}`}>
                  {chatSettings?.allow_attachments !== false && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={chatSettings?.allow_images_only ? "image/*" : undefined}
                        style={{ display: "none" }}
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="إرفاق ملف أو صورة"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Paperclip size={15} />
                      </button>
                    </>
                  )}
                  {voiceEnabled && (
                    <button
                      type="button"
                      className="icon-action-btn"
                      title="تسجيل وإرسال بصمة صوتية"
                      disabled={sending}
                      onClick={() => void startVoiceRecording()}
                    >
                      <Mic size={15} color="#EF4444" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn ${showCanned ? "btn-yellow" : "btn-ghost"}`}
                    style={{ padding: "5px 9px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                    title="الردود السريعة الجاهزة"
                    onClick={() => setShowCanned((v) => !v)}
                  >
                    <Zap size={13} />
                    ردود جاهزة
                  </button>
                  {chatSettings?.allow_internal_notes !== false && (
                    <button
                      type="button"
                      className={`btn ${isInternalNote ? "btn-yellow" : "btn-ghost"}`}
                      style={{ padding: "5px 9px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                      title="ملاحظة داخلية لفريق الدعم لا يراها العميل"
                      onClick={() => setIsInternalNote((v) => !v)}
                    >
                      <Lock size={13} />
                      ملاحظة داخلية
                    </button>
                  )}

                  <textarea
                    rows={1}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      background: "transparent",
                      color: "var(--text-primary)",
                      fontSize: "13.5px",
                      outline: "none",
                      resize: "none",
                      padding: "6px 8px",
                      lineHeight: 1.45,
                      maxHeight: "96px",
                    }}
                    placeholder={
                      isInternalNote
                        ? "اكتب ملاحظة داخلية لفريق الدعم فقط..."
                        : "اكتب رسالتك هنا واضغط Enter للإرسال..."
                    }
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                  />

                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ padding: "7px 14px", fontSize: "13px", flexShrink: 0 }}
                    disabled={sending || (!replyBody.trim() && !attachmentFile)}
                    onClick={() => void handleSend()}
                  >
                    <Send size={14} />
                    {sending ? "..." : isInternalNote ? "حفظ ملاحظة" : "إرسال"}
                  </button>
                </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* Integrated Context Pane */}
        <aside className="livechat-context-pane">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
            <strong style={{ fontSize: "13.5px", color: "#FFC700" }}>ملف الطرف المتصل والتكامل</strong>
          </div>

          {!userContext ? (
            <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
              اختر محادثة لعرض بيانات الحساب، المتجر، المحفظة، وأحدث الطلبات.
            </div>
          ) : (
            <>
              <div className="livechat-ctx-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                  <strong style={{ fontSize: "13.5px" }}>{userContext.user.full_name}</strong>
                  <span className={`status-badge ${userContext.user.is_active ? "badge-green" : "badge-red"}`} style={{ fontSize: "10.5px", padding: "2px 7px" }}>
                    {userContext.user.is_active ? "نشط" : "موقوف"}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  <span style={{ direction: "ltr" }}>{userContext.user.phone}</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "3px 8px", fontSize: "11px" }}
                    onClick={() => {
                      void navigator.clipboard?.writeText(userContext.user.phone);
                      setFeedback({ type: "ok", text: "تم نسخ رقم الهاتف." });
                    }}
                  >
                    <Copy size={12} /> نسخ
                  </button>
                </div>
              </div>

              {userContext.store && (
                <div className="livechat-ctx-card">
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px" }}>
                    <Store size={15} color="#F59E0B" />
                    <span>{userContext.store.name_ar}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    النوع: {STORE_TYPE_LABELS[userContext.store.store_type] || userContext.store.store_type} • الفروع: {userContext.store.branches_count}
                  </div>
                </div>
              )}

              {userContext.rider && (
                <div className="livechat-ctx-card">
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px" }}>
                    <Bike size={15} color="#38BDF8" />
                    <span>بيانات المندوب</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    {userContext.rider.is_online ? "متصل الآن" : "غير متصل"} • {userContext.rider.city_name || "—"}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    {userContext.rider.vehicle_type} {userContext.rider.plate_number}
                  </div>
                </div>
              )}

              <div className="livechat-ctx-card">
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px" }}>
                  <Wallet size={15} color="#10B981" />
                  <span>المحفظة المالية</span>
                </div>
                <div style={{ fontSize: "16px", fontWeight: 900, color: "#10B981" }}>
                  {userContext.wallet.available_balance_iqd.toLocaleString("en-US")} د.ع
                </div>
                <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                  الرصيد المحجوز: {userContext.wallet.held_balance_iqd.toLocaleString("en-US")} د.ع
                </div>
              </div>

              <div className="livechat-ctx-card">
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px" }}>
                  <ShoppingBag size={15} color="#FFC700" />
                  <span>أحدث الطلبات ({userContext.recent_orders.length})</span>
                </div>
                {userContext.recent_orders.length === 0 ? (
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>لا توجد طلبات مسجلة.</div>
                ) : (
                  userContext.recent_orders.map((o) => (
                    <div
                      key={o.id}
                      style={{
                        padding: "7px 9px",
                        borderRadius: "9px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: "12px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <div>
                        <strong>#{o.order_number}</strong>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                          {ORDER_STATUS_LABELS[o.status] || o.status}
                        </div>
                      </div>
                      <strong style={{ color: "#FFC700" }}>{o.total_iqd.toLocaleString("en-US")} د.ع</strong>
                    </div>
                  ))
                )}
              </div>

              <div className="livechat-ctx-card" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
                <span className="status-badge badge-amber">تذاكر مفتوحة: {userContext.open_tickets_count}</span>
                <span className="status-badge badge-red">شكاوى مفتوحة: {userContext.open_complaints_count}</span>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Start New Chat Modal */}
      {showNewModal && (
        <div className="lc-modal-backdrop" onClick={() => setShowNewModal(false)}>
          <div className="lc-modal" style={{ maxWidth: "580px" }} onClick={(e) => e.stopPropagation()}>
            <div className="lc-modal-header">
              <div className="lc-modal-title">
                <span className="lc-modal-title-icon gold">
                  <MessageCircle size={18} />
                </span>
                <div>
                  <strong>بدء محادثة دعم مباشرة جديدة</strong>
                  <span>اختر الجهة التي تريد مراسلتها من المطاعم، الأسواق، المناديب أو العملاء</span>
                </div>
              </div>
              <button type="button" className="lc-modal-close" title="إغلاق" onClick={() => setShowNewModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="lc-modal-body">
              <div className="lc-modal-row">
                <div className="lc-modal-search">
                  <Search size={15} />
                  <input
                    className="form-control"
                    placeholder="ابحث بالاسم، المتجر أو رقم الهاتف..."
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                  />
                </div>
                <select
                  className="form-control lc-modal-select"
                  value={contactTypeFilter}
                  onChange={(e) => setContactTypeFilter(e.target.value)}
                >
                  <option value="ALL">جميع الجهات</option>
                  <option value="STORES_ALL">المطاعم والمتاجر</option>
                  <option value="RESTAURANT">المطاعم فقط</option>
                  <option value="SUPERMARKET">السوبر ماركت والأسواق</option>
                  <option value="RIDER">المناديب</option>
                  <option value="CUSTOMER">العملاء</option>
                </select>
              </div>

              <div className="lc-modal-grid">
                <label className="lc-modal-field">
                  <span>موضوع المحادثة</span>
                  <input
                    className="form-control"
                    placeholder="اختياري — مثال: متابعة طلب"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                  />
                </label>
                <label className="lc-modal-field">
                  <span>رسالة ترحيبية أولية</span>
                  <input
                    className="form-control"
                    placeholder="اختياري — تُرسل فور بدء المحادثة"
                    value={newInitialMsg}
                    onChange={(e) => setNewInitialMsg(e.target.value)}
                  />
                </label>
              </div>

              <div className="lc-modal-section-label">
                <span>الجهات المتاحة</span>
                <span className="lc-modal-count">{contacts.length}</span>
              </div>

              <div className="lc-contact-list">
                {contacts.length === 0 ? (
                  <div className="lc-contact-empty">
                    <Search size={22} />
                    <span>لا توجد جهات مطابقة لبحثك.</span>
                  </div>
                ) : (
                  contacts.map((c) => (
                    <div key={c.user_id} className="lc-contact-row">
                      <div className="lc-contact-info">
                        <ParticipantAvatar type={c.participant_type} />
                        <div style={{ minWidth: 0 }}>
                          <div className="lc-contact-name">
                            <strong>{c.store_name || c.full_name}</strong>
                            <span className={`status-badge ${participantBadgeClass(c.participant_type)}`}>
                              {c.participant_type_ar}
                            </span>
                          </div>
                          <div className="lc-contact-meta">
                            {c.full_name} • <span dir="ltr">{c.phone}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-yellow lc-contact-btn"
                        onClick={() => void handleStartChatWith(c)}
                      >
                        <Send size={13} />
                        مراسلة
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lc-modal-footer">
              <button type="button" className="lc-btn-secondary" onClick={() => setShowNewModal(false)}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Professional End Chat Confirmation Modal */}
      {endConfirmThread && (
        <div className="lc-modal-backdrop" onClick={() => !endingChat && setEndConfirmThread(null)}>
          <div className="lc-modal" style={{ maxWidth: "440px" }} onClick={(e) => e.stopPropagation()}>
            <div className="lc-modal-header">
              <div className="lc-modal-title">
                <span className="lc-modal-title-icon red">
                  <XCircle size={18} />
                </span>
                <div>
                  <strong>تأكيد إنهاء الدردشة المباشرة</strong>
                  <span>هذا الإجراء سيغلق المحادثة الحالية</span>
                </div>
              </div>
              <button
                type="button"
                className="lc-modal-close"
                title="إغلاق"
                disabled={endingChat}
                onClick={() => setEndConfirmThread(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="lc-modal-body lc-confirm-body">
              <div className="lc-confirm-icon">
                <XCircle size={30} />
              </div>
              <div className="lc-confirm-question">
                هل تريد بالتأكيد إنهاء الدردشة مع
                <br />
                <span>«{endConfirmThread.store_name || endConfirmThread.user_name}»؟</span>
              </div>
              <div className="lc-confirm-note">
                عند التأكيد سيتم إغلاق هذه المحادثة وإرسال رسالة الختام التالية تلقائياً إلى المتواصل:
              </div>
              <div className="lc-farewell">
                <MessageCircle size={15} />
                <span>{chatSettings?.closing_message_ar || "شكراً لتواصلك معنا، نسعد بخدمتك في أي وقت."}</span>
              </div>
            </div>

            <div className="lc-modal-footer lc-modal-footer-split">
              <button
                type="button"
                className="lc-btn-danger"
                disabled={endingChat}
                onClick={() => void handleConfirmEndChat()}
              >
                <CheckCheck size={15} />
                {endingChat ? "جارٍ الإنهاء..." : "نعم، إنهاء الدردشة"}
              </button>
              <button
                type="button"
                className="lc-btn-secondary"
                disabled={endingChat}
                onClick={() => setEndConfirmThread(null)}
              >
                لا، إبقاء الدردشة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
