import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import type { InstalledPackageInfo, PiModel } from "@pic/protocol";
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

function parseTokenCountText(raw?: string): number | undefined {
  if (!raw) return undefined;
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*([kKmMbB])?$/);
  if (!m) return undefined;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return undefined;
  const unit = (m[2] ?? "").toUpperCase();
  if (unit === "M") return Math.round(num * 1_000_000);
  if (unit === "K") return Math.round(num * 1_000);
  if (unit === "B") return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

export function parsePiListModelsOutput(stdout: string): PiModel[] {
  const results: PiModel[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 2) continue;
    const provider = cols[0]!;
    const modelId = cols[1]!;
    if (provider.toLowerCase() === "provider" && modelId.toLowerCase() === "model") continue;
    if (/^-+$/.test(provider)) continue;

    const contextWindow = parseTokenCountText(cols[2]);
    const maxTokens = parseTokenCountText(cols[3]);
    const thinkingRaw = cols[4]?.toLowerCase();
    const imagesRaw = cols[5]?.toLowerCase();
    const input: Array<"text" | "image"> =
      imagesRaw === "yes" || imagesRaw === "true" ? ["text", "image"] : ["text"];

    results.push({
      id: modelId,
      name: modelId,
      provider,
      ...(contextWindow ? { contextWindow } : {}),
      ...(maxTokens ? { maxTokens } : {}),
      ...(thinkingRaw !== undefined ? { reasoning: thinkingRaw === "yes" || thinkingRaw === "true" } : {}),
      input,
    });
  }
  return results;
}

let cachedModelsAt = 0;
let cachedModels: PiModel[] = [];

export async function listAvailablePiModels(options?: {
  customBinaryPath?: string;
  agentDir?: string;
  config?: PiConfigManager;
  forceRefresh?: boolean;
}): Promise<PiModel[]> {
  if (!options?.forceRefresh && cachedModels.length > 0 && Date.now() - cachedModelsAt < 60_000) {
    return cachedModels;
  }

  const byKey = new Map<string, PiModel>();
  const res = await runPiCliCommand(["--list-models"], {
    customBinaryPath: options?.customBinaryPath,
    agentDir: options?.agentDir,
    timeoutMs: 20_000,
  }).catch(() => ({ exitCode: 1, stdout: "", stderr: "" }));

  if (res.stdout) {
    for (const m of parsePiListModelsOutput(res.stdout)) {
      byKey.set(`${m.provider}/${m.id}`, m);
    }
  }

  // Merge custom definitions from models.json so friendly names & custom entries are present
  if (options?.config) {
    const cfg = options.config.getModelsConfig();
    for (const [provider, provCfg] of Object.entries(cfg.providers ?? {})) {
      for (const cm of provCfg.models ?? []) {
        const key = `${provider}/${cm.id}`;
        const existing = byKey.get(key);
        byKey.set(key, {
          ...existing,
          id: cm.id,
          name: cm.name || existing?.name || cm.id,
          provider,
          api: cm.api || existing?.api,
          reasoning: cm.reasoning ?? existing?.reasoning,
          input: cm.input ?? existing?.input,
          contextWindow: cm.contextWindow ?? existing?.contextWindow,
          maxTokens: cm.maxTokens ?? existing?.maxTokens,
          cost: cm.cost ?? existing?.cost,
        });
      }
    }
  }

  const merged = Array.from(byKey.values());
  if (merged.length > 0) {
    cachedModels = merged;
    cachedModelsAt = Date.now();
  }
  return merged;
}

function fallbackTitleFromPrompt(userPrompt: string): string {
  const firstLine =
    userPrompt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean) ?? "New Session";
  return firstLine.length > 32 ? `${firstLine.slice(0, 32)}…` : firstLine;
}

export async function generateTitleWithPi(options: {
  userPrompt: string;
  assistantReply?: string;
  model?: string;
  customBinaryPath?: string;
  agentDir?: string;
}): Promise<string> {
  const snippet = options.userPrompt.trim().slice(0, 600);
  const replySnippet = options.assistantReply?.trim().slice(0, 300);
  if (!snippet) return "New Session";

  const instruction = [
    "Generate a short, descriptive conversation title matching the language of the user's message (4-14 Chinese characters or 3-6 English words).",
    "Output ONLY the title text on a single line. No quotes, no markdown headings, no punctuation at the end.",
    "",
    `User: ${snippet}`,
    ...(replySnippet ? [`Assistant: ${replySnippet}`] : []),
  ].join("\n");

  const args = [
    "--print",
    "--no-session",
    "--no-tools",
    "--no-extensions",
    "--no-skills",
    "--no-prompt-templates",
    "--no-themes",
    "--no-context-files",
  ];
  if (options.model?.trim()) {
    args.push("--model", options.model.trim());
  }
  args.push("--", instruction);

  const res = await runPiCliCommand(args, {
    customBinaryPath: options.customBinaryPath,
    agentDir: options.agentDir,
    timeoutMs: 25_000,
  }).catch(() => null);

  if (res && res.exitCode === 0 && res.stdout) {
    const firstLine = res.stdout
      .split(/\r?\n/)
      .map((l) =>
        l
          .trim()
          .replace(/^#+\s*/, "")
          .replace(/^[`"'\u201c\u2018]+|[`"'\u201d\u2019。.!?:：]+$/g, "")
          .trim(),
      )
      .find(Boolean);
    if (firstLine) {
      return firstLine.length > 42 ? `${firstLine.slice(0, 42)}…` : firstLine;
    }
  }
  return fallbackTitleFromPrompt(snippet);
}
