import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../config-store.js";
import type { PiSessionRuntime } from "../pi/session-runtime.js";
import { BotService, MAX_BOT_DELEGATION_DEPTH } from "./bots.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-bots-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("BotService", () => {
  it("initializes built-in primary Ally bot, manages memories/skills, and writes prompt markdown", () => {
    const dataDir = makeTempDir();
    const store = new ConfigStore(dataDir);
    const service = new BotService(
      store,
      {} as PiSessionRuntime,
      () => undefined,
    );

    const initial = service.listBots();
    expect(initial).toHaveLength(1);
    expect(initial[0]?.id).toBe("primary");
    expect(initial[0]?.name).toBe("Ally");

    // Primary bot cannot be deleted
    expect(() => service.deleteBot("primary")).toThrow(/cannot be deleted/i);

    const custom = service.upsertBot({
      name: "Code Reviewer",
      role: "Inspect diffs carefully.",
      portrait: "diamond",
      color: "#4D9ABF",
    });
    expect(service.listBots()).toHaveLength(2);

    service.upsertMemory(custom.id, {
      category: "rules",
      summary: "Never mutate references/",
      detail: "Strict repository policy",
      importance: 5,
      pinned: true,
    });
    service.upsertSkill(custom.id, {
      name: "pr-checklist",
      description: "Verify build and tests",
      body: "Always run pnpm test before sign-off.",
      enabled: true,
    });

    const latest = service.getBot(custom.id)!;
    const promptFile = service.writeBotPromptFile(latest);
    expect(promptFile).toBeTruthy();
    const content = fs.readFileSync(promptFile!, "utf8");
    expect(content).toContain("# Bot Persona: Code Reviewer");
    expect(content).toContain("Never mutate references/");
    expect(content).toContain("### Skill: pr-checklist");

    service.deleteBot(custom.id);
    expect(service.listBots()).toHaveLength(1);
  });

  it("tracks multiple sessions per bot across resets, projects, and branches", () => {
    const dataDir = makeTempDir();
    const store = new ConfigStore(dataDir);
    const service = new BotService(store, {} as PiSessionRuntime, () => undefined);

    service.registerBotSession("primary", "sess-a");
    service.registerBotSession("primary", "sess-b");
    service.registerBotSession("primary", "sess-a");

    const updated = service.getBot("primary")!;
    expect(updated.sessionIds).toEqual(["sess-a", "sess-b"]);
    expect(service.findBotIdBySessionId("sess-a")).toBe("primary");
    expect(service.findBotIdBySessionId("sess-b")).toBe("primary");
    expect(service.findBotIdBySessionId("unknown")).toBeUndefined();
  });

  it("resolves bots by name/@mention/id and delegates independent subtasks with safety guards", async () => {
    const root = makeTempDir();
    const dataDir = path.join(root, "pic-data");
    const callerDir = path.join(root, "caller-proj");
    const botWsDir = path.join(root, "reviewer-ws");
    fs.mkdirSync(callerDir, { recursive: true });
    fs.mkdirSync(botWsDir, { recursive: true });

    const store = new ConfigStore(dataDir);
    const calls: Array<Parameters<PiSessionRuntime["runHeadlessPrompt"]>[0]> = [];
    const mockRuntime = {
      runHeadlessPrompt: async (params: Parameters<PiSessionRuntime["runHeadlessPrompt"]>[0]) => {
        calls.push(params);
        return {
          sessionId: `sub-${calls.length}`,
          outputText: `Done by ${params.botId}`,
        };
      },
    } as unknown as PiSessionRuntime;

    const service = new BotService(store, mockRuntime, (wsId) =>
      wsId === "ws-rev"
        ? {
            id: "ws-rev",
            name: "Reviewer Repo",
            path: botWsDir,
            hostKind: "local",
            pinned: false,
            archived: false,
            trusted: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        : undefined,
    );

    const reviewer = service.upsertBot({
      name: "Code Reviewer",
      role: "Review diffs strictly.",
      model: "openai/gpt-5",
      thinkingLevel: "high",
      permissionMode: "edit",
      workspaceId: "ws-rev",
    });

    // Case-insensitive & @-mention lookup
    expect(service.findBotByNameOrId("@ally").bot?.id).toBe("primary");
    expect(service.findBotByNameOrId("primary").bot?.name).toBe("Ally");
    expect(service.findBotByNameOrId("reviewer").bot?.id).toBe(reviewer.id);

    // Delegate to Ally (no workspace -> uses callerCwd, independent noSession run)
    const allyRes = await service.delegateTask({
      botRef: "@ally",
      task: "Summarize README.md",
      context: "Focus on setup steps",
      callerCwd: callerDir,
    });
    expect(allyRes.botId).toBe("primary");
    expect(allyRes.botName).toBe("Ally");
    expect(allyRes.cwd).toBe(callerDir);
    expect(allyRes.outputText).toBe("Done by primary");
    expect(calls[0]?.noSession).toBe(true);
    expect(calls[0]?.delegationDepth).toBe(1);
    expect(calls[0]?.appendSystemPromptPath).toBeTruthy();
    expect(calls[0]?.prompt).toContain("Summarize README.md");
    expect(calls[0]?.prompt).toContain("Focus on setup steps");
    // Must not pollute Ally's mainSessionId
    expect(service.getBot("primary")?.mainSessionId).toBeUndefined();

    // Delegate to Reviewer when parent session is in plan mode -> clamps permissionMode to read-only
    store.saveSessionMode("parent-plan-sess", { permissionMode: "auto", workflowMode: "plan" });
    const revRes = await service.delegateTask({
      botRef: "Code Reviewer",
      task: "Inspect auth.ts",
      callerCwd: callerDir,
      parentSessionId: "parent-plan-sess",
    });
    expect(revRes.cwd).toBe(botWsDir);
    expect(calls[1]?.model).toBe("openai/gpt-5");
    expect(calls[1]?.thinkingLevel).toBe("high");
    expect(calls[1]?.permissionMode).toBe("read-only");

    // Self-delegation guard
    await expect(
      service.delegateTask({
        botRef: "Ally",
        task: "Loop forever",
        callerBotId: "primary",
      }),
    ).rejects.toThrow(/Cannot delegate to yourself/i);

    // Depth guard
    await expect(
      service.delegateTask({
        botRef: "Ally",
        task: "Too deep",
        depth: MAX_BOT_DELEGATION_DEPTH,
      }),
    ).rejects.toThrow(/Maximum Bot delegation depth/i);
  });
});
