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
import { BrandStarburst } from "../common/BrandMark.js";

export function Sidebar() {
  const msg = useAppStore((s) => s.messages);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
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
        className="hairline-r flex h-full w-12 shrink-0 flex-col items-center justify-between py-3"
        style={{ background: "var(--bg-sidebar)" }}
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void createNewSession()}
            title={msg.sidebar.newSession}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-primary)" }}
          >
            <SquarePen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAddProjectModalOpen(true)}
            title={msg.sidebar.addProject}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => openSettings()}
          title={msg.app.openSettings}
          className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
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
      <div key={ws.id} className="mb-1">
        <div
          className="group flex h-7 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-[var(--hover-bg)]"
          style={{
            background: isSelected ? "var(--hover-bg)" : undefined,
          }}
        >
          <button
            type="button"
            onClick={() => {
              selectWorkspace(ws.id);
              toggleExpand(ws.id);
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            <span className="flex h-4 w-4 shrink-0 items-center justify-center" style={{ color: "var(--text-tertiary)" }}>
              {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </span>
            <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
              {isTesting || remoteStatus === "connecting" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "var(--accent)" }} />
              ) : (
                <HostIcon
                  className="h-3.5 w-3.5"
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
              className="truncate text-[13px] font-medium"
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
                className="max-w-[76px] shrink-0 truncate rounded px-1 py-0.5 text-[10px] font-medium hover:opacity-80"
                style={{
                  background: "var(--bg-surface-2)",
                  color: "var(--text-tertiary)",
                  border: "0.5px solid var(--border-1)",
                }}
              >
                {ws.deviceLabel}
              </span>
            )}
          </button>

          {/* Hover Actions */}
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            {ws.remoteDeviceId && (
              <button
                type="button"
                title={msg.sidebar.connectDevice}
                onClick={() => void handleTestRemote(ws.remoteDeviceId!)}
                className="rounded p-1 hover:bg-[var(--bg-surface-3)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <RefreshCw className={`h-3 w-3 ${isTesting ? "animate-spin" : ""}`} />
              </button>
            )}
            <button
              type="button"
              title={msg.sidebar.newProjectSession}
              onClick={() => void createNewSession(ws.id)}
              className="rounded p-1 hover:bg-[var(--bg-surface-3)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              title={msg.sidebar.openTerminal}
              onClick={() => {
                selectWorkspace(ws.id);
                setSidePaneOpen(true, "terminal");
              }}
              className="rounded p-1 hover:bg-[var(--bg-surface-3)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Terminal className="h-3 w-3" />
            </button>
            <button
              type="button"
              title={ws.pinned ? msg.sidebar.unpinProject : msg.sidebar.pinProject}
              onClick={() => void handleTogglePin(ws)}
              className="rounded p-1 hover:bg-[var(--bg-surface-3)]"
              style={{ color: ws.pinned ? "var(--accent)" : "var(--text-secondary)" }}
            >
              {ws.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
            </button>
            <button
              type="button"
              title={msg.sidebar.removeProject}
              onClick={() => void handleRemoveWorkspace(ws)}
              className="rounded p-1 hover:bg-[var(--bg-surface-3)]"
              style={{ color: "var(--text-tertiary)" }}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="ml-4 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "0.5px solid var(--divider)" }}>
            {wsSessions.length === 0 ? (
              <div className="px-2 py-1 text-[11px]" style={{ color: "var(--text-caption)" }}>
                {msg.sidebar.noSessions}
              </div>
            ) : (
              wsSessions.slice(0, 12).map((sess) => {
                const active = activeSessionId === sess.id;
                const label = sess.name || sess.firstPrompt || sess.id.slice(0, 8);
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() =>
                      void openOrResumeSession({
                        sessionId: sess.id,
                        sessionFile: sess.filePath || undefined,
                        workspaceId: ws.id,
                        cwd: ws.path,
                        remoteDeviceId: ws.remoteDeviceId,
                      })
                    }
                    className="flex h-7 items-center gap-2 rounded-md px-2 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                    style={{
                      background: active ? "var(--hover-bg)" : undefined,
                      color: active ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${sess.isRunning ? "animate-pulse" : ""}`}
                      style={{
                        background: sess.isRunning ? "var(--accent)" : "transparent",
                        border: sess.isRunning ? "none" : "1px solid var(--text-tertiary)",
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
      className="hairline-r flex h-full w-[264px] shrink-0 flex-col"
      style={{ background: "var(--bg-sidebar)" }}
    >
      {/* Top Brand Header */}
      <div className="flex h-10 shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <BrandStarburst size={17} />
          <span className="text-[14px] font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
            {msg.app.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="rounded-md p-1.5 hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-col gap-1 px-2 pb-2">
        <button
          type="button"
          onClick={() => void createNewSession()}
          className="flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-primary)" }}
        >
          <SquarePen className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{msg.sidebar.newSession}</span>
        </button>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex h-7 items-center justify-between rounded-md px-2 text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>{msg.sidebar.searchPlaceholder}</span>
          </span>
          <kbd
            className="rounded px-1 text-[10px]"
            style={{ border: "1px solid var(--border-1)", color: "var(--text-tertiary)" }}
          >
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Projects Section (Local + WSL + SSH + Docker) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-1">
        {pinnedProjects.length > 0 && (
          <div className="mb-2">
            <div className="px-2 py-1 text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.pinned}
            </div>
            {pinnedProjects.map(renderProjectNode)}
          </div>
        )}

        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
            {msg.sidebar.projects}
          </span>
          <button
            type="button"
            title={msg.sidebar.addProject}
            onClick={() => setAddProjectModalOpen(true)}
            className="rounded p-1 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {workspaces.length === 0 ? (
          <button
            type="button"
            onClick={() => setAddProjectModalOpen(true)}
            className="mx-1 mt-1 rounded-xl p-3 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
            style={{ border: "0.5px dashed var(--border-2)", color: "var(--text-secondary)" }}
          >
            {msg.sidebar.noProjects}
          </button>
        ) : (
          unpinnedProjects.map(renderProjectNode)
        )}
      </div>

      {/* Footer */}
      <div className="hairline-t flex shrink-0 items-center justify-between gap-1 px-2.5 py-2">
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

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title={msg.settings.general.language}
            onClick={() =>
              void updateAppSettings({
                locale: resolvedLocale === "zh-CN" ? "en-US" : "zh-CN",
              })
            }
            className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium hover:bg-[var(--hover-bg)]"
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
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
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
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
