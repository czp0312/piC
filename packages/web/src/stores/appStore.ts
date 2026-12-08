import { create } from "zustand";
import type { PicClient, ConnectionState } from "@pic/client";
import {
  DEFAULT_MCP_MARKET_SOURCES,
  DEFAULT_SKILL_MARKET_SOURCES,
  getSupportedThinkingLevels,
  type AppSettings,
  type ChatMessage,
  type ContentBlock,
  type ExtensionUiRequest,
  type ExtensionUiResponse,
  type ImageContent,
  type PermissionMode,
  type PiCommandInfo,
  type PiModel,
  type PiSessionState,
  type PiSessionStats,
  type PiSettingsData,
  type RemoteDeviceProfile,
  type RemoteDeviceRuntimeStatus,
  type ServerEvent,
  type ServerHelloOk,
  type SessionSummary,
  type ThinkingLevel,
  type WorkflowMode,
  type WorkspaceEntry,
} from "@pic/protocol";
import { getDaemonClient } from "../lib/daemon.js";
import { applyThemeToDocument } from "../lib/themes.js";
import { getMessages, resolveLocale, type TranslationDict } from "../i18n/index.js";

export type SettingsCategoryId = "basics" | "agent" | "stats" | "about";
export type SettingsSectionId =
  | "general"
  | "mobile"
  | "appearance"
  | "models"
  | "browser"
  | "computer"
  | "remote"
  | "shortcuts"
  | "personalization"
  | "behavior"
  | "memory"
  | "subagents"
  | "plugins"
  | "mcp"
  | "skills"
  | "commands"
  | "hooks"
  | "usage"
  | "toolsUsage"
  | "about";

export type SidePaneTab = "git" | "files" | "context" | "terminal";

export interface LiveToolExecution {
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  status: "running" | "done" | "error";
  output: string;
  durationMs?: number;
}

export interface ToastNotice {
  id: string;
  message: string;
  notifyType: "info" | "warning" | "error";
}

export type RemoteDeviceWithStatus = RemoteDeviceProfile & {
  runtime: RemoteDeviceRuntimeStatus;
};

export interface ActiveSessionBucket {
  sessionId: string;
  filePath?: string;
  cwd: string;
  workspaceId?: string;
  state: PiSessionState;
  messages: ChatMessage[];
  streamingMessage: ChatMessage | null;
  tools: Record<string, LiveToolExecution>;
  models: PiModel[];
  availableThinkingLevels: ThinkingLevel[];
  commands: PiCommandInfo[];
  stats: PiSessionStats | null;
  queues: { steering: string[]; followUp: string[] };
  pendingDialogs: ExtensionUiRequest[];
  statuses: Record<string, string>;
  streamStartedAt: number | null;
}

const DEFAULT_SETTINGS: AppSettings = {
  locale: "system",
  themeMode: "system",
  themeId: "claude",
  customThemes: [],
  uiFontFamily: "system",
  codeFontFamily: "system",
  fontScale: 1,
  codeFontSize: 13,
  showLineNumbers: true,
  wrapCodeLines: false,
  motion: "full",
  homeLayout: "studio",
  contextIndicatorStyle: "ring",
  contextIndicatorMode: "remaining",
  defaultPermissionMode: "auto",
  defaultWorkflowMode: "default",
  piBinaryPath: "",
  defaultWorkspace: "",
  closeToTray: false,
  notificationsEnabled: true,
  memoryEnabled: true,
  skillMarketSources: DEFAULT_SKILL_MARKET_SOURCES,
  mcpMarketSources: DEFAULT_MCP_MARKET_SOURCES,
  modelRoles: {
    titleModel: "",
    imageGenModel: "",
    imageGenTimeoutMin: 5,
    compactModel: "",
    fastModel: "",
    subagentDefaultModel: "",
  },
  browserControl: {
    enabled: false,
    cdpUrl: "http://127.0.0.1:9222",
    allowInsecureCerts: false,
    preferHeadless: false,
  },
  computerControl: {
    enabled: false,
    confirmationPolicy: "always_ask",
    captureScale: 1,
  },
  mobileAccess: {
    enabled: false,
    listenLan: false,
    port: 6789,
    relayUrl: "",
    requirePassword: true,
    hasPassword: false,
  },
  aboutLinks: {
    githubUrl: "https://github.com/czp0312/piC",
    docsUrl: "https://pi.dev",
    communityLinks: [
      { label: "piC GitHub Repository", url: "https://github.com/czp0312/piC", kind: "github" },
      { label: "Pi Community & Packages", url: "https://pi.dev/packages", kind: "web" },
      { label: "Pi GitHub Discussions", url: "https://github.com/earendil-works/pi", kind: "github" },
    ],
  },
};

interface AppStoreState {
  client: PicClient | null;
  connectionState: ConnectionState;
  connectionError: string | null;
  serverInfo: ServerHelloOk | null;

  appSettings: AppSettings;
  piSettings: PiSettingsData;
  resolvedLocale: "zh-CN" | "en-US";
  messages: TranslationDict;

  workspaces: WorkspaceEntry[];
  remoteDevices: RemoteDeviceWithStatus[];
  sessions: SessionSummary[];
  availableModels: PiModel[];
  activeWorkspaceId: string | null;
  noProjectMode: boolean;
  activeSessionId: string | null;
  openSessions: Record<string, ActiveSessionBucket>;

