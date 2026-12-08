import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { UsageStatsReport } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { formatCompactNumber, formatExactWithCompact } from "../../../lib/format.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";
import { ActivityHeatmap } from "./ActivityHeatmap.js";

export function ToolStatsSection() {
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

  const tools = report?.toolBreakdown ?? [];
  const totalErrors = tools.reduce((acc, item) => acc + item.errors, 0);
  const avgLatencyMs =
    tools.length > 0
      ? Math.round(tools.reduce((acc, item) => acc + item.avgDurationMs, 0) / tools.length)
      : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<"7d" | "30d" | "90d" | "all">
          value={range}
          onChange={setRange}
          rounded="full"
          options={[
            { value: "7d", label: msg.settings.stats.range7d },
            { value: "30d", label: msg.settings.stats.range30d },
            { value: "90d", label: msg.settings.stats.range90d },
            { value: "all", label: msg.settings.stats.rangeAll },
          ]}
        />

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

      {/* Tool KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: msg.settings.stats.toolCalls,
            value: formatCompactNumber(report?.summary.totalToolCalls ?? 0),
            sub: formatMsg(msg.settings.stats.uniqueToolsLabel, { count: tools.length }),
            dot: "var(--pi-blue)",
          },
          {
            label: msg.settings.stats.successRate,
            value: `${((1 - (report?.summary.toolErrorRate ?? 0)) * 100).toFixed(1)}%`,
            sub: formatMsg(msg.settings.stats.sessionsLabel, {
              count: (report?.summary.totalSessions ?? 0).toLocaleString(),
            }),
            dot: "var(--status-online)",
          },
          {
            label: msg.settings.stats.totalErrors,
            value: totalErrors.toLocaleString(),
            sub: formatMsg(msg.settings.stats.errorRateLabel, {
              rate: ((report?.summary.toolErrorRate ?? 0) * 100).toFixed(1),
            }),
            dot: "var(--pi-coral)",
          },
          {
            label: msg.settings.stats.avgLatency,
            value: `${avgLatencyMs}ms`,
            sub: formatMsg(msg.settings.stats.activeDaysLabel, {
              count: report?.summary.activeDays ?? 0,
            }),
            dot: "var(--pi-gold)",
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
            <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* 53-Week Tool Calls Heatmap */}
      <ActivityHeatmap
        yearHeatmap={report?.yearHeatmap}
        fallbackDays={report?.heatmap}
        mode="tools"
        palette="blue"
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
          unitTokens: msg.settings.stats.unitTokens,
          unitTools: msg.settings.stats.unitTools,
          unitMessages: msg.settings.stats.unitMessages,
        }}
      />

      {/* Top Tools Chart */}
      <SettingsCard title={msg.settings.stats.topToolsTitle}>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={tools.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" />
              <XAxis dataKey="toolName" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} />
              <YAxis
                width={54}
                tickFormatter={(v) => formatCompactNumber(Number(v ?? 0))}
                tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
              />
              <Tooltip
                formatter={(val) => formatExactWithCompact(Number(val ?? 0))}
                contentStyle={{
                  background: "var(--bg-overlay)",
                  border: "1px solid var(--border-2)",
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="calls" fill="#4d9abf" radius={[6, 6, 0, 0]} />
              <Bar dataKey="errors" fill="#e07667" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SettingsCard>

      {/* Tool Calls Table */}
      <SettingsCard title={msg.settings.stats.toolsTitle}>
        {tools.length === 0 ? (
          <div className="py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            {msg.settings.stats.noActivityDay}
          </div>
        ) : (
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
                {tools.map((t) => (
                  <tr key={t.toolName} style={{ borderBottom: "0.5px solid var(--divider)" }}>
                    <td className="py-2 pr-3 font-mono font-medium">{t.toolName}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{t.calls.toLocaleString()}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px]"
                        style={{
                          background:
                            t.successRate >= 0.95 ? "rgba(46,158,104,0.14)" : "var(--pi-gold-tint)",
                          color: t.successRate >= 0.95 ? "var(--status-online)" : "var(--pi-gold-ink)",
                        }}
                      >
                        {(t.successRate * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{t.errors}</td>
                    <td className="py-2 font-mono tabular-nums">{t.avgDurationMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
