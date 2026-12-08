import { describe, expect, it } from "vitest";
import type { WorkspaceEntry } from "@pic/protocol";
import {
  GLOBAL_SCOPE_KEY,
  buildProjectScopeKey,
  getParentFolderName,
  getSelectableLocalProjects,
  parseProjectScopeKey,
  resolveSettingsScope,
} from "./useSettingsScope.js";

function makeWorkspace(overrides: Partial<WorkspaceEntry> & { id: string; name: string }): WorkspaceEntry {
  return {
    path: `/work/${overrides.name}`,
    hostKind: "local",
    pinned: false,
    archived: false,
    lastOpenedAt: "2026-12-01T00:00:00.000Z",
    trusted: true,
    ...overrides,
  };
}

describe("useSettingsScope helpers", () => {
  it("builds and parses project scope keys", () => {
    expect(buildProjectScopeKey("ws-1")).toBe("project:ws-1");
    expect(parseProjectScopeKey("project:ws-1")).toBe("ws-1");
    expect(parseProjectScopeKey("project:  ")).toBeNull();
    expect(parseProjectScopeKey("user")).toBeNull();
  });

  it("filters selectable local projects excluding archived and remote entries", () => {
    const workspaces: WorkspaceEntry[] = [
      makeWorkspace({ id: "l1", name: "alpha", hostKind: "local" }),
      makeWorkspace({ id: "l2", name: "archived-local", hostKind: "local", archived: true }),
      makeWorkspace({ id: "r1", name: "ssh-proj", hostKind: "ssh" }),
      makeWorkspace({ id: "r2", name: "wsl-proj", hostKind: "wsl" }),
      makeWorkspace({ id: "r3", name: "docker-proj", hostKind: "docker" }),
      makeWorkspace({ id: "l3", name: "beta", hostKind: "local" }),
    ];

    const selectable = getSelectableLocalProjects(workspaces);
    expect(selectable.map((w) => w.id)).toEqual(["l1", "l3"]);
  });

  it("resolves global, valid local project, and falls back to global when missing/archived/remote", () => {
    const workspaces: WorkspaceEntry[] = [
      makeWorkspace({ id: "l1", name: "alpha", path: "D:\\Code\\alpha" }),
      makeWorkspace({ id: "l2", name: "archived", archived: true }),
      makeWorkspace({ id: "r1", name: "remote", hostKind: "ssh" }),
    ];

    expect(resolveSettingsScope(GLOBAL_SCOPE_KEY, workspaces)).toMatchObject({
      scopeKey: "user",
      scope: "user",
      selectedProject: null,
      projectDir: undefined,
    });

    expect(resolveSettingsScope(buildProjectScopeKey("l1"), workspaces)).toMatchObject({
      scopeKey: "project:l1",
      scope: "project",
      projectDir: "D:\\Code\\alpha",
    });

    for (const badKey of ["project:unknown", "project:l2", "project:r1", "invalid"]) {
      expect(resolveSettingsScope(badKey, workspaces)).toMatchObject({
        scopeKey: "user",
        scope: "user",
        selectedProject: null,
        projectDir: undefined,
      });
    }
  });

  it("extracts parent folder name across Windows and POSIX paths", () => {
    expect(getParentFolderName("D:\\Code\\Workspace\\piC")).toBe("Workspace");
    expect(getParentFolderName("D:\\Code\\piC\\")).toBe("Code");
    expect(getParentFolderName("D:\\piC")).toBe("D");
    expect(getParentFolderName("/Users/dev/repos/app")).toBe("repos");
    expect(getParentFolderName("/app")).toBeNull();
  });
});
