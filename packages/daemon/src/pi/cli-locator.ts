import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { PiCliStatus } from "@pic/protocol";

const execFileAsync = promisify(execFile);

export interface ResolvedPiExecutable {
  command: string;
  baseArgs: string[];
  binaryPath?: string;
  cliScriptPath?: string;
}

export function resolveAgentDir(override?: string): string {
  const raw = override?.trim() || process.env.PI_CODING_AGENT_DIR?.trim();
  if (raw) {
    return path.resolve(raw);
  }
  return path.join(os.homedir(), ".pi", "agent");
}

function tryResolveCliScriptFromPackageDir(pkgDir: string): string | undefined {
  const pkgJsonPath = path.join(pkgDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) return undefined;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
      bin?: string | Record<string, string>;
    };
    const binRel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.pi;
    if (binRel) {
      const candidate = path.resolve(pkgDir, binRel);
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // Fall through to known entry points
  }
  for (const rel of ["dist/bundle/cli.js", "dist/cli.js"]) {
    const candidate = path.join(pkgDir, rel);
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function tryResolveScriptFromCmdShim(cmdPath: string): string | undefined {
  if (!fs.existsSync(cmdPath)) return undefined;
  try {
    const content = fs.readFileSync(cmdPath, "utf8");
    const match = content.match(/"%dp0%\\([^"]+\.js)"/i);
    if (match?.[1]) {
      const resolved = path.resolve(path.dirname(cmdPath), match[1].replace(/\\/g, path.sep));
      if (fs.existsSync(resolved)) return resolved;
    }
  } catch {
    // Ignore parse error
  }
  return undefined;
}

async function findExecutableOnPath(name: string): Promise<string[]> {
  const finder = process.platform === "win32" ? "where.exe" : "which";
  try {
    const { stdout } = await execFileAsync(finder, [name], {
      timeout: 3000,
      windowsHide: true,
    });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function resolvePiExecutable(customBinaryPath?: string): Promise<ResolvedPiExecutable | null> {
  const custom = customBinaryPath?.trim();
  if (custom) {
    if (custom.endsWith(".js") || custom.endsWith(".mjs")) {
      return {
        command: process.execPath,
        baseArgs: [custom],
        binaryPath: custom,
        cliScriptPath: custom,
      };
    }
    if (process.platform === "win32" && (custom.endsWith(".cmd") || custom.endsWith(".bat"))) {
      const jsPath = tryResolveScriptFromCmdShim(custom);
      if (jsPath) {
        return {
          command: process.execPath,
          baseArgs: [jsPath],
          binaryPath: custom,
          cliScriptPath: jsPath,
        };
      }
    }
    return {
      command: custom,
      baseArgs: [],
      binaryPath: custom,
    };
  }

  const found = await findExecutableOnPath("pi");
  for (const candidate of found) {
    if (process.platform === "win32" && (candidate.endsWith(".cmd") || candidate.endsWith(".bat"))) {
      const jsPath = tryResolveScriptFromCmdShim(candidate);
      if (jsPath) {
        return {
          command: process.execPath,
          baseArgs: [jsPath],
          binaryPath: candidate,
          cliScriptPath: jsPath,
        };
      }
    }
    if (candidate.endsWith(".js") || candidate.endsWith(".mjs")) {
      return {
        command: process.execPath,
        baseArgs: [candidate],
        binaryPath: candidate,
        cliScriptPath: candidate,
      };
    }
    try {
      const real = fs.realpathSync(candidate);
      if (real.endsWith(".js") || real.endsWith(".mjs")) {
        return {
          command: process.execPath,
          baseArgs: [real],
          binaryPath: candidate,
          cliScriptPath: real,
        };
      }
    } catch {
      // Ignore realpath failures
    }
  }

  // Fallback: inspect common npm global prefix directories
  const appData = process.env.APPDATA;
  const candidatePkgDirs = [
    appData ? path.join(appData, "npm", "node_modules", "@earendil-works", "pi-coding-agent") : "",
    path.join(os.homedir(), ".npm-global", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent",
  ].filter(Boolean);

  for (const pkgDir of candidatePkgDirs) {
    const script = tryResolveCliScriptFromPackageDir(pkgDir);
    if (script) {
      return {
        command: process.execPath,
        baseArgs: [script],
        binaryPath: found[0] ?? script,
        cliScriptPath: script,
      };
    }
  }

  if (found[0]) {
    return {
      command: found[0],
      baseArgs: [],
      binaryPath: found[0],
    };
  }

  return null;
}

export async function checkPiHealth(options?: {
  customBinaryPath?: string;
  agentDir?: string;
}): Promise<PiCliStatus> {
  const agentDir = resolveAgentDir(options?.agentDir);
  const resolved = await resolvePiExecutable(options?.customBinaryPath);
  if (!resolved) {
    return {
      installed: false,
      agentDir,
      error: "pi CLI not found in PATH. Install via: npm install -g @earendil-works/pi-coding-agent",
    };
  }

  try {
    const { stdout } = await execFileAsync(resolved.command, [...resolved.baseArgs, "--version"], {
      timeout: 5000,
      windowsHide: true,
      env: { ...process.env, PI_OFFLINE: "1" },
    });
    const version = stdout.trim().split(/\s+/)[0] || stdout.trim();
    return {
      installed: true,
      binaryPath: resolved.binaryPath,
      cliScriptPath: resolved.cliScriptPath,
      version,
      agentDir,
    };
  } catch (err) {
    return {
      installed: false,
      binaryPath: resolved.binaryPath,
      cliScriptPath: resolved.cliScriptPath,
      agentDir,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