  sidebarCollapsed: boolean;
  sidebarWidth: number;
  sidePaneOpen: boolean;
  sidePaneTab: SidePaneTab;
  viewMode: "chat" | "settings";
  settingsSection: SettingsSectionId;
  commandPaletteOpen: boolean;
  addProjectModalOpen: boolean;
  composerPrefill: string;
  toasts: ToastNotice[];

  initialize: () => Promise<void>;
  reconnect: () => Promise<void>;
  rpc: <T = unknown>(method: string, params?: unknown, timeoutMs?: number) => Promise<T>;

  refreshAll: () => Promise<void>;
  refreshAvailableModels: (forceRefresh?: boolean) => Promise<void>;
  updateAppSettings: (patch: Partial<AppSettings>) => Promise<void>;
  updatePiSettings: (patch: Partial<PiSettingsData>, scope?: "user" | "project") => Promise<void>;

  selectWorkspace: (id: string | null) => void;
  setNoProjectMode: (enabled: boolean) => void;
  openOrResumeSession: (params: {
    sessionId?: string;
    sessionFile?: string;
    workspaceId?: string;
    noProject?: boolean;
    cwd?: string;
    remoteDeviceId?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    permissionMode?: PermissionMode;
    workflowMode?: WorkflowMode;
  }) => Promise<string>;
  createNewSessionInWorkspace: (workspaceId?: string | null) => Promise<void>;
  sendPrompt: (
    text: string,
    options?: { images?: ImageContent[]; behavior?: "steer" | "followUp" },
  ) => Promise<void>;
  abortActiveRun: () => Promise<void>;
  clearActiveQueue: () => Promise<string[]>;
  setSessionModel: (provider: string, modelId: string) => Promise<void>;
  setSessionThinkingLevel: (level: ThinkingLevel) => Promise<void>;
  setSessionMode: (patch: { permissionMode?: PermissionMode; workflowMode?: WorkflowMode }) => Promise<void>;
  archiveWorkspace: (workspaceId: string, archived: boolean) => Promise<void>;
  archiveSession: (sessionId: string, archived: boolean) => Promise<void>;
  forkFromMessage: (entryId: string) => Promise<void>;
  cloneActiveSession: () => Promise<void>;
  compactActiveSession: () => Promise<void>;
  renameActiveSession: (name: string) => Promise<void>;
  regenerateActiveSessionTitle: () => Promise<void>;
  respondExtensionDialog: (sessionId: string, response: ExtensionUiResponse) => Promise<void>;

