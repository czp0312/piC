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
    const generatedSrc = fs.readFileSync(generatedHookPath, "utf8");
    expect(generatedSrc).toContain('name: "delegate_to_bot"');
    expect(generatedSrc).toContain("const BOTS_ENABLED = true;");
    expect(generatedSrc).toContain("PIC_BOTS_FILE");
    const hooksState = res.getHooksState();
    expect(hooksState.discoveredExtensions.some((e) => e.managedByPic && e.events.includes("tool_call"))).toBe(
      true,
    );
    expect(
      hooksState.discoveredExtensions.some((e) => e.managedByPic && e.events.includes("before_agent_start")),
    ).toBe(true);

    // Disabling pic-bots flips BOTS_ENABLED to false in managed extension
    store.updateAppSettings({ builtinPlugins: { "pic-bots": false } });
    res.ensureManagedExtension();
    expect(fs.readFileSync(generatedHookPath, "utf8")).toContain("const BOTS_ENABLED = false;");
    store.updateAppSettings({ builtinPlugins: { "pic-bots": true } });
    res.ensureManagedExtension();

    const projectDir = path.join(root, "proj");
    fs.mkdirSync(projectDir, { recursive: true });
    const savedSubs = res.saveSubagents(
      [
        {
          id: "sub-global",
          name: "Global Helper",
          description: "Global custom model subagent",
          scope: "user",
          model: "magpie/group/ds-flash",
          thinkingLevel: "low",
          tools: ["read", "grep"],
          systemPrompt: "Explore fast",
          includeAgentsMd: true,
          color: "#4d9abf",
        },
        {
          id: "sub-proj",
          name: "Repo Specialist",
          description: "Project scoped subagent",
          scope: "project",
          model: "magpie/group/gpt-sol",
          thinkingLevel: "high",
          tools: ["read", "edit", "bash"],
          systemPrompt: "Fix bugs carefully",
          includeAgentsMd: true,
          color: "#f09082",
        },
      ],
      projectDir,
    );
    expect(savedSubs).toHaveLength(2);
    expect(res.listSubagents()).toHaveLength(1);
    expect(res.listSubagents(projectDir).find((s) => s.id === "sub-proj")?.model).toBe(
      "magpie/group/gpt-sol",
    );
  });
});
