import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  ChatMessage,
  ExtensionUiRequest,
  ExtensionUiResponse,
  ImageContent,
  PiCommandInfo,
  PiModel,
  PiSessionState,
  PiSessionStats,
  SessionSummary,
  ThinkingLevel,
  WorkspaceEntry,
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
  cwd: string;
  workspaceId?: string;
  remoteDeviceId?: string;
  sessionFile?: string;
  name?: string;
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
    const byId = new Map<string, SessionSummary>();
    for (const s of disk) {
      byId.set(s.id, s);
    }

    for (const active of this.sessions.values()) {
      const existing = byId.get(active.id);
      if (existing) {
        existing.isRunning = active.isStreaming;
        existing.workspaceId = active.workspaceId ?? existing.workspaceId;
        existing.remoteDeviceId = active.remoteDeviceId ?? existing.remoteDeviceId;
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

  async openSession(params: {
    sessionId?: string;
    sessionFile?: string;
    cwd?: string;
    workspaceId?: string;
    remoteDeviceId?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    name?: string;
  }): Promise<{
    sessionId: string;
    state: PiSessionState;
    transcript: ParsedTranscript | null;
    pendingDialogs: ExtensionUiRequest[];
  }> {
    if (params.sessionId && this.sessions.has(params.sessionId)) {
      const existing = this.sessions.get(params.sessionId)!;
      if (existing.rpc.isAlive) {
        const state = await existing.rpc.getState();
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

    const ws = params.workspaceId ? this.options.resolveWorkspace?.(params.workspaceId) : undefined;
    const cwd = params.cwd || ws?.path || process.cwd();
    const remoteDeviceId = params.remoteDeviceId ?? ws?.remoteDeviceId;
    const sessionId = params.sessionId || crypto.randomUUID();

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
        },
      };
    }

    const rpc = new PiRpcProcess(spec);
    const managed: ManagedSession = {
      id: sessionId,
      cwd,
      workspaceId: params.workspaceId,
      remoteDeviceId,
      sessionFile: params.sessionFile,
      name: params.name,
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

    const state = await rpc.getState();
    if (state.sessionFile) {
      managed.sessionFile = state.sessionFile;
    }
    if (state.sessionName) {
      managed.name = state.sessionName;
    }
    if (state.sessionId && state.sessionId !== managed.id) {
      this.sessions.delete(managed.id);
      managed.id = state.sessionId;
      this.sessions.set(managed.id, managed);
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

  async fork(sessionId: string, entryId: string): Promise<{ text?: string; cancelled: boolean }> {
    return this.getActiveSession(sessionId).rpc.fork(entryId);
  }

  async getTree(sessionId: string): Promise<{ tree: unknown[]; leafId: string | null }> {
    return this.getActiveSession(sessionId).rpc.getTree();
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
