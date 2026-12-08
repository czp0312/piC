import { z } from "zod";

export const ThinkingLevelSchema = z.enum([
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);
export type ThinkingLevel = z.infer<typeof ThinkingLevelSchema>;

export const ALL_THINKING_LEVELS: ThinkingLevel[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

export const PermissionModeSchema = z.enum(["read-only", "edit", "auto", "full"]);
export type PermissionMode = z.infer<typeof PermissionModeSchema>;

export const WorkflowModeSchema = z.enum(["default", "plan", "goal"]);
export type WorkflowMode = z.infer<typeof WorkflowModeSchema>;

export const PiCliStatusSchema = z.object({
  installed: z.boolean(),
  binaryPath: z.string().optional(),
  cliScriptPath: z.string().optional(),
  version: z.string().optional(),
  agentDir: z.string(),
  error: z.string().optional(),
});
export type PiCliStatus = z.infer<typeof PiCliStatusSchema>;

export const PiModelCostSchema = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number().optional().default(0),
  cacheWrite: z.number().optional().default(0),
  imageOutput: z.number().optional(),
});
export type PiModelCost = z.infer<typeof PiModelCostSchema>;

export const PiModelSchema = z.looseObject({
  id: z.string(),
  name: z.string().optional(),
  api: z.string().optional(),
  provider: z.string(),
  baseUrl: z.string().optional(),
  reasoning: z.boolean().optional(),
  thinkingLevelMap: z.record(z.string(), z.string().nullable()).optional(),
  input: z.array(z.enum(["text", "image"])).optional(),
  contextWindow: z.number().optional(),
  maxTokens: z.number().optional(),
  cost: PiModelCostSchema.optional(),
});
export type PiModel = z.infer<typeof PiModelSchema>;

/** Mirror Pi CLI's model-aware thinking level capability filtering. */
export function getSupportedThinkingLevels(model?: PiModel | null): ThinkingLevel[] {
  if (!model) {
    return ["off", "minimal", "low", "medium", "high"];
  }
  if (model.reasoning === false) {
    return ["off"];
  }
  if (model.reasoning === undefined && !model.thinkingLevelMap) {
    return ["off", "minimal", "low", "medium", "high"];
  }
  return ALL_THINKING_LEVELS.filter((level) => {
    const mapped = model.thinkingLevelMap?.[level];
    if (mapped === null) return false;
    if (level === "xhigh" || level === "max") {
      return mapped !== undefined;
    }
    return true;
  });
}

