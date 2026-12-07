export interface DaemonTransport {
  readonly isLocal: boolean;
  readonly supportsDrain: boolean;
  connect(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onOpen(listener: () => void): () => void;
  onMessage(listener: (data: string) => void): () => void;
  onClose(listener: (code: number, reason: string) => void): () => void;
  onError(listener: (error: Error) => void): () => void;
}

export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open", listener: () => void): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: (event: { code: number; reason: string }) => void): void;
  addEventListener(type: "error", listener: () => void): void;
}

export type WebSocketConstructor = new (url: string) => WebSocketLike;

export class WebSocketTransport implements DaemonTransport {
  readonly isLocal: boolean;
  readonly supportsDrain = true;

  private readonly url: string;
  private readonly wsImpl: WebSocketConstructor;
  private ws: WebSocketLike | null = null;
  private openListeners = new Set<() => void>();
  private messageListeners = new Set<(data: string) => void>();
  private closeListeners = new Set<(code: number, reason: string) => void>();
  private errorListeners = new Set<(error: Error) => void>();

  constructor(options: { url: string; isLocal?: boolean; WebSocketImpl?: WebSocketConstructor }) {
    this.url = options.url;
    this.isLocal = options.isLocal ?? /^(wss?:\/\/)?(127\.0\.0\.1|localhost|\[::1\])[:/]/i.test(options.url);
    const ctor = options.WebSocketImpl ?? (globalThis.WebSocket as unknown as WebSocketConstructor | undefined);
    if (!ctor) {
      throw new Error("No WebSocket implementation available in this environment.");
    }
    this.wsImpl = ctor;
  }

  connect(): void {
    if (this.ws) {
      this.close(1000, "reconnect");
    }
    const ws = new this.wsImpl(this.url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      for (const fn of this.openListeners) fn();
    });

    ws.addEventListener("message", (event) => {
      if (this.ws !== ws) return;
      const text = typeof event.data === "string" ? event.data : String(event.data ?? "");
      for (const fn of this.messageListeners) fn(text);
    });

    ws.addEventListener("close", (event) => {
      if (this.ws !== ws) return;
      this.ws = null;
      for (const fn of this.closeListeners) fn(event.code ?? 1000, event.reason ?? "");
    });

    ws.addEventListener("error", () => {
      if (this.ws !== ws) return;
      const err = new Error(`WebSocket transport error (${this.url})`);
      for (const fn of this.errorListeners) fn(err);
    });
  }

  send(data: string): void {
    if (!this.ws || this.ws.readyState !== 1) {
      throw new Error("WebSocket is not open");
    }
    this.ws.send(data);
  }

  close(code = 1000, reason = "client close"): void {
    if (!this.ws) return;
    const current = this.ws;
    this.ws = null;
    try {
      current.close(code, reason);
    } catch {
      // Ignore already-closed sockets
    }
  }

  onOpen(listener: () => void): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  onMessage(listener: (data: string) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onClose(listener: (code: number, reason: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  onError(listener: (error: Error) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }
}
