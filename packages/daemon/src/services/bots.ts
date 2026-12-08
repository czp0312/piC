import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  BotMemoryItemSchema,
  BotProfileSchema,
  BotSkillItemSchema,
  type BotMemoryItem,
  type BotProfile,
  type PermissionMode,
  type ThinkingLevel,
  type WorkspaceEntry,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import type { PiSessionRuntime } from "../pi/session-runtime.js";

export const MAX_BOT_DELEGATION_DEPTH = 2;

export interface BotDelegationResult {
  botId: string;
  botName: string;
  sessionId: string;
  sessionFile?: string;
  cwd: string;
  outputText: string;
}

export class BotService {
  private readonly listeners = new Set<(bots: BotProfile[]) => void>();

  constructor(
    private readonly store: ConfigStore,
    private readonly runtime: PiSessionRuntime,
    private readonly resolveWorkspace: (id: string) => WorkspaceEntry | undefined,
    private readonly onChanged?: (bots: BotProfile[]) => void,
  ) {}

  onBotsChanged(listener: (bots: BotProfile[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChanged(bots: BotProfile[]): void {
    this.onChanged?.(bots);
    for (const fn of this.listeners) fn(bots);
  }

  listBots(): BotProfile[] {
    return this.store.getBots();
  }

  getBot(botId: string): BotProfile | undefined {
    return this.store.getBots().find((b) => b.id === botId);
  }

  findBotByNameOrId(ref: string): { bot?: BotProfile; ambiguous?: BotProfile[] } {
    const cleaned = ref.trim().replace(/^@+/, "").trim();
    if (!cleaned) return {};
    const bots = this.store.getBots();
    const byId = bots.find((b) => b.id === cleaned);
    if (byId) return { bot: byId };

    const needle = cleaned.toLowerCase();
    const exactName = bots.filter((b) => b.name.trim().toLowerCase() === needle);
    if (exactName.length === 1) return { bot: exactName[0] };
    if (exactName.length > 1) return { ambiguous: exactName };

    const partial = bots.filter((b) => b.name.trim().toLowerCase().includes(needle));
    if (partial.length === 1) return { bot: partial[0] };
    if (partial.length > 1) return { ambiguous: partial };
    return {};
  }

  findBotIdBySessionId(sessionId: string): string | undefined {
    return this.store
      .getBots()
      .find((b) => b.mainSessionId === sessionId || b.sessionIds.includes(sessionId))?.id;
  }

  getBotPromptPath(botId: string): string | undefined {
    const bot = this.getBot(botId);
    if (!bot) return undefined;
    return this.writeBotPromptFile(bot);
  }

  registerBotSession(botId: string, sessionId: string): void {
    if (!botId || !sessionId) return;
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) return;
    if (bot.sessionIds[0] === sessionId) return;
    const nextIds = [sessionId, ...bot.sessionIds.filter((id) => id !== sessionId)].slice(0, 100);
    const nextBots = bots.map((b) =>
      b.id === botId
        ? BotProfileSchema.parse({
            ...b,
            sessionIds: nextIds,
            updatedAt: new Date().toISOString(),
          })
        : b,
    );
    this.store.saveBots(nextBots);
    this.emitChanged(nextBots);
  }

  upsertBot(input: {
    id?: string;
    name: string;
    role?: string;
    portrait?: BotProfile["portrait"];
    color?: string;
    delegationNote?: string;
    memoryEnabled?: boolean;
    workspaceId?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    permissionMode?: PermissionMode;
  }): BotProfile {
    const bots = this.store.getBots();
    const now = new Date().toISOString();
    const existing = input.id ? bots.find((b) => b.id === input.id) : undefined;

    if (existing) {
      const updated = BotProfileSchema.parse({
        ...existing,
        name: input.name.trim() || existing.name,
        role: input.role ?? existing.role,
        portrait: input.portrait ?? existing.portrait,
        color: input.color ?? existing.color,
        delegationNote: input.delegationNote ?? existing.delegationNote,
        memoryEnabled: input.memoryEnabled ?? existing.memoryEnabled,
        workspaceId: input.workspaceId === "" ? undefined : input.workspaceId ?? existing.workspaceId,
        model: input.model === "" ? undefined : input.model ?? existing.model,
        thinkingLevel: input.thinkingLevel ?? existing.thinkingLevel,
        permissionMode: input.permissionMode ?? existing.permissionMode,
        updatedAt: now,
      });
      const next = bots.map((b) => (b.id === updated.id ? updated : b));
      this.store.saveBots(next);
      this.writeBotPromptFile(updated);
      this.emitChanged(next);
      return updated;
    }

    const created = BotProfileSchema.parse({
      id: crypto.randomUUID(),
      name: input.name.trim() || "New Bot",
      role: input.role ?? "",
      portrait: input.portrait ?? "cushion",
      color: input.color ?? "#5b8bd9",
      delegationNote: input.delegationNote ?? "",
      primary: false,
      memoryEnabled: input.memoryEnabled ?? true,
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      ...(input.model ? { model: input.model } : {}),
      ...(input.thinkingLevel ? { thinkingLevel: input.thinkingLevel } : {}),
      ...(input.permissionMode ? { permissionMode: input.permissionMode } : {}),
      memories: [],
      skills: [],
      createdAt: now,
      updatedAt: now,
    });
    const next = [...bots, created];
    this.store.saveBots(next);
    this.writeBotPromptFile(created);
    this.emitChanged(next);
    return created;
  }

  deleteBot(botId: string): BotProfile[] {
    const bots = this.store.getBots();
    const target = bots.find((b) => b.id === botId);
    if (!target) return bots;
    if (target.primary) {
      throw new Error("The primary built-in Bot cannot be deleted.");
    }
    const next = bots.filter((b) => b.id !== botId);
    this.store.saveBots(next);
    const promptPath = this.getPromptFilePath(botId);
    if (fs.existsSync(promptPath)) {
      try {
        fs.unlinkSync(promptPath);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.emitChanged(next);
    return next;
  }

  upsertMemory(
    botId: string,
    input: {
      id?: string;
      category?: BotMemoryItem["category"];
      summary: string;
      detail?: string;
      importance?: number;
      pinned?: boolean;
      archived?: boolean;
    },
  ): BotProfile {
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) throw new Error(`Bot not found: ${botId}`);
    const now = new Date().toISOString();
    const existing = input.id ? bot.memories.find((m) => m.id === input.id) : undefined;

    const item = BotMemoryItemSchema.parse({
      id: existing?.id ?? crypto.randomUUID(),
      category: input.category ?? existing?.category ?? "facts",
      summary: input.summary.trim(),
      detail: input.detail ?? existing?.detail ?? "",
      importance: input.importance ?? existing?.importance ?? 3,
      pinned: input.pinned ?? existing?.pinned ?? false,
      archived: input.archived ?? existing?.archived ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });

    const memories = existing
      ? bot.memories.map((m) => (m.id === item.id ? item : m))
      : [item, ...bot.memories];
    const updated = BotProfileSchema.parse({ ...bot, memories, updatedAt: now });
    const next = bots.map((b) => (b.id === updated.id ? updated : b));
    this.store.saveBots(next);
    this.writeBotPromptFile(updated);
    this.emitChanged(next);
    return updated;
  }

  deleteMemory(botId: string, memoryId: string): BotProfile {
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) throw new Error(`Bot not found: ${botId}`);
    const updated = BotProfileSchema.parse({
      ...bot,
      memories: bot.memories.filter((m) => m.id !== memoryId),
      updatedAt: new Date().toISOString(),
    });
    const next = bots.map((b) => (b.id === updated.id ? updated : b));
    this.store.saveBots(next);
    this.writeBotPromptFile(updated);
    this.emitChanged(next);
    return updated;
  }

  upsertSkill(
    botId: string,
    input: {
      id?: string;
      name: string;
      description?: string;
      body?: string;
      enabled?: boolean;
    },
  ): BotProfile {
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) throw new Error(`Bot not found: ${botId}`);
    const now = new Date().toISOString();
    const existing = input.id ? bot.skills.find((sk) => sk.id === input.id) : undefined;

    const item = BotSkillItemSchema.parse({
      id: existing?.id ?? crypto.randomUUID(),
      name: input.name.trim(),
      description: input.description ?? existing?.description ?? "",
      body: input.body ?? existing?.body ?? "",
      enabled: input.enabled ?? existing?.enabled ?? true,
      updatedAt: now,
    });

    const skills = existing
      ? bot.skills.map((sk) => (sk.id === item.id ? item : sk))
      : [...bot.skills, item];
    const updated = BotProfileSchema.parse({ ...bot, skills, updatedAt: now });
    const next = bots.map((b) => (b.id === updated.id ? updated : b));
    this.store.saveBots(next);
    this.writeBotPromptFile(updated);
    this.emitChanged(next);
    return updated;
  }

  deleteSkill(botId: string, skillId: string): BotProfile {
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) throw new Error(`Bot not found: ${botId}`);
    const updated = BotProfileSchema.parse({
      ...bot,
      skills: bot.skills.filter((sk) => sk.id !== skillId),
      updatedAt: new Date().toISOString(),
    });
    const next = bots.map((b) => (b.id === updated.id ? updated : b));
    this.store.saveBots(next);
    this.writeBotPromptFile(updated);
    this.emitChanged(next);
    return updated;
  }

