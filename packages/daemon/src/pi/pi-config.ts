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
  oauthName?: string;
  isSubscription?: boolean;
  envVar?: string;
  baseUrl?: string;
  category: "popular" | "china" | "cloud" | "other";
  supportsOAuth: boolean;
  supportsApiKey?: boolean;
  authMode: "oauth_or_key" | "api_key" | "env" | "none";
}

/** Complete built-in provider registry matching @earendil-works/pi-coding-agent. */
export const BUILTIN_PI_PROVIDERS: BuiltinProviderCatalogItem[] = [
  // --- Built-in OAuth Subscriptions ---
  {
    id: "anthropic",
    name: "Anthropic",
    oauthName: "Anthropic (Claude Pro / Max)",
    isSubscription: true,
    envVar: "ANTHROPIC_API_KEY",
    baseUrl: "https://api.anthropic.com",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "openai-codex",
    name: "OpenAI Codex",
    oauthName: "OpenAI Codex (ChatGPT Plus / Pro)",
    isSubscription: true,
    baseUrl: "https://chatgpt.com/backend-api",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: false,
    authMode: "oauth_or_key",
  },
  {
    id: "openai",
    name: "OpenAI",
    oauthName: "OpenAI (ChatGPT)",
    isSubscription: true,
    envVar: "OPENAI_API_KEY",
    baseUrl: "https://api.openai.com/v1",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "github-copilot",
    name: "GitHub Copilot",
    oauthName: "GitHub Copilot",
    isSubscription: true,
    envVar: "COPILOT_GITHUB_TOKEN",
    baseUrl: "https://api.individual.githubcopilot.com",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "kimi-coding",
    name: "Kimi For Coding",
    oauthName: "Kimi Code",
    isSubscription: true,
    envVar: "KIMI_API_KEY",
    baseUrl: "https://api.kimi.com/coding/v1",
    category: "china",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "xai",
    name: "xAI",
    oauthName: "xAI (SuperGrok / X Premium)",
    isSubscription: true,
    envVar: "XAI_API_KEY",
    baseUrl: "https://api.x.ai/v1",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "meta",
    name: "Meta",
    oauthName: "Meta (Muse)",
    isSubscription: true,
    envVar: "META_API_KEY",
    baseUrl: "https://api.meta.ai/v1",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "radius",
    name: "Radius",
    oauthName: "Radius (Pi Gateway)",
    isSubscription: true,
    envVar: "RADIUS_API_KEY",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    oauthName: "OpenRouter OAuth",
    isSubscription: false,
    envVar: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
    category: "popular",
    supportsOAuth: true,
    supportsApiKey: true,
    authMode: "oauth_or_key",
  },

  // --- Popular Built-in API Providers ---
  {
    id: "google",
    name: "Google Gemini",
    envVar: "GEMINI_API_KEY",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    envVar: "DEEPSEEK_API_KEY",
    baseUrl: "https://api.deepseek.com",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "mistral",
    name: "Mistral",
    envVar: "MISTRAL_API_KEY",
    baseUrl: "https://api.mistral.ai",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "groq",
    name: "Groq",
    envVar: "GROQ_API_KEY",
    baseUrl: "https://api.groq.com/openai/v1",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "together",
    name: "Together AI",
    envVar: "TOGETHER_API_KEY",
    baseUrl: "https://api.together.ai/v1",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "cerebras",
    name: "Cerebras",
    envVar: "CEREBRAS_API_KEY",
    baseUrl: "https://api.cerebras.ai/v1",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "fireworks",
    name: "Fireworks AI",
    envVar: "FIREWORKS_API_KEY",
    baseUrl: "https://api.fireworks.ai/inference",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    envVar: "HF_TOKEN",
    baseUrl: "https://router.huggingface.co/v1",
    category: "popular",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },

  // --- China Providers & Coding Plans ---
  {
    id: "zai",
    name: "Z.AI (Global)",
    envVar: "ZAI_API_KEY",
    baseUrl: "https://api.z.ai/api/coding/paas/v4",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "zai-coding-cn",
    name: "Z.AI Coding (CN)",
    envVar: "ZAI_CODING_CN_API_KEY",
    baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "minimax",
    name: "MiniMax",
    envVar: "MINIMAX_API_KEY",
    baseUrl: "https://api.minimax.io/anthropic",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "minimax-cn",
    name: "MiniMax (CN)",
    envVar: "MINIMAX_CN_API_KEY",
    baseUrl: "https://api.minimaxi.com/anthropic",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "moonshotai",
    name: "Moonshot AI",
    envVar: "MOONSHOT_API_KEY",
    baseUrl: "https://api.moonshot.ai/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "moonshotai-cn",
    name: "Moonshot AI (CN)",
    envVar: "MOONSHOT_API_KEY",
    baseUrl: "https://api.moonshot.cn/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "qwen-token-plan-individual-cn",
    name: "Qwen Token Plan Individual (CN)",
    envVar: "QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY",
    baseUrl: "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "qwen-token-plan-cn",
    name: "Qwen Token Plan Team (CN)",
    envVar: "QWEN_TOKEN_PLAN_TEAM_CN_API_KEY",
    baseUrl: "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "qwen-token-plan-individual",
    name: "Qwen Token Plan Individual",
    envVar: "QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY",
    baseUrl: "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "qwen-token-plan",
    name: "Qwen Token Plan Team",
    envVar: "QWEN_TOKEN_PLAN_TEAM_API_KEY",
    baseUrl: "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "xiaomi",
    name: "Xiaomi MiMo",
    envVar: "XIAOMI_API_KEY",
    baseUrl: "https://api.xiaomimimo.com/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "xiaomi-token-plan-cn",
    name: "Xiaomi Token Plan (CN)",
    envVar: "XIAOMI_TOKEN_PLAN_CN_API_KEY",
    baseUrl: "https://token-plan-cn.xiaomimimo.com/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "xiaomi-token-plan-ams",
    name: "Xiaomi Token Plan (AMS)",
    envVar: "XIAOMI_TOKEN_PLAN_AMS_API_KEY",
    baseUrl: "https://token-plan-ams.xiaomimimo.com/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "xiaomi-token-plan-sgp",
    name: "Xiaomi Token Plan (SGP)",
    envVar: "XIAOMI_TOKEN_PLAN_SGP_API_KEY",
    baseUrl: "https://token-plan-sgp.xiaomimimo.com/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "ant-ling",
    name: "Ant Ling",
    envVar: "ANT_LING_API_KEY",
    baseUrl: "https://api.ant-ling.com/v1",
    category: "china",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },

  // --- Cloud & AI Gateways ---
  {
    id: "azure",
    name: "Azure OpenAI",
    envVar: "AZURE_OPENAI_API_KEY",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "amazon-bedrock",
    name: "Amazon Bedrock",
    envVar: "AWS_ACCESS_KEY_ID",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "env",
  },
  {
    id: "google-vertex",
    name: "Google Vertex AI",
    envVar: "GOOGLE_CLOUD_PROJECT",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "env",
  },
  {
    id: "cloudflare-ai-gateway",
    name: "Cloudflare AI Gateway",
    envVar: "CLOUDFLARE_API_TOKEN",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "cloudflare-workers-ai",
    name: "Cloudflare Workers AI",
    envVar: "CLOUDFLARE_API_TOKEN",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "vercel-ai-gateway",
    name: "Vercel AI Gateway",
    envVar: "AI_GATEWAY_API_KEY",
    baseUrl: "https://ai-gateway.vercel.sh",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "baseten",
    name: "Baseten",
    envVar: "BASETEN_API_KEY",
    baseUrl: "https://inference.baseten.co/v1",
    category: "cloud",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "opencode",
    name: "OpenCode Zen",
    envVar: "OPENCODE_API_KEY",
    category: "other",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "opencode-go",
    name: "OpenCode Go",
    envVar: "OPENCODE_API_KEY",
    category: "other",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
  {
    id: "typesafe",
    name: "TypeSafe",
    envVar: "TYPESAFE_API_KEY",
    category: "other",
    supportsOAuth: false,
    supportsApiKey: true,
    authMode: "api_key",
  },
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
        oauthName: item.oauthName,
        isSubscription: item.isSubscription,
        supportsApiKey: item.supportsApiKey ?? true,
        baseUrl: item.baseUrl,
        category: item.category,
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
        supportsApiKey: true,
        category: "other",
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
