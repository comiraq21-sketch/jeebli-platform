import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { api } from "../api/client";

export function MaskedPhone({
  userId,
  phone,
  canReveal = true,
}: {
  userId?: string | null;
  phone: string | null | undefined;
  canReveal?: boolean;
}) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const display = revealed || phone || "—";
  const isMasked = Boolean(phone && phone.includes("•"));

  async function handleToggleReveal(e: React.MouseEvent) {
    e.stopPropagation();
    if (revealed) {
      setRevealed(null);
      return;
    }
    if (!userId || loading) return;
    setLoading(true);
    try {
      const res = await api.revealUserPhone(userId);
      setRevealed(res.phone);
    } catch {
      // Silently keep masked if user lacks permission (403)
    } finally {
      setLoading(false);
    }
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", maxWidth: "100%" }}>
      <span
        dir="ltr"
        style={{
          unicodeBidi: "isolate",
          fontVariantNumeric: "tabular-nums",
          fontWeight: 600,
          whiteSpace: "nowrap",
        }}
      >
        {display}
      </span>
      {canReveal && userId && isMasked && (
        <button
          type="button"
          onClick={(e) => void handleToggleReveal(e)}
          disabled={loading}
          title={revealed ? "إخفاء الرقم" : "كشف الرقم الكامل (يُسجّل في التدقيق)"}
          aria-label={revealed ? "إخفاء الرقم" : "كشف الرقم الكامل"}
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "6px",
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-card-elevated)",
            color: "var(--text-secondary)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {revealed ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
      )}
    </span>
  );
}
