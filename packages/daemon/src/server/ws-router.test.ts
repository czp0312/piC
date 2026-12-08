import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";
import { afterEach, describe, expect, it } from "vitest";
import { PicClient, WebSocketTransport, type WebSocketConstructor } from "@pic/client";
import { decodePairingOffer, type MobilePairingStatus, type UsageStatsReport } from "@pic/protocol";
import { startDaemon } from "../index.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-ws-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("DaemonServer HTTP & WS integration", () => {
  it("boots daemon, completes PicClient handshake, manages workspaces, and issues mobile QR offer", async () => {
    const root = makeTempDir();
    const dataDir = path.join(root, "pic-data");
    const agentDir = path.join(root, "pi-agent");
    const projDir = path.join(root, "sample-project");
    const fakePiCli = path.join(root, "fake-pi.mjs");
    fs.mkdirSync(agentDir, { recursive: true });
    fs.mkdirSync(projDir, { recursive: true });
    fs.writeFileSync(fakePiCli, 'console.log("0.99.0");\n', "utf8");

    const { server, port, store } = await startDaemon({
      dataDir,
      agentDir,
      host: "127.0.0.1",
      port: 0,
    });
    store.updateAppSettings({ piBinaryPath: fakePiCli });

    try {
      const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthJson = (await healthRes.json()) as { ok: boolean };
      expect(healthJson.ok).toBe(true);

      const statusRes = await fetch(`http://127.0.0.1:${port}/api/status`);
      expect(statusRes.status).toBe(200);
      const statusJson = (await statusRes.json()) as { piStatus: { installed: boolean; version?: string } };
      expect(statusJson.piStatus.installed).toBe(true);

      const client = new PicClient({
        transport: new WebSocketTransport({
          url: `ws://127.0.0.1:${port}/ws`,
          WebSocketImpl: WebSocket as unknown as WebSocketConstructor,
        }),
        clientType: "desktop",
        auth: { token: store.sessionLocalToken },
        autoReconnect: false,
        pingIntervalMs: 0,
      });

      const hello = await client.connect();
      expect(hello.features.piRpc).toBe(true);
      expect(hello.features.mobilePairing).toBe(true);

      const added = await client.request<{ id: string; hostKind: string }>("workspace.add", {
        path: projDir,
      });
      expect(added.hostKind).toBe("local");

      const browsed = await client.request<{ currentPath: string; entries: unknown[] }>(
        "workspace.browseDirectory",
        { dirPath: root },
      );
      expect(browsed.entries.length).toBeGreaterThanOrEqual(3);

      const pairing = await client.request<MobilePairingStatus>("mobile.getPairingOffer");
      expect(pairing.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);
      const decoded = decodePairingOffer(pairing.offerUri);
      expect(decoded.serverId).toBe(hello.serverId);

      const stats = await client.request<UsageStatsReport>("stats.getReport", { range: "30d" });
      expect(stats.summary.totalTokens).toBe(0);

      client.dispose();
    } finally {
      await server.stop();
    }
  });
});