  getPromptFilePath(botId: string): string {
    return path.join(this.store.dataDir, "bot-prompts", `${botId}.md`);
  }

  writeBotPromptFile(bot: BotProfile): string | undefined {
    const promptPath = this.getPromptFilePath(bot.id);
    const lines: string[] = [
      `# Bot Persona: ${bot.name}`,
    ];
    if (bot.role.trim()) {
      lines.push("", "## Role Instructions", bot.role.trim());
    } else if (bot.delegationNote.trim()) {
      lines.push("", "## Role Instructions", bot.delegationNote.trim());
    }
    const activeSkills = bot.skills.filter((s) => s.enabled);
    if (activeSkills.length > 0) {
      lines.push("", "## Private Skills");
      for (const sk of activeSkills) {
        lines.push(`### Skill: ${sk.name}`);
        if (sk.description) lines.push(sk.description);
        if (sk.body) lines.push(sk.body);
        lines.push("");
      }
    }
    if (bot.memoryEnabled) {
      const activeMemories = bot.memories
        .filter((m) => !m.archived)
        .toSorted((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.importance - a.importance;
        })
        .slice(0, 24);
      if (activeMemories.length > 0) {
        lines.push("", "## Long-Term Memory");
        for (const mem of activeMemories) {
          lines.push(`- [${mem.category}] ${mem.summary}${mem.detail ? ` — ${mem.detail}` : ""}`);
        }
      }
    }

    if (lines.length <= 1 && !bot.role.trim() && !bot.delegationNote.trim()) {
      return undefined;
    }
    fs.mkdirSync(path.dirname(promptPath), { recursive: true });
    fs.writeFileSync(promptPath, lines.join("\n") + "\n", "utf8");
    return promptPath;
  }

