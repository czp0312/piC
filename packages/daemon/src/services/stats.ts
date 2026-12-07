import fs from "node:fs";
import path from "node:path";
import type { UsageStatsReport } from "@pic/protocol";

interface CachedFileStats {
  mtimeMs: number;
  dayEvents: Array<{
    date: string;
    tokens: number;
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    cost: number;
    messages: number;
    model?: string;
    provider?: string;
  }>;
  toolEvents: Array<{
    date: string;
    toolName: string;
    isError: boolean;
    durationMs?: number;
  }>;
}

export class StatsService {
  private fileCache = new Map<string, CachedFileStats>();

  constructor(private readonly agentDir: string) {}

  getReport(options?: {
    range?: "7d" | "30d" | "90d" | "all";
    sessionsDir?: string;
  }): UsageStatsReport {
    const range = options?.range ?? "30d";
    const root = options?.sessionsDir || path.join(this.agentDir, "sessions");
    const files = this.collectJsonlFiles(root);

    const cutoffMs = this.computeCutoffMs(range);

    const now = new Date();
    const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const todayIso = new Date(todayUtcMs).toISOString().slice(0, 10);
    const weekdayFromMon = (new Date(todayUtcMs).getUTCDay() + 6) % 7;
    const thisMondayMs = todayUtcMs - weekdayFromMon * 86_400_000;
    const yearFromMs = thisMondayMs - 52 * 7 * 86_400_000;
    const yearFromIso = new Date(yearFromMs).toISOString().slice(0, 10);
    const fileScanCutoffMs = cutoffMs > 0 ? Math.min(cutoffMs, yearFromMs) : 0;

    let totalMessages = 0;
    let totalInput = 0;
    let totalOutput = 0;
    let totalCacheRead = 0;
    let totalCacheWrite = 0;
    let totalCost = 0;
    let totalToolCalls = 0;
    let totalToolErrors = 0;
    let activeSessions = 0;

    const dailyMap = new Map<
      string,
      {
        date: string;
        input: number;
        output: number;
        cacheRead: number;
        tokens: number;
        cost: number;
        messages: number;
        toolCalls: number;
      }
    >();
    const yearMap = new Map<
      string,
      {
        date: string;
        tokens: number;
        messages: number;
        cost: number;
        toolCalls: number;
      }
    >();
    const modelMap = new Map<
      string,
      { model: string; provider: string; tokens: number; cost: number; messages: number }
    >();
    const toolMap = new Map<
      string,
      { toolName: string; calls: number; errors: number; durationSum: number; durationCount: number }
    >();

    for (const file of files) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(file);
      } catch {
        continue;
      }
      if (fileScanCutoffMs > 0 && stat.mtimeMs < fileScanCutoffMs) {
        // Fast skip files untouched before cutoff / 53-week window
        continue;
      }

      const parsed = this.parseFileWithCache(file, stat.mtimeMs);
      let fileMatched = false;

      for (const ev of parsed.dayEvents) {
        const tsMs = Date.parse(ev.date);
        if (tsMs >= yearFromMs) {
          const yd = yearMap.get(ev.date) ?? {
            date: ev.date,
            tokens: 0,
            messages: 0,
            cost: 0,
            toolCalls: 0,
          };
          yd.tokens += ev.tokens;
          yd.messages += ev.messages;
          yd.cost += ev.cost;
          yearMap.set(ev.date, yd);
        }

        if (cutoffMs > 0 && tsMs < cutoffMs) continue;
        fileMatched = true;

        totalMessages += ev.messages;
        totalInput += ev.input;
        totalOutput += ev.output;
        totalCacheRead += ev.cacheRead;
        totalCacheWrite += ev.cacheWrite;
        totalCost += ev.cost;

        const day = dailyMap.get(ev.date) ?? {
          date: ev.date,
          input: 0,
          output: 0,
          cacheRead: 0,
          tokens: 0,
          cost: 0,
          messages: 0,
          toolCalls: 0,
        };
        day.input += ev.input;
        day.output += ev.output;
        day.cacheRead += ev.cacheRead;
        day.tokens += ev.tokens;
        day.cost += ev.cost;
        day.messages += ev.messages;
        dailyMap.set(ev.date, day);

        if (ev.model) {
          const provider = ev.provider || "unknown";
          const key = `${provider}/${ev.model}`;
          const m = modelMap.get(key) ?? {
            model: ev.model,
            provider,
            tokens: 0,
            cost: 0,
            messages: 0,
          };
          m.tokens += ev.tokens;
          m.cost += ev.cost;
          m.messages += ev.messages;
          modelMap.set(key, m);
        }
      }

