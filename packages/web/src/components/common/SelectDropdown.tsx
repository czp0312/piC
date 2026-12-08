import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

interface MenuCoords {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
}

/**
 * Rounded macOS-style dropdown using a document-body portal so menus never clip
 * inside scrollable cards or rounded containers.
 */
export function SelectDropdown<T extends string = string>({
  value,
  onChange,
  options,
  placeholder,
  className = "",
  menuWidthClass = "",
  align = "left",
  size = "md",
  disabled = false,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  placeholder?: string;
  className?: string;
  menuWidthClass?: string;
  align?: "left" | "right";
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 148);
    const maxWidth = Math.min(window.innerWidth - 16, Math.max(minWidth, 320));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > 220;

    let left = align === "right" ? rect.right - minWidth : rect.left;
    if (left + minWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - minWidth - 8);
    }
    if (left < 8) {
      left = 8;
    }

    setCoords(
      openUpward
        ? {
            placement: "top",
            bottom: window.innerHeight - rect.top + 6,
            left,
            minWidth,
            maxWidth,
          }
        : {
            placement: "bottom",
            top: rect.bottom + 6,
            left,
            minWidth,
            maxWidth,
          },
    );
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
  }, [open, updatePosition, options, value]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (options.length ? (prev + 1) % options.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          options.length ? (prev - 1 + options.length) % options.length : 0,
        );
      } else if (e.key === "Enter") {
        const chosen = options[activeIndex];
        if (chosen) {
          e.preventDefault();
          onChange(chosen.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onResize = () => setOpen(false);

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, options, activeIndex, onChange]);

  const sizeClasses =
    size === "sm"
      ? "h-7.5 px-2.5 text-[11.5px]"
      : "h-9 px-3 text-[12.5px]";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        className={`pic-pressable inline-flex items-center justify-between gap-2 rounded-xl text-left outline-none hover:bg-[var(--hover-bg)] disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${className}`}
        style={{
          background: "var(--bg-input)",
          border: `1px solid ${open ? "var(--focus-rim)" : "var(--border-2)"}`,
          color: selectedOption ? "var(--text-primary)" : "var(--text-tertiary)",
        }}
      >
        <span className="min-w-0 flex-1 truncate font-medium">
          {selectedOption?.label ?? placeholder ?? value}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className={`macos-glass ${
              coords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
            } fixed z-[70] max-h-72 overflow-y-auto rounded-[14px] p-1.5 ${menuWidthClass}`}
            style={{
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              minWidth: coords.minWidth,
              maxWidth: coords.maxWidth,
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {options.map((opt, idx) => {
              const selected = opt.value === value;
              const active = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[12.5px] transition-colors"
                  style={{
                    background: selected
                      ? "var(--accent-tint)"
                      : active
                        ? "var(--hover-bg)"
                        : "transparent",
                    color: selected ? "var(--accent)" : "var(--text-primary)",
                    fontWeight: selected ? 500 : 400,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.description && (
                      <div
                        className="truncate text-[11px]"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        {opt.description}
                      </div>
                    )}
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
