import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  appendSessionNameToFile,
  cloneDiskSessionFile,
  exportTranscriptToMarkdown,
  parseSessionTranscript,
  readSessionHeaderCwd,
  rewriteSessionHeaderCwd,
  scanSessions,
} from "./session-scanner.js";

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
    expect(summaries[0]?.cwdMissing).toBe(true);

    const transcript = parseSessionTranscript(file);
    expect(transcript.name).toBe("Login Bug Fix");
    expect(transcript.model).toEqual({ provider: "anthropic", modelId: "claude-sonnet-4" });
    expect(transcript.messages.map((m) => m.id)).toEqual(["u1", "a2"]);
    expect(transcript.stats.toolCalls).toBe(1);
    expect(transcript.tree.length).toBeGreaterThan(0);
  });

  it("supports header cwd inspection/migration, offline rename, disk clone, and markdown export", () => {
    const dir = makeTempDir();
    const targetDir = path.join(dir, "valid-workspace");
    fs.mkdirSync(targetDir, { recursive: true });
    const file = path.join(dir, "orig.jsonl");
    const clonedFile = path.join(dir, "cloned.jsonl");

    const lines = [
      JSON.stringify({ type: "session", version: 3, id: "orig-1", timestamp: "2026-12-08T01:00:00.000Z", cwd: "Z:\\nonexistent\\path" }),
      JSON.stringify({ type: "message", id: "u1", parentId: null, timestamp: "2026-12-08T01:00:01.000Z", message: { role: "user", content: [{ type: "text", text: "Hello pi" }], timestamp: 1000 } }),
      JSON.stringify({ type: "message", id: "a1", parentId: "u1", timestamp: "2026-12-08T01:00:02.000Z", message: { role: "assistant", content: [{ type: "thinking", thinking: "Think step" }, { type: "text", text: "World!" }], provider: "anthropic", model: "claude-4", timestamp: 2000 } }),
    ];
    fs.writeFileSync(file, lines.join("\n") + "\n", "utf8");

    expect(readSessionHeaderCwd(file)).toBe("Z:\\nonexistent\\path");

    rewriteSessionHeaderCwd(file, targetDir);
    expect(readSessionHeaderCwd(file)).toBe(targetDir);

    appendSessionNameToFile(file, "Renamed Offline");
    const parsed = parseSessionTranscript(file);
    expect(parsed.name).toBe("Renamed Offline");
    expect(parsed.messages).toHaveLength(2);

    const cloned = cloneDiskSessionFile(file, clonedFile, { newName: "Clone Copy" });
    expect(cloned.filePath).toBe(clonedFile);
    const clonedParsed = parseSessionTranscript(clonedFile);
    expect(clonedParsed.sessionId).toBe(cloned.sessionId);
    expect(clonedParsed.name).toBe("Clone Copy");

    const md = exportTranscriptToMarkdown(parsed);
    expect(md).toContain("# Renamed Offline");
    expect(md).toContain("Hello pi");
    expect(md).toContain("World!");
  });
});
