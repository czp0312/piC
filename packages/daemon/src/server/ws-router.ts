import crypto from "node:crypto";
import fs from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import {
  ClientHelloSchema,
  PROTOCOL_VERSION,
  RpcRequestSchema,
  type AppSettings,
  type ExtensionUiResponse,
  type HookRule,
  type ImageContent,
  type MarketplaceMcpServer,
  type McpServerConfig,
  type PackageCategory,
  type PermissionMode,
  type PiModelsConfig,
  type PiSettingsData,
  type RemoteDeviceProfile,
  type ShortcutBinding,
  type SubagentProfile,
  type ThinkingLevel,
  type WorkflowMode,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import {
  installMarketplaceSkill,
  searchMcpMarketplace,
  searchSkillMarketplace,
} from "../pi/catalog-market.js";
import { checkPiHealth } from "../pi/cli-locator.js";
import type { MarketplaceService } from "../pi/marketplace.js";
import {
  generateTitleWithPi,
  installPiPackage,
  listAvailablePiModels,
  listInstalledPackages,
  listPiMcpRuntime,
  removePiPackage,
  runPiMcpAuth,
  startProviderOAuthLogin,
  updatePiPackages,
} from "../pi/pi-commands.js";
import type { PiConfigManager } from "../pi/pi-config.js";
import type { PiSessionRuntime } from "../pi/session-runtime.js";
import { parseSessionTranscript } from "../pi/session-scanner.js";
import type { BotService } from "../services/bots.js";
import type { CapabilitiesService } from "../services/capabilities.js";
import { detectHostEnvironment } from "../services/environment.js";
import type { MobilePairingService } from "../services/mobile-pairing.js";
import type { RemoteDevicesService } from "../services/remote-devices.js";
import { type PersonalizationFileKind, type ResourceService } from "../services/resources.js";
import type { SchedulerService } from "../services/scheduler.js";
import type { StatsService } from "../services/stats.js";
import type { TerminalService } from "../services/terminal.js";
import type { UpdateService } from "../services/updates.js";
import type { WorkspaceService } from "../services/workspace.js";

export interface DaemonServices {
  version: string;
  store: ConfigStore;
  piConfig: PiConfigManager;
  runtime: PiSessionRuntime;
  bots: BotService;
  scheduler: SchedulerService;
  marketplace: MarketplaceService;
  resources: ResourceService;
  stats: StatsService;
  remoteDevices: RemoteDevicesService;
  workspaces: WorkspaceService;
  terminal: TerminalService;
  capabilities: CapabilitiesService;
  mobilePairing: MobilePairingService;
  updates: UpdateService;
  staticWebDir?: string;
  onRestartRequested?: () => Promise<void>;
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

interface SocketContext {
  ws: WebSocket;
  clientId: string;
  authenticated: boolean;
  subscriptions: Set<string>;
}

export class DaemonServer {
  private httpServer: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private sockets = new Set<SocketContext>();
  private eventSeq = 0;
  private readonly epoch = Math.floor(Date.now() / 1000);
  private unsubscribers: Array<() => void> = [];
  private actualPort = 0;

  constructor(private readonly services: DaemonServices) {
    this.unsubscribers.push(
      services.runtime.onSessionEvent((evt) => {
        this.broadcast(evt.topic, evt.payload, evt.sessionId);
      }),
      services.bots.onBotsChanged((bots) => {
        this.broadcast("bots.changed", bots);
      }),
      services.scheduler.onTasksChanged((tasks) => {
        this.broadcast("scheduler.tasks_changed", tasks);
      }),
      services.scheduler.onRunsChanged((runs) => {
        this.broadcast("scheduler.runs_changed", runs);
      }),
      services.remoteDevices.onStatusChanged((status) => {
        this.broadcast("remote.status_changed", status);
      }),
      services.terminal.onData((terminalId, data) => {
        this.broadcast("terminal.data", { terminalId, data });
      }),
      services.terminal.onExit((terminalId, code) => {
        this.broadcast("terminal.exit", { terminalId, code });
      }),
      services.updates.onStatusChanged((status) => {
        this.broadcast("updates.status_changed", status);
      }),
    );
  }

  get port(): number {
    return this.actualPort;
  }

  async start(options: { host: string; port: number }): Promise<{ host: string; port: number }> {
    const server = http.createServer((req, res) => {
      void this.handleHttp(req, res);
    });
    const wss = new WebSocketServer({ noServer: true });

    server.on("upgrade", (req, socket, head) => {
      const url = req.url || "/";
      if (!url.startsWith("/ws")) {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        this.handleWsConnection(ws, req);
      });
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.port, options.host, () => {
        server.off("error", reject);
        resolve();
      });
    });

    const addr = server.address();
    this.actualPort = typeof addr === "object" && addr ? addr.port : options.port;
    this.httpServer = server;
    this.wss = wss;
    return { host: options.host, port: this.actualPort };
  }

  async stop(): Promise<void> {
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];

    for (const ctx of this.sockets) {
      try {
        ctx.ws.close(1001, "daemon shutting down");
      } catch {
        // Ignore
      }
    }
    this.sockets.clear();
    this.services.terminal.killAll();
    this.services.scheduler.stop();
    this.services.updates.stop();
    await this.services.runtime.shutdownAll();

    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
    if (this.httpServer) {
      await new Promise<void>((resolve) => this.httpServer!.close(() => resolve()));
      this.httpServer = null;
    }
  }

  private isAllowedHost(req: IncomingMessage): boolean {
    const hostHeader = req.headers.host;
    if (!hostHeader) return true;
    const settings = this.services.store.getAppSettings();
    if (settings.mobileAccess.enabled && settings.mobileAccess.listenLan) {
      return true;
    }
    const hostname = hostHeader.split(":")[0]?.toLowerCase() || "";
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
  }

  private isLocalBearerTokenValid(req: IncomingMessage): boolean {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
    const provided = Buffer.from(authHeader.slice("Bearer ".length).trim(), "utf8");
    const expected = Buffer.from(this.services.store.sessionLocalToken, "utf8");
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
  }

  private async readJsonBody(req: IncomingMessage, maxBytes = 1024 * 1024): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        throw new Error("Request body too large");
      }
      chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Request body must be a JSON object");
    }
    return parsed as Record<string, unknown>;
  }

  private async handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!this.isAllowedHost(req)) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Forbidden Host header" }));
      return;
    }

    const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    if (url.pathname === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "pic-daemon", version: this.services.version }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/internal/bots/delegate") {
      if (!this.isLocalBearerTokenValid(req)) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }
      const settings = this.services.store.getAppSettings();
      if (settings.builtinPlugins?.["pic-bots"] === false) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Bots built-in plugin is disabled" }));
        return;
      }

      let body: Record<string, unknown>;
      try {
        body = await this.readJsonBody(req);
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({ error: err instanceof Error ? err.message : "Invalid JSON body" }),
        );
        return;
      }

      const botRef = typeof body.bot === "string" ? body.bot : "";
      const task = typeof body.task === "string" ? body.task : "";
      if (!botRef.trim() || !task.trim()) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Both 'bot' and 'task' are required" }));
        return;
      }

      const ac = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) {
          ac.abort();
        }
      };
      res.on("close", onClose);

      try {
        const result = await this.services.bots.delegateTask({
          botRef,
          task,
          context: typeof body.context === "string" ? body.context : undefined,
          cwd: typeof body.cwd === "string" ? body.cwd : undefined,
          callerCwd: typeof body.callerCwd === "string" ? body.callerCwd : undefined,
          parentSessionId:
            typeof body.parentSessionId === "string" ? body.parentSessionId : undefined,
          callerBotId: typeof body.callerBotId === "string" ? body.callerBotId : undefined,
          depth: typeof body.depth === "number" ? body.depth : undefined,
          timeoutMs: typeof body.timeoutMs === "number" ? body.timeoutMs : undefined,
          signal: ac.signal,
        });
        if (!res.writableEnded) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(result));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const status =
          message.includes("not found")
            ? 404
            : message.includes("Ambiguous") ||
                message.includes("Cannot delegate") ||
                message.includes("Maximum Bot delegation depth") ||
                message.includes("cannot be empty")
              ? 400
              : ac.signal.aborted
                ? 499
                : 500;
        if (!res.writableEnded) {
          res.writeHead(status, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: message }));
        }
      } finally {
        res.off("close", onClose);
      }
      return;
    }

    if (url.pathname === "/api/status") {
      const identity = this.services.store.getOrCreateIdentity();
      const settings = this.services.store.getAppSettings();
      const piStatus = await checkPiHealth({
        customBinaryPath: settings.piBinaryPath,
        agentDir: this.services.piConfig.dir,
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          serverId: identity.serverId,
          version: this.services.version,
          hostname: os.hostname(),
          platform: process.platform,
          arch: process.arch,
          piStatus,
          mobileEnabled: settings.mobileAccess.enabled,
          authRequired: settings.mobileAccess.requirePassword || settings.mobileAccess.hasPassword,
        }),
      );
      return;
    }

    if (this.services.staticWebDir && fs.existsSync(this.services.staticWebDir)) {
      const reqPath = url.pathname === "/" ? "/index.html" : url.pathname;
      const resolved = path.resolve(this.services.staticWebDir, reqPath.replace(/^\/+/, ""));
      const rootWithSep = path.resolve(this.services.staticWebDir) + path.sep;
      if (resolved.startsWith(rootWithSep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        fs.createReadStream(resolved).pipe(res);
        return;
      }
      const indexHtml = path.join(this.services.staticWebDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        fs.createReadStream(indexHtml).pipe(res);
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  }

  private handleWsConnection(ws: WebSocket, req: IncomingMessage): void {
    const ctx: SocketContext = {
      ws,
      clientId: "",
      authenticated: false,
      subscriptions: new Set(),
    };
    this.sockets.add(ctx);

    const remoteAddr = req.socket.remoteAddress || "";
    const isLoopback =
      remoteAddr === "127.0.0.1" || remoteAddr === "::1" || remoteAddr === "::ffff:127.0.0.1";

    ws.on("message", (rawData) => {
      void this.handleWsMessage(ctx, rawData.toString(), remoteAddr, isLoopback);
    });

    ws.on("close", () => {
      this.sockets.delete(ctx);
      if (ctx.clientId) {
        this.services.mobilePairing.unregisterClient(ctx.clientId);
      }
    });
  }

  private async handleWsMessage(
    ctx: SocketContext,
    raw: string,
    remoteAddr: string,
    isLoopback: boolean,
  ): Promise<void> {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (parsed.type === "ping") {
      this.sendJson(ctx.ws, {
        type: "pong",
        ts: Number(parsed.ts ?? Date.now()),
        serverTs: Date.now(),
      });
      return;
    }

    if (parsed.type === "hello") {
      const helloRes = ClientHelloSchema.safeParse(parsed);
      if (!helloRes.success) {
        this.sendJson(ctx.ws, {
          type: "hello.rejected",
          code: "INVALID_HELLO",
          message: helloRes.error.message,
        });
        ctx.ws.close(4400, "Invalid hello");
        return;
      }
      const hello = helloRes.data;
      if (hello.protocolVersion !== PROTOCOL_VERSION) {
        this.sendJson(ctx.ws, {
          type: "hello.rejected",
          code: "UNSUPPORTED_PROTOCOL",
          message: `Unsupported protocol version ${hello.protocolVersion}`,
        });
        ctx.ws.close(4402, "Unsupported protocol");
        return;
      }

      const authOk =
        (isLoopback && (hello.clientType === "desktop" || hello.clientType === "web")) ||
        this.services.store.verifyAuth(hello.auth).ok;

      if (!authOk) {
        this.sendJson(ctx.ws, {
          type: "hello.rejected",
          code: "UNAUTHORIZED",
          message: "Invalid or missing daemon credentials",
        });
        ctx.ws.close(4401, "Unauthorized");
        return;
      }

      ctx.clientId = hello.clientId;
      ctx.authenticated = true;
      const now = new Date().toISOString();
      this.services.mobilePairing.registerClient(
        {
          clientId: hello.clientId,
          clientType: hello.clientType,
          connectedAt: now,
          lastSeenAt: now,
          remoteAddress: remoteAddr,
          authenticated: true,
        },
        () => ctx.ws.close(4000, "Disconnected by host"),
      );

      const identity = this.services.store.getOrCreateIdentity();
      const settings = this.services.store.getAppSettings();
      const piStatus = await checkPiHealth({
        customBinaryPath: settings.piBinaryPath,
        agentDir: this.services.piConfig.dir,
      });

      this.sendJson(ctx.ws, {
        type: "hello.ok",
        serverId: identity.serverId,
        version: this.services.version,
        protocolVersion: PROTOCOL_VERSION,
        hostname: os.hostname(),
        platform: process.platform,
        arch: process.arch,
        features: {
          piRpc: true,
          marketplace: true,
          remoteWorkspaces: true,
          wslWorkspaces: process.platform === "win32",
          mobilePairing: true,
          terminal: true,
        },
        piStatus,
      });
      return;
    }

    if (!ctx.authenticated) {
      this.sendJson(ctx.ws, {
        type: "hello.rejected",
        code: "NOT_AUTHENTICATED",
        message: "Send hello before RPC requests",
      });
      return;
    }

    this.services.mobilePairing.touchClient(ctx.clientId);

    const rpcReq = RpcRequestSchema.safeParse(parsed);
    if (!rpcReq.success) return;

    const { id, method, params } = rpcReq.data;
    try {
      const data = await this.dispatchRpc(ctx, method, (params as Record<string, unknown>) ?? {});
      this.sendJson(ctx.ws, { type: "rpc.response", id, ok: true, data });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.sendJson(ctx.ws, {
        type: "rpc.response",
        id,
        ok: false,
        error: { code: "RPC_ERROR", message },
      });
    }
  }

  private async dispatchRpc(
    ctx: SocketContext,
    method: string,
    p: Record<string, unknown>,
  ): Promise<unknown> {
    const s = this.services;
    const appSettings = s.store.getAppSettings();

    switch (method) {
      // --- System ---
      case "system.ping":
        return { ok: true, now: Date.now() };
      case "system.status": {
        const identity = s.store.getOrCreateIdentity();
        const piStatus = await checkPiHealth({
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });
        return {
          serverId: identity.serverId,
          version: s.version,
          hostname: os.hostname(),
          platform: process.platform,
          arch: process.arch,
          nodeVersion: process.version,
          dataDir: s.store.dataDir,
          piStatus,
        };
      }
      case "system.detectEnvironment":
        return detectHostEnvironment({
          workspaces: s.workspaces.listWorkspaces(),
          customPiPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });

      // --- Updates (Pi CLI & piC App) ---
      case "updates.getStatus":
        return s.updates.getStatus();
      case "updates.check":
        return s.updates.checkForUpdates({
          allowAutoUpdate: Boolean(p.allowAutoUpdate),
        });
      case "updates.updatePiCli":
        return s.updates.updatePiCli();
      case "updates.downloadApp":
        return s.updates.downloadAppUpdate();

      // --- Settings ---
      case "settings.getApp":
        return s.store.getAppSettings();
      case "settings.updateApp": {
        const next = s.store.updateAppSettings(p as Partial<AppSettings>);
        if (p.builtinPlugins) {
          s.resources.ensureManagedExtension();
          s.scheduler.syncEnabled();
        }
        if (p.updates) {
          s.updates.syncSchedule(false);
        }
        this.broadcast("settings.app_updated", next);
        return next;
      }
      case "settings.getPi":
        return s.piConfig.getSettings(
          (p.scope as "user" | "project") || "user",
          p.projectDir as string | undefined,
        );
      case "settings.updatePi":
        return s.piConfig.updateSettings(
          (p.scope as "user" | "project") || "user",
          (p.patch as Partial<PiSettingsData>) || {},
          p.projectDir as string | undefined,
        );
      case "settings.getTrustMap":
        return s.piConfig.getTrustMap();
      case "settings.setProjectTrust":
        return s.piConfig.setProjectTrust(String(p.projectDir || ""), Boolean(p.trusted));
      case "settings.getShortcuts":
        return s.store.getShortcuts();
      case "settings.saveShortcuts":
        return s.store.saveShortcuts((p.shortcuts as ShortcutBinding[]) || []);
      case "settings.getKeybindings":
        return s.piConfig.getKeybindings();
      case "settings.saveKeybindings": {
        s.piConfig.saveKeybindings((p.data as Record<string, unknown>) || {});
        return { ok: true };
      }

      // --- Models & Auth ---
      case "models.listAuthStatuses":
        return s.piConfig.getAuthStatuses();
      case "models.setApiKey":
        s.piConfig.setAuthApiKey(
          String(p.providerId),
          String(p.apiKey),
          p.env as Record<string, string> | undefined,
        );
        return s.piConfig.getAuthStatuses();
      case "models.removeAuth":
        s.piConfig.removeAuthCredential(String(p.providerId));
        return s.piConfig.getAuthStatuses();
      case "models.loginOAuth":
        return startProviderOAuthLogin(String(p.providerId), {
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });
      case "models.getCustomConfig":
        return s.piConfig.getModelsConfig();
      case "models.saveCustomConfig":
        return s.piConfig.saveModelsConfig((p.config as PiModelsConfig) || { providers: {} });
      case "models.listAvailable": {
        const models = await listAvailablePiModels({
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
          config: s.piConfig,
          forceRefresh: Boolean(p.forceRefresh),
        });
        return { models };
      }

      // --- Workspaces & Unified Directory / Git ---
      case "workspace.list":
        return s.workspaces.listWorkspaces();
      case "workspace.add": {
        const ws = s.workspaces.addWorkspace({
          path: String(p.path),
          name: p.name as string | undefined,
          hostKind: p.hostKind as WorkspaceEntryHostKind | undefined,
          remoteDeviceId: p.remoteDeviceId as string | undefined,
          pinned: Boolean(p.pinned),
        });
        this.broadcast("workspace.changed", s.workspaces.listWorkspaces());
        return ws;
      }
      case "workspace.update": {
        const ws = s.workspaces.updateWorkspace(String(p.id), {
          name: p.name as string | undefined,
          pinned: p.pinned as boolean | undefined,
          trusted: p.trusted as boolean | undefined,
          archived: p.archived as boolean | undefined,
        });
        this.broadcast("workspace.changed", s.workspaces.listWorkspaces());
        return ws;
      }
      case "workspace.remove": {
        const list = s.workspaces.removeWorkspace(String(p.id));
        this.broadcast("workspace.changed", list);
        return list;
      }
      case "workspace.browseDirectory":
        return s.workspaces.browseDirectory({
          remoteDeviceId: p.remoteDeviceId as string | undefined,
          dirPath: p.dirPath as string | undefined,
        });
      case "workspace.listFiles":
        return s.workspaces.listWorkspaceFiles(String(p.workspaceId), p.subPath as string | undefined);
      case "workspace.readFile":
        return s.workspaces.readWorkspaceFile(String(p.workspaceId), String(p.filePath));
      case "workspace.gitStatus":
        return s.workspaces.getGitStatus(String(p.workspaceId));

      // --- Remote Devices (SSH / WSL / Docker) ---
      case "remote.listDevices":
        return s.remoteDevices.listDevices();
      case "remote.discoverWsl":
        return s.remoteDevices.discoverWsl();
      case "remote.discoverSsh":
        return s.remoteDevices.discoverSshHosts();
      case "remote.discoverDocker":
        return s.remoteDevices.discoverDocker();
      case "remote.upsertDevice": {
        const list = s.remoteDevices.upsertDevice(p.device as RemoteDeviceProfile);
        this.broadcast("remote.devices_changed", s.remoteDevices.listDevices());
        return list;
      }
      case "remote.removeDevice": {
        const list = s.remoteDevices.removeDevice(String(p.deviceId));
        this.broadcast("remote.devices_changed", s.remoteDevices.listDevices());
        return list;
      }
      case "remote.testConnection":
        return s.remoteDevices.testConnection(String(p.deviceId));
      case "remote.disconnect":
        return s.remoteDevices.disconnectDevice(String(p.deviceId));

      // --- Pi Sessions & RPC ---
      case "session.list":
        return s.runtime.listSessions({
          workspaceId: p.workspaceId as string | undefined,
          cwd: p.cwd as string | undefined,
          limit: p.limit as number | undefined,
        });
      case "session.readTranscript":
        return parseSessionTranscript(String(p.filePath));
      case "session.open": {
        const opened = await s.runtime.openSession({
          sessionId: p.sessionId as string | undefined,
          sessionFile: p.sessionFile as string | undefined,
          cwd: p.cwd as string | undefined,
          workspaceId: p.workspaceId as string | undefined,
          noProject: Boolean(p.noProject),
          remoteDeviceId: p.remoteDeviceId as string | undefined,
          model: p.model as string | undefined,
          thinkingLevel: p.thinkingLevel as ThinkingLevel | undefined,
          name: p.name as string | undefined,
          permissionMode: p.permissionMode as PermissionMode | undefined,
          workflowMode: p.workflowMode as WorkflowMode | undefined,
        });
        ctx.subscriptions.add(opened.sessionId);
        return opened;
      }
      case "session.archive": {
        const archivedIds = s.store.setSessionArchived(String(p.sessionId), Boolean(p.archived));
        this.broadcast("session.archived_changed", { archivedIds });
        return { archivedIds };
      }
      case "session.archiveBulk": {
        const ids = Array.isArray(p.sessionIds) ? p.sessionIds.map(String) : [];
        const current = new Set(s.store.getArchivedSessionIds());
        for (const sid of ids) {
          if (p.archived) current.add(sid);
          else current.delete(sid);
        }
        const archivedIds = s.store.saveArchivedSessionIds(Array.from(current));
        this.broadcast("session.archived_changed", { archivedIds });
        return { archivedIds };
      }
      case "session.pin": {
        const pinnedIds = s.store.setSessionPinned(String(p.sessionId), Boolean(p.pinned));
        this.broadcast("session.pinned_changed", { pinnedIds });
        return { pinnedIds };
      }
      case "session.rename":
        await s.runtime.renameSession({
          sessionId: String(p.sessionId),
          sessionFile: p.sessionFile as string | undefined,
          name: String(p.name ?? ""),
        });
        return { ok: true };
      case "session.delete": {
        const sid = String(p.sessionId);
        const res = await s.runtime.deleteSession({
          sessionId: sid,
          sessionFile: p.sessionFile as string | undefined,
        });
        s.store.removeSessionMetadata(sid);
        this.broadcast("session.deleted", { sessionIds: [sid] });
        return res;
      }
      case "session.deleteBulk": {
        const items = Array.isArray(p.items)
          ? (p.items as Array<{ sessionId: string; sessionFile?: string }>)
          : [];
        const deletedIds: string[] = [];
        for (const item of items) {
          if (!item?.sessionId) continue;
          await s.runtime.deleteSession({
            sessionId: item.sessionId,
            sessionFile: item.sessionFile,
          });
          s.store.removeSessionMetadata(item.sessionId);
          deletedIds.push(item.sessionId);
        }
        this.broadcast("session.deleted", { sessionIds: deletedIds });
        return { deletedIds };
      }
      case "session.migrateCwd": {
        const opened = await s.runtime.migrateSessionCwd({
          sessionId: p.sessionId as string | undefined,
          sessionFile: String(p.sessionFile),
          targetCwd: p.targetCwd as string | undefined,
          workspaceId: p.workspaceId as string | undefined,
          noProject: Boolean(p.noProject),
        });
        ctx.subscriptions.add(opened.sessionId);
        return opened;
      }
      case "session.cloneFile": {
        const cloned = await s.runtime.cloneDiskOrLiveSession({
          sessionId: String(p.sessionId),
          sessionFile: p.sessionFile as string | undefined,
          workspaceId: p.workspaceId as string | undefined,
          noProject: Boolean(p.noProject),
          name: p.name as string | undefined,
        });
        if (cloned.newSessionId) {
          ctx.subscriptions.add(cloned.newSessionId);
        }
        return cloned;
      }
      case "session.export":
        return s.runtime.exportSession({
          sessionId: p.sessionId as string | undefined,
          sessionFile: p.sessionFile as string | undefined,
        });
      case "session.setMode": {
        const sid = String(p.sessionId);
        return s.runtime.setSessionMode(sid, {
          permissionMode: p.permissionMode as PermissionMode | undefined,
          workflowMode: p.workflowMode as WorkflowMode | undefined,
        });
      }
      case "session.subscribe":
        ctx.subscriptions.add(String(p.sessionId));
        return {
          events: s.runtime.getCatchupEvents(String(p.sessionId), Number(p.sinceSeq ?? 0)),
        };
      case "session.unsubscribe":
        ctx.subscriptions.delete(String(p.sessionId));
        return { ok: true };
      case "session.close":
        await s.runtime.closeSession(String(p.sessionId));
        return { ok: true };
      case "pi.prompt":
        return s.runtime.prompt(String(p.sessionId), String(p.message ?? ""), {
          images: p.images as ImageContent[] | undefined,
          streamingBehavior: p.streamingBehavior as "steer" | "followUp" | undefined,
        });
      case "pi.steer":
        return s.runtime.steer(
          String(p.sessionId),
          String(p.message ?? ""),
          p.images as ImageContent[] | undefined,
        );
      case "pi.followUp":
        return s.runtime.followUp(
          String(p.sessionId),
          String(p.message ?? ""),
          p.images as ImageContent[] | undefined,
        );
      case "pi.abort":
        await s.runtime.abort(String(p.sessionId));
        return { ok: true };
      case "pi.clearQueue":
        return s.runtime.clearQueue(String(p.sessionId));
      case "pi.setModel":
        return s.runtime.setModel(String(p.sessionId), String(p.provider), String(p.modelId));
      case "pi.getModels":
        return s.runtime.getAvailableModels(String(p.sessionId));
      case "pi.setThinkingLevel":
        await s.runtime.setThinkingLevel(String(p.sessionId), p.level as ThinkingLevel);
        return { ok: true };
      case "pi.getThinkingLevels":
        return s.runtime.getAvailableThinkingLevels(String(p.sessionId));
      case "pi.getCommands":
        return s.runtime.getCommands(String(p.sessionId));
      case "pi.getStats":
        return s.runtime.getSessionStats(String(p.sessionId));
      case "pi.compact":
        return s.runtime.compact(String(p.sessionId), p.customInstructions as string | undefined);
      case "pi.fork": {
        const forked = await s.runtime.fork(String(p.sessionId), String(p.entryId ?? ""), {
          position: p.position as "at" | "before" | undefined,
          messageRole: p.messageRole as string | undefined,
          messageText: p.messageText as string | undefined,
          messageIndex: typeof p.messageIndex === "number" ? p.messageIndex : undefined,
          branchName: p.branchName as string | undefined,
          branchSuffix: p.branchSuffix as string | undefined,
          sessionFile: p.sessionFile as string | undefined,
        });
        if (forked.newSessionId) {
          ctx.subscriptions.add(forked.newSessionId);
        }
        return forked;
      }
      case "pi.clone": {
        const cloned = await s.runtime.clone(String(p.sessionId));
        if (cloned.newSessionId) {
          ctx.subscriptions.add(cloned.newSessionId);
        }
        return cloned;
      }
      case "pi.getForkMessages":
        return s.runtime.getForkMessages(String(p.sessionId));
      case "pi.getTree":
        return s.runtime.getTree(String(p.sessionId), p.sessionFile as string | undefined);
      case "pi.setSessionName":
        await s.runtime.setSessionName(String(p.sessionId), String(p.name ?? ""));
        return { ok: true };
      case "session.generateTitle": {
        if (appSettings.builtinPlugins?.["pic-auto-title"] === false) {
          return { skipped: true };
        }
        const roleModel = appSettings.modelRoles?.titleModel ?? "";
        if (roleModel === "off") {
          return { skipped: true };
        }
        const sessionId = typeof p.sessionId === "string" ? p.sessionId : "";
        let modelSpec = roleModel.trim();
        if (!modelSpec && sessionId) {
          try {
            const st = await s.runtime.getActiveSession(sessionId).rpc.getState();
            if (st.model?.provider && st.model?.id) {
              modelSpec = `${st.model.provider}/${st.model.id}`;
            }
          } catch {
            // Fall back cleanly to Pi's default configured model
          }
        }
        const title = await generateTitleWithPi({
          userPrompt: String(p.userPrompt ?? ""),
          assistantReply: typeof p.assistantReply === "string" ? p.assistantReply : undefined,
          model: modelSpec || undefined,
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });
        if (sessionId && title) {
          try {
            await s.runtime.setSessionName(sessionId, title);
          } catch {
            // Session might have closed before title generation finished
          }
        }
        return { title };
      }
      case "pi.respondExtensionUi":
        await s.runtime.respondExtensionUi(
          String(p.sessionId),
          p.response as ExtensionUiResponse,
        );
        return { ok: true };

      // --- Plugins & Marketplace ---
      case "packages.listInstalled":
        return listInstalledPackages(s.piConfig, p.projectDir as string | undefined);
      case "packages.searchMarketplace":
        return s.marketplace.search({
          query: p.query as string | undefined,
          category: p.category as PackageCategory | undefined,
          sort: p.sort as "downloads" | "recent" | "name" | undefined,
          forceRefresh: Boolean(p.forceRefresh),
          projectDir: p.projectDir as string | undefined,
        });
      case "packages.install":
        return installPiPackage(String(p.source), {
          local: Boolean(p.local),
          cwd: p.projectDir as string | undefined,
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
          config: s.piConfig,
        });
      case "packages.remove":
        return removePiPackage(String(p.source), {
          local: Boolean(p.local),
          cwd: p.projectDir as string | undefined,
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
          config: s.piConfig,
        });
      case "packages.update":
        return updatePiPackages(p.target as string | undefined, {
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });

      // --- MCP ---
      case "mcp.getConfig":
        return s.piConfig.getMcpServers(
          (p.scope as "user" | "project") || "user",
          p.projectDir as string | undefined,
        );
      case "mcp.saveConfig":
        return s.piConfig.saveMcpServers(
          (p.scope as "user" | "project") || "user",
          (p.mcpServers as Record<string, McpServerConfig>) || {},
          p.projectDir as string | undefined,
        );
      case "mcp.listRuntime":
        return listPiMcpRuntime({
          cwd: p.projectDir as string | undefined,
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });
      case "mcp.auth":
        return runPiMcpAuth((p.action as "login" | "logout") || "login", String(p.server), {
          local: Boolean(p.local),
          cwd: p.projectDir as string | undefined,
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: s.piConfig.dir,
        });
      case "mcp.searchMarketplace": {
        const userServers = Object.keys(s.piConfig.getMcpServers("user").mcpServers);
        const projectDir = p.projectDir as string | undefined;
        const projServers = projectDir
          ? Object.keys(s.piConfig.getMcpServers("project", projectDir).mcpServers)
          : [];
        return searchMcpMarketplace({
          query: p.query as string | undefined,
          category: p.category as string | undefined,
          sort: (p.sort as "popular" | "name") || "popular",
          forceRefresh: Boolean(p.forceRefresh),
          sources: appSettings.mcpMarketSources,
          installedNames: [...userServers, ...projServers],
        });
      }
      case "mcp.installFromMarket": {
        const scope = (p.scope as "user" | "project") || "user";
        const projectDir = p.projectDir as string | undefined;
        const server = p.server as MarketplaceMcpServer;
        const inputValues = (p.inputValues as Record<string, string>) ?? {};
        const current = s.piConfig.getMcpServers(scope, projectDir).mcpServers;

        const env: Record<string, string> = { ...server.env };
        const headers: Record<string, string> = { ...server.headers };
        const args = [...(server.args ?? [])];

        for (const inp of server.inputs ?? []) {
          const val = (inputValues[inp.name] ?? inp.defaultValue ?? "").trim();
          if (!val) continue;
          if (inp.kind === "env") {
            env[inp.name] = val;
          } else if (inp.kind === "header") {
            headers[inp.name] = val;
          } else if (inp.kind === "arg") {
            args.push(val);
          }
        }

        const entry: McpServerConfig =
          server.transport === "http"
            ? {
                url: server.url,
                ...(Object.keys(headers).length > 0 ? { headers } : {}),
                exposure: "codemode",
                enabled: true,
                description: server.description,
              }
            : {
                command: server.command,
                args,
                ...(Object.keys(env).length > 0 ? { env } : {}),
                exposure: "codemode",
                enabled: true,
                description: server.description,
              };

        return s.piConfig.saveMcpServers(
          scope,
          { ...current, [server.id]: entry },
          projectDir,
        );
      }

      // --- Agent Resources (Personalization, Memory, Skills, Commands, Hooks, Subagents) ---
      case "resources.readPersonalization":
        return s.resources.readPersonalization(
          p.kind as PersonalizationFileKind,
          (p.scope as "user" | "project") || "user",
          p.projectDir as string | undefined,
        );
      case "resources.savePersonalization":
        return s.resources.savePersonalization(
          p.kind as PersonalizationFileKind,
          (p.scope as "user" | "project") || "user",
          String(p.content ?? ""),
          p.projectDir as string | undefined,
        );
      case "resources.listMemories":
        return s.resources.listMemories(p.projectDir as string | undefined);
      case "resources.saveMemory":
        return s.resources.saveMemory({
          scope: (p.scope as "user" | "project") || "user",
          title: String(p.title ?? "memory"),
          content: String(p.content ?? ""),
          filePath: p.filePath as string | undefined,
          projectDir: p.projectDir as string | undefined,
        });
      case "resources.deleteMemory":
        s.resources.deleteMemory(String(p.filePath));
        return { ok: true };
      case "resources.listSkills":
        return s.resources.listSkills(p.projectDir as string | undefined);
      case "resources.saveSkill":
        return s.resources.saveSkill({
          name: String(p.name),
          description: String(p.description ?? ""),
          body: String(p.body ?? ""),
          scope: (p.scope as "user" | "project") || "user",
          disableModelInvocation: Boolean(p.disableModelInvocation),
          license: p.license as string | undefined,
          projectDir: p.projectDir as string | undefined,
        });
      case "resources.deleteSkill":
        s.resources.deleteSkill(String(p.dirPath));
        return { ok: true };
      case "skills.searchMarketplace": {
        const projectDir = p.projectDir as string | undefined;
        const installed = s.resources.listSkills(projectDir).map((sk) => sk.name);
        return searchSkillMarketplace({
          query: p.query as string | undefined,
          category: p.category as string | undefined,
          sort: (p.sort as "popular" | "name") || "popular",
          forceRefresh: Boolean(p.forceRefresh),
          sources: appSettings.skillMarketSources,
          installedNames: installed,
        });
      }
      case "skills.installFromMarket":
        return installMarketplaceSkill({
          source: String(p.source),
          skillId: String(p.skillId),
          skillPath: p.skillPath as string | undefined,
          name: p.name as string | undefined,
          description: p.description as string | undefined,
          scope: (p.scope as "user" | "project") || "user",
          agentDir: s.piConfig.dir,
          projectDir: p.projectDir as string | undefined,
        });
      case "resources.listCommands":
        return s.resources.listCommands(p.projectDir as string | undefined);
      case "resources.saveCommand":
        return s.resources.saveCommand({
          name: String(p.name),
          description: String(p.description ?? ""),
          argumentHint: p.argumentHint as string | undefined,
          body: String(p.body ?? ""),
          scope: (p.scope as "user" | "project") || "user",
          projectDir: p.projectDir as string | undefined,
        });
      case "resources.deleteCommand":
        s.resources.deleteCommand(String(p.filePath));
        return { ok: true };
      case "resources.getHooks":
        return s.resources.getHooksState(p.projectDir as string | undefined);
      case "resources.saveHooks":
        return s.resources.saveHookRules((p.rules as HookRule[]) || []);
      case "resources.listSubagents":
        return s.resources.listSubagents(p.projectDir as string | undefined);
      case "resources.saveSubagents":
        return s.resources.saveSubagents(
          (p.profiles as SubagentProfile[]) || [],
          p.projectDir as string | undefined,
        );

      // --- Stats ---
      case "stats.getReport":
        return s.stats.getReport({
          range: (p.range as "7d" | "30d" | "90d" | "all") || "30d",
        });

      // --- Terminal ---
      case "terminal.list":
        return s.terminal.listTerminals();
      case "terminal.create": {
        const ws = p.workspaceId ? s.workspaces.getWorkspace(String(p.workspaceId)) : undefined;
        const dev = ws?.remoteDeviceId ? s.remoteDevices.getDevice(ws.remoteDeviceId) : undefined;
        return s.terminal.createTerminal({
          workspace: ws,
          remoteDevice: dev,
          cwd: p.cwd as string | undefined,
          title: p.title as string | undefined,
        });
      }
      case "terminal.write":
        s.terminal.write(String(p.terminalId), String(p.data ?? ""));
        return { ok: true };
      case "terminal.kill":
        s.terminal.kill(String(p.terminalId));
        return { ok: true };

      // --- Browser & Computer Capabilities ---
      case "capabilities.getBrowserStatus":
        return s.capabilities.getBrowserStatus();
      case "capabilities.installPlaywrightMcp":
        return s.capabilities.installPlaywrightMcp();
      case "capabilities.getComputerStatus":
        return s.capabilities.getComputerStatus();

      // --- Mobile Pairing ---
      case "mobile.getPairingOffer":
        return s.mobilePairing.getPairingStatus();
      case "mobile.setPassword":
        return s.store.setMobilePassword((p.password as string | null) ?? null);
      case "mobile.rotateToken": {
        const token = s.store.rotateMobilePairingToken();
        return { token };
      }
      case "mobile.disconnectClient":
        return { disconnected: s.mobilePairing.disconnectClient(String(p.clientId)) };

      // --- Scheduler (Builtin Plugin) ---
      case "scheduler.list":
        return s.scheduler.listTasks();
      case "scheduler.upsert":
        return s.scheduler.upsertTask({
          id: p.id as string | undefined,
          title: String(p.title ?? ""),
          prompt: String(p.prompt ?? ""),
          enabled: p.enabled as boolean | undefined,
          scheduleKind: (p.scheduleKind as "cron" | "interval" | "once") || "cron",
          cron: p.cron as string | undefined,
          intervalMinutes: p.intervalMinutes as number | undefined,
          runAt: p.runAt as string | undefined,
          delayMinutes: p.delayMinutes as number | undefined,
          recurring: p.recurring as boolean | undefined,
          maxRuns: p.maxRuns as number | undefined,
          workspaceId: p.workspaceId as string | undefined,
          cwd: p.cwd as string | undefined,
          noProject: p.noProject as boolean | undefined,
          botId: p.botId as string | undefined,
          model: p.model as string | undefined,
          thinkingLevel: p.thinkingLevel as ThinkingLevel | undefined,
          permissionMode: p.permissionMode as PermissionMode | undefined,
        });
      case "scheduler.toggle":
        return s.scheduler.toggleTask(String(p.id), Boolean(p.enabled));
      case "scheduler.delete":
        return s.scheduler.deleteTask(String(p.id));
      case "scheduler.runNow":
        return s.scheduler.runTaskNow(String(p.id));
      case "scheduler.listRuns":
        return s.scheduler.listRuns(p.taskId as string | undefined);

      // --- Bots (Builtin Plugin) ---
      case "bots.list":
        return s.bots.listBots();
      case "bots.upsert":
        return s.bots.upsertBot({
          id: p.id as string | undefined,
          name: String(p.name ?? ""),
          role: p.role as string | undefined,
          portrait: p.portrait as
            | "bean"
            | "square"
            | "cushion"
            | "bun"
            | "diamond"
            | "arch"
            | "riverStone"
            | "pudding"
            | undefined,
          color: p.color as string | undefined,
          delegationNote: p.delegationNote as string | undefined,
          memoryEnabled: p.memoryEnabled as boolean | undefined,
          workspaceId: p.workspaceId as string | undefined,
          model: p.model as string | undefined,
          thinkingLevel: p.thinkingLevel as ThinkingLevel | undefined,
          permissionMode: p.permissionMode as PermissionMode | undefined,
        });
      case "bots.delete":
        return s.bots.deleteBot(String(p.id));
      case "bots.openChat": {
        const opened = await s.bots.openBotChat(
          String(p.id),
          Boolean(p.resetSession),
          p.workspaceId as string | undefined,
        );
        ctx.subscriptions.add(opened.sessionId);
        return opened;
      }
      case "bots.upsertMemory":
        return s.bots.upsertMemory(String(p.botId), {
          id: p.id as string | undefined,
          category: p.category as
            | "preferences"
            | "facts"
            | "events"
            | "experience"
            | "rules"
            | undefined,
          summary: String(p.summary ?? ""),
          detail: p.detail as string | undefined,
          importance: p.importance as number | undefined,
          pinned: p.pinned as boolean | undefined,
          archived: p.archived as boolean | undefined,
        });
      case "bots.deleteMemory":
        return s.bots.deleteMemory(String(p.botId), String(p.memoryId));
      case "bots.upsertSkill":
        return s.bots.upsertSkill(String(p.botId), {
          id: p.id as string | undefined,
          name: String(p.name ?? ""),
          description: p.description as string | undefined,
          body: p.body as string | undefined,
          enabled: p.enabled as boolean | undefined,
        });
      case "bots.deleteSkill":
        return s.bots.deleteSkill(String(p.botId), String(p.skillId));

      default:
        throw new Error(`Unknown RPC method: ${method}`);
    }
  }

  private broadcast(topic: string, payload: unknown, sessionId?: string): void {
    const seq = ++this.eventSeq;
    const msg = JSON.stringify({
      type: "event",
      seq,
      epoch: this.epoch,
      topic,
      ...(sessionId ? { sessionId } : {}),
      payload,
    });
    for (const ctx of this.sockets) {
      if (!ctx.authenticated || ctx.ws.readyState !== 1) continue;
      if (sessionId && ctx.subscriptions.size > 0 && !ctx.subscriptions.has(sessionId)) {
        continue;
      }
      ctx.ws.send(msg);
    }
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }
}

type WorkspaceEntryHostKind = "local" | "ssh" | "wsl" | "docker";
