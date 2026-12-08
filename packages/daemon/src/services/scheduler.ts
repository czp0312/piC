import crypto from "node:crypto";
import {
  ScheduledRunRecordSchema,
  ScheduledTaskSchema,
  type BotProfile,
  type PermissionMode,
  type ScheduledRunRecord,
  type ScheduledTask,
  type ThinkingLevel,
  type WorkspaceEntry,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import type { PiSessionRuntime } from "../pi/session-runtime.js";

function parseCronField(expr: string, min: number, max: number, isDow = false): Set<number> | null {
  const result = new Set<number>();
  const parts = expr.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  for (const part of parts) {
    const [rangeRaw, stepRaw] = part.split("/");
    const step = stepRaw === undefined ? 1 : Number.parseInt(stepRaw, 10);
    if (!Number.isInteger(step) || step <= 0) return null;

    let start = min;
    let end = max;
    if (rangeRaw && rangeRaw !== "*") {
      if (rangeRaw.includes("-")) {
        const [aRaw, bRaw] = rangeRaw.split("-");
        const a = Number.parseInt(aRaw ?? "", 10);
        const b = Number.parseInt(bRaw ?? "", 10);
        if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) return null;
        start = a;
        end = b;
      } else {
        const single = Number.parseInt(rangeRaw, 10);
        if (!Number.isInteger(single)) return null;
        start = single;
        end = stepRaw !== undefined ? max : single;
      }
    }

    for (let v = start; v <= end; v += step) {
      const normalized = isDow && v === 7 ? 0 : v;
      if (normalized < min || normalized > max) return null;
      result.add(normalized);
    }
  }
  return result.size > 0 ? result : null;
}

