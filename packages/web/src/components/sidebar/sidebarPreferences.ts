import type { SessionSummary, WorkspaceEntry } from "@pic/protocol";

export type ProjectSortMode = "recent" | "name" | "sessions";
export type ProjectGroupMode = "none" | "host" | "activity";
export type ProjectFilterMode = "all" | "local" | "remote" | "active";

export interface SidebarPreferences {
  projectSort: ProjectSortMode;
  projectGroup: ProjectGroupMode;
  projectFilter: ProjectFilterMode;
  scratchpadCollapsed: boolean;
}

export type WorkspaceGroupKind =
  | "local"
  | "wsl"
  | "ssh"
  | "docker"
  | "running"
  | "recent"
  | "idle";

export interface WorkspaceGroupBucket {
  id: string;
  kind: WorkspaceGroupKind;
  workspaces: WorkspaceEntry[];
}

export const DEFAULT_SIDEBAR_PREFERENCES: SidebarPreferences = {
  projectSort: "recent",
  projectGroup: "none",
  projectFilter: "all",
  scratchpadCollapsed: false,
};

const STORAGE_KEYS = {
  sort: "pic.sidebar.projectSort",
  group: "pic.sidebar.projectGroup",
  filter: "pic.sidebar.projectFilter",
  scratchpadCollapsed: "pic.sidebar.scratchpadCollapsed",
  expandedIds: "pic.sidebar.expandedProjectIds",
  collapsedGroups: "pic.sidebar.collapsedGroupIds",
} as const;

const VALID_SORTS = new Set<ProjectSortMode>(["recent", "name", "sessions"]);
const VALID_GROUPS = new Set<ProjectGroupMode>(["none", "host", "activity"]);
const VALID_FILTERS = new Set<ProjectFilterMode>(["all", "local", "remote", "active"]);
const RECENT_ACTIVITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function readStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function readBooleanRecord(key: string): Record<string, boolean> {
  const raw = readStorageItem(key);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "boolean") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeBooleanRecord(key: string, map: Record<string, boolean>): void {
  writeStorageItem(key, JSON.stringify(map));
}

export function readSidebarPreferences(): SidebarPreferences {
  const sortRaw = readStorageItem(STORAGE_KEYS.sort) as ProjectSortMode | null;
  const groupRaw = readStorageItem(STORAGE_KEYS.group) as ProjectGroupMode | null;
  const filterRaw = readStorageItem(STORAGE_KEYS.filter) as ProjectFilterMode | null;
  const scratchRaw = readStorageItem(STORAGE_KEYS.scratchpadCollapsed);

  return {
    projectSort: sortRaw && VALID_SORTS.has(sortRaw) ? sortRaw : DEFAULT_SIDEBAR_PREFERENCES.projectSort,
    projectGroup: groupRaw && VALID_GROUPS.has(groupRaw) ? groupRaw : DEFAULT_SIDEBAR_PREFERENCES.projectGroup,
    projectFilter: filterRaw && VALID_FILTERS.has(filterRaw) ? filterRaw : DEFAULT_SIDEBAR_PREFERENCES.projectFilter,
    scratchpadCollapsed: scratchRaw === "true",
  };
}

export function writeSidebarPreferences(prefs: SidebarPreferences): void {
  writeStorageItem(STORAGE_KEYS.sort, prefs.projectSort);
  writeStorageItem(STORAGE_KEYS.group, prefs.projectGroup);
  writeStorageItem(STORAGE_KEYS.filter, prefs.projectFilter);
  writeStorageItem(STORAGE_KEYS.scratchpadCollapsed, String(prefs.scratchpadCollapsed));
}

export function readExpandedProjectIds(): Record<string, boolean> {
  return readBooleanRecord(STORAGE_KEYS.expandedIds);
}

export function writeExpandedProjectIds(map: Record<string, boolean>): void {
  writeBooleanRecord(STORAGE_KEYS.expandedIds, map);
}

export function readCollapsedGroupIds(): Record<string, boolean> {
  return readBooleanRecord(STORAGE_KEYS.collapsedGroups);
}

export function writeCollapsedGroupIds(map: Record<string, boolean>): void {
  writeBooleanRecord(STORAGE_KEYS.collapsedGroups, map);
}

