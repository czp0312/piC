import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  SubagentProfileSchema,
  type CommandTemplate,
  type HookRule,
  type MemoryEntry,
  type SkillEntry,
  type SubagentProfile,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import { readJsonFileSafe, writeJsonFileAtomic } from "../pi/pi-config.js";

export type PersonalizationFileKind = "AGENTS.md" | "SYSTEM.md" | "APPEND_SYSTEM.md";

function parseSimpleFrontmatter(raw: string): {
  meta: Record<string, string>;
  body: string;
} {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) {
    return { meta: {}, body: raw };
  }
  const meta: Record<string, string> = {};
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    let val = line.slice(colon + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }
  return { meta, body: m[2] ?? "" };
}

function buildFrontmatter(meta: Record<string, string | boolean | undefined>, body: string): string {
  const lines: string[] = ["---"];
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined || v === "") continue;
    if (typeof v === "boolean") {
      lines.push(`${k}: ${v}`);
    } else {
      const escaped = String(v).replace(/"/g, '\\"');
      lines.push(`${k}: "${escaped}"`);
    }
  }
  lines.push("---", "");
  return lines.join("\n") + body;
}

export interface DiscoveredExtensionHook {
  extensionPath: string;
  extensionName: string;
  events: string[];
  managedByPic: boolean;
}

export class ResourceService {
  constructor(
    private readonly agentDir: string,
    private readonly store: ConfigStore,
  ) {}

  // --- Personalization ---
  getPersonalizationFilePath(
    kind: PersonalizationFileKind,
    scope: "user" | "project",
    projectDir?: string,
  ): string {
    if (scope === "project") {
      if (!projectDir) throw new Error("projectDir is required for project scope");
      if (kind === "AGENTS.md") return path.join(projectDir, "AGENTS.md");
      return path.join(projectDir, ".pi", kind);
    }
    return path.join(this.agentDir, kind);
  }

  readPersonalization(
    kind: PersonalizationFileKind,
    scope: "user" | "project",
    projectDir?: string,
  ): { filePath: string; exists: boolean; content: string } {
    const filePath = this.getPersonalizationFilePath(kind, scope, projectDir);
    if (!fs.existsSync(filePath)) {
      return { filePath, exists: false, content: "" };
    }
    return { filePath, exists: true, content: fs.readFileSync(filePath, "utf8") };
  }

  savePersonalization(
    kind: PersonalizationFileKind,
    scope: "user" | "project",
    content: string,
    projectDir?: string,
  ): { filePath: string } {
    const filePath = this.getPersonalizationFilePath(kind, scope, projectDir);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
    return { filePath };
  }

