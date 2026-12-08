import { z } from "zod";
import { DEFAULT_BUILTIN_PLUGINS } from "./automation.js";
import { PermissionModeSchema, WorkflowModeSchema } from "./pi.js";

export const LocalePreferenceSchema = z.enum(["system", "zh-CN", "en-US"]);
export type LocalePreference = z.infer<typeof LocalePreferenceSchema>;

export const ThemeModeSchema = z.enum(["system", "light", "dark"]);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const ContextIndicatorStyleSchema = z.enum(["ring", "pie", "bar", "pill", "hidden"]);
export type ContextIndicatorStyle = z.infer<typeof ContextIndicatorStyleSchema>;

export const ContextIndicatorModeSchema = z.enum(["remaining", "used"]);
export type ContextIndicatorMode = z.infer<typeof ContextIndicatorModeSchema>;

export const ThemeEdgesSchema = z.enum(["highlight", "surface"]);
export type ThemeEdges = z.infer<typeof ThemeEdgesSchema>;

export const ThemeSchemeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  builtin: z.boolean().default(false),
  accent: z.string(),
  canvasLight: z.string(),
  canvasDark: z.string(),
  textLight: z.string(),
  textDark: z.string(),
  codeLight: z.string(),
  codeDark: z.string(),
  edges: ThemeEdgesSchema.default("highlight"),
});
export type ThemeScheme = z.infer<typeof ThemeSchemeSchema>;

export const BrowserControlSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  cdpUrl: z.string().default("http://127.0.0.1:9222"),
  allowInsecureCerts: z.boolean().default(false),
  preferHeadless: z.boolean().default(false),
});
export type BrowserControlSettings = z.infer<typeof BrowserControlSettingsSchema>;

export const ComputerControlSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  confirmationPolicy: z.enum(["always_ask", "destructive_only", "trusted"]).default("always_ask"),
  captureScale: z.number().min(0.5).max(2).default(1),
});
export type ComputerControlSettings = z.infer<typeof ComputerControlSettingsSchema>;

export const MobileAccessSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  listenLan: z.boolean().default(false),
  port: z.number().int().min(1024).max(65535).default(6789),
  relayUrl: z.string().default(""),
  requirePassword: z.boolean().default(true),
  hasPassword: z.boolean().default(false),
});
export type MobileAccessSettings = z.infer<typeof MobileAccessSettingsSchema>;

export const AboutLinksSettingsSchema = z.object({
  githubUrl: z.string().default("https://github.com/czp0312/piC"),
  docsUrl: z.string().default("https://pi.dev"),
  communityLinks: z
    .array(
      z.object({
        label: z.string(),
        url: z.string(),
        kind: z.enum(["discord", "wechat", "qq", "telegram", "github", "web"]).default("web"),
      }),
    )
    .default([
      { label: "piC GitHub Repository", url: "https://github.com/czp0312/piC", kind: "github" },
      { label: "Pi Community & Packages", url: "https://pi.dev/packages", kind: "web" },
      { label: "Pi GitHub Discussions", url: "https://github.com/earendil-works/pi", kind: "github" },
    ]),
});
export type AboutLinksSettings = z.infer<typeof AboutLinksSettingsSchema>;

export const UpdateSettingsSchema = z.object({
  autoCheck: z.boolean().default(true),
  autoUpdatePiCli: z.boolean().default(false),
  autoUpdateApp: z.boolean().default(false),
  checkIntervalHours: z.number().int().min(1).max(168).default(12),
});
export type UpdateSettings = z.infer<typeof UpdateSettingsSchema>;

export interface DetectedOptionItem {
  value: string;
  label: string;
  description?: string;
  source?: string;
  version?: string;
}

export interface DetectedEnvironment {
  platform: string;
  detectedAt: string;
  piCandidates: DetectedOptionItem[];
  workspaceCandidates: DetectedOptionItem[];
  shellCandidates: DetectedOptionItem[];
  shellPrefixPresets: DetectedOptionItem[];
  detectedHttpProxy?: string;
}

export interface UpdateReleaseAsset {
  name: string;
  url: string;
  size: number;
}

export type UpdateComponentState =
  | "idle"
  | "checking"
  | "available"
  | "updating"
  | "downloaded"
  | "up-to-date"
  | "error";

export interface UpdateComponentStatus {
  currentVersion: string | null;
  latestVersion: string | null;
  hasUpdate: boolean;
  state: UpdateComponentState;
  releaseUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  asset?: UpdateReleaseAsset;
  downloadedPath?: string;
  lastOutput?: string;
  error?: string;
}

export interface UpdateStatusSnapshot {
  checkedAt?: string;
  piCli: UpdateComponentStatus;
  app: UpdateComponentStatus;
}

