import { useEffect, useRef, useState } from "react";
import { Minimize2 } from "lucide-react";
import type {
  ContextIndicatorMode,
  ContextIndicatorStyle,
  PiSessionStats,
} from "@pic/protocol";
import { formatMsg } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";

function formatCompactTokens(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function getToneColor(usedPct: number): string {
  if (usedPct >= 90) return "var(--status-error)";
  if (usedPct >= 70) return "var(--pi-gold-ink)";
  return "var(--pi-blue)";
}

/** Pure graphic used both in Composer and live previews in AppearanceSection. */
export function ContextMeterGraphic({
  usedPercent,
  styleVariant,
  mode,
}: {
  usedPercent: number;
  styleVariant: ContextIndicatorStyle;
  mode: ContextIndicatorMode;
}) {
  const msg = useAppStore((s) => s.messages);
  const clampedUsed = Math.max(0, Math.min(100, usedPercent));
  const remainingPct = Math.max(0, Math.round(100 - clampedUsed));
  const usedRounded = Math.round(clampedUsed);
  const tone = getToneColor(clampedUsed);
  const labelText =
    mode === "remaining"
      ? formatMsg(msg.chat.contextRemaining, { percent: remainingPct })
      : formatMsg(msg.chat.contextUsed, { percent: usedRounded });

  if (styleVariant === "hidden") {
    return null;
  }

  if (styleVariant === "pie") {
    // dsh-claude lifted split pie gauge
    const cx = 8;
    const cy = 8;
    const r = 6.2;
    const ratio = Math.max(0.01, Math.min(0.99, clampedUsed / 100));
    const angle = ratio * 2 * Math.PI - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    const largeArc = ratio > 0.5 ? 1 : 0;
    const midAngle = (ratio * 2 * Math.PI) / 2 - Math.PI / 2;
    const liftX = Math.cos(midAngle) * 0.9;
    const liftY = Math.sin(midAngle) * 0.9;

    return (
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="currentColor"
            fillOpacity={0.1}
            stroke="currentColor"
            strokeOpacity={0.25}
            strokeWidth="1"
          />
          {clampedUsed >= 99 ? (
            <circle cx={cx} cy={cy} r={r} fill={tone} />
          ) : clampedUsed > 0 ? (
            <path
              d={`M ${cx + liftX} ${cy + liftY} L ${cx + liftX} ${cy - r + liftY} A ${r} ${r} 0 ${largeArc} 1 ${x + liftX} ${y + liftY} Z`}
              fill={tone}
            />
          ) : null}
        </svg>
        <span>{labelText}</span>
      </span>
    );
  }

  if (styleVariant === "bar") {
    const barPct = mode === "remaining" ? remainingPct : usedRounded;
    return (
      <span className="inline-flex items-center gap-2 tabular-nums">
        <span
          className="relative h-1.5 w-14 overflow-hidden rounded-full"
          style={{ background: "var(--bg-surface-3)" }}
        >
          <span
            className="absolute inset-y-0 left-0 rounded-full transition-all"
            style={{ width: `${barPct}%`, background: tone }}
          />
        </span>
        <span>{labelText}</span>
      </span>
    );
  }

  if (styleVariant === "pill") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
        style={{
          background: clampedUsed >= 70 ? "var(--accent-tint)" : "var(--bg-surface-2)",
          color: clampedUsed >= 70 ? tone : "var(--text-secondary)",
          border: "0.5px solid var(--border-1)",
        }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
        <span>{labelText}</span>
      </span>
    );
  }

  // Default: Paseo SVG Ring
  const r = 5.5;
  const circ = 2 * Math.PI * r;
  const ringRatio = mode === "remaining" ? (100 - clampedUsed) / 100 : clampedUsed / 100;
  const dashOffset = circ * (1 - Math.max(0, Math.min(1, ringRatio)));

  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <svg width="16" height="16" viewBox="0 0 16 16" className="-rotate-90 shrink-0">
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.18}
          strokeWidth="2.2"
        />
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.25s ease" }}
        />
      </svg>
      <span>{labelText}</span>
    </span>
  );
}

