import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowUpDown,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  Languages,
  Layers,
  ListChevronsDownUp,
  ListChevronsUpDown,
  Loader2,
  MessageSquare,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  SlidersHorizontal,
  SquarePen,
  Sun,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { BotProfile, SessionSummary, WorkspaceEntry } from "@pic/protocol";
import { formatMsg, type TranslationDict } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";
import { BotPortrait } from "../bots/BotPortrait.js";
import { BrandPiLogo } from "../common/BrandMark.js";
import {
  filterWorkspaces,
  getWorkspaceSessionsMap,
  groupWorkspaces,
  readCollapsedGroupIds,
  readExpandedProjectIds,
  readSidebarPreferences,
  sortWorkspaces,
  writeCollapsedGroupIds,
  writeExpandedProjectIds,
  writeSidebarPreferences,
  type ProjectFilterMode,
  type ProjectGroupMode,
  type ProjectSortMode,
  type SidebarPreferences,
  type WorkspaceGroupKind,
} from "./sidebarPreferences.js";

interface ProjectMenuState {
  workspace: WorkspaceEntry;
  top: number;
  left: number;
}

interface SessionMenuState {
  session: SessionSummary;
  workspace?: WorkspaceEntry;
  noProject: boolean;
  top: number;
  left: number;
}

const GROUP_ICONS: Record<WorkspaceGroupKind, typeof Folder> = {
  local: Monitor,
  wsl: Terminal,
  ssh: Server,
  docker: Box,
  running: Activity,
  recent: Clock,
  idle: Folder,
};

const SessionRow = memo(function SessionRow({
  sess,
  active,
  menuOpen,
  isRenaming,
  bot,
  msg,
  onSelect,
  onOpenMenu,
  onCommitRename,
  onCancelRename,
}: {
  sess: SessionSummary;
  active: boolean;
  menuOpen: boolean;
  isRenaming: boolean;
  bot?: BotProfile;
  msg: TranslationDict;
  onSelect: () => void;
  onOpenMenu: (x: number, y: number) => void;
  onCommitRename: (nextName: string) => void;
  onCancelRename: () => void;
}) {
  const label = sess.name || sess.firstPrompt || msg.sidebar.newSession;
  const [draft, setDraft] = useState(label);

  useEffect(() => {
    if (isRenaming) setDraft(label);
  }, [isRenaming, label]);

  if (isRenaming) {
    return (
      <div className="px-1 py-0.5">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft.trim() && draft.trim() !== label) {
              onCommitRename(draft.trim());
            } else {
              onCancelRename();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (draft.trim()) onCommitRename(draft.trim());
              else onCancelRename();
            } else if (e.key === "Escape") {
              onCancelRename();
            }
          }}
          className="pic-input-shell h-7 w-full rounded-[8px] px-2 text-[12px]"
          style={{
            background: "var(--bg-input)",
            border: "1px solid var(--focus-rim)",
            color: "var(--text-primary)",
          }}
        />
      </div>
    );
  }

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu(e.clientX, e.clientY);
      }}
      className="group/sess relative flex items-center rounded-[9px] transition-colors hover:bg-[var(--hover-bg)]"
      style={{
        background: active ? "var(--accent-tint)" : undefined,
      }}
    >
      <button
        type="button"
        title={sess.cwdMissing ? `${label} (${msg.sidebar.cwdMissingHint})` : label}
        onClick={onSelect}
        className="flex h-7.5 min-w-0 flex-1 items-center gap-1.5 px-2 text-left text-[12px]"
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
        {bot && (
          <span title={bot.name} className="inline-flex shrink-0 items-center">
            <BotPortrait portrait={bot.portrait} color={bot.color} size={15} />
          </span>
        )}
        {sess.pinned && (
          <Pin className="h-2.5 w-2.5 shrink-0" style={{ color: "var(--pi-gold-ink)" }} />
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {sess.cwdMissing && (
          <AlertCircle className="h-3 w-3 shrink-0 opacity-65" style={{ color: "var(--pi-gold-ink)" }} />
        )}
      </button>

      <button
        type="button"
        title={msg.sidebar.moreActions}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          onOpenMenu(rect.left, rect.bottom + 6);
        }}
        className={`mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-opacity hover:bg-[var(--bg-overlay)] ${
          menuOpen ? "opacity-100" : "opacity-0 group-hover/sess:opacity-100"
        }`}
        style={{ color: "var(--text-tertiary)" }}
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});