export const ModelRolesSettingsSchema = z.object({
  titleModel: z.string().default(""),
  imageGenModel: z.string().default(""),
  imageGenTimeoutMin: z.number().int().min(1).max(60).default(5),
  compactModel: z.string().default(""),
  fastModel: z.string().default(""),
  subagentDefaultModel: z.string().default(""),
});
export type ModelRolesSettings = z.infer<typeof ModelRolesSettingsSchema>;

export const MarketIndexSourceTypeSchema = z.enum([
  "skills-sh",
  "mcp-registry",
  "github-repo",
  "json-url",
  "curated",
]);
export type MarketIndexSourceType = z.infer<typeof MarketIndexSourceTypeSchema>;

export const MarketIndexSourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["skills", "mcp"]),
  type: MarketIndexSourceTypeSchema,
  url: z.string().default(""),
  enabled: z.boolean().default(true),
  builtin: z.boolean().default(false),
  description: z.string().optional(),
});
export type MarketIndexSource = z.infer<typeof MarketIndexSourceSchema>;

export const DEFAULT_SKILL_MARKET_SOURCES: MarketIndexSource[] = [
  {
    id: "skills-sh-top",
    name: "skills.sh Global Top",
    kind: "skills",
    type: "skills-sh",
    url: "https://www.skills.sh",
    enabled: true,
    builtin: true,
    description: "Top 600+ most installed & trending agent skills from skills.sh",
  },
  {
    id: "gh-anthropics-skills",
    name: "anthropics/skills",
    kind: "skills",
    type: "github-repo",
    url: "anthropics/skills",
    enabled: true,
    builtin: true,
    description: "Official Anthropic Agent Skills repository",
  },
  {
    id: "gh-vercel-agent-skills",
    name: "vercel-labs/agent-skills",
    kind: "skills",
    type: "github-repo",
    url: "vercel-labs/agent-skills",
    enabled: true,
    builtin: true,
    description: "Official Vercel Labs Agent Skills",
  },
  {
    id: "gh-obra-superpowers",
    name: "obra/superpowers",
    kind: "skills",
    type: "github-repo",
    url: "obra/superpowers",
    enabled: true,
    builtin: true,
    description: "High-star community engineering workflow skills",
  },
  {
    id: "curated-skills",
    name: "piC Curated Top Skills",
    kind: "skills",
    type: "curated",
    url: "builtin://skills",
    enabled: true,
    builtin: true,
    description: "Verified high-star skills available offline",
  },
];

export const DEFAULT_MCP_MARKET_SOURCES: MarketIndexSource[] = [
  {
    id: "mcp-official-registry",
    name: "Official MCP Registry",
    kind: "mcp",
    type: "mcp-registry",
    url: "https://registry.modelcontextprotocol.io/v0/servers",
    enabled: true,
    builtin: true,
    description: "Official Model Context Protocol live server registry",
  },
  {
    id: "gh-mcp-official-servers",
    name: "modelcontextprotocol/servers",
    kind: "mcp",
    type: "github-repo",
    url: "modelcontextprotocol/servers",
    enabled: true,
    builtin: true,
    description: "Official MCP reference servers repository on GitHub",
  },
  {
    id: "curated-mcp",
    name: "piC Curated Top MCP",
    kind: "mcp",
    type: "curated",
    url: "builtin://mcp",
    enabled: true,
    builtin: true,
    description: "Verified popular & official MCP servers available offline",
  },
];

