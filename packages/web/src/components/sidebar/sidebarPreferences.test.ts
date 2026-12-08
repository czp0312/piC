import { describe, expect, it } from "vitest";
import type { SessionSummary, WorkspaceEntry } from "@pic/protocol";
import {
  filterWorkspaces,
  getWorkspaceSessionsMap,
  groupWorkspaces,
  sortWorkspaces,
} from "./sidebarPreferences.js";

function makeWs(overrides: Partial<WorkspaceEntry> & { id: string; name: string }): WorkspaceEntry {
  return {
    path: `/repo/${overrides.name}`,
    hostKind: "local",
    pinned: false,
    archived: false,
    lastOpenedAt: "2026-12-01T00:00:00.000Z",
    trusted: true,
    ...overrides,
  };
}

function makeSess(
  overrides: Partial<SessionSummary> & { id: string; cwd: string },
): SessionSummary {
  return {
    filePath: `/sessions/${overrides.id}.jsonl`,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    messageCount: 2,
    totalTokens: 100,
    cost: 0,
    isRunning: false,
    archived: false,
    pinned: false,
    isScratchpad: false,
    ...overrides,
  };
}

describe("sidebarPreferences helpers", () => {
  const wLocal = makeWs({
    id: "w-local",
    name: "Alpha",
    path: "D:\\Code\\Alpha",
    hostKind: "local",
    lastOpenedAt: "2026-12-02T00:00:00.000Z",
  });
  const wWsl = makeWs({
    id: "w-wsl",
    name: "Beta",
    path: "/home/dev/beta",
    hostKind: "wsl",
    lastOpenedAt: "2026-12-03T00:00:00.000Z",
  });
  const wSsh = makeWs({
    id: "w-ssh",
    name: "Gamma",
    path: "/srv/gamma",
    hostKind: "ssh",
    lastOpenedAt: "2026-11-01T00:00:00.000Z",
  });
  const wIdle = makeWs({
    id: "w-idle",
    name: "Delta",
    path: "D:\\Code\\Delta",
    hostKind: "local",
    lastOpenedAt: "2026-10-01T00:00:00.000Z",
  });

  const workspaces = [wLocal, wWsl, wSsh, wIdle];
  const sessions: SessionSummary[] = [
    makeSess({
      id: "s1",
      cwd: "D:\\Code\\Alpha",
      workspaceId: "w-local",
      updatedAt: "2026-12-08T10:00:00.000Z",
      isRunning: true,
    }),
    makeSess({
      id: "s2",
      cwd: "/home/dev/beta",
      workspaceId: "w-wsl",
      updatedAt: "2026-12-07T08:00:00.000Z",
    }),
    makeSess({
      id: "s3",
      cwd: "/home/dev/beta",
      workspaceId: "w-wsl",
      updatedAt: "2026-12-06T08:00:00.000Z",
    }),
    makeSess({
      id: "s4",
      cwd: "/srv/gamma",
      workspaceId: "w-ssh",
      updatedAt: "2026-11-10T00:00:00.000Z",
    }),
  ];

  const sessionsByWs = getWorkspaceSessionsMap(workspaces, sessions);

  it("includes project-scoped bot sessions while excluding archived sessions", () => {
    const extraSessions: SessionSummary[] = [
      ...sessions,
      makeSess({
        id: "s-bot-alpha",
        cwd: "D:\\Code\\Alpha",
        workspaceId: "w-local",
        botId: "primary",
        updatedAt: "2026-12-08T09:00:00.000Z",
      }),
      makeSess({
        id: "s-archived-alpha",
        cwd: "D:\\Code\\Alpha",
        workspaceId: "w-local",
        archived: true,
        updatedAt: "2026-12-08T09:30:00.000Z",
      }),
    ];
    const map = getWorkspaceSessionsMap(workspaces, extraSessions);
    const alphaIds = (map.get("w-local") ?? []).map((s) => s.id);
    expect(alphaIds).toContain("s1");
    expect(alphaIds).toContain("s-bot-alpha");
    expect(alphaIds).not.toContain("s-archived-alpha");
  });

  it("filters by all, local, remote, and active", () => {
    expect(filterWorkspaces(workspaces, "all", sessionsByWs).map((w) => w.id)).toEqual([
      "w-local",
      "w-wsl",
      "w-ssh",
      "w-idle",
    ]);
    expect(filterWorkspaces(workspaces, "local", sessionsByWs).map((w) => w.id)).toEqual([
      "w-local",
      "w-idle",
    ]);
    expect(filterWorkspaces(workspaces, "remote", sessionsByWs).map((w) => w.id)).toEqual([
      "w-wsl",
      "w-ssh",
    ]);
    expect(filterWorkspaces(workspaces, "active", sessionsByWs).map((w) => w.id)).toEqual([
      "w-local",
      "w-wsl",
      "w-ssh",
    ]);
  });

  it("sorts immutably by recent, name, and sessions", () => {
    const recent = sortWorkspaces(workspaces, "recent", sessionsByWs);
    expect(recent.map((w) => w.id)).toEqual(["w-local", "w-wsl", "w-ssh", "w-idle"]);

    const byName = sortWorkspaces(workspaces, "name", sessionsByWs);
    expect(byName.map((w) => w.name)).toEqual(["Alpha", "Beta", "Delta", "Gamma"]);

    const bySessions = sortWorkspaces(workspaces, "sessions", sessionsByWs);
    expect(bySessions.map((w) => w.id)).toEqual(["w-wsl", "w-local", "w-ssh", "w-idle"]);

    // Original array must remain untouched
    expect(workspaces.map((w) => w.id)).toEqual(["w-local", "w-wsl", "w-ssh", "w-idle"]);
  });

  it("groups by hostKind and activity omitting empty buckets", () => {
    const byHost = groupWorkspaces(workspaces, "host", sessionsByWs);
    expect(byHost.map((b) => [b.kind, b.workspaces.map((w) => w.id)])).toEqual([
      ["local", ["w-local", "w-idle"]],
      ["wsl", ["w-wsl"]],
      ["ssh", ["w-ssh"]],
    ]);

    const nowMs = Date.parse("2026-12-08T12:00:00.000Z");
    const byActivity = groupWorkspaces(workspaces, "activity", sessionsByWs, nowMs);
    expect(byActivity.map((b) => [b.kind, b.workspaces.map((w) => w.id)])).toEqual([
      ["running", ["w-local"]],
      ["recent", ["w-wsl"]],
      ["idle", ["w-ssh", "w-idle"]],
    ]);
  });
});
