export type FeedbackKind = "save" | "create" | "update" | "delete" | "info" | "warn" | "error";

export interface ActionFeedbackEvent {
  id: number;
  kind: FeedbackKind;
  title: string;
  message: string;
  durationMs: number;
  priority: "auto" | "explicit";
  timestamp: number;
}

type Listener = (event: ActionFeedbackEvent) => void;

const listeners = new Set<Listener>();
let seq = 1;

export function subscribeActionFeedback(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitActionFeedback(payload: {
  kind: FeedbackKind;
  title: string;
  message: string;
  durationMs?: number;
  priority?: "auto" | "explicit";
}): void {
  const evt: ActionFeedbackEvent = {
    id: seq++,
    kind: payload.kind,
    title: payload.title,
    message: payload.message,
    durationMs: payload.durationMs ?? (payload.kind === "error" ? 4800 : 3200),
    priority: payload.priority ?? "explicit",
    timestamp: Date.now(),
  };
  listeners.forEach((fn) => fn(evt));
}

/**
 * Infer a friendly Arabic popup title & message for any successful API mutation across the Admin Dashboard.
 */
export function inferMutationFeedback(
  method: string,
  path: string
): { kind: FeedbackKind; title: string; message: string } | null {
  const m = method.toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(m)) return null;

  const p = path.toLowerCase();

  // Skip auth/session/heartbeat/read-only POST endpoints
  if (
    p.includes("/auth/admin/login") ||
    p.includes("/auth/token/") ||
    p.includes("/auth/logout") ||
    p.includes("/auth/portal/login") ||
    p.includes("/push/register") ||
    p.includes("/mark-read") ||
    p.includes("/read-all") ||
    p.includes("/connection-test") ||
    p.includes("/seo/audit") ||
    p.includes("/ai-assistant") ||
    p.includes("/export")
  ) {
    return null;
  }

  if (m === "DELETE") {
    return {
      kind: "delete",
      title: "تم الحذف بنجاح",
      message: "تم حذف العنصر المحدد وتحديث بيانات النظام فوراً.",
    };
  }

  if (m === "PUT" || m === "PATCH") {
    if (p.includes("/system-config") || p.includes("/settings")) {
      return {
        kind: "save",
        title: "تم حفظ الإعدادات بنجاح",
        message: "تم حفظ التغييرات وتطبيقها على خادم منصة جيبلي.",
      };
    }
    return {
      kind: "update",
      title: "تم حفظ التعديلات بنجاح",
      message: "تم تحديث البيانات وحفظها في النظام بأمان.",
    };
  }

  // POST mutations
  if (p.includes("/backups")) {
    return {
      kind: "save",
      title: "تم إنشاء النسخة الاحتياطية",
      message: "تم حفظ النسخة الاحتياطية على السيرفر بنجاح.",
    };
  }
  if (p.includes("/publish")) {
    return {
      kind: "save",
      title: "تم النشر بنجاح",
      message: "تم نشر التحديثات المباشرة وتحديث الذاكرة المؤقتة.",
    };
  }
  if (p.includes("/revoke")) {
    return {
      kind: "delete",
      title: "تم إنهاء الجلسة",
      message: "تم إلغاء الجلسة المحددة بنجاح.",
    };
  }
  if (p.includes("/upload") || p.includes("/logo") || p.includes("/image")) {
    return {
      kind: "save",
      title: "تم رفع الملف بنجاح",
      message: "تم حفظ الملف وتحديثه في النظام.",
    };
  }

  return {
    kind: "create",
    title: "تمت العملية بنجاح",
    message: "تم تنفيذ الإجراء وحفظ البيانات الجديدة في النظام.",
  };
}
