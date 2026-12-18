import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  Save,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import {
  subscribeActionFeedback,
  type ActionFeedbackEvent,
  type FeedbackKind,
} from "../utils/feedbackBus";

const KIND_STYLES: Record<
  FeedbackKind,
  {
    accent: string;
    glow: string;
    badgeBg: string;
    badgeBorder: string;
    label: string;
  }
> = {
  save: {
    accent: "#10B981",
    glow: "rgba(16, 185, 129, 0.35)",
    badgeBg: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
    badgeBorder: "rgba(16, 185, 129, 0.55)",
    label: "حفظ النظام",
  },
  create: {
    accent: "#FFC700",
    glow: "rgba(255, 199, 0, 0.38)",
    badgeBg: "linear-gradient(135deg, #FFC700 0%, #F59E0B 100%)",
    badgeBorder: "rgba(255, 199, 0, 0.65)",
    label: "إضافة جديدة",
  },
  update: {
    accent: "#38BDF8",
    glow: "rgba(56, 189, 248, 0.35)",
    badgeBg: "linear-gradient(135deg, #0EA5E9 0%, #2563EB 100%)",
    badgeBorder: "rgba(56, 189, 248, 0.55)",
    label: "تحديث البيانات",
  },
  delete: {
    accent: "#F43F5E",
    glow: "rgba(244, 63, 94, 0.35)",
    badgeBg: "linear-gradient(135deg, #F43F5E 0%, #E11D48 100%)",
    badgeBorder: "rgba(244, 63, 94, 0.55)",
    label: "حذف",
  },
  info: {
    accent: "#FFC700",
    glow: "rgba(255, 199, 0, 0.32)",
    badgeBg: "linear-gradient(135deg, #0F2352 0%, #1D3B82 100%)",
    badgeBorder: "rgba(255, 199, 0, 0.5)",
    label: "إشعار",
  },
  warn: {
    accent: "#F59E0B",
    glow: "rgba(245, 158, 11, 0.35)",
    badgeBg: "linear-gradient(135deg, #F59E0B 0%, #D97706 100%)",
    badgeBorder: "rgba(245, 158, 11, 0.55)",
    label: "تنبيه",
  },
  error: {
    accent: "#EF4444",
    glow: "rgba(239, 68, 68, 0.38)",
    badgeBg: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)",
    badgeBorder: "rgba(239, 68, 68, 0.6)",
    label: "خطأ",
  },
};

function renderKindIcon(kind: FeedbackKind) {
  switch (kind) {
    case "save":
      return <Save size={28} color="#FFFFFF" strokeWidth={2.3} />;
    case "create":
      return <PlusCircle size={28} color="#0D1B3E" strokeWidth={2.4} />;
    case "update":
      return <CheckCircle2 size={28} color="#FFFFFF" strokeWidth={2.3} />;
    case "delete":
      return <Trash2 size={26} color="#FFFFFF" strokeWidth={2.3} />;
    case "warn":
      return <AlertTriangle size={28} color="#FFFFFF" strokeWidth={2.3} />;
    case "error":
      return <XCircle size={28} color="#FFFFFF" strokeWidth={2.3} />;
    default:
      return <Sparkles size={26} color="#FFC700" strokeWidth={2.3} />;
  }
}

