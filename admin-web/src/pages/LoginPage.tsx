import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, User } from "lucide-react";

import { api, ApiClientError } from "../api/client";
import type { AdminUser } from "../types/api";
import { JeebliLogo } from "../components/JeebliLogo";

interface LoginPageProps {
  onSuccess: (user: AdminUser) => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showMfaInput, setShowMfaInput] = useState(false);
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
    setLoading(true);
    try {
      const res = await api.adminLogin(identifier.trim(), password, totpCode.trim(), remember);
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
            <h1>لوحة تحكم الإدارة</h1>
          </div>
          <p className="login-subtitle">مرحباً بك في منصة جيبلي</p>
        </div>

        {error && (
          <div className="login-error-box" role="alert">
            {error}
          </div>
        )}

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
                maxLength={6}
                placeholder="رمز المصادقة الثنائية TOTP (6 أرقام)"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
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