      for (const tv of parsed.toolEvents) {
        const tsMs = Date.parse(tv.date);
        if (tsMs >= yearFromMs) {
          const yd = yearMap.get(tv.date) ?? {
            date: tv.date,
            tokens: 0,
            messages: 0,
            cost: 0,
            toolCalls: 0,
          };
          yd.toolCalls += 1;
          yearMap.set(tv.date, yd);
        }

        if (cutoffMs > 0 && tsMs < cutoffMs) continue;
        fileMatched = true;
        totalToolCalls += 1;
        if (tv.isError) totalToolErrors += 1;

        const day = dailyMap.get(tv.date) ?? {
          date: tv.date,
          input: 0,
          output: 0,
          cacheRead: 0,
          tokens: 0,
          cost: 0,
          messages: 0,
          toolCalls: 0,
        };
        day.toolCalls += 1;
        dailyMap.set(tv.date, day);

        const t = toolMap.get(tv.toolName) ?? {
          toolName: tv.toolName,
          calls: 0,
          errors: 0,
          durationSum: 0,
          durationCount: 0,
        };
        t.calls += 1;
        if (tv.isError) t.errors += 1;
        if (typeof tv.durationMs === "number" && tv.durationMs >= 0) {
          t.durationSum += tv.durationMs;
          t.durationCount += 1;
        }
        toolMap.set(tv.toolName, t);
      }

