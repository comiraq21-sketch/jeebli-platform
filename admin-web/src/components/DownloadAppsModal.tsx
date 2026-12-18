import { useEffect, useRef } from "react";
import { Download, Smartphone, X, Bike, Clock, ExternalLink } from "lucide-react";
import type { LandingAppDownloadCard, LandingConfig } from "../types/landing";

interface DownloadAppsModalProps {
  open: boolean;
  onClose: () => void;
  config: LandingConfig;
}

function AppDownloadCard({
  app,
  accent,
  primary,
  fallbackIcon,
}: {
  app: LandingAppDownloadCard;
  accent: string;
  primary: string;
  fallbackIcon: "customer" | "rider";
}) {
  const gp = app.links?.google_play;
  const apk = app.links?.apk;
  const ios = app.links?.app_store;
  const hasAnyLink = Boolean(
    (gp?.enabled && gp?.url) || (apk?.enabled && apk?.url) || (ios?.enabled && ios?.url)
  );

  return (
    <div className="jb-dl-card">
      <div className="jb-dl-card-top">
        <div className="jb-dl-app-icon" style={{ background: primary }}>
          {app.image_url ? (
            <img src={app.image_url} alt={app.name} loading="lazy" />
          ) : fallbackIcon === "rider" ? (
            <Bike size={28} color={accent} />
          ) : (
            <Smartphone size={28} color={accent} />
          )}
        </div>
        <div className="jb-dl-app-meta">
          <h3>{app.name}</h3>
          <div className="jb-dl-badges">
            {app.version && <span className="jb-dl-badge">الإصدار {app.version}</span>}
            {app.file_size && <span className="jb-dl-badge">{app.file_size}</span>}
          </div>
        </div>
      </div>

      <p className="jb-dl-desc">{app.description}</p>

      {app.qr_enabled && app.qr_svg_data_uri && (
        <div className="jb-dl-qr-box">
          <img
            src={app.qr_svg_data_uri}
            alt={`رمز QR لتحميل ${app.name}`}
            width={128}
            height={128}
            loading="lazy"
          />
          <span>امسح الرمز بكاميرا الهاتف للتحميل المباشر</span>
        </div>
      )}

      <div className="jb-dl-actions">
        {gp?.enabled && gp.url && (
          <a
            href={gp.url}
            target="_blank"
            rel="noopener noreferrer"
            className="jb-dl-btn jb-dl-btn-primary"
            style={{ background: accent, color: primary }}
          >
            <Download size={16} />
            <span>تحميل من Google Play</span>
            <ExternalLink size={14} />
          </a>
        )}

        {apk?.enabled && apk.url && (
          <a
            href={apk.url}
            target="_blank"
            rel="noopener noreferrer"
            className="jb-dl-btn jb-dl-btn-navy"
            style={{ background: primary, color: "#FFFFFF" }}
          >
            <Download size={16} />
            <span>تحميل مباشر (APK)</span>
          </a>
        )}

        {ios?.enabled && ios.url && (
          <a
            href={ios.url}
            target="_blank"
            rel="noopener noreferrer"
            className="jb-dl-btn jb-dl-btn-outline"
          >
            <Download size={16} />
            <span>تحميل من App Store</span>
            <ExternalLink size={14} />
          </a>
        )}

        {!hasAnyLink && (
          <div className="jb-dl-coming-soon" role="status">
            <Clock size={16} />
            <span>قريباً — رابط التحميل الرسمي قيد التجهيز</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function DownloadAppsModal({ open, onClose, config }: DownloadAppsModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const primary = config.brand.primary_color || "#061635";
  const accent = config.brand.accent_color || "#FFC700";

  return (
    <div
      className="jb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jb-download-modal-title"
      onClick={onClose}
    >
      <div className="jb-modal-sheet" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <div className="jb-modal-header" style={{ background: `linear-gradient(135deg, ${primary}, ${config.brand.secondary_color || "#0A2351"})` }}>
          <div>
            <h2 id="jb-download-modal-title" style={{ color: accent }}>
              {config.download_modal.title || "تحميل تطبيقات جيبلي"}
            </h2>
            <p>{config.download_modal.subtitle}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="jb-modal-close"
            onClick={onClose}
            aria-label="إغلاق نافذة تحميل التطبيقات"
          >
            <X size={20} />
          </button>
        </div>

        <div className="jb-modal-grid">
          <AppDownloadCard
            app={config.download_modal.customer_app}
            accent={accent}
            primary={primary}
            fallbackIcon="customer"
          />
          <AppDownloadCard
            app={config.download_modal.rider_app}
            accent={accent}
            primary={primary}
            fallbackIcon="rider"
          />
        </div>
      </div>
    </div>
  );
}