export const AppSettingsSchema = z.object({
  locale: LocalePreferenceSchema.default("system"),
  themeMode: ThemeModeSchema.default("system"),
  themeId: z.string().default("claude"),
  customThemes: z.array(ThemeSchemeSchema).default([]),
  uiFontFamily: z.string().default("system"),
  codeFontFamily: z.string().default("system"),
  fontScale: z.number().min(0.85).max(1.3).default(1),
  codeFontSize: z.number().min(11).max(20).default(13),
  showLineNumbers: z.boolean().default(true),
  wrapCodeLines: z.boolean().default(false),
  motion: z.enum(["full", "reduced"]).default("full"),
  homeLayout: z.enum(["studio", "classic"]).default("studio"),
  contextIndicatorStyle: ContextIndicatorStyleSchema.default("ring"),
  contextIndicatorMode: ContextIndicatorModeSchema.default("remaining"),
  defaultPermissionMode: PermissionModeSchema.default("auto"),
  defaultWorkflowMode: WorkflowModeSchema.default("default"),
  piBinaryPath: z.string().default(""),
  defaultWorkspace: z.string().default(""),
  closeToTray: z.boolean().default(false),
  notificationsEnabled: z.boolean().default(true),
  memoryEnabled: z.boolean().default(true),
  builtinPlugins: z.record(z.string(), z.boolean()).default(DEFAULT_BUILTIN_PLUGINS),
  skillMarketSources: z.array(MarketIndexSourceSchema).default(DEFAULT_SKILL_MARKET_SOURCES),
  mcpMarketSources: z.array(MarketIndexSourceSchema).default(DEFAULT_MCP_MARKET_SOURCES),
  modelRoles: ModelRolesSettingsSchema.default({
    titleModel: "",
    imageGenModel: "",
    imageGenTimeoutMin: 5,
    compactModel: "",
    fastModel: "",
    subagentDefaultModel: "",
  }),
  browserControl: BrowserControlSettingsSchema.default({
    enabled: false,
    cdpUrl: "http://127.0.0.1:9222",
    allowInsecureCerts: false,
    preferHeadless: false,
  }),
  computerControl: ComputerControlSettingsSchema.default({
    enabled: false,
    confirmationPolicy: "always_ask",
    captureScale: 1,
  }),
  mobileAccess: MobileAccessSettingsSchema.default({
    enabled: false,
    listenLan: false,
    port: 6789,
    relayUrl: "",
    requirePassword: true,
    hasPassword: false,
  }),
  aboutLinks: AboutLinksSettingsSchema.default({
    githubUrl: "https://github.com/czp0312/piC",
    docsUrl: "https://pi.dev",
    communityLinks: [
      { label: "piC GitHub Repository", url: "https://github.com/czp0312/piC", kind: "github" },
      { label: "Pi Community & Packages", url: "https://pi.dev/packages", kind: "web" },
      { label: "Pi GitHub Discussions", url: "https://github.com/earendil-works/pi", kind: "github" },
    ],
  }),
  updates: UpdateSettingsSchema.default({
    autoCheck: true,
    autoUpdatePiCli: false,
    autoUpdateApp: false,
    checkIntervalHours: 12,
  }),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const WorkspaceHostKindSchema = z.enum(["local", "ssh", "wsl", "docker"]);
export type WorkspaceHostKind = z.infer<typeof WorkspaceHostKindSchema>;

export const RemoteConnectionStatusSchema = z.enum(["online", "connecting", "offline", "error"]);
export type RemoteConnectionStatus = z.infer<typeof RemoteConnectionStatusSchema>;

export const WorkspaceEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  hostKind: WorkspaceHostKindSchema.default("local"),
  remoteDeviceId: z.string().optional(),
  deviceLabel: z.string().optional(),
  pinned: z.boolean().default(false),
  archived: z.boolean().default(false),
  lastOpenedAt: z.string(),
  trusted: z.boolean().default(true),
});
export type WorkspaceEntry = z.infer<typeof WorkspaceEntrySchema>;

export const RemoteDeviceRuntimeStatusSchema = z.object({
  deviceId: z.string(),
  status: RemoteConnectionStatusSchema,
  piVersion: z.string().optional(),
  error: z.string().optional(),
  checkedAt: z.string(),
});
export type RemoteDeviceRuntimeStatus = z.infer<typeof RemoteDeviceRuntimeStatusSchema>;

export const DirectoryEntrySchema = z.object({
  name: z.string(),
  path: z.string(),
  isDirectory: z.boolean(),
  size: z.number().optional(),
});
export type DirectoryEntry = z.infer<typeof DirectoryEntrySchema>;

export const RemoteDeviceProfileSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string(),
    name: z.string(),
    kind: z.literal("ssh"),
    host: z.string(),
    port: z.number().int().min(1).max(65535).default(22),
    username: z.string().optional(),
    identityFile: z.string().optional(),
    remotePiPath: z.string().default("pi"),
    remoteCwd: z.string().default("~"),
  }),
  z.object({
    id: z.string(),
    name: z.string(),
    kind: z.literal("wsl"),
    distro: z.string(),
    remotePiPath: z.string().default("pi"),
    remoteCwd: z.string().default("~"),
  }),
  z.object({
    id: z.string(),
    name: z.string(),
    kind: z.literal("docker"),
    containerOrImage: z.string(),
    mode: z.enum(["exec", "run"]).default("exec"),
    workdir: z.string().default("/workspace"),
    mountHostCwd: z.boolean().default(true),
    remotePiPath: z.string().default("pi"),
  }),
]);
export type RemoteDeviceProfile = z.infer<typeof RemoteDeviceProfileSchema>;

export const ShortcutBindingSchema = z.object({
  commandId: z.string(),
  labelKey: z.string(),
  keys: z.string(),
  defaultKeys: z.string(),
  scope: z.enum(["global", "chat", "navigation"]),
});
export type ShortcutBinding = z.infer<typeof ShortcutBindingSchema>;

export const SubagentProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  scope: z.enum(["user", "project"]).default("user"),
  model: z.string().optional(),
  thinkingLevel: z.enum(["off", "minimal", "low", "medium", "high", "xhigh", "max"]).optional(),
  tools: z.array(z.string()).default(["read", "grep", "find", "ls"]),
  systemPrompt: z.string().default(""),
  includeAgentsMd: z.boolean().default(true),
  color: z.string().default("#d97757"),
});
export type SubagentProfile = z.infer<typeof SubagentProfileSchema>;

