import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { DetectedEnvironment, DetectedOptionItem, WorkspaceEntry } from "@pic/protocol";
import { checkPiHealth } from "../pi/cli-locator.js";

const execFileAsync = promisify(execFile);

async function findCommandPaths(name: string, timeoutMs = 2000): Promise<string[]> {
  const finder = process.platform === "win32" ? "where.exe" : "which";
  const args = process.platform === "win32" ? [name] : ["-a", name];
  try {
    const { stdout } = await execFileAsync(finder, args, {
      timeout: timeoutMs,
      windowsHide: true,
    });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => Boolean(line) && fs.existsSync(line));
  } catch {
    return [];
  }
}

function normKey(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function tryReadCliScriptFromPkg(pkgDir: string): string | undefined {
  const pkgJsonPath = path.join(pkgDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) return undefined;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
      bin?: string | Record<string, string>;
    };
    const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.pi;
    if (rel) {
      const target = path.resolve(pkgDir, rel);
      if (fs.existsSync(target)) return target;
    }
  } catch {
    // Fall through
  }
  for (const rel of ["dist/bundle/cli.js", "dist/cli.js"]) {
    const target = path.join(pkgDir, rel);
    if (fs.existsSync(target)) return target;
  }
  return undefined;
}

export async function detectPiCandidates(options?: {
  customPiPath?: string;
  agentDir?: string;
}): Promise<DetectedOptionItem[]> {
  const rawCandidates: Array<{ path: string; source: string }> = [];
  const seen = new Set<string>();
  const addRaw = (candidatePath: string | undefined, source: string) => {
    const trimmed = candidatePath?.trim();
    if (!trimmed) return;
    if (!fs.existsSync(trimmed)) return;
    const key = normKey(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    rawCandidates.push({ path: trimmed, source });
  };

  if (options?.customPiPath?.trim()) {
    addRaw(options.customPiPath.trim(), "configured");
  }

  const fromPath = await findCommandPaths("pi");
  for (const p of fromPath) {
    // On Windows npm installs both extensionless `pi` (sh shim) and `pi.cmd`; prefer executable shims/scripts.
    if (process.platform === "win32" && !/\.(cmd|bat|exe|js|mjs)$/i.test(p)) {
      continue;
    }
    addRaw(p, "PATH");
  }

  const home = os.homedir();
  const appData = process.env.APPDATA || "";
  const localAppData = process.env.LOCALAPPDATA || "";
  const pkgDirs = [
    appData ? path.join(appData, "npm", "node_modules", "@earendil-works", "pi-coding-agent") : "",
    localAppData ? path.join(localAppData, "pnpm", "global", "5", "node_modules", "@earendil-works", "pi-coding-agent") : "",
    path.join(home, ".npm-global", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    path.join(home, ".pnpm-global", "5", "node_modules", "@earendil-works", "pi-coding-agent"),
    "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent",
    "/opt/homebrew/lib/node_modules/@earendil-works/pi-coding-agent",
  ].filter(Boolean);

  for (const dir of pkgDirs) {
    const script = tryReadCliScriptFromPkg(dir);
    if (script) {
      addRaw(script, "npm-global");
    }
  }

  // Probe versions in parallel (bounded to top 6 candidates for fast UI load)
  const limited = rawCandidates.slice(0, 6);
  const probed = await Promise.all(
    limited.map(async (item) => {
      const status = await checkPiHealth({
        customBinaryPath: item.path,
        agentDir: options?.agentDir,
      }).catch(() => null);
      const version = status?.installed ? status.version : undefined;
      const base = path.basename(item.path);
      return {
        value: item.path,
        label: version ? `pi v${version} (${base})` : `${base} (${item.source})`,
        description: item.path,
        source: item.source,
        version,
      } satisfies DetectedOptionItem;
    }),
  );

  return probed;
}

export function detectWorkspaceCandidates(workspaces: WorkspaceEntry[] = []): DetectedOptionItem[] {
  const results: DetectedOptionItem[] = [];
  const seen = new Set<string>();

  const addDir = (dirPath: string | undefined, label: string, source: string) => {
    const trimmed = dirPath?.trim();
    if (!trimmed) return;
    try {
      const resolved = path.resolve(trimmed);
      const key = normKey(resolved);
      if (seen.has(key)) return;
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return;
      seen.add(key);
      results.push({
        value: resolved,
        label,
        description: resolved,
        source,
      });
    } catch {
      // Ignore unreadable directories
    }
  };

  // 1. Existing local workspaces added by the user
  const localWorkspaces = workspaces.filter((w) => !w.archived && w.hostKind === "local");
  const parentCounts = new Map<string, number>();
  for (const ws of localWorkspaces) {
    const parent = path.dirname(path.resolve(ws.path));
    parentCounts.set(parent, (parentCounts.get(parent) ?? 0) + 1);
  }
  for (const [parent, count] of parentCounts.entries()) {
    if (count >= 1 && parent !== path.parse(parent).root) {
      addDir(parent, `${path.basename(parent)} (${count > 1 ? "Workspace root" : "Parent folder"})`, "workspace-parent");
    }
  }
  for (const ws of localWorkspaces.slice(0, 8)) {
    addDir(ws.path, ws.name || path.basename(ws.path), "workspace");
  }

  // 2. Common existing local code/project folders on this machine
  const home = os.homedir();
  const commonDirs: Array<[string, string]> = [
    [path.join(home, "Workspace"), "Workspace"],
    [path.join(home, "Projects"), "Projects"],
    [path.join(home, "Code"), "Code"],
    [path.join(home, "Developer"), "Developer"],
    [path.join(home, "Documents"), "Documents"],
    [path.join(home, "Desktop"), "Desktop"],
  ];

  if (process.platform === "win32") {
    for (const drive of ["D:", "E:", "C:"]) {
      commonDirs.push(
        [path.join(drive, path.sep, "Code", "Workspace"), `${drive}\\Code\\Workspace`],
        [path.join(drive, path.sep, "Code"), `${drive}\\Code`],
        [path.join(drive, path.sep, "Workspace"), `${drive}\\Workspace`],
        [path.join(drive, path.sep, "Projects"), `${drive}\\Projects`],
      );
    }
  }

  for (const [dir, label] of commonDirs) {
    addDir(dir, label, "detected");
  }

  return results.slice(0, 12);
}

export async function detectShellCandidates(): Promise<DetectedOptionItem[]> {
  const results: DetectedOptionItem[] = [];
  const seen = new Set<string>();

  const addShell = (shellPath: string | undefined, label: string, source: string) => {
    const trimmed = shellPath?.trim();
    if (!trimmed) return;
    try {
      if (!fs.existsSync(trimmed) || !fs.statSync(trimmed).isFile()) return;
      const key = normKey(trimmed);
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        value: trimmed,
        label,
        description: trimmed,
        source,
      });
    } catch {
      // Ignore inaccessible path
    }
  };

  if (process.platform === "win32") {
    const [gitPaths, bashPaths, pwshPaths, psPaths, wslPaths] = await Promise.all([
      findCommandPaths("git.exe"),
      findCommandPaths("bash.exe"),
      findCommandPaths("pwsh.exe"),
      findCommandPaths("powershell.exe"),
      findCommandPaths("wsl.exe"),
    ]);

    // Derive Git Bash relative to any installed git.exe (works across C:, D:, E:\Program\Git, etc.)
    for (const gitExe of gitPaths) {
      const gitDir = path.dirname(gitExe); // e.g. E:\Program\Git\cmd or ...\bin
      const gitRoot = path.dirname(gitDir);
      addShell(path.join(gitRoot, "bin", "bash.exe"), "Git Bash", "git");
      addShell(path.join(gitRoot, "usr", "bin", "bash.exe"), "Git Bash (usr/bin)", "git");
    }

    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    addShell(path.join(programFiles, "Git", "bin", "bash.exe"), "Git Bash", "standard");
    addShell(path.join(programFiles, "Git", "usr", "bin", "bash.exe"), "Git Bash (usr/bin)", "standard");
    addShell(path.join(programFilesX86, "Git", "bin", "bash.exe"), "Git Bash (x86)", "standard");
    addShell("C:\\msys64\\usr\\bin\\bash.exe", "MSYS2 Bash", "standard");

    for (const b of bashPaths) {
      const lower = b.toLowerCase();
      if (lower.includes("\\system32\\bash.exe")) {
        addShell(b, "WSL Bash", "PATH");
      } else if (lower.includes("git")) {
        addShell(b, "Git Bash", "PATH");
      } else {
        addShell(b, "Bash", "PATH");
      }
    }

    for (const pw of pwshPaths) {
      addShell(pw, "PowerShell 7 (pwsh)", "PATH");
    }
    addShell(path.join(programFiles, "PowerShell", "7", "pwsh.exe"), "PowerShell 7 (pwsh)", "standard");

    for (const ps of psPaths) {
      addShell(ps, "Windows PowerShell", "PATH");
    }
    const sysRoot = process.env.SystemRoot || "C:\\Windows";
    addShell(
      path.join(sysRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      "Windows PowerShell",
      "standard",
    );

    for (const wsl of wslPaths) {
      addShell(wsl, "WSL", "PATH");
    }

    addShell(process.env.ComSpec || path.join(sysRoot, "System32", "cmd.exe"), "Command Prompt (cmd.exe)", "standard");
  } else {
    const loginShell = process.env.SHELL;
    if (loginShell) {
      addShell(loginShell, `${path.basename(loginShell)} (Login Shell)`, "env");
    }
    const [zshPaths, bashPaths, fishPaths, pwshPaths] = await Promise.all([
      findCommandPaths("zsh"),
      findCommandPaths("bash"),
      findCommandPaths("fish"),
      findCommandPaths("pwsh"),
    ]);
    for (const p of zshPaths) addShell(p, "zsh", "PATH");
    for (const p of bashPaths) addShell(p, "bash", "PATH");
    for (const p of fishPaths) addShell(p, "fish", "PATH");
    for (const p of pwshPaths) addShell(p, "PowerShell (pwsh)", "PATH");

    for (const [p, label] of [
      ["/opt/homebrew/bin/zsh", "zsh (Homebrew)"],
      ["/opt/homebrew/bin/bash", "bash (Homebrew)"],
      ["/bin/zsh", "zsh"],
      ["/usr/bin/zsh", "zsh"],
      ["/bin/bash", "bash"],
      ["/usr/bin/bash", "bash"],
      ["/usr/local/bin/fish", "fish"],
      ["/usr/bin/fish", "fish"],
      ["/bin/sh", "sh"],
    ] as const) {
      addShell(p, label, "standard");
    }
  }

  return results;
}

export async function detectShellPrefixPresets(
  shellCandidates: DetectedOptionItem[],
): Promise<DetectedOptionItem[]> {
  const presets: DetectedOptionItem[] = [];
  const hasBashOrPosix =
    process.platform !== "win32" ||
    shellCandidates.some((s) => /bash|zsh|sh/i.test(s.label) || /bash\.exe$/i.test(s.value));
  const hasPowerShell = shellCandidates.some(
    (s) => /powershell|pwsh/i.test(s.label) || /(pwsh|powershell)\.exe$/i.test(s.value),
  );

  const [condaPaths, fnmPaths, misePaths] = await Promise.all([
    findCommandPaths("conda"),
    findCommandPaths("fnm"),
    findCommandPaths("mise"),
  ]);

  if (hasBashOrPosix) {
    presets.push(
      {
        value: "export LANG=C.UTF-8;",
        label: "UTF-8 Locale (Bash / Git Bash)",
        description: "export LANG=C.UTF-8;",
        source: "preset",
      },
      {
        value: "set -o pipefail;",
        label: "Strict Pipefail (Bash / Zsh)",
        description: "set -o pipefail;",
        source: "preset",
      },
    );
  }

  if (process.platform === "win32" && hasPowerShell) {
    presets.push({
      value: "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;",
      label: "UTF-8 Output (PowerShell)",
      description: "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;",
      source: "preset",
    });
  }

  if (process.platform === "win32") {
    presets.push({
      value: "chcp 65001 >nul &&",
      label: "UTF-8 Code Page (CMD)",
      description: "chcp 65001 >nul &&",
      source: "preset",
    });
  }

  if (condaPaths.length > 0) {
    presets.push({
      value: "conda activate base &&",
      label: "Conda base environment",
      description: "conda activate base &&",
      source: "detected",
    });
  }

  if (fnmPaths.length > 0 && hasBashOrPosix) {
    presets.push({
      value: 'eval "$(fnm env)" &&',
      label: "fnm Node Version Manager",
      description: 'eval "$(fnm env)" &&',
      source: "detected",
    });
  }

  if (misePaths.length > 0 && hasBashOrPosix) {
    presets.push({
      value: 'eval "$(mise activate bash)" &&',
      label: "mise Runtime Manager",
      description: 'eval "$(mise activate bash)" &&',
      source: "detected",
    });
  }

  return presets;
}

export async function detectHostEnvironment(options?: {
  workspaces?: WorkspaceEntry[];
  customPiPath?: string;
  agentDir?: string;
}): Promise<DetectedEnvironment> {
  const [piCandidates, shellCandidates] = await Promise.all([
    detectPiCandidates({
      customPiPath: options?.customPiPath,
      agentDir: options?.agentDir,
    }),
    detectShellCandidates(),
  ]);
  const shellPrefixPresets = await detectShellPrefixPresets(shellCandidates);
  const workspaceCandidates = detectWorkspaceCandidates(options?.workspaces ?? []);
  const detectedHttpProxy =
    process.env.HTTPS_PROXY ||
    process.env.HTTP_PROXY ||
    process.env.https_proxy ||
    process.env.http_proxy ||
    undefined;

  return {
    platform: process.platform,
    detectedAt: new Date().toISOString(),
    piCandidates,
    workspaceCandidates,
    shellCandidates,
    shellPrefixPresets,
    ...(detectedHttpProxy ? { detectedHttpProxy } : {}),
  };
}
