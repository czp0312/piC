import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import type { RemoteDeviceProfile, WorkspaceEntry } from "@pic/protocol";
import { quotePosixShellArg } from "./remote-devices.js";

export interface TerminalSessionInfo {
  id: string;
  workspaceId?: string;
  title: string;
  cwd: string;
  shell: string;
  createdAt: string;
}

interface ManagedTerminal extends TerminalSessionInfo {
  process: ChildProcessWithoutNullStreams;
}

function pickLocalShell(): { command: string; args: string[]; label: string } {
  if (process.platform === "win32") {
    const pwsh = "C:\\Program Files\\PowerShell\\7\\pwsh.exe";
    if (fs.existsSync(pwsh)) {
      return { command: pwsh, args: ["-NoLogo", "-NoExit"], label: "pwsh" };
    }
    return { command: "powershell.exe", args: ["-NoLogo", "-NoExit"], label: "powershell" };
  }
  const sh = process.env.SHELL || "/bin/bash";
  return { command: sh, args: ["-i"], label: sh };
}

export class TerminalService {
  private terminals = new Map<string, ManagedTerminal>();
  private dataListeners = new Set<(terminalId: string, data: string) => void>();
  private exitListeners = new Set<(terminalId: string, code: number | null) => void>();

  onData(listener: (terminalId: string, data: string) => void): () => void {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onExit(listener: (terminalId: string, code: number | null) => void): () => void {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  listTerminals(): TerminalSessionInfo[] {
    return Array.from(this.terminals.values()).map(({ process: _p, ...info }) => info);
  }

  createTerminal(params: {
    workspace?: WorkspaceEntry;
    remoteDevice?: RemoteDeviceProfile;
    cwd?: string;
    title?: string;
  }): TerminalSessionInfo {
    const id = `term_${crypto.randomBytes(6).toString("hex")}`;
    const cwd = params.cwd || params.workspace?.path || process.cwd();

    let command: string;
    let args: string[];
    let shellLabel: string;
    let spawnCwd: string | undefined = cwd;

    if (params.remoteDevice) {
      const dev = params.remoteDevice;
      spawnCwd = undefined;
      if (dev.kind === "wsl") {
        command = "wsl.exe";
        args = ["-d", dev.distro, "--", "sh", "-lc", `cd ${quotePosixShellArg(cwd)} && exec bash -i`];
        shellLabel = `wsl:${dev.distro}`;
      } else if (dev.kind === "ssh") {
        const target = dev.username ? `${dev.username}@${dev.host}` : dev.host;
        command = "ssh";
        args = [
          "-tt",
          ...(dev.port && dev.port !== 22 ? ["-p", String(dev.port)] : []),
          ...(dev.identityFile ? ["-i", dev.identityFile] : []),
          target,
          `cd ${quotePosixShellArg(cwd)} && exec $SHELL -i`,
        ];
        shellLabel = `ssh:${target}`;
      } else {
        command = "docker";
        args = ["exec", "-i", dev.containerOrImage, "sh", "-lc", `cd ${quotePosixShellArg(cwd)} && exec sh -i`];
        shellLabel = `docker:${dev.containerOrImage}`;
      }
    } else {
      const local = pickLocalShell();
      command = local.command;
      args = local.args;
      shellLabel = local.label;
    }

    const child = spawn(command, args, {
      cwd: spawnCwd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: process.env,
    });

    const info: TerminalSessionInfo = {
      id,
      workspaceId: params.workspace?.id,
      title: params.title || `${params.workspace?.name || "Terminal"} (${shellLabel})`,
      cwd,
      shell: shellLabel,
      createdAt: new Date().toISOString(),
    };

    const managed: ManagedTerminal = { ...info, process: child };
    this.terminals.set(id, managed);

    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      for (const fn of this.dataListeners) fn(id, text);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      for (const fn of this.dataListeners) fn(id, text);
    });
    child.on("close", (code) => {
      this.terminals.delete(id);
      for (const fn of this.exitListeners) fn(id, code);
    });
    child.on("error", (err) => {
      for (const fn of this.dataListeners) fn(id, `\r\n[terminal error] ${err.message}\r\n`);
    });

    return info;
  }

  write(terminalId: string, data: string): void {
    const term = this.terminals.get(terminalId);
    if (!term) throw new Error(`Terminal not found: ${terminalId}`);
    if (term.process.stdin.writable) {
      term.process.stdin.write(data, "utf8");
    }
  }

  kill(terminalId: string): void {
    const term = this.terminals.get(terminalId);
    if (!term) return;
    this.terminals.delete(terminalId);
    try {
      term.process.kill();
    } catch {
      // Ignore
    }
  }

  killAll(): void {
    for (const id of Array.from(this.terminals.keys())) {
      this.kill(id);
    }
  }
}
