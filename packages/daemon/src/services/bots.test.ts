import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../config-store.js";
import type { PiSessionRuntime } from "../pi/session-runtime.js";
import { BotService } from "./bots.js";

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
});
