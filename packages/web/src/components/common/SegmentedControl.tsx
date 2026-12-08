import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "sm",
  rounded = "lg",
  className = "",
}: {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  size?: "xs" | "sm" | "md";
  rounded?: "lg" | "full";
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasMeasuredRef = useRef(false);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const [animateSlide, setAnimateSlide] = useState(false);

  const measure = () => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    const next = {
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    };
    setIndicator(next);
    if (hasMeasuredRef.current) {
      setAnimateSlide(true);
    } else {
      hasMeasuredRef.current = true;
    }
  };

  useLayoutEffect(() => {
    measure();
  }, [value, options]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options]);

  const outerRadius = rounded === "full" ? "rounded-full" : "rounded-[10px]";
  const innerRadius = rounded === "full" ? "rounded-full" : "rounded-[7px]";
  const sizeClasses =
    size === "xs"
      ? "px-2.5 py-0.5 text-[11px]"
      : size === "md"
        ? "px-3.5 py-1.5 text-[12.5px]"
        : "px-3 py-1 text-[12px]";

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center p-[3px] ${outerRadius} ${className}`}
      style={{
        background: "var(--bg-surface-2)",
        border: "1px solid var(--border-1)",
      }}
    >
      {indicator && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-[3px] bottom-[3px] left-0 ${innerRadius}`}
          style={{
            width: indicator.width,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            transitionProperty: animateSlide ? "transform, opacity" : "none",
            transitionDuration: "var(--dur-control, 190ms)",
            transitionTimingFunction: "var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))",
            background: "var(--bg-overlay)",
            boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => {
              if (!opt.disabled) onChange(opt.value);
            }}
            className={`pic-pressable relative z-10 inline-flex items-center justify-center font-medium tabular-nums disabled:opacity-40 ${innerRadius} ${sizeClasses}`}
            style={{
              color: active ? "var(--text-primary)" : "var(--text-secondary)",
              transition: "color var(--dur-micro, 140ms) var(--ease-out), transform var(--dur-micro, 140ms) var(--ease-out)",
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
