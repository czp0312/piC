import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { InstalledPackageInfo, PiModel, PiPackageFilter } from "@pic/protocol";
import { resolveAgentDir, resolvePiExecutable } from "./cli-locator.js";
import type { PiConfigManager } from "./pi-config.js";

const execFileAsync = promisify(execFile);

export interface CliCommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const ESC = String.fromCharCode(27);
const BEL = String.fromCharCode(7);
const ANSI_PATTERN = new RegExp(
  `${ESC}\\[[0-9;?]*[ -/]*[@-~]|${ESC}\\][^${BEL}]*${BEL}`,
  "g",
);

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}

/** Remove pnpm-injected npm_config_* / PNPM_* vars that trigger npm warnings or broken registries. */
export function buildCleanChildEnv(
  agentDir?: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const cleaned: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    if (/^(npm_config_|npm_lifecycle_|npm_package_|PNPM_)/i.test(k)) {
      continue;
    }
    cleaned[k] = v;
  }
  cleaned.NO_COLOR = "1";
  cleaned.FORCE_COLOR = "0";
  if (agentDir) {
    cleaned.PI_CODING_AGENT_DIR = agentDir;
  }
  return cleaned;
}

export function resolveNpmCliScript(): string | null {
  const candidates: string[] = [
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    path.resolve(path.dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  for (const rawDir of (process.env.PATH ?? "").split(path.delimiter)) {
    const dir = rawDir.trim().replace(/^"|"$/g, "");
    if (!dir) continue;
    candidates.push(
      path.join(dir, "node_modules", "npm", "bin", "npm-cli.js"),
      path.resolve(dir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
    );
  }
  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    const appData = process.env.APPDATA || "";
    candidates.push(
      path.join(programFiles, "nodejs", "node_modules", "npm", "bin", "npm-cli.js"),
      ...(appData
        ? [path.join(appData, "npm", "node_modules", "npm", "bin", "npm-cli.js")]
        : []),
    );
  } else {
    candidates.push(
      "/usr/local/lib/node_modules/npm/bin/npm-cli.js",
      "/usr/lib/node_modules/npm/bin/npm-cli.js",
    );
  }
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Skip inaccessible candidate
    }
  }
  return null;
}

function cleanCliErrorText(stderr: string, fallback: string): string {
  const plain = stripAnsi(stderr).trim();
  if (!plain) return fallback;
  const errLines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^npm warn\b/i.test(l));
  if (errLines.length > 0) {
    return errLines.slice(0, 8).join("\n");
  }
  return plain;
}

function isNpmPackageSource(source: string): boolean {
  const trimmed = source.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("npm:")) return true;
  if (
    trimmed.startsWith("git:") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../") ||
    trimmed.startsWith("~") ||
    /^[a-zA-Z]:[\\/]/.test(trimmed)
  ) {
    return false;
  }
  return true;
}

