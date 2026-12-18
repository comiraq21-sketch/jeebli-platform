import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "../types/api";

interface PaginationBarProps {
  pagination: PaginationMeta | null;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
}

export function PaginationBar({
  pagination,
  loading = false,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (!pagination) return null;
  const total = pagination.total_items ?? pagination.count ?? 0;
  const page = Math.max(1, pagination.page || 1);
  const totalPages = Math.max(1, pagination.total_pages || 1);

  return (
    <div
      className="jeebli-pagination-bar"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "8px 12px",
        padding: "10px 12px",
        borderRadius: "12px",
        background: "var(--bg-card-elevated)",
        border: "1px solid var(--border-subtle)",
        fontSize: "12.5px",
      }}
    >
      <div style={{ color: "var(--text-secondary)", fontWeight: 600, whiteSpace: "nowrap" }}>
        الإجمالي: <strong dir="ltr" style={{ color: "var(--text-primary)", display: "inline-block" }}>{total.toLocaleString("en-US")}</strong>
        {" • "}
        صفحة <strong dir="ltr" style={{ color: "var(--text-primary)", display: "inline-block" }}>{page}/{totalPages}</strong>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "nowrap", flexShrink: 0 }}>
        {onPageSizeChange && (
          <select
            className="form-control"
            style={{ width: "auto", minWidth: "110px", minHeight: "38px", padding: "5px 8px", fontSize: "12px" }}
            value={pagination.page_size >= 500 ? 500 : (pagination.page_size || 20)}
            disabled={loading}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="عدد السجلات في الصفحة"
          >
            <option value={20}>20 / صفحة</option>
            <option value={50}>50 / صفحة</option>
            <option value={100}>100 / صفحة</option>
            <option value={500}>عرض الكل (حتى 500)</option>
          </select>
        )}

        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: "38px", padding: "5px 10px", fontSize: "12px", whiteSpace: "nowrap" }}
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="الصفحة السابقة"
        >
          <ChevronRight size={14} /> السابق
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: "38px", padding: "5px 10px", fontSize: "12px", whiteSpace: "nowrap" }}
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="الصفحة التالية"
        >
          التالي <ChevronLeft size={14} />
        </button>
      </div>
    </div>
  );
}
