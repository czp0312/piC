import fs from "node:fs";
import path from "node:path";
import type {
  McpServerConfig,
  PiAuthProviderStatus,
  PiModelsConfig,
  PiSettingsData,
} from "@pic/protocol";

export interface BuiltinProviderCatalogItem {
  id: string;
  name: string;
  envVar?: string;
  supportsOAuth: boolean;
  authMode: "oauth_or_key" | "api_key" | "env" | "none";
}

export const BUILTIN_PI_PROVIDERS: BuiltinProviderCatalogItem[] = [
  { id: "anthropic", name: "Anthropic (Claude)", envVar: "ANTHROPIC_API_KEY", supportsOAuth: true, authMode: "oauth_or_key" },
  { id: "openai", name: "OpenAI", envVar: "OPENAI_API_KEY", supportsOAuth: true, authMode: "oauth_or_key" },
  { id: "google", name: "Google Gemini", envVar: "GEMINI_API_KEY", supportsOAuth: true, authMode: "oauth_or_key" },
  { id: "github-copilot", name: "GitHub Copilot", envVar: "COPILOT_GITHUB_TOKEN", supportsOAuth: true, authMode: "oauth_or_key" },
  { id: "radius", name: "Radius (Pi Gateway)", envVar: "RADIUS_API_KEY", supportsOAuth: true, authMode: "oauth_or_key" },
  { id: "deepseek", name: "DeepSeek", envVar: "DEEPSEEK_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "openrouter", name: "OpenRouter", envVar: "OPENROUTER_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "zai", name: "Z.ai Coding Plan (Global)", envVar: "ZAI_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "zai-coding-cn", name: "Z.ai Coding Plan (China)", envVar: "ZAI_CODING_CN_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "kimi", name: "Kimi For Coding", envVar: "KIMI_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "minimax", name: "MiniMax", envVar: "MINIMAX_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "minimax-cn", name: "MiniMax (China)", envVar: "MINIMAX_CN_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "moonshot", name: "Moonshot AI", envVar: "MOONSHOT_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "qwen", name: "Qwen Token Plan", envVar: "QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "xai", name: "xAI (Grok)", envVar: "XAI_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "mistral", name: "Mistral", envVar: "MISTRAL_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "groq", name: "Groq", envVar: "GROQ_API_KEY", supportsOAuth: false, authMode: "api_key" },
  { id: "together", name: "Together AI", envVar: "TOGETHER_API_KEY", supportsOAuth: false, authMode: "api_key" },
];

export function readJsonFileSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonFileAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(tempPath, filePath);
}

export function maskSecret(secret?: string): string | undefined {
  if (!secret) return undefined;
  if (secret.startsWith("!")) return "!<command>";
  if (secret.length <= 8) return "••••••••";
  return `${secret.slice(0, 4)}••••${secret.slice(-4)}`;
}

export class PiConfigManager {
  constructor(private readonly agentDir: string) {}

  get dir(): string {
    return this.agentDir;
  }

  settingsPath(scope: "user" | "project", projectDir?: string): string {
    if (scope === "project") {
      if (!projectDir) throw new Error("projectDir is required for project settings");
      return path.join(projectDir, ".pi", "settings.json");
    }
    return path.join(this.agentDir, "settings.json");
  }

  mcpPath(scope: "user" | "project", projectDir?: string): string {
    if (scope === "project") {
      if (!projectDir) throw new Error("projectDir is required for project mcp.json");
      return path.join(projectDir, ".pi", "mcp.json");
    }
    return path.join(this.agentDir, "mcp.json");
  }

  getSettings(scope: "user" | "project" = "user", projectDir?: string): PiSettingsData {
    return readJsonFileSafe<PiSettingsData>(this.settingsPath(scope, projectDir), {});
  }

