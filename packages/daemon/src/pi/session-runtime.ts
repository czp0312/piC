import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getSupportedThinkingLevels,
  type ChatMessage,
  type ContentBlock,
  type ExtensionUiRequest,
  type ExtensionUiResponse,
  type ImageContent,
  type PermissionMode,
  type PiCommandInfo,
  type PiModel,
  type PiSessionState,
  type PiSessionStats,
  type SessionSummary,
  type ThinkingLevel,
  type WorkflowMode,
  type WorkspaceEntry,
} from "@pic/protocol";
import { resolvePiExecutable } from "./cli-locator.js";
import { PiRpcProcess, type PiRpcEventRecord, type PiRpcSpawnSpec } from "./jsonl-rpc.js";
import {
  appendSessionNameToFile,
  cloneDiskSessionFile,
  createBranchedDiskSessionFile,
  exportTranscriptToMarkdown,
  extractTextFromContent,
  parseSessionSummary,
  parseSessionTranscript,
  readSessionHeaderCwd,
  rewriteSessionHeaderCwd,
  scanSessions,
  type ParsedTranscript,
} from "./session-scanner.js";

export interface SessionEventEnvelope {
  seq: number;
  epoch: number;
  topic: string;
  sessionId: string;
  payload: unknown;
}

export interface ManagedSession {
  id: string;
  envSessionId: string;
  cwd: string;
  workspaceId?: string;
  remoteDeviceId?: string;
  sessionFile?: string;
  name?: string;
  botId?: string;
  appendSystemPromptPath?: string;
  permissionMode: PermissionMode;
  workflowMode: WorkflowMode;
  rpc: PiRpcProcess;
  isStreaming: boolean;
  pendingDialogs: Map<string, ExtensionUiRequest>;
  eventBuffer: SessionEventEnvelope[];
}

export type RemoteSpawnResolver = (
  remoteDeviceId: string,
  cwd: string,
  piArgs: string[],
) => Promise<PiRpcSpawnSpec>;

export class PiSessionRuntime {
  private sessions = new Map<string, ManagedSession>();
  private seq = 0;
  private readonly epoch = Math.floor(Date.now() / 1000);
  private readonly eventListeners = new Set<(event: SessionEventEnvelope) => void>();

  constructor(
    private readonly options: {
      agentDir: string;
      getPiBinaryPath?: () => string | undefined;
      resolveRemoteSpawn?: RemoteSpawnResolver;
      resolveWorkspace?: (workspaceId: string) => WorkspaceEntry | undefined;
      getArchivedSessionIds?: () => string[];
      getPinnedSessionIds?: () => string[];
      getBotBySessionId?: (sessionId: string) => string | undefined;
      getBotPromptPath?: (botId: string) => string | undefined;
      onBotSessionCreated?: (botId: string, sessionId: string) => void;
      getScratchpadDir?: () => string;
      getSessionModesPath?: () => string;
      getSessionMode?: (
        sessionId: string,
      ) => { permissionMode: PermissionMode; workflowMode: WorkflowMode } | undefined;
      saveSessionMode?: (
        sessionId: string,
        patch: { permissionMode?: PermissionMode; workflowMode?: WorkflowMode },
      ) => { permissionMode: PermissionMode; workflowMode: WorkflowMode };
      removeSessionMode?: (sessionId: string) => void;
      getDefaultModes?: () => { permissionMode: PermissionMode; workflowMode: WorkflowMode };
      getDaemonUrl?: () => string;
      getDaemonToken?: () => string;
      getBotsFilePath?: () => string;
    },
  ) {}