  // --- Memory ---
  listMemories(projectDir?: string): MemoryEntry[] {
    const entries: MemoryEntry[] = [];
    const scanDir = (dir: string, scope: "user" | "project") => {
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith(".md")) continue;
        const full = path.join(dir, name);
        const stat = fs.statSync(full);
        if (!stat.isFile()) continue;
        entries.push({
          id: `${scope}:${name}`,
          title: name.replace(/\.md$/i, ""),
          scope,
          filePath: full,
          content: fs.readFileSync(full, "utf8"),
          updatedAt: stat.mtime.toISOString(),
        });
      }
    };

    // Context instruction files & dedicated memory folders
    for (const fileName of ["AGENTS.md", "AGENTS.override.md", "CLAUDE.md"]) {
      const userFile = path.join(this.agentDir, fileName);
      if (fs.existsSync(userFile)) {
        const stat = fs.statSync(userFile);
        entries.push({
          id: `user:${fileName}`,
          title: fileName,
          scope: "user",
          filePath: userFile,
          content: fs.readFileSync(userFile, "utf8"),
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
    scanDir(path.join(this.agentDir, "memory"), "user");

    if (projectDir) {
      for (const fileName of ["AGENTS.md", "AGENTS.override.md", "CLAUDE.md"]) {
        const projFile = path.join(projectDir, fileName);
        if (fs.existsSync(projFile)) {
          const stat = fs.statSync(projFile);
          entries.push({
            id: `project:${fileName}`,
            title: fileName,
            scope: "project",
            filePath: projFile,
            content: fs.readFileSync(projFile, "utf8"),
            updatedAt: stat.mtime.toISOString(),
          });
        }
      }
      scanDir(path.join(projectDir, ".pi", "memory"), "project");
    }

    return entries;
  }

  saveMemory(params: {
    scope: "user" | "project";
    title: string;
    content: string;
    filePath?: string;
    projectDir?: string;
  }): MemoryEntry {
    let target = params.filePath;
    if (!target) {
      const safeName =
        params.title
          .trim()
          .replace(/[^a-zA-Z0-9._-]+/g, "-")
          .replace(/^-+|-+$/g, "") || "memory";
      const fileName = safeName.endsWith(".md") ? safeName : `${safeName}.md`;
      target =
        params.scope === "project"
          ? path.join(params.projectDir || process.cwd(), ".pi", "memory", fileName)
          : path.join(this.agentDir, "memory", fileName);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, params.content, "utf8");
    const stat = fs.statSync(target);
    return {
      id: `${params.scope}:${path.basename(target)}`,
      title: path.basename(target).replace(/\.md$/i, ""),
      scope: params.scope,
      filePath: target,
      content: params.content,
      updatedAt: stat.mtime.toISOString(),
    };
  }

  deleteMemory(filePath: string): void {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  // --- Skills ---
  listSkills(projectDir?: string): SkillEntry[] {
    const locations: Array<{ dir: string; scope: SkillEntry["scope"] }> = [
      { dir: path.join(this.agentDir, "skills"), scope: "user" },
      { dir: path.join(os.homedir(), ".agents", "skills"), scope: "agents" },
    ];
    if (projectDir) {
      locations.push(
        { dir: path.join(projectDir, ".pi", "skills"), scope: "project" },
        { dir: path.join(projectDir, ".agents", "skills"), scope: "project" },
      );
    }

    const found: SkillEntry[] = [];
    const seenPaths = new Set<string>();

    const walk = (root: string, scope: SkillEntry["scope"], depth = 0) => {
      if (depth > 4 || !fs.existsSync(root)) return;
      const skillFile = path.join(root, "SKILL.md");
      if (fs.existsSync(skillFile)) {
        const canonical = path.resolve(skillFile);
        if (!seenPaths.has(canonical)) {
          seenPaths.add(canonical);
          const raw = fs.readFileSync(canonical, "utf8");
          const { meta, body } = parseSimpleFrontmatter(raw);
          const name = meta.name || path.basename(root);
          const description = meta.description || body.split(/\r?\n/).find((l) => l.trim()) || "";
          found.push({
            id: `${scope}:${name}:${canonical}`,
            name,
            description,
            scope,
            filePath: canonical,
            dirPath: path.dirname(canonical),
            disableModelInvocation: meta["disable-model-invocation"] === "true",
            license: meta.license,
            content: raw,
          });
        }
      }
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(root, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith(".git") && entry.name !== "node_modules") {
          walk(path.join(root, entry.name), scope, depth + 1);
        }
      }
    };

    for (const loc of locations) {
      walk(loc.dir, loc.scope);
    }
    return found.toSorted((a, b) => a.name.localeCompare(b.name));
  }

  saveSkill(params: {
    name: string;
    description: string;
    body: string;
    scope: "user" | "project";
    disableModelInvocation?: boolean;
    license?: string;
    projectDir?: string;
  }): SkillEntry {
    const cleanName = params.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!cleanName) throw new Error("Invalid skill name");

    const baseDir =
      params.scope === "project"
        ? path.join(params.projectDir || process.cwd(), ".pi", "skills", cleanName)
        : path.join(this.agentDir, "skills", cleanName);
    fs.mkdirSync(baseDir, { recursive: true });
    const filePath = path.join(baseDir, "SKILL.md");
    const content = buildFrontmatter(
      {
        name: cleanName,
        description: params.description.trim(),
        ...(params.license ? { license: params.license.trim() } : {}),
        ...(params.disableModelInvocation ? { "disable-model-invocation": true } : {}),
      },
      params.body,
    );
    fs.writeFileSync(filePath, content, "utf8");
    return {
      id: `${params.scope}:${cleanName}:${filePath}`,
      name: cleanName,
      description: params.description.trim(),
      scope: params.scope,
      filePath,
      dirPath: baseDir,
      disableModelInvocation: Boolean(params.disableModelInvocation),
      license: params.license,
      content,
    };
  }

  deleteSkill(dirPath: string): void {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  }

  // --- Commands (Prompt Templates) ---
  listCommands(projectDir?: string): CommandTemplate[] {
    const results: CommandTemplate[] = [];
    const scan = (dir: string, scope: "user" | "project") => {
      if (!fs.existsSync(dir)) return;
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith(".md")) continue;
        const full = path.join(dir, file);
        if (!fs.statSync(full).isFile()) continue;
        const raw = fs.readFileSync(full, "utf8");
        const { meta, body } = parseSimpleFrontmatter(raw);
        const name = path.basename(file, ".md");
        results.push({
          id: `${scope}:${name}`,
          name,
          description: meta.description || body.split(/\r?\n/).find((l) => l.trim()) || "",
          argumentHint: meta["argument-hint"],
          scope,
          filePath: full,
          body,
        });
      }
    };
    scan(path.join(this.agentDir, "prompts"), "user");
    if (projectDir) {
      scan(path.join(projectDir, ".pi", "prompts"), "project");
    }
    return results.toSorted((a, b) => a.name.localeCompare(b.name));
  }

  saveCommand(params: {
    name: string;
    description: string;
    argumentHint?: string;
    body: string;
    scope: "user" | "project";
    projectDir?: string;
  }): CommandTemplate {
    const cleanName = params.name
      .trim()
      .replace(/^\/+/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-");
    if (!cleanName) throw new Error("Invalid command name");

    const dir =
      params.scope === "project"
        ? path.join(params.projectDir || process.cwd(), ".pi", "prompts")
        : path.join(this.agentDir, "prompts");
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${cleanName}.md`);
    const content = buildFrontmatter(
      {
        description: params.description.trim(),
        "argument-hint": params.argumentHint?.trim(),
      },
      params.body,
    );
    fs.writeFileSync(filePath, content, "utf8");
    return {
      id: `${params.scope}:${cleanName}`,
      name: cleanName,
      description: params.description.trim(),
      argumentHint: params.argumentHint?.trim(),
      scope: params.scope,
      filePath,
      body: params.body,
    };
  }

  deleteCommand(filePath: string): void {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  // --- Hooks (Managed Rules + Discovered Extensions) ---
  getHooksState(projectDir?: string): {
    rules: HookRule[];
    discoveredExtensions: DiscoveredExtensionHook[];
  } {
    const rules = this.store.getHookRules();
    const discovered: DiscoveredExtensionHook[] = [];
    const scanExtensions = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = entry.isDirectory()
          ? path.join(dir, entry.name, "index.ts")
          : path.join(dir, entry.name);
        if (!fs.existsSync(full) || (!full.endsWith(".ts") && !full.endsWith(".js"))) continue;
        const src = fs.readFileSync(full, "utf8");
        const events = [...src.matchAll(/pi\.on\(\s*["']([^"']+)["']/g)].map((m) => m[1]!);
        discovered.push({
          extensionPath: full,
          extensionName: path.basename(entry.name),
          events: Array.from(new Set(events)),
          managedByPic: path.basename(full) === "pic-managed-hooks.ts",
        });
      }
    };
    scanExtensions(path.join(this.agentDir, "extensions"));
    if (projectDir) {
      scanExtensions(path.join(projectDir, ".pi", "extensions"));
    }
    return { rules, discoveredExtensions: discovered };
  }

  ensureManagedExtension(): void {
    this.syncManagedHooksExtension(this.store.getHookRules());
  }

  saveHookRules(rules: HookRule[]): HookRule[] {
    const saved = this.store.saveHookRules(rules);
    this.syncManagedHooksExtension(saved);
    return saved;
  }

  private syncManagedHooksExtension(rules: HookRule[]): void {
    const extDir = path.join(this.agentDir, "extensions");
    const targetFile = path.join(extDir, "pic-managed-hooks.ts");
    const builtinPlugins = this.store.getAppSettings().builtinPlugins ?? {};
    const modesEnabled = builtinPlugins["pic-modes"] !== false;
    const hooksEnabled = builtinPlugins["pic-hooks"] !== false;
    const botsEnabled = builtinPlugins["pic-bots"] !== false;

    if (!modesEnabled && !hooksEnabled && !botsEnabled) {
      if (fs.existsSync(targetFile)) {
        try {
          fs.unlinkSync(targetFile);
        } catch {
          // Ignore remove failure
        }
      }
      return;
    }

    const enabledRules = hooksEnabled ? rules.filter((r) => r.enabled) : [];

    fs.mkdirSync(extDir, { recursive: true });
    const serialized = JSON.stringify(enabledRules, null, 2);
    const activeRuleEvents = new Set(enabledRules.map((r) => r.event));
    if (modesEnabled) {
      activeRuleEvents.add("tool_call");
      activeRuleEvents.add("before_agent_start");
    }
    if (botsEnabled) {
      activeRuleEvents.add("before_agent_start");
    }

    const code = `// Auto-generated by piC Hook, Permission & Bot Delegation Manager. Do not edit manually.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { exec } from "node:child_process";
import fs from "node:fs";
import { Type } from "typebox";

interface ManagedRule {
  id: string;
  name: string;
  event: string;
  matcher: string;
  action: "confirm" | "block" | "notify" | "shell";
  payload: string;
}

interface SessionModeState {
  permissionMode?: "read-only" | "edit" | "auto" | "full";
  workflowMode?: "default" | "plan" | "goal";
}

interface BotSummaryRecord {
  id?: string;
  name?: string;
  role?: string;
  delegationNote?: string;
  workspaceId?: string;
  model?: string;
}

const MODES_ENABLED = ${JSON.stringify(modesEnabled)};
const BOTS_ENABLED = ${JSON.stringify(botsEnabled)};
const MAX_BOT_DELEGATION_DEPTH = 2;
const RULES: ManagedRule[] = ${serialized};
const READ_ONLY_TOOLS = new Set(["read", "grep", "find", "ls", "glob", "web_search", "web_fetch", "todo_read", "delegate_to_bot"]);
const SHELL_TOOLS = new Set(["bash", "powershell", "shell", "exec", "run_command"]);
const DESTRUCTIVE_RE = /\\b(rm\\s+-rf|rm\\s+-fr|del\\s+\\/[sfq]|rmdir\\s+\\/s|git\\s+push\\s+[^\\n]*--force|git\\s+reset\\s+--hard|git\\s+clean\\s+-fd|mkfs|format\\s+[a-z]:|drop\\s+table|shutdown|reboot)\\b/i;

function readActiveMode(): SessionModeState {
  const file = process.env.PIC_MODES_FILE;
  const sid = process.env.PIC_SESSION_ID;
  if (!file || !sid) return {};
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw) as Record<string, SessionModeState>;
    return parsed[sid] ?? {};
  } catch {
    return {};
  }
}