  updateSettings(
    scope: "user" | "project",
    patch: Partial<PiSettingsData>,
    projectDir?: string,
  ): PiSettingsData {
    const filePath = this.settingsPath(scope, projectDir);
    const current = readJsonFileSafe<Record<string, unknown>>(filePath, {});
    const merged: Record<string, unknown> = { ...current };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) {
        delete merged[k];
      } else {
        merged[k] = v;
      }
    }
    writeJsonFileAtomic(filePath, merged);
    return merged as PiSettingsData;
  }

  getModelsConfig(): PiModelsConfig {
    return readJsonFileSafe<PiModelsConfig>(path.join(this.agentDir, "models.json"), {
      providers: {},
    });
  }

  saveModelsConfig(config: PiModelsConfig): PiModelsConfig {
    const filePath = path.join(this.agentDir, "models.json");
    const current = readJsonFileSafe<Record<string, unknown>>(filePath, {});
    const next = { ...current, providers: config.providers ?? {} };
    writeJsonFileAtomic(filePath, next);
    return next as PiModelsConfig;
  }

  getMcpServers(
    scope: "user" | "project" = "user",
    projectDir?: string,
  ): { mcpServers: Record<string, McpServerConfig>; autoEnableCodemode?: boolean } {
    const filePath = this.mcpPath(scope, projectDir);
    const data = readJsonFileSafe<{
      mcpServers?: Record<string, McpServerConfig>;
      autoEnableCodemode?: boolean;
    }>(filePath, {});
    return {
      mcpServers: data.mcpServers ?? {},
      autoEnableCodemode: data.autoEnableCodemode,
    };
  }

  saveMcpServers(
    scope: "user" | "project",
    mcpServers: Record<string, McpServerConfig>,
    projectDir?: string,
  ): { mcpServers: Record<string, McpServerConfig> } {
    const filePath = this.mcpPath(scope, projectDir);
    const current = readJsonFileSafe<Record<string, unknown>>(filePath, {});
    const next = { ...current, mcpServers };
    writeJsonFileAtomic(filePath, next);
    return { mcpServers };
  }

  getAuthStatuses(): PiAuthProviderStatus[] {
    const authFile = path.join(this.agentDir, "auth.json");
    const stored = readJsonFileSafe<Record<string, Record<string, unknown>>>(authFile, {});
    const seen = new Set<string>();
    const results: PiAuthProviderStatus[] = [];

    for (const item of BUILTIN_PI_PROVIDERS) {
      seen.add(item.id);
      const entry = stored[item.id];
      const envConfigured = Boolean(item.envVar && process.env[item.envVar]?.trim());
      const hasStored = Boolean(entry && typeof entry === "object");
      const credType =
        entry?.type === "oauth"
          ? "oauth"
          : entry?.type === "api_key" || entry?.key
            ? "api_key"
            : undefined;
      const rawKey = typeof entry?.key === "string" ? entry.key : undefined;
      results.push({
        id: item.id,
        name: item.name,
        authMode: item.authMode,
        envVar: item.envVar,
        hasStoredCredential: hasStored,
        credentialType: credType,
        maskedKey: credType === "oauth" ? "OAuth Token" : maskSecret(rawKey),
        envConfigured,
        ready: hasStored || envConfigured,
        supportsOAuth: item.supportsOAuth,
      });
    }

    for (const [providerId, entry] of Object.entries(stored)) {
      if (seen.has(providerId)) continue;
      const credType = entry?.type === "oauth" ? "oauth" : "api_key";
      const rawKey = typeof entry?.key === "string" ? entry.key : undefined;
      results.push({
        id: providerId,
        name: providerId,
        authMode: credType === "oauth" ? "oauth_or_key" : "api_key",
        hasStoredCredential: true,
        credentialType: credType,
        maskedKey: credType === "oauth" ? "OAuth Token" : maskSecret(rawKey),
        envConfigured: false,
        ready: true,
        supportsOAuth: false,
      });
    }

    return results;
  }

  setAuthApiKey(providerId: string, apiKey: string, envOverrides?: Record<string, string>): void {
    const authFile = path.join(this.agentDir, "auth.json");
    const stored = readJsonFileSafe<Record<string, unknown>>(authFile, {});
    stored[providerId] = {
      type: "api_key",
      key: apiKey,
      ...(envOverrides && Object.keys(envOverrides).length > 0 ? { env: envOverrides } : {}),
    };
    writeJsonFileAtomic(authFile, stored);
  }

  removeAuthCredential(providerId: string): void {
    const authFile = path.join(this.agentDir, "auth.json");
    const stored = readJsonFileSafe<Record<string, unknown>>(authFile, {});
    delete stored[providerId];
    writeJsonFileAtomic(authFile, stored);
  }

  getKeybindings(): Record<string, unknown> {
    return readJsonFileSafe<Record<string, unknown>>(
      path.join(this.agentDir, "keybindings.json"),
      {},
    );
  }

  saveKeybindings(data: Record<string, unknown>): void {
    writeJsonFileAtomic(path.join(this.agentDir, "keybindings.json"), data);
  }

  getTrustMap(): Record<string, boolean> {
    return readJsonFileSafe<Record<string, boolean>>(path.join(this.agentDir, "trust.json"), {});
  }

  setProjectTrust(projectDir: string, trusted: boolean): Record<string, boolean> {
    const trustFile = path.join(this.agentDir, "trust.json");
    const map = this.getTrustMap();
    map[path.resolve(projectDir)] = trusted;
    writeJsonFileAtomic(trustFile, map);
    return map;
  }
}
