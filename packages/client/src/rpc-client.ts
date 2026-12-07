import {
  PROTOCOL_VERSION,
  ServerEventSchema,
  type ClientType,
  type ServerEvent,
  type ServerHelloOk,
} from "@pic/protocol";
import type { DaemonTransport } from "./transport.js";

export interface PicClientOptions {
  transport: DaemonTransport;
  clientId?: string;
  clientType?: ClientType;
  capabilities?: string[];
  auth?: { token?: string; password?: string };
  pingIntervalMs?: number;
  requestTimeoutMs?: number;
  autoReconnect?: boolean;
}

export type ConnectionState = "disconnected" | "connecting" | "connected";

interface PendingRequest {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class RpcError extends Error {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "RpcError";
    this.code = code;
    this.details = details;
  }
}

export class PicClient {
  private readonly transport: DaemonTransport;
  private readonly clientId: string;
  private readonly clientType: ClientType;
  private readonly capabilities: string[];
  private readonly auth?: { token?: string; password?: string };
  private readonly pingIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly autoReconnect: boolean;

  private state: ConnectionState = "disconnected";
  private serverInfo: ServerHelloOk | null = null;
  private pending = new Map<string, PendingRequest>();
  private eventListeners = new Set<(event: ServerEvent) => void>();
  private topicListeners = new Map<string, Set<(event: ServerEvent) => void>>();
  private stateListeners = new Set<(state: ConnectionState, info: ServerHelloOk | null) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private manuallyClosed = false;
  private helloPromise: {
    resolve(info: ServerHelloOk): void;
    reject(err: Error): void;
  } | null = null;
  private unsubscribers: Array<() => void> = [];

  constructor(options: PicClientOptions) {
    this.transport = options.transport;
    this.clientId = options.clientId ?? `${options.clientType ?? "web"}-${makeUuid().slice(0, 8)}`;
    this.clientType = options.clientType ?? "web";
    this.capabilities = options.capabilities ?? ["streaming", "remote-workspaces", "e2ee"];
    this.auth = options.auth;
    this.pingIntervalMs = options.pingIntervalMs ?? 10_000;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
    this.autoReconnect = options.autoReconnect ?? true;

    this.bindTransport();
  }

  get connectionState(): ConnectionState {
    return this.state;
  }

  get info(): ServerHelloOk | null {
    return this.serverInfo;
  }

  private bindTransport(): void {
    this.unsubscribers.push(
      this.transport.onOpen(() => {
        try {
          this.transport.send(
            JSON.stringify({
              type: "hello",
              clientId: this.clientId,
              clientType: this.clientType,
              protocolVersion: PROTOCOL_VERSION,
              capabilities: this.capabilities,
              auth: this.auth,
            }),
          );
        } catch (err) {
          this.rejectHello(err instanceof Error ? err : new Error(String(err)));
        }
      }),
      this.transport.onMessage((raw) => {
        this.handleMessage(raw);
      }),
      this.transport.onClose((code, reason) => {
        this.cleanupAfterClose(new Error(`Connection closed (${code}): ${reason || "no reason"}`));
      }),
      this.transport.onError((err) => {
        if (this.state === "connecting") {
          this.rejectHello(err);
        }
      }),
    );
  }

  connect(): Promise<ServerHelloOk> {
    if (this.state === "connected" && this.serverInfo) {
      return Promise.resolve(this.serverInfo);
    }
    this.manuallyClosed = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.setState("connecting", null);

    return new Promise<ServerHelloOk>((resolve, reject) => {
      this.helloPromise = { resolve, reject };
      this.transport.connect();
    });
  }

  disconnect(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    this.rejectAllPending(new Error("Client disconnected"));
    this.rejectHello(new Error("Client disconnected"));
    this.transport.close(1000, "client disconnect");
    this.setState("disconnected", null);
  }

  dispose(): void {
    this.disconnect();
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    this.eventListeners.clear();
    this.topicListeners.clear();
    this.stateListeners.clear();
  }