function toCanonicalPackageSource(source: string): string {
  const trimmed = source.trim();
  return trimmed.startsWith("npm:") ? trimmed : `npm:${trimmed}`;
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
      env: buildCleanChildEnv(options?.agentDir),
    });
    return {
      exitCode: 0,
      stdout: stripAnsi(stdout),
      stderr: stripAnsi(stderr),
    };
  } catch (err) {
    const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
    return {
      exitCode: typeof e.code === "number" ? e.code : 1,
      stdout: stripAnsi(e.stdout ?? ""),
      stderr: cleanCliErrorText(e.stderr ?? e.message ?? "", "Command failed"),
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
  options?: {
    local?: boolean;
    cwd?: string;
    customBinaryPath?: string;
    agentDir?: string;
    config?: PiConfigManager;
  },
): Promise<CliCommandResult> {
  const npmCli = isNpmPackageSource(source) ? resolveNpmCliScript() : null;
  if (npmCli) {
    const scope = options?.local && options?.cwd ? "project" : "user";
    const resolvedAgentDir = options?.agentDir || resolveAgentDir();
    const npmDir =
      scope === "project" && options?.cwd
        ? path.join(options.cwd, ".pi", "npm")
        : path.join(resolvedAgentDir, "npm");
    fs.mkdirSync(npmDir, { recursive: true });
    const pkgJsonPath = path.join(npmDir, "package.json");
    if (!fs.existsSync(pkgJsonPath)) {
      fs.writeFileSync(pkgJsonPath, '{"private":true}\n', "utf8");
    }
    const installRoot = fs.realpathSync(npmDir);
    const npmSpec = source.trim().startsWith("npm:") ? source.trim().slice(4) : source.trim();
    const childEnv = buildCleanChildEnv(resolvedAgentDir);
    childEnv.ELECTRON_RUN_AS_NODE = "1";
    try {
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        [
          npmCli,
          "install",
          npmSpec,
          "--prefix",
          installRoot,
          "--omit=dev",
          "--legacy-peer-deps",
          "--no-audit",
          "--no-fund",
        ],
        {
          cwd: options?.cwd || installRoot,
          timeout: 120_000,
          windowsHide: true,
          env: childEnv,
        },
      );
      if (options?.config) {
        const current = options.config.getSettings(scope, options.cwd);
        const existing = current.packages ?? [];
        const canonical = toCanonicalPackageSource(source);
        const targetId = normalizePackageId(canonical);
        const alreadyPresent = existing.some((entry) => {
          const src = typeof entry === "string" ? entry : entry.source;
          return normalizePackageId(src) === targetId;
        });
        if (!alreadyPresent) {
          const nextPackages: PiPackageFilter[] = [...existing, canonical];
          options.config.updateSettings(scope, { packages: nextPackages }, options.cwd);
        }
      }
      return {
        exitCode: 0,
        stdout: stripAnsi(stdout),
        stderr: stripAnsi(stderr),
      };
    } catch (err) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      return {
        exitCode: typeof e.code === "number" ? e.code : 1,
        stdout: stripAnsi(e.stdout ?? ""),
        stderr: cleanCliErrorText(e.stderr ?? e.message ?? "", "Package installation failed"),
      };
    }
  }

  const args = ["install", source];
  if (options?.local) args.push("-l");
  return runPiCliCommand(args, options);
}

export async function removePiPackage(
  source: string,
  options?: {
    local?: boolean;
    cwd?: string;
    customBinaryPath?: string;
    agentDir?: string;
    config?: PiConfigManager;
  },
): Promise<CliCommandResult> {
  const npmCli = isNpmPackageSource(source) ? resolveNpmCliScript() : null;
  if (npmCli) {
    const scope = options?.local && options?.cwd ? "project" : "user";
    const resolvedAgentDir = options?.agentDir || resolveAgentDir();
    const npmDir =
      scope === "project" && options?.cwd
        ? path.join(options.cwd, ".pi", "npm")
        : path.join(resolvedAgentDir, "npm");
    const pkgId = normalizePackageId(source);
    const childEnv = buildCleanChildEnv(resolvedAgentDir);
    childEnv.ELECTRON_RUN_AS_NODE = "1";
    try {
      const result = fs.existsSync(npmDir)
        ? await execFileAsync(
            process.execPath,
            [
              npmCli,
              "uninstall",
              pkgId,
              "--prefix",
              fs.realpathSync(npmDir),
              "--legacy-peer-deps",
              "--no-audit",
              "--no-fund",
            ],
            {
              cwd: options?.cwd || npmDir,
              timeout: 60_000,
              windowsHide: true,
              env: childEnv,
            },
          )
        : { stdout: "", stderr: "" };
      if (options?.config) {
        const current = options.config.getSettings(scope, options.cwd);
        const existing = current.packages ?? [];
        const nextPackages = existing.filter((entry) => {
          const src = typeof entry === "string" ? entry : entry.source;
          return normalizePackageId(src) !== pkgId;
        });
        options.config.updateSettings(scope, { packages: nextPackages }, options.cwd);
      }
      return {
        exitCode: 0,
        stdout: stripAnsi(result.stdout),
        stderr: stripAnsi(result.stderr),
      };
    } catch (err) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      return {
        exitCode: typeof e.code === "number" ? e.code : 1,
        stdout: stripAnsi(e.stdout ?? ""),
        stderr: cleanCliErrorText(e.stderr ?? e.message ?? "", "Package removal failed"),
      };
    }
  }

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
          thinkingLevelMap: cm.thinkingLevelMap ?? existing?.thinkingLevelMap,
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
