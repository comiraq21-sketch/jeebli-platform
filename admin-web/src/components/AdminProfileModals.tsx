import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  User,
  X,
} from "lucide-react";

import { api } from "../api/client";
import type { AdminUser } from "../types/api";

interface AdminProfileModalProps {
  user: AdminUser;
  lang: "ar" | "en";
  onClose: () => void;
  onUserUpdated: (updated: AdminUser) => void;
  onOpenChangePassword: () => void;
}

export function AdminProfileModal({
  user,
  lang,
  onClose,
  onUserUpdated,
  onOpenChangePassword,
}: AdminProfileModalProps) {
  const isAr = lang === "ar";
  const [fullName, setFullName] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [preferredLang, setPreferredLang] = useState<"ar" | "en">(
    user.preferred_language === "en" ? "en" : "ar"
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const initials = (fullName || user.phone || "A").trim().slice(0, 1).toUpperCase();
  const permsCount = Array.isArray(user.permissions) ? user.permissions.length : 0;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.updateMe({
        full_name: fullName.trim(),
        email: email.trim() || null,
        preferred_language: preferredLang,
      });
      onUserUpdated({ ...user, ...updated });
      setFeedback({
        type: "ok",
        text: isAr ? "تم تحديث بيانات ملفك الشخصي بنجاح!" : "Profile updated successfully!",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : isAr ? "تعذر حفظ التعديلات." : "Failed to save changes.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 260,
        background: "rgba(3, 8, 20, 0.72)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "560px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-gold)",
          borderRadius: "24px",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(3, 8, 20, 0.52)",
          color: "var(--text-primary)",
        }}
      >
        {/* Luxury Hero Banner */}
        <div
          style={{
            position: "relative",
            background: "linear-gradient(135deg, #0D1B3E 0%, #172F66 60%, #09132B 100%)",
            padding: "24px 24px 22px",
            color: "#FFFFFF",
            borderBottom: "1px solid rgba(255, 199, 0, 0.3)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق الملف الشخصي" : "Close profile"}
            style={{
              position: "absolute",
              top: "14px",
              insetInlineEnd: "14px",
              width: "34px",
              height: "34px",
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={17} />
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div style={{ position: "relative" }}>
              <div
                style={{
                  width: "74px",
                  height: "74px",
                  borderRadius: "22px",
                  background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
                  color: "#0D1B3E",
                  fontWeight: 900,
                  fontSize: "28px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 10px 26px rgba(255, 199, 0, 0.32)",
                }}
              >
                {initials}
              </div>
              <span
                style={{
                  position: "absolute",
                  bottom: "-2px",
                  insetInlineEnd: "-2px",
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: "#10B981",
                  border: "3px solid #0D1B3E",
                }}
              />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "20px", fontWeight: 900 }}>
                {fullName || user.phone}
              </div>
              <div style={{ fontSize: "12.5px", color: "rgba(255,255,255,0.78)", marginTop: "2px" }}>
                <span dir="ltr" style={{ unicodeBidi: "isolate", display: "inline-block" }}>
                  {email || (user.phone.length > 6 ? `${user.phone.slice(0, 5)}•••••${user.phone.slice(-3)}` : "••••")}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "9px", flexWrap: "wrap" }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: "rgba(255, 199, 0, 0.18)",
                    border: "1px solid rgba(255, 199, 0, 0.5)",
                    color: "#FFC700",
                    fontSize: "11px",
                    fontWeight: 800,
                  }}
                >
                  <ShieldCheck size={12} />
                  {user.is_superuser
                    ? isAr
                      ? "مدير النظام الأعلى"
                      : "Super Admin"
                    : isAr
                    ? "موظف إدارة"
                    : "Admin Staff"}
                </span>
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: "rgba(16, 185, 129, 0.18)",
                    color: "#34D399",
                    fontSize: "11px",
                    fontWeight: 800,
                  }}
                >
                  {isAr
                    ? user.is_superuser
                      ? "صلاحيات كاملة"
                      : `${permsCount} صلاحية`
                    : user.is_superuser
                    ? "Full Access"
                    : `${permsCount} Permissions`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Profile Form */}
        <form onSubmit={(e) => void handleSave(e)} style={{ padding: "22px 24px 24px", display: "flex", flexDirection: "column", gap: "15px" }}>
          {feedback && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                fontSize: "13px",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: feedback.type === "ok" ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.14)",
                border: `1px solid ${feedback.type === "ok" ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.4)"}`,
                color: feedback.type === "ok" ? "#10B981" : "#EF4444",
              }}
            >
              <CheckCircle2 size={16} />
              <span>{feedback.text}</span>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "13px" }}>
            <div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                <User size={13} /> {isAr ? "الاسم الكامل" : "Full Name"}
              </label>
              <input
                className="form-control"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                <Mail size={13} /> {isAr ? "البريد الإلكتروني" : "Email Address"}
              </label>
              <input
                type="email"
                className="form-control"
                dir="ltr"
                style={{ textAlign: email ? "left" : "right" }}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAr ? "لم يتم إدخال بريد إلكتروني (اختياري)" : "No email set (optional)"}
              />
            </div>

            <div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                <Phone size={13} /> {isAr ? "رقم الهاتف (للمصادقة)" : "Phone Number"}
              </label>
              <input
                className="form-control"
                dir="ltr"
                value={user.phone.length > 6 ? `${user.phone.slice(0, 5)}•••••${user.phone.slice(-3)}` : "••••"}
                disabled
                style={{ opacity: 0.78, textAlign: "left", unicodeBidi: "plaintext" }}
              />
            </div>

            <div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                <Globe size={13} /> {isAr ? "اللغة المفضلة" : "Preferred Language"}
              </label>
              <select
                className="form-control"
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as "ar" | "en")}
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </div>
          </div>

          <div
            style={{
              marginTop: "6px",
              paddingTop: "14px",
              borderTop: "1px solid var(--border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onOpenChangePassword}
              style={{ gap: "7px", fontSize: "13px" }}
            >
              <KeyRound size={15} color="#FFC700" />
              <span>{isAr ? "تغيير كلمة المرور" : "Change Password"}</span>
            </button>

            <div style={{ display: "flex", gap: "8px" }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                {isAr ? "إغلاق" : "Close"}
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "7px",
                  padding: "10px 18px",
                  borderRadius: "12px",
                  border: "none",
                  background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
                  color: "#0D1B3E",
                  fontWeight: 800,
                  fontSize: "13.5px",
                  cursor: saving ? "wait" : "pointer",
                }}
              >
                <Save size={15} />
                <span>{saving ? (isAr ? "جارٍ الحفظ..." : "Saving...") : isAr ? "حفظ التعديلات" : "Save Profile"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AdminChangePasswordModalProps {
  lang: "ar" | "en";
  onClose: () => void;
}

export function AdminChangePasswordModal({ lang, onClose }: AdminChangePasswordModalProps) {
  const isAr = lang === "ar";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function getStrength(pw: string): number {
    let score = 0;
    if (pw.length >= 8) score += 1;
    if (/[A-Z]/.test(pw) || /[a-z]/.test(pw)) score += 1;
    if (/[0-9]/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score += 1;
    return score;
  }

  const strength = getStrength(newPassword);
  const strengthLabelsAr = ["ضعيفة جداً", "ضعيفة", "متوسطة", "جيدة", "قوية جداً"];
  const strengthColors = ["#64748B", "#EF4444", "#F59E0B", "#38BDF8", "#10B981"];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({
        type: "err",
        text: isAr ? "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل." : "Password must be at least 8 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "err",
        text: isAr ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await api.changeMyPassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setFeedback({
        type: "ok",
        text: res.message || (isAr ? "تم تغيير كلمة المرور بنجاح!" : "Password updated successfully!"),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : isAr ? "تعذر تغيير كلمة المرور." : "Failed to change password.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 270,
        background: "rgba(3, 8, 20, 0.74)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "460px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-gold)",
          borderRadius: "24px",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(3, 8, 20, 0.55)",
          color: "var(--text-primary)",
        }}
      >
        <div
          style={{
            position: "relative",
            background: "linear-gradient(135deg, #0D1B3E 0%, #1B336B 100%)",
            padding: "20px 22px",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            borderBottom: "1px solid rgba(255, 199, 0, 0.3)",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "14px",
              background: "rgba(255, 199, 0, 0.16)",
              border: "1px solid rgba(255, 199, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <KeyRound size={21} color="#FFC700" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
              {isAr ? "تغيير كلمة المرور" : "Change Password"}
            </h3>
            <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.75)", marginTop: "2px" }}>
              {isAr ? "حافظ على أمان حسابك بكلمة مرور قوية ومحمية" : "Keep your admin account secure"}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق الملف الشخصي" : "Close profile"}
            style={{
              position: "absolute",
              top: "14px",
              insetInlineEnd: "14px",
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
          {feedback && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                fontSize: "13px",
                fontWeight: 700,
                background: feedback.type === "ok" ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.14)",
                border: `1px solid ${feedback.type === "ok" ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.4)"}`,
                color: feedback.type === "ok" ? "#10B981" : "#EF4444",
              }}
            >
              {feedback.text}
            </div>
          )}

          <div>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
              {isAr ? "كلمة المرور الحالية" : "Current Password"}
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showCurrent ? "text" : "password"}
                className="form-control"
                dir="ltr"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={{ paddingInlineEnd: "40px" }}
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                style={{ position: "absolute", top: "50%", transform: "translateY(-50%)", insetInlineEnd: "10px", background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
              {isAr ? "كلمة المرور الجديدة (8 أحرف فأكثر)" : "New Password (min 8 chars)"}
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showNew ? "text" : "password"}
                className="form-control"
                dir="ltr"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ paddingInlineEnd: "40px" }}
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                style={{ position: "absolute", top: "50%", transform: "translateY(-50%)", insetInlineEnd: "10px", background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {newPassword && (
              <div style={{ marginTop: "8px" }}>
                <div style={{ display: "flex", gap: "5px", marginBottom: "4px" }}>
                  {[1, 2, 3, 4].map((lvl) => (
                    <div
                      key={lvl}
                      style={{
                        flex: 1,
                        height: "5px",
                        borderRadius: "999px",
                        background: strength >= lvl ? strengthColors[strength] : "var(--border-subtle)",
                      }}
                    />
                  ))}
                </div>
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: strengthColors[strength] }}>
                  {isAr ? `قوة كلمة المرور: ${strengthLabelsAr[strength]}` : `Strength: ${strength}/4`}
                </div>
              </div>
            )}
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
              {isAr ? "تأكيد كلمة المرور الجديدة" : "Confirm New Password"}
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showConfirm ? "text" : "password"}
                className="form-control"
                dir="ltr"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={{ paddingInlineEnd: "40px" }}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                style={{ position: "absolute", top: "50%", transform: "translateY(-50%)", insetInlineEnd: "10px", background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "7px",
                padding: "10px 18px",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #FFC700 0%, #FFB000 100%)",
                color: "#0D1B3E",
                fontWeight: 800,
                fontSize: "13.5px",
                cursor: saving ? "wait" : "pointer",
              }}
            >
              <Lock size={15} />
              <span>{saving ? (isAr ? "جارٍ التحديث..." : "Updating...") : isAr ? "تحديث كلمة المرور" : "Update Password"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
