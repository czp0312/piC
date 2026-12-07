import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { UsageStatsReport } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { ActivityHeatmap } from "./ActivityHeatmap.js";

export function TokenStatsSection() {
  const msg = useAppStore((s) => s.messages);
  const resolvedLocale = useAppStore((s) => s.resolvedLocale);
  const rpc = useAppStore((s) => s.rpc);

  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [report, setReport] = useState<UsageStatsReport | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadStats() {
    setLoading(true);
    try {
      const res = await rpc<UsageStatsReport>("stats.getReport", { range });
      setReport(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStats();
  }, [range]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-full p-0.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
        >
          {(
            [
              { id: "7d", label: msg.settings.stats.range7d },
              { id: "30d", label: msg.settings.stats.range30d },
              { id: "90d", label: msg.settings.stats.range90d },
              { id: "all", label: msg.settings.stats.rangeAll },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className="rounded-full px-3.5 py-1 font-medium transition-all"
              style={{
                background: range === r.id ? "var(--bg-surface-1)" : "transparent",
                color: range === r.id ? "var(--text-primary)" : "var(--text-secondary)",
                boxShadow: range === r.id ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
              }}
            >
              {r.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
          style={{ border: "1px solid var(--border-2)" }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{msg.common.refresh}</span>
        </button>
      </div>

      {/* Token KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: msg.settings.stats.totalTokens,
            value: (report?.summary.totalTokens ?? 0).toLocaleString(),
            sub: `In ${(report?.summary.inputTokens ?? 0).toLocaleString()} / Out ${(report?.summary.outputTokens ?? 0).toLocaleString()}`,
            dot: "var(--pi-coral)",
          },
          {
            label: msg.settings.stats.cacheHitRate,
            value: `${((report?.summary.cacheHitRate ?? 0) * 100).toFixed(1)}%`,
            sub: `${(report?.summary.cacheReadTokens ?? 0).toLocaleString()} cached`,
            dot: "var(--pi-blue)",
          },
          {
            label: msg.settings.stats.totalCost,
            value: `$${(report?.summary.totalCostUsd ?? 0).toFixed(3)}`,
            sub: `${report?.summary.activeDays ?? 0} active days`,
            dot: "var(--pi-gold)",
          },
          {
            label: msg.settings.stats.activeSessionsCount,
            value: (report?.summary.totalSessions ?? 0).toLocaleString(),
            sub: `${(report?.summary.totalMessages ?? 0).toLocaleString()} msgs`,
            dot: "var(--status-online)",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[16px] p-4"
            style={{
              background: "var(--bg-surface-1)",
              border: "1px solid var(--border-1)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
              <span className="h-2 w-2 rounded-full" style={{ background: kpi.dot }} />
              <span>{kpi.label}</span>
            </div>
            <div className="mt-1.5 font-mono text-[20px] font-semibold tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Magpie-inspired 53-Week Calendar Heatmap (Tokens / Messages / Cost) */}
      <ActivityHeatmap
        yearHeatmap={report?.yearHeatmap}
        fallbackDays={report?.heatmap}
        mode="tokens"
        palette="coral"
        locale={resolvedLocale}
        labels={{
          title: msg.settings.stats.heatmapTitle,
          subtitle: msg.settings.stats.heatmapSub,
          metricTokens: msg.settings.stats.metricTokens,
          metricMessages: msg.settings.stats.metricMessages,
          metricCost: msg.settings.stats.metricCost,
          metricToolCalls: msg.settings.stats.metricToolCalls,
          less: msg.settings.stats.less,
          more: msg.settings.stats.more,
          activeDays: msg.settings.stats.activeDays,
          longestStreak: msg.settings.stats.longestStreak,
          busiestDay: msg.settings.stats.busiestDay,
          noActivity: msg.settings.stats.noActivityDay,
        }}
      />

      {/* Daily Token Trend Chart */}
      <SettingsCard title={msg.settings.stats.trendTitle}>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={report?.dailyTrend ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-overlay)",
                  border: "1px solid var(--border-2)",
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="#e07667"
                strokeWidth={2}
                fill="#f09082"
                fillOpacity={0.28}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SettingsCard>

      {/* Model Breakdown */}
      <SettingsCard title={msg.settings.stats.modelTitle}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(report?.modelBreakdown ?? []).slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" />
                <XAxis dataKey="model" tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--text-tertiary)" }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="tokens" fill="#4d9abf" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-1.5 text-[12px]">
            {(report?.modelBreakdown ?? []).map((m) => (
              <div
                key={`${m.provider}/${m.model}`}
                className="flex items-center justify-between rounded-xl px-3 py-2"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <span className="truncate font-mono">
                  {m.provider}/{m.model}
                </span>
                <span className="shrink-0 font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
                  {m.tokens.toLocaleString()} · ${m.cost.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}
