import { useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Languages,
  Loader2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  SquarePen,
  Sun,
  Terminal,
  Trash2,
} from "lucide-react";
import type { SessionSummary, WorkspaceEntry } from "@pic/protocol";
import { formatMsg } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";
import { BrandPiLogo } from "../common/BrandMark.js";

export function Sidebar() {
  const msg = useAppStore((s) => s.messages);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const sidebarWidth = useAppStore((s) => s.sidebarWidth);
  const setCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const workspaces = useAppStore((s) => s.workspaces);
  const remoteDevices = useAppStore((s) => s.remoteDevices);
  const sessions = useAppStore((s) => s.sessions);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const appSettings = useAppStore((s) => s.appSettings);
  const resolvedLocale = useAppStore((s) => s.resolvedLocale);

  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const createNewSession = useAppStore((s) => s.createNewSessionInWorkspace);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const openSettings = useAppStore((s) => s.openSettings);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const setSidePaneOpen = useAppStore((s) => s.setSidePaneOpen);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const refreshAll = useAppStore((s) => s.refreshAll);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [testingDeviceIds, setTestingDeviceIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  async function handleTogglePin(ws: WorkspaceEntry) {
    await rpc("workspace.update", { id: ws.id, pinned: !ws.pinned });
    await refreshAll();
  }

  async function handleRemoveWorkspace(ws: WorkspaceEntry) {
    await rpc("workspace.remove", { id: ws.id });
    await refreshAll();
  }

  async function handleTestRemote(deviceId: string) {
    setTestingDeviceIds((p) => ({ ...p, [deviceId]: true }));
    try {
      await rpc("remote.testConnection", { deviceId });
    } finally {
      setTestingDeviceIds((p) => ({ ...p, [deviceId]: false }));
    }
  }

  const getSessionsForWorkspace = (ws: WorkspaceEntry): SessionSummary[] => {
    const normWs = ws.path.replace(/\\/g, "/").toLowerCase();
    return sessions.filter((s) => {
      if (s.workspaceId === ws.id) return true;
      const normCwd = (s.cwd || "").replace(/\\/g, "/").toLowerCase();
      return normCwd && normCwd === normWs;
    });
  };

  const pinnedProjects = workspaces.filter((w) => w.pinned);
  const unpinnedProjects = workspaces.filter((w) => !w.pinned);

  if (collapsed) {
    return (
      <aside
        className="macos-glass flex h-full w-13 shrink-0 flex-col items-center justify-between rounded-[18px] py-3"
        style={{
          background: "var(--bg-sidebar)",
          border: "1px solid var(--border-1)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title={msg.sidebar.expandSidebar}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void createNewSession()}
            title={msg.sidebar.newSession}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--accent)", background: "var(--accent-tint)" }}
          >
            <SquarePen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAddProjectModalOpen(true)}
            title={msg.sidebar.addProject}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--pi-blue)" }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => openSettings()}
          title={msg.app.openSettings}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <Settings className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  const renderProjectNode = (ws: WorkspaceEntry) => {
    const isExpanded = expandedIds[ws.id] ?? true;
    const wsSessions = getSessionsForWorkspace(ws);
    const isSelected = activeWorkspaceId === ws.id;
    const remoteDev = ws.remoteDeviceId
      ? remoteDevices.find((d) => d.id === ws.remoteDeviceId)
      : undefined;
    const remoteStatus = remoteDev?.runtime.status ?? (ws.remoteDeviceId ? "offline" : undefined);
    const isTesting = ws.remoteDeviceId ? Boolean(testingDeviceIds[ws.remoteDeviceId]) : false;

    const HostIcon =
      ws.hostKind === "wsl"
        ? Terminal
        : ws.hostKind === "ssh"
          ? Server
          : ws.hostKind === "docker"
            ? Box
            : isExpanded
              ? FolderOpen
              : Folder;

    const statusColor =
      remoteStatus === "online"
        ? "var(--status-online)"
        : remoteStatus === "connecting" || isTesting
          ? "var(--status-connecting)"
          : remoteStatus === "error"
            ? "var(--status-error)"
            : "var(--status-offline)";

    return (
      <div key={ws.id} className="mb-1.5">
        <div
          className="group relative flex min-h-[36px] items-center gap-1.5 overflow-hidden rounded-[11px] px-2 py-1 transition-all hover:bg-[var(--hover-bg)]"
          style={{
            background: isSelected ? "var(--bg-surface-1)" : undefined,
            border: isSelected ? "1px solid var(--border-1)" : "1px solid transparent",
            boxShadow: isSelected ? "0 1px 2px rgba(0, 0, 0, 0.04)" : undefined,
          }}
        >
          <button
            type="button"
            onClick={() => {
              selectWorkspace(ws.id);
              toggleExpand(ws.id);
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5 pr-1 text-left"
          >
            <span className="flex h-4 w-4 shrink-0 items-center justify-center" style={{ color: "var(--text-tertiary)" }}>
              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
            <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
              {isTesting || remoteStatus === "connecting" ? (
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--accent)" }} />
              ) : (
                <HostIcon
                  className="h-4 w-4"
                  style={{ color: ws.hostKind === "local" ? "var(--text-secondary)" : statusColor }}
                />
              )}
              {ws.hostKind !== "local" && (
                <span
                  className="absolute -right-0.5 -bottom-0.5 h-1.5 w-1.5 rounded-full ring-1 ring-[var(--bg-sidebar)]"
                  style={{ background: statusColor }}
                />
              )}
            </span>
            <span
              title={ws.name}
              className="min-w-0 flex-1 truncate text-[13px] font-medium"
              style={{ color: isSelected ? "var(--text-primary)" : "var(--text-secondary)" }}
            >
              {ws.name}
            </span>
            {ws.deviceLabel && (
              <span
                role="button"
                tabIndex={-1}
                title={msg.sidebar.deviceSettings}
                onClick={(e) => {
                  e.stopPropagation();
                  openSettings("remote");
                }}
                className="max-w-[78px] shrink-0 truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium hover:opacity-85"
                style={{
                  background: remoteStatus === "online" ? "var(--pi-blue-tint)" : "var(--bg-surface-2)",
                  color: remoteStatus === "online" ? "var(--pi-blue-strong)" : "var(--text-tertiary)",
                  border: "0.5px solid var(--border-1)",
                }}
              >
                {ws.deviceLabel}
              </span>
            )}
          </button>

          {/* Overlaid Hover Actions (reserves 0px when idle so full project title is visible) */}
          <div
            className="pointer-events-none absolute inset-y-0 right-1 flex translate-x-1 items-center pl-6 opacity-0 transition-all duration-150 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-x-0 group-focus-within:opacity-100"
            style={{
              background: isSelected
                ? "linear-gradient(to right, transparent, var(--bg-surface-1) 22px)"
                : "linear-gradient(to right, transparent, var(--bg-sidebar) 22px)",
            }}
          >
            <div
              className="flex items-center gap-0.5 rounded-lg px-0.5 py-0.5"
              style={{
                background: isSelected ? "var(--bg-surface-1)" : "var(--bg-overlay)",
                border: "0.5px solid var(--border-1)",
                boxShadow: "0 1px 4px rgba(0, 0, 0, 0.06)",
              }}
            >
              {ws.remoteDeviceId && (
                <button
                  type="button"
                  title={msg.sidebar.connectDevice}
                  onClick={() => void handleTestRemote(ws.remoteDeviceId!)}
                  className="flex h-6.5 w-6.5 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
                  style={{ color: "var(--pi-blue)" }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isTesting ? "animate-spin" : ""}`} />
                </button>
              )}
              <button
                type="button"
                title={msg.sidebar.newProjectSession}
                onClick={() => void createNewSession(ws.id)}
                className="flex h-6.5 w-6.5 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={msg.sidebar.openTerminal}
                onClick={() => {
                  selectWorkspace(ws.id);
                  setSidePaneOpen(true, "terminal");
                }}
                className="flex h-6.5 w-6.5 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Terminal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={ws.pinned ? msg.sidebar.unpinProject : msg.sidebar.pinProject}
                onClick={() => void handleTogglePin(ws)}
                className="flex h-6.5 w-6.5 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
                style={{ color: ws.pinned ? "var(--pi-gold-ink)" : "var(--text-secondary)" }}
              >
                {ws.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                title={msg.sidebar.removeProject}
                onClick={() => void handleRemoveWorkspace(ws)}
                className="flex h-6.5 w-6.5 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-tertiary)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {isExpanded && (
          <div className="ml-4 mt-0.5 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "1px solid var(--divider)" }}>
            {wsSessions.length === 0 ? (
              <div className="px-2 py-1 text-[11px]" style={{ color: "var(--text-caption)" }}>
                {msg.sidebar.noSessions}
              </div>
            ) : (
              wsSessions.slice(0, 12).map((sess) => {
                const active = activeSessionId === sess.id;
                const label = sess.name || sess.firstPrompt || msg.sidebar.newSession;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    title={label}
                    onClick={() =>
                      void openOrResumeSession({
                        sessionId: sess.id,
                        sessionFile: sess.filePath || undefined,
                        workspaceId: ws.id,
                        cwd: ws.path,
                        remoteDeviceId: ws.remoteDeviceId,
                      })
                    }
                    className="flex h-7.5 items-center gap-2 rounded-[9px] px-2 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                    style={{
                      background: active ? "var(--accent-tint)" : undefined,
                      color: active ? "var(--text-primary)" : "var(--text-secondary)",
                      fontWeight: active ? 500 : 400,
                    }}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${sess.isRunning ? "animate-pulse" : ""}`}
                      style={{
                        background: sess.isRunning
                          ? "var(--accent)"
                          : active
                            ? "var(--pi-blue)"
                            : "transparent",
                        border: sess.isRunning || active ? "none" : "1px solid var(--text-tertiary)",
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className="macos-glass flex h-full shrink-0 flex-col overflow-hidden rounded-[18px]"
      style={{
        width: sidebarWidth,
        background: "var(--bg-sidebar)",
        border: "1px solid var(--border-1)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {/* Top Brand Header */}
      <div className="flex h-11 shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <BrandPiLogo size={22} badge />
          <span className="text-[14px] font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
            {msg.app.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title={msg.sidebar.collapseSidebar}
          className="rounded-full p-1.5 transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-col gap-1.5 px-2.5 pb-2.5">
        <button
          type="button"
          onClick={() => void createNewSession()}
          className="macos-pill-btn flex h-8 items-center gap-2 rounded-[12px] px-3 text-[13px] font-medium transition-colors hover:opacity-95"
          style={{
            background: "var(--bg-surface-1)",
            border: "1px solid var(--border-1)",
            boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
            color: "var(--text-primary)",
          }}
        >
          <SquarePen className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{msg.sidebar.newSession}</span>
        </button>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="group/search flex h-8 items-center justify-between rounded-[12px] px-3 text-[12px] transition-all duration-150 hover:bg-[var(--bg-surface-1)] active:scale-[0.985]"
          style={{
            background: "var(--hover-bg)",
            border: "0.5px solid var(--border-1)",
            color: "var(--text-secondary)",
          }}
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 transition-transform duration-150 group-hover/search:scale-110" />
            <span>{msg.sidebar.searchPlaceholder}</span>
          </span>
          <kbd
            className="rounded-full px-1.5 py-0.5 text-[10px]"
            style={{
              background: "var(--bg-surface-1)",
              border: "1px solid var(--border-1)",
              color: "var(--text-tertiary)",
            }}
          >
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Projects Section (Local + WSL + SSH + Docker) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-1">
        {pinnedProjects.length > 0 && (
          <div className="mb-2">
            <div className="px-2 py-1 text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.pinned}
            </div>
            {pinnedProjects.map(renderProjectNode)}
          </div>
        )}

        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-tertiary)" }}>
            {msg.sidebar.projects}
          </span>
          <button
            type="button"
            title={msg.sidebar.addProject}
            onClick={() => setAddProjectModalOpen(true)}
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {workspaces.length === 0 ? (
          <button
            type="button"
            onClick={() => setAddProjectModalOpen(true)}
            className="mx-1 mt-1 rounded-2xl p-3.5 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
            style={{ border: "1px dashed var(--border-2)", color: "var(--text-secondary)" }}
          >
            {msg.sidebar.noProjects}
          </button>
        ) : (
          unpinnedProjects.map(renderProjectNode)
        )}
      </div>

      {/* Footer */}
      <div className="hairline-t flex shrink-0 items-center justify-between gap-1 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              background: serverInfo?.piStatus.installed
                ? "var(--status-online)"
                : "var(--status-error)",
            }}
          />
          <span className="truncate text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            {serverInfo?.piStatus.installed
              ? formatMsg(msg.app.piReady, { version: serverInfo.piStatus.version || "?" })
              : msg.app.piMissing}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={msg.settings.general.language}
            onClick={() =>
              void updateAppSettings({
                locale: resolvedLocale === "zh-CN" ? "en-US" : "zh-CN",
              })
            }
            className="flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{resolvedLocale === "zh-CN" ? "中" : "EN"}</span>
          </button>

          <button
            type="button"
            title={msg.settings.appearance.mode}
            onClick={() => {
              const nextMode = appSettings.themeMode === "dark" ? "light" : "dark";
              void updateAppSettings({ themeMode: nextMode });
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            {appSettings.themeMode === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            title={msg.app.openSettings}
            onClick={() => openSettings()}
            className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