  onSessionEvent(listener: (event: SessionEventEnvelope) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  listSessions(options?: {
    workspaceId?: string;
    cwd?: string;
    limit?: number;
  }): SessionSummary[] {
    const disk = scanSessions(this.options.agentDir, { limit: options?.limit });
    const archivedSet = new Set(this.options.getArchivedSessionIds?.() ?? []);
    const pinnedSet = new Set(this.options.getPinnedSessionIds?.() ?? []);
    const scratchDir = this.options.getScratchpadDir?.();
    const normScratch = scratchDir ? path.resolve(scratchDir).toLowerCase() : "";

    const byId = new Map<string, SessionSummary>();
    for (const s of disk) {
      s.archived = archivedSet.has(s.id);
      s.pinned = pinnedSet.has(s.id);
      const botId = this.options.getBotBySessionId?.(s.id);
      if (botId) s.botId = botId;
      s.isScratchpad = Boolean(normScratch && s.cwd && path.resolve(s.cwd).toLowerCase() === normScratch);
      byId.set(s.id, s);
    }

    for (const active of this.sessions.values()) {
      const existing = byId.get(active.id);
      const isScratch = Boolean(
        normScratch && active.cwd && path.resolve(active.cwd).toLowerCase() === normScratch,
      );
      const botId = active.botId ?? this.options.getBotBySessionId?.(active.id);
      if (existing) {
        existing.isRunning = active.isStreaming;
        existing.workspaceId = active.workspaceId ?? existing.workspaceId;
        existing.remoteDeviceId = active.remoteDeviceId ?? existing.remoteDeviceId;
        existing.archived = archivedSet.has(active.id);
        existing.pinned = pinnedSet.has(active.id);
        if (botId) existing.botId = botId;
        existing.isScratchpad = isScratch || existing.isScratchpad;
        if (active.name && !existing.name) {
          existing.name = active.name;
        }
      } else {
        byId.set(active.id, {
          id: active.id,
          filePath: active.sessionFile ?? "",
          cwd: active.cwd,
          workspaceId: active.workspaceId,
          remoteDeviceId: active.remoteDeviceId,
          name: active.name,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messageCount: 0,
          totalTokens: 0,
          cost: 0,
          isRunning: active.isStreaming,
          archived: archivedSet.has(active.id),
          pinned: pinnedSet.has(active.id),
          ...(botId ? { botId } : {}),
          isScratchpad: isScratch,
        });
      }
    }

    let list = Array.from(byId.values());
    if (options?.workspaceId) {
      const ws = this.options.resolveWorkspace?.(options.workspaceId);
      const normWs = ws ? path.resolve(ws.path).toLowerCase() : "";
      list = list.filter(
        (s) =>
          s.workspaceId === options.workspaceId ||
          (normWs && s.cwd && path.resolve(s.cwd).toLowerCase() === normWs),
      );
    } else if (options?.cwd) {
      const normCwd = path.resolve(options.cwd).toLowerCase();
      list = list.filter((s) => s.cwd && path.resolve(s.cwd).toLowerCase() === normCwd);
    }

    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return options?.limit ? list.slice(0, options.limit) : list;
  }

  private async enrichSessionState(managed: ManagedSession, state: PiSessionState): Promise<PiSessionState> {
    let availableThinkingLevels = getSupportedThinkingLevels(state.model);
    try {
      const res = await managed.rpc.getAvailableThinkingLevels();
      if (Array.isArray(res.levels) && res.levels.length > 0) {
        availableThinkingLevels = res.levels;
      }
    } catch {
      // Fallback to model capability inference
    }
    return {
      ...state,
      permissionMode: managed.permissionMode,
      workflowMode: managed.workflowMode,
      availableThinkingLevels,
      ...(managed.botId ? { botId: managed.botId } : {}),
    };
  }

  async openSession(params: {
    sessionId?: string;
    sessionFile?: string;
    cwd?: string;
    workspaceId?: string;
    noProject?: boolean;
    remoteDeviceId?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    name?: string;
    botId?: string;
    appendSystemPromptPath?: string;
    permissionMode?: PermissionMode;
    workflowMode?: WorkflowMode;
  }): Promise<{
    sessionId: string;
    state: PiSessionState;
    transcript: ParsedTranscript | null;
    pendingDialogs: ExtensionUiRequest[];
  }> {
    if (params.sessionId && this.sessions.has(params.sessionId)) {
      const existing = this.sessions.get(params.sessionId)!;
      if (existing.rpc.isAlive) {
        const resolvedExistingBotId =
          params.botId ?? existing.botId ?? this.options.getBotBySessionId?.(existing.id);
        if (resolvedExistingBotId && !existing.botId) {
          existing.botId = resolvedExistingBotId;
        }
        const rawState = await existing.rpc.getState();
        const state = await this.enrichSessionState(existing, rawState);
        const filePath = state.sessionFile || existing.sessionFile;
        let transcript: ParsedTranscript | null = null;
        if (filePath && fs.existsSync(filePath)) {
          try {
            transcript = parseSessionTranscript(filePath);
          } catch {
            transcript = null;
          }
        }
        if (!transcript || transcript.messages.length === 0) {
          const liveMsgs = await existing.rpc.getMessages().catch(() => ({ messages: [] }));
          const messages = (liveMsgs.messages as Array<Record<string, unknown>>)
            .filter((m) => m && String(m.role ?? "") !== "system")
            .map((m, idx) => ({
              id: typeof m.id === "string" ? m.id : `live-${idx}`,
              role: (String(m.role ?? "assistant") as ChatMessage["role"]) || "assistant",
              timestamp: typeof m.timestamp === "number" ? m.timestamp : Date.now(),
              content: (m.content as ChatMessage["content"]) ?? "",
              provider: typeof m.provider === "string" ? m.provider : undefined,
              model: typeof m.model === "string" ? m.model : undefined,
              thinkingLevel: typeof m.thinkingLevel === "string" ? (m.thinkingLevel as ThinkingLevel) : undefined,
              toolCallId: typeof m.toolCallId === "string" ? m.toolCallId : undefined,
              toolName: typeof m.toolName === "string" ? m.toolName : undefined,
              isError: typeof m.isError === "boolean" ? m.isError : undefined,
            }));
          if (messages.length > 0) {
            const stats = await existing.rpc.getSessionStats().catch(() => null);
            transcript = {
              sessionId: existing.id,
              filePath: filePath || "",
              cwd: existing.cwd,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              name: state.sessionName || existing.name,
              messages,
              tree: [],
              leafId: null,
              stats: stats ?? {
                userMessages: messages.filter((m) => m.role === "user").length,
                assistantMessages: messages.filter((m) => m.role === "assistant").length,
                toolCalls: 0,
                toolResults: 0,
                totalMessages: messages.length,
                cost: 0,
              },
            };
          }
        }
        const resolvedName = state.sessionName || existing.name || transcript?.name;
        if (resolvedName) {
          existing.name = resolvedName;
          state.sessionName = resolvedName;
        }
        return {
          sessionId: existing.id,
          state,
          transcript,
          pendingDialogs: Array.from(existing.pendingDialogs.values()),
        };
      }
      this.sessions.delete(params.sessionId);
    }

    const ws = params.noProject
      ? undefined
      : params.workspaceId
        ? this.options.resolveWorkspace?.(params.workspaceId)
        : undefined;
    const scratchDir = this.options.getScratchpadDir?.();
    if (scratchDir && !fs.existsSync(scratchDir)) {
      fs.mkdirSync(scratchDir, { recursive: true });
    }
    const rawCwd = params.noProject
      ? scratchDir || os.homedir()
      : params.cwd || ws?.path || scratchDir || process.cwd();
    const remoteDeviceId = params.noProject ? undefined : (params.remoteDeviceId ?? ws?.remoteDeviceId);
    const cwd =
      !remoteDeviceId && rawCwd && !fs.existsSync(rawCwd)
        ? (scratchDir || os.homedir())
        : rawCwd;
    const sessionId = params.sessionId || crypto.randomUUID();
    const defaultModes = this.options.getDefaultModes?.() ?? {
      permissionMode: "auto" as PermissionMode,
      workflowMode: "default" as WorkflowMode,
    };
    const storedMode = this.options.getSessionMode?.(sessionId);
    const permissionMode: PermissionMode =
      params.permissionMode ?? storedMode?.permissionMode ?? defaultModes.permissionMode;
    const workflowMode: WorkflowMode =
      params.workflowMode ?? storedMode?.workflowMode ?? defaultModes.workflowMode;
    this.options.saveSessionMode?.(sessionId, { permissionMode, workflowMode });
    const modesFile = this.options.getSessionModesPath?.();

    const resolvedBotId =
      params.botId ??
      (params.sessionId ? this.options.getBotBySessionId?.(params.sessionId) : undefined);
    const resolvedAppendPromptPath =
      params.appendSystemPromptPath ??
      (resolvedBotId ? this.options.getBotPromptPath?.(resolvedBotId) : undefined);

    const canResumeFile = Boolean(
      params.sessionFile && (remoteDeviceId || fs.existsSync(params.sessionFile)),
    );
    if (canResumeFile && params.sessionFile && !remoteDeviceId) {
      const headerCwd = readSessionHeaderCwd(params.sessionFile);
      if (headerCwd && !fs.existsSync(headerCwd)) {
        const transcript = parseSessionTranscript(params.sessionFile);
        return {
          sessionId,
          state: {
            isStreaming: false,
            isCompacting: false,
            sessionFile: params.sessionFile,
            sessionId,
            sessionName: transcript.name || params.name,
            permissionMode,
            workflowMode,
            readOnly: true,
            missingCwd: headerCwd,
            ...(resolvedBotId ? { botId: resolvedBotId } : {}),
          },
          transcript,
          pendingDialogs: [],
        };
      }
    }

    const piArgs = ["--mode", "rpc"];
    if (canResumeFile && params.sessionFile) {
      piArgs.push("--session", params.sessionFile);
    } else {
      piArgs.push("--session-id", sessionId);
    }
    if (params.model) {
      piArgs.push("--model", params.model);
    }
    if (params.thinkingLevel) {
      piArgs.push("--thinking", params.thinkingLevel);
    }
    if (params.name) {
      piArgs.push("--name", params.name);
    }
    if (!remoteDeviceId && resolvedAppendPromptPath && fs.existsSync(resolvedAppendPromptPath)) {
      piArgs.push("--append-system-prompt", resolvedAppendPromptPath);
    }

    let spec: PiRpcSpawnSpec;
    if (remoteDeviceId && this.options.resolveRemoteSpawn) {
      spec = await this.options.resolveRemoteSpawn(remoteDeviceId, cwd, piArgs);
    } else {
      const exe = await resolvePiExecutable(this.options.getPiBinaryPath?.());
      if (!exe) {
        throw new Error(
          "pi CLI is not installed or not found on PATH. Configure piBinaryPath or install @earendil-works/pi-coding-agent.",
        );
      }
      const daemonUrl = this.options.getDaemonUrl?.();
      const daemonToken = this.options.getDaemonToken?.();
      const botsFile = this.options.getBotsFilePath?.();
      spec = {
        command: exe.command,
        args: [...exe.baseArgs, ...piArgs],
        cwd,
        env: {
          PI_CODING_AGENT_DIR: this.options.agentDir,
          PIC_SESSION_ID: sessionId,
          ...(modesFile ? { PIC_MODES_FILE: modesFile } : {}),
          ...(daemonUrl ? { PIC_DAEMON_URL: daemonUrl } : {}),
          ...(daemonToken ? { PIC_DAEMON_TOKEN: daemonToken } : {}),
          ...(botsFile ? { PIC_BOTS_FILE: botsFile } : {}),
          ...(resolvedBotId ? { PIC_BOT_ID: resolvedBotId } : {}),
          PIC_BOT_DELEGATION_DEPTH: "0",
        },
      };
    }

    const rpc = new PiRpcProcess(spec);
    const managed: ManagedSession = {
      id: sessionId,
      envSessionId: sessionId,
      cwd,
      workspaceId: params.noProject ? undefined : params.workspaceId,
      remoteDeviceId,
      sessionFile: params.sessionFile,
      name: params.name,
      botId: resolvedBotId,
      appendSystemPromptPath: resolvedAppendPromptPath,
      permissionMode,
      workflowMode,
      rpc,
      isStreaming: false,
      pendingDialogs: new Map(),
      eventBuffer: [],
    };

    rpc.onEvent((evt) => {
      this.handleRpcEvent(managed, evt);
    });

    rpc.onStderr((text) => {
      this.emit(managed, "pi.stderr", { text });
    });

    rpc.onExit((code, signal) => {
      managed.isStreaming = false;
      this.emit(managed, "pi.session_exited", { code, signal });
      this.sessions.delete(managed.id);
    });

    rpc.start();
    this.sessions.set(managed.id, managed);

    let rawState: PiSessionState;
    try {
      rawState = await rpc.getState();
    } catch (err) {
      this.sessions.delete(managed.id);
      throw err;
    }
    if (rawState.sessionFile) {
      managed.sessionFile = rawState.sessionFile;
    }
    if (rawState.sessionName) {
      managed.name = rawState.sessionName;
    }
    if (rawState.sessionId && rawState.sessionId !== managed.id) {
      this.sessions.delete(managed.id);
      managed.id = rawState.sessionId;
      this.sessions.set(managed.id, managed);
      const resumedMode = this.options.getSessionMode?.(managed.id);
      if (resumedMode) {
        managed.permissionMode = resumedMode.permissionMode;
        managed.workflowMode = resumedMode.workflowMode;
        this.options.saveSessionMode?.(managed.envSessionId, resumedMode);
      } else {
        this.options.saveSessionMode?.(managed.id, {
          permissionMode: managed.permissionMode,
          workflowMode: managed.workflowMode,
        });
      }
    }

    const state = await this.enrichSessionState(managed, rawState);
    if (resolvedBotId) {
      this.options.onBotSessionCreated?.(resolvedBotId, managed.id);
    }

    let transcript: ParsedTranscript | null = null;
    if (managed.sessionFile && fs.existsSync(managed.sessionFile)) {
      try {
        transcript = parseSessionTranscript(managed.sessionFile);
      } catch {
        transcript = null;
      }
    }

    return {
      sessionId: managed.id,
      state,
      transcript,
      pendingDialogs: Array.from(managed.pendingDialogs.values()),
    };
  }

  getActiveSession(sessionId: string): ManagedSession {
    const s = this.sessions.get(sessionId);
    if (!s) {
      throw new Error(`Session is not open: ${sessionId}`);
    }
    return s;
  }

  getCatchupEvents(sessionId: string, sinceSeq = 0): SessionEventEnvelope[] {
    const s = this.sessions.get(sessionId);
    if (!s) return [];
    return s.eventBuffer.filter((e) => e.seq > sinceSeq);
  }

  async prompt(
    sessionId: string,
    message: string,
    options?: { images?: ImageContent[]; streamingBehavior?: "steer" | "followUp" },
  ): Promise<{ disposition: string }> {
    return this.getActiveSession(sessionId).rpc.prompt(message, options);
  }

  async steer(sessionId: string, message: string, images?: ImageContent[]): Promise<unknown> {
    return this.getActiveSession(sessionId).rpc.steer(message, images);
  }

  async followUp(sessionId: string, message: string, images?: ImageContent[]): Promise<unknown> {
    return this.getActiveSession(sessionId).rpc.followUp(message, images);
  }

  async abort(sessionId: string): Promise<void> {
    await this.getActiveSession(sessionId).rpc.abort();
  }

  async clearQueue(sessionId: string): Promise<{ steering: string[]; followUp: string[] }> {
    return this.getActiveSession(sessionId).rpc.clearQueue();
  }

  async setModel(sessionId: string, provider: string, modelId: string): Promise<PiModel> {
    return this.getActiveSession(sessionId).rpc.setModel(provider, modelId);
  }

  async setThinkingLevel(sessionId: string, level: ThinkingLevel): Promise<void> {
    await this.getActiveSession(sessionId).rpc.setThinkingLevel(level);
  }

  async getAvailableThinkingLevels(sessionId: string): Promise<{ levels: ThinkingLevel[] }> {
    return this.getActiveSession(sessionId).rpc.getAvailableThinkingLevels();
  }

  setSessionMode(
    sessionId: string,
    patch: { permissionMode?: PermissionMode; workflowMode?: WorkflowMode },
  ): { permissionMode: PermissionMode; workflowMode: WorkflowMode } {
    const saved = this.options.saveSessionMode?.(sessionId, patch) ?? {
      permissionMode: patch.permissionMode ?? "auto",
      workflowMode: patch.workflowMode ?? "default",
    };
    const managed = this.sessions.get(sessionId);
    if (managed) {
      managed.permissionMode = saved.permissionMode;
      managed.workflowMode = saved.workflowMode;
      if (managed.envSessionId !== sessionId) {
        this.options.saveSessionMode?.(managed.envSessionId, saved);
      }
      this.emit(managed, "pi.mode_changed", saved);
    }
    return saved;
  }

  async getAvailableModels(sessionId: string): Promise<{ models: PiModel[] }> {
    return this.getActiveSession(sessionId).rpc.getAvailableModels();
  }

  async getCommands(sessionId: string): Promise<{ commands: PiCommandInfo[] }> {
    return this.getActiveSession(sessionId).rpc.getCommands();
  }

  async getSessionStats(sessionId: string): Promise<PiSessionStats> {
    return this.getActiveSession(sessionId).rpc.getSessionStats();
  }

  async compact(sessionId: string, customInstructions?: string): Promise<unknown> {
    return this.getActiveSession(sessionId).rpc.compact(customInstructions);
  }

  private async finalizeBranchedSession(
    managed: ManagedSession,
    previousId: string,
  ): Promise<{ newSessionId: string; sessionFile?: string; state: PiSessionState; transcript: ParsedTranscript | null }> {
    const rawState = await managed.rpc.getState();
    const newId = rawState.sessionId || previousId;
    if (newId !== previousId) {
      this.sessions.delete(previousId);
      managed.id = newId;
      managed.eventBuffer = [];
      this.sessions.set(newId, managed);
    }
    if (rawState.sessionFile) {
      managed.sessionFile = rawState.sessionFile;
    }
    managed.name = rawState.sessionName;
    this.options.saveSessionMode?.(managed.id, {
      permissionMode: managed.permissionMode,
      workflowMode: managed.workflowMode,
    });
    if (managed.envSessionId !== managed.id) {
      this.options.saveSessionMode?.(managed.envSessionId, {
        permissionMode: managed.permissionMode,
        workflowMode: managed.workflowMode,
      });
    }
    const state = await this.enrichSessionState(managed, rawState);
    let transcript: ParsedTranscript | null = null;
    if (managed.sessionFile && fs.existsSync(managed.sessionFile)) {
      try {
        transcript = parseSessionTranscript(managed.sessionFile);
      } catch {
        transcript = null;
      }
    }
    return {
      newSessionId: managed.id,
      sessionFile: managed.sessionFile,
      state,
      transcript,
    };
  }

  async fork(
    sessionId: string,
    entryId: string,
    options?: {
      position?: "at" | "before";
      messageRole?: string;
      messageText?: string;
      messageIndex?: number;
      branchName?: string;
      branchSuffix?: string;
      sessionFile?: string;
    },
  ): Promise<{
    text?: string;
    cancelled: boolean;
    newSessionId?: string;
    sessionFile?: string;
    state?: PiSessionState;
    transcript?: ParsedTranscript | null;
  }> {
    const managed = this.sessions.get(sessionId);
    const sourceFile =
      managed?.sessionFile ||
      options?.sessionFile ||
      scanSessions(this.options.agentDir).find((s) => s.id === sessionId)?.filePath;
    const position = options?.position ?? (options?.messageRole === "user" ? "before" : "at");

    if (!managed?.remoteDeviceId && sourceFile && fs.existsSync(sourceFile)) {
      const headerCwd = readSessionHeaderCwd(sourceFile);
      const scratchDir = this.options.getScratchpadDir?.() || os.homedir();
      const cwdOverride = !headerCwd || !fs.existsSync(headerCwd) ? scratchDir : undefined;

      const sourceSummary = parseSessionSummary(sourceFile);
      const baseRaw = (
        options?.branchName ||
        sourceSummary?.name ||
        managed?.name ||
        sourceSummary?.firstPrompt?.slice(0, 36) ||
        "Session"
      ).trim();
      const suffix = options?.branchSuffix?.trim() || "分支";
      const newName = options?.branchName
        ? baseRaw
        : `${baseRaw.replace(/\s*·\s*(?:分支|Branch)(?:\s+\d+)?$/i, "").trim() || baseRaw} · ${suffix}`;

      const newSessionId = crypto.randomUUID();
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const targetFile = path.join(path.dirname(sourceFile), `${stamp}_${newSessionId}.jsonl`);
      const branched = createBranchedDiskSessionFile(sourceFile, targetFile, {
        entryId,
        position,
        messageRole: options?.messageRole,
        messageText: options?.messageText,
        messageIndex: options?.messageIndex,
        newSessionId,
        cwdOverride,
        newName,
      });

      const botId = managed?.botId ?? this.options.getBotBySessionId?.(sessionId);
      if (botId) {
        this.options.onBotSessionCreated?.(botId, branched.sessionId);
      }

      const normHeaderCwd = headerCwd ? path.resolve(headerCwd).toLowerCase() : "";
      const normScratch = path.resolve(scratchDir).toLowerCase();
      const noProject = managed ? !managed.workspaceId : !normHeaderCwd || normHeaderCwd === normScratch;
      const opened = await this.openSession({
        sessionId: branched.sessionId,
        sessionFile: branched.filePath,
        workspaceId: managed?.workspaceId,
        noProject,
        cwd: cwdOverride || headerCwd || managed?.cwd,
        botId,
        permissionMode: managed?.permissionMode,
        workflowMode: managed?.workflowMode,
      });
      return {
        cancelled: false,
        text: branched.selectedText,
        newSessionId: opened.sessionId,
        sessionFile: opened.state.sessionFile || branched.filePath,
        state: opened.state,
        transcript: opened.transcript,
      };
    }

    const active = this.getActiveSession(sessionId);
    let resolvedEntryId = entryId;
    if (
      !entryId ||
      entryId.startsWith("u-") ||
      entryId.startsWith("a-") ||
      entryId.startsWith("live-")
    ) {
      const forkList = await active.rpc.getForkMessages().catch(() => ({ messages: [] }));
      const needle = (options?.messageText ?? "").replace(/\s+/g, " ").trim();
      const matched = needle
        ? forkList.messages.find((m) => m.text.replace(/\s+/g, " ").trim() === needle)
        : undefined;
      if (matched) {
        resolvedEntryId = matched.entryId;
      } else if (
        typeof options?.messageIndex === "number" &&
        forkList.messages[options.messageIndex]
      ) {
        resolvedEntryId = forkList.messages[options.messageIndex]!.entryId;
      }
    }

    const res = await active.rpc.fork(resolvedEntryId);
    if (res.cancelled) {
      return res;
    }
    const branched = await this.finalizeBranchedSession(active, sessionId);
    const botId = active.botId ?? this.options.getBotBySessionId?.(sessionId);
    if (botId && branched.newSessionId) {
      this.options.onBotSessionCreated?.(botId, branched.newSessionId);
    }
    return { ...res, ...branched };
  }

  async clone(sessionId: string): Promise<{
    cancelled: boolean;
    newSessionId?: string;
    sessionFile?: string;
    state?: PiSessionState;
    transcript?: ParsedTranscript | null;
  }> {
    const managed = this.getActiveSession(sessionId);
    const res = await managed.rpc.clone();
    if (res.cancelled) {
      return res;
    }
    const branched = await this.finalizeBranchedSession(managed, sessionId);
    const botId = managed.botId ?? this.options.getBotBySessionId?.(sessionId);
    if (botId && branched.newSessionId) {
      this.options.onBotSessionCreated?.(botId, branched.newSessionId);
    }
    return { ...res, ...branched };
  }

  async getForkMessages(
    sessionId: string,
  ): Promise<{ messages: Array<{ entryId: string; text: string }> }> {
    return this.getActiveSession(sessionId).rpc.getForkMessages();
  }

  async getTree(
    sessionId: string,
    sessionFile?: string,
  ): Promise<{
    tree: unknown[];
    leafId: string | null;
    forkMessages: Array<{ entryId: string; text: string }>;
    relatedBranches: SessionSummary[];
    currentSessionFile?: string;
  }> {
    const managed = this.sessions.get(sessionId);
    let tree: unknown[] = [];
    let leafId: string | null = null;
    let forkMessages: Array<{ entryId: string; text: string }> = [];
    let currentFile = managed?.sessionFile ?? sessionFile;

    if (managed?.rpc.isAlive) {
      const [treeRes, forkRes] = await Promise.all([
        managed.rpc.getTree(),
        managed.rpc.getForkMessages().catch(() => ({ messages: [] })),
      ]);
      tree = treeRes.tree;
      leafId = treeRes.leafId;
      forkMessages = forkRes.messages;
    } else {
      const targetFile =
        currentFile ||
        scanSessions(this.options.agentDir).find((s) => s.id === sessionId)?.filePath;
      if (targetFile && fs.existsSync(targetFile)) {
        currentFile = targetFile;
        const parsed = parseSessionTranscript(targetFile);
        tree = parsed.tree;
        leafId = parsed.leafId;
        forkMessages = parsed.messages
          .filter((m) => m.role === "user")
          .map((m) => ({
            entryId: m.id,
            text: extractTextFromContent(m.content).slice(0, 140),
          }));
      }
    }

    const allSessions = this.listSessions({ limit: 300 });
    const normCurrentFile = currentFile ? path.resolve(currentFile).toLowerCase() : "";
    const currentSummary = allSessions.find(
      (s) =>
        s.id === sessionId ||
        (normCurrentFile && s.filePath && path.resolve(s.filePath).toLowerCase() === normCurrentFile),
    );
    const normParent = currentSummary?.parentSession
      ? path.resolve(currentSummary.parentSession).toLowerCase()
      : "";

    const relatedBranches = allSessions.filter((s) => {
      const sFile = s.filePath ? path.resolve(s.filePath).toLowerCase() : "";
      const sParent = s.parentSession ? path.resolve(s.parentSession).toLowerCase() : "";
      if (s.id === sessionId) return true;
      if (normCurrentFile && sParent === normCurrentFile) return true;
      if (normParent && (sFile === normParent || sParent === normParent)) return true;
      return false;
    });

    return {
      tree,
      leafId,
      forkMessages,
      relatedBranches,
      currentSessionFile: currentFile,
    };
  }

  async setSessionName(sessionId: string, name: string): Promise<void> {
    const s = this.getActiveSession(sessionId);
    s.name = name;
    await s.rpc.setSessionName(name);
  }

  async renameSession(params: {
    sessionId: string;
    sessionFile?: string;
    name: string;
  }): Promise<void> {
    const cleanName = params.name.trim();
    if (!cleanName) throw new Error("Session name cannot be empty");
    const live = this.sessions.get(params.sessionId);
    if (live?.rpc.isAlive) {
      live.name = cleanName;
      await live.rpc.setSessionName(cleanName);
      return;
    }
    const targetFile =
      params.sessionFile ||
      scanSessions(this.options.agentDir).find((s) => s.id === params.sessionId)?.filePath;
    if (!targetFile || !fs.existsSync(targetFile)) {
      throw new Error(`Session file not found for rename: ${params.sessionId}`);
    }
    appendSessionNameToFile(targetFile, cleanName);
  }

  async deleteSession(params: { sessionId: string; sessionFile?: string }): Promise<{ deleted: boolean }> {
    await this.closeSession(params.sessionId);
    const candidate =
      params.sessionFile ||
      scanSessions(this.options.agentDir).find((s) => s.id === params.sessionId)?.filePath;
    if (!candidate || !fs.existsSync(candidate)) {
      return { deleted: false };
    }
    const sessionsRoot = path.resolve(this.options.agentDir, "sessions");
    const resolved = path.resolve(candidate);
    const normRoot = (sessionsRoot + path.sep).toLowerCase();
    if (!resolved.toLowerCase().startsWith(normRoot)) {
      throw new Error("Refusing to delete file outside Pi sessions directory");
    }
    fs.unlinkSync(resolved);
    return { deleted: true };
  }

  async migrateSessionCwd(params: {
    sessionId?: string;
    sessionFile: string;
    targetCwd?: string;
    workspaceId?: string;
    noProject?: boolean;
  }): Promise<{
    sessionId: string;
    state: PiSessionState;
    transcript: ParsedTranscript | null;
    pendingDialogs: ExtensionUiRequest[];
  }> {
    if (!params.sessionFile || !fs.existsSync(params.sessionFile)) {
      throw new Error("Session file not found");
    }
    const ws = params.noProject
      ? undefined
      : params.workspaceId
        ? this.options.resolveWorkspace?.(params.workspaceId)
        : undefined;
    const scratchDir = this.options.getScratchpadDir?.();
    const resolvedTarget =
      params.targetCwd ||
      (params.noProject ? scratchDir : ws?.path) ||
      scratchDir ||
      os.homedir();
    if (!fs.existsSync(resolvedTarget)) {
      fs.mkdirSync(resolvedTarget, { recursive: true });
    }
    if (params.sessionId) {
      await this.closeSession(params.sessionId);
    }
    rewriteSessionHeaderCwd(params.sessionFile, resolvedTarget);
    return this.openSession({
      sessionId: params.sessionId,
      sessionFile: params.sessionFile,
      cwd: resolvedTarget,
      workspaceId: params.noProject ? undefined : params.workspaceId,
      noProject: params.noProject,
    });
  }

  async cloneDiskOrLiveSession(params: {
    sessionId: string;
    sessionFile?: string;
    workspaceId?: string;
    noProject?: boolean;
    name?: string;
  }): Promise<{
    cancelled: boolean;
    newSessionId?: string;
    sessionFile?: string;
    state?: PiSessionState;
    transcript?: ParsedTranscript | null;
  }> {
    const live = this.sessions.get(params.sessionId);
    if (live?.rpc.isAlive) {
      return this.clone(params.sessionId);
    }
    const sourceFile =
      params.sessionFile ||
      scanSessions(this.options.agentDir).find((s) => s.id === params.sessionId)?.filePath;
    if (!sourceFile || !fs.existsSync(sourceFile)) {
      throw new Error(`Session file not found: ${params.sessionId}`);
    }
    const headerCwd = readSessionHeaderCwd(sourceFile);
    const scratchDir = this.options.getScratchpadDir?.() || os.homedir();
    const cwdOverride = !headerCwd || !fs.existsSync(headerCwd) ? scratchDir : undefined;
    const newSessionId = crypto.randomUUID();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const targetFile = path.join(path.dirname(sourceFile), `${stamp}_${newSessionId}.jsonl`);
    const cloned = cloneDiskSessionFile(sourceFile, targetFile, {
      newSessionId,
      cwdOverride,
      newName: params.name,
    });
    const botId = this.options.getBotBySessionId?.(params.sessionId);
    if (botId) {
      this.options.onBotSessionCreated?.(botId, cloned.sessionId);
    }
    const opened = await this.openSession({
      sessionId: cloned.sessionId,
      sessionFile: cloned.filePath,
      workspaceId: params.workspaceId,
      noProject: params.noProject,
      cwd: cwdOverride || headerCwd,
      botId,
    });
    return {
      cancelled: false,
      newSessionId: opened.sessionId,
      sessionFile: opened.state.sessionFile || cloned.filePath,
      state: opened.state,
      transcript: opened.transcript,
    };
  }

  async exportSession(params: {
    sessionId?: string;
    sessionFile?: string;
  }): Promise<{ filename: string; content: string; mimeType: string }> {
    const live = params.sessionId ? this.sessions.get(params.sessionId) : undefined;
    const filePath =
      live?.sessionFile ||
      params.sessionFile ||
      (params.sessionId
        ? scanSessions(this.options.agentDir).find((s) => s.id === params.sessionId)?.filePath
        : undefined);
    let transcript: ParsedTranscript | null = null;
    if (filePath && fs.existsSync(filePath)) {
      transcript = parseSessionTranscript(filePath);
    } else if (live?.rpc.isAlive) {
      const liveMsgs = await live.rpc.getMessages().catch(() => ({ messages: [] }));
      const messages = (liveMsgs.messages as Array<Record<string, unknown>>)
        .filter((m) => m && String(m.role ?? "") !== "system")
        .map((m, idx) => ({
          id: typeof m.id === "string" ? m.id : `live-${idx}`,
          role: (String(m.role ?? "assistant") as ChatMessage["role"]) || "assistant",
          timestamp: typeof m.timestamp === "number" ? m.timestamp : Date.now(),
          content: (m.content as ChatMessage["content"]) ?? "",
        }));
      transcript = {
        sessionId: live.id,
        filePath: live.sessionFile || "",
        cwd: live.cwd,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        name: live.name,
        messages,
        tree: [],
        leafId: null,
        stats: {
          userMessages: messages.filter((m) => m.role === "user").length,
          assistantMessages: messages.filter((m) => m.role === "assistant").length,
          toolCalls: 0,
          toolResults: 0,
          totalMessages: messages.length,
          cost: 0,
        },
      };
    }
    if (!transcript) {
      throw new Error("Session transcript not found for export");
    }
    const rawTitle = (transcript.name || transcript.sessionId || "session")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .trim()
      .slice(0, 60);
    return {
      filename: `${rawTitle || "session"}.md`,
      content: exportTranscriptToMarkdown(transcript),
      mimeType: "text/markdown",
    };
  }

  async runHeadlessPrompt(params: {
    cwd?: string;
    prompt: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    permissionMode?: PermissionMode;
    appendSystemPromptPath?: string;
    name?: string;
    timeoutMs?: number;
    noSession?: boolean;
    botId?: string;
    delegationDepth?: number;
    signal?: AbortSignal;
  }): Promise<{ sessionId: string; sessionFile?: string; outputText: string }> {
    if (params.signal?.aborted) {
      throw new Error("Headless task execution aborted");
    }
    const exe = await resolvePiExecutable(this.options.getPiBinaryPath?.());
    if (!exe) {
      throw new Error("pi CLI is not installed or not found on PATH.");
    }
    const scratchDir = this.options.getScratchpadDir?.() || os.homedir();
    const resolvedCwd = params.cwd && fs.existsSync(params.cwd) ? params.cwd : scratchDir;
    if (!fs.existsSync(resolvedCwd)) {
      fs.mkdirSync(resolvedCwd, { recursive: true });
    }

    const sessionId = crypto.randomUUID();
    const permissionMode = params.permissionMode ?? "full";
    this.options.saveSessionMode?.(sessionId, { permissionMode, workflowMode: "default" });
    const modesFile = this.options.getSessionModesPath?.();
    const daemonUrl = this.options.getDaemonUrl?.();
    const daemonToken = this.options.getDaemonToken?.();
    const botsFile = this.options.getBotsFilePath?.();

    const piArgs = ["--mode", "rpc"];
    if (params.noSession) {
      piArgs.push("--no-session");
    } else {
      piArgs.push("--session-id", sessionId);
      if (params.name) {
        piArgs.push("--name", params.name);
      }
    }
    if (params.appendSystemPromptPath && fs.existsSync(params.appendSystemPromptPath)) {
      piArgs.push("--append-system-prompt", params.appendSystemPromptPath);
    }

    const rpc = new PiRpcProcess({
      command: exe.command,
      args: [...exe.baseArgs, ...piArgs],
      cwd: resolvedCwd,
      env: {
        PI_CODING_AGENT_DIR: this.options.agentDir,
        PIC_SESSION_ID: sessionId,
        ...(modesFile ? { PIC_MODES_FILE: modesFile } : {}),
        ...(daemonUrl ? { PIC_DAEMON_URL: daemonUrl } : {}),
        ...(daemonToken ? { PIC_DAEMON_TOKEN: daemonToken } : {}),
        ...(botsFile ? { PIC_BOTS_FILE: botsFile } : {}),
        ...(params.botId ? { PIC_BOT_ID: params.botId } : {}),
        PIC_BOT_DELEGATION_DEPTH: String(params.delegationDepth ?? 0),
      },
    });

    let lastAssistantText = "";
    let actualSessionId: string = sessionId;
    let actualSessionFile: string | undefined;

    rpc.start();
    try {
      const state = await rpc.getState();
      if (state.sessionId) actualSessionId = state.sessionId;
      if (state.sessionFile) actualSessionFile = state.sessionFile;

      if (params.model) {
        const slash = params.model.indexOf("/");
        if (slash > 0) {
          const provider = params.model.slice(0, slash);
          const modelId = params.model.slice(slash + 1);
          await rpc.setModel(provider, modelId).catch(() => undefined);
        }
      }
      if (params.thinkingLevel) {
        await rpc.setThinkingLevel(params.thinkingLevel).catch(() => undefined);
      }

      const timeoutMs = params.timeoutMs ?? 300_000;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error(`Headless task execution timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);

        const onAbort = () => {
          cleanup();
          void rpc.shutdown().catch(() => undefined);
          reject(new Error("Headless task execution aborted"));
        };

        const unsubEvent = rpc.onEvent((evt) => {
          if (evt.type === "message_end" && evt.message && typeof evt.message === "object") {
            const msg = evt.message as { role?: string; content?: string | ContentBlock[] };
            if (msg.role === "assistant") {
              const txt = extractTextFromContent(msg.content).trim();
              if (txt) lastAssistantText = txt;
            }
          } else if (evt.type === "extension_ui_request") {
            const req = evt as unknown as ExtensionUiRequest;
            rpc.sendExtensionUiResponse({
              id: req.id,
              confirmed: permissionMode === "full" || permissionMode === "auto",
              cancelled: !(permissionMode === "full" || permissionMode === "auto"),
            });
          } else if (evt.type === "agent_settled") {
            cleanup();
            resolve();
          }
        });

        const unsubExit = rpc.onExit((code) => {
          cleanup();
          if (code === 0 || lastAssistantText) {
            resolve();
          } else {
            const stderrLine = rpc.lastStderr.trim().split(/\r?\n/)[0] || `code=${code}`;
            reject(new Error(`Headless run exited unexpectedly (${stderrLine})`));
          }
        });

        const cleanup = () => {
          clearTimeout(timer);
          params.signal?.removeEventListener("abort", onAbort);
          unsubEvent();
          unsubExit();
        };

        if (params.signal) {
          if (params.signal.aborted) {
            onAbort();
            return;
          }
          params.signal.addEventListener("abort", onAbort, { once: true });
        }

        void rpc.prompt(params.prompt).catch((err) => {
          cleanup();
          reject(err instanceof Error ? err : new Error(String(err)));
        });
      });

      return {
        sessionId: actualSessionId,
        sessionFile: actualSessionFile,
        outputText: lastAssistantText,
      };
    } finally {
      await rpc.shutdown().catch(() => undefined);
      if (params.noSession) {
        this.options.removeSessionMode?.(sessionId);
      }
    }
  }

  async respondExtensionUi(sessionId: string, response: ExtensionUiResponse): Promise<void> {
    const s = this.getActiveSession(sessionId);
    s.pendingDialogs.delete(response.id);
    s.rpc.sendExtensionUiResponse(response);
  }

  async closeSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    this.sessions.delete(sessionId);
    await s.rpc.shutdown();
  }

  async shutdownAll(): Promise<void> {
    const all = Array.from(this.sessions.values());
    this.sessions.clear();
    await Promise.all(all.map((s) => s.rpc.shutdown()));
  }

  private handleRpcEvent(managed: ManagedSession, evt: PiRpcEventRecord): void {
    if (evt.type === "agent_start") {
      managed.isStreaming = true;
    } else if (evt.type === "agent_settled") {
      managed.isStreaming = false;
    } else if (evt.type === "session_info_changed" && typeof evt.name === "string") {
      managed.name = evt.name;
    } else if (evt.type === "extension_ui_request") {
      const req = evt as unknown as ExtensionUiRequest;
      if (
        req.method === "select" ||
        req.method === "confirm" ||
        req.method === "input" ||
        req.method === "editor"
      ) {
        managed.pendingDialogs.set(req.id, req);
      }
      this.emit(managed, "pi.extension_ui", req);
      return;
    }

    this.emit(managed, "pi.event", evt);
  }

  private emit(managed: ManagedSession, topic: string, payload: unknown): void {
    const envelope: SessionEventEnvelope = {
      seq: ++this.seq,
      epoch: this.epoch,
      topic,
      sessionId: managed.id,
      payload,
    };
    managed.eventBuffer.push(envelope);
    if (managed.eventBuffer.length > 500) {
      managed.eventBuffer.shift();
    }
    for (const fn of this.eventListeners) {
      fn(envelope);
    }
  }
}
