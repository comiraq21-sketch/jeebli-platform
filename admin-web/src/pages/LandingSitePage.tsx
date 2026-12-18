import { useEffect, useState, type FormEvent } from "react";
import {
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Headphones,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Utensils,
  X,
  Zap,
} from "lucide-react";

import "../styles/landing.css";
import { DownloadAppsModal } from "../components/DownloadAppsModal";
import type { LandingConfig } from "../types/landing";

interface LandingSitePageProps {
  initialPath?: "/" | "/contact";
  previewConfig?: LandingConfig | null;
  onExitPreview?: () => void;
}

function renderFeatureIcon(iconKey: string, color: string) {
  const props = { size: 24, color };
  switch ((iconKey || "").toLowerCase()) {
    case "utensils":
      return <Utensils {...props} />;
    case "bike":
      return <Bike {...props} />;
    case "shield":
      return <ShieldCheck {...props} />;
    case "headphones":
      return <Headphones {...props} />;
    case "zap":
      return <Zap {...props} />;
    case "map-pin":
      return <MapPin {...props} />;
    case "banknote":
      return <Banknote {...props} />;
    case "lock":
      return <Lock {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

export function LandingSitePage({
  initialPath,
  previewConfig = null,
  onExitPreview,
}: LandingSitePageProps) {
  const [config, setConfig] = useState<LandingConfig | null>(previewConfig);
  const [loading, setLoading] = useState(!previewConfig);
  const [route, setRoute] = useState<"/" | "/contact">(
    initialPath ?? (window.location.pathname.startsWith("/contact") ? "/contact" : "/")
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Contact form state
  const [fullName, setFullName] = useState("");
  const [contactValue, setContactValue] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (previewConfig) {
      setConfig(previewConfig);
      setLoading(false);
      return;
    }
    let cancelled = false;
    fetch("/api/v1/support/public/landing/", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.data?.config) {
          setConfig(json.data.config as LandingConfig);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewConfig]);

  useEffect(() => {
    function onPop() {
      setRoute(window.location.pathname.startsWith("/contact") ? "/contact" : "/");
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // SEO Meta Tags, Canonical, OpenGraph, and JSON-LD (Organization + WebSite)
  useEffect(() => {
    if (!config || previewConfig) return;
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    const canonicalBase = (config.seo.canonical_url || window.location.origin).replace(/\/$/, "");
    const pageTitle =
      route === "/contact"
        ? `${config.contact.title || "تواصل معنا"} | ${config.brand.name_ar} (${config.brand.name_en})`
        : config.seo.title || `${config.brand.name_ar} | ${config.brand.name_en}`;
    document.title = pageTitle;

    const setMeta = (attr: "name" | "property", key: string, content: string) => {
      if (!content) return;
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    const ogImg = config.brand.og_image_url?.startsWith("http")
      ? config.brand.og_image_url
      : `${canonicalBase}${config.brand.og_image_url || "/jeebli-logo.png"}`;

    setMeta("name", "description", config.seo.description);
    setMeta("property", "og:type", "website");
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:description", config.seo.description);
    setMeta("property", "og:url", route === "/contact" ? `${canonicalBase}/contact` : canonicalBase);
    setMeta("property", "og:image", ogImg);
    setMeta("name", "twitter:card", "summary_large_image");

    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement("link");
      canonicalEl.rel = "canonical";
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = route === "/contact" ? `${canonicalBase}/contact` : canonicalBase;

    const ldId = "jeebli-jsonld-seo";
    let ldEl = document.getElementById(ldId) as HTMLScriptElement | null;
    if (!ldEl) {
      ldEl = document.createElement("script");
      ldEl.id = ldId;
      ldEl.type = "application/ld+json";
      document.head.appendChild(ldEl);
    }
    ldEl.textContent = JSON.stringify([
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: `${config.brand.name_ar} | ${config.brand.name_en}`,
        url: canonicalBase,
        logo: ogImg,
        description: config.seo.description,
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: `${config.brand.name_ar} | ${config.brand.name_en}`,
        url: canonicalBase,
        inLanguage: "ar",
      },
    ]);
  }, [config, route, previewConfig]);

  function navigateTo(href: string) {
    setMobileNavOpen(false);
    if (href === "/contact") {
      if (!previewConfig) window.history.pushState({}, "", "/contact");
      setRoute("/contact");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (href === "/" || href.startsWith("#")) {
      if (route !== "/") {
        if (!previewConfig) window.history.pushState({}, "", "/");
        setRoute("/");
      }
      const targetId = href.startsWith("#") ? href.slice(1) : "hero";
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
        else window.scrollTo({ top: 0, behavior: "smooth" });
      }, 40);
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  }

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    if (previewConfig) {
      setContactSuccess("وضع المعاينة: يتم إرسال الرسائل الحقيقية عند النشر.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/support/public/landing/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          contact_value: contactValue.trim(),
          subject: subject.trim(),
          message: message.trim(),
          website: honeypot,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          json?.error?.message ||
          (res.status === 429
            ? "تم تجاوز الحد المسموح للإرسال مؤقتاً، يرجى المحاولة بعد دقيقة."
            : "يرجى التحقق من جميع الحقول المطلوبة والمحاولة مجدداً.");
        setContactError(msg);
        return;
      }
      setContactSuccess(json?.data?.message || "تم استلام رسالتك بنجاح.");
      setFullName("");
      setContactValue("");
      setSubject("");
      setMessage("");
    } catch {
      setContactError("تعذر الاتصال بالخادم حالياً، يرجى المحاولة بعد قليل.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !config) {
    return (
      <div
        className="jb-site"
        style={{
          background: "#061635",
          color: "#FFC700",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 800,
          fontSize: "18px",
        }}
      >
        جارٍ تحميل منصة جيبلي...
      </div>
    );
  }

  const primary = config.brand.primary_color || "#061635";
  const secondary = config.brand.secondary_color || "#0A2351";
  const accent = config.brand.accent_color || "#FFC700";
  const vis = config.sections_visibility || {};
  const navLinks = (config.navbar.links || []).filter((l) => l.enabled !== false);

  const renderSectionByKey = (key: string) => {
    if (vis[key] === false) return null;

    switch (key) {
      case "hero":
        return (
          <section
            id="hero"
            key="hero"
            className="jb-hero"
            style={{ background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 62%, #133673 100%)` }}
          >
            <div className="jb-container jb-hero-grid">
              <div>
                {config.hero.badge && (
                  <div className="jb-hero-badge">
                    <Sparkles size={15} />
                    <span>{config.hero.badge}</span>
                  </div>
                )}
                <h1>{config.hero.title}</h1>
                <p className="jb-hero-sub">{config.hero.subtitle}</p>
                {Array.isArray(config.hero.highlights) && config.hero.highlights.length > 0 && (
                  <div className="jb-hero-highlights">
                    {config.hero.highlights.map((item, idx) => (
                      <div key={idx} className="jb-hero-pill">
                        <CheckCircle2 size={16} color={accent} />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="jb-hero-visual">
                <div className="jb-hero-orb">
                  <svg className="jb-hero-route-svg" viewBox="0 0 420 380" aria-hidden="true">
                    <path
                      d="M 28 310 Q 130 140 220 220 T 392 85"
                      fill="none"
                      stroke={accent}
                      strokeOpacity="0.45"
                      strokeWidth="3"
                      strokeDasharray="9 9"
                    />
                    <circle cx="52" cy="278" r="10" fill={accent} fillOpacity="0.24" />
                    <circle cx="52" cy="278" r="4.5" fill={accent} />
                    <circle cx="364" cy="108" r="11" fill={accent} fillOpacity="0.26" />
                    <circle cx="364" cy="108" r="5" fill={accent} />
                  </svg>
                  <div className="jb-pin-badge" style={{ top: "18px", right: "18px" }}>
                    <MapPin size={14} color={accent} />
                    <span>تتبع مباشر للمسار</span>
                  </div>
                  <img
                    src={config.brand.rider_image_url || "/jeebli-bike.png"}
                    alt={`سائق توصيل ${config.brand.name_ar}`}
                    className="jb-hero-rider-img"
                  />
                  <div className="jb-pin-badge" style={{ bottom: "18px", left: "18px" }}>
                    <ShieldCheck size={14} color={accent} />
                    <span>توصيل موثوق وسريع</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case "about":
        return (
          <section id="about" key="about" className="jb-section">
            <div className="jb-container">
              <div className="jb-about-card">
                <div>
                  <h2 style={{ margin: "0 0 8px", fontSize: "28px", fontWeight: 900, color: primary }}>
                    {config.about.title}
                  </h2>
                  <p style={{ margin: "0 0 14px", fontSize: "15px", fontWeight: 700, color: secondary }}>
                    {config.about.subtitle}
                  </p>
                  <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.9, color: "#475569" }}>
                    {config.about.body}
                  </p>
                </div>
                <div className="jb-about-points">
                  {(config.about.points || []).map((pt, i) => (
                    <div key={i} className="jb-about-point">
                      <CheckCircle2 size={18} color={secondary} style={{ flexShrink: 0, marginTop: "2px" }} />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );

      case "services":
        return (
          <section id="services" key="services" className="jb-section jb-section-alt">
            <div className="jb-container">
              <div className="jb-section-head">
                <h2>{config.services.title}</h2>
                <p>{config.services.subtitle}</p>
              </div>
              <div className="jb-cards-grid">
                {(config.services.items || []).map((item, i) => (
                  <article key={i} className="jb-card">
                    <div className="jb-card-icon" style={{ background: primary }}>
                      {renderFeatureIcon(item.icon, accent)}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case "features":
        return (
          <section id="features" key="features" className="jb-section">
            <div className="jb-container">
              <div className="jb-section-head">
                <h2>{config.features.title}</h2>
                <p>{config.features.subtitle}</p>
              </div>
              <div className="jb-cards-grid">
                {(config.features.items || []).map((item, i) => (
                  <article key={i} className="jb-card">
                    <div className="jb-card-icon" style={{ background: `${accent}26` }}>
                      {renderFeatureIcon(item.icon, primary)}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case "how_it_works":
        return (
          <section id="how-it-works" key="how_it_works" className="jb-section jb-section-alt">
            <div className="jb-container">
              <div className="jb-section-head">
                <h2>{config.how_it_works.title}</h2>
                <p>{config.how_it_works.subtitle}</p>
              </div>
              <div className="jb-steps-grid">
                {(config.how_it_works.steps || []).map((st, i) => (
                  <div key={i} className="jb-step-card">
                    <div className="jb-step-num" style={{ background: accent, color: primary }}>
                      {st.step_number || i + 1}
                    </div>
                    <h3 style={{ margin: "0 0 8px", color: primary, fontWeight: 900 }}>{st.title}</h3>
                    <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.75 }}>
                      {st.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "stats":
        if (!Array.isArray(config.stats?.items) || config.stats.items.length === 0) return null;
        return (
          <section id="stats" key="stats" className="jb-section">
            <div className="jb-container">
              <div className="jb-section-head">
                <h2>{config.stats.title}</h2>
                <p>{config.stats.subtitle}</p>
              </div>
              <div className="jb-cards-grid">
                {config.stats.items.map((st, i) => (
                  <div
                    key={i}
                    className="jb-card"
                    style={{ textAlign: "center", background: primary, color: "#FFFFFF" }}
                  >
                    <div style={{ fontSize: "34px", fontWeight: 900, color: accent }}>{st.value}</div>
                    <div style={{ fontSize: "15px", fontWeight: 700, marginTop: "6px" }}>{st.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "faqs":
        if (!Array.isArray(config.faqs?.items) || config.faqs.items.length === 0) return null;
        return (
          <section id="faqs" key="faqs" className="jb-section">
            <div className="jb-container">
              <div className="jb-section-head">
                <h2>{config.faqs.title}</h2>
                <p>{config.faqs.subtitle}</p>
              </div>
              <div className="jb-faq-list">
                {config.faqs.items.map((faq, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={idx} className="jb-faq-item">
                      <button
                        type="button"
                        className="jb-faq-btn"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          size={18}
                          style={{
                            transform: isOpen ? "rotate(180deg)" : "none",
                            transition: "transform 0.18s ease",
                            flexShrink: 0,
                          }}
                        />
                      </button>
                      {isOpen && <div className="jb-faq-ans">{faq.answer}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case "final_cta":
        return (
          <section id="download" key="final_cta" className="jb-section jb-section-alt">
            <div className="jb-container">
              <div
                className="jb-cta-banner"
                style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
              >
                <h2>{config.final_cta.title}</h2>
                <p>{config.final_cta.subtitle}</p>
                <button
                  type="button"
                  className="jb-nav-cta"
                  style={{ background: accent, color: primary, padding: "14px 28px", fontSize: "16px" }}
                  onClick={() => setModalOpen(true)}
                >
                  <Download size={18} />
                  <span>{config.final_cta.button_label || "تحميل التطبيقات"}</span>
                </button>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  const hasContactDetails = Boolean(
    config.contact.phone ||
      config.contact.whatsapp ||
      config.contact.email ||
      config.contact.address ||
      config.contact.working_hours
  );

  return (
    <div className="jb-site">
      {previewConfig && (
        <div
          style={{
            background: "#FFC700",
            color: "#061635",
            padding: "10px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontWeight: 800,
            fontSize: "13.5px",
          }}
        >
          <span>وضع المعاينة الحية (مسودة غير منشورة بعد)</span>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              onClick={() => setRoute(route === "/" ? "/contact" : "/")}
              style={{
                background: "#061635",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "8px",
                padding: "6px 12px",
                fontFamily: "inherit",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              {route === "/" ? "معاينة صفحة تواصل معنا" : "معاينة الصفحة الرئيسية"}
            </button>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                style={{
                  background: "#FFFFFF",
                  color: "#061635",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontFamily: "inherit",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                إغلاق المعاينة
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="jb-nav" style={{ background: `${primary}F2` }}>
        <div className="jb-container jb-nav-inner">
          <a
            href="/"
            className="jb-brand-link"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("/");
            }}
          >
            <img src={config.brand.logo_url || "/jeebli-logo.png"} alt={config.brand.name_ar} />
            <div>
              <div className="jb-brand-title" style={{ color: accent }}>
                {config.brand.name_ar} | {config.brand.name_en}
              </div>
              <div className="jb-brand-sub">{config.brand.tagline_ar}</div>
            </div>
          </a>

          <nav className="jb-nav-links" aria-label="التنقل الرئيسي">
            {navLinks.map((lnk, idx) => (
              <a
                key={idx}
                href={lnk.href}
                className={route === "/contact" && lnk.href === "/contact" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(lnk.href);
                }}
              >
                {lnk.label}
              </a>
            ))}
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              className="jb-nav-cta"
              style={{ background: accent, color: primary }}
              onClick={() => setModalOpen(true)}
            >
              <Download size={16} />
              <span>{config.navbar.download_button_label || "تحميل التطبيقات"}</span>
            </button>

            <button
              type="button"
              className="jb-mobile-menu-btn"
              aria-label="القائمة"
              onClick={() => setMobileNavOpen((prev) => !prev)}
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div
            style={{
              background: primary,
              borderTop: "1px solid rgba(255,255,255,0.1)",
              padding: "14px 20px 18px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            {navLinks.map((lnk, idx) => (
              <a
                key={idx}
                href={lnk.href}
                style={{ color: "#FFFFFF", textDecoration: "none", fontWeight: 800, fontSize: "15px" }}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(lnk.href);
                }}
              >
                {lnk.label}
              </a>
            ))}
          </div>
        )}
      </header>

      {/* Main Content: Root Landing Page OR Independent /contact Page */}
      <main>
        {route === "/contact" ? (
          <section className="jb-section" style={{ paddingTop: "48px" }}>
            <div className="jb-container">
              <div className="jb-section-head">
                <h1>{config.contact.title || "تواصل معنا"}</h1>
                <p>{config.contact.subtitle}</p>
              </div>

              <div className="jb-contact-grid">
                <div className="jb-contact-panel">
                  <h2 style={{ margin: "0 0 14px", color: primary, fontWeight: 900, fontSize: "20px" }}>
                    وسائل التواصل الرسمية
                  </h2>
                  {hasContactDetails ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      {config.contact.phone && (
                        <div className="jb-about-point">
                          <Phone size={18} color={secondary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>الهاتف</div>
                            <a href={`tel:${config.contact.phone}`} dir="ltr" style={{ color: primary, textDecoration: "none" }}>
                              {config.contact.phone}
                            </a>
                          </div>
                        </div>
                      )}
                      {config.contact.whatsapp && (
                        <div className="jb-about-point">
                          <MessageCircle size={18} color="#16a34a" />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>واتساب</div>
                            <span dir="ltr">{config.contact.whatsapp}</span>
                          </div>
                        </div>
                      )}
                      {config.contact.email && (
                        <div className="jb-about-point">
                          <Mail size={18} color={secondary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>البريد الإلكتروني</div>
                            <a href={`mailto:${config.contact.email}`} dir="ltr" style={{ color: primary, textDecoration: "none" }}>
                              {config.contact.email}
                            </a>
                          </div>
                        </div>
                      )}
                      {config.contact.address && (
                        <div className="jb-about-point">
                          <MapPin size={18} color={secondary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>العنوان</div>
                            <div>{config.contact.address}</div>
                          </div>
                        </div>
                      )}
                      {config.contact.working_hours && (
                        <div className="jb-about-point">
                          <Clock size={18} color={secondary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>ساعات العمل</div>
                            <div>{config.contact.working_hours}</div>
                          </div>
                        </div>
                      )}
                      {config.contact.map_url && (
                        <a
                          href={config.contact.map_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="jb-dl-btn jb-dl-btn-navy"
                          style={{ background: primary, color: "#FFFFFF", marginTop: "6px" }}
                        >
                          <MapPin size={16} />
                          <span>فتح الموقع على الخريطة</span>
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  ) : (
                    <p style={{ color: "#64748b", fontSize: "14px", lineHeight: 1.8 }}>
                      يمكنك التواصل معنا مباشرة عبر نموذج الرسائل المجاور، وستصل رسالتك فوراً إلى فريق إدارة منصة جيبلي.
                    </p>
                  )}
                </div>

                <div className="jb-contact-panel">
                  <h2 style={{ margin: "0 0 6px", color: primary, fontWeight: 900, fontSize: "20px" }}>
                    {config.contact.form_title || "أرسل لنا رسالة"}
                  </h2>
                  <p style={{ margin: "0 0 18px", color: "#64748b", fontSize: "13.5px" }}>
                    {config.contact.form_subtitle}
                  </p>

                  {contactError && (
                    <div
                      role="alert"
                      style={{
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#991b1b",
                        padding: "12px 14px",
                        borderRadius: "12px",
                        fontSize: "13.5px",
                        fontWeight: 700,
                        marginBottom: "14px",
                      }}
                    >
                      {contactError}
                    </div>
                  )}

                  {contactSuccess && (
                    <div
                      role="status"
                      style={{
                        background: "#f0fdf4",
                        border: "1px solid #bbf7d0",
                        color: "#166534",
                        padding: "12px 14px",
                        borderRadius: "12px",
                        fontSize: "13.5px",
                        fontWeight: 700,
                        marginBottom: "14px",
                      }}
                    >
                      {contactSuccess}
                    </div>
                  )}

                  <form onSubmit={handleContactSubmit}>
                    {/* Hidden spam honeypot */}
                    <input
                      type="text"
                      name="website"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                      style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px" }}
                      aria-hidden="true"
                    />

                    <div className="jb-form-field">
                      <label htmlFor="jb-c-name">الاسم الكامل</label>
                      <input
                        id="jb-c-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={140}
                        placeholder="أدخل اسمك الكامل"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                      />
                    </div>

                    <div className="jb-form-field">
                      <label htmlFor="jb-c-contact">رقم الهاتف أو البريد الإلكتروني</label>
                      <input
                        id="jb-c-contact"
                        type="text"
                        required
                        minLength={6}
                        maxLength={160}
                        placeholder="07XXXXXXXXX أو name@example.com"
                        value={contactValue}
                        onChange={(e) => setContactValue(e.target.value)}
                      />
                    </div>

                    <div className="jb-form-field">
                      <label htmlFor="jb-c-subject">الموضوع</label>
                      <input
                        id="jb-c-subject"
                        type="text"
                        required
                        minLength={2}
                        maxLength={180}
                        placeholder="استفسار عام / شراكة مطعم / انضمام مندوب"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                      />
                    </div>

                    <div className="jb-form-field">
                      <label htmlFor="jb-c-message">الرسالة</label>
                      <textarea
                        id="jb-c-message"
                        required
                        minLength={10}
                        maxLength={3000}
                        rows={5}
                        placeholder="اكتب تفاصيل استفسارك هنا..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="jb-nav-cta"
                      style={{
                        width: "100%",
                        justifyContent: "center",
                        background: accent,
                        color: primary,
                        padding: "13px 18px",
                        fontSize: "15.5px",
                      }}
                    >
                      <Send size={16} />
                      <span>{submitting ? "جارٍ إرسال الرسالة..." : "إرسال الرسالة"}</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </section>
        ) : (
          (config.section_order || [
            "hero",
            "about",
            "services",
            "features",
            "how_it_works",
            "stats",
            "faqs",
            "final_cta",
          ]).map((secKey) => renderSectionByKey(secKey))
        )}
      </main>

      {/* Footer */}
      <footer className="jb-footer" style={{ background: primary }}>
        <div className="jb-container">
          <div className="jb-footer-grid">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
                <img
                  src={config.brand.logo_url || "/jeebli-logo.png"}
                  alt={config.brand.name_ar}
                  width={42}
                  height={42}
                  loading="lazy"
                  style={{ borderRadius: "10px", objectFit: "contain" }}
                />
                <strong style={{ color: accent, fontSize: "19px" }}>
                  {config.brand.name_ar} | {config.brand.name_en}
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: "13.8px", lineHeight: 1.8, color: "rgba(255,255,255,0.76)" }}>
                {config.footer.description}
              </p>
            </div>

            <div>
              <h4>روابط سريعة</h4>
              <div className="jb-footer-links">
                {navLinks.map((lnk, idx) => (
                  <a
                    key={idx}
                    href={lnk.href}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(lnk.href);
                    }}
                  >
                    {lnk.label}
                  </a>
                ))}
                <a
                  href="#download"
                  onClick={(e) => {
                    e.preventDefault();
                    setModalOpen(true);
                  }}
                >
                  {config.navbar.download_button_label || "تحميل التطبيقات"}
                </a>
              </div>
            </div>

            <div>
              <h4>التواصل والسياسات</h4>
              <div className="jb-footer-links">
                {config.contact.email && <a href={`mailto:${config.contact.email}`}>{config.contact.email}</a>}
                {config.contact.phone && <a href={`tel:${config.contact.phone}`}>{config.contact.phone}</a>}
                {config.contact.working_hours && (
                  <span style={{ fontSize: "13px", color: "rgba(255,255,255,0.72)" }}>
                    {config.contact.working_hours}
                  </span>
                )}
                <a
                  href={config.footer.privacy_url || "/contact"}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(config.footer.privacy_url || "/contact");
                  }}
                >
                  {config.footer.privacy_label || "سياسة الخصوصية"}
                </a>
                <a
                  href={config.footer.terms_url || "/contact"}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(config.footer.terms_url || "/contact");
                  }}
                >
                  {config.footer.terms_label || "الشروط والأحكام"}
                </a>
              </div>
            </div>
          </div>

          <div className="jb-footer-bottom">
            <span>{config.footer.copyright}</span>
            <span>توقيت بغداد (Asia/Baghdad) • الدينار العراقي (IQD)</span>
          </div>
        </div>
      </footer>

      <DownloadAppsModal open={modalOpen} onClose={() => setModalOpen(false)} config={config} />
    </div>
  );
}
