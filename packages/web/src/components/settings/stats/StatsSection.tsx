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

export function StatsSection() {
  const msg = useAppStore((s) => s.messages);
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

  const maxTokensInDay = Math.max(1, ...(report?.heatmap.map((d) => d.tokens) ?? [1]));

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

      {/* KPI Cards */}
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
            sub: `${report?.summary.totalSessions ?? 0} sessions`,
            dot: "var(--pi-gold)",
          },
          {
            label: msg.settings.stats.toolCalls,
            value: (report?.summary.totalToolCalls ?? 0).toLocaleString(),
            sub: `${((1 - (report?.summary.toolErrorRate ?? 0)) * 100).toFixed(1)}% success`,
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

      {/* Activity Heatmap */}
      <SettingsCard title={msg.settings.stats.heatmapTitle}>
        {(!report || report.heatmap.length === 0) ? (
          <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            No session activity recorded in this window.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {report.heatmap.map((d) => {
              const ratio = Math.min(1, d.tokens / maxTokensInDay);
              const opacity = 0.2 + ratio * 0.8;
              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.tokens.toLocaleString()} tokens, ${d.toolCalls} tools`}
                  className="h-4 w-4 rounded-[4px]"
                  style={{
                    background: "var(--pi-coral)",
                    opacity,
                  }}
                />
              );
            })}
          </div>
        )}
      </SettingsCard>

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

      {/* Tool Calls Table */}
      <SettingsCard title={msg.settings.stats.toolsTitle}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr style={{ color: "var(--text-tertiary)", borderBottom: "0.5px solid var(--border-1)" }}>
                <th className="py-2 pr-3">{msg.settings.stats.toolName}</th>
                <th className="py-2 pr-3">{msg.settings.stats.calls}</th>
                <th className="py-2 pr-3">{msg.settings.stats.successRate}</th>
                <th className="py-2 pr-3">{msg.settings.stats.errors}</th>
                <th className="py-2">{msg.settings.stats.avgDuration}</th>
              </tr>
            </thead>
            <tbody>
              {(report?.toolBreakdown ?? []).map((t) => (
                <tr key={t.toolName} style={{ borderBottom: "0.5px solid var(--divider)" }}>
                  <td className="py-2 pr-3 font-mono font-medium">{t.toolName}</td>
                  <td className="py-2 pr-3 font-mono tabular-nums">{t.calls}</td>
                  <td className="py-2 pr-3 font-mono tabular-nums">
                    {(t.successRate * 100).toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums">{t.errors}</td>
                  <td className="py-2 font-mono tabular-nums">{t.avgDurationMs}ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsCard>
    </div>
  );
}