function readAvailableBots(excludeBotId: string): Array<{ id: string; name: string; note: string; hasWorkspace: boolean }> {
  const file = process.env.PIC_BOTS_FILE;
  if (!file) return [];
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: Array<{ id: string; name: string; note: string; hasWorkspace: boolean }> = [];
    for (const item of parsed as BotSummaryRecord[]) {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      const name = typeof item?.name === "string" ? item.name.trim() : "";
      if (!id || !name || (excludeBotId && id === excludeBotId)) continue;
      const rawNote =
        (typeof item.delegationNote === "string" && item.delegationNote.trim()) ||
        (typeof item.role === "string" && item.role.trim().split(/\\r?\\n/)[0]?.trim()) ||
        "General assistant Bot";
      out.push({
        id,
        name,
        note: rawNote.slice(0, 180),
        hasWorkspace: Boolean(typeof item.workspaceId === "string" && item.workspaceId.trim()),
      });
    }
    return out;
  } catch {
    return [];
  }
}

function isIdentChar(ch: string): boolean {
  return /[A-Za-z0-9_-]/.test(ch);
}

function detectMentionedBots(promptText: string, bots: Array<{ name: string }>): string[] {
  if (!promptText || !promptText.includes("@") || bots.length === 0) return [];
  const lowerPrompt = promptText.toLowerCase();
  const sorted = [...bots].sort((a, b) => b.name.length - a.name.length);
  const matched: string[] = [];
  for (const bot of sorted) {
    const token = "@" + bot.name.toLowerCase();
    let from = 0;
    while (from < lowerPrompt.length) {
      const idx = lowerPrompt.indexOf(token, from);
      if (idx === -1) break;
      const before = idx > 0 ? lowerPrompt[idx - 1] ?? "" : "";
      const afterIdx = idx + token.length;
      const after = afterIdx < lowerPrompt.length ? lowerPrompt[afterIdx] ?? "" : "";
      if ((!before || !isIdentChar(before)) && (!after || !isIdentChar(after))) {
        if (!matched.includes(bot.name)) matched.push(bot.name);
        break;
      }
      from = idx + 1;
    }
  }
  return matched;
}

