import { KeyRound, Map, MessageSquare, ShoppingBag, Sparkles } from "lucide-react";

export interface OAuthAndOtpConfig {
  googleWebClientId: string;
  googleAndroidClientId: string;
  googleIosClientId: string;
  googleAndroidSha1: string;
  googleRedirectUri: string;
  facebookAppId: string;
  facebookClientToken: string;
  facebookAppSecret: string;
  facebookPermissions: string;
  whatsappProvider: "meta_cloud" | "twilio" | "ultramsg" | "wati";
  whatsappPhoneNumberId: string;
  whatsappAccessToken: string;
  whatsappTemplateName: string;
  whatsappOtpLength: 4 | 6;
  whatsappResendCooldownSec: number;
  whatsappMaxHourlyAttempts: number;
}

export interface OrderingUxConfig {
  defaultStoreSort: "nearest" | "top_rated" | "fastest";
  topRatedMinScore: number;
  showEstimatedPrepTime: boolean;
  showDistanceKm: boolean;
  enableFavorites: boolean;
  enableQuickReorder: boolean;
  allowOrderCancellation: boolean;
  cancelWindowMinutes: number;
  enablePostDeliveryRating: boolean;
  enableOrderTimeline: boolean;
  enableItemAddonsAndNotes: boolean;
  showStoreBusyBadge: boolean;
}

export interface IntegrationsConfig {
  apiBaseUrl: string;
  wsBaseUrl: string;
  apiTimeoutSec: number;
  geminiApiKey: string;
  geminiModel: "gemini-2.5-flash" | "gemini-2.0-flash" | "gemini-1.5-pro";
  geminiMaxTokens: number;
  mapTileProvider: "openstreetmap" | "carto_voyager" | "mapbox";
  osrmRoutingUrl: string;
  defaultMapLat: number;
  defaultMapLng: number;
  defaultMapZoom: number;
  zainCashEnv: "sandbox" | "production";
  zainCashMerchantId: string;
  zainCashMsisdn: string;
  zainCashSecretKey: string;
  firebaseProjectId: string;
  fcmSenderId: string;
  enableCrashlytics: boolean;
  enableAnalytics: boolean;
}

export const DEFAULT_OAUTH_OTP: OAuthAndOtpConfig = {
  googleWebClientId: "",
  googleAndroidClientId: "",
  googleIosClientId: "",
  googleAndroidSha1: "",
  googleRedirectUri: "https://api.jeebli.iq/api/v1/auth/google/callback",
  facebookAppId: "",
  facebookClientToken: "",
  facebookAppSecret: "",
  facebookPermissions: "email, public_profile",
  whatsappProvider: "meta_cloud",
  whatsappPhoneNumberId: "",
  whatsappAccessToken: "",
  whatsappTemplateName: "jeebli_otp_ar",
  whatsappOtpLength: 6,
  whatsappResendCooldownSec: 60,
  whatsappMaxHourlyAttempts: 5,
};

export const DEFAULT_ORDERING_UX: OrderingUxConfig = {
  defaultStoreSort: "nearest",
  topRatedMinScore: 4.5,
  showEstimatedPrepTime: true,
  showDistanceKm: true,
  enableFavorites: true,
  enableQuickReorder: true,
  allowOrderCancellation: true,
  cancelWindowMinutes: 5,
  enablePostDeliveryRating: true,
  enableOrderTimeline: true,
  enableItemAddonsAndNotes: true,
  showStoreBusyBadge: true,
};

export const DEFAULT_INTEGRATIONS: IntegrationsConfig = {
  apiBaseUrl: "https://api.jeebli.iq",
  wsBaseUrl: "wss://api.jeebli.iq/ws",
  apiTimeoutSec: 25,
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  geminiMaxTokens: 1024,
  mapTileProvider: "openstreetmap",
  osrmRoutingUrl: "https://router.project-osrm.org/route/v1/driving",
  defaultMapLat: 33.3152,
  defaultMapLng: 44.3661,
  defaultMapZoom: 15,
  zainCashEnv: "sandbox",
  zainCashMerchantId: "",
  zainCashMsisdn: "+9647800000000",
  zainCashSecretKey: "",
  firebaseProjectId: "jeebli-customer-app",
  fcmSenderId: "",
  enableCrashlytics: true,
  enableAnalytics: true,
};

