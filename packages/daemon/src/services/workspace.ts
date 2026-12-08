import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { DirectoryEntry, WorkspaceEntry, WorkspaceHostKind } from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import {
  getDeviceDisplayLabel,
  quotePosixShellArg,
  type RemoteDevicesService,
} from "./remote-devices.js";

const execFileAsync = promisify(execFile);

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".turbo",
  ".vite",
  "__pycache__",
  "target",
]);

export interface GitStatusSummary {
  isRepo: boolean;
  branch: string;
  changes: Array<{ status: string; path: string }>;
  diff: string;
}

export class WorkspaceService {
  constructor(
    private readonly store: ConfigStore,
    private readonly remoteDevices: RemoteDevicesService,
  ) {}

  listWorkspaces(): WorkspaceEntry[] {
    const items = this.store.getWorkspaces();
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.lastOpenedAt.localeCompare(a.lastOpenedAt);
    });
    return items;
  }

  getWorkspace(id: string): WorkspaceEntry | undefined {
    return this.store.getWorkspaces().find((w) => w.id === id);
  }

  addWorkspace(params: {
    path: string;
    name?: string;
    hostKind?: WorkspaceHostKind;
    remoteDeviceId?: string;
    pinned?: boolean;
  }): WorkspaceEntry {
    const hostKind: WorkspaceHostKind = params.hostKind ?? (params.remoteDeviceId ? "ssh" : "local");
    const targetPath =
      hostKind === "local" ? path.resolve(params.path.trim()) : params.path.trim();

    if (hostKind === "local" && !fs.existsSync(targetPath)) {
      throw new Error(`Directory does not exist: ${targetPath}`);
    }

    let deviceLabel: string | undefined;
    let resolvedKind = hostKind;
    if (params.remoteDeviceId) {
      const dev = this.remoteDevices.getDevice(params.remoteDeviceId);
      if (!dev) throw new Error(`Remote device not found: ${params.remoteDeviceId}`);
      deviceLabel = getDeviceDisplayLabel(dev);
      resolvedKind = dev.kind;
    }

    const list = this.store.getWorkspaces();
    const existing = list.find(
      (w) =>
        w.path.toLowerCase() === targetPath.toLowerCase() &&
        (w.remoteDeviceId ?? "") === (params.remoteDeviceId ?? ""),
    );
    if (existing) {
      existing.lastOpenedAt = new Date().toISOString();
      existing.archived = false;
      if (params.name) existing.name = params.name;
      this.store.saveWorkspaces(list);
      return existing;
    }

    const leaf =
      targetPath === "/" || targetPath === "~"
        ? deviceLabel || targetPath
        : path.posix.basename(targetPath.replace(/\\/g, "/")) || targetPath;

    const entry: WorkspaceEntry = {
      id: `wks_${crypto.randomBytes(6).toString("hex")}`,
      name: params.name?.trim() || leaf,
      path: targetPath,
      hostKind: resolvedKind,
      remoteDeviceId: params.remoteDeviceId,
      deviceLabel,
      pinned: Boolean(params.pinned),
      archived: false,
      lastOpenedAt: new Date().toISOString(),
      trusted: true,
    };
    list.push(entry);
    this.store.saveWorkspaces(list);
    return entry;
  }

  updateWorkspace(
    id: string,
    patch: { name?: string; pinned?: boolean; trusted?: boolean; archived?: boolean },
  ): WorkspaceEntry {
    const list = this.store.getWorkspaces();
    const target = list.find((w) => w.id === id);
    if (!target) throw new Error(`Workspace not found: ${id}`);
    if (patch.name !== undefined) target.name = patch.name.trim() || target.name;
    if (patch.pinned !== undefined) target.pinned = patch.pinned;
    if (patch.trusted !== undefined) target.trusted = patch.trusted;
    if (patch.archived !== undefined) target.archived = patch.archived;
    target.lastOpenedAt = new Date().toISOString();
    this.store.saveWorkspaces(list);
    return target;
  }

  removeWorkspace(id: string): WorkspaceEntry[] {
    const next = this.store.getWorkspaces().filter((w) => w.id !== id);
    return this.store.saveWorkspaces(next);
  }

  async browseDirectory(params: {
    remoteDeviceId?: string;
    dirPath?: string;
  }): Promise<{ currentPath: string; entries: DirectoryEntry[] }> {
    if (params.remoteDeviceId) {
      return this.remoteDevices.listRemoteDirectory(params.remoteDeviceId, params.dirPath);
    }

    const target = params.dirPath?.trim()
      ? path.resolve(params.dirPath.trim())
      : os.homedir();
    if (!fs.existsSync(target)) {
      throw new Error(`Directory not found: ${target}`);
    }
    const items = fs.readdirSync(target, { withFileTypes: true });
    const entries: DirectoryEntry[] = [];
    for (const item of items) {
      if (item.name.startsWith(".") && item.name !== ".pi") continue;
      entries.push({
        name: item.name,
        path: path.join(target, item.name),
        isDirectory: item.isDirectory(),
      });
    }
    entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
    return { currentPath: target, entries: entries.slice(0, 250) };
  }

  async listWorkspaceFiles(workspaceId: string, subPath?: string): Promise<DirectoryEntry[]> {
    const ws = this.getWorkspace(workspaceId);
    if (!ws) throw new Error(`Workspace not found: ${workspaceId}`);

    if (ws.remoteDeviceId) {
      const target = subPath ? `${ws.path.replace(/\/$/, "")}/${subPath}` : ws.path;
      const res = await this.remoteDevices.listRemoteDirectory(ws.remoteDeviceId, target);
      return res.entries;
    }

    const base = subPath ? path.resolve(ws.path, subPath) : ws.path;
    const items = fs.readdirSync(base, { withFileTypes: true });
    const entries: DirectoryEntry[] = [];
    for (const item of items) {
      if (IGNORED_DIRS.has(item.name)) continue;
      const full = path.join(base, item.name);
      entries.push({
        name: item.name,
        path: full,
        isDirectory: item.isDirectory(),
      });
    }
    entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
    return entries.slice(0, 300);
  }

  async readWorkspaceFile(
    workspaceId: string,
    filePath: string,
  ): Promise<{ path: string; content: string; truncated: boolean }> {
    const ws = this.getWorkspace(workspaceId);
    if (!ws) throw new Error(`Workspace not found: ${workspaceId}`);

    if (ws.remoteDeviceId) {
      const target = filePath.startsWith("/") ? filePath : `${ws.path}/${filePath}`;
      const res = await this.remoteDevices.readRemoteFile(ws.remoteDeviceId, target);
      return { path: target, ...res };
    }

    const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(ws.path, filePath);
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) throw new Error(`Not a file: ${resolved}`);
    const maxBytes = 256 * 1024;
    const fd = fs.openSync(resolved, "r");
    try {
      const len = Math.min(stat.size, maxBytes);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, 0);
      return {
        path: resolved,
        content: buf.toString("utf8"),
        truncated: stat.size > maxBytes,
      };
    } finally {
      fs.closeSync(fd);
    }
  }

  async getGitStatus(workspaceId: string): Promise<GitStatusSummary> {
    const ws = this.getWorkspace(workspaceId);
    if (!ws) throw new Error(`Workspace not found: ${workspaceId}`);

    if (ws.remoteDeviceId) {
      try {
        const quotedCwd = quotePosixShellArg(ws.path);
        const script = `cd ${quotedCwd} && git rev-parse --is-inside-work-tree >/dev/null 2>&1 && (git branch --show-current; echo "__STATUS__"; git status --porcelain=v1; echo "__DIFF__"; git diff --no-color | head -c 131072)`;
        const { stdout } = await this.remoteDevices.execOnDevice(ws.remoteDeviceId, script);
        const [branchPart = "", rest = ""] = stdout.split("__STATUS__");
        const [statusPart = "", diffPart = ""] = rest.split("__DIFF__");
        const changes = statusPart
          .split(/\r?\n/)
          .filter((l) => l.length >= 4)
          .map((l) => ({ status: l.slice(0, 2).trim(), path: l.slice(3).trim() }));
        return {
          isRepo: true,
          branch: branchPart.trim() || "HEAD",
          changes,
          diff: diffPart.trim(),
        };
      } catch {
        return { isRepo: false, branch: "", changes: [], diff: "" };
      }
    }

    try {
      const [{ stdout: branchOut }, { stdout: statusOut }, { stdout: diffOut }] = await Promise.all([
        execFileAsync("git", ["branch", "--show-current"], { cwd: ws.path, windowsHide: true, timeout: 4000 }),
        execFileAsync("git", ["status", "--porcelain=v1"], { cwd: ws.path, windowsHide: true, timeout: 4000 }),
        execFileAsync("git", ["diff", "--no-color"], {
          cwd: ws.path,
          windowsHide: true,
          timeout: 6000,
          maxBuffer: 2 * 1024 * 1024,
        }),
      ]);
      const changes = statusOut
        .split(/\r?\n/)
        .filter((l) => l.length >= 4)
        .map((l) => ({ status: l.slice(0, 2).trim(), path: l.slice(3).trim() }));
      return {
        isRepo: true,
        branch: branchOut.trim() || "HEAD",
        changes,
        diff: diffOut.slice(0, 131072),
      };
    } catch {
      return { isRepo: false, branch: "", changes: [], diff: "" };
    }
  }
}