export function ContextMeter({
  stats,
  onCompact,
}: {
  stats: PiSessionStats | null | undefined;
  onCompact: () => Promise<void>;
}) {
  const msg = useAppStore((s) => s.messages);
  const styleVariant = useAppStore((s) => s.appSettings.contextIndicatorStyle ?? "ring");
  const mode = useAppStore((s) => s.appSettings.contextIndicatorMode ?? "remaining");
  const [open, setOpen] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      if (detail?.source !== "context-meter") {
        setOpen(false);
      }
    };
    window.addEventListener("pic:close-popovers", onGlobalClose);
    return () => window.removeEventListener("pic:close-popovers", onGlobalClose);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && rootRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  if (styleVariant === "hidden") return null;
  const ctx = stats?.contextUsage;
  if (!ctx || typeof ctx.percent !== "number") return null;

  const usedPct = Math.max(0, Math.min(100, ctx.percent));
  const usedTokens = ctx.tokens ?? 0;
  const windowTokens = ctx.contextWindow || 0;
  const remainingTokens = Math.max(0, windowTokens - usedTokens);
  const tone = getToneColor(usedPct);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              window.dispatchEvent(
                new CustomEvent("pic:close-popovers", { detail: { source: "context-meter" } }),
              );
            }
            return next;
          });
        }}
        className="macos-pill-btn flex h-6.5 items-center px-2 text-[11px] opacity-85 transition-all hover:bg-[var(--hover-bg)] hover:opacity-100"
        style={{ color: "var(--text-secondary)" }}
      >
        <ContextMeterGraphic usedPercent={usedPct} styleVariant={styleVariant} mode={mode} />
      </button>

      {open && (
        <div
          className="macos-glass pic-popover-up-enter absolute right-0 bottom-9 z-30 w-64 rounded-2xl p-3 text-[12px]"
          style={{
            background: "var(--bg-overlay)",
            border: "1px solid var(--border-2)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="mb-2 flex items-center justify-between font-semibold" style={{ color: "var(--text-primary)" }}>
            <span>{msg.sidepane.context}</span>
            <span className="tabular-nums" style={{ color: tone }}>
              {Math.round(usedPct)}%
            </span>
          </div>

          <div
            className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full"
            style={{ background: "var(--bg-surface-2)" }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${usedPct}%`, background: tone }}
            />
          </div>

          <div className="space-y-1 text-[11.5px]">
            <div className="flex justify-between">
              <span style={{ color: "var(--text-tertiary)" }}>{msg.chat.contextUsedLabel}</span>
              <span className="font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                {formatCompactTokens(usedTokens)}
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--text-tertiary)" }}>{msg.chat.contextRemainingLabel}</span>
              <span className="font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                {formatCompactTokens(remainingTokens)}
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--text-tertiary)" }}>{msg.chat.contextWindowLabel}</span>
              <span className="font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
                {formatCompactTokens(windowTokens)}
              </span>
            </div>
            {typeof stats?.cost === "number" && stats.cost > 0 && (
              <div className="flex justify-between">
                <span style={{ color: "var(--text-tertiary)" }}>{msg.chat.sessionCostLabel}</span>
                <span className="font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
                  ${stats.cost.toFixed(4)}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={compacting}
            onClick={() => {
              setCompacting(true);
              void onCompact().finally(() => {
                setCompacting(false);
                setOpen(false);
              });
            }}
            className="macos-pill-btn mt-3 flex w-full items-center justify-center gap-1.5 py-1.5 text-[11.5px] font-medium disabled:opacity-50"
            style={{
              background: "var(--bg-surface-2)",
              border: "1px solid var(--border-1)",
              color: "var(--text-primary)",
            }}
          >
            <Minimize2 className="h-3 w-3" />
            <span>{msg.sidepane.compactNow}</span>
          </button>
        </div>
      )}
    </div>
  );
}