  async request<T = unknown>(method: string, params?: unknown, timeoutMs?: number): Promise<T> {
    if (this.state !== "connected") {
      throw new Error(`Cannot call ${method}: daemon is ${this.state}`);
    }
    const id = makeUuid();
    const effectiveTimeout = timeoutMs ?? this.requestTimeoutMs;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC request timed out after ${effectiveTimeout}ms: ${method}`));
      }, effectiveTimeout);

      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer,
      });

      try {
        this.transport.send(
          JSON.stringify({
            type: "rpc.request",
            id,
            method,
            params,
          }),
        );
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  onEvent(listener: (event: ServerEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onTopic(topic: string, listener: (event: ServerEvent) => void): () => void {
    let set = this.topicListeners.get(topic);
    if (!set) {
      set = new Set();
      this.topicListeners.set(topic, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.topicListeners.delete(topic);
      }
    };
  }

  onStateChange(listener: (state: ConnectionState, info: ServerHelloOk | null) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private handleMessage(raw: string): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = parsed.type;
    if (type === "hello.ok") {
      const info = parsed as unknown as ServerHelloOk;
      this.reconnectAttempts = 0;
      this.setState("connected", info);
      this.startPing();
      const pendingHello = this.helloPromise;
      this.helloPromise = null;
      pendingHello?.resolve(info);
      return;
    }

    if (type === "hello.rejected") {
      const code = String(parsed.code ?? "AUTH_REJECTED");
      const message = String(parsed.message ?? "Handshake rejected");
      this.manuallyClosed = true;
      this.rejectHello(new RpcError(code, message));
      this.transport.close(4401, message);
      return;
    }

    if (type === "rpc.response") {
      const id = String(parsed.id ?? "");
      const req = this.pending.get(id);
      if (!req) return;
      clearTimeout(req.timer);
      this.pending.delete(id);
      if (parsed.ok) {
        req.resolve(parsed.data);
      } else {
        const err = (parsed.error as { code?: string; message?: string; details?: unknown }) ?? {};
        req.reject(new RpcError(err.code ?? "RPC_ERROR", err.message ?? "RPC failed", err.details));
      }
      return;
    }

    if (type === "event") {
      const result = ServerEventSchema.safeParse(parsed);
      if (!result.success) return;
      const evt = result.data;
      for (const fn of this.eventListeners) fn(evt);
      const topicSet = this.topicListeners.get(evt.topic);
      if (topicSet) {
        for (const fn of topicSet) fn(evt);
      }
      return;
    }
  }

  private startPing(): void {
    this.stopPing();
    if (this.pingIntervalMs <= 0) return;
    this.pingTimer = setInterval(() => {
      if (this.state !== "connected") return;
      try {
        this.transport.send(JSON.stringify({ type: "ping", ts: Date.now() }));
      } catch {
        // Transport close handler handles disconnect
      }
    }, this.pingIntervalMs);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private cleanupAfterClose(err: Error): void {
    this.stopPing();
    this.rejectAllPending(err);
    this.rejectHello(err);
    this.setState("disconnected", null);

    if (!this.manuallyClosed && this.autoReconnect) {
      const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 15_000);
      this.reconnectAttempts += 1;
      this.reconnectTimer = setTimeout(() => {
        void this.connect().catch(() => {
          // Next close/error schedules next attempt
        });
      }, delay);
    }
  }

  private rejectAllPending(err: Error): void {
    for (const [id, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(err);
      this.pending.delete(id);
    }
  }

  private rejectHello(err: Error): void {
    const pending = this.helloPromise;
    this.helloPromise = null;
    pending?.reject(err);
  }

  private setState(next: ConnectionState, info: ServerHelloOk | null): void {
    this.state = next;
    this.serverInfo = info;
    for (const fn of this.stateListeners) {
      fn(next, info);
    }
  }
}