      if (fileMatched) activeSessions += 1;
    }

    const totalTokens = totalInput + totalOutput + totalCacheRead + totalCacheWrite;
    const cacheDenominator = totalInput + totalCacheRead;
    const cacheHitRate = cacheDenominator > 0 ? totalCacheRead / cacheDenominator : 0;
    const toolErrorRate = totalToolCalls > 0 ? totalToolErrors / totalToolCalls : 0;

    const sortedDays = Array.from(dailyMap.values()).toSorted((a, b) => a.date.localeCompare(b.date));
    const sortedYearDays = Array.from(yearMap.values()).toSorted((a, b) => a.date.localeCompare(b.date));

    return {
      range,
      generatedAt: new Date().toISOString(),
      summary: {
        totalSessions: activeSessions,
        totalMessages,
        totalTokens,
        inputTokens: totalInput,
        outputTokens: totalOutput,
        cacheReadTokens: totalCacheRead,
        cacheWriteTokens: totalCacheWrite,
        cacheHitRate,
        totalCostUsd: totalCost,
        totalToolCalls,
        toolErrorRate,
        activeDays: sortedDays.length,
      },
      heatmap: sortedDays.map((d) => ({
        date: d.date,
        tokens: d.tokens,
        messages: d.messages,
        cost: d.cost,
        toolCalls: d.toolCalls,
      })),
      yearHeatmap: {
        from: yearFromIso,
        to: todayIso,
        days: sortedYearDays,
      },
      dailyTrend: sortedDays.map((d) => ({
        date: d.date,
        input: d.input,
        output: d.output,
        cacheRead: d.cacheRead,
        total: d.tokens,
        cost: d.cost,
      })),
      modelBreakdown: Array.from(modelMap.values()).toSorted((a, b) => b.tokens - a.tokens),
      toolBreakdown: Array.from(toolMap.values())
        .map((t) => ({
          toolName: t.toolName,
          calls: t.calls,
          errors: t.errors,
          successRate: t.calls > 0 ? (t.calls - t.errors) / t.calls : 1,
          avgDurationMs: t.durationCount > 0 ? Math.round(t.durationSum / t.durationCount) : 0,
        }))
        .toSorted((a, b) => b.calls - a.calls),
    };
  }

  private computeCutoffMs(range: "7d" | "30d" | "90d" | "all"): number {
    if (range === "all") return 0;
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
    return Date.now() - days * 86_400_000;
  }

  private collectJsonlFiles(rootDir: string): string[] {
    if (!fs.existsSync(rootDir)) return [];
    const results: string[] = [];
    const stack = [rootDir];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.isFile() && entry.name.endsWith(".jsonl")) results.push(full);
      }
    }
    return results;
  }

  private parseFileWithCache(filePath: string, mtimeMs: number): CachedFileStats {
    const existing = this.fileCache.get(filePath);
    if (existing && existing.mtimeMs === mtimeMs) {
      return existing;
    }

    const dayEvents: CachedFileStats["dayEvents"] = [];
    const toolEvents: CachedFileStats["toolEvents"] = [];
    const toolCallNames = new Map<string, string>();
    const raw = fs.readFileSync(filePath, "utf8");

    for (const rawLine of raw.split(/\n/)) {
      const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
      if (!line) continue;
      let entry: Record<string, unknown>;
      try {
        entry = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }

      const iso = typeof entry.timestamp === "string" ? entry.timestamp : new Date(mtimeMs).toISOString();
      const date = iso.slice(0, 10);

      if ((entry.type === "usage" || entry.type === "compaction" || entry.type === "branch_summary") && entry.usage) {
        const u = entry.usage as Record<string, unknown>;
        const input = Number(u.input ?? 0);
        const output = Number(u.output ?? 0);
        const cacheRead = Number(u.cacheRead ?? 0);
        const cacheWrite = Number(u.cacheWrite ?? 0);
        const total = Number(u.totalTokens ?? input + output + cacheRead + cacheWrite);
        const costObj = (u.cost as Record<string, unknown> | undefined) ?? {};
        dayEvents.push({
          date,
          input,
          output,
          cacheRead,
          cacheWrite,
          tokens: total,
          cost: Number(costObj.total ?? 0),
          messages: 0,
          model: typeof entry.model === "string" ? entry.model : undefined,
          provider: typeof entry.provider === "string" ? entry.provider : undefined,
        });
      } else if (entry.type === "message" && entry.message) {
        const msg = entry.message as Record<string, unknown>;
        const role = String(msg.role ?? "");
        if (role === "system") continue;

        const msgDate =
          typeof msg.timestamp === "number" && msg.timestamp > 0
            ? new Date(msg.timestamp).toISOString().slice(0, 10)
            : date;

        const u = msg.usage as Record<string, unknown> | undefined;
        const input = Number(u?.input ?? 0);
        const output = Number(u?.output ?? 0);
        const cacheRead = Number(u?.cacheRead ?? 0);
        const cacheWrite = Number(u?.cacheWrite ?? 0);
        const total = Number(u?.totalTokens ?? input + output + cacheRead + cacheWrite);
        const costObj = (u?.cost as Record<string, unknown> | undefined) ?? {};

        dayEvents.push({
          date: msgDate,
          input,
          output,
          cacheRead,
          cacheWrite,
          tokens: total,
          cost: Number(costObj.total ?? 0),
          messages: 1,
          model: typeof msg.model === "string" ? msg.model : undefined,
          provider: typeof msg.provider === "string" ? msg.provider : undefined,
        });

        if (role === "assistant" && Array.isArray(msg.content)) {
          for (const block of msg.content as Array<Record<string, unknown>>) {
            if (block.type === "toolCall" && typeof block.id === "string" && typeof block.name === "string") {
              toolCallNames.set(block.id, block.name);
            }
          }
        } else if (role === "toolResult") {
          const toolName =
            (typeof msg.toolName === "string" && msg.toolName) ||
            (typeof msg.toolCallId === "string" ? toolCallNames.get(msg.toolCallId) : undefined) ||
            "unknown";
          toolEvents.push({
            date: msgDate,
            toolName,
            isError: Boolean(msg.isError),
            durationMs: typeof msg.durationMs === "number" ? msg.durationMs : undefined,
          });
        }
      }
    }

    const result: CachedFileStats = { mtimeMs, dayEvents, toolEvents };
    this.fileCache.set(filePath, result);
    return result;
  }
}
