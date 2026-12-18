import { useState } from "react";
import {
  Bold,
  Code,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
  minHeight?: number;
}

/**
 * Safe RTL Rich Content Editor:
 * Inserts clean semantic HTML blocks (h2/h3/p/ul/ol/blockquote/a/strong/em/hr) — never <script> or <h1>
 * and offers an instant sanitized live preview right inside the editor.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = "اكتب محتوى الصفحة هنا...",
  minHeight = 220,
}: RichTextEditorProps) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [textareaEl, setTextareaEl] = useState<HTMLTextAreaElement | null>(null);

  function wrapSelection(before: string, after: string, fallbackText: string) {
    const el = textareaEl;
    if (!el) {
      onChange(`${value}${value ? "\n" : ""}${before}${fallbackText}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);
    window.setTimeout(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    }, 10);
  }

  function insertLink() {
    const url = window.prompt("أدخل الرابط (مثال: /contact أو https://jeebli.duckdns.org):", "/contact");
    if (!url) return;
    const trimmed = url.trim();
    if (!trimmed.startsWith("/") && !trimmed.startsWith("#") && !trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
      window.alert("يُسمح فقط بالروابط الآمنة (https:// أو http:// أو مسار داخلي يبدأ بـ /).");
      return;
    }
    wrapSelection(`<a href="${trimmed}">`, "</a>", "اضغط هنا");
  }

  const safePreviewHtml = (value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/javascript:/gi, "");

  return (
    <div
      style={{
        border: "1px solid var(--border-color)",
        borderRadius: "14px",
        overflow: "hidden",
        background: "var(--bg-card, #ffffff)",
      }}
    >
      {/* Formatting Toolbar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 10px",
          borderBottom: "1px solid var(--border-color)",
          background: "var(--bg-subtle, rgba(148,163,184,0.08))",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="عنوان فرعي H2" onClick={() => wrapSelection("<h2>", "</h2>", "عنوان فرعي")}>
            <Heading2 size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="عنوان فرعي H3" onClick={() => wrapSelection("<h3>", "</h3>", "عنوان فرعي ثانوي")}>
            <Heading3 size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="فقرة" onClick={() => wrapSelection("<p>", "</p>", "اكتب نص الفقرة هنا...")}>
            <span style={{ fontWeight: 900, fontSize: "12px" }}>P</span>
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="خط عريض" onClick={() => wrapSelection("<strong>", "</strong>", "نص مهم")}>
            <Bold size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="خط مائل" onClick={() => wrapSelection("<em>", "</em>", "نص مائل")}>
            <Italic size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="قائمة نقطية" onClick={() => wrapSelection("<ul>\n  <li>", "</li>\n</ul>", "عنصر قائمة")}>
            <List size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="قائمة مرقمة" onClick={() => wrapSelection("<ol>\n  <li>", "</li>\n</ol>", "خطوة أولى")}>
            <ListOrdered size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="اقتباس" onClick={() => wrapSelection("<blockquote>", "</blockquote>", "ملاحظة مهمة")}>
            <Quote size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="إدراج رابط" onClick={insertLink}>
            <Link2 size={15} />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: "5px 8px" }} title="خط فاصل" onClick={() => wrapSelection("\n<hr />\n", "", "")}>
            <Minus size={15} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "4px" }}>
          <button
            type="button"
            className={mode === "edit" ? "btn btn-yellow" : "btn btn-ghost"}
            style={{ padding: "5px 10px", fontSize: "12px" }}
            onClick={() => setMode("edit")}
          >
            <Code size={14} />
            <span>تحرير</span>
          </button>
          <button
            type="button"
            className={mode === "preview" ? "btn btn-yellow" : "btn btn-ghost"}
            style={{ padding: "5px 10px", fontSize: "12px" }}
            onClick={() => setMode("preview")}
          >
            <Eye size={14} />
            <span>معاينة المحتوى</span>
          </button>
        </div>
      </div>

      {mode === "edit" ? (
        <textarea
          ref={setTextareaEl}
          className="textarea-field"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={{
            border: "none",
            borderRadius: 0,
            minHeight: `${minHeight}px`,
            width: "100%",
            padding: "14px",
            lineHeight: 1.85,
            fontSize: "14px",
            resize: "vertical",
          }}
        />
      ) : (
        <div
          dir="rtl"
          style={{
            minHeight: `${minHeight}px`,
            padding: "16px 20px",
            lineHeight: 1.9,
            fontSize: "14.5px",
          }}
          dangerouslySetInnerHTML={{
            __html:
              safePreviewHtml ||
              '<p style="color:#64748b">لا يوجد محتوى للمعاينة بعد.</p>',
          }}
        />
      )}
    </div>
  );
}
