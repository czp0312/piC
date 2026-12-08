import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type {
  ExtensionUiResponse,
  ImageContent,
  PiCommandInfo,
  PiModel,
  PiSessionState,
  PiSessionStats,
  ThinkingLevel,
} from "@pic/protocol";

/**
 * Strict LF-only UTF-8 JSONL decoder as mandated by Pi RPC docs.
 * Never splits on U+2028/U+2029 and safely handles multi-byte UTF-8 sequences split across chunks.
 */
export class JsonlBufferDecoder {
  private buffer: Buffer = Buffer.alloc(0);

  push(chunk: Buffer | Uint8Array): string[] {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (buf.length === 0) return [];
    this.buffer = this.buffer.length === 0 ? buf : Buffer.concat([this.buffer, buf]);

    const lines: string[] = [];
    let start = 0;
    while (start < this.buffer.length) {
      const nlIdx = this.buffer.indexOf(0x0a, start);
      if (nlIdx === -1) break;
      const end = nlIdx > start && this.buffer[nlIdx - 1] === 0x0d ? nlIdx - 1 : nlIdx;
      const line = this.buffer.subarray(start, end).toString("utf8");
      if (line.length > 0) {
        lines.push(line);
      }
      start = nlIdx + 1;
    }

    if (start > 0) {
      this.buffer = start >= this.buffer.length ? Buffer.alloc(0) : Buffer.from(this.buffer.subarray(start));
    }
    return lines;
  }

  flush(): string[] {
    if (this.buffer.length === 0) return [];
    const end =
      this.buffer[this.buffer.length - 1] === 0x0d ? this.buffer.length - 1 : this.buffer.length;
    const text = this.buffer.subarray(0, end).toString("utf8").trim();
    this.buffer = Buffer.alloc(0);
    return text.length > 0 ? [text] : [];
  }
}

export interface PiRpcSpawnSpec {
  command: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string | undefined>;
}

