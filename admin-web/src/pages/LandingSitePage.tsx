import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Headphones,
  Home,
  Layers,
  Lock,
  Mail,
  Map as MapIcon,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Route,
  Send,
  ShieldCheck,
  Sparkles,
  Utensils,
  Wallet,
  X,
  Zap,
} from "lucide-react";

import "../styles/landing.css";
import { DownloadAppsModal } from "../components/DownloadAppsModal";
import { MaintenanceScreen } from "../components/MaintenanceScreen";
import type { LandingConfig, PublicMaintenancePayload } from "../types/landing";

interface LandingSitePageProps {
  initialPath?: "/" | "/contact";
  previewConfig?: LandingConfig | null;
  onExitPreview?: () => void;
}

function renderIcon(iconKey: string, size = 24, color = "#0A2351") {
  const props = { size, color };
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
    case "map":
      return <MapIcon {...props} />;
    case "map-pin":
      return <MapPin {...props} />;
    case "wallet":
    case "banknote":
      return <Wallet {...props} />;
    case "route":
      return <Route {...props} />;
    case "home":
      return <Home {...props} />;
    case "lock":
      return <Lock {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

function renderNavIcon(href: string) {
  if (href === "/contact") return <Phone size={17} />;
  if (href === "#services") return <Layers size={17} />;
  if (href === "#how-it-works") return <Compass size={17} />;
  if (href === "#features") return <Sparkles size={17} />;
  return <Home size={17} />;
}

export function LandingSitePage({
  initialPath,
  previewConfig = null,
  onExitPreview,
}: LandingSitePageProps) {
  const [config, setConfig] = useState<LandingConfig | null>(previewConfig);
  const [maintenance, setMaintenance] = useState<PublicMaintenancePayload | null>(null);
  const [loading, setLoading] = useState(!previewConfig);
  const [route, setRoute] = useState<"/" | "/contact">(
    initialPath ?? (window.location.pathname.startsWith("/contact") ? "/contact" : "/")
  );
  const [activeNavHref, setActiveNavHref] = useState<string>(
    window.location.pathname.startsWith("/contact") ? "/contact" : "#hero"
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
        if (!cancelled && json?.data?.maintenance) {
          setMaintenance(json.data.maintenance as PublicMaintenancePayload);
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
      const isContact = window.location.pathname.startsWith("/contact");
      setRoute(isContact ? "/contact" : "/");
      setActiveNavHref(isContact ? "/contact" : "#hero");
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Close mobile drawer on Escape & lock body scroll when open
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileNavOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileNavOpen]);

  // SEO Meta Tags, Canonical, OpenGraph, and JSON-LD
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
    setActiveNavHref(href === "/" ? "#hero" : href);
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
      }, 45);
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  }

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    if (previewConfig) {
      setContactSuccess("وضع المعاينة: يتم حفظ الرسائل الحقيقية عند النشر.");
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

  if (!previewConfig && maintenance?.active) {
    return (
      <MaintenanceScreen
        maintenance={maintenance}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (loading || !config) {
    return (
      <div
        className="jb-site"
        style={{
          background: "#FFFFFF",
          color: "#0A2351",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 800,
          fontSize: "17px",
        }}
      >
        جارٍ تحميل منصة جيبلي...
      </div>
    );
  }

  const primary = config.brand.primary_color || "#0A2351";
  const secondary = config.brand.secondary_color || "#061635";
  const accent = config.brand.accent_color || "#FFC700";
  const vis = config.sections_visibility || {};
  const navLinks = (config.navbar.links || []).filter((l) => l.enabled !== false);
  const showDesktopPhone = Boolean(
    config.navbar.show_phone_desktop !== false && (config.contact.phone || "").trim()
  );

  // Real admin-entered stats ONLY; otherwise honest number-free pillars
  const realStats =
    vis.stats !== false && Array.isArray(config.stats?.items)
      ? config.stats.items.filter((s) => s.value?.trim() && s.label?.trim()).slice(0, 3)
      : [];

  const floating = config.hero.floating_cards || {
    on_the_way_title: "طلبك في الطريق",
    on_the_way_sub: "يتم التوصيل الآن",
    pickup_title: "الاستلام",
    pickup_sub: "تجهيز واستلام مباشر",
    rider_near_title: "المندوب قريب منك",
    rider_near_sub: "متابعة حية حتى بابك",
  };

  const isDefaultHeroTitle =
    !config.hero.title ||
    config.hero.title.trim() === "جيبلي... طلبك يوصل بسرعة وأمان" ||
    config.hero.title.trim() === "جيبلي — كل ما تحتاجه يصلك بسرعة وأمان";

  const renderSectionByKey = (key: string) => {
    if (vis[key] === false) return null;

    switch (key) {
      case "hero":
        return (
          <section id="hero" key="hero" className="jb-hero">
            {/* Curved Sweeping Yellow & Navy Ribbons matching reference image */}
            <svg
              className="jb-hero-ribbons"
              viewBox="0 0 1440 620"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="jbHeroGoldAura" cx="32%" cy="46%" r="36%">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="1440" height="620" fill="url(#jbHeroGoldAura)" />
              {/* Sweeping golden diagonal ribbon */}
              <path
                d="M -40 310 Q 260 540 720 490 T 1490 290 L 1490 345 Q 1080 565 680 530 T -40 385 Z"
                fill={accent}
                fillOpacity="0.88"
              />
              {/* Sweeping navy ribbon underneath */}
              <path
                d="M -40 375 Q 320 585 780 540 T 1490 345 L 1490 378 Q 1080 595 720 565 T -40 420 Z"
                fill={primary}
                fillOpacity="0.92"
              />
              {/* Subtle soft white curved edge into features section */}
              <path
                d="M 0 560 Q 720 635 1440 540 L 1440 620 L 0 620 Z"
                fill="#FFFFFF"
              />
            </svg>

            <div className="jb-container jb-hero-grid">
              {/* RIGHT COLUMN (RTL Start): Badge + Two-Tone Headline + Intro + Honest Pillar Card */}
              <div className="jb-hero-copy">
                {config.hero.badge && (
                  <div className="jb-hero-badge">
                    <MapPin size={15} color={primary} fill={accent} />
                    <span>{config.hero.badge}</span>
                  </div>
                )}

                {isDefaultHeroTitle ? (
                  <h1 className="jb-hero-headline">
                    <span className="jb-hero-line1">
                      {config.hero.title_line1 || "جيبلي..."}
                      <svg className="jb-hero-line1-curve" viewBox="0 0 220 14" preserveAspectRatio="none" aria-hidden="true">
                        <path
                          d="M 6 10 Q 110 2 214 9"
                          fill="none"
                          stroke={primary}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeOpacity="0.82"
                        />
                      </svg>
                    </span>
                    <span className="jb-hero-line2">{config.hero.title_line2 || "طلبك يوصل"}</span>
                    <span className="jb-hero-line3">
                      <span className="jb-hero-accent-word">{config.hero.title_line3_accent || "بسرعة"}</span>{" "}
                      <span>{config.hero.title_line3_navy || "وأمان"}</span>
                    </span>
                  </h1>
                ) : (
                  <h1 className="jb-hero-headline">{config.hero.title}</h1>
                )}

                <p className="jb-hero-sub">{config.hero.subtitle}</p>

                {/* White Elevated Pill Card: Real Stats ONLY if entered by Admin, else Honest Number-Free Pillars */}
                <div className="jb-hero-pillar-card">
                  {realStats.length > 0 ? (
                    realStats.map((st, idx) => (
                      <div key={idx} className="jb-hero-pillar-item">
                        <div className="jb-hero-pillar-icon" style={{ background: accent, color: primary }}>
                          {idx === 0 ? <MapPin size={18} /> : idx === 1 ? <Zap size={18} /> : <ShieldCheck size={18} />}
                        </div>
                        <div>
                          <div className="jb-hero-pillar-title">{st.value}</div>
                          <div className="jb-hero-pillar-sub">{st.label}</div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <>
                      <div className="jb-hero-pillar-item">
                        <div className="jb-hero-pillar-icon" style={{ background: accent, color: primary }}>
                          <MapPin size={18} />
                        </div>
                        <div>
                          <div className="jb-hero-pillar-title">توصيل موثوق</div>
                          <div className="jb-hero-pillar-sub">تغطية متنامية في العراق</div>
                        </div>
                      </div>
                      <div className="jb-hero-pillar-item">
                        <div className="jb-hero-pillar-icon" style={{ background: accent, color: primary }}>
                          <Zap size={18} />
                        </div>
                        <div>
                          <div className="jb-hero-pillar-title">سرعة التنفيذ</div>
                          <div className="jb-hero-pillar-sub">تتبع مباشر للطلب</div>
                        </div>
                      </div>
                      <div className="jb-hero-pillar-item">
                        <div className="jb-hero-pillar-icon" style={{ background: accent, color: primary }}>
                          <Banknote size={18} />
                        </div>
                        <div>
                          <div className="jb-hero-pillar-title">دفع عند الاستلام</div>
                          <div className="jb-hero-pillar-sub">شفافية وأمان كامل</div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* LEFT COLUMN (RTL End): Yellow Rider + Deep Navy Road Map + Large Yellow Pin + 3 Floating Cards */}
              <div>
                <div className="jb-hero-stage">
                  {/* Winding Navy Road + Yellow Dashes + Big 3D Yellow Pin */}
                  <svg className="jb-hero-map-svg" viewBox="0 0 560 420" aria-hidden="true">
                    {/* Soft glowing map halo */}
                    <ellipse cx="320" cy="215" rx="195" ry="145" fill={accent} fillOpacity="0.16" />
                    {/* Winding Deep Navy Road */}
                    <path
                      d="M 190 365 C 250 300, 355 290, 340 230 C 325 170, 220 185, 255 135 C 285 95, 360 110, 335 72"
                      fill="none"
                      stroke={primary}
                      strokeWidth="36"
                      strokeLinecap="round"
                    />
                    {/* Road Yellow Border Edge */}
                    <path
                      d="M 190 365 C 250 300, 355 290, 340 230 C 325 170, 220 185, 255 135 C 285 95, 360 110, 335 72"
                      fill="none"
                      stroke={accent}
                      strokeWidth="3.5"
                      strokeDasharray="10 10"
                      strokeLinecap="round"
                    />
                    {/* Large Glossy Yellow Location Pin */}
                    <g transform="translate(385, 44)">
                      <ellipse cx="36" cy="96" rx="22" ry="7" fill={primary} fillOpacity="0.16" />
                      <path
                        d="M36 4 C17 4 4 17 4 36 C4 58 36 92 36 92 C36 92 68 58 68 36 C68 17 55 4 36 4 Z"
                        fill={accent}
                        stroke="#EAB308"
                        strokeWidth="2.5"
                      />
                      <circle cx="36" cy="36" r="13" fill="#FFFFFF" />
                    </g>
                    {/* Small Navy Pin on Road */}
                    <g transform="translate(272, 148)">
                      <circle cx="10" cy="10" r="10" fill={primary} />
                      <circle cx="10" cy="10" r="4" fill="#FFFFFF" />
                    </g>
                  </svg>

                  {/* Delivery Rider Image (Full & Unclipped) */}
                  <div className="jb-hero-rider-wrap">
                    <img
                      src={config.brand.rider_image_url || "/jeebli-bike.png"}
                      alt={`سائق توصيل ${config.brand.name_ar}`}
                      className="jb-hero-rider-img"
                    />
                  </div>

                  {/* Floating Card 1: طلبك في الطريق */}
                  <div className="jb-float-card jb-float-1">
                    <div className="jb-float-icon" style={{ background: "#FFF8DB", color: primary }}>
                      <MapPin size={17} fill={accent} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.on_the_way_title}</div>
                      <div className="jb-float-sub">{floating.on_the_way_sub}</div>
                      <div className="jb-float-bar"><span /></div>
                    </div>
                  </div>

                  {/* Floating Card 2: الاستلام */}
                  <div className="jb-float-card jb-float-2">
                    <div className="jb-float-icon" style={{ background: "#EEF5FF", color: primary }}>
                      <MapPin size={17} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.pickup_title}</div>
                      <div className="jb-float-sub">{floating.pickup_sub}</div>
                    </div>
                  </div>

                  {/* Floating Card 3: المندوب قريب منك */}
                  <div className="jb-float-card jb-float-3">
                    <div className="jb-float-icon" style={{ background: accent, color: primary }}>
                      <Bike size={17} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.rider_near_title}</div>
                      <div className="jb-float-sub">{floating.rider_near_sub}</div>
                    </div>
                  </div>
                </div>

                {/* Mobile-only clean status cards below rider (never overlapping or clipping on 320px–430px) */}
                <div className="jb-mobile-status-strip">
                  <div className="jb-mobile-status-chip">
                    <div className="jb-float-icon" style={{ background: "#FFF8DB", color: primary }}>
                      <MapPin size={16} fill={accent} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.on_the_way_title}</div>
                      <div className="jb-float-sub">{floating.on_the_way_sub}</div>
                    </div>
                  </div>
                  <div className="jb-mobile-status-chip">
                    <div className="jb-float-icon" style={{ background: "#EEF5FF", color: primary }}>
                      <MapPin size={16} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.pickup_title}</div>
                      <div className="jb-float-sub">{floating.pickup_sub}</div>
                    </div>
                  </div>
                  <div className="jb-mobile-status-chip">
                    <div className="jb-float-icon" style={{ background: accent, color: primary }}>
                      <Bike size={16} color={primary} />
                    </div>
                    <div>
                      <div className="jb-float-title">{floating.rider_near_title}</div>
                      <div className="jb-float-sub">{floating.rider_near_sub}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case "features":
        return (
          <section id="features" key="features" className="jb-section jb-section-light" style={{ paddingTop: "14px" }}>
            <div className="jb-container">
              {/* Trust Strip matching Reference */}
              {Array.isArray(config.hero.highlights) && config.hero.highlights.length > 0 && (
                <div className="jb-trust-strip">
                  {config.hero.highlights.map((h, i) => (
                    <span key={i} className="jb-trust-item">
                      {i > 0 && <span className="jb-trust-dot">|</span>}
                      {i === 0 ? (
                        <MapPin size={15} color={accent} />
                      ) : i === 1 ? (
                        <Zap size={15} color={accent} />
                      ) : (
                        <ShieldCheck size={15} color={accent} />
                      )}
                      <span>{h}</span>
                    </span>
                  ))}
                </div>
              )}

              <div className="jb-section-head" style={{ marginTop: "18px" }}>
                <span className="jb-eyebrow-pill">{config.features.badge || "لماذا جيبلي؟"}</span>
                <h2>{config.features.title || "مزايا تصنع الفرق"}</h2>
                <p>{config.features.subtitle}</p>
              </div>

              <div className="jb-features-6grid">
                {(config.features.items || []).map((item, i) => (
                  <article key={i} className="jb-feature-card">
                    <div className="jb-feature-icon-circle">
                      {renderIcon(item.icon, 24, primary)}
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
          <section
            id="how-it-works"
            key="how_it_works"
            className="jb-how-section"
            style={{ background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 55%, #123775 100%)` }}
          >
            <div className="jb-how-glow" aria-hidden="true" />
            <div className="jb-container" style={{ position: "relative", zIndex: 2, textAlign: "center" }}>
              <span className="jb-how-badge" style={{ background: accent, color: primary }}>
                {config.how_it_works.badge || "خطوات بسيطة"}
              </span>
              <h2 className="jb-how-title">{config.how_it_works.title || "كيف يعمل جيبلي؟"}</h2>
              <p className="jb-how-sub">{config.how_it_works.subtitle}</p>

              <div className="jb-how-steps-row">
                {(config.how_it_works.steps || []).map((st, idx, arr) => (
                  <div key={idx} style={{ display: "contents" }}>
                    <div className="jb-how-step-card">
                      <div className="jb-how-step-num" style={{ background: accent, color: primary }}>
                        {st.step_number || idx + 1}
                      </div>
                      <div className="jb-how-step-icon">
                        {renderIcon(
                          st.icon || (idx === 0 ? "map-pin" : idx === 1 ? "route" : "home"),
                          22,
                          primary
                        )}
                      </div>
                      <div className="jb-how-step-body" style={{ textAlign: "right" }}>
                        <h3>{st.title}</h3>
                        <p>{st.description}</p>
                      </div>
                    </div>
                    {idx < arr.length - 1 && (
                      <div className="jb-how-arrow" aria-hidden="true">
                        <ArrowLeft size={24} strokeWidth={2.6} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "services":
        return (
          <section id="services" key="services" className="jb-section jb-section-tint">
            <div className="jb-container">
              <div className="jb-section-head">
                <span className="jb-eyebrow-pill">{config.services.badge || "منظومة متكاملة"}</span>
                <h2>{config.services.title}</h2>
                <p>{config.services.subtitle}</p>
              </div>
              <div className="jb-cards-grid">
                {(config.services.items || []).map((item, i) => (
                  <article key={i} className="jb-card">
                    <div className="jb-card-icon" style={{ background: primary, color: accent }}>
                      {renderIcon(item.icon, 24, accent)}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case "about":
        return (
          <section id="about" key="about" className="jb-section jb-section-light">
            <div className="jb-container">
              <div className="jb-about-card">
                <div>
                  <h2 style={{ margin: "0 0 8px", fontSize: "28px", fontWeight: 900, color: primary }}>
                    {config.about.title}
                  </h2>
                  <p style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: secondary }}>
                    {config.about.subtitle}
                  </p>
                  <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.9, color: "#475569" }}>
                    {config.about.body}
                  </p>
                </div>
                <div className="jb-about-points">
                  {(config.about.points || []).map((pt, i) => (
                    <div key={i} className="jb-about-point">
                      <CheckCircle2 size={18} color={primary} style={{ flexShrink: 0, marginTop: "2px" }} />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );

      case "faqs":
        if (!Array.isArray(config.faqs?.items) || config.faqs.items.length === 0) return null;
        return (
          <section id="faqs" key="faqs" className="jb-section jb-section-light">
            <div className="jb-container">
              <div className="jb-section-head">
                <span className="jb-eyebrow-pill">إجابات سريعة</span>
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
          <section id="download" key="final_cta" className="jb-section jb-section-tint" style={{ paddingTop: "28px" }}>
            <div className="jb-container">
              <div
                className="jb-cta-banner"
                style={{ background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)` }}
              >
                <h2>{config.final_cta.title}</h2>
                <p>{config.final_cta.subtitle}</p>
                <button
                  type="button"
                  className="jb-nav-cta"
                  style={{ background: accent, color: primary, padding: "12px 24px 12px 14px", fontSize: "15.5px" }}
                  onClick={() => setModalOpen(true)}
                >
                  <span>{config.final_cta.button_label || "تحميل التطبيقات"}</span>
                  <span className="jb-nav-cta-circle" style={{ background: primary, color: accent }}>
                    <Download size={15} />
                  </span>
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
            padding: "10px 18px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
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
                background: "#0A2351",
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

      {/* ==================== TOP WHITE NAVBAR ==================== */}
      <header className="jb-nav">
        <div className="jb-container jb-nav-inner">
          {/* Full Unclipped JEEBLI Logo (Right / RTL Start) */}
          <a
            href="/"
            className="jb-brand-link"
            aria-label={`${config.brand.name_ar} | ${config.brand.name_en}`}
            onClick={(e) => {
              e.preventDefault();
              navigateTo("/");
            }}
          >
            <img
              src={config.brand.logo_url || "/jeebli-logo.png"}
              alt={`${config.brand.name_ar} | ${config.brand.name_en}`}
              className="jb-brand-logo-img"
            />
          </a>

          {/* Desktop Navigation Links */}
          <nav className="jb-nav-links" aria-label="التنقل الرئيسي">
            {navLinks.map((lnk, idx) => (
              <a
                key={idx}
                href={lnk.href}
                className={activeNavHref === lnk.href ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(lnk.href);
                }}
              >
                {lnk.label}
              </a>
            ))}
          </nav>

          {/* Left Actions: Yellow Download Pill + Desktop-Only Real Phone + Mobile Hamburger */}
          <div className="jb-nav-actions">
            <button
              type="button"
              className="jb-nav-cta"
              style={{ background: accent, color: primary }}
              onClick={() => setModalOpen(true)}
            >
              <span>{config.navbar.download_button_label || "تحميل التطبيقات"}</span>
              <span className="jb-nav-cta-circle" style={{ background: primary, color: accent }}>
                <Download size={14} />
              </span>
            </button>

            {/* Desktop ONLY customer service phone (hidden on mobile via CSS, shown only when admin enters a real phone) */}
            {showDesktopPhone && (
              <a href={`tel:${config.contact.phone}`} className="jb-nav-phone-desktop">
                <span className="jb-nav-phone-icon">
                  <Phone size={16} />
                </span>
                <div>
                  <div className="jb-nav-phone-label">{config.navbar.phone_label || "خدمة العملاء"}</div>
                  <div className="jb-nav-phone-val" dir="ltr">
                    {config.contact.phone}
                  </div>
                </div>
              </a>
            )}

            <button
              type="button"
              className="jb-mobile-menu-btn"
              aria-label="فتح القائمة"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={21} />
            </button>
          </div>
        </div>
      </header>

      {/* ==================== PROFESSIONAL MOBILE DRAWER MENU ==================== */}
      {mobileNavOpen && (
        <div
          className="jb-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة التنقل"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="jb-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="jb-drawer-top">
              <img
                src={config.brand.logo_url || "/jeebli-logo.png"}
                alt={config.brand.name_ar}
                style={{ height: "40px", width: "auto", objectFit: "contain" }}
              />
              <button
                type="button"
                className="jb-drawer-close"
                aria-label="إغلاق القائمة"
                onClick={() => setMobileNavOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <nav className="jb-drawer-nav" aria-label="قائمة الهاتف">
              {navLinks.map((lnk, idx) => {
                const isActive = activeNavHref === lnk.href;
                return (
                  <a
                    key={idx}
                    href={lnk.href}
                    className={`jb-drawer-link ${isActive ? "active" : ""}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(lnk.href);
                    }}
                  >
                    <span className="jb-drawer-link-icon">{renderNavIcon(lnk.href)}</span>
                    <span>{lnk.label}</span>
                  </a>
                );
              })}
            </nav>

            <div style={{ paddingTop: "16px", borderTop: "1px solid #eef2f7" }}>
              <button
                type="button"
                className="jb-nav-cta"
                style={{
                  width: "100%",
                  background: accent,
                  color: primary,
                  padding: "12px 18px",
                  fontSize: "15px",
                }}
                onClick={() => {
                  setMobileNavOpen(false);
                  setModalOpen(true);
                }}
              >
                <span>{config.navbar.download_button_label || "تحميل التطبيقات"}</span>
                <span className="jb-nav-cta-circle" style={{ background: primary, color: accent }}>
                  <Download size={15} />
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MAIN CONTENT ==================== */}
      <main>
        {route === "/contact" ? (
          <section className="jb-section jb-section-tint" style={{ paddingTop: "42px" }}>
            <div className="jb-container">
              <div className="jb-section-head">
                <span className="jb-eyebrow-pill">نحن هنا لخدمتك</span>
                <h1>{config.contact.title || "تواصل معنا"}</h1>
                <p>{config.contact.subtitle}</p>
              </div>

              <div className="jb-contact-grid">
                <div className="jb-contact-panel">
                  <h2 style={{ margin: "0 0 14px", color: primary, fontWeight: 900, fontSize: "19px" }}>
                    وسائل التواصل الرسمية
                  </h2>
                  {hasContactDetails ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      {config.contact.phone && (
                        <div className="jb-about-point">
                          <Phone size={18} color={primary} />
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
                          <Mail size={18} color={primary} />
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
                          <MapPin size={18} color={primary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>العنوان</div>
                            <div>{config.contact.address}</div>
                          </div>
                        </div>
                      )}
                      {config.contact.working_hours && (
                        <div className="jb-about-point">
                          <Clock size={18} color={primary} />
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
                          className="jb-dl-btn"
                          style={{ background: primary, color: "#FFFFFF", marginTop: "6px" }}
                        >
                          <MapPin size={16} />
                          <span>فتح الموقع على الخريطة</span>
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  ) : (
                    <p style={{ color: "#64748b", fontSize: "14px", lineHeight: 1.8, margin: 0 }}>
                      يمكنك التواصل معنا مباشرة عبر نموذج الرسائل المجاور، وستصل رسالتك فوراً إلى فريق إدارة منصة جيبلي.
                    </p>
                  )}
                </div>

                <div className="jb-contact-panel">
                  <h2 style={{ margin: "0 0 6px", color: primary, fontWeight: 900, fontSize: "19px" }}>
                    {config.contact.form_title || "أرسل لنا رسالة"}
                  </h2>
                  <p style={{ margin: "0 0 16px", color: "#64748b", fontSize: "13.5px" }}>
                    {config.contact.form_subtitle}
                  </p>

                  {contactError && (
                    <div
                      role="alert"
                      style={{
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#991b1b",
                        padding: "11px 14px",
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
                        padding: "11px 14px",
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
                        fontSize: "15px",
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
            "features",
            "how_it_works",
            "services",
            "about",
            "faqs",
            "final_cta",
          ]).map((secKey) => renderSectionByKey(secKey))
        )}
      </main>

      {/* ==================== CLEAN WHITE & NAVY FOOTER ==================== */}
      <footer className="jb-footer">
        <div className="jb-container">
          <div className="jb-footer-grid">
            <div>
              <img
                src={config.brand.logo_url || "/jeebli-logo.png"}
                alt={config.brand.name_ar}
                loading="lazy"
                style={{ height: "48px", width: "auto", objectFit: "contain", marginBottom: "10px" }}
              />
              <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.8, color: "#475569", fontWeight: 600 }}>
                {config.footer.description}
              </p>
            </div>

            <div>
              <h4>روابط المنصة</h4>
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
                {config.contact.phone && (
                  <a href={`tel:${config.contact.phone}`} dir="ltr" style={{ alignSelf: "flex-start" }}>
                    {config.contact.phone}
                  </a>
                )}
                {config.contact.working_hours && (
                  <span style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>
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
            <span>جيبلي | JEEBLI — العراق</span>
          </div>
        </div>
      </footer>

      <DownloadAppsModal open={modalOpen} onClose={() => setModalOpen(false)} config={config} />
    </div>
  );
}
