import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ConfigStore } from "./config-store.js";
import { resolveAgentDir } from "./pi/cli-locator.js";
import { MarketplaceService } from "./pi/marketplace.js";
import { PiConfigManager } from "./pi/pi-config.js";
import { PiSessionRuntime } from "./pi/session-runtime.js";
import { DaemonServer } from "./server/ws-router.js";
import { CapabilitiesService } from "./services/capabilities.js";
import { BotService } from "./services/bots.js";
import { MobilePairingService } from "./services/mobile-pairing.js";
import { buildRemotePiSpawnSpec, RemoteDevicesService } from "./services/remote-devices.js";
import { ResourceService } from "./services/resources.js";
import { SchedulerService } from "./services/scheduler.js";
import { StatsService } from "./services/stats.js";
import { TerminalService } from "./services/terminal.js";
import { UpdateService } from "./services/updates.js";
import { WorkspaceService } from "./services/workspace.js";

export * from "./config-store.js";
export * from "./pi/catalog-market.js";
export * from "./pi/cli-locator.js";
export * from "./pi/jsonl-rpc.js";
export * from "./pi/marketplace.js";
export * from "./pi/pi-commands.js";
export * from "./pi/pi-config.js";
export * from "./pi/session-runtime.js";
export * from "./pi/session-scanner.js";
export * from "./server/ws-router.js";
export * from "./services/bots.js";
export * from "./services/capabilities.js";
export * from "./services/environment.js";
export * from "./services/mobile-pairing.js";
export * from "./services/remote-devices.js";
export * from "./services/resources.js";
export * from "./services/scheduler.js";
export * from "./services/stats.js";
export * from "./services/terminal.js";
export * from "./services/updates.js";
export * from "./services/workspace.js";

function readDaemonPackageVersion(): string | undefined {
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    for (const rel of ["../package.json", "../../package.json"]) {
      const candidate = path.resolve(dir, rel);
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8")) as { version?: string };
        if (typeof parsed.version === "string" && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    }
  } catch {
    // Fallback
  }
  return undefined;
}

export interface CreateDaemonOptions {
  dataDir?: string;
  agentDir?: string;
  host?: string;
  port?: number;
  staticWebDir?: string;
  version?: string;
}

export async function startDaemon(options: CreateDaemonOptions = {}): Promise<{
  server: DaemonServer;
  host: string;
  port: number;
  store: ConfigStore;
}> {
  const store = new ConfigStore(options.dataDir);
  const agentDir = resolveAgentDir(options.agentDir);
  const piConfig = new PiConfigManager(agentDir);
  const remoteDevices = new RemoteDevicesService(store);
  const workspaces = new WorkspaceService(store, remoteDevices);
  const marketplace = new MarketplaceService(piConfig);
  const resources = new ResourceService(agentDir, store);
  const stats = new StatsService(agentDir);
  const terminal = new TerminalService();
  const capabilities = new CapabilitiesService(store, piConfig);

  resources.ensureManagedExtension();

  let listeningPort = options.port ?? 6789;
  const mobilePairing = new MobilePairingService(store, () => listeningPort);

  let botsRef: BotService | null = null;
  const runtime = new PiSessionRuntime({
    agentDir,
    getPiBinaryPath: () => store.getAppSettings().piBinaryPath,
    resolveWorkspace: (id) => workspaces.getWorkspace(id),
    getArchivedSessionIds: () => store.getArchivedSessionIds(),
    getPinnedSessionIds: () => store.getPinnedSessionIds(),
    getBotBySessionId: (sid) =>
      store.getBots().find((b) => b.mainSessionId === sid || b.sessionIds.includes(sid))?.id,
    getBotPromptPath: (botId) => botsRef?.getBotPromptPath(botId),
    onBotSessionCreated: (botId, sid) => botsRef?.registerBotSession(botId, sid),
    getScratchpadDir: () => store.getScratchpadDir(),
    getSessionModesPath: () => store.getSessionModesPath(),
    getSessionMode: (sid) => store.getSessionMode(sid),
    saveSessionMode: (sid, patch) => store.saveSessionMode(sid, patch),
    removeSessionMode: (sid) => store.removeSessionMode(sid),
    getDaemonUrl: () => `http://127.0.0.1:${listeningPort}`,
    getDaemonToken: () => store.sessionLocalToken,
    getBotsFilePath: () => store.getBotsPath(),
    getDefaultModes: () => {
      const s = store.getAppSettings();
      return {
        permissionMode: s.defaultPermissionMode ?? "auto",
        workflowMode: s.defaultWorkflowMode ?? "default",
      };
    },
    resolveRemoteSpawn: async (deviceId, cwd, piArgs) => {
      const dev = remoteDevices.getDevice(deviceId);
      if (!dev) throw new Error(`Remote device not found: ${deviceId}`);
      return buildRemotePiSpawnSpec(dev, cwd, piArgs);
    },
  });

  const bots = new BotService(store, runtime, (id) => workspaces.getWorkspace(id));
  botsRef = bots;
  // Ensure default built-in Bots (Ally) are persisted so managed Pi extensions can discover them immediately.
  bots.listBots();
  const scheduler = new SchedulerService(store, runtime, {
    resolveWorkspace: (id) => workspaces.getWorkspace(id),
    getBot: (botId) => bots.getBot(botId),
    writeBotPromptFile: (bot) => bots.writeBotPromptFile(bot),
  });
  scheduler.start();

  const resolvedVersion =
    options.version ?? process.env.PIC_VERSION?.trim() ?? readDaemonPackageVersion() ?? "0.1.0";
  const updates = new UpdateService(store, {
    currentAppVersion: resolvedVersion,
    agentDir,
  });
  updates.start();

  const server = new DaemonServer({
    version: resolvedVersion,
    store,
    piConfig,
    runtime,
    bots,
    scheduler,
    marketplace,
    resources,
    stats,
    remoteDevices,
    workspaces,
    terminal,
    capabilities,
    mobilePairing,
    updates,
    staticWebDir: options.staticWebDir,
  });

  const appSettings = store.getAppSettings();
  const host =
    options.host ??
    process.env.PIC_HOST ??
    (appSettings.mobileAccess.enabled && appSettings.mobileAccess.listenLan ? "0.0.0.0" : "127.0.0.1");
  const port = options.port ?? (Number(process.env.PIC_PORT) || 6789);

  const bound = await server.start({ host, port });
  listeningPort = bound.port;
  return { server, host: bound.host, port: bound.port, store };
}

const isEntrypoint =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isEntrypoint) {
  startDaemon({
    staticWebDir: process.env.PIC_STATIC_WEB_DIR,
  })
    .then(({ host, port }) => {
      console.log(`[piC daemon] listening on http://${host}:${port}`);
    })
    .catch((err) => {
      console.error("[piC daemon] failed to start:", err);
      process.exit(1);
    });
}