export function computeNextCronTimestamp(cronExpr: string, fromDate = new Date()): string | undefined {
  const fields = cronExpr.trim().split(/\s+/);
  if (fields.length !== 5) return undefined;

  const minutes = parseCronField(fields[0]!, 0, 59);
  const hours = parseCronField(fields[1]!, 0, 23);
  const doms = parseCronField(fields[2]!, 1, 31);
  const months = parseCronField(fields[3]!, 1, 12);
  const dows = parseCronField(fields[4]!, 0, 6, true);
  if (!minutes || !hours || !doms || !months || !dows) return undefined;

  const domRestricted = fields[2] !== "*";
  const dowRestricted = fields[4] !== "*";

  const cursor = new Date(fromDate.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  // Search up to 366 days ahead
  const limit = 366 * 24 * 60;
  for (let i = 0; i < limit; i += 1) {
    const month = cursor.getMonth() + 1;
    const dom = cursor.getDate();
    const dow = cursor.getDay();
    const hour = cursor.getHours();
    const minute = cursor.getMinutes();

    const dayMatch =
      domRestricted && dowRestricted
        ? doms.has(dom) || dows.has(dow)
        : doms.has(dom) && dows.has(dow);

    if (months.has(month) && dayMatch && hours.has(hour) && minutes.has(minute)) {
      return cursor.toISOString();
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return undefined;
}

export function computeNextRunAt(task: ScheduledTask, fromDate = new Date()): string | undefined {
  if (!task.enabled || task.status !== "active") return undefined;

  if (task.scheduleKind === "once") {
    if (task.runCount >= (task.maxRuns ?? 1)) return undefined;
    if (!task.runAt) return undefined;
    const targetMs = Date.parse(task.runAt);
    if (!Number.isFinite(targetMs)) return undefined;
    return targetMs > fromDate.getTime() ? new Date(targetMs).toISOString() : task.runAt;
  }

  if (task.scheduleKind === "interval") {
    const mins = Math.max(1, task.intervalMinutes ?? 60);
    return new Date(fromDate.getTime() + mins * 60_000).toISOString();
  }

  return task.cron ? computeNextCronTimestamp(task.cron, fromDate) : undefined;
}

export class SchedulerService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private runningIds = new Set<string>();
  private readonly taskListeners = new Set<(tasks: ScheduledTask[]) => void>();
  private readonly runListeners = new Set<(runs: ScheduledRunRecord[]) => void>();

  constructor(
    private readonly store: ConfigStore,
    private readonly runtime: PiSessionRuntime,
    private readonly callbacks: {
      resolveWorkspace: (id: string) => WorkspaceEntry | undefined;
      getBot: (botId: string) => BotProfile | undefined;
      writeBotPromptFile: (bot: BotProfile) => string | undefined;
      onTasksChanged?: (tasks: ScheduledTask[]) => void;
      onRunsChanged?: (runs: ScheduledRunRecord[]) => void;
    },
  ) {}

  onTasksChanged(listener: (tasks: ScheduledTask[]) => void): () => void {
    this.taskListeners.add(listener);
    return () => this.taskListeners.delete(listener);
  }

  onRunsChanged(listener: (runs: ScheduledRunRecord[]) => void): () => void {
    this.runListeners.add(listener);
    return () => this.runListeners.delete(listener);
  }

  private emitTasks(tasks: ScheduledTask[]): void {
    this.callbacks.onTasksChanged?.(tasks);
    for (const fn of this.taskListeners) fn(tasks);
  }

  private emitRuns(runs: ScheduledRunRecord[]): void {
    this.callbacks.onRunsChanged?.(runs);
    for (const fn of this.runListeners) fn(runs);
  }

  start(): void {
    this.syncEnabled();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  syncEnabled(): void {
    const enabled = this.store.getAppSettings().builtinPlugins?.["pic-scheduler"] !== false;
    if (!enabled) {
      this.stop();
      return;
    }
    if (!this.timer) {
      this.timer = setInterval(() => {
        void this.tick();
      }, 15_000);
    }
  }

  listTasks(): ScheduledTask[] {
    return this.store.getScheduledTasks();
  }

  listRuns(taskId?: string): ScheduledRunRecord[] {
    const runs = this.store.getScheduledRuns();
    return taskId ? runs.filter((r) => r.taskId === taskId) : runs;
  }

  upsertTask(input: {
    id?: string;
    title: string;
    prompt: string;
    enabled?: boolean;
    scheduleKind: ScheduledTask["scheduleKind"];
    cron?: string;
    intervalMinutes?: number;
    runAt?: string;
    delayMinutes?: number;
    recurring?: boolean;
    maxRuns?: number;
    workspaceId?: string;
    cwd?: string;
    noProject?: boolean;
    botId?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    permissionMode?: PermissionMode;
  }): ScheduledTask {
    const now = new Date();
    const nowIso = now.toISOString();
    const tasks = this.store.getScheduledTasks();
    const existing = input.id ? tasks.find((t) => t.id === input.id) : undefined;

    const recurring =
      input.scheduleKind === "once" ? false : (input.recurring ?? existing?.recurring ?? true);
    const resolvedRunAt =
      input.scheduleKind === "once"
        ? input.delayMinutes && input.delayMinutes > 0
          ? new Date(now.getTime() + input.delayMinutes * 60_000).toISOString()
          : input.runAt || existing?.runAt || new Date(now.getTime() + 600_000).toISOString()
        : undefined;

    if (input.scheduleKind === "cron") {
      const cron = (input.cron || existing?.cron || "").trim();
      if (!cron || !computeNextCronTimestamp(cron, now)) {
        throw new Error(`Invalid 5-field cron expression: ${cron || "(empty)"}`);
      }
    }

    const enabled = input.enabled ?? existing?.enabled ?? true;
    const status: ScheduledTask["status"] = enabled ? "active" : "paused";

    const draft = ScheduledTaskSchema.parse({
      id: existing?.id ?? crypto.randomUUID(),
      title: input.title.trim(),
      prompt: input.prompt.trim(),
      enabled,
      status,
      scheduleKind: input.scheduleKind,
      cron: input.scheduleKind === "cron" ? (input.cron || existing?.cron || "0 9 * * *").trim() : undefined,
      intervalMinutes:
        input.scheduleKind === "interval"
          ? Math.max(1, input.intervalMinutes ?? existing?.intervalMinutes ?? 60)
          : undefined,
      runAt: resolvedRunAt,
      recurring,
      maxRuns: recurring ? undefined : (input.maxRuns ?? existing?.maxRuns ?? 1),
      runCount: existing?.runCount ?? 0,
      workspaceId: input.workspaceId === "" ? undefined : input.workspaceId ?? existing?.workspaceId,
      cwd: input.cwd === "" ? undefined : input.cwd ?? existing?.cwd,
      noProject: input.noProject ?? existing?.noProject,
      botId: input.botId === "" ? undefined : input.botId ?? existing?.botId,
      model: input.model === "" ? undefined : input.model ?? existing?.model,
      thinkingLevel: input.thinkingLevel ?? existing?.thinkingLevel,
      permissionMode: input.permissionMode ?? existing?.permissionMode,
      lastRunAt: existing?.lastRunAt,
      lastStatus: existing?.lastStatus,
      lastError: existing?.lastError,
      lastSessionId: existing?.lastSessionId,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });

    const nextRunAt = computeNextRunAt(draft, now);
    const savedTask = ScheduledTaskSchema.parse({ ...draft, nextRunAt });
    const nextList = existing
      ? tasks.map((t) => (t.id === savedTask.id ? savedTask : t))
      : [savedTask, ...tasks];

    this.store.saveScheduledTasks(nextList);
    this.emitTasks(nextList);
    return savedTask;
  }

  toggleTask(taskId: string, enabled: boolean): ScheduledTask {
    const tasks = this.store.getScheduledTasks();
    const existing = tasks.find((t) => t.id === taskId);
    if (!existing) throw new Error(`Scheduled task not found: ${taskId}`);
    const now = new Date();
    const updatedBase = ScheduledTaskSchema.parse({
      ...existing,
      enabled,
      status: enabled ? "active" : "paused",
      updatedAt: now.toISOString(),
    });
    const nextRunAt = computeNextRunAt(updatedBase, now);
    const updated = ScheduledTaskSchema.parse({ ...updatedBase, nextRunAt });
    const nextList = tasks.map((t) => (t.id === taskId ? updated : t));
    this.store.saveScheduledTasks(nextList);
    this.emitTasks(nextList);
    return updated;
  }

  deleteTask(taskId: string): ScheduledTask[] {
    const next = this.store.getScheduledTasks().filter((t) => t.id !== taskId);
    this.store.saveScheduledTasks(next);
    this.emitTasks(next);
    return next;
  }

  async runTaskNow(taskId: string): Promise<ScheduledRunRecord> {
    const task = this.store.getScheduledTasks().find((t) => t.id === taskId);
    if (!task) throw new Error(`Scheduled task not found: ${taskId}`);
    return this.executeTask(task);
  }

  async tick(): Promise<void> {
    if (this.store.getAppSettings().builtinPlugins?.["pic-scheduler"] === false) {
      return;
    }
    const nowMs = Date.now();
    const tasks = this.store.getScheduledTasks();
    for (const task of tasks) {
      if (!task.enabled || task.status !== "active" || !task.nextRunAt) continue;
      if (this.runningIds.has(task.id)) continue;
      const dueMs = Date.parse(task.nextRunAt);
      if (Number.isFinite(dueMs) && dueMs <= nowMs) {
        void this.executeTask(task);
      }
    }
  }

  private async executeTask(task: ScheduledTask): Promise<ScheduledRunRecord> {
    if (this.runningIds.has(task.id)) {
      throw new Error(`Task is already running: ${task.title}`);
    }
    this.runningIds.add(task.id);
    const startedAt = new Date();
    const runId = crypto.randomUUID();

    const bot = task.botId ? this.callbacks.getBot(task.botId) : undefined;
    const appendSystemPromptPath = bot ? this.callbacks.writeBotPromptFile(bot) : undefined;
    const ws = task.noProject
      ? undefined
      : task.workspaceId
        ? this.callbacks.resolveWorkspace(task.workspaceId)
        : bot?.workspaceId
          ? this.callbacks.resolveWorkspace(bot.workspaceId)
          : undefined;
    const cwd = task.cwd || ws?.path;

    const initialRun = ScheduledRunRecordSchema.parse({
      id: runId,
      taskId: task.id,
      taskTitle: task.title,
      ...(bot ? { botId: bot.id } : {}),
      startedAt: startedAt.toISOString(),
      status: "running",
    });

    this.prependRun(initialRun);
    this.patchTask(task.id, {
      lastRunAt: startedAt.toISOString(),
      lastStatus: "running",
      lastError: undefined,
    });

    try {
      const res = await this.runtime.runHeadlessPrompt({
        cwd,
        prompt: task.prompt,
        model: task.model || bot?.model,
        thinkingLevel: task.thinkingLevel || bot?.thinkingLevel,
        permissionMode: task.permissionMode || bot?.permissionMode || "full",
        appendSystemPromptPath,
        name: `定时 · ${task.title}`,
      });

      const finishedAt = new Date();
      const finishedRun = ScheduledRunRecordSchema.parse({
        ...initialRun,
        sessionId: res.sessionId,
        sessionFile: res.sessionFile,
        finishedAt: finishedAt.toISOString(),
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        status: "success",
        outputPreview: res.outputText.slice(0, 400),
      });
      this.replaceRun(finishedRun);

      const currentTask = this.store.getScheduledTasks().find((t) => t.id === task.id) ?? task;
      const nextCount = currentTask.runCount + 1;
      const exhausted = !currentTask.recurring && nextCount >= (currentTask.maxRuns ?? 1);
      const updatedTaskDraft = ScheduledTaskSchema.parse({
        ...currentTask,
        runCount: nextCount,
        enabled: exhausted ? false : currentTask.enabled,
        status: exhausted ? "completed" : currentTask.status,
        lastRunAt: finishedAt.toISOString(),
        lastStatus: "success",
        lastError: undefined,
        lastSessionId: res.sessionId,
        updatedAt: finishedAt.toISOString(),
      });
      this.patchTask(task.id, {
        runCount: updatedTaskDraft.runCount,
        enabled: updatedTaskDraft.enabled,
        status: updatedTaskDraft.status,
        lastRunAt: updatedTaskDraft.lastRunAt,
        lastStatus: "success",
        lastError: undefined,
        lastSessionId: res.sessionId,
        nextRunAt: computeNextRunAt(updatedTaskDraft, finishedAt),
      });
      return finishedRun;
    } catch (err) {
      const finishedAt = new Date();
      const errorMsg = err instanceof Error ? err.message : String(err);
      const failedRun = ScheduledRunRecordSchema.parse({
        ...initialRun,
        finishedAt: finishedAt.toISOString(),
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        status: "error",
        error: errorMsg,
      });
      this.replaceRun(failedRun);

      const currentTask = this.store.getScheduledTasks().find((t) => t.id === task.id) ?? task;
      const updatedTaskDraft = ScheduledTaskSchema.parse({
        ...currentTask,
        lastRunAt: finishedAt.toISOString(),
        lastStatus: "error",
        lastError: errorMsg,
        updatedAt: finishedAt.toISOString(),
      });
      this.patchTask(task.id, {
        lastRunAt: finishedAt.toISOString(),
        lastStatus: "error",
        lastError: errorMsg,
        nextRunAt: computeNextRunAt(updatedTaskDraft, finishedAt),
      });
      return failedRun;
    } finally {
      this.runningIds.delete(task.id);
    }
  }

  private prependRun(run: ScheduledRunRecord): void {
    const runs = [run, ...this.store.getScheduledRuns()].slice(0, 200);
    this.store.saveScheduledRuns(runs);
    this.emitRuns(runs);
  }

  private replaceRun(run: ScheduledRunRecord): void {
    const runs = this.store.getScheduledRuns().map((r) => (r.id === run.id ? run : r));
    this.store.saveScheduledRuns(runs);
    this.emitRuns(runs);
  }

  private patchTask(taskId: string, patch: Partial<ScheduledTask>): void {
    const tasks = this.store.getScheduledTasks();
    const next = tasks.map((t) =>
      t.id === taskId ? ScheduledTaskSchema.parse({ ...t, ...patch, updatedAt: new Date().toISOString() }) : t,
    );
    this.store.saveScheduledTasks(next);
    this.emitTasks(next);
  }
}