function isReadOnlyAllowed(toolName: string): boolean {
  const lower = toolName.toLowerCase();
  return READ_ONLY_TOOLS.has(lower) || lower.startsWith("read_") || lower.startsWith("list_") || lower.startsWith("get_");
}

function matches(pattern: string, target: string): boolean {
  if (!pattern || pattern === "*") return true;
  try {
    return new RegExp(pattern, "i").test(target);
  } catch {
    return target.toLowerCase().includes(pattern.toLowerCase());
  }
}

export default function (pi: ExtensionAPI) {
  const daemonUrl = (process.env.PIC_DAEMON_URL || "").trim();
  const daemonToken = (process.env.PIC_DAEMON_TOKEN || "").trim();
  const botsFile = (process.env.PIC_BOTS_FILE || "").trim();
  const callerBotId = (process.env.PIC_BOT_ID || "").trim();
  const rawDepth = Number.parseInt(process.env.PIC_BOT_DELEGATION_DEPTH || "0", 10);
  const delegationDepth = Number.isFinite(rawDepth) && rawDepth >= 0 ? rawDepth : 0;
  const canDelegateBots = Boolean(
    BOTS_ENABLED && daemonUrl && daemonToken && botsFile && delegationDepth < MAX_BOT_DELEGATION_DEPTH,
  );

  if (canDelegateBots) {
    pi.registerTool({
      name: "delegate_to_bot",
      label: "Delegate to Bot",
      description:
        "Delegate a subtask to a configured piC Bot by name or id (for example 'Ally'). Runs the Bot in an independent subtask session with its own persona, private skills, long-term memory, and configured model, then returns its final response.",
      promptSnippet:
        "Delegate a subtask to a named piC Bot (e.g., Ally) in an independent subtask session",
      promptGuidelines: [
        "Use delegate_to_bot when the user asks a named piC Bot (in natural language such as '请让 ally 帮我做...' / 'ask Ally to...' or via '@BotName') to handle or assist with a task.",
      ],
      parameters: Type.Object({
        bot: Type.String({
          description: "Target Bot name or id (e.g. 'Ally' or 'primary').",
        }),
        task: Type.String({
          description: "Clear, self-contained instructions for the Bot to execute.",
        }),
        context: Type.Optional(
          Type.String({
            description:
              "Optional relevant background context, file paths, or constraints from the current conversation.",
          }),
        ),
        cwd: Type.Optional(
          Type.String({
            description:
              "Optional working directory override. Omit to use the Bot's configured workspace or the current session directory.",
          }),
        ),
      }),
      async execute(_toolCallId, params, signal, onUpdate, ctx) {
        const targetBot = String(params.bot ?? "").trim();
        const task = String(params.task ?? "").trim();
        if (!targetBot || !task) {
          return {
            content: [{ type: "text", text: "Error: both 'bot' and 'task' are required." }],
            details: { error: "invalid_arguments" },
            isError: true,
          };
        }

        onUpdate?.({
          content: [{ type: "text", text: \`Delegating subtask to \${targetBot}...\` }],
          details: { bot: targetBot, status: "running" },
        });

        const res = await fetch(\`\${daemonUrl}/api/internal/bots/delegate\`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: \`Bearer \${daemonToken}\`,
          },
          body: JSON.stringify({
            bot: targetBot,
            task,
            context: typeof params.context === "string" ? params.context : undefined,
            cwd: typeof params.cwd === "string" && params.cwd.trim() ? params.cwd.trim() : undefined,
            callerCwd: ctx?.cwd || process.cwd(),
            parentSessionId: process.env.PIC_SESSION_ID || undefined,
            callerBotId: callerBotId || undefined,
            depth: delegationDepth,
          }),
          signal,
        });

        const payload = (await res.json().catch(() => ({}))) as {
          botId?: string;
          botName?: string;
          sessionId?: string;
          cwd?: string;
          outputText?: string;
          error?: string;
        };

        if (!res.ok) {
          return {
            content: [
              {
                type: "text",
                text: \`Bot delegation failed (\${res.status}): \${payload.error || res.statusText}\`,
              },
            ],
            details: { bot: targetBot, status: res.status, error: payload.error || res.statusText },
            isError: true,
          };
        }

        const botLabel = payload.botName || targetBot;
        const output = (payload.outputText || "").trim() || "(Bot completed with empty output)";
        return {
          content: [{ type: "text", text: \`[Bot: \${botLabel}]\\n\${output}\` }],
          details: {
            botId: payload.botId,
            botName: botLabel,
            sessionId: payload.sessionId,
            cwd: payload.cwd,
          },
        };
      },
    });
  }

  const handleEvent = async (
    ev: string,
    event: Record<string, unknown>,
    ctx: {
      ui: {
        notify: (msg: string, level: "info" | "warning" | "error") => void;
        confirm: (title: string, msg: string) => Promise<boolean>;
      };
    },
  ) => {
    const mode = readActiveMode();

    if (ev === "before_agent_start") {
      const currentSys = typeof event.systemPrompt === "string" ? event.systemPrompt : "";
      if (currentSys) {
        const additions: string[] = [];
        if (MODES_ENABLED && mode.workflowMode === "plan") {
          additions.push(
            "[piC Plan Mode Active]\\nYou are in Read-Only Plan Mode. Inspect the repository using read-only tools, clarify any ambiguities, and produce a concrete step-by-step plan without modifying files or running mutating commands.",
          );
        } else if (MODES_ENABLED && mode.workflowMode === "goal") {
          additions.push(
            "[piC Goal Mode Active]\\nDefine clear, verifiable acceptance criteria first, execute milestones methodically, run relevant tests/checks to verify each step, and iterate until every goal is verified complete.",
          );
        }

        if (canDelegateBots) {
          const availableBots = readAvailableBots(callerBotId);
          if (availableBots.length > 0) {
            const botLines = availableBots.map(
              (b) => \`- \${b.name} (id: \${b.id}): \${b.note}\`,
            );
            const userPrompt = typeof event.prompt === "string" ? event.prompt : "";
            const mentioned = detectMentionedBots(userPrompt, availableBots);
            const blockLines = [
              "[piC Bots Available for Delegation]",
              "You can delegate subtasks to configured piC Bots using the delegate_to_bot tool. Each Bot runs in an independent subtask session with its own persona, skills, long-term memory, and configured model.",
              "Available Bots:",
              ...botLines,
              "When the user asks (in natural language like '请让 ally 帮我做...' / 'ask Ally to...' or with '@BotName') for a specific Bot to perform or assist with a task, call delegate_to_bot with that Bot's name and a clear self-contained task description, then present or synthesize the Bot's result cleanly.",
            ];
            if (mentioned.length > 0) {
              blockLines.push(
                \`Explicitly mentioned with @ in this user message: \${mentioned.join(", ")}. Prefer delegating the requested work to the mentioned Bot(s) via delegate_to_bot.\`,
              );
            }
            additions.push(blockLines.join("\\n"));
          }
        }

        if (additions.length > 0) {
          return {
            systemPrompt: currentSys + "\\n\\n" + additions.join("\\n\\n"),
          };
        }
      }
    }

    const toolName = typeof event.toolName === "string" ? event.toolName : "";

    if (MODES_ENABLED && ev === "tool_call" && toolName) {
      const lowerTool = toolName.toLowerCase();
      if (mode.permissionMode === "read-only" || mode.workflowMode === "plan") {
        if (!isReadOnlyAllowed(toolName)) {
          return {
            block: true,
            reason: "Blocked by Read-Only / Plan mode. Switch permission or workflow mode to modify files or execute commands.",
          };
        }
      } else if (mode.permissionMode === "edit" && SHELL_TOOLS.has(lowerTool)) {
        const inputObj = (event.input && typeof event.input === "object" ? event.input : {}) as Record<string, unknown>;
        const cmdText = String(inputObj.command ?? inputObj.cmd ?? "").slice(0, 240);
        const ok = await ctx.ui.confirm(
          "确认执行终端命令",
          cmdText ? \`当前处于「编辑」权限模式，是否允许执行:\\n\${cmdText}\` : \`允许执行工具 \${toolName}？\`,
        );
        if (!ok) return { block: true, reason: "Command execution declined in Edit mode" };
      } else if ((mode.permissionMode === "auto" || !mode.permissionMode) && SHELL_TOOLS.has(lowerTool)) {
        const inputObj = (event.input && typeof event.input === "object" ? event.input : {}) as Record<string, unknown>;
        const cmdText = String(inputObj.command ?? inputObj.cmd ?? "");
        if (DESTRUCTIVE_RE.test(cmdText)) {
          const ok = await ctx.ui.confirm(
            "确认高风险操作",
            \`检测到高风险命令，是否允许继续？\\n\${cmdText.slice(0, 240)}\`,
          );
          if (!ok) return { block: true, reason: "High-risk command declined in Auto mode" };
        }
      }
    }

    for (const rule of RULES) {
      if (rule.event !== ev) continue;
      if (toolName && !matches(rule.matcher, toolName)) continue;

      if (rule.action === "notify") {
        ctx.ui.notify(rule.payload || \`Hook triggered: \${rule.name}\`, "info");
      } else if (rule.action === "block" && ev === "tool_call") {
        return { block: true, reason: rule.payload || \`Blocked by hook: \${rule.name}\` };
      } else if (rule.action === "confirm" && ev === "tool_call") {
        const ok = await ctx.ui.confirm(
          rule.name,
          rule.payload || \`Allow \${toolName || "operation"}?\`,
        );
        if (!ok) return { block: true, reason: \`Denied by user (\${rule.name})\` };
      } else if (rule.action === "shell" && rule.payload) {
        exec(rule.payload, { windowsHide: true });
      }
    }
  };

${Array.from(activeRuleEvents)
  .map(
    (ev) =>
      `  pi.on(${JSON.stringify(ev)}, async (event, ctx) => handleEvent(${JSON.stringify(ev)}, event as unknown as Record<string, unknown>, ctx));`,
  )
  .join("\n")}
}
`;
    fs.writeFileSync(targetFile, code, "utf8");
  }

  // --- Subagents (Global + Project-scoped) ---
  private projectSubagentsPath(projectDir: string): string {
    return path.join(projectDir, ".pi", "subagents.json");
  }

  listSubagents(projectDir?: string): SubagentProfile[] {
    const userList = this.store.getSubagents().map((s) => ({ ...s, scope: "user" as const }));
    if (!projectDir) return userList;

    const projFile = this.projectSubagentsPath(projectDir);
    const raw = readJsonFileSafe<unknown[]>(projFile, []);
    const projectList = Array.isArray(raw)
      ? raw
          .map((item) => SubagentProfileSchema.safeParse(item))
          .filter((r): r is { success: true; data: SubagentProfile } => r.success)
          .map((r) => ({ ...r.data, scope: "project" as const }))
      : [];
    return [...userList, ...projectList];
  }

  saveSubagents(profiles: SubagentProfile[], projectDir?: string): SubagentProfile[] {
    const userProfiles = profiles
      .filter((p) => p.scope !== "project")
      .map((p) => ({ ...p, scope: "user" as const }));
    this.store.saveSubagents(userProfiles);

    if (projectDir) {
      const projProfiles = profiles
        .filter((p) => p.scope === "project")
        .map((p) => SubagentProfileSchema.parse({ ...p, scope: "project" }));
      const projFile = this.projectSubagentsPath(projectDir);
      if (projProfiles.length > 0) {
        writeJsonFileAtomic(projFile, projProfiles);
      } else if (fs.existsSync(projFile)) {
        fs.unlinkSync(projFile);
      }
    }
    return this.listSubagents(projectDir);
  }
}
