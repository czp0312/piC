import { z } from "zod";
import { PermissionModeSchema, ThinkingLevelSchema } from "./pi.js";

export const BuiltinPluginIdSchema = z.enum([
  "pic-modes",
  "pic-hooks",
  "pic-scheduler",
  "pic-bots",
  "pic-auto-title",
]);
export type BuiltinPluginId = z.infer<typeof BuiltinPluginIdSchema>;

export const BUILTIN_PLUGIN_IDS: readonly BuiltinPluginId[] = [
  "pic-modes",
  "pic-hooks",
  "pic-scheduler",
  "pic-bots",
  "pic-auto-title",
] as const;

export const DEFAULT_BUILTIN_PLUGINS: Record<string, boolean> = {
  "pic-modes": true,
  "pic-hooks": true,
  "pic-scheduler": true,
  "pic-bots": true,
  "pic-auto-title": true,
};

export interface BuiltinPluginMeta {
  id: BuiltinPluginId;
  kind: "pi-extension" | "daemon-plugin";
}

export const BUILTIN_PLUGIN_META: BuiltinPluginMeta[] = [
  { id: "pic-modes", kind: "pi-extension" },
  { id: "pic-hooks", kind: "pi-extension" },
  { id: "pic-scheduler", kind: "daemon-plugin" },
  { id: "pic-bots", kind: "daemon-plugin" },
  { id: "pic-auto-title", kind: "daemon-plugin" },
];

export const ScheduledTaskKindSchema = z.enum(["cron", "interval", "once"]);
export type ScheduledTaskKind = z.infer<typeof ScheduledTaskKindSchema>;

export const ScheduledTaskStatusSchema = z.enum(["active", "paused", "completed"]);
export type ScheduledTaskStatus = z.infer<typeof ScheduledTaskStatusSchema>;

export const ScheduledRunStatusSchema = z.enum(["running", "success", "error"]);
export type ScheduledRunStatus = z.infer<typeof ScheduledRunStatusSchema>;

export const ScheduledTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  prompt: z.string().min(1),
  enabled: z.boolean().default(true),
  status: ScheduledTaskStatusSchema.default("active"),
  scheduleKind: ScheduledTaskKindSchema.default("cron"),
  cron: z.string().optional(),
  intervalMinutes: z.number().int().min(1).max(10080).optional(),
  runAt: z.string().optional(),
  recurring: z.boolean().default(true),
  maxRuns: z.number().int().positive().optional(),
  runCount: z.number().int().nonnegative().default(0),
  workspaceId: z.string().optional(),
  cwd: z.string().optional(),
  noProject: z.boolean().optional(),
  botId: z.string().optional(),
  model: z.string().optional(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  permissionMode: PermissionModeSchema.optional(),
  nextRunAt: z.string().optional(),
  lastRunAt: z.string().optional(),
  lastStatus: ScheduledRunStatusSchema.optional(),
  lastError: z.string().optional(),
  lastSessionId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ScheduledTask = z.infer<typeof ScheduledTaskSchema>;

export const ScheduledRunRecordSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  taskTitle: z.string(),
  botId: z.string().optional(),
  sessionId: z.string().optional(),
  sessionFile: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  status: ScheduledRunStatusSchema,
  outputPreview: z.string().optional(),
  error: z.string().optional(),
});
export type ScheduledRunRecord = z.infer<typeof ScheduledRunRecordSchema>;

export const BotPortraitSchema = z.enum([
  "bean",
  "square",
  "cushion",
  "bun",
  "diamond",
  "arch",
  "riverStone",
  "pudding",
]);
export type BotPortrait = z.infer<typeof BotPortraitSchema>;

export const BOT_PORTRAIT_CHOICES: readonly BotPortrait[] = [
  "bean",
  "square",
  "cushion",
  "bun",
  "diamond",
  "arch",
  "riverStone",
  "pudding",
] as const;

export const BotMemoryCategorySchema = z.enum([
  "preferences",
  "facts",
  "events",
  "experience",
  "rules",
]);
export type BotMemoryCategory = z.infer<typeof BotMemoryCategorySchema>;

export const BotMemoryItemSchema = z.object({
  id: z.string().min(1),
  category: BotMemoryCategorySchema.default("facts"),
  summary: z.string().min(1),
  detail: z.string().default(""),
  importance: z.number().int().min(1).max(5).default(3),
  pinned: z.boolean().default(false),
  archived: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BotMemoryItem = z.infer<typeof BotMemoryItemSchema>;

export const BotSkillItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  body: z.string().default(""),
  enabled: z.boolean().default(true),
  updatedAt: z.string(),
});
export type BotSkillItem = z.infer<typeof BotSkillItemSchema>;

export const BotProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().default(""),
  portrait: BotPortraitSchema.default("bean"),
  color: z.string().default("#83CBAC"),
  delegationNote: z.string().default(""),
  primary: z.boolean().default(false),
  memoryEnabled: z.boolean().default(true),
  workspaceId: z.string().optional(),
  model: z.string().optional(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  permissionMode: PermissionModeSchema.optional(),
  mainSessionId: z.string().optional(),
  mainSessionFile: z.string().optional(),
  sessionIds: z.array(z.string()).default([]),
  memories: z.array(BotMemoryItemSchema).default([]),
  skills: z.array(BotSkillItemSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BotProfile = z.infer<typeof BotProfileSchema>;