export const PiSessionStateSchema = z.looseObject({
  model: PiModelSchema.nullable().optional(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  availableThinkingLevels: z.array(ThinkingLevelSchema).optional(),
  permissionMode: PermissionModeSchema.optional(),
  workflowMode: WorkflowModeSchema.optional(),
  isStreaming: z.boolean().optional().default(false),
  isCompacting: z.boolean().optional().default(false),
  steeringMode: z.enum(["all", "one-at-a-time"]).optional(),
  followUpMode: z.enum(["all", "one-at-a-time"]).optional(),
  sessionFile: z.string().optional(),
  sessionId: z.string().optional(),
  sessionName: z.string().optional(),
  readOnly: z.boolean().optional(),
  missingCwd: z.string().optional(),
  botId: z.string().optional(),
  autoCompactionEnabled: z.boolean().optional(),
  messageCount: z.number().optional(),
  pendingMessageCount: z.number().optional(),
});
export type PiSessionState = z.infer<typeof PiSessionStateSchema>;

export const PiUsageSchema = z.object({
  input: z.number().optional().default(0),
  output: z.number().optional().default(0),
  cacheRead: z.number().optional().default(0),
  cacheWrite: z.number().optional().default(0),
  totalTokens: z.number().optional(),
  total: z.number().optional(),
  cost: z
    .object({
      input: z.number().optional().default(0),
      output: z.number().optional().default(0),
      cacheRead: z.number().optional().default(0),
      cacheWrite: z.number().optional().default(0),
      total: z.number().optional().default(0),
    })
    .optional(),
});
export type PiUsage = z.infer<typeof PiUsageSchema>;

export const PiSessionStatsSchema = z.object({
  sessionFile: z.string().optional(),
  sessionId: z.string().optional(),
  userMessages: z.number().optional().default(0),
  assistantMessages: z.number().optional().default(0),
  toolCalls: z.number().optional().default(0),
  toolResults: z.number().optional().default(0),
  totalMessages: z.number().optional().default(0),
  tokens: z
    .object({
      input: z.number().default(0),
      output: z.number().default(0),
      cacheRead: z.number().default(0),
      cacheWrite: z.number().default(0),
      total: z.number().default(0),
    })
    .optional(),
  cost: z.number().optional().default(0),
  contextUsage: z
    .object({
      tokens: z.number().nullable(),
      contextWindow: z.number(),
      percent: z.number().nullable(),
    })
    .optional(),
});
export type PiSessionStats = z.infer<typeof PiSessionStatsSchema>;

export const PiCommandInfoSchema = z.looseObject({
  name: z.string(),
  description: z.string().optional(),
  source: z.enum(["extension", "prompt", "skill"]).or(z.string()),
  sourceInfo: z
    .looseObject({
      path: z.string().optional(),
      source: z.string().optional(),
      scope: z.string().optional(),
      origin: z.string().optional(),
      baseDir: z.string().optional(),
    })
    .optional(),
});
export type PiCommandInfo = z.infer<typeof PiCommandInfoSchema>;

export const ImageContentSchema = z.object({
  type: z.literal("image"),
  data: z.string(),
  mimeType: z.string(),
});
export type ImageContent = z.infer<typeof ImageContentSchema>;

export const ExtensionUiRequestSchema = z.looseObject({
  type: z.literal("extension_ui_request"),
  id: z.string(),
  method: z.enum([
    "select",
    "confirm",
    "input",
    "editor",
    "notify",
    "setStatus",
    "setWidget",
    "setTitle",
    "set_editor_text",
  ]),
  title: z.string().optional(),
  message: z.string().optional(),
  options: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
  prefill: z.string().optional(),
  timeout: z.number().optional(),
  notifyType: z.enum(["info", "warning", "error"]).optional(),
  statusKey: z.string().optional(),
  statusText: z.string().optional(),
  widgetKey: z.string().optional(),
  widgetLines: z.array(z.string()).optional(),
  widgetPlacement: z.enum(["aboveEditor", "belowEditor"]).optional(),
  text: z.string().optional(),
});
export type ExtensionUiRequest = z.infer<typeof ExtensionUiRequestSchema>;

export const ExtensionUiResponseSchema = z.object({
  id: z.string(),
  value: z.string().optional(),
  confirmed: z.boolean().optional(),
  cancelled: z.boolean().optional(),
});
export type ExtensionUiResponse = z.infer<typeof ExtensionUiResponseSchema>;

export const SessionSummarySchema = z.object({
  id: z.string(),
  filePath: z.string(),
  cwd: z.string(),
  workspaceId: z.string().optional(),
  name: z.string().optional(),
  firstPrompt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messageCount: z.number(),
  totalTokens: z.number(),
  cost: z.number(),
  isRunning: z.boolean().default(false),
  remoteDeviceId: z.string().optional(),
  archived: z.boolean().default(false),
  pinned: z.boolean().default(false),
  cwdMissing: z.boolean().optional(),
  botId: z.string().optional(),
  parentSession: z.string().optional(),
  isScratchpad: z.boolean().default(false),
});
export type SessionSummary = z.infer<typeof SessionSummarySchema>;

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "thinking"; thinking: string }
  | { type: "image"; data?: string; mimeType?: string }
  | { type: "toolCall"; id: string; name: string; arguments: Record<string, unknown> };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "toolResult" | "bashExecution" | "compactionSummary" | "custom";
  timestamp: number;
  content: string | ContentBlock[];
  provider?: string;
  model?: string;
  thinkingLevel?: ThinkingLevel;
  usage?: PiUsage;
  stopReason?: string;
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
  durationMs?: number;
  summary?: string;
}

export interface SessionTreeNode {
  entry: {
    type: string;
    id: string;
    parentId: string | null;
    timestamp: string;
    message?: ChatMessage;
    [key: string]: unknown;
  };
  children: SessionTreeNode[];
  label?: string;
  labelTimestamp?: string;
}

export const PiPackageFilterSchema = z.union([
  z.string(),
  z.looseObject({
    source: z.string(),
    extensions: z.array(z.string()).optional(),
    skills: z.array(z.string()).optional(),
    prompts: z.array(z.string()).optional(),
    themes: z.array(z.string()).optional(),
  }),
]);
export type PiPackageFilter = z.infer<typeof PiPackageFilterSchema>;

