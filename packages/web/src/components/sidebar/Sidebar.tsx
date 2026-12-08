import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArchiveRestore,
  Box,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Languages,
  Loader2,
  MessageSquare,
  Moon,
  MoreHorizontal,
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

interface ProjectMenuState {
  workspace: WorkspaceEntry;
  top: number;
  left: number;
}

export function Sidebar() {
  const msg = useAppStore((s) => s.messages);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const sidebarWidth = useAppStore((s) => s.sidebarWidth);
  const setCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const workspaces = useAppStore((s) => s.workspaces);
  const remoteDevices = useAppStore((s) => s.remoteDevices);
  const sessions = useAppStore((s) => s.sessions);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const noProjectMode = useAppStore((s) => s.noProjectMode);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const appSettings = useAppStore((s) => s.appSettings);
  const resolvedLocale = useAppStore((s) => s.resolvedLocale);

  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const createNewSession = useAppStore((s) => s.createNewSessionInWorkspace);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const archiveWorkspace = useAppStore((s) => s.archiveWorkspace);
  const archiveSession = useAppStore((s) => s.archiveSession);
  const openSettings = useAppStore((s) => s.openSettings);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const setSidePaneOpen = useAppStore((s) => s.setSidePaneOpen);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const refreshAll = useAppStore((s) => s.refreshAll);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [testingDeviceIds, setTestingDeviceIds] = useState<Record<string, boolean>>({});
  const [projectMenu, setProjectMenu] = useState<ProjectMenuState | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!projectMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProjectMenu(null);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setProjectMenu(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [projectMenu]);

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

  const activeWorkspaces = workspaces.filter((w) => !w.archived);
  const archivedWorkspaces = workspaces.filter((w) => w.archived);
  const workspacePathSet = new Set(
    workspaces.map((w) => w.path.replace(/\\/g, "/").toLowerCase()),
  );

  const getSessionsForWorkspace = (ws: WorkspaceEntry): SessionSummary[] => {
    const normWs = ws.path.replace(/\\/g, "/").toLowerCase();
    return sessions.filter((s) => {
      if (s.archived) return false;
      if (s.workspaceId === ws.id) return true;
      const normCwd = (s.cwd || "").replace(/\\/g, "/").toLowerCase();
      return normCwd && normCwd === normWs;
    });
  };

  const scratchpadSessions = sessions.filter((s) => {
    if (s.archived) return false;
    if (s.isScratchpad) return true;
    if (s.workspaceId && workspaces.some((w) => w.id === s.workspaceId)) return false;
    const normCwd = (s.cwd || "").replace(/\\/g, "/").toLowerCase();
    return !normCwd || !workspacePathSet.has(normCwd);
  });

  const archivedSessions = sessions.filter((s) => s.archived);

  const pinnedProjects = activeWorkspaces.filter((w) => w.pinned);
  const unpinnedProjects = activeWorkspaces.filter((w) => !w.pinned);

  const openProjectContextMenu = (ws: WorkspaceEntry, x: number, y: number) => {
    const menuWidth = 188;
    const left = Math.min(x, window.innerWidth - menuWidth - 12);
    const top = Math.min(y, window.innerHeight - 220);
    setProjectMenu({ workspace: ws, top, left });
  };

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

  const renderSessionRow = (sess: SessionSummary, ws?: WorkspaceEntry, noProject = false) => {
    const active = activeSessionId === sess.id;
    const label = sess.name || sess.firstPrompt || msg.sidebar.newSession;
    return (
      <div
        key={sess.id}
        className="group/sess relative flex items-center rounded-[9px] transition-colors hover:bg-[var(--hover-bg)]"
        style={{
          background: active ? "var(--accent-tint)" : undefined,
        }}
      >
        <button
          type="button"
          title={label}
          onClick={() =>
            void openOrResumeSession({
              sessionId: sess.id,
              sessionFile: sess.filePath || undefined,
              workspaceId: ws?.id,
              noProject,
              cwd: ws?.path,
              remoteDeviceId: ws?.remoteDeviceId,
            })
          }
          className="flex h-7.5 min-w-0 flex-1 items-center gap-2 px-2 text-left text-[12px]"
          style={{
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
        <button
          type="button"
          title={msg.sidebar.archiveSession}
          onClick={(e) => {
            e.stopPropagation();
            void archiveSession(sess.id, true);
          }}
          className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-[var(--bg-overlay)] group-hover/sess:opacity-100"
          style={{ color: "var(--text-tertiary)" }}
        >
          <Archive className="h-3 w-3" />
        </button>
      </div>
    );
  };

  const renderProjectNode = (ws: WorkspaceEntry) => {
    const isExpanded = expandedIds[ws.id] ?? true;
    const wsSessions = getSessionsForWorkspace(ws);
    const isSelected = !noProjectMode && activeWorkspaceId === ws.id;
    const menuOpenForRow = projectMenu?.workspace.id === ws.id;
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
          onContextMenu={(e) => {
            e.preventDefault();
            openProjectContextMenu(ws, e.clientX, e.clientY);
          }}
          className="group relative flex min-h-[34px] items-center gap-1 rounded-[11px] px-1.5 py-1 transition-colors hover:bg-[var(--hover-bg)]"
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
            className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-left"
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
                className="max-w-[68px] shrink-0 truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-opacity duration-150 group-hover:opacity-0"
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

          {/* Zero-reflow compositor hover-reveal inline actions */}
          <div
            className={`absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 rounded-[8px] px-0.5 ${
              menuOpenForRow
                ? "pointer-events-auto translate-x-0 opacity-100"
                : "pointer-events-none translate-x-1 opacity-0 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-x-0 group-focus-within:opacity-100"
            }`}
            style={{
              background: isSelected ? "var(--bg-surface-1)" : "var(--bg-overlay)",
              border: "0.5px solid var(--border-1)",
              boxShadow: "0 1px 4px rgba(0, 0, 0, 0.06)",
              transition:
                "opacity var(--dur-micro, 140ms) var(--ease-out), transform var(--dur-micro, 140ms) var(--ease-out)",
            }}
          >
            <button
              type="button"
              title={msg.sidebar.newProjectSession}
              onClick={(e) => {
                e.stopPropagation();
                void createNewSession(ws.id);
              }}
              className="pic-pressable flex h-6 w-6 items-center justify-center rounded-[6px] hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={msg.sidebar.moreActions}
              onClick={(e) => {
                e.stopPropagation();
                if (menuOpenForRow) {
                  setProjectMenu(null);
                } else {
                  const rect = e.currentTarget.getBoundingClientRect();
                  openProjectContextMenu(ws, rect.left, rect.bottom + 6);
                }
              }}
              className="pic-pressable flex h-6 w-6 items-center justify-center rounded-[6px] hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="ml-4 mt-0.5 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "1px solid var(--divider)" }}>
            {wsSessions.length === 0 ? (
              <div className="px-2 py-1 text-[11px]" style={{ color: "var(--text-caption)" }}>
                {msg.sidebar.noSessions}
              </div>
            ) : (
              wsSessions.slice(0, 12).map((sess) => renderSessionRow(sess, ws, false))
            )}
          </div>
        )}
      </div>
    );
  };

  const totalArchived = archivedWorkspaces.length + archivedSessions.length;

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

      {/* Scrollable Projects, Scratchpad & Archived Lists */}
      <div className="pic-scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-1">
        {(scratchpadSessions.length > 0 || noProjectMode) && (
          <div className="mb-2.5">
            <div className="flex items-center justify-between px-2 py-1">
              <button
                type="button"
                title={msg.sidebar.scratchpadDesc}
                onClick={() => selectWorkspace(null)}
                className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold tracking-wide"
                style={{ color: noProjectMode ? "var(--accent)" : "var(--text-tertiary)" }}
              >
                <MessageSquare className="h-3 w-3 shrink-0" />
                <span className="truncate">{msg.sidebar.scratchpad}</span>
              </button>
              <button
                type="button"
                title={msg.sidebar.newScratchpadSession}
                onClick={() => void createNewSession(null)}
                className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="ml-2 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "1px solid var(--divider)" }}>
              {scratchpadSessions.slice(0, 8).map((sess) => renderSessionRow(sess, undefined, true))}
            </div>
          </div>
        )}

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

        {activeWorkspaces.length === 0 ? (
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

        {/* Collapsible Archived Projects & Sessions */}
        {totalArchived > 0 && (
          <div className="mt-3 pt-2" style={{ borderTop: "0.5px solid var(--divider)" }}>
            <button
              type="button"
              onClick={() => setArchivedOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-medium hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-tertiary)" }}
            >
              <span className="flex items-center gap-1.5 tabular-nums">
                <Archive className="h-3.5 w-3.5" />
                <span>{formatMsg(msg.sidebar.archivedSection, { count: totalArchived })}</span>
              </span>
              {archivedOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            {archivedOpen && (
              <div className="mt-1 space-y-1 pl-1">
                {archivedWorkspaces.map((ws) => (
                  <div
                    key={ws.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px]"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Folder className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{ws.name}</span>
                    </span>
                    <button
                      type="button"
                      title={msg.sidebar.unarchive}
                      onClick={() => void archiveWorkspace(ws.id, false)}
                      className="rounded p-1 hover:bg-[var(--hover-bg)]"
                      style={{ color: "var(--pi-blue)" }}
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {archivedSessions.map((sess) => {
                  const title = sess.name || sess.firstPrompt || msg.sidebar.newSession;
                  return (
                    <div
                      key={sess.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11.5px]"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      <span className="truncate">{title}</span>
                      <button
                        type="button"
                        title={msg.sidebar.unarchive}
                        onClick={() => void archiveSession(sess.id, false)}
                        className="rounded p-1 hover:bg-[var(--hover-bg)]"
                        style={{ color: "var(--pi-blue)" }}
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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

      {/* Portal Overflow / Context Menu for Projects */}
      {projectMenu &&
        createPortal(
          <div
            ref={menuRef}
            className="macos-glass pic-popover-enter fixed z-50 w-48 rounded-2xl p-1.5 text-[12px]"
            style={{
              top: projectMenu.top,
              left: projectMenu.left,
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                void createNewSession(ws.id);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.sidebar.newProjectSession}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                selectWorkspace(ws.id);
                setSidePaneOpen(true, "terminal");
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>{msg.sidebar.openTerminal}</span>
            </button>

            {projectMenu.workspace.remoteDeviceId && (
              <button
                type="button"
                onClick={() => {
                  const devId = projectMenu.workspace.remoteDeviceId!;
                  setProjectMenu(null);
                  void handleTestRemote(devId);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--pi-blue)" }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{msg.sidebar.connectDevice}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                void handleTogglePin(ws);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              {projectMenu.workspace.pinned ? (
                <PinOff className="h-3.5 w-3.5" style={{ color: "var(--pi-gold-ink)" }} />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
              <span>
                {projectMenu.workspace.pinned ? msg.sidebar.unpinProject : msg.sidebar.pinProject}
              </span>
            </button>

            <div className="my-1" style={{ borderTop: "0.5px solid var(--divider)" }} />

            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                void archiveWorkspace(ws.id, true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{msg.sidebar.archiveProject}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                void handleRemoveWorkspace(ws);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--status-error)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{msg.sidebar.removeProject}</span>
            </button>
          </div>,
          document.body,
        )}
    </aside>
  );
}
