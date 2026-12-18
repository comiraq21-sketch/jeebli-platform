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
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "10px",
        padding: "10px 14px",
        borderRadius: "12px",
        background: "var(--bg-card-elevated)",
        border: "1px solid var(--border-subtle)",
        fontSize: "12.5px",
      }}
    >
      <div style={{ color: "var(--text-secondary)", fontWeight: 600 }}>
        الإجمالي: <strong style={{ color: "var(--text-primary)" }}>{total.toLocaleString("en-US")}</strong>
        {" • "}
        صفحة <strong style={{ color: "var(--text-primary)" }}>{page}</strong> من{" "}
        <strong style={{ color: "var(--text-primary)" }}>{totalPages}</strong>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        {onPageSizeChange && (
          <select
            className="form-control"
            style={{ width: "auto", minWidth: "92px", padding: "5px 8px", fontSize: "12px" }}
            value={pagination.page_size || 20}
            disabled={loading}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="عدد العناصر في الصفحة"
          >
            <option value={20}>20 / صفحة</option>
            <option value={50}>50 / صفحة</option>
            <option value={100}>100 / صفحة</option>
          </select>
        )}

        <button
          type="button"
          className="btn btn-ghost"
          style={{ padding: "5px 10px", fontSize: "12px" }}
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronRight size={14} /> السابق
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          style={{ padding: "5px 10px", fontSize: "12px" }}
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          التالي <ChevronLeft size={14} />
        </button>
      </div>
    </div>
  );
}
