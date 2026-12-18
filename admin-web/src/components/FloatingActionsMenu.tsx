import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export interface FloatingActionItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  color?: string;
  danger?: boolean;
  onClick: () => void;
}

interface FloatingActionsMenuProps {
  label?: string;
  items: FloatingActionItem[];
  isAr?: boolean;
}

/**
 * Portal-based floating dropdown menu for table "الإجراءات" buttons.
 * Renders directly in document.body with position: fixed so it is NEVER
 * clipped by overflow-x: auto tables or short 1-row containers.
 */
export const FloatingActionsMenu: React.FC<FloatingActionsMenuProps> = ({
  label = "إجراءات",
  items,
  isAr = true,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 165;
    const estimatedHeight = items.length * 40 + 16;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    let left = isAr ? rect.left : rect.right - menuWidth;
    if (left < 10) left = 10;
    if (left + menuWidth > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - menuWidth - 10);
    }

    const top = openUp ? Math.max(10, rect.top - estimatedHeight - 6) : rect.bottom + 6;
    setCoords({ top, left, openUp });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleScrollOrResize = () => setOpen(false);

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, items.length]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "6px 12px",
          borderRadius: "9px",
          border: open ? "1.5px solid #FFC700" : "1px solid var(--border-color, #CBD5E1)",
          background: open ? "rgba(255,199,0,0.14)" : "var(--bg-body, #F8FAFC)",
          color: "var(--text-main, #0F172A)",
          fontSize: "12px",
          fontWeight: 800,
          cursor: "pointer",
          fontFamily: "inherit",
          whiteSpace: "nowrap",
        }}
      >
        <span>{label}</span>
        <ChevronDown
          size={14}
          style={{
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.15s ease",
          }}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            dir={isAr ? "rtl" : "ltr"}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              minWidth: "165px",
              background: "var(--bg-card, #FFFFFF)",
              border: "1px solid var(--border-color, #E2E8F0)",
              borderRadius: "13px",
              boxShadow: "0 16px 38px rgba(15,23,42,0.22)",
              zIndex: 99999,
              overflow: "hidden",
              padding: "4px 0",
              fontFamily: "'Cairo', system-ui, sans-serif",
            }}
          >
            {items.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  item.onClick();
                }}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: "9px",
                  padding: "9px 14px",
                  border: "none",
                  borderTop: idx > 0 ? "1px solid var(--border-color, #F1F5F9)" : "none",
                  background: "transparent",
                  color: item.danger ? "#DC2626" : item.color || "var(--text-main, #0F172A)",
                  fontSize: "12.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  textAlign: isAr ? "right" : "left",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = item.danger
                    ? "rgba(220,38,38,0.08)"
                    : "rgba(10,35,81,0.06)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "transparent";
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