export const PiSettingsDataSchema = z.looseObject({
  defaultProvider: z.string().optional(),
  defaultModel: z.string().optional(),
  defaultThinkingLevel: ThinkingLevelSchema.optional(),
  enabledModels: z.array(z.string()).optional(),
  hideThinkingBlock: z.boolean().optional(),
  cacheWarming: z.enum(["off", "streaming", "idle"]).optional(),
  steeringMode: z.enum(["all", "one-at-a-time"]).optional(),
  followUpMode: z.enum(["all", "one-at-a-time"]).optional(),
  doubleEscapeAction: z.enum(["tree", "fork", "none"]).optional(),
  defaultProjectTrust: z.enum(["ask", "always", "never"]).optional(),
  defaultTools: z.array(z.string()).optional(),
  compaction: z
    .looseObject({
      enabled: z.boolean().optional(),
      reserveTokens: z.number().optional(),
      keepRecentTokens: z.number().optional(),
    })
    .optional(),
  transport: z.enum(["auto", "sse", "websocket", "websocket-cached"]).optional(),
  httpProxy: z.string().optional(),
  retry: z
    .looseObject({
      enabled: z.boolean().optional(),
      maxRetries: z.number().optional(),
      baseDelayMs: z.number().optional(),
    })
    .optional(),
  shellPath: z.string().optional(),
  shellCommandPrefix: z.string().optional(),
  sessionDir: z.string().optional(),
  packages: z.array(PiPackageFilterSchema).optional(),
  extensions: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  prompts: z.array(z.string()).optional(),
  themes: z.array(z.string()).optional(),
  enableSkillCommands: z.boolean().optional(),
  notices: z
    .looseObject({
      cacheMisses: z.boolean().optional(),
      cacheWarming: z.boolean().optional(),
      compactionCosts: z.boolean().optional(),
      reasoningDrops: z.boolean().optional(),
    })
    .optional(),
});
export type PiSettingsData = z.infer<typeof PiSettingsDataSchema>;

export const CustomModelDefSchema = z.looseObject({
  id: z.string(),
  name: z.string().optional(),
  api: z.string().optional(),
  baseUrl: z.string().optional(),
  reasoning: z.boolean().optional().default(false),
  thinkingLevelMap: z.record(z.string(), z.string().nullable()).optional(),
  input: z.array(z.enum(["text", "image"])).optional().default(["text"]),
  contextWindow: z.number().optional().default(128000),
  maxTokens: z.number().optional().default(16384),
  cost: PiModelCostSchema.optional(),
});
export type CustomModelDef = z.infer<typeof CustomModelDefSchema>;

export const CustomProviderConfigSchema = z.looseObject({
  name: z.string().optional(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  api: z.string().optional(),
  authHeader: z.boolean().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  models: z.array(CustomModelDefSchema).optional(),
});
export type CustomProviderConfig = z.infer<typeof CustomProviderConfigSchema>;

export const PiModelsConfigSchema = z.looseObject({
  providers: z.record(z.string(), CustomProviderConfigSchema).optional().default({}),
});
export type PiModelsConfig = z.infer<typeof PiModelsConfigSchema>;

export const McpServerConfigSchema = z.looseObject({
  type: z.enum(["stdio", "http", "streamable-http"]).optional(),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  cwd: z.string().optional(),
  url: z.string().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().optional(),
  exposure: z.enum(["codemode", "codemode-deferred", "deferred", "direct", "hidden"]).optional(),
  description: z.string().optional(),
  timeout: z.number().optional(),
});
export type McpServerConfig = z.infer<typeof McpServerConfigSchema>;

export const PiAuthProviderStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  oauthName: z.string().optional(),
  isSubscription: z.boolean().optional(),
  supportsApiKey: z.boolean().optional().default(true),
  baseUrl: z.string().optional(),
  category: z.enum(["popular", "china", "cloud", "other"]).optional(),
  authMode: z.enum(["oauth_or_key", "api_key", "env", "none"]),
  envVar: z.string().optional(),
  hasStoredCredential: z.boolean(),
  credentialType: z.enum(["oauth", "api_key"]).optional(),
  maskedKey: z.string().optional(),
  envConfigured: z.boolean(),
  ready: z.boolean(),
  supportsOAuth: z.boolean(),
});
export type PiAuthProviderStatus = z.infer<typeof PiAuthProviderStatusSchema>;

export const PackageCategorySchema = z.enum([
  "all",
  "extension",
  "skill",
  "theme",
  "prompt",
  "package",
]);
export type PackageCategory = z.infer<typeof PackageCategorySchema>;

export const MarketplacePackageSchema = z.object({
  name: z.string(),
  description: z.string(),
  author: z.string(),
  downloads: z.number(),
  downloadsLabel: z.string().optional(),
  publishedAt: z.number(),
  dateLabel: z.string().optional(),
  types: z.array(z.enum(["extension", "skill", "theme", "prompt", "package"])),
  npmUrl: z.string(),
  repoUrl: z.string().optional(),
  piDevUrl: z.string(),
  installed: z.boolean().default(false),
  installSource: z.string().optional(),
});
export type MarketplacePackage = z.infer<typeof MarketplacePackageSchema>;

export const InstalledPackageInfoSchema = z.object({
  source: z.string(),
  scope: z.enum(["user", "project"]),
  name: z.string(),
  resolvedPath: z.string().optional(),
  kind: z.enum(["npm", "git", "local"]),
});
export type InstalledPackageInfo = z.infer<typeof InstalledPackageInfoSchema>;
