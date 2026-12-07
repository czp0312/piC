import { useEffect, useMemo, useRef, useState } from "react";
import type { UsageStatsReport } from "@pic/protocol";

export type HeatmapMetric = "tokens" | "messages" | "cost" | "toolCalls";

export interface HeatmapLabels {
  title: string;
  subtitle: string;
  metricTokens: string;
  metricMessages: string;
  metricCost: string;
  metricToolCalls: string;
  less: string;
  more: string;
  activeDays: string;
  longestStreak: string;
  busiestDay: string;
  noActivity: string;
}

interface DayCell {
  iso: string;
  dateObj: Date;
  tokens: number;
  messages: number;
  cost: number;
  toolCalls: number;
}

function parseLocalDate(iso: string): Date {
  const [y = 2026, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function default53WeekBounds(): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const wd = (today.getDay() + 6) % 7; // Monday = 0
  const thisMonday = new Date(today);
  thisMonday.setDate(today.getDate() - wd);
  const start = new Date(thisMonday);
  start.setDate(thisMonday.getDate() - 52 * 7);
  return { from: formatLocalIso(start), to: formatLocalIso(today) };
}

/**
 * Port of Magpie's 5-shade quartile contribution grader (#1369 / #1921):
 * falls back to proportional shares when fewer than 8 active days exist.
 */
function buildLevelGrader(values: number[]): (v: number) => 0 | 1 | 2 | 3 | 4 {
  const nz = values.filter((v) => v > 0).toSorted((a, b) => a - b);
  if (nz.length === 0) return () => 0;
  if (nz.length < 8) {
    const most = nz[nz.length - 1]!;
    return (v: number) =>
      v <= 0 ? 0 : (Math.min(4, Math.max(1, Math.ceil((4 * v) / most - 1e-9))) as 1 | 2 | 3 | 4);
  }
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))]!;
  const a = q(0.25);
  const b = q(0.5);
  const c = q(0.75);
  const top = nz[nz.length - 1]!;
  return (v: number) => {
    if (v <= 0) return 0;
    if (v >= top) return 4;
    if (v <= a) return 1;
    if (v <= b) return 2;
    if (v <= c) return 3;
    return 4;
  };
}

const CORAL_SHADES = [
  "var(--bg-surface-2)",
  "rgba(240, 144, 130, 0.3)",
  "rgba(240, 144, 130, 0.54)",
  "rgba(224, 118, 103, 0.8)",
  "#e07667",
] as const;

const BLUE_SHADES = [
  "var(--bg-surface-2)",
  "rgba(77, 154, 191, 0.26)",
  "rgba(77, 154, 191, 0.5)",
  "rgba(77, 154, 191, 0.78)",
  "#4d9abf",
] as const;

