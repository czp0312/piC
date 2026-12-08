import { useMemo } from "react";
import type { WorkspaceEntry } from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";

export const GLOBAL_SCOPE_KEY = "user";
export const PROJECT_SCOPE_PREFIX = "project:";

export interface ResolvedSettingsScope {
  scopeKey: string;
  scope: "user" | "project";
  selectedProject: WorkspaceEntry | null;
  projectDir: string | undefined;
  localProjects: WorkspaceEntry[];
}

export function buildProjectScopeKey(workspaceId: string): string {
  return `${PROJECT_SCOPE_PREFIX}${workspaceId}`;
}

export function parseProjectScopeKey(key: string): string | null {
  if (!key.startsWith(PROJECT_SCOPE_PREFIX)) return null;
  const id = key.slice(PROJECT_SCOPE_PREFIX.length).trim();
  return id || null;
}

export function getSelectableLocalProjects(workspaces: readonly WorkspaceEntry[]): WorkspaceEntry[] {
  return workspaces.filter((w) => !w.archived && w.hostKind === "local");
}

export function resolveSettingsScope(
  scopeKey: string,
  workspaces: readonly WorkspaceEntry[],
): ResolvedSettingsScope {
  const localProjects = getSelectableLocalProjects(workspaces);
  if (!scopeKey || scopeKey === GLOBAL_SCOPE_KEY) {
    return {
      scopeKey: GLOBAL_SCOPE_KEY,
      scope: "user",
      selectedProject: null,
      projectDir: undefined,
      localProjects,
    };
  }

  const wsId = parseProjectScopeKey(scopeKey);
  const match = wsId ? localProjects.find((w) => w.id === wsId) : undefined;
  if (match) {
    return {
      scopeKey: buildProjectScopeKey(match.id),
      scope: "project",
      selectedProject: match,
      projectDir: match.path,
      localProjects,
    };
  }

  return {
    scopeKey: GLOBAL_SCOPE_KEY,
    scope: "user",
    selectedProject: null,
    projectDir: undefined,
    localProjects,
  };
}

export function getParentFolderName(fullPath: string): string | null {
  const normalized = fullPath.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const parent = parts[parts.length - 2];
  return parent ? parent.replace(/:$/, "") || null : null;
}

export function useSettingsScope() {
  const workspaces = useAppStore((s) => s.workspaces);
  const settingsScopeKey = useAppStore((s) => s.settingsScopeKey);
  const setSettingsScopeKey = useAppStore((s) => s.setSettingsScopeKey);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);

  return useMemo(() => {
    const resolved = resolveSettingsScope(settingsScopeKey, workspaces);
    return {
      ...resolved,
      activeWorkspaceId,
      setScopeKey: setSettingsScopeKey,
    };
  }, [settingsScopeKey, workspaces, activeWorkspaceId, setSettingsScopeKey]);
}