  async openBotChat(botId: string, resetSession = false, workspaceIdOverride?: string) {
    const bots = this.store.getBots();
    const bot = bots.find((b) => b.id === botId);
    if (!bot) throw new Error(`Bot not found: ${botId}`);

    const promptFile = this.writeBotPromptFile(bot);
    const effectiveWorkspaceId =
      workspaceIdOverride !== undefined ? workspaceIdOverride || undefined : bot.workspaceId;
    const ws = effectiveWorkspaceId ? this.resolveWorkspace(effectiveWorkspaceId) : undefined;
    const useNoProject = !ws;
    const canResumeMain = !resetSession && workspaceIdOverride === undefined;
    const resumeFile =
      canResumeMain && bot.mainSessionFile && fs.existsSync(bot.mainSessionFile)
        ? bot.mainSessionFile
        : undefined;
    const resumeId = canResumeMain ? bot.mainSessionId : undefined;

    const opened = await this.runtime.openSession({
      sessionId: resumeId,
      sessionFile: resumeFile,
      workspaceId: ws?.id,
      noProject: useNoProject,
      cwd: ws?.path,
      remoteDeviceId: ws?.remoteDeviceId,
      model: resumeFile ? undefined : bot.model,
      thinkingLevel: resumeFile ? undefined : bot.thinkingLevel,
      permissionMode: bot.permissionMode,
      name: `Bot · ${bot.name}`,
      botId: bot.id,
      appendSystemPromptPath: promptFile,
    });

    const shouldUpdateMain =
      workspaceIdOverride === undefined || effectiveWorkspaceId === bot.workspaceId;
    const freshBots = this.store.getBots();
    const nextBots = freshBots.map((b) => {
      if (b.id !== bot.id) return b;
      const mergedSessionIds = [
        opened.sessionId,
        ...b.sessionIds.filter((id) => id !== opened.sessionId),
      ].slice(0, 100);
      return BotProfileSchema.parse({
        ...b,
        sessionIds: mergedSessionIds,
        ...(shouldUpdateMain
          ? {
              mainSessionId: opened.sessionId,
              mainSessionFile: opened.state.sessionFile || resumeFile || b.mainSessionFile,
            }
          : {}),
        updatedAt: new Date().toISOString(),
      });
    });
    this.store.saveBots(nextBots);
    this.emitChanged(nextBots);
    return opened;
  }

