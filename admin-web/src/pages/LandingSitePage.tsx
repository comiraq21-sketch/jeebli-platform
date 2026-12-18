import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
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
import type {
  LandingConfig,
  PublicMaintenancePayload,
  PublicSeoMetaPayload,
  PublicSitePageRecord,
  PublicSitePageSummary,
} from "../types/landing";

interface LandingSitePageProps {
  initialPath?: string;
  previewConfig?: LandingConfig | null;
  onExitPreview?: () => void;
}

interface SsrBootstrapPayload {
  routePath: string;
  isNotFound: boolean;
  landingConfig: LandingConfig;
  activePage: PublicSitePageRecord | null;
  publicPages: PublicSitePageSummary[];
  seoMeta: PublicSeoMetaPayload;
}

function readSsrBootstrap(): SsrBootstrapPayload | null {
  try {
    const el = document.getElementById("jeebli-ssr-data");
    if (!el?.textContent) return null;
    const parsed = JSON.parse(el.textContent) as SsrBootstrapPayload;
    return parsed && parsed.landingConfig ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeClientPath(raw: string): string {
  const clean = (raw || "/").split("?")[0].split("#")[0].trim();
  if (!clean || clean === "/") return "/";
  return "/" + clean.replace(/^\/+|\/+$/g, "");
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

function toWhatsAppUrl(raw: string, customUrl?: string, message?: string): string {
  const baseUrl = (customUrl || "").trim();
  let url = "";
  if (baseUrl.startsWith("https://") || baseUrl.startsWith("http://")) {
    url = baseUrl;
  } else {
    const digits = (raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("00964")) url = `https://wa.me/${digits.slice(2)}`;
    else if (digits.startsWith("964")) url = `https://wa.me/${digits}`;
    else if (digits.startsWith("07")) url = `https://wa.me/964${digits.slice(1)}`;
    else url = `https://wa.me/${digits}`;
  }
  const msg = (message || "").trim();
  if (msg && !url.includes("text=")) {
    url += (url.includes("?") ? "&" : "?") + `text=${encodeURIComponent(msg)}`;
  }
  return url;
}

function WhatsAppSvg({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .1 5.36.1 11.96c0 2.11.55 4.17 1.6 5.98L0 24l6.24-1.64a11.94 11.94 0 0 0 5.82 1.49h.01c6.6 0 11.96-5.36 11.96-11.96 0-3.2-1.25-6.2-3.51-8.41ZM12.07 21.8h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.22-3.7.97.99-3.61-.24-.37a9.87 9.87 0 0 1-1.52-5.23c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.84-9.91 9.84Zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

function SocialSvg({ kind, size = 18 }: { kind: string; size?: number }) {
  switch (kind) {
    case "whatsapp":
      return <WhatsAppSvg size={size} />;
    case "instagram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.22.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.05.41 2.22.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.22a3.9 3.9 0 0 1-.9 1.38 3.9 3.9 0 0 1-1.38.9c-.42.16-1.05.36-2.22.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.22-.41a3.9 3.9 0 0 1-1.38-.9 3.9 3.9 0 0 1-.9-1.38c-.16-.42-.36-1.05-.41-2.22-.06-1.27-.07-1.65-.07-4.85s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.22.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.05-.36 2.22-.41 1.27-.06 1.65-.07 4.85-.07ZM12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.9 5.9 0 0 0-2.12 1.38A5.9 5.9 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.8.72 1.47 1.38 2.12.66.66 1.33 1.07 2.12 1.38.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.9 5.9 0 0 0 2.12-1.38 5.9 5.9 0 0 0 1.38-2.12c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.9 5.9 0 0 0-1.38-2.12A5.9 5.9 0 0 0 19.86.63C19.1.33 18.22.13 16.95.07 15.67.01 15.26 0 12 0Zm0 5.84a6.16 6.16 0 1 0 0 12.32 6.16 6.16 0 0 0 0-12.32ZM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm7.84-10.4a1.44 1.44 0 1 1-2.88 0 1.44 1.44 0 0 1 2.88 0Z" />
        </svg>
      );
    case "facebook":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" />
        </svg>
      );
    case "telegram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 0C5.37 0 0 5.37 0 12s5.37 12 12 12 12-5.37 12-12S18.63 0 12 0Zm5.89 8.15-1.97 9.28c-.15.66-.54.82-1.09.51l-3-2.21-1.45 1.39c-.16.16-.3.3-.61.3l.22-3.05 5.56-5.02c.24-.21-.05-.33-.37-.12l-6.87 4.33-2.96-.92c-.64-.2-.65-.64.13-.95l11.57-4.46c.54-.19 1.01.13.84.92Z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.7a6.34 6.34 0 0 0 10.86 4.43 6.29 6.29 0 0 0 1.82-4.44V8.69a8.27 8.27 0 0 0 4.77 1.52V6.79a4.85 4.85 0 0 1-1-.1Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
        </svg>
      );
    default:
      return <ExternalLink size={size} />;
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
  const ssrData = !previewConfig ? readSsrBootstrap() : null;
  const [config, setConfig] = useState<LandingConfig | null>(previewConfig ?? ssrData?.landingConfig ?? null);
  const [seoMeta, setSeoMeta] = useState<PublicSeoMetaPayload | null>(ssrData?.seoMeta ?? null);
  const [publicPages, setPublicPages] = useState<PublicSitePageSummary[]>(ssrData?.publicPages ?? []);
  const [activePage, setActivePage] = useState<PublicSitePageRecord | null>(ssrData?.activePage ?? null);
  const [pageLoading, setPageLoading] = useState(false);
  const [isNotFound, setIsNotFound] = useState<boolean>(Boolean(ssrData?.isNotFound));
  const [maintenance, setMaintenance] = useState<PublicMaintenancePayload | null>(null);
  const [loading, setLoading] = useState(!previewConfig && !ssrData);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [preloaderState, setPreloaderState] = useState<"visible" | "hiding" | "gone">(
    previewConfig || ssrData || normalizeClientPath(initialPath ?? window.location.pathname) === "/contact"
      ? "gone"
      : "visible"
  );
  const [cookieConsent, setCookieConsent] = useState<"accepted" | "declined" | "pending">(() => {
    try {
      const saved = window.localStorage.getItem("jeebli_cookie_consent");
      if (saved === "accepted" || saved === "declined") return saved;
    } catch {
      // ignore storage errors
    }
    return "pending";
  });
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [route, setRoute] = useState<string>(
    normalizeClientPath(initialPath ?? ssrData?.routePath ?? window.location.pathname)
  );
  const [activeNavHref, setActiveNavHref] = useState<string>(
    normalizeClientPath(window.location.pathname) === "/" ? "#hero" : normalizeClientPath(window.location.pathname)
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
      setPreloaderState("gone");
      return;
    }
    let cancelled = false;
    setLoadError(null);
    const isInitialContact = normalizeClientPath(initialPath ?? window.location.pathname) === "/contact";
    const minTimer = ssrData || isInitialContact ? Promise.resolve() : new Promise<void>((res) => window.setTimeout(res, 550));
    const req = fetch("/api/v1/support/public/landing/", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("HTTP_" + r.status);
        return r.json();
      })
      .then((json) => {
        if (cancelled) return;
        if (json?.data?.config) setConfig(json.data.config as LandingConfig);
        if (json?.data?.maintenance) setMaintenance(json.data.maintenance as PublicMaintenancePayload);
        if (Array.isArray(json?.data?.public_pages)) setPublicPages(json.data.public_pages as PublicSitePageSummary[]);
        if (json?.data?.seo_meta) setSeoMeta(json.data.seo_meta as PublicSeoMetaPayload);
      })
      .catch(() => {
        if (!cancelled && !ssrData) {
          setLoadError("تعذر تحميل بيانات المنصة من الخادم حالياً. يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً.");
        }
      });

    Promise.all([req, minTimer]).finally(() => {
      if (cancelled) return;
      setLoading(false);
      if (!ssrData && !isInitialContact) {
        setPreloaderState("hiding");
        window.setTimeout(() => {
          if (!cancelled) setPreloaderState("gone");
        }, 420);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [previewConfig, reloadNonce]);

  // Fetch dynamic page content whenever route changes to a custom/legal slug
  useEffect(() => {
    if (previewConfig) return;
    if (route === "/" || route === "/contact") {
      setActivePage(null);
      setIsNotFound(false);
      return;
    }
    const slug = route.replace(/^\/+/, "").toLowerCase();
    if (activePage && activePage.slug === slug && !isNotFound) return;
    let cancelled = false;
    setPageLoading(true);
    fetch(`/api/v1/support/public/pages/${encodeURIComponent(slug)}/`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (r.ok && json?.data?.found && json?.data?.page) {
          setActivePage(json.data.page as PublicSitePageRecord);
          setIsNotFound(false);
        } else {
          setActivePage(null);
          setIsNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActivePage(null);
          setIsNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [route, previewConfig]);

  // Load optional GA4 / GTM / Meta Pixel strictly after cookie consent (or if consent not required)
  useEffect(() => {
    if (previewConfig || !seoMeta?.tracking) return;
    const trk = seoMeta.tracking;
    const hasAnyTracker = Boolean(trk.ga4_id || trk.gtm_id || trk.meta_pixel_id);
    if (!hasAnyTracker) return;
    const canLoad = !trk.require_cookie_consent || cookieConsent === "accepted";
    if (!canLoad) return;

    if (trk.ga4_id && !document.getElementById("jeebli-ga4-script")) {
      const sc = document.createElement("script");
      sc.id = "jeebli-ga4-script";
      sc.async = true;
      sc.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(trk.ga4_id)}`;
      document.head.appendChild(sc);
    }
    if (trk.gtm_id && !document.getElementById("jeebli-gtm-script")) {
      const sc = document.createElement("script");
      sc.id = "jeebli-gtm-script";
      sc.async = true;
      sc.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(trk.gtm_id)}`;
      document.head.appendChild(sc);
    }
  }, [seoMeta, cookieConsent, previewConfig]);

  useEffect(() => {
    function onScroll() {
      setShowScrollTop(window.scrollY > 320);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    function onPop() {
      const next = normalizeClientPath(window.location.pathname);
      setRoute(next);
      setActiveNavHref(next === "/" ? "#hero" : next);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Leak-proof scroll lock management for mobile drawer & modal (NEVER leaves body stuck with overflow:hidden)
  useEffect(() => {
    const shouldLock = mobileNavOpen || modalOpen;
    document.body.style.overflow = shouldLock ? "hidden" : "";
    document.documentElement.style.overflow = shouldLock ? "hidden" : "";
    if (!mobileNavOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileNavOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileNavOpen, modalOpen]);

  // Always guarantee natural page scrolling after any route change
  useEffect(() => {
    setMobileNavOpen(false);
    document.body.style.overflow = "";
    document.documentElement.style.overflow = "";
  }, [route]);

  // SEO Meta Tags, Canonical, OpenGraph, Twitter Card sync on SPA navigation
  useEffect(() => {
    if (!config || previewConfig) return;
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    const canonicalBase = (seoMeta?.site_url || config.seo.canonical_url || window.location.origin).replace(/\/$/, "");

    let pageTitle = seoMeta?.home_seo?.title || config.seo.title || `${config.brand.name_ar} | ${config.brand.name_en}`;
    let pageDesc = seoMeta?.home_seo?.description || config.seo.description;
    let pageCanon = `${canonicalBase}/`;
    let pageOgImg = seoMeta?.home_seo?.og_image_url || seoMeta?.default_og_image_url || config.brand.og_image_url || "/jeebli-og-1200x630.png";
    let robotsContent = `${seoMeta?.home_seo?.index === false ? "noindex" : "index"}, ${seoMeta?.home_seo?.follow === false ? "nofollow" : "follow"}`;

    if (isNotFound) {
      pageTitle = `الصفحة غير موجودة (404) | ${config.brand.name_ar} ${config.brand.name_en}`;
      pageDesc = "الصفحة المطلوبة غير موجودة على منصة جيبلي.";
      pageCanon = `${canonicalBase}${route}`;
      robotsContent = "noindex, nofollow";
    } else if (route === "/contact") {
      pageTitle = seoMeta?.contact_seo?.title || `${config.contact.title || "تواصل معنا"} | ${config.brand.name_ar} ${config.brand.name_en}`;
      pageDesc = seoMeta?.contact_seo?.description || config.contact.subtitle || pageDesc;
      pageCanon = seoMeta?.contact_seo?.canonical || `${canonicalBase}/contact`;
      pageOgImg = seoMeta?.contact_seo?.og_image_url || pageOgImg;
      robotsContent = `${seoMeta?.contact_seo?.index === false ? "noindex" : "index"}, ${seoMeta?.contact_seo?.follow === false ? "nofollow" : "follow"}`;
    } else if (activePage) {
      pageTitle = activePage.seo.title || `${activePage.name} | ${config.brand.name_ar} ${config.brand.name_en}`;
      pageDesc = activePage.seo.description || activePage.subtitle || pageDesc;
      pageCanon = activePage.seo.canonical || `${canonicalBase}/${activePage.slug}`;
      pageOgImg = activePage.seo.og_image_url || activePage.cover_image_url || pageOgImg;
      robotsContent = `${activePage.seo.index ? "index" : "noindex"}, ${activePage.seo.follow ? "follow" : "nofollow"}`;
    }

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

    const ogImg = pageOgImg.startsWith("http")
      ? pageOgImg
      : `${canonicalBase}${pageOgImg.startsWith("/") ? pageOgImg : `/${pageOgImg}`}`;

    setMeta("name", "description", pageDesc);
    setMeta("name", "robots", robotsContent);
    setMeta("property", "og:type", activePage ? "article" : "website");
    setMeta("property", "og:locale", "ar_IQ");
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:description", pageDesc);
    setMeta("property", "og:url", pageCanon);
    setMeta("property", "og:image", ogImg);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", pageTitle);
    setMeta("name", "twitter:description", pageDesc);
    setMeta("name", "twitter:image", ogImg);

    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement("link");
      canonicalEl.rel = "canonical";
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = pageCanon;
  }, [config, seoMeta, route, activePage, isNotFound, previewConfig]);

  function navigateTo(href: string, openInNewTab = false) {
    setMobileNavOpen(false);
    document.body.style.overflow = "";
    document.documentElement.style.overflow = "";
    if (!href) return;
    if (openInNewTab || href.startsWith("http://") || href.startsWith("https://")) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (href === "/" || href.startsWith("#")) {
      setActiveNavHref(href === "/" ? "#hero" : href);
      if (route !== "/") {
        if (!previewConfig) window.history.pushState({}, "", "/");
        setRoute("/");
      }
      const targetId = href.startsWith("#") ? href.slice(1) : "hero";
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
        else window.scrollTo({ top: 0, behavior: "auto" });
      }, 45);
      return;
    }
    const cleanPath = normalizeClientPath(href);
    setActiveNavHref(cleanPath);
    if (!previewConfig) window.history.pushState({}, "", cleanPath);
    setRoute(cleanPath);
    window.scrollTo({ top: 0, behavior: "auto" });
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

  if (!config && loadError) {
    return (
      <div className="jb-site" dir="rtl">
        <header className="jb-nav">
          <div className="jb-container jb-nav-inner">
            <a href="/" className="jb-brand-link" aria-label="جيبلي | JEEBLI">
              <img src="/jeebli-logo.png" alt="جيبلي | JEEBLI" className="jb-brand-logo-img" />
            </a>
          </div>
        </header>
        <main className="jb-section jb-section-tint">
          <div className="jb-container">
            <div className="jb-notfound-card">
              <div className="jb-eyebrow-pill">تنبيه اتصال</div>
              <h1 style={{ margin: "0 0 10px", fontSize: "26px", fontWeight: 900, color: "#0A2351" }}>
                تعذر تحميل الصفحة مؤقتاً
              </h1>
              <p style={{ margin: "0 auto 22px", maxWidth: "460px", color: "#475569", lineHeight: 1.8 }}>
                {loadError}
              </p>
              <button
                type="button"
                className="jb-nav-cta"
                onClick={() => {
                  setLoading(true);
                  setLoadError(null);
                  setReloadNonce((n) => n + 1);
                }}
              >
                إعادة المحاولة
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (loading || !config) {
    if (route === "/contact") {
      return (
        <div className="jb-site" dir="rtl">
          <header className="jb-nav">
            <div className="jb-container jb-nav-inner">
              <a href="/" className="jb-brand-link" aria-label="جيبلي | JEEBLI">
                <img src="/jeebli-logo.png" alt="جيبلي | JEEBLI" className="jb-brand-logo-img" />
              </a>
              <div className="jb-nav-actions">
                <span className="jb-nav-cta" style={{ pointerEvents: "none" }}>
                  تحميل التطبيقات
                </span>
              </div>
            </div>
          </header>
          <main className="jb-section jb-section-tint jb-contact-section">
            <div className="jb-container">
              <div className="jb-section-head">
                <span className="jb-eyebrow-pill">نحن هنا لخدمتك</span>
                <h1>تواصل معنا</h1>
                <p>جارٍ تحميل صفحة التواصل...</p>
              </div>
              <div className="jb-contact-grid">
                <div className="jb-contact-panel">
                  <div className="jb-skeleton-block" style={{ height: "24px", width: "55%", marginBottom: "16px" }} />
                  <div className="jb-skeleton-block" style={{ height: "54px", marginBottom: "12px" }} />
                  <div className="jb-skeleton-block" style={{ height: "54px", marginBottom: "12px" }} />
                  <div className="jb-skeleton-block" style={{ height: "42px", width: "70%" }} />
                </div>
                <div className="jb-contact-panel">
                  <div className="jb-skeleton-block" style={{ height: "24px", width: "45%", marginBottom: "16px" }} />
                  <div className="jb-skeleton-block" style={{ height: "48px", marginBottom: "12px" }} />
                  <div className="jb-skeleton-block" style={{ height: "48px", marginBottom: "12px" }} />
                  <div className="jb-skeleton-block" style={{ height: "110px", marginBottom: "14px" }} />
                  <div className="jb-skeleton-block" style={{ height: "48px", borderRadius: "999px" }} />
                </div>
              </div>
            </div>
          </main>
        </div>
      );
    }
    return (
      <div className="jb-preloader" dir="rtl" aria-label="جارٍ تحميل منصة جيبلي">
        <div className="jb-preloader-ring">
          <img src="/jeebli-logo.png" alt="جيبلي | JEEBLI" />
        </div>
        <div style={{ marginTop: "18px", color: "#FFC700", fontSize: "22px", fontWeight: 900 }}>
          جيبلي | JEEBLI
        </div>
        <div style={{ marginTop: "4px", color: "rgba(255,255,255,0.82)", fontSize: "14px", fontWeight: 700 }}>
          طلبك يوصل بسرعة وأمان...
        </div>
        <div className="jb-preloader-bar">
          <span />
        </div>
      </div>
    );
  }

  const primary = config.brand.primary_color || "#0A2351";
  const secondary = config.brand.secondary_color || "#061635";
  const accent = config.brand.accent_color || "#FFC700";
  const vis = config.sections_visibility || {};
  const navLinks = (config.navbar.links || []).filter((l) => l.enabled !== false);
  const desktopNavLinks = navLinks.filter((l) => l.show_desktop !== false);
  const mobileNavLinks = navLinks.filter((l) => l.show_mobile !== false);
  const cVis = config.contact.visibility || {};
  const whatsappRaw = cVis.whatsapp === false ? "" : (config.contact.whatsapp || config.social_links?.whatsapp || "").trim();
  const whatsappHref = toWhatsAppUrl(whatsappRaw, config.contact.whatsapp_url, config.contact.whatsapp_message);
  const phoneVisible = cVis.phone !== false && Boolean((config.contact.phone || "").trim());
  const emailVisible = cVis.email !== false && Boolean((config.contact.email || "").trim());
  const addressVisible = cVis.address !== false && Boolean((config.contact.address || "").trim());
  const hoursVisible = cVis.working_hours !== false && Boolean((config.contact.working_hours || "").trim());
  const mapVisible = cVis.map_url !== false && Boolean((config.contact.map_url || "").trim());
  const showDesktopWhatsapp = Boolean(config.navbar.show_whatsapp_desktop !== false && whatsappHref);
  const showDesktopPhone = Boolean(
    !showDesktopWhatsapp && config.navbar.show_phone_desktop !== false && phoneVisible
  );

  const floatingWaHref =
    config.floating_whatsapp?.enabled && (config.floating_whatsapp.number || "").trim()
      ? toWhatsAppUrl(config.floating_whatsapp.number, "", config.floating_whatsapp.message)
      : "";

  const socialItems =
    cVis.social_links === false
      ? []
      : ([
          whatsappHref ? { key: "whatsapp", cls: "wa", label: "واتساب", href: whatsappHref } : null,
          config.social_links?.instagram?.trim()
            ? { key: "instagram", cls: "ig", label: "إنستغرام", href: config.social_links.instagram.trim() }
            : null,
          config.social_links?.facebook?.trim()
            ? { key: "facebook", cls: "fb", label: "فيسبوك", href: config.social_links.facebook.trim() }
            : null,
          config.social_links?.telegram?.trim()
            ? { key: "telegram", cls: "tg", label: "تيليغرام", href: config.social_links.telegram.trim() }
            : null,
          config.social_links?.tiktok?.trim()
            ? { key: "tiktok", cls: "tt", label: "تيك توك", href: config.social_links.tiktok.trim() }
            : null,
          config.social_links?.youtube?.trim()
            ? { key: "youtube", cls: "yt", label: "يوتيوب", href: config.social_links.youtube.trim() }
            : null,
        ].filter(Boolean) as Array<{ key: string; cls: string; label: string; href: string }>);

  const footerCustomLinks = (config.footer.custom_links || []).filter((cl) => {
    if (!cl || cl.enabled === false || !cl.href?.trim() || !cl.label?.trim()) return false;
    if (!previewConfig && cl.page_slug && cl.page_slug !== "contact" && publicPages.length > 0) {
      return publicPages.some((p) => p.slug === cl.page_slug);
    }
    return true;
  });
  const privacyHref =
    config.footer.privacy_url && config.footer.privacy_url !== "/contact"
      ? config.footer.privacy_url
      : "/privacy-policy";
  const termsHref =
    config.footer.terms_url && config.footer.terms_url !== "/contact"
      ? config.footer.terms_url
      : "/terms";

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
              {/* Sweeping golden diagonal ribbon — gracefully placed BELOW hero copy so text stays 100% readable */}
              <path
                d="M -40 345 Q 290 565 760 545 T 1490 420 L 1490 468 Q 1080 605 720 580 T -40 412 Z"
                fill={accent}
                fillOpacity="0.9"
              />
              {/* Sweeping navy ribbon underneath */}
              <path
                d="M -40 405 Q 340 600 800 582 T 1490 468 L 1490 496 Q 1080 622 740 602 T -40 442 Z"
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
                    <div key={idx} className={`jb-faq-item ${isOpen ? "open" : ""}`}>
                      <button
                        type="button"
                        className="jb-faq-btn"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      >
                        <span className="jb-faq-q-wrap">
                          <span className="jb-faq-num">{String(idx + 1).padStart(2, "0")}</span>
                          <span>{faq.question}</span>
                        </span>
                        <span className="jb-faq-chev" aria-hidden="true">
                          <ChevronDown size={18} />
                        </span>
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
    phoneVisible || whatsappHref || emailVisible || addressVisible || hoursVisible
  );

  return (
    <div className="jb-site">
      {/* Branded Smooth Preloader Overlay */}
      {preloaderState !== "gone" && (
        <div
          className={`jb-preloader ${preloaderState === "hiding" ? "hiding" : ""}`}
          dir="rtl"
          aria-hidden={preloaderState === "hiding"}
        >
          <div className="jb-preloader-ring">
            <img src={config.brand.logo_url || "/jeebli-logo.png"} alt={config.brand.name_ar} />
          </div>
          <div style={{ marginTop: "18px", color: accent, fontSize: "22px", fontWeight: 900 }}>
            {config.brand.name_ar} | {config.brand.name_en}
          </div>
          <div style={{ marginTop: "4px", color: "rgba(255,255,255,0.82)", fontSize: "14px", fontWeight: 700 }}>
            {config.brand.tagline_ar}
          </div>
          <div className="jb-preloader-bar">
            <span />
          </div>
        </div>
      )}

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
            {desktopNavLinks.map((lnk, idx) => (
              <a
                key={idx}
                href={lnk.href}
                target={lnk.open_in_new_tab ? "_blank" : undefined}
                rel={lnk.open_in_new_tab ? "noopener noreferrer" : undefined}
                className={activeNavHref === lnk.href ? "active" : ""}
                onClick={(e) => {
                  if (lnk.open_in_new_tab) return;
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

            {/* Desktop ONLY WhatsApp Chat Button beside Download CTA (hidden on mobile via CSS) */}
            {showDesktopWhatsapp && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="jb-nav-wa-desktop"
                aria-label={`دردشة واتساب ${whatsappRaw}`}
              >
                <div>
                  <div className="jb-nav-phone-label">{config.navbar.whatsapp_label || "واتساب"}</div>
                  <div className="jb-nav-phone-val" dir="ltr">
                    {whatsappRaw}
                  </div>
                </div>
                <span className="jb-nav-wa-icon">
                  <WhatsAppSvg size={16} />
                </span>
              </a>
            )}

            {/* Desktop ONLY customer service phone fallback */}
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
              {mobileNavLinks.map((lnk, idx) => {
                const isActive = activeNavHref === lnk.href;
                return (
                  <a
                    key={idx}
                    href={lnk.href}
                    target={lnk.open_in_new_tab ? "_blank" : undefined}
                    rel={lnk.open_in_new_tab ? "noopener noreferrer" : undefined}
                    className={`jb-drawer-link ${isActive ? "active" : ""}`}
                    onClick={(e) => {
                      if (lnk.open_in_new_tab) return;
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

            <div style={{ paddingTop: "16px", borderTop: "1px solid #eef2f7", display: "flex", flexDirection: "column", gap: "10px" }}>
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
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "9px",
                    width: "100%",
                    padding: "11px 16px",
                    borderRadius: "999px",
                    background: "#25D366",
                    color: "#FFFFFF",
                    fontWeight: 900,
                    fontSize: "14px",
                    textDecoration: "none",
                  }}
                >
                  <WhatsAppSvg size={17} />
                  <span>{config.navbar.whatsapp_label || "واتساب"}:</span>
                  <span dir="ltr">{whatsappRaw}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MAIN CONTENT ==================== */}
      <main>
        {route === "/contact" ? (
          <section className="jb-section jb-section-tint jb-contact-section" style={{ paddingTop: "32px" }}>
            <div className="jb-container">
              <nav className="jb-breadcrumb" aria-label="مسار التنقل">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo("/");
                  }}
                >
                  الرئيسية
                </a>
                <span>/</span>
                <span>{config.contact.title || "تواصل معنا"}</span>
              </nav>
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
                      {phoneVisible && (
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
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="jb-about-point"
                          style={{ textDecoration: "none" }}
                        >
                          <span style={{ color: "#25D366", display: "inline-flex" }}>
                            <WhatsAppSvg size={18} />
                          </span>
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>واتساب (اضغط للمحادثة)</div>
                            <span dir="ltr" style={{ color: primary, fontWeight: 800 }}>
                              {whatsappRaw}
                            </span>
                          </div>
                        </a>
                      )}
                      {emailVisible && (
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
                      {addressVisible && (
                        <div className="jb-about-point">
                          <MapPin size={18} color={primary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>العنوان</div>
                            <div>{config.contact.address}</div>
                          </div>
                        </div>
                      )}
                      {hoursVisible && (
                        <div className="jb-about-point">
                          <Clock size={18} color={primary} />
                          <div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>ساعات العمل</div>
                            <div>{config.contact.working_hours}</div>
                          </div>
                        </div>
                      )}
                      {mapVisible && (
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

                  {(config.contact.extra_page_links || []).filter((l) => l.enabled !== false && l.href && l.label).length > 0 && (
                    <div style={{ marginTop: "18px", paddingTop: "14px", borderTop: "1px solid #edf2f7", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ fontSize: "13.5px", fontWeight: 900, color: primary }}>روابط وصفحات مهمة</div>
                      {(config.contact.extra_page_links || [])
                        .filter((l) => l.enabled !== false && l.href && l.label)
                        .map((el, i) => (
                          <a
                            key={el.id || i}
                            href={el.href}
                            onClick={(e) => {
                              if (el.open_in_new_tab) return;
                              e.preventDefault();
                              navigateTo(el.href, el.open_in_new_tab);
                            }}
                            style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: primary, fontWeight: 800, fontSize: "13.5px", textDecoration: "none" }}
                          >
                            <ChevronLeft size={15} color={accent} />
                            <span>{el.label}</span>
                          </a>
                        ))}
                    </div>
                  )}

                  {socialItems.length > 0 && (
                    <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid #edf2f7" }}>
                      <div style={{ fontSize: "13.5px", fontWeight: 900, color: primary, marginBottom: "10px" }}>
                        تابعنا وتواصل معنا عبر منصات التواصل
                      </div>
                      <div className="jb-social-row">
                        {socialItems.map((s) => (
                          <a
                            key={s.key}
                            href={s.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`jb-social-btn ${s.cls}`}
                            aria-label={s.label}
                            title={s.label}
                          >
                            <SocialSvg kind={s.key} size={18} />
                          </a>
                        ))}
                      </div>
                    </div>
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
        ) : route !== "/" ? (
          <section className="jb-section jb-section-tint" style={{ paddingTop: "36px" }}>
            <div className="jb-container">
              {pageLoading ? (
                <div className="jb-page-shell" style={{ textAlign: "center", padding: "54px 24px", color: "#64748b", fontWeight: 700 }}>
                  جارٍ تحميل الصفحة...
                </div>
              ) : isNotFound || !activePage ? (
                <div className="jb-notfound-card">
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "6px 18px",
                      borderRadius: "999px",
                      background: "#FFF7D6",
                      border: "1px solid #fde047",
                      color: primary,
                      fontWeight: 900,
                      fontSize: "14px",
                      marginBottom: "14px",
                    }}
                  >
                    خطأ 404 — الصفحة غير موجودة
                  </div>
                  <h1 style={{ margin: "0 0 12px", fontSize: "clamp(26px, 4vw, 36px)", fontWeight: 900, color: primary }}>
                    عذراً، لم نجد الصفحة المطلوبة
                  </h1>
                  <p style={{ margin: "0 auto 26px", maxWidth: "480px", color: "#475569", fontSize: "15.5px", lineHeight: 1.8 }}>
                    قد يكون الرابط غير صحيح أو تم نقل الصفحة إلى عنوان آخر. يمكنك العودة إلى الصفحة الرئيسية أو التواصل مع فريق جيبلي.
                  </p>
                  <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
                    <a
                      href="/"
                      className="jb-nav-cta"
                      style={{ background: accent, color: primary, textDecoration: "none", padding: "12px 24px" }}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo("/");
                      }}
                    >
                      العودة إلى الرئيسية
                    </a>
                    <a
                      href="/contact"
                      className="jb-nav-cta"
                      style={{ background: primary, color: "#FFFFFF", textDecoration: "none", padding: "12px 24px", boxShadow: "none" }}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo("/contact");
                      }}
                    >
                      تواصل معنا
                    </a>
                  </div>
                </div>
              ) : (
                <article className="jb-page-shell">
                  <nav className="jb-breadcrumb" aria-label="مسار التنقل">
                    <a
                      href="/"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo("/");
                      }}
                    >
                      الرئيسية
                    </a>
                    <span>/</span>
                    <span>{activePage.name}</span>
                  </nav>

                  <h1 style={{ margin: "0 0 10px", fontSize: "clamp(26px, 3.6vw, 38px)", fontWeight: 900, color: primary, lineHeight: 1.25 }}>
                    {activePage.h1_title}
                  </h1>

                  {activePage.subtitle && (
                    <p style={{ margin: "0 0 14px", fontSize: "16px", color: "#475569", lineHeight: 1.85, fontWeight: 600 }}>
                      {activePage.subtitle}
                    </p>
                  )}

                  {activePage.last_updated_label && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "5px 12px",
                        borderRadius: "999px",
                        background: "#f1f5f9",
                        color: "#475569",
                        fontSize: "12.5px",
                        fontWeight: 700,
                        marginBottom: "18px",
                      }}
                    >
                      <Clock size={14} />
                      <span>آخر تحديث: {activePage.last_updated_label}</span>
                    </div>
                  )}

                  {activePage.cover_image_url && (
                    <img
                      src={activePage.cover_image_url}
                      alt={activePage.cover_image_alt || activePage.h1_title}
                      loading="lazy"
                      style={{
                        width: "100%",
                        maxHeight: "400px",
                        objectFit: "cover",
                        borderRadius: "18px",
                        marginBottom: "22px",
                        display: "block",
                      }}
                    />
                  )}

                  <div
                    className="jb-page-prose"
                    dangerouslySetInnerHTML={{ __html: activePage.body_html }}
                  />

                  <div
                    style={{
                      marginTop: "28px",
                      paddingTop: "18px",
                      borderTop: "1px solid #edf2f7",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <a
                      href="/"
                      style={{ color: primary, fontWeight: 800, textDecoration: "none", fontSize: "14px" }}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo("/");
                      }}
                    >
                      ← العودة إلى الصفحة الرئيسية
                    </a>
                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                      <a
                        href="/contact"
                        className="jb-dl-btn jb-dl-btn-outline"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateTo("/contact");
                        }}
                      >
                        تواصل معنا
                      </a>
                      <button
                        type="button"
                        className="jb-nav-cta"
                        style={{ background: accent, color: primary }}
                        onClick={() => setModalOpen(true)}
                      >
                        <span>{config.navbar.download_button_label || "تحميل التطبيقات"}</span>
                      </button>
                    </div>
                  </div>
                </article>
              )}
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

      {/* ==================== LUXURY DEEP NAVY & GOLD FOOTER ==================== */}
      <footer className="jb-footer" style={{ background: `linear-gradient(155deg, ${secondary} 0%, ${primary} 60%, #0E2E66 100%)` }}>
        <div className="jb-container">
          <div className="jb-footer-grid">
            {/* Brand Identity + Logo + Tagline + Social Media Buttons Underneath */}
            <div className="jb-footer-brand-card">
              <div className="jb-footer-logo-badge">
                <img
                  src={config.brand.logo_url || "/jeebli-logo.png"}
                  alt={config.brand.name_ar}
                  loading="lazy"
                  style={{ height: "46px", width: "auto", objectFit: "contain", display: "block" }}
                />
              </div>
              <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.8, color: "#FFFFFF", fontWeight: 800 }}>
                {config.footer.description || config.brand.tagline_ar}
              </p>
              {socialItems.length > 0 && (
                <div className="jb-social-row" aria-label="حسابات التواصل الاجتماعي">
                  {socialItems.map((s) => (
                    <a
                      key={s.key}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`jb-social-btn ${s.cls}`}
                      aria-label={s.label}
                      title={s.label}
                    >
                      <SocialSvg kind={s.key} size={18} />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Platform Links Column */}
            <div className="jb-footer-col-card">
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
                    <ChevronLeft size={15} color={accent} />
                    <span>{lnk.label}</span>
                  </a>
                ))}
                <a
                  href="#download"
                  onClick={(e) => {
                    e.preventDefault();
                    setModalOpen(true);
                  }}
                >
                  <ChevronLeft size={15} color={accent} />
                  <span>{config.navbar.download_button_label || "تحميل التطبيقات"}</span>
                </a>
              </div>
            </div>

            {/* Contact & Policies Column */}
            <div className="jb-footer-col-card">
              <h4>التواصل والسياسات</h4>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="jb-footer-contact-pill"
                >
                  <span style={{ color: "#25D366", display: "inline-flex" }}>
                    <WhatsAppSvg size={17} />
                  </span>
                  <span dir="ltr">{whatsappRaw}</span>
                </a>
              )}
              {phoneVisible && (
                <a href={`tel:${config.contact.phone}`} className="jb-footer-contact-pill">
                  <Phone size={16} color={accent} />
                  <span dir="ltr">{config.contact.phone}</span>
                </a>
              )}
              {emailVisible && (
                <a href={`mailto:${config.contact.email}`} className="jb-footer-contact-pill">
                  <Mail size={16} color={accent} />
                  <span dir="ltr">{config.contact.email}</span>
                </a>
              )}
              {hoursVisible && (
                <div className="jb-footer-contact-pill" style={{ cursor: "default" }}>
                  <Clock size={16} color={accent} />
                  <span>{config.contact.working_hours}</span>
                </div>
              )}
              <div className="jb-footer-links" style={{ marginTop: "10px" }}>
                <a
                  href={privacyHref}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(privacyHref);
                  }}
                >
                  <ChevronLeft size={15} color={accent} />
                  <span>{config.footer.privacy_label || "سياسة الخصوصية"}</span>
                </a>
                <a
                  href={termsHref}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(termsHref);
                  }}
                >
                  <ChevronLeft size={15} color={accent} />
                  <span>{config.footer.terms_label || "الشروط والأحكام"}</span>
                </a>
                {footerCustomLinks.map((cl, idx) => (
                  <a
                    key={cl.id || idx}
                    href={cl.href}
                    target={cl.open_in_new_tab ? "_blank" : undefined}
                    rel={cl.open_in_new_tab ? "noopener noreferrer" : undefined}
                    onClick={(e) => {
                      if (cl.open_in_new_tab) return;
                      e.preventDefault();
                      navigateTo(cl.href, false);
                    }}
                  >
                    <ChevronLeft size={15} color={accent} />
                    <span>{cl.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="jb-footer-bottom">
            <span>{config.footer.copyright}</span>
            <span>جيبلي | JEEBLI — العراق</span>
          </div>
        </div>
      </footer>

      {/* Optional Floating WhatsApp Button (strictly when enabled + real number configured in Admin) */}
      {floatingWaHref && (
        <a
          href={floatingWaHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`jb-floating-wa ${
            config.floating_whatsapp?.position === "bottom-left" ? "pos-left" : "pos-right"
          }`}
          aria-label="تواصل عبر واتساب"
        >
          <WhatsAppSvg size={20} />
          <span>واتساب</span>
        </a>
      )}

      {/* Optional Cookie Consent Banner (ONLY shown if Admin enabled GA4/GTM/Meta Pixel with consent) */}
      {!previewConfig &&
        seoMeta?.tracking &&
        seoMeta.tracking.require_cookie_consent &&
        Boolean(seoMeta.tracking.ga4_id || seoMeta.tracking.gtm_id || seoMeta.tracking.meta_pixel_id) &&
        cookieConsent === "pending" && (
          <div className="jb-cookie-banner" role="dialog" aria-label="تفضيلات الكوكيز">
            <span>
              نستخدم ملفات تعريف الارتباط لتحسين أداء الموقع وقياس الزيارات فقط بعد موافقتك.
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="jb-nav-cta"
                style={{ background: accent, color: primary, padding: "7px 16px", fontSize: "13px" }}
                onClick={() => {
                  try {
                    window.localStorage.setItem("jeebli_cookie_consent", "accepted");
                  } catch {}
                  setCookieConsent("accepted");
                }}
              >
                موافق
              </button>
              <button
                type="button"
                style={{
                  background: "transparent",
                  color: "#ffffff",
                  border: "1px solid rgba(255,255,255,0.35)",
                  borderRadius: "999px",
                  padding: "7px 14px",
                  fontFamily: "inherit",
                  fontWeight: 700,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
                onClick={() => {
                  try {
                    window.localStorage.setItem("jeebli_cookie_consent", "declined");
                  } catch {}
                  setCookieConsent("declined");
                }}
              >
                رفض
              </button>
            </div>
          </div>
        )}

      {/* Floating Scroll-to-Top Button */}
      {showScrollTop && (
        <button
          type="button"
          className="jb-scroll-top"
          aria-label="العودة إلى الأعلى"
          title="العودة إلى الأعلى"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <ArrowUp size={21} strokeWidth={2.6} />
        </button>
      )}

      <DownloadAppsModal open={modalOpen} onClose={() => setModalOpen(false)} config={config} />
    </div>
  );
}