export interface PiRpcResponseRecord {
  id?: string;
  type: "response";
  command: string;
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface PiRpcEventRecord {
  type: string;
  [key: string]: unknown;
}

interface PendingRpcCall {
  command: string;
  resolve(data: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

export class PiRpcProcess {
  private child: ChildProcessWithoutNullStreams | null = null;
  private readonly decoder = new JsonlBufferDecoder();
  private readonly pending = new Map<string, PendingRpcCall>();
  private readonly eventListeners = new Set<(event: PiRpcEventRecord) => void>();
  private readonly stderrListeners = new Set<(text: string) => void>();
  private readonly exitListeners = new Set<(code: number | null, signal: string | null) => void>();
  private reqCounter = 0;
  private closed = false;
  private stderrTail = "";

  constructor(private readonly spec: PiRpcSpawnSpec) {}

  get isAlive(): boolean {
    return Boolean(this.child && !this.closed && this.child.exitCode === null);
  }

  get lastStderr(): string {
    return this.stderrTail;
  }

  start(): void {
    if (this.child) return;
    this.closed = false;
    const child = spawn(this.spec.command, this.spec.args, {
      cwd: this.spec.cwd,
      env: this.spec.env ? { ...process.env, ...this.spec.env } : process.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    child.stdout.on("data", (chunk: Buffer) => {
      const lines = this.decoder.push(chunk);
      for (const line of lines) {
        this.handleLine(line);
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      this.stderrTail = (this.stderrTail + text).slice(-4000);
      for (const fn of this.stderrListeners) fn(text);
    });

    child.on("error", (err) => {
      this.rejectAllPending(err);
    });

    child.on("close", (code, signal) => {
      for (const line of this.decoder.flush()) {
        this.handleLine(line);
      }
      this.closed = true;
      this.child = null;
      const trimmedStderr = this.stderrTail.trim();
      const firstLine = trimmedStderr ? trimmedStderr.split(/\r?\n/)[0]?.trim() : "";
      const exitMsg = firstLine
        ? `Pi RPC process exited (code=${code}, signal=${signal}): ${firstLine}`
        : `Pi RPC process exited (code=${code}, signal=${signal})`;
      this.rejectAllPending(new Error(exitMsg));
      for (const fn of this.exitListeners) fn(code, signal);
    });
  }

  onEvent(listener: (event: PiRpcEventRecord) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onStderr(listener: (text: string) => void): () => void {
    this.stderrListeners.add(listener);
    return () => this.stderrListeners.delete(listener);
  }

  onExit(listener: (code: number | null, signal: string | null) => void): () => void {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  async sendCommand<T = unknown>(
    type: string,
    payload: Record<string, unknown> = {},
    timeoutMs = 30_000,
  ): Promise<T> {
    if (!this.child || this.closed) {
      throw new Error(`Pi RPC process is not running (command=${type})`);
    }
    const id = `pic-${++this.reqCounter}`;
    const record = JSON.stringify({ id, type, ...payload }) + "\n";

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Pi RPC command timed out after ${timeoutMs}ms: ${type}`));
      }, timeoutMs);

      this.pending.set(id, {
        command: type,
        resolve: (data) => resolve(data as T),
        reject,
        timer,
      });

      this.writeLine(record, (err) => {
        if (!err) return;
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      });
    });
  }

  sendExtensionUiResponse(response: ExtensionUiResponse): void {
    if (!this.child || this.closed) return;
    const record = JSON.stringify({ type: "extension_ui_response", ...response }) + "\n";
    this.writeLine(record);
  }

  async prompt(
    message: string,
    options?: { images?: ImageContent[]; streamingBehavior?: "steer" | "followUp" },
  ): Promise<{ disposition: "started" | "queued" | "handled" }> {
    return this.sendCommand("prompt", {
      message,
      ...(options?.images?.length ? { images: options.images } : {}),
      ...(options?.streamingBehavior ? { streamingBehavior: options.streamingBehavior } : {}),
    });
  }

  async steer(message: string, images?: ImageContent[]): Promise<{ disposition: string }> {
    return this.sendCommand("steer", {
      message,
      ...(images?.length ? { images } : {}),
    });
  }

  async followUp(message: string, images?: ImageContent[]): Promise<{ disposition: string }> {
    return this.sendCommand("follow_up", {
      message,
      ...(images?.length ? { images } : {}),
    });
  }

  async abort(): Promise<void> {
    await this.sendCommand("abort", {}, 15_000);
  }

  async clearQueue(): Promise<{ steering: string[]; followUp: string[] }> {
    return this.sendCommand("clear_queue");
  }

  async newSession(parentSession?: string): Promise<{ cancelled: boolean }> {
    return this.sendCommand("new_session", parentSession ? { parentSession } : {});
  }

  async getState(): Promise<PiSessionState> {
    return this.sendCommand("get_state");
  }

  async getMessages(): Promise<{ messages: unknown[] }> {
    return this.sendCommand("get_messages");
  }

  async setModel(provider: string, modelId: string): Promise<PiModel> {
    return this.sendCommand("set_model", { provider, modelId });
  }

  async getAvailableModels(): Promise<{ models: PiModel[] }> {
    return this.sendCommand("get_available_models");
  }

  async setThinkingLevel(level: ThinkingLevel): Promise<void> {
    await this.sendCommand("set_thinking_level", { level });
  }

  async getAvailableThinkingLevels(): Promise<{ levels: ThinkingLevel[] }> {
    return this.sendCommand("get_available_thinking_levels");
  }

  async setSteeringMode(mode: "all" | "one-at-a-time"): Promise<void> {
    await this.sendCommand("set_steering_mode", { mode });
  }

  async setFollowUpMode(mode: "all" | "one-at-a-time"): Promise<void> {
    await this.sendCommand("set_follow_up_mode", { mode });
  }

  async compact(customInstructions?: string): Promise<unknown> {
    return this.sendCommand(
      "compact",
      customInstructions ? { customInstructions } : {},
      120_000,
    );
  }

  async setAutoCompaction(enabled: boolean): Promise<void> {
    await this.sendCommand("set_auto_compaction", { enabled });
  }

  async setAutoRetry(enabled: boolean): Promise<void> {
    await this.sendCommand("set_auto_retry", { enabled });
  }

  async bash(
    command: string,
    excludeFromContext = false,
  ): Promise<{ output: string; exitCode: number; cancelled: boolean; truncated: boolean }> {
    return this.sendCommand("bash", { command, excludeFromContext }, 120_000);
  }

  async abortBash(): Promise<void> {
    await this.sendCommand("abort_bash");
  }

  async getSessionStats(): Promise<PiSessionStats> {
    return this.sendCommand("get_session_stats");
  }

  async switchSession(sessionPath: string): Promise<{ cancelled: boolean }> {
    return this.sendCommand("switch_session", { sessionPath });
  }

  async fork(entryId: string): Promise<{ text?: string; cancelled: boolean }> {
    return this.sendCommand("fork", { entryId });
  }

  async clone(): Promise<{ cancelled: boolean }> {
    return this.sendCommand("clone");
  }

  async getForkMessages(): Promise<{ messages: Array<{ entryId: string; text: string }> }> {
    return this.sendCommand("get_fork_messages");
  }

  async getEntries(since?: string): Promise<{ entries: unknown[]; leafId: string | null }> {
    return this.sendCommand("get_entries", since ? { since } : {});
  }

  async getTree(): Promise<{ tree: unknown[]; leafId: string | null }> {
    return this.sendCommand("get_tree");
  }

  async setSessionName(name: string): Promise<void> {
    await this.sendCommand("set_session_name", { name });
  }

  async getCommands(): Promise<{ commands: PiCommandInfo[] }> {
    return this.sendCommand("get_commands");
  }

  async shutdown(graceMs = 3000): Promise<void> {
    const child = this.child;
    if (!child || this.closed) return;
    this.closed = true;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        resolve();
      };

      child.once("close", finish);
      try {
        child.stdin.end();
      } catch {
        // Ignore
      }

      const killTimer = setTimeout(() => {
        try {
          child.kill("SIGTERM");
        } catch {
          // Ignore
        }
        setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {
            // Ignore
          }
          finish();
        }, 500);
      }, graceMs);
    });
  }

  private writeLine(line: string, cb?: (err?: Error | null) => void): void {
    const child = this.child;
    if (!child || !child.stdin.writable) {
      cb?.(new Error("Pi stdin is not writable"));
      return;
    }
    child.stdin.write(line, "utf8", cb);
  }

  private handleLine(line: string): void {
    let record: Record<string, unknown>;
    try {
      record = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }

    if (record.type === "response") {
      const resp = record as unknown as PiRpcResponseRecord;
      if (resp.id && this.pending.has(resp.id)) {
        const call = this.pending.get(resp.id)!;
        clearTimeout(call.timer);
        this.pending.delete(resp.id);
        if (resp.success) {
          call.resolve(resp.data);
        } else {
          call.reject(new Error(resp.error ?? `Pi command failed: ${call.command}`));
        }
      }
      return;
    }

    const evt = record as PiRpcEventRecord;
    for (const fn of this.eventListeners) {
      fn(evt);
    }
  }

  private rejectAllPending(err: Error): void {
    for (const [id, call] of this.pending.entries()) {
      clearTimeout(call.timer);
      call.reject(err);
      this.pending.delete(id);
    }
  }
}
