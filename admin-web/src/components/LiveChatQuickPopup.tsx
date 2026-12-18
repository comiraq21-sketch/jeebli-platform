import { useEffect, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  X,
} from "lucide-react";

import { api } from "../api/client";
import type {
  LiveChatContactRecord,
  LiveChatMessageRecord,
  LiveChatSummaryRecord,
  LiveChatThreadRecord,
} from "../types/api";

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

export function openStandaloneLiveChatTab(threadId?: string | null) {
  const url = threadId ? `/?view=live-chat&thread=${encodeURIComponent(threadId)}` : "/?view=live-chat";
  window.open(url, "_blank", "noopener,noreferrer");
}

export function LiveChatQuickPopup({
  summary,
  onRefreshSummary,
  onClose,
}: {
  summary: LiveChatSummaryRecord | null;
  onRefreshSummary: () => Promise<void>;
  onClose: () => void;
}) {
  const [filterType, setFilterType] = useState<string>("ALL");
  const [selectedThread, setSelectedThread] = useState<LiveChatThreadRecord | null>(null);
  const [messages, setMessages] = useState<LiveChatMessageRecord[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [sending, setSending] = useState(false);

  const [newMode, setNewMode] = useState(false);
  const [contactQuery, setContactQuery] = useState("");
  const [contacts, setContacts] = useState<LiveChatContactRecord[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  const threads = summary?.recent_threads ?? [];
  const filteredThreads = threads.filter((t) => {
    if (filterType === "STORES_ALL") {
      return ["RESTAURANT", "SUPERMARKET", "MARKET", "GROCERY", "MERCHANT"].includes(t.participant_type);
    }
    if (filterType === "RIDER" || filterType === "CUSTOMER") {
      return t.participant_type === filterType;
    }
    return true;
  });

  async function openThread(thread: LiveChatThreadRecord) {
    setSelectedThread(thread);
    setLoadingThread(true);
    try {
      const detail = await api.getAdminLiveChatDetail(thread.id);
      setSelectedThread(detail.thread);
      setMessages(detail.messages);
      await onRefreshSummary();
    } finally {
      setLoadingThread(false);
    }
  }

  useEffect(() => {
    if (!selectedThread) return;
    const tid = selectedThread.id;
    const timer = window.setInterval(() => {
      void api
        .getAdminLiveChatDetail(tid)
        .then((d) => {
          setSelectedThread(d.thread);
          setMessages(d.messages);
        })
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [selectedThread?.id]);

  useEffect(() => {
    if (!newMode) return;
    setLoadingContacts(true);
    const params = contactQuery.trim() ? `q=${encodeURIComponent(contactQuery.trim())}` : "";
    void api
      .getLiveChatContacts(params)
      .then(setContacts)
      .catch(() => setContacts([]))
      .finally(() => setLoadingContacts(false));
  }, [newMode, contactQuery]);

  async function handleSendQuickReply() {
    if (!selectedThread || !replyBody.trim()) return;
    setSending(true);
    try {
      const res = await api.sendLiveChatMessage(selectedThread.id, {
        body: replyBody.trim(),
        client_msg_id: `quick-${Date.now()}`,
      });
      setMessages((prev) => [...prev, res.message]);
      setSelectedThread(res.thread);
      setReplyBody("");
      await onRefreshSummary();
    } finally {
      setSending(false);
    }
  }

  async function handleStartWithContact(c: LiveChatContactRecord) {
    const res = await api.startAdminLiveChat({
      user_id: c.user_id,
      subject: `محادثة مباشرة — ${c.store_name || c.full_name}`,
    });
    setNewMode(false);
    await openThread(res.thread);
  }

  return (
    <div className="topbar-chat-dropdown">
      {/* Header */}
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid var(--border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          background: "var(--bg-card-elevated)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <MessageCircle size={18} color="#FFC700" />
          <div>
            <strong style={{ fontSize: "14px" }}>الدردشة المباشرة السريعة</strong>
            <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
              غير مقروء: {summary?.total_unread_messages ?? 0} • مفتوحة: {summary?.open_count ?? 0}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-yellow"
            style={{ padding: "5px 10px", fontSize: "12px" }}
            onClick={() => openStandaloneLiveChatTab(selectedThread?.id)}
            title="فتح صفحة الدردشة في تبويب متصفح مستقل"
          >
            <ExternalLink size={13} />
            صفحة الدردشة
          </button>
          <button
            type="button"
            className="icon-action-btn"
            title="تحديث"
            onClick={() => void onRefreshSummary()}
          >
            <RefreshCw size={14} />
          </button>
          <button type="button" className="icon-action-btn" title="إغلاق" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Mode 1: Quick Thread Conversation */}
      {selectedThread ? (
        <div style={{ display: "flex", flexDirection: "column", height: "410px" }}>
          <div
            style={{
              padding: "9px 12px",
              borderBottom: "1px solid var(--border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
              <button
                type="button"
                className="icon-action-btn"
                title="العودة للقائمة"
                onClick={() => setSelectedThread(null)}
              >
                <ArrowRight size={14} />
              </button>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "13px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {selectedThread.store_name || selectedThread.user_name}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                  {selectedThread.participant_type_ar} • {selectedThread.user_phone}
                </div>
              </div>
            </div>
            <span className={`status-badge ${participantBadgeClass(selectedThread.participant_type)}`}>
              {selectedThread.participant_type_ar}
            </span>
          </div>

          <div className="livechat-messages-scroll" style={{ flex: 1 }}>
            {loadingThread && messages.length === 0 ? (
              <div style={{ textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
                جارٍ تحميل المحادثة...
              </div>
            ) : messages.length === 0 ? (
              <div style={{ textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
                لا توجد رسائل بعد. ابدأ بكتابة رسالة أدناه.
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
                >
                  {m.sender_side !== "SYSTEM" && (
                    <div style={{ fontSize: "10.5px", fontWeight: 700, opacity: 0.78 }}>
                      {m.sender_name} {m.is_internal_note ? "(ملاحظة داخلية)" : ""}
                    </div>
                  )}
                  {m.body && <div>{m.body}</div>}
                  {m.attachment_url &&
                    (m.message_type === "AUDIO" ? (
                      <audio
                        controls
                        preload="metadata"
                        className="livechat-audio-player"
                        src={m.attachment_url}
                      />
                    ) : (
                      <a
                        href={m.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: "11.5px", color: "#FFC700" }}
                      >
                        عرض المرفق ({m.attachment_name || "ملف"})
                      </a>
                    ))}
                </div>
              ))
            )}
          </div>

          <div className="livechat-composer" style={{ padding: "8px 10px" }}>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                className="form-control"
                style={{ minHeight: "36px" }}
                placeholder="اكتب رداً سريعاً..."
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendQuickReply();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-yellow"
                disabled={sending || !replyBody.trim()}
                onClick={() => void handleSendQuickReply()}
              >
                <Send size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : newMode ? (
        /* Mode 2: Pick a Customer / Rider / Store to start chatting */
        <div style={{ display: "flex", flexDirection: "column", height: "410px" }}>
          <div style={{ padding: "10px 12px", borderBottom: "1px solid var(--border-subtle)", display: "flex", gap: "6px" }}>
            <button type="button" className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={() => setNewMode(false)}>
              رجوع
            </button>
            <input
              className="form-control"
              style={{ minHeight: "36px" }}
              placeholder="ابحث بالاسم، الهاتف، أو اسم المتجر..."
              value={contactQuery}
              onChange={(e) => setContactQuery(e.target.value)}
            />
          </div>
          <div style={{ flex: 1, overflowY: "auto" }}>
            {loadingContacts ? (
              <div style={{ padding: "18px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
                جارٍ البحث...
              </div>
            ) : contacts.length === 0 ? (
              <div style={{ padding: "18px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
                لا توجد جهات مطابقة.
              </div>
            ) : (
              contacts.map((c) => (
                <button
                  key={c.user_id}
                  type="button"
                  className="livechat-thread-item"
                  onClick={() => void handleStartWithContact(c)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                    <strong style={{ fontSize: "13px" }}>{c.store_name || c.full_name}</strong>
                    <span className={`status-badge ${participantBadgeClass(c.participant_type)}`} style={{ fontSize: "10.5px" }}>
                      {c.participant_type_ar}
                    </span>
                  </div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                    {c.full_name} • {c.phone}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        /* Mode 3: Threads List */
        <>
          <div
            style={{
              padding: "8px 12px",
              borderBottom: "1px solid var(--border-subtle)",
              display: "flex",
              gap: "6px",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
              {(
                [
                  ["ALL", "الكل"],
                  ["STORES_ALL", "مطاعم ومتاجر"],
                  ["RIDER", "مناديب"],
                  ["CUSTOMER", "عملاء"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`btn ${filterType === k ? "btn-yellow" : "btn-ghost"}`}
                  style={{ padding: "4px 9px", fontSize: "11.5px" }}
                  onClick={() => setFilterType(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: "4px 9px", fontSize: "11.5px" }}
              onClick={() => setNewMode(true)}
            >
              <Plus size={13} />
              محادثة جديدة
            </button>
          </div>

          <div className="topbar-notif-list" style={{ maxHeight: "340px" }}>
            {filteredThreads.length === 0 ? (
              <div style={{ padding: "24px 14px", textAlign: "center", color: "var(--text-secondary)", fontSize: "13px" }}>
                لا توجد محادثات في هذا القسم حالياً.
              </div>
            ) : (
              filteredThreads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`livechat-thread-item ${t.unread_admin_count > 0 ? "active" : ""}`}
                  onClick={() => void openThread(t)}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", width: "100%" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                      <span className={`status-badge ${participantBadgeClass(t.participant_type)}`} style={{ fontSize: "10.5px", padding: "2px 7px" }}>
                        {t.participant_type_ar}
                      </span>
                      <strong style={{ fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.store_name || t.user_name}
                      </strong>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                      {t.unread_admin_count > 0 && (
                        <span className="livechat-unread-pill">{t.unread_admin_count}</span>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", display: "flex", justifyContent: "space-between", gap: "8px", width: "100%" }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.last_message_preview || t.subject}
                    </span>
                    <span style={{ fontSize: "10.5px", color: "var(--text-muted)", flexShrink: 0 }}>
                      {new Date(t.last_message_at).toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </>
      )}

      {/* Footer CTA: Open Standalone Browser Tab */}
      <div
        style={{
          padding: "10px 12px",
          borderTop: "1px solid var(--border-subtle)",
          background: "var(--bg-card-elevated)",
        }}
      >
        <button
          type="button"
          className="btn btn-yellow"
          style={{ width: "100%", fontSize: "13px" }}
          onClick={() => openStandaloneLiveChatTab(selectedThread?.id)}
        >
          <ExternalLink size={15} />
          صفحة الدردشة الكاملة (تبويب متصفح مستقل) ↗
        </button>
      </div>
    </div>
  );
}
