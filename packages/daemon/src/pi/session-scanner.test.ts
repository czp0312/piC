import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseSessionTranscript, scanSessions } from "./session-scanner.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-session-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("session-scanner", () => {
  it("scans v3 session JSONL files and reconstructs active branch respecting context_edit", () => {
    const agentDir = makeTempDir();
    const sessDir = path.join(agentDir, "sessions", "--D--proj--");
    fs.mkdirSync(sessDir, { recursive: true });
    const file = path.join(sessDir, "2026-12-07T10-00-00-000Z_abc-123.jsonl");

    const lines = [
      JSON.stringify({ type: "session", version: 3, id: "abc-123", timestamp: "2026-12-07T10:00:00.000Z", cwd: "D:\\proj" }),
      JSON.stringify({ type: "message", id: "sys1", parentId: null, timestamp: "2026-12-07T10:00:01.000Z", message: { role: "system", content: "" } }),
      JSON.stringify({ type: "message", id: "u1", parentId: "sys1", timestamp: "2026-12-07T10:00:02.000Z", message: { role: "user", content: [{ type: "text", text: "Fix login bug" }], timestamp: 1000 } }),
      JSON.stringify({ type: "message", id: "a1", parentId: "u1", timestamp: "2026-12-07T10:00:03.000Z", message: { role: "assistant", content: [{ type: "text", text: "Old error" }], provider: "anthropic", model: "claude-sonnet-4", usage: { input: 100, output: 50, cacheRead: 20, cacheWrite: 0, totalTokens: 170, cost: { total: 0.01 } }, timestamp: 2000 } }),
      JSON.stringify({ type: "context_edit", id: "ce1", parentId: "a1", timestamp: "2026-12-07T10:00:04.000Z", targetId: "a1", replacement: null }),
      JSON.stringify({ type: "message", id: "a2", parentId: "ce1", timestamp: "2026-12-07T10:00:05.000Z", message: { role: "assistant", content: [{ type: "toolCall", id: "tc1", name: "read", arguments: { path: "app.ts" } }, { type: "text", text: "Fixed." }], provider: "anthropic", model: "claude-sonnet-4", usage: { input: 200, output: 80, cacheRead: 100, cacheWrite: 0, totalTokens: 380, cost: { total: 0.02 } }, timestamp: 3000 } }),
      JSON.stringify({ type: "session_info", id: "si1", parentId: "a2", timestamp: "2026-12-07T10:00:06.000Z", name: "Login Bug Fix" }),
    ];
    fs.writeFileSync(file, lines.join("\n") + "\n", "utf8");

    const summaries = scanSessions(agentDir);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.id).toBe("abc-123");
    expect(summaries[0]?.name).toBe("Login Bug Fix");
    expect(summaries[0]?.firstPrompt).toBe("Fix login bug");
    expect(summaries[0]?.totalTokens).toBe(550);

    const transcript = parseSessionTranscript(file);
    expect(transcript.name).toBe("Login Bug Fix");
    expect(transcript.model).toEqual({ provider: "anthropic", modelId: "claude-sonnet-4" });
    // system message and context-edited a1 should be excluded from messages
    expect(transcript.messages.map((m) => m.id)).toEqual(["u1", "a2"]);
    expect(transcript.stats.toolCalls).toBe(1);
    expect(transcript.tree.length).toBeGreaterThan(0);
  });
});
