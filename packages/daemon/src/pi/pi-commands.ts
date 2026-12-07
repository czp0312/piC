import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import type { InstalledPackageInfo } from "@pic/protocol";
import { resolvePiExecutable } from "./cli-locator.js";
import type { PiConfigManager } from "./pi-config.js";

const execFileAsync = promisify(execFile);

export interface CliCommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export async function runPiCliCommand(
  args: string[],
  options?: {
    customBinaryPath?: string;
    agentDir?: string;
    cwd?: string;
    timeoutMs?: number;
  },
): Promise<CliCommandResult> {
  const exe = await resolvePiExecutable(options?.customBinaryPath);
  if (!exe) {
    throw new Error("pi CLI not found");
  }
  try {
    const { stdout, stderr } = await execFileAsync(exe.command, [...exe.baseArgs, ...args], {
      cwd: options?.cwd,
      timeout: options?.timeoutMs ?? 60_000,
      windowsHide: true,
      env: {
        ...process.env,
        ...(options?.agentDir ? { PI_CODING_AGENT_DIR: options.agentDir } : {}),
      },
    });
    return { exitCode: 0, stdout, stderr };
  } catch (err) {
    const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
    return {
      exitCode: typeof e.code === "number" ? e.code : 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? "Command failed",
    };
  }
}

export function normalizePackageId(source: string): string {
  let clean = source.trim();
  if (clean.startsWith("npm:")) clean = clean.slice(4);
  // Strip trailing @version while preserving @scope/pkg
  if (clean.startsWith("@")) {
    const slashIdx = clean.indexOf("/");
    const atIdx = slashIdx >= 0 ? clean.indexOf("@", slashIdx + 1) : -1;
    if (atIdx >= 0) clean = clean.slice(0, atIdx);
  } else if (!clean.startsWith("git:") && !clean.startsWith("http")) {
    const atIdx = clean.indexOf("@");
    if (atIdx >= 0) clean = clean.slice(0, atIdx);
  }
  return clean;
}

function classifyPackageSource(source: string): { kind: "npm" | "git" | "local"; name: string } {
  if (source.startsWith("npm:")) {
    return { kind: "npm", name: normalizePackageId(source) };
  }
  if (source.startsWith("git:") || source.startsWith("https://") || source.startsWith("http://")) {
    return { kind: "git", name: source };
  }
  return { kind: "local", name: source };
}

export function listInstalledPackages(
  config: PiConfigManager,
  projectDir?: string,
): InstalledPackageInfo[] {
  const results: InstalledPackageInfo[] = [];
  const collect = (scope: "user" | "project", dir?: string) => {
    const settings = config.getSettings(scope, dir);
    const pkgs = settings.packages ?? [];
    for (const item of pkgs) {
      const source = typeof item === "string" ? item : item.source;
      const { kind, name } = classifyPackageSource(source);
      results.push({ source, scope, name, kind });
    }
  };
  collect("user");
  if (projectDir) {
    collect("project", projectDir);
  }
  return results;
}

export async function installPiPackage(
  source: string,
  options?: { local?: boolean; cwd?: string; customBinaryPath?: string; agentDir?: string },
): Promise<CliCommandResult> {
  const args = ["install", source];
  if (options?.local) args.push("-l");
  return runPiCliCommand(args, options);
}

export async function removePiPackage(
  source: string,
  options?: { local?: boolean; cwd?: string; customBinaryPath?: string; agentDir?: string },
): Promise<CliCommandResult> {
  const args = ["remove", source];
  if (options?.local) args.push("-l");
  return runPiCliCommand(args, options);
}

export async function updatePiPackages(
  target?: string,
  options?: { customBinaryPath?: string; agentDir?: string },
): Promise<CliCommandResult> {
  const args = target ? ["update", target] : ["update", "--extensions"];
  return runPiCliCommand(args, { ...options, timeoutMs: 120_000 });
}

export async function listPiMcpRuntime(options?: {
  cwd?: string;
  customBinaryPath?: string;
  agentDir?: string;
}): Promise<{ servers: unknown[]; errors: unknown[] }> {
  const res = await runPiCliCommand(["mcp", "list", "--json"], {
    ...options,
    timeoutMs: 25_000,
  });
  try {
    const parsed = JSON.parse(res.stdout) as { servers?: unknown[]; errors?: unknown[] };
    return {
      servers: Array.isArray(parsed.servers) ? parsed.servers : [],
      errors: Array.isArray(parsed.errors) ? parsed.errors : [],
    };
  } catch {
    return {
      servers: [],
      errors: res.stderr ? [{ message: res.stderr }] : [],
    };
  }
}

export async function runPiMcpAuth(
  action: "login" | "logout",
  server: string,
  options?: { local?: boolean; cwd?: string; customBinaryPath?: string; agentDir?: string },
): Promise<CliCommandResult> {
  const args = ["mcp", action, server];
  if (options?.local) args.push("-l");
  return runPiCliCommand(args, { ...options, timeoutMs: 120_000 });
}

export async function startProviderOAuthLogin(
  provider: string,
  options?: { customBinaryPath?: string; agentDir?: string },
): Promise<{ started: boolean; output: string }> {
  const exe = await resolvePiExecutable(options?.customBinaryPath);
  if (!exe) {
    throw new Error("pi CLI not found");
  }
  return new Promise((resolve, reject) => {
    const child = spawn(exe.command, [...exe.baseArgs, "auth", "login", provider], {
      windowsHide: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        ...(options?.agentDir ? { PI_CODING_AGENT_DIR: options.agentDir } : {}),
      },
    });
    let output = "";
    child.stdout.on("data", (d: Buffer) => {
      output += d.toString("utf8");
    });
    child.stderr.on("data", (d: Buffer) => {
      output += d.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ started: code === 0, output });
    });
  });
}
