import { describe, expect, it } from "vitest";
import {
  ClientHelloSchema,
  DirectoryEntrySchema,
  PROTOCOL_VERSION,
  RemoteDeviceRuntimeStatusSchema,
  RpcResponseSchema,
  WorkspaceEntrySchema,
  decodePairingOffer,
  encodePairingOffer,
  getSupportedThinkingLevels,
  type PairingOfferV1,
} from "./index.js";

describe("@pic/protocol", () => {
  it("validates client hello envelope with forward-compatible fields", () => {
    const parsed = ClientHelloSchema.parse({
      type: "hello",
      clientId: "desktop-1",
      clientType: "desktop",
      protocolVersion: PROTOCOL_VERSION,
      capabilities: ["streaming", "e2ee"],
      extraFutureField: true,
    });
    expect(parsed.clientId).toBe("desktop-1");
    expect(parsed.capabilities).toEqual(["streaming", "e2ee"]);
  });

  it("validates rpc response ok and error variants", () => {
    const okRes = RpcResponseSchema.parse({
      type: "rpc.response",
      id: "1",
      ok: true,
      data: { ready: true },
    });
    expect(okRes.ok).toBe(true);

    const errRes = RpcResponseSchema.parse({
      type: "rpc.response",
      id: "2",
      ok: false,
      error: { code: "NOT_FOUND", message: "Missing session" },
    });
    expect(errRes.ok).toBe(false);
  });

  it("encodes and decodes mobile pairing offers losslessly", () => {
    const offer: PairingOfferV1 = {
      v: 1,
      serverId: "srv_test123",
      serverName: "DESKTOP-PIC",
      daemonPublicKeyB64: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      endpoints: {
        local: "ws://127.0.0.1:6789/ws",
        lan: ["ws://192.168.1.42:6789/ws"],
        relay: { url: "wss://relay.example.com/ws", useTls: true },
      },
      minimumSecurityMode: "protected",
      authRequired: true,
    };

    const uri = encodePairingOffer(offer);
    expect(uri.startsWith("pic://connect#offer=")).toBe(true);
    const decoded = decodePairingOffer(uri);
    expect(decoded).toEqual(offer);
  });

  it("validates remote and WSL sidebar workspace entries", () => {
    const wslWorkspace = WorkspaceEntrySchema.parse({
      id: "wks_1234",
      name: "backend-api",
      path: "/home/dev/backend-api",
      hostKind: "wsl",
      remoteDeviceId: "dev_wsl_ubuntu",
      deviceLabel: "Ubuntu-24.04",
      pinned: true,
      lastOpenedAt: "2026-12-07T12:00:00.000Z",
    });
    expect(wslWorkspace.hostKind).toBe("wsl");
    expect(wslWorkspace.pinned).toBe(true);
    expect(wslWorkspace.deviceLabel).toBe("Ubuntu-24.04");

    const status = RemoteDeviceRuntimeStatusSchema.parse({
      deviceId: "dev_wsl_ubuntu",
      status: "online",
      piVersion: "1.7.0",
      checkedAt: "2026-12-07T12:00:00.000Z",
    });
    expect(status.status).toBe("online");

    const dir = DirectoryEntrySchema.parse({
      name: "src",
      path: "/home/dev/backend-api/src",
      isDirectory: true,
    });
    expect(dir.isDirectory).toBe(true);
  });

  it("filters supported thinking levels accurately per model capabilities", () => {
    expect(
      getSupportedThinkingLevels({ id: "gpt-4o-mini", provider: "openai", reasoning: false }),
    ).toEqual(["off"]);

    expect(
      getSupportedThinkingLevels({ id: "deepseek-r1", provider: "deepseek", reasoning: true }),
    ).toEqual(["off", "minimal", "low", "medium", "high"]);

    expect(
      getSupportedThinkingLevels({
        id: "claude-opus-4-6",
        provider: "anthropic",
        reasoning: true,
        thinkingLevelMap: { xhigh: "xhigh", max: "max" },
      }),
    ).toEqual(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);

    expect(
      getSupportedThinkingLevels({
        id: "o3",
        provider: "openai",
        reasoning: true,
        thinkingLevelMap: { off: null, minimal: null, xhigh: "xhigh" },
      }),
    ).toEqual(["low", "medium", "high", "xhigh"]);
  });
});
