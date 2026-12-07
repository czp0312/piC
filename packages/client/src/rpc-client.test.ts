import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION } from "@pic/protocol";
import { PicClient, RpcError } from "./rpc-client.js";
import type { DaemonTransport } from "./transport.js";

class MockTransport implements DaemonTransport {
  readonly isLocal = true;
  readonly supportsDrain = true;
  sent: string[] = [];
  private openListeners = new Set<() => void>();
  private messageListeners = new Set<(data: string) => void>();
  private closeListeners = new Set<(code: number, reason: string) => void>();
  private errorListeners = new Set<(error: Error) => void>();

  connect(): void {
    queueMicrotask(() => {
      for (const fn of this.openListeners) fn();
    });
  }

  send(data: string): void {
    this.sent.push(data);
    const msg = JSON.parse(data) as { type: string; id?: string; method?: string };
    if (msg.type === "hello") {
      queueMicrotask(() => {
        this.emitMessage(
          JSON.stringify({
            type: "hello.ok",
            serverId: "srv_mock",
            version: "0.1.0",
            protocolVersion: PROTOCOL_VERSION,
            hostname: "mock-host",
            platform: "win32",
            features: { mobilePairing: true, remoteWorkspaces: true },
            piStatus: { installed: true, version: "1.7.0", agentDir: "C:/mock/.pi/agent" },
          }),
        );
      });
    } else if (msg.type === "rpc.request") {
      queueMicrotask(() => {
        if (msg.method === "fail.test") {
          this.emitMessage(
            JSON.stringify({
              type: "rpc.response",
              id: msg.id,
              ok: false,
              error: { code: "BOOM", message: "Expected test failure" },
            }),
          );
        } else {
          this.emitMessage(
            JSON.stringify({
              type: "rpc.response",
              id: msg.id,
              ok: true,
              data: { method: msg.method, ok: true },
            }),
          );
        }
      });
    }
  }

  close(code = 1000, reason = "closed"): void {
    for (const fn of this.closeListeners) fn(code, reason);
  }

  emitMessage(raw: string): void {
    for (const fn of this.messageListeners) fn(raw);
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

describe("@pic/client PicClient", () => {
  it("handshakes, correlates RPC calls, propagates RpcError, and dispatches topic events", async () => {
    const transport = new MockTransport();
    const client = new PicClient({
      transport,
      pingIntervalMs: 0,
      autoReconnect: false,
    });

    const info = await client.connect();
    expect(info.serverId).toBe("srv_mock");
    expect(info.piStatus.version).toBe("1.7.0");

    const res = await client.request<{ method: string; ok: boolean }>("system.ping");
    expect(res).toEqual({ method: "system.ping", ok: true });

    await expect(client.request("fail.test")).rejects.toBeInstanceOf(RpcError);

    const events: unknown[] = [];
    client.onTopic("remote.status_changed", (evt) => events.push(evt.payload));
    transport.emitMessage(
      JSON.stringify({
        type: "event",
        seq: 1,
        epoch: 1,
        topic: "remote.status_changed",
        payload: { deviceId: "wsl-ubuntu", status: "online" },
      }),
    );
    expect(events).toEqual([{ deviceId: "wsl-ubuntu", status: "online" }]);

    client.dispose();
  });
});
