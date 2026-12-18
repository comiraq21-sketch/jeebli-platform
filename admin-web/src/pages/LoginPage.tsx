import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Copy, Eye, EyeOff, Lock, LogIn, ShieldCheck, User } from "lucide-react";

import { api, ApiClientError, type AdminMfaSetupPayload } from "../api/client";
import type { AdminUser } from "../types/api";
import { JeebliLogo } from "../components/JeebliLogo";

interface LoginPageProps {
  onSuccess: (user: AdminUser) => void;
}

function formatSecretForDisplay(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showMfaInput, setShowMfaInput] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<AdminMfaSetupPayload | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError("يرجى إدخال رقم الهاتف أو البريد الإلكتروني وكلمة المرور.");
      return;
    }
    if (mfaSetup && totpCode.trim().length < 6) {
      setError("يرجى إدخال الرمز المكوّن من 6 أرقام من تطبيق المصادقة لتأكيد التفعيل.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.adminLogin(identifier.trim(), password, totpCode.trim(), remember);
      if ("mfa_setup_required" in res && res.mfa_setup_required) {
        setMfaSetup(res);
        setShowMfaInput(false);
        setTotpCode("");
        setError(null);
        return;
      }
      setMfaSetup(null);
      onSuccess(res.user);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "MFA_REQUIRED") {
          setShowMfaInput(true);
        }
        setError(err.message);
      } else {
        setError("تعذر الاتصال بالخادم، تأكد من تشغيل خدمة الخلفية.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCopySecret() {
    if (!mfaSetup?.totp_secret) return;
    try {
      await navigator.clipboard.writeText(mfaSetup.totp_secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2500);
    } catch {
      setError("تعذر النسخ التلقائي — يمكنك تحديد السر اليدوي ونسخه مباشرة.");
    }
  }

  function handleBackToCredentials() {
    setMfaSetup(null);
    setTotpCode("");
    setError(null);
    setCopiedSecret(false);
  }

  return (
    <div className="login-shell">
      {/* Soft clean ambient glow accents */}
      <svg
        className="login-bg-accent"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="topGoldGlow" cx="50%" cy="38%" r="48%">
            <stop offset="0%" stopColor="#FFC700" stopOpacity="0.16" />
            <stop offset="65%" stopColor="#1D4ED8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#060D1F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#topGoldGlow)" />
      </svg>

      {/* Centered compact login card */}
      <section className="login-card" aria-label="تسجيل دخول لوحة الإدارة">
        <div className="login-card-header">
          <JeebliLogo variant="light" size="md" />
          <div className="login-title-row">
            <h1>{mfaSetup ? "تفعيل المصادقة الثنائية (MFA)" : "لوحة تحكم الإدارة"}</h1>
          </div>
          <p className="login-subtitle">
            {mfaSetup
              ? "خطوة إلزامية لمرة واحدة لتأمين حساب الإدارة قبل إتمام الدخول"
              : "مرحباً بك في منصة جيبلي"}
          </p>
        </div>

        {error && (
          <div className="login-error-box" role="alert">
            {error}
          </div>
        )}

        {mfaSetup ? (
          <form onSubmit={handleSubmit}>
            <div
              style={{
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgba(255, 199, 0, 0.25)",
                borderRadius: "14px",
                padding: "16px",
                marginBottom: "16px",
                textAlign: "center",
              }}
            >
              <p
                style={{
                  margin: "0 0 12px 0",
                  fontSize: "13px",
                  lineHeight: 1.7,
                  color: "var(--text-secondary)",
                }}
              >
                امسح رمز QR التالي باستخدام <strong>Google Authenticator</strong> أو{" "}
                <strong>Microsoft Authenticator</strong> أو <strong>Authy</strong>، ثم أدخل الرمز
                المكوّن من 6 أرقام أدناه لتأكيد التفعيل.
              </p>

              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#FFFFFF",
                  padding: "14px",
                  borderRadius: "14px",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
                  marginBottom: "14px",
                }}
              >
                <img
                  src={mfaSetup.qr_svg_data_uri}
                  alt="رمز QR لتفعيل المصادقة الثنائية TOTP"
                  width={220}
                  height={220}
                  style={{ display: "block", width: "220px", height: "220px" }}
                />
              </div>

              <div
                style={{
                  textAlign: "right",
                  fontSize: "12px",
                  color: "var(--text-secondary)",
                  marginBottom: "6px",
                }}
              >
                أو أدخل المفتاح السري يدوياً في تطبيق المصادقة:
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  background: "rgba(6, 13, 31, 0.72)",
                  border: "1px solid rgba(255, 255, 255, 0.14)",
                  borderRadius: "10px",
                  padding: "10px 12px",
                }}
              >
                <code
                  dir="ltr"
                  style={{
                    fontFamily: "monospace",
                    fontSize: "13px",
                    letterSpacing: "0.08em",
                    color: "#FFC700",
                    wordBreak: "break-all",
                    userSelect: "all",
                  }}
                >
                  {formatSecretForDisplay(mfaSetup.totp_secret)}
                </code>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    background: copiedSecret ? "#16A34A" : "rgba(255, 199, 0, 0.16)",
                    color: copiedSecret ? "#FFFFFF" : "#FFC700",
                    border: "1px solid rgba(255, 199, 0, 0.35)",
                    borderRadius: "8px",
                    padding: "6px 10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedSecret ? "تم النسخ" : "نسخ"}</span>
                </button>
              </div>
            </div>

            <div className="login-field">
              <span className="login-field-icon">
                <ShieldCheck size={17} />
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                placeholder="أدخل رمز التأكيد (6 أرقام)"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>

            <button type="submit" className="login-submit-btn" disabled={loading}>
              <ShieldCheck size={18} />
              <span>{loading ? "جارٍ تأكيد التفعيل..." : "تأكيد التفعيل وتسجيل الدخول"}</span>
            </button>

            <button
              type="button"
              className="login-mfa-btn"
              style={{ marginTop: "10px" }}
              onClick={handleBackToCredentials}
              disabled={loading}
            >
              <ArrowRight size={16} />
              <span>رجوع إلى شاشة الدخول</span>
            </button>
          </form>
        ) : (
          <>
            <form onSubmit={handleSubmit}>
              <div className="login-field">
                <span className="login-field-icon">
                  <User size={17} />
                </span>
                <input
                  type="text"
                  placeholder="رقم الهاتف (07...) أو البريد الإلكتروني"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                />
              </div>

              <div className="login-field">
                <span className="login-field-icon">
                  <Lock size={17} />
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="كلمة المرور"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {showMfaInput && (
                <div className="login-field">
                  <span className="login-field-icon">
                    <ShieldCheck size={17} />
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    placeholder="رمز المصادقة الثنائية TOTP (6 أرقام)"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>
              )}

              <div className="login-meta-row">
                <label className="login-checkbox">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <span>تذكرني</span>
                </label>
                <button
                  type="button"
                  className="login-link-btn"
                  onClick={() => setShowRecoveryModal(true)}
                >
                  <Lock size={13} />
                  <span>نسيت كلمة المرور ؟</span>
                </button>
              </div>

              <button type="submit" className="login-submit-btn" disabled={loading}>
                <LogIn size={18} />
                <span>{loading ? "جارٍ التحقق..." : "تسجيل الدخول"}</span>
              </button>
            </form>

            <div className="login-divider">أو</div>

            <button
              type="button"
              className="login-mfa-btn"
              onClick={() => setShowMfaInput((prev) => !prev)}
            >
              <ShieldCheck size={17} />
              <span>الدخول عبر المصادقة الثنائية (MFA)</span>
            </button>
          </>
        )}

        <div className="login-card-footer">
          © منصة جيبلي | JEEBLI — جميع الحقوق محفوظة
        </div>
      </section>

      {showRecoveryModal && (
        <div className="modal-backdrop" onClick={() => setShowRecoveryModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>استعادة الوصول الإداري</h3>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.75, fontSize: "14px" }}>
              لأسباب أمنية، لا تتوفر إعادة تعيين ذاتية لكلمات مرور المشرفين من شاشة الدخول. يرجى التواصل مع المدير العام لإعادة تعيين كلمة المرور أو المصادقة الثنائية (MFA) مباشرة من قسم «إدارة الموظفين».
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
              <button className="btn btn-yellow" onClick={() => setShowRecoveryModal(false)}>
                فهمت
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
