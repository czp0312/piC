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
    fs.writeFileSync(
      fakePiCli,
      `import readline from "node:readline";
if (process.argv.includes("--version")) {
  console.log("0.99.0");
  process.exit(0);
}
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  const cmd = JSON.parse(trimmed);
  if (cmd.type === "get_state") {
    console.log(JSON.stringify({ type: "response", id: cmd.id, command: "get_state", success: true, data: { sessionId: "fake-sub-1", isStreaming: false, isCompacting: false } }));
  } else if (cmd.type === "prompt") {
    console.log(JSON.stringify({ type: "response", id: cmd.id, command: "prompt", success: true, data: { disposition: "started" } }));
    const hasNoSession = process.argv.includes("--no-session");
    const hasPromptFile = process.argv.includes("--append-system-prompt");
    const reply = \`Ally reply | noSession=\${hasNoSession} | promptFile=\${hasPromptFile} | botId=\${process.env.PIC_BOT_ID} | depth=\${process.env.PIC_BOT_DELEGATION_DEPTH}\`;
    console.log(JSON.stringify({ type: "message_end", message: { role: "assistant", content: reply } }));
    console.log(JSON.stringify({ type: "agent_settled" }));
  }
});
`,
      "utf8",
    );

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

      const detectedEnv = await client.request<{
        platform: string;
        piCandidates: Array<{ value: string }>;
        shellCandidates: Array<{ value: string }>;
        workspaceCandidates: Array<{ value: string }>;
      }>("system.detectEnvironment");
      expect(detectedEnv.platform).toBe(process.platform);
      expect(detectedEnv.shellCandidates.length).toBeGreaterThanOrEqual(1);
      expect(detectedEnv.workspaceCandidates.some((w) => w.value === projDir)).toBe(true);
      expect(detectedEnv.piCandidates.some((p) => p.value === fakePiCli)).toBe(true);

      const updateStatus = await client.request<{ app: { currentVersion: string | null } }>(
        "updates.getStatus",
      );
      expect(updateStatus.app.currentVersion).toBeTruthy();

      // Internal Bot delegation endpoint enforces Bearer auth and runs independent subtask
      const unauthRes = await fetch(`http://127.0.0.1:${port}/api/internal/bots/delegate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot: "Ally", task: "Say hello" }),
      });
      expect(unauthRes.status).toBe(401);

      store.updateAppSettings({ builtinPlugins: { "pic-bots": false } });
      const disabledRes = await fetch(`http://127.0.0.1:${port}/api/internal/bots/delegate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${store.sessionLocalToken}`,
        },
        body: JSON.stringify({ bot: "Ally", task: "Say hello" }),
      });
      expect(disabledRes.status).toBe(403);
      store.updateAppSettings({ builtinPlugins: { "pic-bots": true } });

      const delegateRes = await fetch(`http://127.0.0.1:${port}/api/internal/bots/delegate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${store.sessionLocalToken}`,
        },
        body: JSON.stringify({ bot: "@ally", task: "Check workspace", callerCwd: projDir }),
      });
      expect(delegateRes.status).toBe(200);
      const delegateJson = (await delegateRes.json()) as {
        botId: string;
        botName: string;
        cwd: string;
        outputText: string;
      };
      expect(delegateJson.botId).toBe("primary");
      expect(delegateJson.botName).toBe("Ally");
      expect(delegateJson.cwd).toBe(projDir);
      expect(delegateJson.outputText).toContain("noSession=true");
      expect(delegateJson.outputText).toContain("promptFile=true");
      expect(delegateJson.outputText).toContain("botId=primary");
      expect(delegateJson.outputText).toContain("depth=1");

      client.dispose();
    } finally {
      await server.stop();
    }
  });
});
