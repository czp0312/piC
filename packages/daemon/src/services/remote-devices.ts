import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  DirectoryEntry,
  RemoteConnectionStatus,
  RemoteDeviceProfile,
  RemoteDeviceRuntimeStatus,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import type { PiRpcSpawnSpec } from "../pi/jsonl-rpc.js";

const execFileAsync = promisify(execFile);

export interface DiscoveredWslDistro {
  name: string;
  state: string;
  version: string;
  isDefault: boolean;
}

export interface DiscoveredSshHost {
  alias: string;
  hostName: string;
  user?: string;
  port?: number;
  identityFile?: string;
}

export interface DiscoveredDockerContainer {
  id: string;
  name: string;
  image: string;
  status: string;
}

export function quotePosixShellArg(arg: string): string {
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export function decodePossiblyUtf16Buffer(buf: Buffer): string {
  // Windows wsl.exe prints UTF-16LE output containing NUL bytes
  const hasNull = buf.includes(0x00);
  const raw = hasNull ? buf.toString("utf16le") : buf.toString("utf8");
  return raw.replace(/^\uFEFF/, "").split("\0").join("");
}

export function parseWslListOutput(text: string): DiscoveredWslDistro[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const results: DiscoveredWslDistro[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (i === 0 && /NAME/i.test(line) && /STATE/i.test(line)) continue;
    const isDefault = line.trimStart().startsWith("*");
    const cleaned = line.replace(/^\s*\*?\s*/, "");
    const parts = cleaned.split(/\s{2,}/).filter(Boolean);
    if (parts.length >= 2) {
      results.push({
        name: parts[0]!.trim(),
        state: parts[1]?.trim() ?? "Unknown",
        version: parts[2]?.trim() ?? "2",
        isDefault,
      });
    }
  }
  return results;
}

export function parseSshConfigText(raw: string): DiscoveredSshHost[] {
  const hosts: DiscoveredSshHost[] = [];
  let current: Partial<DiscoveredSshHost> | null = null;

  const flush = () => {
    if (current?.alias && !current.alias.includes("*")) {
      hosts.push({
        alias: current.alias,
        hostName: current.hostName || current.alias,
        user: current.user,
        port: current.port,
        identityFile: current.identityFile,
      });
    }
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const match = line.match(/^(\S+)\s+(.+)$/);
    if (!match) continue;
    const key = match[1]!.toLowerCase();
    const val = match[2]!.trim().replace(/^"|"$/g, "");

    if (key === "host") {
      flush();
      const firstAlias = val.split(/\s+/)[0] ?? "";
      current = { alias: firstAlias };
    } else if (current) {
      if (key === "hostname") current.hostName = val;
      else if (key === "user") current.user = val;
      else if (key === "port") {
        const p = Number(val);
        if (Number.isInteger(p) && p > 0) current.port = p;
      } else if (key === "identityfile") {
        current.identityFile = val;
      }
    }
  }
  flush();
  return hosts;
}

export function getDeviceDisplayLabel(device: RemoteDeviceProfile): string {
  switch (device.kind) {
    case "wsl":
      return device.distro;
    case "ssh":
      return device.username ? `${device.username}@${device.host}` : device.host;
    case "docker":
      return device.containerOrImage;
  }
}

export function buildRemoteShellExecArgs(
  device: RemoteDeviceProfile,
  remoteCommand: string,
): { command: string; args: string[] } {
  if (device.kind === "wsl") {
    return {
      command: "wsl.exe",
      args: ["-d", device.distro, "--cd", "~", "--", "sh", "-lc", remoteCommand],
    };
  }
  if (device.kind === "ssh") {
    const target = device.username ? `${device.username}@${device.host}` : device.host;
    const args: string[] = [
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=8",
    ];
    if (device.port && device.port !== 22) {
      args.push("-p", String(device.port));
    }
    if (device.identityFile) {
      args.push("-i", device.identityFile);
    }
    args.push(target, remoteCommand);
    return { command: "ssh", args };
  }
  return {
    command: "docker",
    args: ["exec", device.containerOrImage, "sh", "-lc", remoteCommand],
  };
}

export function buildRemotePiSpawnSpec(
  device: RemoteDeviceProfile,
  cwd: string,
  piArgs: string[],
): PiRpcSpawnSpec {
  const piBin = device.remotePiPath || "pi";
  const quotedArgs = piArgs.map(quotePosixShellArg).join(" ");
  const trimmedCwd = cwd.trim();
  const cdCmd =
    !trimmedCwd || trimmedCwd === "~"
      ? "cd"
      : trimmedCwd.startsWith("~/")
        ? `cd && cd ${quotePosixShellArg(trimmedCwd.slice(2))}`
        : `cd ${quotePosixShellArg(trimmedCwd)}`;
  // Load user login/interactive PATH hints (nvm/npm-global) before launching pi --mode rpc
  const remoteScript = `export PATH="$HOME/.npm-global/bin:$HOME/.local/bin:/usr/local/bin:$PATH"; [ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true; ${cdCmd} && exec ${quotePosixShellArg(piBin)} ${quotedArgs}`;

  if (device.kind === "wsl") {
    return {
      command: "wsl.exe",
      args: ["-d", device.distro, "--cd", "~", "--", "sh", "-lc", remoteScript],
    };
  }
  if (device.kind === "ssh") {
    const target = device.username ? `${device.username}@${device.host}` : device.host;
    const args: string[] = ["-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10"];
    if (device.port && device.port !== 22) {
      args.push("-p", String(device.port));
    }
    if (device.identityFile) {
      args.push("-i", device.identityFile);
    }
    args.push(target, remoteScript);
    return { command: "ssh", args };
  }
  return {
    command: "docker",
    args: ["exec", "-i", device.containerOrImage, "sh", "-lc", remoteScript],
  };
}

export class RemoteDevicesService {
  private statusMap = new Map<string, RemoteDeviceRuntimeStatus>();
  private listeners = new Set<(status: RemoteDeviceRuntimeStatus) => void>();

  constructor(private readonly store: ConfigStore) {}

  onStatusChanged(listener: (status: RemoteDeviceRuntimeStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  listDevices(): Array<RemoteDeviceProfile & { runtime: RemoteDeviceRuntimeStatus }> {
    return this.store.getRemoteDevices().map((dev) => ({
      ...dev,
      runtime: this.statusMap.get(dev.id) ?? {
        deviceId: dev.id,
        status: "offline",
        checkedAt: "",
      },
    }));
  }

  getDevice(deviceId: string): RemoteDeviceProfile | undefined {
    return this.store.getRemoteDevices().find((d) => d.id === deviceId);
  }

  upsertDevice(profile: RemoteDeviceProfile): RemoteDeviceProfile[] {
    const list = this.store.getRemoteDevices();
    const idx = list.findIndex((d) => d.id === profile.id);
    if (idx >= 0) list[idx] = profile;
    else list.push(profile);
    return this.store.saveRemoteDevices(list);
  }

  removeDevice(deviceId: string): RemoteDeviceProfile[] {
    this.statusMap.delete(deviceId);
    const next = this.store.getRemoteDevices().filter((d) => d.id !== deviceId);
    return this.store.saveRemoteDevices(next);
  }

  async discoverWsl(): Promise<DiscoveredWslDistro[]> {
    if (process.platform !== "win32") return [];
    try {
      const { stdout } = await execFileAsync("wsl.exe", ["--list", "-v"], {
        encoding: "buffer",
        timeout: 4000,
        windowsHide: true,
      });
      return parseWslListOutput(decodePossiblyUtf16Buffer(stdout));
    } catch {
      return [];
    }
  }

  discoverSshHosts(): DiscoveredSshHost[] {
    const sshCfg = path.join(os.homedir(), ".ssh", "config");
    if (!fs.existsSync(sshCfg)) return [];
    try {
      return parseSshConfigText(fs.readFileSync(sshCfg, "utf8"));
    } catch {
      return [];
    }
  }

  async discoverDocker(): Promise<{ available: boolean; containers: DiscoveredDockerContainer[] }> {
    try {
      const { stdout } = await execFileAsync(
        "docker",
        ["ps", "--format", "{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}"],
        { timeout: 4000, windowsHide: true },
      );
      const containers = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [id = "", name = "", image = "", status = ""] = line.split("\t");
          return { id, name, image, status };
        });
      return { available: true, containers };
    } catch {
      return { available: false, containers: [] };
    }
  }

  async testConnection(deviceId: string): Promise<RemoteDeviceRuntimeStatus> {
    const device = this.getDevice(deviceId);
    if (!device) {
      throw new Error(`Remote device not found: ${deviceId}`);
    }

    this.setStatus(deviceId, "connecting");
    const piBin = device.remotePiPath || "pi";
    const probeCmd = `export PATH="$HOME/.npm-global/bin:$HOME/.local/bin:/usr/local/bin:$PATH"; [ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true; echo "__OK__"; ${quotePosixShellArg(piBin)} --version 2>&1 || echo "__NO_PI__"`;
    const execSpec = buildRemoteShellExecArgs(device, probeCmd);

    try {
      const { stdout } = await execFileAsync(execSpec.command, execSpec.args, {
        timeout: 12_000,
        windowsHide: true,
      });
      if (!stdout.includes("__OK__")) {
        return this.setStatus(deviceId, "error", undefined, "Connection check failed");
      }
      if (stdout.includes("__NO_PI__")) {
        return this.setStatus(
          deviceId,
          "error",
          undefined,
          `Connected, but '${piBin}' CLI was not found on remote PATH`,
        );
      }
      const verMatch = stdout.replace("__OK__", "").trim().match(/(\d+\.\d+\.\d+\S*)/);
      return this.setStatus(deviceId, "online", verMatch?.[1] ?? "installed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.setStatus(deviceId, "error", undefined, msg);
    }
  }

  disconnectDevice(deviceId: string): RemoteDeviceRuntimeStatus {
    return this.setStatus(deviceId, "offline");
  }

  async execOnDevice(
    deviceId: string,
    remoteCommand: string,
    timeoutMs = 15_000,
  ): Promise<{ stdout: string; stderr: string }> {
    const device = this.getDevice(deviceId);
    if (!device) throw new Error(`Remote device not found: ${deviceId}`);
    const spec = buildRemoteShellExecArgs(device, remoteCommand);
    const res = await execFileAsync(spec.command, spec.args, {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    });
    return { stdout: res.stdout, stderr: res.stderr };
  }

  async listRemoteDirectory(
    deviceId: string,
    dirPath?: string,
  ): Promise<{ currentPath: string; entries: DirectoryEntry[] }> {
    const target = dirPath?.trim() || "~";
    const cdCmd =
      target === "~"
        ? "cd"
        : target.startsWith("~/")
          ? `cd && cd ${quotePosixShellArg(target.slice(2))}`
          : `cd ${quotePosixShellArg(target)}`;

    // Emit resolved pwd on line 1, then entry names per line
    const script = `${cdCmd} && pwd && ls -1ApL | head -n 200`;
    const { stdout } = await this.execOnDevice(deviceId, script);
    const lines = stdout.split(/\r?\n/);
    const currentPath = (lines[0] ?? target).trim();
    const entries: DirectoryEntry[] = [];
    for (let i = 1; i < lines.length; i += 1) {
      const rawName = lines[i]?.trim();
      if (!rawName || rawName === "." || rawName === "..") continue;
      const isDir = rawName.endsWith("/");
      const name = isDir ? rawName.slice(0, -1) : rawName;
      const fullPath = currentPath === "/" ? `/${name}` : `${currentPath}/${name}`;
      entries.push({ name, path: fullPath, isDirectory: isDir });
    }
    entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
    this.setStatus(deviceId, "online");
    return { currentPath, entries };
  }

  async readRemoteFile(deviceId: string, filePath: string): Promise<{ content: string; truncated: boolean }> {
    const script = `head -c 262144 ${quotePosixShellArg(filePath)}`;
    const { stdout } = await this.execOnDevice(deviceId, script);
    return {
      content: stdout,
      truncated: Buffer.byteLength(stdout, "utf8") >= 262144,
    };
  }

  private setStatus(
    deviceId: string,
    status: RemoteConnectionStatus,
    piVersion?: string,
    error?: string,
  ): RemoteDeviceRuntimeStatus {
    const prev = this.statusMap.get(deviceId);
    const next: RemoteDeviceRuntimeStatus = {
      deviceId,
      status,
      piVersion: piVersion ?? (status === "online" ? prev?.piVersion : undefined),
      error,
      checkedAt: new Date().toISOString(),
    };
    this.statusMap.set(deviceId, next);
    for (const fn of this.listeners) fn(next);
    return next;
  }
}