  setSidebarCollapsed: (v: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setSidePaneOpen: (v: boolean, tab?: SidePaneTab) => void;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setCommandPaletteOpen: (v: boolean) => void;
  setAddProjectModalOpen: (v: boolean) => void;
  setComposerPrefill: (text: string) => void;
  pushToast: (message: string, notifyType?: "info" | "warning" | "error") => void;
  dismissToast: (id: string) => void;
}

let eventsBound = false;
const autoTitledSessionIds = new Set<string>();

function clampSidebarWidth(w: number): number {
  if (!Number.isFinite(w)) return 264;
  return Math.max(200, Math.min(460, Math.round(w)));
}

function readInitialSidebarWidth(): number {
  if (typeof window === "undefined") return 264;
  try {
    const raw = Number(window.localStorage.getItem("pic.sidebarWidth") || 264);
    return clampSidebarWidth(raw);
  } catch {
    return 264;
  }
}

function extractPlainText(content: string | ContentBlock[]): string {
  if (typeof content === "string") return content;
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

function mergeModelCatalog(base: PiModel[], incoming: PiModel[]): PiModel[] {
  if (incoming.length === 0) return base;
  const map = new Map<string, PiModel>();
  for (const m of base) {
    map.set(`${m.provider}/${m.id}`, m);
  }
  for (const m of incoming) {
    const key = `${m.provider}/${m.id}`;
    const prev = map.get(key);
    map.set(key, {
      ...prev,
      ...m,
      thinkingLevelMap: m.thinkingLevelMap ?? prev?.thinkingLevelMap,
      reasoning: m.reasoning ?? prev?.reasoning,
      input: m.input ?? prev?.input,
      contextWindow: m.contextWindow ?? prev?.contextWindow,
      maxTokens: m.maxTokens ?? prev?.maxTokens,
      cost: m.cost ?? prev?.cost,
    });
  }
  return Array.from(map.values());
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  client: null,
  connectionState: "disconnected",
  connectionError: null,
  serverInfo: null,

  appSettings: DEFAULT_SETTINGS,
  piSettings: {},
  resolvedLocale: resolveLocale("system"),
  messages: getMessages(resolveLocale("system")),

  workspaces: [],
  remoteDevices: [],
  sessions: [],
  availableModels: [],
  activeWorkspaceId: null,
  noProjectMode: false,
  activeSessionId: null,
  openSessions: {},

  sidebarCollapsed: false,
  sidebarWidth: readInitialSidebarWidth(),
  sidePaneOpen: false,
  sidePaneTab: "git",
  viewMode: "chat",
  settingsSection: "general",
  commandPaletteOpen: false,
  addProjectModalOpen: false,
  composerPrefill: "",
  toasts: [],

  initialize: async () => {
    const client = await getDaemonClient();
    set({ client });

    if (!eventsBound) {
      eventsBound = true;
      client.onStateChange((state, info) => {
        set({
          connectionState: state,
          serverInfo: info ?? get().serverInfo,
          connectionError: state === "connected" ? null : get().connectionError,
        });
      });

      client.onEvent((evt) => {
        handleServerEvent(evt, set, get);
      });
    }

    try {
      const info = await client.connect();
      set({ serverInfo: info, connectionState: "connected", connectionError: null });
      await get().refreshAll();
      void get().refreshAvailableModels();
    } catch (err) {
      set({
        connectionState: "disconnected",
        connectionError: err instanceof Error ? err.message : String(err),
      });
    }
  },

  reconnect: async () => {
    const client = get().client ?? (await getDaemonClient());
    try {
      const info = await client.connect();
      set({ client, serverInfo: info, connectionState: "connected", connectionError: null });
      await get().refreshAll();
      void get().refreshAvailableModels();
    } catch (err) {
      set({ connectionError: err instanceof Error ? err.message : String(err) });
    }
  },

  rpc: async <T = unknown>(method: string, params?: unknown, timeoutMs?: number) => {
    const client = get().client;
    if (!client || get().connectionState !== "connected") {
      throw new Error("Daemon is not connected");
    }
    return client.request<T>(method, params, timeoutMs);
  },

  refreshAll: async () => {
    const { rpc } = get();
    const [appSettings, piSettings, workspaces, remoteDevices, sessions] = await Promise.all([
      rpc<AppSettings>("settings.getApp"),
      rpc<PiSettingsData>("settings.getPi", { scope: "user" }),
      rpc<WorkspaceEntry[]>("workspace.list"),
      rpc<RemoteDeviceWithStatus[]>("remote.listDevices"),
      rpc<SessionSummary[]>("session.list", { limit: 150 }),
    ]);

    const loc = resolveLocale(appSettings.locale);
    document.documentElement.lang = loc;
    applyThemeToDocument(appSettings);

    const activeWs = get().activeWorkspaceId;
    const isNoProject = get().noProjectMode;
    const activeNonArchived = workspaces.filter((w) => !w.archived);
    const validActiveWs = isNoProject
      ? null
      : activeWs && activeNonArchived.some((w) => w.id === activeWs)
        ? activeWs
        : activeNonArchived[0]?.id ?? null;

    set({
      appSettings,
      piSettings,
      resolvedLocale: loc,
      messages: getMessages(loc),
      workspaces,
      remoteDevices,
      sessions,
      activeWorkspaceId: validActiveWs,
    });
  },

  refreshAvailableModels: async (forceRefresh = false) => {
    try {
      const res = await get().rpc<{ models: PiModel[] }>(
        "models.listAvailable",
        { forceRefresh },
        25_000,
      );
      if (Array.isArray(res.models)) {
        set({ availableModels: res.models });
      }
    } catch {
      // Non-fatal: models also populate when a Pi session opens
    }
  },

  updateAppSettings: async (patch) => {
    const next = await get().rpc<AppSettings>("settings.updateApp", patch);
    const loc = resolveLocale(next.locale);
    document.documentElement.lang = loc;
    applyThemeToDocument(next);
    set({
      appSettings: next,
      resolvedLocale: loc,
      messages: getMessages(loc),
    });
  },

  updatePiSettings: async (patch, scope = "user") => {
    const ws = get().workspaces.find((w) => w.id === get().activeWorkspaceId);
    const next = await get().rpc<PiSettingsData>("settings.updatePi", {
      scope,
      patch,
      projectDir: scope === "project" ? ws?.path : undefined,
    });
    if (scope === "user") {
      set({ piSettings: next });
    }
  },

  selectWorkspace: (id) => {
    set({ activeWorkspaceId: id, noProjectMode: id === null });
  },

  setNoProjectMode: (enabled) => {
    set((s) => ({
      noProjectMode: enabled,
      activeWorkspaceId: enabled ? null : s.activeWorkspaceId,
    }));
  },

  openOrResumeSession: async (params) => {
    const useNoProject = Boolean(params.noProject);
    const ws = !useNoProject && params.workspaceId
      ? get().workspaces.find((w) => w.id === params.workspaceId)
      : undefined;

    if (params.sessionId && get().openSessions[params.sessionId]) {
      set((s) => ({
        viewMode: "chat",
        noProjectMode: useNoProject ? true : params.workspaceId ? false : s.noProjectMode,
        activeWorkspaceId: useNoProject ? null : (params.workspaceId ?? s.activeWorkspaceId),
        activeSessionId: params.sessionId!,
      }));
    }

    let opened: {
      sessionId: string;
      state: PiSessionState;
      transcript: {
        messages: ChatMessage[];
        stats: PiSessionStats;
        name?: string;
      } | null;
      pendingDialogs: ExtensionUiRequest[];
    };
    try {
      const defaults = get().appSettings;
      opened = await get().rpc("session.open", {
        sessionId: params.sessionId,
        sessionFile: params.sessionFile,
        workspaceId: useNoProject ? undefined : params.workspaceId,
        noProject: useNoProject,
        cwd: useNoProject ? undefined : (params.cwd || ws?.path),
        remoteDeviceId: useNoProject ? undefined : (params.remoteDeviceId || ws?.remoteDeviceId),
        model: params.model,
        thinkingLevel: params.thinkingLevel,
        permissionMode: params.permissionMode ?? defaults.defaultPermissionMode,
        workflowMode: params.workflowMode ?? defaults.defaultWorkflowMode,
      });
    } catch (err) {
      get().pushToast(err instanceof Error ? err.message : String(err), "error");
      return params.sessionId ?? "";
    }

    const [modelsRes, cmdsRes, thinkingRes] = await Promise.all([
      get()
        .rpc<{ models: PiModel[] }>("pi.getModels", { sessionId: opened.sessionId })
        .catch(() => ({ models: [] })),
      get()
        .rpc<{ commands: PiCommandInfo[] }>("pi.getCommands", { sessionId: opened.sessionId })
        .catch(() => ({ commands: [] })),
      get()
        .rpc<{ levels: ThinkingLevel[] }>("pi.getThinkingLevels", { sessionId: opened.sessionId })
        .catch(() => ({ levels: [] })),
    ]);

    const prevBucket = get().openSessions[opened.sessionId];
    const resolvedMessages =
      opened.transcript?.messages && opened.transcript.messages.length > 0
        ? opened.transcript.messages
        : (prevBucket?.messages ?? []);

    const supportedLevels =
      thinkingRes.levels.length > 0
        ? thinkingRes.levels
        : opened.state.availableThinkingLevels?.length
          ? opened.state.availableThinkingLevels
          : getSupportedThinkingLevels(opened.state.model);

    const bucket: ActiveSessionBucket = {
      sessionId: opened.sessionId,
      filePath: opened.state.sessionFile || params.sessionFile || prevBucket?.filePath,
      cwd: useNoProject ? "" : (params.cwd || ws?.path || prevBucket?.cwd || ""),
      workspaceId: useNoProject ? undefined : (params.workspaceId ?? prevBucket?.workspaceId),
      state: {
        ...opened.state,
        sessionName:
          opened.state.sessionName ||
          opened.transcript?.name ||
          prevBucket?.state.sessionName,
      },
      messages: resolvedMessages,
      streamingMessage: prevBucket?.streamingMessage ?? null,
      tools: prevBucket?.tools ?? {},
      models: modelsRes.models.length > 0 ? modelsRes.models : (prevBucket?.models ?? []),
      availableThinkingLevels: supportedLevels,
      commands: cmdsRes.commands.length > 0 ? cmdsRes.commands : (prevBucket?.commands ?? []),
      stats: opened.transcript?.stats ?? prevBucket?.stats ?? null,
      queues: prevBucket?.queues ?? { steering: [], followUp: [] },
      pendingDialogs: opened.pendingDialogs ?? [],
      statuses: prevBucket?.statuses ?? {},
      streamStartedAt: prevBucket?.streamStartedAt ?? null,
    };

    set((s) => ({
      viewMode: "chat",
      noProjectMode: useNoProject ? true : params.workspaceId ? false : s.noProjectMode,
      activeWorkspaceId: useNoProject ? null : (params.workspaceId ?? s.activeWorkspaceId),
      activeSessionId: opened.sessionId,
      openSessions: { ...s.openSessions, [opened.sessionId]: bucket },
      availableModels: mergeModelCatalog(s.availableModels, modelsRes.models),
    }));

    // Refresh sidebar session list
    const sessions = await get()
      .rpc<SessionSummary[]>("session.list", { limit: 150 })
      .catch(() => get().sessions);
    set({ sessions });
    return opened.sessionId;
  },

  createNewSessionInWorkspace: async (workspaceId) => {
    if (workspaceId === null || (workspaceId === undefined && get().noProjectMode)) {
      await get().openOrResumeSession({ noProject: true });
      return;
    }
    const targetWsId = workspaceId ?? get().activeWorkspaceId ?? undefined;
    const ws = targetWsId ? get().workspaces.find((w) => w.id === targetWsId) : undefined;
    await get().openOrResumeSession({
      workspaceId: ws?.id,
      noProject: !ws,
      cwd: ws?.path || undefined,
      remoteDeviceId: ws?.remoteDeviceId,
    });
  },

  sendPrompt: async (text, options) => {
    let sessionId = get().activeSessionId;
    if (!sessionId) {
      await get().createNewSessionInWorkspace();
      sessionId = get().activeSessionId;
    }
    if (!sessionId) return;

    const bucket = get().openSessions[sessionId];
    const isStreaming = Boolean(bucket?.state.isStreaming);
    const shouldAutoTitle =
      Boolean(text.trim()) &&
      !isStreaming &&
      !bucket?.state.sessionName &&
      !autoTitledSessionIds.has(sessionId) &&
      get().appSettings.modelRoles.titleModel !== "off";

    if (isStreaming && options?.behavior === "steer") {
      await get().rpc("pi.steer", { sessionId, message: text, images: options.images });
      return;
    }
    if (isStreaming && options?.behavior === "followUp") {
      await get().rpc("pi.followUp", { sessionId, message: text, images: options.images });
      return;
    }

    await get().rpc("pi.prompt", {
      sessionId,
      message: text,
      images: options?.images,
      ...(isStreaming ? { streamingBehavior: options?.behavior ?? "followUp" } : {}),
    });

    if (shouldAutoTitle) {
      autoTitledSessionIds.add(sessionId);
      const targetSid = sessionId;
      void get()
        .rpc<{ title?: string; skipped?: boolean }>(
          "session.generateTitle",
          { sessionId: targetSid, userPrompt: text.trim() },
          25_000,
        )
        .then((res) => {
          if (!res?.title) return;
          set((s) => {
            const cur = s.openSessions[targetSid];
            return {
              sessions: s.sessions.map((item) =>
                item.id === targetSid ? { ...item, name: res.title } : item,
              ),
              openSessions: cur
                ? {
                    ...s.openSessions,
                    [targetSid]: { ...cur, state: { ...cur.state, sessionName: res.title } },
                  }
                : s.openSessions,
            };
          });
        })
        .catch(() => undefined);
    }
  },

  abortActiveRun: async () => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    await get().rpc("pi.abort", { sessionId });
  },

  clearActiveQueue: async () => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return [];
    const res = await get().rpc<{ steering: string[]; followUp: string[] }>("pi.clearQueue", {
      sessionId,
    });
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: { ...b, queues: { steering: [], followUp: [] } },
        },
      };
    });
    return [...res.steering, ...res.followUp];
  },

  setSessionModel: async (provider, modelId) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    const model = await get().rpc<PiModel>("pi.setModel", { sessionId, provider, modelId });
    const levelsRes = await get()
      .rpc<{ levels: ThinkingLevel[] }>("pi.getThinkingLevels", { sessionId })
      .catch(() => ({ levels: getSupportedThinkingLevels(model) }));
    const nextLevels =
      levelsRes.levels.length > 0 ? levelsRes.levels : getSupportedThinkingLevels(model);
    const currentThinking = get().openSessions[sessionId]?.state.thinkingLevel ?? "medium";
    const resolvedThinking = nextLevels.includes(currentThinking)
      ? currentThinking
      : nextLevels[nextLevels.length - 1] ?? "off";
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            availableThinkingLevels: nextLevels,
            state: { ...b.state, model, thinkingLevel: resolvedThinking },
          },
        },
      };
    });
  },

  setSessionThinkingLevel: async (level) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    await get().rpc("pi.setThinkingLevel", { sessionId, level });
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: { ...b, state: { ...b.state, thinkingLevel: level } },
        },
      };
    });
  },

  setSessionMode: async (patch) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) {
      await get().updateAppSettings({
        ...(patch.permissionMode ? { defaultPermissionMode: patch.permissionMode } : {}),
        ...(patch.workflowMode ? { defaultWorkflowMode: patch.workflowMode } : {}),
      });
      return;
    }
    const saved = await get().rpc<{ permissionMode: PermissionMode; workflowMode: WorkflowMode }>(
      "session.setMode",
      { sessionId, ...patch },
    );
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            state: {
              ...b.state,
              permissionMode: saved.permissionMode,
              workflowMode: saved.workflowMode,
            },
          },
        },
      };
    });
  },

  archiveWorkspace: async (workspaceId, archived) => {
    await get().rpc("workspace.update", { id: workspaceId, archived });
    await get().refreshAll();
    if (archived && get().activeWorkspaceId === workspaceId) {
      const nextWs = get().workspaces.find((w) => !w.archived);
      set({ activeWorkspaceId: nextWs?.id ?? null, noProjectMode: !nextWs });
    }
  },

  archiveSession: async (sessionId, archived) => {
    await get().rpc("session.archive", { sessionId, archived });
    set((s) => ({
      sessions: s.sessions.map((item) => (item.id === sessionId ? { ...item, archived } : item)),
      ...(archived && s.activeSessionId === sessionId ? { activeSessionId: null } : {}),
    }));
  },

  forkFromMessage: async (entryId) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    const prevBucket = get().openSessions[sessionId];
    if (!prevBucket) return;
    const res = await get().rpc<{
      text?: string;
      cancelled: boolean;
      newSessionId?: string;
      sessionFile?: string;
      state?: PiSessionState;
      transcript?: { messages: ChatMessage[]; stats: PiSessionStats; name?: string } | null;
    }>("pi.fork", { sessionId, entryId }, 30_000);
    if (res.cancelled) return;

    const targetId = res.newSessionId || sessionId;
    const nextState = res.state ?? prevBucket.state;
    const nextBucket: ActiveSessionBucket = {
      ...prevBucket,
      sessionId: targetId,
      filePath: res.sessionFile ?? nextState.sessionFile ?? prevBucket.filePath,
      state: { ...nextState, sessionName: nextState.sessionName ?? res.transcript?.name },
      messages: res.transcript?.messages ?? prevBucket.messages,
      streamingMessage: null,
      stats: res.transcript?.stats ?? prevBucket.stats,
      availableThinkingLevels:
        nextState.availableThinkingLevels ?? prevBucket.availableThinkingLevels,
      queues: { steering: [], followUp: [] },
    };

    set((s) => {
      const nextOpen = { ...s.openSessions };
      if (targetId !== sessionId) {
        delete nextOpen[sessionId];
      }
      nextOpen[targetId] = nextBucket;
      return {
        viewMode: "chat",
        activeSessionId: targetId,
        openSessions: nextOpen,
        composerPrefill: res.text || s.composerPrefill,
      };
    });

    get().pushToast(get().messages.chat.forkedToast, "info");
    const sessions = await get().rpc<SessionSummary[]>("session.list", { limit: 150 }).catch(() => get().sessions);
    set({ sessions });
  },

  cloneActiveSession: async () => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    const prevBucket = get().openSessions[sessionId];
    if (!prevBucket) return;
    const res = await get().rpc<{
      cancelled: boolean;
      newSessionId?: string;
      sessionFile?: string;
      state?: PiSessionState;
      transcript?: { messages: ChatMessage[]; stats: PiSessionStats; name?: string } | null;
    }>("pi.clone", { sessionId }, 30_000);
    if (res.cancelled) return;

    const targetId = res.newSessionId || sessionId;
    const nextState = res.state ?? prevBucket.state;
    const nextBucket: ActiveSessionBucket = {
      ...prevBucket,
      sessionId: targetId,
      filePath: res.sessionFile ?? nextState.sessionFile ?? prevBucket.filePath,
      state: { ...nextState, sessionName: nextState.sessionName ?? res.transcript?.name },
      messages: res.transcript?.messages ?? prevBucket.messages,
      streamingMessage: null,
      stats: res.transcript?.stats ?? prevBucket.stats,
      availableThinkingLevels:
        nextState.availableThinkingLevels ?? prevBucket.availableThinkingLevels,
      queues: { steering: [], followUp: [] },
    };

    set((s) => {
      const nextOpen = { ...s.openSessions };
      if (targetId !== sessionId) {
        delete nextOpen[sessionId];
      }
      nextOpen[targetId] = nextBucket;
      return {
        viewMode: "chat",
        activeSessionId: targetId,
        openSessions: nextOpen,
      };
    });

    get().pushToast(get().messages.chat.clonedToast, "info");
    const sessions = await get().rpc<SessionSummary[]>("session.list", { limit: 150 }).catch(() => get().sessions);
    set({ sessions });
  },

  compactActiveSession: async () => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    await get().rpc("pi.compact", { sessionId }, 120_000);
    const stats = await get()
      .rpc<PiSessionStats>("pi.getStats", { sessionId })
      .catch(() => null);
    if (stats) {
      set((s) => {
        const b = s.openSessions[sessionId];
        if (!b) return s;
        return { openSessions: { ...s.openSessions, [sessionId]: { ...b, stats } } };
      });
    }
  },

  renameActiveSession: async (name) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    await get().rpc("pi.setSessionName", { sessionId, name });
    set((s) => {
      const b = s.openSessions[sessionId];
      return {
        sessions: s.sessions.map((item) => (item.id === sessionId ? { ...item, name } : item)),
        openSessions: b
          ? { ...s.openSessions, [sessionId]: { ...b, state: { ...b.state, sessionName: name } } }
          : s.openSessions,
      };
    });
  },

  regenerateActiveSessionTitle: async () => {
    const sessionId = get().activeSessionId;
    if (!sessionId) return;
    const b = get().openSessions[sessionId];
    const firstUser = b?.messages.find((m) => m.role === "user");
    const firstAssistant = b?.messages.find((m) => m.role === "assistant");
    const userPrompt = firstUser ? extractPlainText(firstUser.content).trim() : "";
    if (!userPrompt) return;
    const assistantReply = firstAssistant ? extractPlainText(firstAssistant.content).trim() : undefined;
    const res = await get().rpc<{ title?: string; skipped?: boolean }>(
      "session.generateTitle",
      { sessionId, userPrompt, assistantReply },
      25_000,
    );
    if (res.title) {
      set((s) => {
        const cur = s.openSessions[sessionId];
        return {
          sessions: s.sessions.map((item) =>
            item.id === sessionId ? { ...item, name: res.title } : item,
          ),
          openSessions: cur
            ? {
                ...s.openSessions,
                [sessionId]: { ...cur, state: { ...cur.state, sessionName: res.title } },
              }
            : s.openSessions,
        };
      });
    }
  },

  respondExtensionDialog: async (sessionId, response) => {
    await get().rpc("pi.respondExtensionUi", { sessionId, response });
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            pendingDialogs: b.pendingDialogs.filter((d) => d.id !== response.id),
          },
        },
      };
    });
  },

  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setSidebarWidth: (width) => {
    const clamped = clampSidebarWidth(width);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("pic.sidebarWidth", String(clamped));
      } catch {
        // Ignore storage errors
      }
    }
    set({ sidebarWidth: clamped });
  },
  setSidePaneOpen: (v, tab) =>
    set((s) => ({ sidePaneOpen: v, sidePaneTab: tab ?? s.sidePaneTab })),
  openSettings: (section) =>
    set((s) => ({
      viewMode: "settings",
      settingsSection: section ?? s.settingsSection,
    })),
  closeSettings: () => set({ viewMode: "chat" }),
  setCommandPaletteOpen: (v) => set({ commandPaletteOpen: v }),
  setAddProjectModalOpen: (v) => set({ addProjectModalOpen: v }),
  setComposerPrefill: (text) => set({ composerPrefill: text }),
  pushToast: (message, notifyType = "info") => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    set((s) => ({ toasts: [...s.toasts, { id, message, notifyType }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 5000);
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

function handleServerEvent(
  evt: ServerEvent,
  set: (fn: (s: AppStoreState) => Partial<AppStoreState> | AppStoreState) => void,
  get: () => AppStoreState,
): void {
  if (evt.topic === "settings.app_updated") {
    const next = evt.payload as AppSettings;
    const loc = resolveLocale(next.locale);
    applyThemeToDocument(next);
    set(() => ({ appSettings: next, resolvedLocale: loc, messages: getMessages(loc) }));
    return;
  }

  if (evt.topic === "workspace.changed") {
    set(() => ({ workspaces: evt.payload as WorkspaceEntry[] }));
    return;
  }

  if (evt.topic === "session.archived_changed") {
    const payload = evt.payload as { archivedIds?: string[] };
    if (Array.isArray(payload.archivedIds)) {
      const archivedSet = new Set(payload.archivedIds);
      set((s) => ({
        sessions: s.sessions.map((item) => ({
          ...item,
          archived: archivedSet.has(item.id),
        })),
      }));
    }
    return;
  }

  if (evt.topic === "pi.mode_changed" && evt.sessionId) {
    const payload = evt.payload as { permissionMode?: PermissionMode; workflowMode?: WorkflowMode };
    set((s) => {
      const cur = s.openSessions[evt.sessionId!];
      if (!cur) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [evt.sessionId!]: {
            ...cur,
            state: {
              ...cur.state,
              permissionMode: payload.permissionMode ?? cur.state.permissionMode,
              workflowMode: payload.workflowMode ?? cur.state.workflowMode,
            },
          },
        },
      };
    });
    return;
  }

  if (evt.topic === "remote.status_changed") {
    const status = evt.payload as RemoteDeviceRuntimeStatus;
    set((s) => ({
      remoteDevices: s.remoteDevices.map((d) =>
        d.id === status.deviceId ? { ...d, runtime: status } : d,
      ),
    }));
    return;
  }

  if (evt.topic === "remote.devices_changed") {
    set(() => ({ remoteDevices: evt.payload as RemoteDeviceWithStatus[] }));
    return;
  }

  if (!evt.sessionId) return;
  const sessionId = evt.sessionId;

  if (evt.topic === "pi.extension_ui") {
    const req = evt.payload as ExtensionUiRequest;
    if (req.method === "notify" && req.message) {
      get().pushToast(req.message, req.notifyType ?? "info");
      return;
    }
    set((s) => {
      const b = s.openSessions[sessionId];
      if (!b) return s;
      if (req.method === "setStatus" && req.statusKey) {
        const nextStatuses = { ...b.statuses };
        if (req.statusText) nextStatuses[req.statusKey] = req.statusText;
        else delete nextStatuses[req.statusKey];
        return {
          openSessions: { ...s.openSessions, [sessionId]: { ...b, statuses: nextStatuses } },
        };
      }
      if (
        req.method === "select" ||
        req.method === "confirm" ||
        req.method === "input" ||
        req.method === "editor"
      ) {
        return {
          openSessions: {
            ...s.openSessions,
            [sessionId]: { ...b, pendingDialogs: [...b.pendingDialogs, req] },
          },
        };
      }
      return s;
    });
    return;
  }

  if (evt.topic !== "pi.event") return;
  const record = evt.payload as Record<string, unknown>;
  const type = String(record.type ?? "");

  set((s) => {
    const b = s.openSessions[sessionId];
    if (!b) return s;

    if (type === "agent_start") {
      return {
        sessions: s.sessions.map((item) =>
          item.id === sessionId ? { ...item, isRunning: true } : item,
        ),
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            state: { ...b.state, isStreaming: true },
            streamStartedAt: b.streamStartedAt ?? Date.now(),
          },
        },
      };
    }

    if (type === "agent_settled") {
      void get()
        .rpc<PiSessionStats>("pi.getStats", { sessionId })
        .then((stats) => {
          set((st) => {
            const cur = st.openSessions[sessionId];
            if (!cur) return st;
            return { openSessions: { ...st.openSessions, [sessionId]: { ...cur, stats } } };
          });
        })
        .catch(() => {});
      return {
        sessions: s.sessions.map((item) =>
          item.id === sessionId ? { ...item, isRunning: false } : item,
        ),
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            state: { ...b.state, isStreaming: false },
            streamingMessage: null,
            streamStartedAt: null,
          },
        },
      };
    }

    if (type === "queue_update") {
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            queues: {
              steering: Array.isArray(record.steering) ? (record.steering as string[]) : [],
              followUp: Array.isArray(record.followUp) ? (record.followUp as string[]) : [],
            },
          },
        },
      };
    }

    if (type === "session_info_changed") {
      const nextName = typeof record.name === "string" ? record.name : undefined;
      return {
        sessions: s.sessions.map((item) =>
          item.id === sessionId ? { ...item, name: nextName } : item,
        ),
        openSessions: {
          ...s.openSessions,
          [sessionId]: { ...b, state: { ...b.state, sessionName: nextName } },
        },
      };
    }

    if (type === "thinking_level_changed") {
      const level = record.level as ThinkingLevel;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: { ...b, state: { ...b.state, thinkingLevel: level } },
        },
      };
    }

    if (type === "message_start" && record.message) {
      const msg = record.message as ChatMessage;
      if ((msg as { role: string }).role === "system") return s;
      if (msg.role === "user") {
        return {
          openSessions: {
            ...s.openSessions,
            [sessionId]: {
              ...b,
              messages: [...b.messages, { ...msg, id: msg.id || `u-${Date.now()}` }],
            },
          },
        };
      }
      if (msg.role === "assistant") {
        return {
          openSessions: {
            ...s.openSessions,
            [sessionId]: {
              ...b,
              streamingMessage: {
                ...msg,
                id: msg.id || `a-${Date.now()}`,
                content: Array.isArray(msg.content) ? msg.content : [],
              },
            },
          },
        };
      }
      return s;
    }

    if (type === "message_update" && record.assistantMessageEvent && b.streamingMessage) {
      const ev = record.assistantMessageEvent as {
        type: string;
        contentIndex?: number;
        delta?: string;
        content?: string;
        id?: string;
        toolName?: string;
        toolCall?: { id: string; name: string; arguments: Record<string, unknown> };
      };
      const blocks: ContentBlock[] = Array.isArray(b.streamingMessage.content)
        ? [...b.streamingMessage.content]
        : [];
      const idx = ev.contentIndex ?? 0;

      if (ev.type === "text_start") {
        blocks[idx] = { type: "text", text: "" };
      } else if (ev.type === "text_delta") {
        const cur = blocks[idx];
        const prev = cur?.type === "text" ? cur.text : "";
        blocks[idx] = { type: "text", text: prev + (ev.delta ?? "") };
      } else if (ev.type === "text_end" && typeof ev.content === "string") {
        blocks[idx] = { type: "text", text: ev.content };
      } else if (ev.type === "thinking_start") {
        blocks[idx] = { type: "thinking", thinking: "" };
      } else if (ev.type === "thinking_delta") {
        const cur = blocks[idx];
        const prev = cur?.type === "thinking" ? cur.thinking : "";
        blocks[idx] = { type: "thinking", thinking: prev + (ev.delta ?? "") };
      } else if (ev.type === "thinking_end" && typeof ev.content === "string") {
        blocks[idx] = { type: "thinking", thinking: ev.content };
      } else if (ev.type === "toolcall_start" && ev.id && ev.toolName) {
        blocks[idx] = { type: "toolCall", id: ev.id, name: ev.toolName, arguments: {} };
      } else if (ev.type === "toolcall_end" && ev.toolCall) {
        blocks[idx] = {
          type: "toolCall",
          id: ev.toolCall.id,
          name: ev.toolCall.name,
          arguments: ev.toolCall.arguments ?? {},
        };
      }

      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            streamingMessage: {
              ...b.streamingMessage,
              content: blocks.filter(Boolean),
              usage: (record.usage as ChatMessage["usage"]) ?? b.streamingMessage.usage,
            },
          },
        },
      };
    }

    if (type === "message_end" && record.message) {
      const msg = record.message as ChatMessage;
      if ((msg as { role: string }).role === "system") return s;
      if (msg.role === "user") {
        // Update last user message if already added on message_start
        const msgs = [...b.messages];
        if (msgs.length > 0 && msgs[msgs.length - 1]!.role === "user") {
          msgs[msgs.length - 1] = { ...msg, id: msgs[msgs.length - 1]!.id };
        } else {
          msgs.push({ ...msg, id: msg.id || `u-${Date.now()}` });
        }
        return {
          openSessions: { ...s.openSessions, [sessionId]: { ...b, messages: msgs } },
        };
      }
      if (msg.role === "assistant") {
        return {
          openSessions: {
            ...s.openSessions,
            [sessionId]: {
              ...b,
              streamingMessage: null,
              messages: [...b.messages, { ...msg, id: msg.id || `a-${Date.now()}` }],
            },
          },
        };
      }
      if (msg.role === "toolResult" || msg.role === "bashExecution") {
        return {
          openSessions: {
            ...s.openSessions,
            [sessionId]: {
              ...b,
              messages: [...b.messages, { ...msg, id: msg.id || `t-${Date.now()}` }],
            },
          },
        };
      }
      return s;
    }

    if (type === "tool_execution_start") {
      const id = String(record.toolCallId ?? "");
      if (!id) return s;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            tools: {
              ...b.tools,
              [id]: {
                toolCallId: id,
                toolName: String(record.toolName ?? "tool"),
                args: (record.args as Record<string, unknown>) ?? {},
                status: "running",
                output: "",
              },
            },
          },
        },
      };
    }

    if (type === "tool_execution_update") {
      const id = String(record.toolCallId ?? "");
      const existing = b.tools[id];
      if (!id || !existing) return s;
      const partial = record.partialResult as { content?: Array<{ type: string; text?: string }> } | undefined;
      const text = partial?.content
        ?.filter((c) => c.type === "text" && c.text)
        .map((c) => c.text)
        .join("\n") ?? "";
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            tools: {
              ...b.tools,
              [id]: { ...existing, output: text || existing.output },
            },
          },
        },
      };
    }

    if (type === "tool_execution_end") {
      const id = String(record.toolCallId ?? "");
      const existing = b.tools[id];
      if (!id || !existing) return s;
      const result = record.result as { content?: Array<{ type: string; text?: string }> } | undefined;
      const text = result?.content
        ?.filter((c) => c.type === "text" && c.text)
        .map((c) => c.text)
        .join("\n") ?? existing.output;
      return {
        openSessions: {
          ...s.openSessions,
          [sessionId]: {
            ...b,
            tools: {
              ...b.tools,
              [id]: {
                ...existing,
                status: record.isError ? "error" : "done",
                output: text,
                durationMs: typeof record.durationMs === "number" ? record.durationMs : undefined,
              },
            },
          },
        },
      };
    }

    return s;
  });
}