export function Sidebar() {
  const msg = useAppStore((s) => s.messages);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const sidebarWidth = useAppStore((s) => s.sidebarWidth);
  const setCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const workspaces = useAppStore((s) => s.workspaces);
  const remoteDevices = useAppStore((s) => s.remoteDevices);
  const sessions = useAppStore((s) => s.sessions);
  const scheduledTasks = useAppStore((s) => s.scheduledTasks);
  const bots = useAppStore((s) => s.bots);
  const activeBotId = useAppStore((s) => s.activeBotId);
  const viewMode = useAppStore((s) => s.viewMode);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const noProjectMode = useAppStore((s) => s.noProjectMode);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const appSettings = useAppStore((s) => s.appSettings);
  const resolvedLocale = useAppStore((s) => s.resolvedLocale);
  const hasAnyUpdate = Boolean(updateStatus?.app.hasUpdate || updateStatus?.piCli.hasUpdate);

  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const renameWorkspace = useAppStore((s) => s.renameWorkspace);
  const createNewSession = useAppStore((s) => s.createNewSessionInWorkspace);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const archiveWorkspace = useAppStore((s) => s.archiveWorkspace);
  const archiveSession = useAppStore((s) => s.archiveSession);
  const pinSession = useAppStore((s) => s.pinSession);
  const renameSession = useAppStore((s) => s.renameSession);
  const deleteSession = useAppStore((s) => s.deleteSession);
  const cloneSession = useAppStore((s) => s.cloneSession);
  const exportSession = useAppStore((s) => s.exportSession);
  const openSettings = useAppStore((s) => s.openSettings);
  const openScheduled = useAppStore((s) => s.openScheduled);
  const openBots = useAppStore((s) => s.openBots);
  const openBotChat = useAppStore((s) => s.openBotChat);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const setSidePaneOpen = useAppStore((s) => s.setSidePaneOpen);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const refreshAll = useAppStore((s) => s.refreshAll);

  const [prefs, setPrefs] = useState<SidebarPreferences>(readSidebarPreferences);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(readExpandedProjectIds);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    readCollapsedGroupIds,
  );
  const [testingDeviceIds, setTestingDeviceIds] = useState<Record<string, boolean>>({});
  const [projectMenu, setProjectMenu] = useState<ProjectMenuState | null>(null);
  const [sessionMenu, setSessionMenu] = useState<SessionMenuState | null>(null);
  const [projectsViewMenu, setProjectsViewMenu] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renamingWorkspaceId, setRenamingWorkspaceId] = useState<string | null>(null);
  const [wsNameDraft, setWsNameDraft] = useState("");
  const [confirmDeleteSessId, setConfirmDeleteSessId] = useState<string | null>(null);

  const projectMenuRef = useRef<HTMLDivElement>(null);
  const sessionMenuRef = useRef<HTMLDivElement>(null);
  const projectsViewMenuRef = useRef<HTMLDivElement>(null);
  const projectsViewBtnRef = useRef<HTMLButtonElement>(null);

  const updatePrefs = (patch: Partial<SidebarPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeSidebarPreferences(next);
      return next;
    });
  };

  useEffect(() => {
    if (!projectMenu && !sessionMenu && !projectsViewMenu) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (projectMenu && projectMenuRef.current && !projectMenuRef.current.contains(target)) {
        setProjectMenu(null);
      }
      if (sessionMenu && sessionMenuRef.current && !sessionMenuRef.current.contains(target)) {
        setSessionMenu(null);
        setConfirmDeleteSessId(null);
      }
      if (
        projectsViewMenu &&
        projectsViewMenuRef.current &&
        !projectsViewMenuRef.current.contains(target) &&
        !projectsViewBtnRef.current?.contains(target)
      ) {
        setProjectsViewMenu(null);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setProjectMenu(null);
        setSessionMenu(null);
        setProjectsViewMenu(null);
        setConfirmDeleteSessId(null);
      }
    };
    const onScroll = (e: Event) => {
      const target = e.target;
      if (
        target instanceof Node &&
        (projectMenuRef.current?.contains(target) ||
          sessionMenuRef.current?.contains(target) ||
          projectsViewMenuRef.current?.contains(target))
      ) {
        return;
      }
      setProjectMenu(null);
      setSessionMenu(null);
      setProjectsViewMenu(null);
      setConfirmDeleteSessId(null);
    };
    const onResize = () => {
      setProjectMenu(null);
      setSessionMenu(null);
      setProjectsViewMenu(null);
      setConfirmDeleteSessId(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [projectMenu, sessionMenu, projectsViewMenu]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = { ...prev, [id]: !(prev[id] ?? true) };
      writeExpandedProjectIds(next);
      return next;
    });
  };

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupId]: !(prev[groupId] ?? false) };
      writeCollapsedGroupIds(next);
      return next;
    });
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

  const schedulerEnabled = appSettings.builtinPlugins?.["pic-scheduler"] !== false;
  const botsEnabled = appSettings.builtinPlugins?.["pic-bots"] !== false;
  const activeTaskCount = scheduledTasks.filter((t) => t.enabled).length;

  const activeWorkspaces = useMemo(
    () => workspaces.filter((w) => !w.archived),
    [workspaces],
  );
  const workspacePathSet = useMemo(
    () => new Set(workspaces.map((w) => w.path.replace(/\\/g, "/").toLowerCase())),
    [workspaces],
  );

  const sessionsByWs = useMemo(
    () => getWorkspaceSessionsMap(activeWorkspaces, sessions),
    [activeWorkspaces, sessions],
  );

  const getSessionsForWorkspace = (ws: WorkspaceEntry): SessionSummary[] =>
    sessionsByWs.get(ws.id) ?? [];

  const botsById = useMemo(() => new Map(bots.map((b) => [b.id, b])), [bots]);

  const scratchpadSessions = useMemo(
    () =>
      sessions.filter((s) => {
        if (s.archived) return false;
        if (s.isScratchpad) return true;
        if (s.workspaceId && workspaces.some((w) => w.id === s.workspaceId)) return false;
        const normCwd = (s.cwd || "").replace(/\\/g, "/").toLowerCase();
        return !normCwd || !workspacePathSet.has(normCwd);
      }),
    [sessions, workspaces, workspacePathSet],
  );

  const filteredActiveWorkspaces = useMemo(
    () => filterWorkspaces(activeWorkspaces, prefs.projectFilter, sessionsByWs),
    [activeWorkspaces, prefs.projectFilter, sessionsByWs],
  );

  const sortedWorkspaces = useMemo(
    () => sortWorkspaces(filteredActiveWorkspaces, prefs.projectSort, sessionsByWs),
    [filteredActiveWorkspaces, prefs.projectSort, sessionsByWs],
  );

  const pinnedProjects = useMemo(
    () => sortedWorkspaces.filter((w) => w.pinned),
    [sortedWorkspaces],
  );
  const unpinnedProjects = useMemo(
    () => sortedWorkspaces.filter((w) => !w.pinned),
    [sortedWorkspaces],
  );
  const projectGroups = useMemo(
    () => groupWorkspaces(unpinnedProjects, prefs.projectGroup, sessionsByWs),
    [unpinnedProjects, prefs.projectGroup, sessionsByWs],
  );

  const hasAnyExpanded = useMemo(
    () => sortedWorkspaces.some((w) => expandedIds[w.id] ?? true),
    [sortedWorkspaces, expandedIds],
  );
  const hasCustomProjectView =
    prefs.projectFilter !== "all" ||
    prefs.projectGroup !== "none" ||
    prefs.projectSort !== "recent";

  const handleToggleExpandAll = () => {
    const nextVal = !hasAnyExpanded;
    const next: Record<string, boolean> = { ...expandedIds };
    for (const w of activeWorkspaces) {
      next[w.id] = nextVal;
    }
    setExpandedIds(next);
    writeExpandedProjectIds(next);
    if (nextVal && prefs.projectGroup !== "none") {
      setCollapsedGroups({});
      writeCollapsedGroupIds({});
    }
  };

  const openProjectContextMenu = (ws: WorkspaceEntry, x: number, y: number) => {
    setSessionMenu(null);
    setProjectsViewMenu(null);
    const menuWidth = 188;
    const left = Math.min(x, window.innerWidth - menuWidth - 12);
    const top = Math.min(y, window.innerHeight - 250);
    setProjectMenu({ workspace: ws, top, left });
  };

  const openSessionContextMenu = (
    sess: SessionSummary,
    ws: WorkspaceEntry | undefined,
    noProject: boolean,
    x: number,
    y: number,
  ) => {
    setProjectMenu(null);
    setProjectsViewMenu(null);
    setConfirmDeleteSessId(null);
    const menuWidth = 196;
    const left = Math.min(x, window.innerWidth - menuWidth - 12);
    const top = Math.min(y, window.innerHeight - 290);
    setSessionMenu({ session: sess, workspace: ws, noProject, top, left });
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
          {schedulerEnabled && (
            <button
              type="button"
              onClick={openScheduled}
              title={msg.sidebar.scheduledTasks}
              className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
              style={{ color: viewMode === "scheduled" ? "var(--accent)" : "var(--text-secondary)" }}
            >
              <Clock className="h-4 w-4" />
            </button>
          )}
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
          className="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <Settings className="h-4 w-4" />
          {hasAnyUpdate && (
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full"
              style={{ background: "var(--accent)" }}
            />
          )}
        </button>
      </aside>
    );
  }

  const renderSessionItem = (sess: SessionSummary, ws?: WorkspaceEntry, noProject = false) => (
    <SessionRow
      key={sess.id}
      sess={sess}
      active={viewMode === "chat" && activeSessionId === sess.id}
      menuOpen={sessionMenu?.session.id === sess.id}
      isRenaming={renamingSessionId === sess.id}
      bot={sess.botId ? botsById.get(sess.botId) : undefined}
      msg={msg}
      onSelect={() =>
        void openOrResumeSession({
          sessionId: sess.id,
          sessionFile: sess.filePath || undefined,
          workspaceId: ws?.id,
          noProject,
          cwd: ws?.path,
          remoteDeviceId: ws?.remoteDeviceId,
        })
      }
      onOpenMenu={(x, y) => openSessionContextMenu(sess, ws, noProject, x, y)}
      onCommitRename={(nextName) => {
        setRenamingSessionId(null);
        void renameSession(sess.id, nextName, sess.filePath);
      }}
      onCancelRename={() => setRenamingSessionId(null)}
    />
  );

  const renderProjectNode = (ws: WorkspaceEntry) => {
    const isExpanded = expandedIds[ws.id] ?? true;
    const wsSessions = getSessionsForWorkspace(ws);
    const isSelected = !noProjectMode && activeWorkspaceId === ws.id && viewMode === "chat";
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
          {renamingWorkspaceId === ws.id ? (
            <input
              autoFocus
              value={wsNameDraft}
              onChange={(e) => setWsNameDraft(e.target.value)}
              onBlur={() => {
                setRenamingWorkspaceId(null);
                if (wsNameDraft.trim()) void renameWorkspace(ws.id, wsNameDraft.trim());
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setRenamingWorkspaceId(null);
                  if (wsNameDraft.trim()) void renameWorkspace(ws.id, wsNameDraft.trim());
                } else if (e.key === "Escape") {
                  setRenamingWorkspaceId(null);
                }
              }}
              className="pic-input-shell h-7 flex-1 rounded-[8px] px-2 text-[12.5px]"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--focus-rim)",
                color: "var(--text-primary)",
              }}
            />
          ) : (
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
          )}

          {/* Hover reveal inline project actions */}
          {renamingWorkspaceId !== ws.id && (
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
          )}
        </div>

        {isExpanded && (
          <div className="ml-4 mt-0.5 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "1px solid var(--divider)" }}>
            {wsSessions.length === 0 ? (
              <div className="px-2 py-1 text-[11px]" style={{ color: "var(--text-caption)" }}>
                {msg.sidebar.noSessions}
              </div>
            ) : (
              wsSessions.slice(0, 14).map((sess) => renderSessionItem(sess, ws, false))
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

        {schedulerEnabled && (
          <button
            type="button"
            onClick={openScheduled}
            className="pic-pressable flex h-8 items-center justify-between rounded-[12px] px-3 text-[12.5px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
            style={{
              background: viewMode === "scheduled" ? "var(--accent-tint)" : undefined,
              color: viewMode === "scheduled" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <span className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" />
              <span>{msg.sidebar.scheduledTasks}</span>
            </span>
            {activeTaskCount > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                style={{
                  background: viewMode === "scheduled" ? "var(--bg-overlay)" : "var(--bg-surface-2)",
                  color: viewMode === "scheduled" ? "var(--accent)" : "var(--text-tertiary)",
                }}
              >
                {activeTaskCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Scrollable Bots, Quick Chats & Projects */}
      <div className="pic-scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-1">
        {botsEnabled && (
          <div className="mb-2.5">
            <div className="flex items-center justify-between px-2 py-1">
              <button
                type="button"
                onClick={() => openBots()}
                className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold tracking-wide"
                style={{ color: viewMode === "bots" ? "var(--accent)" : "var(--text-tertiary)" }}
              >
                <span>{msg.sidebar.botsSection}</span>
              </button>
              <button
                type="button"
                title={msg.sidebar.newBot}
                onClick={() => openBots()}
                className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 px-0.5">
              {bots.map((bot: BotProfile) => {
                const isBotChatActive =
                  viewMode === "chat" &&
                  Boolean(activeSessionId) &&
                  (activeSessionId === bot.mainSessionId ||
                    bot.sessionIds.includes(activeSessionId!) ||
                    sessions.find((s) => s.id === activeSessionId)?.botId === bot.id);
                const isBotConfigActive = viewMode === "bots" && activeBotId === bot.id;
                const isBotRunning = sessions.some(
                  (s) =>
                    s.isRunning &&
                    (s.botId === bot.id ||
                      s.id === bot.mainSessionId ||
                      bot.sessionIds.includes(s.id)),
                );
                const boundWsName = bot.workspaceId
                  ? activeWorkspaces.find((w) => w.id === bot.workspaceId)?.name
                  : undefined;
                const botTooltip = `${bot.name} · ${boundWsName || msg.bots.noWorkspace}${
                  bot.delegationNote ? ` — ${bot.delegationNote}` : ""
                }`;
                return (
                  <div
                    key={bot.id}
                    className="group/bot relative rounded-[10px] transition-colors hover:bg-[var(--hover-bg)]"
                    style={{
                      background: isBotChatActive || isBotConfigActive ? "var(--bg-surface-1)" : "var(--bg-surface-2)",
                      border:
                        isBotChatActive || isBotConfigActive
                          ? "1px solid var(--border-2)"
                          : "0.5px solid var(--border-1)",
                    }}
                  >
                    <button
                      type="button"
                      title={botTooltip}
                      onClick={() => void openBotChat(bot.id, false)}
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left"
                    >
                      <BotPortrait
                        portrait={bot.portrait}
                        color={bot.color}
                        size={24}
                        active={isBotChatActive || isBotRunning}
                      />
                      <span
                        className="min-w-0 flex-1 truncate text-[12px] font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {bot.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      title={msg.sidebar.botSettings}
                      onClick={(e) => {
                        e.stopPropagation();
                        openBots(bot.id);
                      }}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-[var(--bg-overlay)] group-hover/bot:opacity-100"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      <Settings className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(scratchpadSessions.length > 0 || noProjectMode) && (
          <div className="mb-2.5">
            <div className="flex items-center justify-between px-1.5 py-1">
              <button
                type="button"
                title={
                  prefs.scratchpadCollapsed
                    ? msg.sidebar.expandQuickChat
                    : msg.sidebar.collapseQuickChat
                }
                aria-expanded={!prefs.scratchpadCollapsed}
                onClick={() => updatePrefs({ scratchpadCollapsed: !prefs.scratchpadCollapsed })}
                className="flex min-w-0 flex-1 items-center gap-1 rounded-lg px-1 py-0.5 text-[11px] font-semibold tracking-wide transition-colors hover:bg-[var(--hover-bg)]"
                style={{ color: noProjectMode ? "var(--accent)" : "var(--text-tertiary)" }}
              >
                {prefs.scratchpadCollapsed ? (
                  <ChevronRight className="h-3 w-3 shrink-0" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0" />
                )}
                <MessageSquare className="h-3 w-3 shrink-0" />
                <span className="truncate">{msg.sidebar.scratchpad}</span>
                {scratchpadSessions.length > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0 text-[10px] font-medium tabular-nums"
                    style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
                  >
                    {scratchpadSessions.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                title={msg.sidebar.newScratchpadSession}
                onClick={() => {
                  updatePrefs({ scratchpadCollapsed: false });
                  void createNewSession(null);
                }}
                className="pic-pressable flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {!prefs.scratchpadCollapsed && (
              <div className="ml-2 mt-0.5 flex flex-col gap-0.5 pl-2" style={{ borderLeft: "1px solid var(--divider)" }}>
                {scratchpadSessions.slice(0, 10).map((sess) => renderSessionItem(sess, undefined, true))}
              </div>
            )}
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

        <div className="flex items-center justify-between gap-1 px-2 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.projects}
            </span>
            {activeWorkspaces.length > 0 && (
              <span
                className="rounded-full px-1.5 py-0 text-[10px] font-medium tabular-nums"
                style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
              >
                {prefs.projectFilter === "all"
                  ? activeWorkspaces.length
                  : `${sortedWorkspaces.length}/${activeWorkspaces.length}`}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              disabled={sortedWorkspaces.length === 0}
              title={
                hasAnyExpanded
                  ? msg.sidebar.collapseAllProjects
                  : msg.sidebar.expandAllProjects
              }
              onClick={handleToggleExpandAll}
              className="pic-pressable flex h-6 w-6 items-center justify-center rounded-lg transition-colors hover:bg-[var(--hover-bg)] disabled:opacity-40"
              style={{ color: "var(--text-secondary)" }}
            >
              {hasAnyExpanded ? (
                <ListChevronsDownUp className="h-3.5 w-3.5" />
              ) : (
                <ListChevronsUpDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              ref={projectsViewBtnRef}
              type="button"
              title={msg.sidebar.projectViewOptions}
              aria-expanded={Boolean(projectsViewMenu)}
              onClick={(e) => {
                e.stopPropagation();
                if (projectsViewMenu) {
                  setProjectsViewMenu(null);
                  return;
                }
                setProjectMenu(null);
                setSessionMenu(null);
                const rect = e.currentTarget.getBoundingClientRect();
                const menuWidth = 224;
                const menuHeight = 360;
                const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 12);
                const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - menuHeight));
                setProjectsViewMenu({ top, left });
              }}
              className="pic-pressable relative flex h-6 w-6 items-center justify-center rounded-lg transition-colors hover:bg-[var(--hover-bg)]"
              style={{
                color: hasCustomProjectView || projectsViewMenu ? "var(--accent)" : "var(--text-secondary)",
                background: projectsViewMenu ? "var(--hover-bg)" : undefined,
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {hasCustomProjectView && (
                <span
                  className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full"
                  style={{ background: "var(--accent)" }}
                />
              )}
            </button>

            <button
              type="button"
              title={msg.sidebar.addProject}
              onClick={() => setAddProjectModalOpen(true)}
              className="pic-pressable flex h-6 w-6 items-center justify-center rounded-lg transition-colors hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {prefs.projectFilter !== "all" && (
          <div className="mb-1.5 flex items-center justify-between gap-2 px-2">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
              style={{ background: "var(--accent-tint)", color: "var(--accent)" }}
            >
              <span>
                {prefs.projectFilter === "local"
                  ? msg.sidebar.filterLocal
                  : prefs.projectFilter === "remote"
                    ? msg.sidebar.filterRemote
                    : msg.sidebar.filterActive}
              </span>
              <button
                type="button"
                title={msg.sidebar.clearFilter}
                onClick={() => updatePrefs({ projectFilter: "all" })}
                className="rounded-full p-0.5 hover:bg-[var(--bg-overlay)]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          </div>
        )}

        {activeWorkspaces.length === 0 ? (
          <button
            type="button"
            onClick={() => setAddProjectModalOpen(true)}
            className="mx-1 mt-1 rounded-2xl p-3.5 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
            style={{ border: "1px dashed var(--border-2)", color: "var(--text-secondary)" }}
          >
            {msg.sidebar.noProjects}
          </button>
        ) : sortedWorkspaces.length === 0 ? (
          <div
            className="mx-1 mt-1 flex flex-col items-center gap-2 rounded-2xl p-3.5 text-center text-[11.5px]"
            style={{ border: "1px dashed var(--border-2)", color: "var(--text-tertiary)" }}
          >
            <span>{msg.sidebar.noMatchingProjects}</span>
            <button
              type="button"
              onClick={() => updatePrefs({ projectFilter: "all" })}
              className="macos-pill-btn px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--hover-bg)]"
              style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
            >
              {msg.sidebar.clearFilter}
            </button>
          </div>
        ) : prefs.projectGroup === "none" ? (
          unpinnedProjects.map(renderProjectNode)
        ) : (
          <div className="space-y-1.5">
            {projectGroups.map((bucket) => {
              const isGroupCollapsed = collapsedGroups[bucket.id] ?? false;
              const GroupIcon = GROUP_ICONS[bucket.kind];
              return (
                <div key={bucket.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(bucket.id)}
                    className="flex h-6.5 w-full items-center gap-1.5 rounded-lg px-2 text-left text-[11px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {isGroupCollapsed ? (
                      <ChevronRight className="h-3 w-3 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3 w-3 shrink-0" />
                    )}
                    <GroupIcon className="h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">
                      {msg.sidebar.groupNames[bucket.kind]}
                    </span>
                    <span
                      className="rounded-full px-1.5 py-0 text-[10px] tabular-nums"
                      style={{ background: "var(--bg-surface-2)" }}
                    >
                      {bucket.workspaces.length}
                    </span>
                  </button>
                  {!isGroupCollapsed && (
                    <div className="mt-0.5 pl-1">{bucket.workspaces.map(renderProjectNode)}</div>
                  )}
                </div>
              );
            })}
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
            className="relative flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <Settings className="h-3.5 w-3.5" />
            {hasAnyUpdate && (
              <span
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--accent)" }}
              />
            )}
          </button>
        </div>
      </div>

      {/* Portal Sort, Group & Filter Menu for Projects (ZCode & Paseo style) */}
      {projectsViewMenu &&
        createPortal(
          <div
            ref={projectsViewMenuRef}
            className="macos-glass pic-popover-enter fixed z-50 w-56 rounded-2xl p-1.5 text-[12px]"
            style={{
              top: projectsViewMenu.top,
              left: projectsViewMenu.left,
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.sortLabel}
            </div>
            {(
              [
                { value: "recent", label: msg.sidebar.sortRecent, icon: Clock },
                { value: "name", label: msg.sidebar.sortName, icon: ArrowUpDown },
                { value: "sessions", label: msg.sidebar.sortSessions, icon: MessageSquare },
              ] as ReadonlyArray<{ value: ProjectSortMode; label: string; icon: typeof Clock }>
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = prefs.projectSort === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    updatePrefs({ projectSort: opt.value });
                    setProjectsViewMenu(null);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--accent-tint)" : undefined,
                    color: selected ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}

            <div className="my-1.5" style={{ borderTop: "0.5px solid var(--divider)" }} />

            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.groupLabel}
            </div>
            {(
              [
                { value: "none", label: msg.sidebar.groupNone, icon: Folder },
                { value: "host", label: msg.sidebar.groupHost, icon: Server },
                { value: "activity", label: msg.sidebar.groupActivity, icon: Activity },
              ] as ReadonlyArray<{ value: ProjectGroupMode; label: string; icon: typeof Folder }>
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = prefs.projectGroup === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    updatePrefs({ projectGroup: opt.value });
                    setProjectsViewMenu(null);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--accent-tint)" : undefined,
                    color: selected ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}

            <div className="my-1.5" style={{ borderTop: "0.5px solid var(--divider)" }} />

            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.filterLabel}
            </div>
            {(
              [
                { value: "all", label: msg.sidebar.filterAll, icon: Layers },
                { value: "local", label: msg.sidebar.filterLocal, icon: Monitor },
                { value: "remote", label: msg.sidebar.filterRemote, icon: Globe },
                { value: "active", label: msg.sidebar.filterActive, icon: MessageSquare },
              ] as ReadonlyArray<{ value: ProjectFilterMode; label: string; icon: typeof Layers }>
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = prefs.projectFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    updatePrefs({ projectFilter: opt.value });
                    setProjectsViewMenu(null);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--accent-tint)" : undefined,
                    color: selected ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}

            {hasCustomProjectView && (
              <>
                <div className="my-1.5" style={{ borderTop: "0.5px solid var(--divider)" }} />
                <button
                  type="button"
                  onClick={() => {
                    updatePrefs({
                      projectSort: "recent",
                      projectGroup: "none",
                      projectFilter: "all",
                    });
                    setProjectsViewMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{msg.sidebar.resetView}</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}

      {/* Portal Overflow / Context Menu for Chats (ZCode style) */}
      {sessionMenu &&
        createPortal(
          <div
            ref={sessionMenuRef}
            className="macos-glass pic-popover-enter fixed z-50 w-52 rounded-2xl p-1.5 text-[12px]"
            style={{
              top: sessionMenu.top,
              left: sessionMenu.left,
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                const sid = sessionMenu.session.id;
                setSessionMenu(null);
                setRenamingSessionId(sid);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{msg.sidebar.renameSession}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const sess = sessionMenu.session;
                setSessionMenu(null);
                void pinSession(sess.id, !sess.pinned);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              {sessionMenu.session.pinned ? (
                <PinOff className="h-3.5 w-3.5" style={{ color: "var(--pi-gold-ink)" }} />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
              <span>
                {sessionMenu.session.pinned ? msg.sidebar.unpinSession : msg.sidebar.pinSession}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const { session, workspace, noProject } = sessionMenu;
                setSessionMenu(null);
                void cloneSession(session.id, {
                  sessionFile: session.filePath || undefined,
                  workspaceId: workspace?.id,
                  noProject,
                });
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{msg.sidebar.cloneSession}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const { session, workspace, noProject } = sessionMenu;
                setSessionMenu(null);
                void openOrResumeSession({
                  sessionId: session.id,
                  sessionFile: session.filePath || undefined,
                  workspaceId: workspace?.id,
                  noProject,
                  cwd: workspace?.path,
                  remoteDeviceId: workspace?.remoteDeviceId,
                }).then(() => {
                  window.dispatchEvent(new CustomEvent("pic:open-branches"));
                });
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>{msg.sidebar.viewBranches}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const sess = sessionMenu.session;
                setSessionMenu(null);
                void exportSession(sess.id, sess.filePath || undefined);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{msg.sidebar.exportSession}</span>
            </button>

            <div className="my-1" style={{ borderTop: "0.5px solid var(--divider)" }} />

            <button
              type="button"
              onClick={() => {
                const sess = sessionMenu.session;
                setSessionMenu(null);
                void archiveSession(sess.id, true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{msg.sidebar.archiveSession}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const sess = sessionMenu.session;
                if (confirmDeleteSessId !== sess.id) {
                  setConfirmDeleteSessId(sess.id);
                  return;
                }
                setConfirmDeleteSessId(null);
                setSessionMenu(null);
                void deleteSession(sess.id, sess.filePath || undefined);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{
                background:
                  confirmDeleteSessId === sessionMenu.session.id
                    ? "rgba(217, 83, 79, 0.14)"
                    : undefined,
                color: "var(--status-error)",
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {confirmDeleteSessId === sessionMenu.session.id
                  ? msg.sidebar.confirmDeleteSession
                  : msg.sidebar.deleteSession}
              </span>
            </button>
          </div>,
          document.body,
        )}

      {/* Portal Overflow / Context Menu for Projects */}
      {projectMenu &&
        createPortal(
          <div
            ref={projectMenuRef}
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

            {botsEnabled && bots.length > 0 && (
              <div className="my-1 pt-1" style={{ borderTop: "0.5px solid var(--divider)" }}>
                <div
                  className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {msg.sidebar.chatWithBot}
                </div>
                {bots.slice(0, 3).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      const ws = projectMenu.workspace;
                      setProjectMenu(null);
                      void openBotChat(b.id, true, ws.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <BotPortrait portrait={b.portrait} color={b.color} size={16} />
                    <span className="truncate">{b.name}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const ws = projectMenu.workspace;
                setProjectMenu(null);
                setWsNameDraft(ws.name);
                setRenamingWorkspaceId(ws.id);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-primary)" }}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{msg.sidebar.renameProject}</span>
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
