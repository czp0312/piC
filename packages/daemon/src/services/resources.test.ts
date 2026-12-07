import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../config-store.js";
import { ResourceService } from "./resources.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-res-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("ResourceService", () => {
  it("manages personalization, skills, commands, memory, and generates managed Pi hook extension", () => {
    const root = makeTempDir();
    const agentDir = path.join(root, "agent");
    const dataDir = path.join(root, "pic-data");
    const store = new ConfigStore(dataDir);
    const res = new ResourceService(agentDir, store);

    res.savePersonalization("AGENTS.md", "user", "# Global Instructions");
    expect(res.readPersonalization("AGENTS.md", "user").content).toBe("# Global Instructions");

    const skill = res.saveSkill({
      name: "code-audit",
      description: "Audit TypeScript code",
      body: "## Steps\n1. Read files",
      scope: "user",
    });
    expect(fs.existsSync(skill.filePath)).toBe(true);
    expect(res.listSkills().some((s) => s.name === "code-audit")).toBe(true);

    const cmd = res.saveCommand({
      name: "review",
      description: "Review PR",
      argumentHint: "[focus]",
      body: "Review $1",
      scope: "user",
    });
    expect(fs.existsSync(cmd.filePath)).toBe(true);
    expect(res.listCommands().some((c) => c.name === "review")).toBe(true);

    res.saveMemory({ scope: "user", title: "prefs", content: "Prefer pnpm" });
    expect(res.listMemories().some((m) => m.title === "prefs")).toBe(true);

    res.saveHookRules([
      {
        id: "h1",
        name: "Block rm -rf",
        enabled: true,
        event: "tool_call",
        matcher: "bash",
        action: "confirm",
        payload: "Allow bash call?",
      },
    ]);
    const generatedHookPath = path.join(agentDir, "extensions", "pic-managed-hooks.ts");
    expect(fs.existsSync(generatedHookPath)).toBe(true);
    const hooksState = res.getHooksState();
    expect(hooksState.discoveredExtensions.some((e) => e.managedByPic && e.events.includes("tool_call"))).toBe(
      true,
    );
  });
});