export function ActivityHeatmap({
  yearHeatmap,
  fallbackDays = [],
  mode,
  palette = "coral",
  locale,
  labels,
}: {
  yearHeatmap?: UsageStatsReport["yearHeatmap"];
  fallbackDays?: UsageStatsReport["heatmap"];
  mode: "tokens" | "tools";
  palette?: "coral" | "blue";
  locale: "zh-CN" | "en-US";
  labels: HeatmapLabels;
}) {
  const metricOptions: Array<{ id: HeatmapMetric; label: string }> =
    mode === "tools"
      ? [
          { id: "toolCalls", label: labels.metricToolCalls },
          { id: "messages", label: labels.metricMessages },
          { id: "tokens", label: labels.metricTokens },
        ]
      : [
          { id: "tokens", label: labels.metricTokens },
          { id: "messages", label: labels.metricMessages },
          { id: "cost", label: labels.metricCost },
        ];

  const [metric, setMetric] = useState<HeatmapMetric>(mode === "tools" ? "toolCalls" : "tokens");
  const [hovered, setHovered] = useState<{ cell: DayCell; x: number; y: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const bounds = useMemo(() => {
    if (yearHeatmap?.from && yearHeatmap?.to) {
      return { from: yearHeatmap.from, to: yearHeatmap.to };
    }
    return default53WeekBounds();
  }, [yearHeatmap?.from, yearHeatmap?.to]);

  const days = useMemo<DayCell[]>(() => {
    const source = yearHeatmap?.days ?? fallbackDays;
    const byDate = new Map(source.map((d) => [d.date, d]));
    const first = parseLocalDate(bounds.from);
    const last = parseLocalDate(bounds.to);
    const list: DayCell[] = [];
    let cursor = new Date(first);
    for (let step = 0; step < 400 && cursor <= last; step += 1) {
      const iso = formatLocalIso(cursor);
      const rec = byDate.get(iso);
      list.push({
        iso,
        dateObj: cursor,
        tokens: rec?.tokens ?? 0,
        messages: rec?.messages ?? 0,
        cost: rec?.cost ?? 0,
        toolCalls: rec?.toolCalls ?? 0,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
    }
    return list;
  }, [yearHeatmap?.days, fallbackDays, bounds.from, bounds.to]);

  const metricValue = (c: DayCell): number => {
    if (metric === "cost") return c.cost;
    if (metric === "toolCalls") return c.toolCalls;
    if (metric === "messages") return c.messages;
    return c.tokens;
  };

  const grader = useMemo(() => buildLevelGrader(days.map(metricValue)), [days, metric]);

  const { weeks, monthLabels, weekdays, statsSummary } = useMemo(() => {
    const wks = Math.max(1, Math.ceil(days.length / 7));
    const mLabels: Array<{ text: string; w: number }> = [];
    let prevMonth = -1;
    let activeDays = 0;
    let streak = 0;
    let maxStreak = 0;
    let busiest: DayCell | null = null;
    let busiestVal = 0;

    days.forEach((cell, idx) => {
      const w = Math.floor(idx / 7);
      const wd = idx % 7;
      if (wd === 0 && cell.dateObj.getMonth() !== prevMonth) {
        prevMonth = cell.dateObj.getMonth();
        const prev = mLabels[mLabels.length - 1];
        if (
          (!prev || w - prev.w >= 3) &&
          !(w === 0 && cell.dateObj.getDate() > 14) &&
          w < wks - 1
        ) {
          mLabels.push({
            text: cell.dateObj.toLocaleDateString(locale, { month: "short" }),
            w,
          });
        }
      }

      const val =
        mode === "tools" ? cell.toolCalls : metricValue(cell);
      if (val > 0) {
        activeDays += 1;
        streak += 1;
        if (streak > maxStreak) maxStreak = streak;
        if (val > busiestVal) {
          busiestVal = val;
          busiest = cell;
        }
      } else {
        streak = 0;
      }
    });

    // Monday = 2024-01-01
    const wdays = Array.from({ length: 7 }, (_, i) =>
      new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "short" }),
    );

    return {
      weeks: wks,
      monthLabels: mLabels,
      weekdays: wdays,
      statsSummary: {
        activeDays,
        maxStreak,
        busiest: busiest as DayCell | null,
      },
    };
  }, [days, locale, metric, mode]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [bounds.from, bounds.to, days.length]);

  const shades = palette === "blue" ? BLUE_SHADES : CORAL_SHADES;

  const formatMetric = (cell: DayCell): string => {
    const parts = [
      `${cell.tokens.toLocaleString()} tok`,
      `${cell.toolCalls.toLocaleString()} tools`,
      `${cell.messages.toLocaleString()} msgs`,
    ];
    if (cell.cost > 0) parts.push(`$${cell.cost.toFixed(3)}`);
    return parts.join(" · ");
  };

  return (
    <div
      ref={boxRef}
      className="relative rounded-[16px] p-4"
      style={{
        background: "var(--bg-surface-1)",
        border: "1px solid var(--border-1)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold" style={{ color: "var(--text-primary)" }}>
            {labels.title}
          </h3>
          <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
            {labels.subtitle}
          </p>
        </div>

        <div
          className="inline-flex rounded-full p-0.5 text-[11.5px]"
          style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
        >
          {metricOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className="rounded-full px-3 py-1 font-medium transition-all"
              style={{
                background: metric === opt.id ? "var(--bg-surface-1)" : "transparent",
                color: metric === opt.id ? "var(--text-primary)" : "var(--text-secondary)",
                boxShadow: metric === opt.id ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal Scroll 53-Week Grid */}
      <div
        ref={scrollRef}
        className="overflow-x-auto pb-1.5"
        onMouseLeave={() => setHovered(null)}
      >
        <div
          className="grid min-w-max text-[10px]"
          style={{
            gridTemplateColumns: `auto repeat(${weeks}, minmax(11px, 1fr))`,
            gridTemplateRows: "auto repeat(7, auto)",
            gap: "3px",
            color: "var(--text-tertiary)",
          }}
        >
          {weekdays.map((name, i) => (
            <span
              key={name}
              className="sticky left-0 z-10 flex items-center pr-2 leading-none whitespace-nowrap"
              style={{
                gridArea: `${i + 2} / 1`,
                background: "var(--bg-surface-1)",
              }}
            >
              {i % 2 === 0 ? name : ""}
            </span>
          ))}

          {monthLabels.map((m, idx) => {
            const endCol = (monthLabels[idx + 1]?.w ?? weeks) + 2;
            return (
              <span
                key={`${m.text}-${m.w}`}
                className="min-w-0 truncate pb-0.5 leading-tight"
                style={{ gridArea: `1 / ${m.w + 2} / 2 / ${endCol}` }}
              >
                {m.text}
              </span>
            );
          })}

          {days.map((cell, idx) => {
            const w = Math.floor(idx / 7);
            const wd = idx % 7;
            const val = metricValue(cell);
            const level = grader(val);
            return (
              <div
                key={cell.iso}
                role="gridcell"
                aria-label={`${cell.iso}: ${val}`}
                onMouseEnter={(e) => {
                  const boxRect = boxRef.current?.getBoundingClientRect();
                  const cellRect = e.currentTarget.getBoundingClientRect();
                  if (!boxRect) return;
                  setHovered({
                    cell,
                    x: Math.min(boxRect.width - 210, Math.max(8, cellRect.left - boxRect.left)),
                    y: Math.max(8, cellRect.top - boxRect.top - 52),
                  });
                }}
                className="aspect-square min-w-[11px] rounded-[3px] transition-transform hover:scale-110 hover:ring-1 hover:ring-[var(--text-secondary)]"
                style={{
                  gridArea: `${wd + 2} / ${w + 2}`,
                  background: shades[level],
                  border: level === 0 ? "1px solid var(--divider)" : "none",
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Footer stats + Legend */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <strong className="font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
              {statsSummary.activeDays}
            </strong>{" "}
            {labels.activeDays}
          </span>
          <span>
            <strong className="font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
              {statsSummary.maxStreak}d
            </strong>{" "}
            {labels.longestStreak}
          </span>
          {statsSummary.busiest && (
            <span>
              {labels.busiestDay}:{" "}
              <strong className="font-mono" style={{ color: "var(--text-primary)" }}>
                {statsSummary.busiest.iso}
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span>{labels.less}</span>
          {shades.map((bg, i) => (
            <span
              key={i}
              className="inline-block h-2.5 w-2.5 rounded-[2.5px]"
              style={{
                background: bg,
                border: i === 0 ? "1px solid var(--divider)" : "none",
              }}
            />
          ))}
          <span>{labels.more}</span>
        </div>
      </div>

      {hovered && (
        <div
          className="macos-glass pointer-events-none absolute z-30 flex flex-col gap-0.5 rounded-xl px-3 py-1.5 text-[11.5px] whitespace-nowrap"
          style={{
            left: hovered.x,
            top: hovered.y,
            background: "var(--bg-overlay)",
            border: "1px solid var(--border-2)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {hovered.cell.dateObj.toLocaleDateString(locale, {
              year: "numeric",
              month: "short",
              day: "numeric",
              weekday: "short",
            })}
          </span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
            {hovered.cell.tokens + hovered.cell.toolCalls + hovered.cell.messages === 0
              ? labels.noActivity
              : formatMetric(hovered.cell)}
          </span>
        </div>
      )}
    </div>
  );
}
