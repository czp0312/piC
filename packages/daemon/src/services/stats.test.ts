import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { StatsService } from "./stats.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-stats-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("StatsService", () => {
  it("aggregates token usage, cost, model breakdown, heatmap, and tool calls", () => {
    const agentDir = makeTempDir();
    const sessDir = path.join(agentDir, "sessions", "--D--app--");
    fs.mkdirSync(sessDir, { recursive: true });
    const today = new Date().toISOString().slice(0, 10);
    const tsMs = Date.now();

    const file = path.join(sessDir, "2026-12-07_s1.jsonl");
    const lines = [
      JSON.stringify({ type: "session", version: 3, id: "s1", timestamp: `${today}T08:00:00.000Z`, cwd: "D:\\app" }),
      JSON.stringify({
        type: "message",
        id: "a1",
        parentId: null,
        timestamp: `${today}T08:00:02.000Z`,
        message: {
          role: "assistant",
          provider: "anthropic",
          model: "claude-sonnet-4",
          content: [
            { type: "toolCall", id: "tc1", name: "read", arguments: { path: "a.ts" } },
            { type: "toolCall", id: "tc2", name: "bash", arguments: { command: "npm test" } },
          ],
          usage: {
            input: 1000,
            output: 200,
            cacheRead: 3000,
            cacheWrite: 0,
            totalTokens: 4200,
            cost: { total: 0.015 },
          },
          timestamp: tsMs,
        },
      }),
      JSON.stringify({
        type: "message",
        id: "t1",
        parentId: "a1",
        timestamp: `${today}T08:00:03.000Z`,
        message: { role: "toolResult", toolCallId: "tc1", toolName: "read", isError: false, durationMs: 12, timestamp: tsMs },
      }),
      JSON.stringify({
        type: "message",
        id: "t2",
        parentId: "t1",
        timestamp: `${today}T08:00:04.000Z`,
        message: { role: "toolResult", toolCallId: "tc2", toolName: "bash", isError: true, durationMs: 240, timestamp: tsMs },
      }),
    ];
    fs.writeFileSync(file, lines.join("\n") + "\n", "utf8");

    const stats = new StatsService(agentDir);
    const report = stats.getReport({ range: "30d" });
    expect(report.summary.totalTokens).toBe(4200);
    expect(report.summary.cacheHitRate).toBeCloseTo(0.75);
    expect(report.summary.totalCostUsd).toBeCloseTo(0.015);
    expect(report.summary.totalToolCalls).toBe(2);
    expect(report.summary.toolErrorRate).toBeCloseTo(0.5);
    expect(report.modelBreakdown).toHaveLength(1);
    expect(report.toolBreakdown.map((t) => t.toolName)).toContain("bash");
    expect(report.heatmap[0]?.date).toBe(today);
    expect(report.heatmap[0]?.cost).toBeCloseTo(0.015);
    expect(report.yearHeatmap?.to).toBe(today);
    expect(report.yearHeatmap?.days.find((d) => d.date === today)?.toolCalls).toBe(2);
  });
});
