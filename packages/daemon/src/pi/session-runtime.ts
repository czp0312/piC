import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getSupportedThinkingLevels,
  type ChatMessage,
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
import { parseSessionTranscript, scanSessions, type ParsedTranscript } from "./session-scanner.js";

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
      getScratchpadDir?: () => string;
      getSessionModesPath?: () => string;
      getSessionMode?: (
        sessionId: string,
      ) => { permissionMode: PermissionMode; workflowMode: WorkflowMode } | undefined;
      saveSessionMode?: (
        sessionId: string,
        patch: { permissionMode?: PermissionMode; workflowMode?: WorkflowMode },
      ) => { permissionMode: PermissionMode; workflowMode: WorkflowMode };
      getDefaultModes?: () => { permissionMode: PermissionMode; workflowMode: WorkflowMode };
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
    const scratchDir = this.options.getScratchpadDir?.();
    const normScratch = scratchDir ? path.resolve(scratchDir).toLowerCase() : "";

    const byId = new Map<string, SessionSummary>();
    for (const s of disk) {
      s.archived = archivedSet.has(s.id);
      s.isScratchpad = Boolean(normScratch && s.cwd && path.resolve(s.cwd).toLowerCase() === normScratch);
      byId.set(s.id, s);
    }

    for (const active of this.sessions.values()) {
      const existing = byId.get(active.id);
      const isScratch = Boolean(
        normScratch && active.cwd && path.resolve(active.cwd).toLowerCase() === normScratch,
      );
      if (existing) {
        existing.isRunning = active.isStreaming;
        existing.workspaceId = active.workspaceId ?? existing.workspaceId;
        existing.remoteDeviceId = active.remoteDeviceId ?? existing.remoteDeviceId;
        existing.archived = archivedSet.has(active.id);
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

    list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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
    const cwd = params.noProject
      ? scratchDir || os.homedir()
      : params.cwd || ws?.path || scratchDir || process.cwd();
    const remoteDeviceId = params.noProject ? undefined : (params.remoteDeviceId ?? ws?.remoteDeviceId);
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

    const piArgs = ["--mode", "rpc"];
    const canResumeFile = Boolean(
      params.sessionFile && (remoteDeviceId || fs.existsSync(params.sessionFile)),
    );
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
      spec = {
        command: exe.command,
        args: [...exe.baseArgs, ...piArgs],
        cwd,
        env: {
          PI_CODING_AGENT_DIR: this.options.agentDir,
          PIC_SESSION_ID: sessionId,
          ...(modesFile ? { PIC_MODES_FILE: modesFile } : {}),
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

    const rawState = await rpc.getState();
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
  ): Promise<{
    text?: string;
    cancelled: boolean;
    newSessionId?: string;
    sessionFile?: string;
    state?: PiSessionState;
    transcript?: ParsedTranscript | null;
  }> {
    const managed = this.getActiveSession(sessionId);
    const res = await managed.rpc.fork(entryId);
    if (res.cancelled) {
      return res;
    }
    const branched = await this.finalizeBranchedSession(managed, sessionId);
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
    return { ...res, ...branched };
  }

  async getForkMessages(
    sessionId: string,
  ): Promise<{ messages: Array<{ entryId: string; text: string }> }> {
    return this.getActiveSession(sessionId).rpc.getForkMessages();
  }

  async getTree(sessionId: string): Promise<{
    tree: unknown[];
    leafId: string | null;
    forkMessages: Array<{ entryId: string; text: string }>;
    relatedBranches: SessionSummary[];
    currentSessionFile?: string;
  }> {
    const managed = this.getActiveSession(sessionId);
    const [treeRes, forkRes] = await Promise.all([
      managed.rpc.getTree(),
      managed.rpc.getForkMessages().catch(() => ({ messages: [] })),
    ]);

    const allSessions = this.listSessions({ limit: 300 });
    const normCurrentFile = managed.sessionFile ? path.resolve(managed.sessionFile).toLowerCase() : "";
    const currentSummary = allSessions.find(
      (s) => s.id === managed.id || (normCurrentFile && s.filePath && path.resolve(s.filePath).toLowerCase() === normCurrentFile),
    );
    const normParent = currentSummary?.parentSession
      ? path.resolve(currentSummary.parentSession).toLowerCase()
      : "";

    const relatedBranches = allSessions.filter((s) => {
      const sFile = s.filePath ? path.resolve(s.filePath).toLowerCase() : "";
      const sParent = s.parentSession ? path.resolve(s.parentSession).toLowerCase() : "";
      if (s.id === managed.id) return true;
      if (normCurrentFile && sParent === normCurrentFile) return true;
      if (normParent && (sFile === normParent || sParent === normParent)) return true;
      return false;
    });

    return {
      tree: treeRes.tree,
      leafId: treeRes.leafId,
      forkMessages: forkRes.messages,
      relatedBranches,
      currentSessionFile: managed.sessionFile,
    };
  }

  async setSessionName(sessionId: string, name: string): Promise<void> {
    const s = this.getActiveSession(sessionId);
    s.name = name;
    await s.rpc.setSessionName(name);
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