  async delegateTask(params: {
    botRef: string;
    task: string;
    context?: string;
    cwd?: string;
    callerCwd?: string;
    parentSessionId?: string;
    callerBotId?: string;
    depth?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
  }): Promise<BotDelegationResult> {
    const depth = Number.isFinite(params.depth) ? Math.max(0, Math.floor(params.depth!)) : 0;
    if (depth >= MAX_BOT_DELEGATION_DEPTH) {
      throw new Error(
        `Maximum Bot delegation depth (${MAX_BOT_DELEGATION_DEPTH}) reached. Handle this subtask directly.`,
      );
    }

    const task = params.task.trim();
    if (!task) {
      throw new Error("Delegated task instructions cannot be empty.");
    }

    const { bot, ambiguous } = this.findBotByNameOrId(params.botRef);
    if (ambiguous && ambiguous.length > 0) {
      const names = ambiguous.map((b) => `${b.name} (${b.id})`).join(", ");
      throw new Error(`Ambiguous Bot reference "${params.botRef}". Matching Bots: ${names}`);
    }
    if (!bot) {
      const available = this.listBots()
        .map((b) => b.name)
        .join(", ");
      throw new Error(
        `Bot not found: "${params.botRef}".${available ? ` Available Bots: ${available}` : ""}`,
      );
    }

    if (params.callerBotId && params.callerBotId === bot.id) {
      throw new Error(`Cannot delegate to yourself (${bot.name}). Handle the task directly.`);
    }

    const promptFile = this.writeBotPromptFile(bot);
    const botWorkspace = bot.workspaceId ? this.resolveWorkspace(bot.workspaceId) : undefined;
    const botWorkspacePath =
      botWorkspace && !botWorkspace.remoteDeviceId && fs.existsSync(botWorkspace.path)
        ? botWorkspace.path
        : undefined;
    const callerCwd =
      params.callerCwd && fs.existsSync(params.callerCwd)
        ? path.resolve(params.callerCwd)
        : undefined;
    const candidateExplicitCwd = params.cwd?.trim()
      ? path.isAbsolute(params.cwd.trim())
        ? path.resolve(params.cwd.trim())
        : path.resolve(callerCwd || process.cwd(), params.cwd.trim())
      : undefined;
    const explicitCwd =
      candidateExplicitCwd && fs.existsSync(candidateExplicitCwd) ? candidateExplicitCwd : undefined;
    const resolvedCwd =
      explicitCwd || botWorkspacePath || callerCwd || this.store.getScratchpadDir();

    const parentMode = params.parentSessionId
      ? this.store.getSessionMode(params.parentSessionId)
      : undefined;
    const parentRestrictsWrite =
      parentMode?.permissionMode === "read-only" || parentMode?.workflowMode === "plan";
    const effectivePermissionMode: PermissionMode = parentRestrictsWrite
      ? "read-only"
      : (bot.permissionMode ?? parentMode?.permissionMode ?? "auto");

    const sections: string[] = [
      "You are handling a delegated subtask requested from another piC conversation.",
      "Complete the task thoroughly using your role, skills, and memories, and provide a clear, self-contained final response for the caller.",
      "",
      "## Delegated Task",
      task,
    ];
    if (params.context?.trim()) {
      sections.push("", "## Additional Context", params.context.trim());
    }

    const res = await this.runtime.runHeadlessPrompt({
      cwd: resolvedCwd,
      prompt: sections.join("\n"),
      model: bot.model,
      thinkingLevel: bot.thinkingLevel,
      permissionMode: effectivePermissionMode,
      appendSystemPromptPath: promptFile,
      name: `Delegated · ${bot.name}`,
      timeoutMs: params.timeoutMs ?? 300_000,
      noSession: true,
      botId: bot.id,
      delegationDepth: depth + 1,
      signal: params.signal,
    });

    return {
      botId: bot.id,
      botName: bot.name,
      sessionId: res.sessionId,
      sessionFile: res.sessionFile,
      cwd: resolvedCwd,
      outputText: res.outputText,
    };
  }
}