export function ActionFeedbackPopup() {
  const [active, setActive] = useState<ActionFeedbackEvent | null>(null);
  const [closing, setClosing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const closeAnimRef = useRef<number | null>(null);

  function clearTimers() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (closeAnimRef.current !== null) {
      window.clearTimeout(closeAnimRef.current);
      closeAnimRef.current = null;
    }
  }

  function dismiss() {
    clearTimers();
    setClosing(true);
    closeAnimRef.current = window.setTimeout(() => {
      setActive(null);
      setClosing(false);
    }, 200);
  }

  useEffect(() => {
    const unsub = subscribeActionFeedback((evt) => {
      setActive((prev) => {
        // Explicit detailed feedback upgrades an auto-inferred feedback triggered just before it
        if (
          prev &&
          prev.priority === "explicit" &&
          evt.priority === "auto" &&
          evt.timestamp - prev.timestamp < 500
        ) {
          return prev;
        }
        return evt;
      });
      setClosing(false);
      clearTimers();
      timerRef.current = window.setTimeout(() => {
        setClosing(true);
        closeAnimRef.current = window.setTimeout(() => {
          setActive(null);
          setClosing(false);
        }, 200);
      }, evt.durationMs);
    });
    return () => {
      unsub();
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") dismiss();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  if (!active) return null;

  const theme = KIND_STYLES[active.kind] || KIND_STYLES.save;

  return (
    <>
      <style>{`
        @keyframes jbPopupBackdropIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes jbPopupCardIn {
          0% { opacity: 0; transform: translateY(18px) scale(0.92); }
          65% { opacity: 1; transform: translateY(-2px) scale(1.015); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes jbPopupCardOut {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(10px) scale(0.95); }
        }
        @keyframes jbPopupProgress {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        @keyframes jbPopupPulseRing {
          0% { transform: scale(0.92); opacity: 0.7; }
          100% { transform: scale(1.38); opacity: 0; }
        }
      `}</style>
      <div
        role="status"
        aria-live="polite"
        onClick={dismiss}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 99999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          background: "rgba(8, 15, 34, 0.42)",
          backdropFilter: "blur(5px)",
          WebkitBackdropFilter: "blur(5px)",
          animation: closing ? "none" : "jbPopupBackdropIn 0.2s ease-out",
          opacity: closing ? 0 : 1,
          transition: "opacity 0.2s ease",
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          dir="rtl"
          style={{
            position: "relative",
            width: "100%",
            maxWidth: "430px",
            borderRadius: "24px",
            overflow: "hidden",
            background: "linear-gradient(160deg, #0D1B3E 0%, #112452 55%, #0A1533 100%)",
            border: `1.5px solid ${theme.badgeBorder}`,
            boxShadow: `0 26px 65px rgba(4, 10, 26, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.06) inset, 0 0 36px ${theme.glow}`,
            color: "#FFFFFF",
            padding: "28px 26px 24px",
            textAlign: "center",
            animation: closing
              ? "jbPopupCardOut 0.2s ease forwards"
              : "jbPopupCardIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards",
          }}
        >
          {/* Close X */}
          <button
            type="button"
            aria-label="إغلاق الإشعار"
            onClick={dismiss}
            style={{
              position: "absolute",
              top: "14px",
              left: "14px",
              width: "32px",
              height: "32px",
              borderRadius: "10px",
              border: "1px solid rgba(255, 255, 255, 0.14)",
              background: "rgba(255, 255, 255, 0.06)",
              color: "#CBD5E1",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>

          {/* Brand Pill */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 12px",
              borderRadius: "999px",
              background: "rgba(255, 199, 0, 0.12)",
              border: "1px solid rgba(255, 199, 0, 0.32)",
              color: "#FFC700",
              fontSize: "11.5px",
              fontWeight: 800,
              marginBottom: "16px",
            }}
          >
            <span>جيبلي • {theme.label}</span>
          </div>

          {/* Animated Glowing Icon */}
          <div
            style={{
              position: "relative",
              width: "68px",
              height: "68px",
              margin: "0 auto 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                border: `2px solid ${theme.accent}`,
                animation: "jbPopupPulseRing 1.2s ease-out infinite",
              }}
            />
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                background: theme.badgeBg,
                boxShadow: `0 12px 28px ${theme.glow}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                zIndex: 1,
              }}
            >
              {renderKindIcon(active.kind)}
            </div>
          </div>

          <h3
            style={{
              margin: "0 0 8px",
              fontSize: "19px",
              fontWeight: 900,
              color: "#FFFFFF",
              letterSpacing: "-0.2px",
            }}
          >
            {active.title}
          </h3>
          <p
            style={{
              margin: "0 0 20px",
              fontSize: "13.8px",
              lineHeight: 1.75,
              color: "#CBD5E1",
              fontWeight: 500,
            }}
          >
            {active.message}
          </p>

          <button
            type="button"
            onClick={dismiss}
            style={{
              minWidth: "130px",
              padding: "9px 22px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #FFC700 0%, #F59E0B 100%)",
              color: "#0D1B3E",
              fontSize: "13.5px",
              fontWeight: 900,
              cursor: "pointer",
              boxShadow: "0 8px 20px rgba(255, 199, 0, 0.28)",
            }}
          >
            حسناً
          </button>

          {/* Auto-close countdown progress bar */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "4px",
              background: "rgba(255, 255, 255, 0.08)",
            }}
          >
            <div
              key={active.id}
              style={{
                height: "100%",
                background: `linear-gradient(90deg, #FFC700, ${theme.accent})`,
                transformOrigin: "right center",
                animation: `jbPopupProgress ${active.durationMs}ms linear forwards`,
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
