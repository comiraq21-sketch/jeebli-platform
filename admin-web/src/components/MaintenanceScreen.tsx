import { useEffect, useState } from "react";
import { Clock, Mail, MessageCircle, RefreshCw, Wrench } from "lucide-react";
import type { PublicMaintenancePayload } from "../types/landing";

interface MaintenanceScreenProps {
  maintenance: PublicMaintenancePayload;
  previewMode?: boolean;
  onExitPreview?: () => void;
  onRetry?: () => void;
}

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "إنستغرام",
  facebook: "فيسبوك",
  telegram: "تيليغرام",
  tiktok: "تيك توك",
};

export function MaintenanceScreen({
  maintenance,
  previewMode = false,
  onExitPreview,
  onRetry,
}: MaintenanceScreenProps) {
  const [countdownText, setCountdownText] = useState("");

  useEffect(() => {
    if (!previewMode) {
      let robots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
      if (!robots) {
        robots = document.createElement("meta");
        robots.name = "robots";
        document.head.appendChild(robots);
      }
      robots.content = "noindex, nofollow, noarchive";
      document.title = `${maintenance.title || "النظام قيد الصيانة"} | جيبلي JEEBLI`;
    }
  }, [maintenance.title, previewMode]);

  useEffect(() => {
    if (!maintenance.show_countdown || !maintenance.eta_iso) {
      setCountdownText("");
      return;
    }
    const target = new Date(maintenance.eta_iso);
    if (Number.isNaN(target.getTime())) return;

    const update = () => {
      const diff = Math.max(0, Math.floor((target.getTime() - Date.now()) / 1000));
      if (diff <= 0) {
        setCountdownText("العودة خلال لحظات...");
        return;
      }
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setCountdownText(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      );
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [maintenance.show_countdown, maintenance.eta_iso]);

  const waDigits = (maintenance.contact_whatsapp || "").replace(/\D/g, "");
  const formattedEta = (() => {
    if (!maintenance.show_eta || !maintenance.eta_iso) return "";
    const dt = new Date(maintenance.eta_iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString("ar-IQ", {
      timeZone: "Asia/Baghdad",
      dateStyle: "medium",
      timeStyle: "short",
    });
  })();
  const socialEntries = Object.entries(maintenance.social_links || {}).filter(([, url]) => Boolean(url?.trim()));

  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        width: "100%",
        background: "linear-gradient(155deg, #051433 0%, #0A2351 56%, #10326E 100%)",
        color: "#FFFFFF",
        fontFamily: '"Cairo", system-ui, -apple-system, sans-serif',
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px 14px",
        boxSizing: "border-box",
        overflowX: "clip",
      }}
    >
      {previewMode && (
        <div
          style={{
            width: "100%",
            maxWidth: "680px",
            background: "#FFC700",
            color: "#061635",
            borderRadius: "14px",
            padding: "10px 16px",
            marginBottom: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontWeight: 900,
            fontSize: "13.5px",
          }}
        >
          <span>معاينة شاشة «النظام قيد الصيانة» (قبل التفعيل)</span>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              style={{
                background: "#061635",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "8px",
                padding: "6px 14px",
                fontFamily: "inherit",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              إغلاق المعاينة
            </button>
          )}
        </div>
      )}

      <main
        role="main"
        style={{
          width: "100%",
          maxWidth: "680px",
          background: "#FFFFFF",
          color: "#0A2351",
          borderRadius: "28px",
          padding: "30px 22px",
          textAlign: "center",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.34)",
          borderTop: "6px solid #FFC700",
        }}
      >
        <img
          src={maintenance.logo_url || "/jeebli-logo.png"}
          alt="جيبلي | JEEBLI"
          style={{
            height: "52px",
            width: "auto",
            maxWidth: "160px",
            objectFit: "contain",
            display: "block",
            margin: "0 auto 14px",
          }}
        />

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
            background: "#FFF7D6",
            border: "1px solid #FDE047",
            color: "#0A2351",
            fontSize: "13px",
            fontWeight: 800,
            padding: "5px 16px",
            borderRadius: "999px",
            marginBottom: "14px",
          }}
        >
          <Wrench size={15} />
          <span>النظام قيد الصيانة المؤقتة</span>
        </div>

        <h1
          style={{
            margin: "0 0 12px",
            fontSize: "clamp(24px, 5vw, 34px)",
            fontWeight: 900,
            color: "#0A2351",
            lineHeight: 1.28,
          }}
        >
          {maintenance.title || "نطوّر تجربتكم الآن"}
        </h1>

        <p
          style={{
            margin: "0 auto 18px",
            maxWidth: "520px",
            fontSize: "15.5px",
            lineHeight: 1.85,
            color: "#475569",
            fontWeight: 600,
          }}
        >
          {maintenance.message}
        </p>

        <img
          src={maintenance.image_url || "/jeebli-bike.png"}
          alt="سائق جيبلي"
          style={{
            width: "min(240px, 68%)",
            height: "auto",
            objectFit: "contain",
            display: "block",
            margin: "4px auto 18px",
          }}
        />

        {(formattedEta || countdownText) && (
          <div
            style={{
              background: "#F8FBFF",
              border: "1px solid #DCE7F5",
              borderRadius: "16px",
              padding: "14px",
              margin: "0 auto 18px",
              maxWidth: "460px",
            }}
          >
            {formattedEta && (
              <>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "#64748B" }}>
                  <Clock size={14} />
                  <span>وقت العودة المتوقع (توقيت بغداد)</span>
                </div>
                <div style={{ fontSize: "15px", fontWeight: 900, color: "#0A2351", marginTop: "4px" }}>
                  {formattedEta}
                </div>
              </>
            )}
            {countdownText && (
              <div
                dir="ltr"
                style={{
                  marginTop: "10px",
                  fontSize: "20px",
                  fontWeight: 900,
                  color: "#0A2351",
                  background: "#FFC700",
                  display: "inline-block",
                  padding: "4px 18px",
                  borderRadius: "999px",
                  letterSpacing: "0.06em",
                }}
              >
                {countdownText}
              </div>
            )}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "10px", marginTop: "10px" }}>
          {waDigits && (
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: "#FFC700",
                color: "#0A2351",
                textDecoration: "none",
                fontWeight: 900,
                fontSize: "14px",
                padding: "11px 20px",
                borderRadius: "999px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <MessageCircle size={16} />
              <span>{maintenance.contact_button_label || "تواصل مع الدعم"}</span>
            </a>
          )}

          {maintenance.contact_email && (
            <a
              href={`mailto:${maintenance.contact_email}`}
              style={{
                background: "#F8FAFC",
                color: "#0A2351",
                border: "1.5px solid #CBD5E1",
                textDecoration: "none",
                fontWeight: 800,
                fontSize: "14px",
                padding: "10px 18px",
                borderRadius: "999px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Mail size={16} />
              <span dir="ltr">{maintenance.contact_email}</span>
            </a>
          )}

          {onRetry && !previewMode && (
            <button
              type="button"
              onClick={onRetry}
              style={{
                background: "#0A2351",
                color: "#FFC700",
                border: "none",
                fontFamily: "inherit",
                fontWeight: 800,
                fontSize: "14px",
                padding: "10px 18px",
                borderRadius: "999px",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                cursor: "pointer",
              }}
            >
              <RefreshCw size={15} />
              <span>تحديث الحالة</span>
            </button>
          )}
        </div>

        {socialEntries.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px", marginTop: "16px" }}>
            {socialEntries.map(([key, url]) => (
              <a
                key={key}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  background: "#EEF5FF",
                  color: "#0A2351",
                  textDecoration: "none",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  padding: "6px 14px",
                  borderRadius: "999px",
                }}
              >
                {SOCIAL_LABELS[key] || key}
              </a>
            ))}
          </div>
        )}
      </main>

      <div style={{ marginTop: "18px", fontSize: "12.5px", color: "rgba(255,255,255,0.76)", fontWeight: 600 }}>
        © منصة جيبلي | JEEBLI — نعود إليكم قريباً
      </div>
    </div>
  );
}
