import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

const hostLower = window.location.hostname.toLowerCase();
const isPublicLandingHost =
  hostLower === "jeebli.duckdns.org" ||
  hostLower === "www.jeebli.duckdns.org" ||
  hostLower === "jeebli.iq" ||
  hostLower === "www.jeebli.iq";

const LandingSitePage = lazy(() =>
  import("./pages/LandingSitePage").then((m) => ({ default: m.LandingSitePage }))
);

const AdminApp = lazy(async () => {
  await import("./styles/theme.css");
  const mod = await import("./App");
  return { default: mod.App };
});

function PublicFastFallback() {
  const isContact = window.location.pathname.startsWith("/contact");
  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        background: "#f8fbff",
        color: "#0A2351",
        fontFamily: "'Cairo', system-ui, -apple-system, sans-serif",
      }}
    >
      <header
        style={{
          background: "#ffffff",
          borderBottom: "1px solid #eef2f7",
          padding: "12px 20px",
        }}
      >
        <div
          style={{
            maxWidth: "1220px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <img
            src="/jeebli-logo.png"
            alt="جيبلي | JEEBLI"
            style={{ height: "42px", width: "auto", objectFit: "contain", display: "block" }}
          />
          <span
            style={{
              background: "#FFC700",
              color: "#0A2351",
              fontWeight: 900,
              fontSize: "13px",
              padding: "8px 16px",
              borderRadius: "999px",
            }}
          >
            تحميل التطبيقات
          </span>
        </div>
      </header>
      <main style={{ maxWidth: "1100px", margin: "0 auto", padding: "36px 18px", textAlign: "center" }}>
        <div
          style={{
            display: "inline-block",
            background: "#FFF7D6",
            border: "1px solid #fde047",
            color: "#0A2351",
            fontWeight: 800,
            fontSize: "13px",
            padding: "4px 16px",
            borderRadius: "999px",
            marginBottom: "10px",
          }}
        >
          {isContact ? "نحن هنا لخدمتك" : "منصة توصيل عراقية"}
        </div>
        <h1 style={{ margin: "0 0 10px", fontSize: "28px", fontWeight: 900, color: "#0A2351" }}>
          {isContact ? "تواصل معنا" : "جيبلي... طلبك يوصل بسرعة وأمان"}
        </h1>
        <p style={{ margin: "0 0 24px", color: "#475569", fontWeight: 700, fontSize: "14.5px" }}>
          {isContact ? "جارٍ تحميل صفحة التواصل..." : "جارٍ تجهيز منصة جيبلي..."}
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "20px",
            textAlign: "right",
          }}
        >
          <div style={{ height: "220px", borderRadius: "20px", background: "#e9eff8" }} />
          <div style={{ height: "220px", borderRadius: "20px", background: "#e9eff8" }} />
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isPublicLandingHost ? (
      <Suspense fallback={<PublicFastFallback />}>
        <LandingSitePage />
      </Suspense>
    ) : (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    )}
  </StrictMode>
);