interface SharedStyleProps {
  isAr: boolean;
  cardStyle: React.CSSProperties;
  inputStyle: React.CSSProperties;
  labelStyle: React.CSSProperties;
  renderToggleRow: (
    titleAr: string,
    titleEn: string,
    descAr: string,
    descEn: string,
    checked: boolean,
    onChange: (next: boolean) => void,
    badge?: string
  ) => JSX.Element;
}

function SecretInput({
  value,
  onChange,
  inputStyle,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  inputStyle: React.CSSProperties;
}) {
  const isMaskedFromServer = Boolean(value && value.startsWith("••••"));
  const last4 = isMaskedFromServer ? value.replace(/^•+/, "") : "";
  const isConfigured = isMaskedFromServer || Boolean(value && value.trim().length > 0);
  const displayVal = isMaskedFromServer ? "" : value;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11.5px" }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            padding: "2px 9px",
            borderRadius: "999px",
            fontWeight: 800,
            background: isConfigured ? "rgba(16, 185, 129, 0.14)" : "rgba(148, 163, 184, 0.18)",
            color: isConfigured ? "#059669" : "var(--text-secondary)",
            border: `1px solid ${isConfigured ? "rgba(16, 185, 129, 0.35)" : "var(--border-subtle)"}`,
          }}
        >
          {isMaskedFromServer
            ? `مضبوط${last4 ? ` (ينتهي بـ ${last4})` : ""}`
            : isConfigured
              ? "سيُحفظ عند النشر (كتابة فقط)"
              : "غير مضبوط"}
        </span>
      </div>
      <input
        type="password"
        dir="ltr"
        autoComplete="new-password"
        placeholder={
          isMaskedFromServer
            ? "أدخل قيمة جديدة للاستبدال فقط (السر الحالي محمي في الخادم)"
            : "أدخل المفتاح هنا (لا يُعرض بعد الحفظ)"
        }
        value={displayVal}
        onChange={(e) => onChange(e.target.value)}
        style={inputStyle}
      />
    </div>
  );
}