export const HookRuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean().default(true),
  event: z.enum(["tool_call", "tool_result", "before_agent_start", "session_start", "turn_end"]),
  matcher: z.string().default("*"),
  action: z.enum(["confirm", "block", "notify", "shell"]),
  payload: z.string().default(""),
});
export type HookRule = z.infer<typeof HookRuleSchema>;

export const SkillEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  scope: z.enum(["user", "project", "agents", "package"]),
  filePath: z.string(),
  dirPath: z.string(),
  disableModelInvocation: z.boolean().default(false),
  license: z.string().optional(),
  content: z.string().optional(),
});
export type SkillEntry = z.infer<typeof SkillEntrySchema>;

export const CommandTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  argumentHint: z.string().optional(),
  scope: z.enum(["user", "project"]),
  filePath: z.string(),
  body: z.string(),
});
export type CommandTemplate = z.infer<typeof CommandTemplateSchema>;

export const MemoryEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  scope: z.enum(["user", "project"]),
  filePath: z.string(),
  content: z.string(),
  updatedAt: z.string(),
});
export type MemoryEntry = z.infer<typeof MemoryEntrySchema>;

export const MarketplaceSkillSchema = z.object({
  id: z.string(),
  skillId: z.string(),
  name: z.string(),
  source: z.string(),
  description: z.string(),
  category: z.enum(["dev", "docs", "design", "productivity"]).default("dev"),
  installs: z.number().default(0),
  isOfficial: z.boolean().default(false),
  repoUrl: z.string().optional(),
  skillPath: z.string().optional(),
  indexSource: z.string().optional(),
  installed: z.boolean().optional(),
});
export type MarketplaceSkill = z.infer<typeof MarketplaceSkillSchema>;

export const MarketplaceMcpInputSchema = z.object({
  name: z.string(),
  label: z.string(),
  description: z.string().optional(),
  kind: z.enum(["env", "header", "arg"]),
  secret: z.boolean().optional(),
  required: z.boolean().optional(),
  defaultValue: z.string().optional(),
  placeholder: z.string().optional(),
});
export type MarketplaceMcpInput = z.infer<typeof MarketplaceMcpInputSchema>;

export const MarketplaceMcpServerSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.enum(["dev", "search", "docs", "database", "productivity"]).default("dev"),
  transport: z.enum(["http", "stdio"]),
  url: z.string().optional(),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  homepage: z.string().optional(),
  isOfficial: z.boolean().optional(),
  publisher: z.string().optional(),
  indexSource: z.string().optional(),
  inputs: z.array(MarketplaceMcpInputSchema).optional(),
  installed: z.boolean().optional(),
});
export type MarketplaceMcpServer = z.infer<typeof MarketplaceMcpServerSchema>;

export const UsageStatsReportSchema = z.object({
  range: z.enum(["7d", "30d", "90d", "all"]),
  generatedAt: z.string(),
  summary: z.object({
    totalSessions: z.number(),
    totalMessages: z.number(),
    totalTokens: z.number(),
    inputTokens: z.number(),
    outputTokens: z.number(),
    cacheReadTokens: z.number(),
    cacheWriteTokens: z.number(),
    cacheHitRate: z.number(),
    totalCostUsd: z.number(),
    totalToolCalls: z.number(),
    toolErrorRate: z.number(),
    activeDays: z.number(),
  }),
  heatmap: z.array(
    z.object({
      date: z.string(),
      tokens: z.number(),
      messages: z.number(),
      cost: z.number().default(0),
      toolCalls: z.number(),
    }),
  ),
  yearHeatmap: z
    .object({
      from: z.string(),
      to: z.string(),
      days: z.array(
        z.object({
          date: z.string(),
          tokens: z.number(),
          messages: z.number(),
          cost: z.number().default(0),
          toolCalls: z.number(),
        }),
      ),
    })
    .optional(),
  dailyTrend: z.array(
    z.object({
      date: z.string(),
      input: z.number(),
      output: z.number(),
      cacheRead: z.number(),
      total: z.number(),
      cost: z.number(),
    }),
  ),
  modelBreakdown: z.array(
    z.object({
      model: z.string(),
      provider: z.string(),
      tokens: z.number(),
      cost: z.number(),
      messages: z.number(),
    }),
  ),
  toolBreakdown: z.array(
    z.object({
      toolName: z.string(),
      calls: z.number(),
      errors: z.number(),
      successRate: z.number(),
      avgDurationMs: z.number(),
    }),
  ),
});
export type UsageStatsReport = z.infer<typeof UsageStatsReportSchema>;