export function getWorkspaceSessionsMap(
  workspaces: readonly WorkspaceEntry[],
  sessions: readonly SessionSummary[],
): Map<string, SessionSummary[]> {
  const map = new Map<string, SessionSummary[]>();
  const pathLookup = new Map<string, string>();
  for (const ws of workspaces) {
    map.set(ws.id, []);
    const normWs = ws.path.replace(/\\/g, "/").toLowerCase();
    if (normWs) pathLookup.set(normWs, ws.id);
  }

  for (const sess of sessions) {
    if (sess.archived || sess.botId) continue;
    if (sess.workspaceId && map.has(sess.workspaceId)) {
      map.get(sess.workspaceId)!.push(sess);
      continue;
    }
    const normCwd = (sess.cwd || "").replace(/\\/g, "/").toLowerCase();
    if (!normCwd) continue;
    const matchedWsId = pathLookup.get(normCwd);
    if (matchedWsId) {
      map.get(matchedWsId)!.push(sess);
    }
  }

  return map;
}

export function getWorkspaceLatestActivityTs(
  ws: WorkspaceEntry,
  wsSessions: readonly SessionSummary[] = [],
): number {
  let latest = Date.parse(ws.lastOpenedAt) || 0;
  for (const sess of wsSessions) {
    const ts = Date.parse(sess.updatedAt) || 0;
    if (ts > latest) latest = ts;
  }
  return latest;
}

export function filterWorkspaces(
  workspaces: readonly WorkspaceEntry[],
  filter: ProjectFilterMode,
  sessionsByWs: ReadonlyMap<string, SessionSummary[]>,
): WorkspaceEntry[] {
  if (filter === "all") return [...workspaces];
  if (filter === "local") return workspaces.filter((w) => w.hostKind === "local");
  if (filter === "remote") return workspaces.filter((w) => w.hostKind !== "local");
  return workspaces.filter((w) => (sessionsByWs.get(w.id)?.length ?? 0) > 0);
}

export function sortWorkspaces(
  workspaces: readonly WorkspaceEntry[],
  sort: ProjectSortMode,
  sessionsByWs: ReadonlyMap<string, SessionSummary[]>,
): WorkspaceEntry[] {
  if (sort === "name") {
    return workspaces.toSorted((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }
  if (sort === "sessions") {
    return workspaces.toSorted((a, b) => {
      const countDiff = (sessionsByWs.get(b.id)?.length ?? 0) - (sessionsByWs.get(a.id)?.length ?? 0);
      if (countDiff !== 0) return countDiff;
      return (
        getWorkspaceLatestActivityTs(b, sessionsByWs.get(b.id)) -
        getWorkspaceLatestActivityTs(a, sessionsByWs.get(a.id))
      );
    });
  }
  return workspaces.toSorted((a, b) => {
    const diff =
      getWorkspaceLatestActivityTs(b, sessionsByWs.get(b.id)) -
      getWorkspaceLatestActivityTs(a, sessionsByWs.get(a.id));
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

export function groupWorkspaces(
  workspaces: readonly WorkspaceEntry[],
  groupMode: ProjectGroupMode,
  sessionsByWs: ReadonlyMap<string, SessionSummary[]>,
  nowMs = Date.now(),
): WorkspaceGroupBucket[] {
  if (groupMode === "none") return [];

  if (groupMode === "host") {
    const order: Array<"local" | "wsl" | "ssh" | "docker"> = ["local", "wsl", "ssh", "docker"];
    const buckets: Record<"local" | "wsl" | "ssh" | "docker", WorkspaceEntry[]> = {
      local: [],
      wsl: [],
      ssh: [],
      docker: [],
    };
    for (const ws of workspaces) {
      buckets[ws.hostKind].push(ws);
    }
    return order
      .filter((kind) => buckets[kind].length > 0)
      .map((kind) => ({ id: `host:${kind}`, kind, workspaces: buckets[kind] }));
  }

  const running: WorkspaceEntry[] = [];
  const recent: WorkspaceEntry[] = [];
  const idle: WorkspaceEntry[] = [];

  for (const ws of workspaces) {
    const wsSessions = sessionsByWs.get(ws.id) ?? [];
    if (wsSessions.some((s) => s.isRunning)) {
      running.push(ws);
      continue;
    }
    let latestSessionTs = 0;
    for (const s of wsSessions) {
      const ts = Date.parse(s.updatedAt) || 0;
      if (ts > latestSessionTs) latestSessionTs = ts;
    }
    if (wsSessions.length > 0 && nowMs - latestSessionTs <= RECENT_ACTIVITY_WINDOW_MS) {
      recent.push(ws);
    } else {
      idle.push(ws);
    }
  }

  const out: WorkspaceGroupBucket[] = [];
  if (running.length > 0) out.push({ id: "activity:running", kind: "running", workspaces: running });
  if (recent.length > 0) out.push({ id: "activity:recent", kind: "recent", workspaces: recent });
  if (idle.length > 0) out.push({ id: "activity:idle", kind: "idle", workspaces: idle });
  return out;
}