export function OAuthAndWhatsAppCards({
  isAr,
  oauth,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
}: Omit<SharedStyleProps, "renderToggleRow"> & {
  oauth: OAuthAndOtpConfig;
  onChange: (next: OAuthAndOtpConfig) => void;
}) {
  function set<K extends keyof OAuthAndOtpConfig>(key: K, val: OAuthAndOtpConfig[K]) {
    onChange({ ...oauth, [key]: val });
  }

  return (
    <>
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <KeyRound size={17} color="#FFC700" />
          <span>{isAr ? "إعدادات الدخول السريع عبر Google (GOOGLE)" : "Google OAuth Credentials"}</span>
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>Web Client ID</label>
            <input style={inputStyle} dir="ltr" placeholder="xxxx.apps.googleusercontent.com" value={oauth.googleWebClientId} onChange={(e) => set("googleWebClientId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Android Client ID</label>
            <input style={inputStyle} dir="ltr" placeholder="xxxx.apps.googleusercontent.com" value={oauth.googleAndroidClientId} onChange={(e) => set("googleAndroidClientId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>iOS Client ID</label>
            <input style={inputStyle} dir="ltr" placeholder="xxxx.apps.googleusercontent.com" value={oauth.googleIosClientId} onChange={(e) => set("googleIosClientId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Android SHA-1 Fingerprint</label>
            <input style={inputStyle} dir="ltr" placeholder="AA:BB:CC:..." value={oauth.googleAndroidSha1} onChange={(e) => set("googleAndroidSha1", e.target.value)} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <label style={labelStyle}>Redirect URI</label>
            <input style={inputStyle} dir="ltr" value={oauth.googleRedirectUri} onChange={(e) => set("googleRedirectUri", e.target.value)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <KeyRound size={17} color="#3B82F6" />
          <span>{isAr ? "إعدادات الدخول السريع عبر Facebook (FACEBOOK)" : "Facebook OAuth Credentials"}</span>
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>Facebook App ID</label>
            <input style={inputStyle} dir="ltr" placeholder="123456789012345" value={oauth.facebookAppId} onChange={(e) => set("facebookAppId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Client Token</label>
            <SecretInput inputStyle={inputStyle} placeholder="••••••••••••" value={oauth.facebookClientToken} onChange={(v) => set("facebookClientToken", v)} />
          </div>
          <div>
            <label style={labelStyle}>App Secret</label>
            <SecretInput inputStyle={inputStyle} placeholder="••••••••••••" value={oauth.facebookAppSecret} onChange={(v) => set("facebookAppSecret", v)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "الصلاحيات المطلوبة (Permissions)" : "OAuth Permissions"}</label>
            <input style={inputStyle} dir="ltr" value={oauth.facebookPermissions} onChange={(e) => set("facebookPermissions", e.target.value)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <MessageSquare size={17} color="#10B981" />
          <span>{isAr ? "إعدادات توثيق رقم الهاتف عبر WhatsApp OTP" : "WhatsApp OTP Verification Settings"}</span>
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "مزود خدمة واتساب" : "WhatsApp Provider"}</label>
            <select style={inputStyle} value={oauth.whatsappProvider} onChange={(e) => set("whatsappProvider", e.target.value as OAuthAndOtpConfig["whatsappProvider"])}>
              <option value="meta_cloud">Meta WhatsApp Cloud API (Official)</option>
              <option value="twilio">Twilio WhatsApp</option>
              <option value="ultramsg">UltraMsg</option>
              <option value="wati">WATI Business API</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "معرّف الرقم / Instance ID" : "Phone Number / Instance ID"}</label>
            <input style={inputStyle} dir="ltr" placeholder="1029384756..." value={oauth.whatsappPhoneNumberId} onChange={(e) => set("whatsappPhoneNumberId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "مفتاح الوصول (Access Token)" : "Access Token / API Key"}</label>
            <SecretInput inputStyle={inputStyle} placeholder="EAAG..." value={oauth.whatsappAccessToken} onChange={(v) => set("whatsappAccessToken", v)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "اسم قالب الرسالة المعتمد (Template)" : "Approved Template Name"}</label>
            <input style={inputStyle} dir="ltr" value={oauth.whatsappTemplateName} onChange={(e) => set("whatsappTemplateName", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "طول رمز التحقق (أرقام)" : "OTP Code Length"}</label>
            <select style={inputStyle} value={oauth.whatsappOtpLength} onChange={(e) => set("whatsappOtpLength", Number(e.target.value) as 4 | 6)}>
              <option value={4}>4 {isAr ? "أرقام" : "digits"}</option>
              <option value={6}>6 {isAr ? "أرقام" : "digits"}</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "مهلة إعادة الإرسال (ثانية)" : "Resend Cooldown (sec)"}</label>
            <input type="number" style={inputStyle} value={oauth.whatsappResendCooldownSec} onChange={(e) => set("whatsappResendCooldownSec", Number(e.target.value) || 60)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أقصى محاولات في الساعة" : "Max Hourly Attempts"}</label>
            <input type="number" style={inputStyle} value={oauth.whatsappMaxHourlyAttempts} onChange={(e) => set("whatsappMaxHourlyAttempts", Number(e.target.value) || 5)} />
          </div>
        </div>
      </div>
    </>
  );
}

export function OrderingUxSection({
  isAr,
  ordering,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: SharedStyleProps & {
  ordering: OrderingUxConfig;
  onChange: (next: OrderingUxConfig) => void;
}) {
  function set<K extends keyof OrderingUxConfig>(key: K, val: OrderingUxConfig[K]) {
    onChange({ ...ordering, [key]: val });
  }

  return (
    <div style={cardStyle}>
      <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
        <ShoppingBag size={17} color="#FFC700" />
        <span>{isAr ? "إعدادات المتاجر والقوائم وتجربة الطلب" : "Stores, Menus & Ordering Experience"}</span>
      </h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "13px", marginBottom: "16px" }}>
        <div>
          <label style={labelStyle}>{isAr ? "الترتيب الافتراضي للمتاجر" : "Default Store Sort"}</label>
          <select style={inputStyle} value={ordering.defaultStoreSort} onChange={(e) => set("defaultStoreSort", e.target.value as OrderingUxConfig["defaultStoreSort"])}>
            <option value="nearest">{isAr ? "الأقرب للعميل" : "Nearest First"}</option>
            <option value="top_rated">{isAr ? "الأعلى تقييماً" : "Top Rated"}</option>
            <option value="fastest">{isAr ? "الأسرع توصيلاً" : "Fastest Delivery"}</option>
          </select>
        </div>
        <div>
          <label style={labelStyle}>{isAr ? "الحد الأدنى لشارة (الأعلى تقييماً)" : "Top-Rated Badge Min Score"}</label>
          <input type="number" step={0.1} min={3} max={5} style={inputStyle} value={ordering.topRatedMinScore} onChange={(e) => set("topRatedMinScore", Number(e.target.value) || 4.5)} />
        </div>
        <div>
          <label style={labelStyle}>{isAr ? "مهلة إلغاء الطلب المجاني (دقيقة)" : "Free Cancellation Window (min)"}</label>
          <input type="number" min={0} max={30} style={inputStyle} value={ordering.cancelWindowMinutes} onChange={(e) => set("cancelWindowMinutes", Number(e.target.value) || 5)} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" }}>
        {renderToggleRow("إظهار وقت التحضير والتوصيل المتوقع", "Show Estimated Prep Time", "عرض المدة التقديرية على بطاقة كل مطعم", "Display ETA minutes on store cards", ordering.showEstimatedPrepTime, (v) => set("showEstimatedPrepTime", v))}
        {renderToggleRow("إظهار المسافة بالكيلومتر", "Show Distance (km)", "حساب وعرض المسافة من موقع العميل الحالي", "Show store distance from user address", ordering.showDistanceKm, (v) => set("showDistanceKm", v))}
        {renderToggleRow("تفعيل قائمة المفضلة (Favorites)", "Enable Favorites", "السماح بحفظ المطاعم والأصناف المفضلة", "Let customers bookmark favorite stores", ordering.enableFavorites, (v) => set("enableFavorites", v))}
        {renderToggleRow("تفعيل زر إعادة الطلب السريع", "Enable Quick Re-Order", "إعادة طلب أي طلب سابق بضغطة زر من طلباتي", "One-tap reorder from past orders", ordering.enableQuickReorder, (v) => set("enableQuickReorder", v))}
        {renderToggleRow("السماح بإلغاء الطلب قبل التجهيز", "Allow Order Cancellation", "تمكين العميل من إلغاء الطلب ضمن المهلة المحددة", "Allow cancelling before store starts preparing", ordering.allowOrderCancellation, (v) => set("allowOrderCancellation", v))}
        {renderToggleRow("نافذة تقييم المطعم والمندوب بعد التوصيل", "Post-Delivery Rating Prompt", "طلب تقييم التجربة فور اكتمال التوصيل", "Prompt customer to rate store & rider", ordering.enablePostDeliveryRating, (v) => set("enablePostDeliveryRating", v))}
        {renderToggleRow("إضافات وخيارات الوجبات والملاحظات", "Item Add-ons & Custom Notes", "دعم الأحجام والإضافات والملاحظات لكل وجبة", "Support meal options, add-ons & instructions", ordering.enableItemAddonsAndNotes, (v) => set("enableItemAddonsAndNotes", v))}
        {renderToggleRow("شارة (مزدحم / مغلق) للمتاجر", "Show Store Busy / Closed Badge", "تنبيه العميل فوراً عند ازدحام المطعم أو إغلاقه", "Show live store availability status", ordering.showStoreBusyBadge, (v) => set("showStoreBusyBadge", v))}
      </div>
    </div>
  );
}

export function IntegrationsSection({
  isAr,
  integrations,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: SharedStyleProps & {
  integrations: IntegrationsConfig;
  onChange: (next: IntegrationsConfig) => void;
}) {
  function set<K extends keyof IntegrationsConfig>(key: K, val: IntegrationsConfig[K]) {
    onChange({ ...integrations, [key]: val });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
          {isAr ? "خوادم الاتصال (Backend API & WebSocket)" : "Backend API & WebSocket Endpoints"}
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>API Base URL</label>
            <input style={inputStyle} dir="ltr" value={integrations.apiBaseUrl} onChange={(e) => set("apiBaseUrl", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>WebSocket URL</label>
            <input style={inputStyle} dir="ltr" value={integrations.wsBaseUrl} onChange={(e) => set("wsBaseUrl", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "مهلة الاتصال (ثانية)" : "Request Timeout (sec)"}</label>
            <input type="number" style={inputStyle} value={integrations.apiTimeoutSec} onChange={(e) => set("apiTimeoutSec", Number(e.target.value) || 25)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Sparkles size={17} color="#FFC700" />
          <span>{isAr ? "إعدادات Gemini AI لمساعد جيبلي الذكي" : "Gemini AI Configuration"}</span>
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>Gemini API Key</label>
            <SecretInput inputStyle={inputStyle} placeholder="AIzaSy..." value={integrations.geminiApiKey} onChange={(v) => set("geminiApiKey", v)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "نموذج الذكاء الاصطناعي" : "AI Model"}</label>
            <select style={inputStyle} value={integrations.geminiModel} onChange={(e) => set("geminiModel", e.target.value as IntegrationsConfig["geminiModel"])}>
              <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended)</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              <option value="gemini-1.5-pro">gemini-1.5-pro</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Max Output Tokens</label>
            <input type="number" style={inputStyle} value={integrations.geminiMaxTokens} onChange={(e) => set("geminiMaxTokens", Number(e.target.value) || 1024)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Map size={17} color="#06B6D4" />
          <span>{isAr ? "محرك الخرائط وتوجيه الشوارع (Maps & OSRM)" : "Maps & OSRM Street Routing"}</span>
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "مزود طبقة الخريطة" : "Map Tile Provider"}</label>
            <select style={inputStyle} value={integrations.mapTileProvider} onChange={(e) => set("mapTileProvider", e.target.value as IntegrationsConfig["mapTileProvider"])}>
              <option value="openstreetmap">OpenStreetMap (Free)</option>
              <option value="carto_voyager">Carto Voyager</option>
              <option value="mapbox">Mapbox Streets</option>
            </select>
          </div>
          <div style={{ gridColumn: "span 2" }}>
            <label style={labelStyle}>OSRM Routing Server URL</label>
            <input style={inputStyle} dir="ltr" value={integrations.osrmRoutingUrl} onChange={(e) => set("osrmRoutingUrl", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "خط العرض الافتراضي (Lat)" : "Default Lat"}</label>
            <input type="number" step="0.0001" style={inputStyle} value={integrations.defaultMapLat} onChange={(e) => set("defaultMapLat", Number(e.target.value) || 33.3152)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "خط الطول الافتراضي (Lng)" : "Default Lng"}</label>
            <input type="number" step="0.0001" style={inputStyle} value={integrations.defaultMapLng} onChange={(e) => set("defaultMapLng", Number(e.target.value) || 44.3661)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "مستوى التقريب الافتراضي (Zoom)" : "Default Zoom"}</label>
            <input type="number" min={10} max={19} style={inputStyle} value={integrations.defaultMapZoom} onChange={(e) => set("defaultMapZoom", Number(e.target.value) || 15)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
          {isAr ? "بوابة زين كاش العراق و Firebase" : "ZainCash Iraq Gateway & Firebase"}
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "13px", marginBottom: "14px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "بيئة زين كاش" : "ZainCash Environment"}</label>
            <select style={inputStyle} value={integrations.zainCashEnv} onChange={(e) => set("zainCashEnv", e.target.value as "sandbox" | "production")}>
              <option value="sandbox">Sandbox (تجريبي)</option>
              <option value="production">Production (فعلي)</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>ZainCash Merchant ID</label>
            <input style={inputStyle} dir="ltr" value={integrations.zainCashMerchantId} onChange={(e) => set("zainCashMerchantId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>ZainCash MSISDN</label>
            <input style={inputStyle} dir="ltr" value={integrations.zainCashMsisdn} onChange={(e) => set("zainCashMsisdn", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>ZainCash Secret Key</label>
            <SecretInput inputStyle={inputStyle} placeholder="••••••••••••" value={integrations.zainCashSecretKey} onChange={(v) => set("zainCashSecretKey", v)} />
          </div>
          <div>
            <label style={labelStyle}>Firebase Project ID</label>
            <input style={inputStyle} dir="ltr" value={integrations.firebaseProjectId} onChange={(e) => set("firebaseProjectId", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>FCM Sender ID</label>
            <input style={inputStyle} dir="ltr" value={integrations.fcmSenderId} onChange={(e) => set("fcmSenderId", e.target.value)} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" }}>
          {renderToggleRow("تفعيل تقارير الأعطال (Firebase Crashlytics)", "Enable Crashlytics", "رصد الأخطاء البرمجية تلقائياً في تطبيق العميل", "Automatic crash reporting", integrations.enableCrashlytics, (v) => set("enableCrashlytics", v))}
          {renderToggleRow("تفعيل تحليلات الاستخدام (Firebase Analytics)", "Enable Analytics", "قياس تفاعل العملاء مع الشاشات والعروض", "Track screen views & conversion events", integrations.enableAnalytics, (v) => set("enableAnalytics", v))}
        </div>
      </div>
    </div>
  );
}
