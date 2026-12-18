import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Glass } from "glisse";
import { Check, ChevronsUpDown } from "lucide-react";

export interface GlassSelectItem {
  value: string;
  label: string;
  disabled?: boolean;
}

interface GlassSelectProps {
  items: GlassSelectItem[];
  value: string;
  onValueChange: (value: string) => void;
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
}

export function GlassSelect({
  items,
  value,
  onValueChange,
  size = "md",
  className = "",
  style,
  "aria-label": ariaLabel,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    above: boolean;
  }>({ top: 0, left: 0, minWidth: 140, above: false });

  const selected = items.find((i) => i.value === value) ?? items[0];

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const update = () => {
      if (!triggerRef.current) return;
      const r = triggerRef.current.getBoundingClientRect();
      const estH = Math.min(items.length * 38 + 14, 260);
      const spaceBelow = window.innerHeight - r.bottom;
      const above = spaceBelow < estH + 16 && r.top > estH + 16;
      const minWidth = Math.max(r.width, 152);
      const isRtl = document.documentElement.dir === "rtl";

      let left = isRtl ? r.right - minWidth : r.left;
      left = Math.max(10, Math.min(left, window.innerWidth - minWidth - 10));

      const top = above ? r.top - 6 : r.bottom + 6;
      setPos({ top, left, minWidth, above });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`gselect-btn gselect-${size} ${open ? "open" : ""} ${className}`}
        style={style}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
      >
        <Glass interactive variant="regular" className="gselect-pill">
          <span className="gselect-label">{selected?.label ?? value}</span>
          <ChevronsUpDown size={14} className="gselect-chev" />
        </Glass>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className={`gselect-portal ${pos.above ? "above" : ""}`}
            style={{
              top: pos.top,
              left: pos.left,
              minWidth: pos.minWidth,
            }}
            role="listbox"
          >
            <Glass variant="regular" className="gselect-menu">
              {items.map((item) => {
                const isSel = item.value === value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    disabled={item.disabled}
                    className={`gselect-opt ${isSel ? "sel" : ""}`}
                    onClick={() => {
                      onValueChange(item.value);
                      setOpen(false);
                    }}
                  >
                    <span className="gselect-opt-label">{item.label}</span>
                    {isSel && <Check size={14} strokeWidth={2.6} className="gselect-check" />}
                  </button>
                );
              })}
            </Glass>
          </div>,
          triggerRef.current?.closest("dialog") ?? document.body
        )}
    </>
  );
}

/** Reverses segmented/tabbar items in RTL so index 0 appears on the right (reading right-to-left). */
export function orderForDir<T>(items: T[], isRtl: boolean): T[] {
  return isRtl ? [...items].reverse() : items;
}
