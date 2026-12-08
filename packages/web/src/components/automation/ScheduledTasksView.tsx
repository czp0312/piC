import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  ALL_THINKING_LEVELS,
  type PermissionMode,
  type ScheduledTaskKind,
  type ThinkingLevel,
} from "@pic/protocol";
import { formatMsg } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../common/BrandMark.js";
import { ModelSelector } from "../common/ModelSelector.js";
import { SegmentedControl } from "../common/SegmentedControl.js";
import { SelectDropdown } from "../common/SelectDropdown.js";

export function ScheduledTasksView() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const tasks = useAppStore((s) => s.scheduledTasks);
  const runs = useAppStore((s) => s.scheduledRuns);
  const workspaces = useAppStore((s) => s.workspaces);
  const bots = useAppStore((s) => s.bots);
  const availableModels = useAppStore((s) => s.availableModels);

  const closeSettings = useAppStore((s) => s.closeSettings);
  const upsertScheduledTask = useAppStore((s) => s.upsertScheduledTask);
  const toggleScheduledTask = useAppStore((s) => s.toggleScheduledTask);
  const deleteScheduledTask = useAppStore((s) => s.deleteScheduledTask);
  const runScheduledTaskNow = useAppStore((s) => s.runScheduledTaskNow);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const openSettings = useAppStore((s) => s.openSettings);
  const pushToast = useAppStore((s) => s.pushToast);

  const [selectedId, setSelectedId] = useState<string | null>(tasks[0]?.id ?? null);
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [scheduleKind, setScheduleKind] = useState<ScheduledTaskKind>("cron");
  const [cron, setCron] = useState("0 9 * * 1-5");
  const [intervalMinutes, setIntervalMinutes] = useState("60");
  const [delayMinutes, setDelayMinutes] = useState("10");
  const [workspaceId, setWorkspaceId] = useState("");
  const [botId, setBotId] = useState("");
  const [model, setModel] = useState("");
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>("medium");
  const [permissionMode, setPermissionMode] = useState<PermissionMode>("full");
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);

  const selectedTask = tasks.find((t) => t.id === selectedId);
  const pluginEnabled = appSettings.builtinPlugins?.["pic-scheduler"] !== false;

  useEffect(() => {
    if (!selectedTask) return;
    setTitle(selectedTask.title);
    setPrompt(selectedTask.prompt);
    setScheduleKind(selectedTask.scheduleKind);
    setCron(selectedTask.cron || "0 9 * * 1-5");
    setIntervalMinutes(String(selectedTask.intervalMinutes ?? 60));
    setWorkspaceId(selectedTask.workspaceId ?? "");
    setBotId(selectedTask.botId ?? "");
    setModel(selectedTask.model ?? "");
    setThinkingLevel(selectedTask.thinkingLevel ?? "medium");
    setPermissionMode(selectedTask.permissionMode ?? "full");
  }, [selectedTask?.id]);

  function startNewDraft() {
    setSelectedId(null);
    setTitle("");
    setPrompt("");
    setScheduleKind("cron");
    setCron("0 9 * * 1-5");
    setIntervalMinutes("60");
    setDelayMinutes("10");
    setWorkspaceId("");
    setBotId("");
    setModel("");
    setThinkingLevel("medium");
    setPermissionMode("full");
  }

  async function handleSave() {
    if (!title.trim() || !prompt.trim()) {
      pushToast(msg.scheduled.titleRequired, "warning");
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertScheduledTask({
        id: selectedTask?.id,
        title: title.trim(),
        prompt: prompt.trim(),
        scheduleKind,
        cron: scheduleKind === "cron" ? cron.trim() : undefined,
        intervalMinutes:
          scheduleKind === "interval" ? Math.max(1, Number(intervalMinutes) || 60) : undefined,
        delayMinutes:
          scheduleKind === "once" ? Math.max(1, Number(delayMinutes) || 10) : undefined,
        recurring: scheduleKind !== "once",
        workspaceId,
        noProject: !workspaceId,
        botId,
        model,
        thinkingLevel,
        permissionMode,
      });
      setSelectedId(saved.id);
      pushToast(msg.scheduled.savedToast, "info");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow(taskId: string) {
    setRunningId(taskId);
    try {
      await runScheduledTaskNow(taskId);
      pushToast(msg.scheduled.triggeredToast, "info");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setRunningId(null);
    }
  }

  const activeWorkspaces = workspaces.filter((w) => !w.archived);
  const taskRuns = selectedTask ? runs.filter((r) => r.taskId === selectedTask.id) : runs;

  return (
    <div className="macos-floating-panel flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="hairline-b flex h-11 shrink-0 items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-2.5 text-[13px]">
          <button
            type="button"
            onClick={closeSettings}
            className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{msg.settings.backToChat}</span>
          </button>
          <span style={{ color: "var(--text-caption)" }}>/</span>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {msg.scheduled.title}
          </span>
        </div>

        <button
          type="button"
          onClick={startNewDraft}
          className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium"
          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{msg.scheduled.newTask}</span>
        </button>
      </header>

      {!pluginEnabled && (
        <div
          className="flex items-center justify-between gap-3 px-4 py-2 text-[12px]"
          style={{ background: "var(--pi-gold-tint)", color: "var(--pi-gold-ink)" }}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{msg.scheduled.pluginDisabledNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => openSettings("plugins")}
            className="underline"
          >
            {msg.settings.sections.plugins}
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Task List */}
        <aside
          className="hairline-r flex w-72 shrink-0 flex-col overflow-y-auto p-3"
          style={{ background: "var(--bg-sidebar)" }}
        >
          {tasks.length === 0 ? (
            <div
              className="rounded-2xl p-4 text-center text-[12px]"
              style={{ border: "1px dashed var(--border-2)", color: "var(--text-tertiary)" }}
            >
              {msg.scheduled.empty}
            </div>
          ) : (
            <div className="space-y-1.5">
              {tasks.map((task) => {
                const selected = selectedId === task.id;
                const isRunning = runningId === task.id || task.lastStatus === "running";
                return (
                  <div
                    key={task.id}
                    onClick={() => setSelectedId(task.id)}
                    className="pic-pressable cursor-pointer rounded-xl p-2.5 transition-colors hover:bg-[var(--hover-bg)]"
                    style={{
                      background: selected ? "var(--bg-surface-1)" : undefined,
                      border: selected ? "1px solid var(--border-1)" : "1px solid transparent",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
                        {task.title}
                      </span>
                      <div onClick={(e) => e.stopPropagation()}>
                        <ToggleSwitch
                          checked={task.enabled}
                          onChange={(next) => void toggleScheduledTask(task.id, next)}
                        />
                      </div>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                      <span className="truncate font-mono">
                        {task.scheduleKind === "cron"
                          ? task.cron
                          : task.scheduleKind === "interval"
                            ? `${task.intervalMinutes}m`
                            : msg.scheduled.kindOnce}
                      </span>
                      <span>
                        {isRunning
                          ? msg.scheduled.statusRunning
                          : task.status === "completed"
                            ? msg.scheduled.statusCompleted
                            : task.enabled
                              ? msg.scheduled.statusActive
                              : msg.scheduled.statusPaused}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Editor & Run History */}
        <main className="pic-scroll-stable flex-1 overflow-y-auto p-6">
          <div className="pic-view-enter mx-auto max-w-3xl space-y-5">
            <SettingsCard
              title={selectedTask ? selectedTask.title : msg.scheduled.newTask}
              description={msg.scheduled.subtitle}
              actions={
                <div className="flex items-center gap-2">
                  {selectedTask && (
                    <>
                      <button
                        type="button"
                        disabled={runningId === selectedTask.id}
                        onClick={() => void handleRunNow(selectedTask.id)}
                        className="macos-pill-btn flex items-center gap-1 px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--pi-blue-strong)" }}
                      >
                        {runningId === selectedTask.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{msg.scheduled.runNow}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteScheduledTask(selectedTask.id);
                          startNewDraft();
                        }}
                        title={msg.scheduled.deleteTask}
                        className="macos-pill-btn flex h-8 w-8 items-center justify-center hover:bg-[var(--hover-bg)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--status-error)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="macos-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-50"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{msg.scheduled.saveTask}</span>
                  </button>
                </div>
              }
            >
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.scheduled.taskTitle}
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={msg.scheduled.titlePlaceholder}
                    className="pic-input-shell w-full rounded-xl px-3 py-2 text-[13px]"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.scheduled.promptLabel}
                  </label>
                  <textarea
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={msg.scheduled.promptPlaceholder}
                    className="pic-input-shell w-full rounded-xl p-3 text-[12.5px]"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div className="space-y-3 rounded-xl p-3.5" style={{ background: "var(--bg-surface-2)" }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SegmentedControl<ScheduledTaskKind>
                      value={scheduleKind}
                      onChange={setScheduleKind}
                      options={[
                        { value: "cron", label: msg.scheduled.kindCron },
                        { value: "interval", label: msg.scheduled.kindInterval },
                        { value: "once", label: msg.scheduled.kindOnce },
                      ]}
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: msg.scheduled.preset15m, kind: "interval" as const, interval: "15" },
                        { label: msg.scheduled.presetHourly, kind: "cron" as const, cron: "0 * * * *" },
                        { label: msg.scheduled.presetDaily9, kind: "cron" as const, cron: "0 9 * * *" },
                        { label: msg.scheduled.presetWeekday9, kind: "cron" as const, cron: "0 9 * * 1-5" },
                        { label: msg.scheduled.presetIn10m, kind: "once" as const, delay: "10" },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => {
                            setScheduleKind(p.kind);
                            if (p.cron) setCron(p.cron);
                            if (p.interval) setIntervalMinutes(p.interval);
                            if (p.delay) setDelayMinutes(p.delay);
                          }}
                          className="macos-pill-btn px-2.5 py-1 text-[11px] hover:bg-[var(--bg-overlay)]"
                          style={{ border: "0.5px solid var(--border-2)", color: "var(--text-secondary)" }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {scheduleKind === "cron" && (
                    <div>
                      <input
                        value={cron}
                        onChange={(e) => setCron(e.target.value)}
                        placeholder={msg.scheduled.cronPlaceholder}
                        className="pic-input-shell w-full rounded-xl px-3 py-1.5 font-mono text-[13px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <div className="mt-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {msg.scheduled.cronHint}
                      </div>
                    </div>
                  )}

                  {scheduleKind === "interval" && (
                    <div className="flex items-center gap-2">
                      <label className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                        {msg.scheduled.intervalLabel}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10080}
                        value={intervalMinutes}
                        onChange={(e) => setIntervalMinutes(e.target.value)}
                        className="pic-input-shell w-28 rounded-xl px-3 py-1.5 font-mono text-[13px] tabular-nums"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                  )}

                  {scheduleKind === "once" && (
                    <div className="flex items-center gap-2">
                      <label className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                        {msg.scheduled.delayLabel}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={525600}
                        value={delayMinutes}
                        onChange={(e) => setDelayMinutes(e.target.value)}
                        className="pic-input-shell w-28 rounded-xl px-3 py-1.5 font-mono text-[13px] tabular-nums"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.scheduled.targetScope}
                    </label>
                    <SelectDropdown
                      value={workspaceId}
                      onChange={setWorkspaceId}
                      className="w-full"
                      options={[
                        { value: "", label: msg.chat.noProjectOption },
                        ...activeWorkspaces.map((ws) => ({ value: ws.id, label: ws.name })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.scheduled.bindBot}
                    </label>
                    <SelectDropdown
                      value={botId}
                      onChange={setBotId}
                      className="w-full"
                      options={[
                        { value: "", label: msg.scheduled.noBot },
                        ...bots.map((b) => ({ value: b.id, label: b.name })),
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.scheduled.modelLabel}
                    </label>
                    <ModelSelector
                      value={model}
                      onChange={setModel}
                      models={availableModels}
                      align="left"
                      widthClass="w-full"
                      specialOptions={[{ value: "", label: msg.bots.followDefault }]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.scheduled.thinkingLabel}
                    </label>
                    <SelectDropdown<ThinkingLevel>
                      value={thinkingLevel}
                      onChange={setThinkingLevel}
                      className="w-full"
                      options={ALL_THINKING_LEVELS.map((lvl) => ({
                        value: lvl,
                        label: msg.common.thinkingLevels[lvl],
                      }))}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.scheduled.permissionLabel}
                    </label>
                    <SelectDropdown<PermissionMode>
                      value={permissionMode}
                      onChange={setPermissionMode}
                      className="w-full"
                      options={[
                        { value: "full", label: msg.chat.permissions.full },
                        { value: "auto", label: msg.chat.permissions.auto },
                        { value: "edit", label: msg.chat.permissions.edit },
                        { value: "read-only", label: msg.chat.permissions.readOnly },
                      ]}
                    />
                  </div>
                </div>

                {selectedTask && (
                  <div
                    className="flex flex-wrap gap-4 pt-2 text-[11.5px] tabular-nums"
                    style={{ borderTop: "0.5px solid var(--divider)", color: "var(--text-secondary)" }}
                  >
                    <span>
                      {msg.scheduled.nextRun}:{" "}
                      {selectedTask.nextRunAt
                        ? new Date(selectedTask.nextRunAt).toLocaleString()
                        : "—"}
                    </span>
                    <span>
                      {msg.scheduled.lastRun}:{" "}
                      {selectedTask.lastRunAt
                        ? new Date(selectedTask.lastRunAt).toLocaleString()
                        : "—"}
                    </span>
                    <span>{formatMsg(msg.scheduled.runCount, { count: selectedTask.runCount })}</span>
                  </div>
                )}
              </div>
            </SettingsCard>

            {/* Execution History */}
            <SettingsCard title={msg.scheduled.runHistory}>
              {taskRuns.length === 0 ? (
                <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.scheduled.noRuns}
                </div>
              ) : (
                <div className="space-y-2">
                  {taskRuns.slice(0, 20).map((run) => (
                    <div
                      key={run.id}
                      className="rounded-xl p-3 text-[12px]"
                      style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                          {run.status === "running" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "var(--accent)" }} />
                          ) : run.status === "error" ? (
                            <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--status-error)" }} />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--status-online)" }} />
                          )}
                          <span>{run.taskTitle}</span>
                          <span className="font-mono text-[11px] font-normal tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                            {new Date(run.startedAt).toLocaleString()}
                            {typeof run.durationMs === "number"
                              ? ` · ${(run.durationMs / 1000).toFixed(1)}s`
                              : ""}
                          </span>
                        </div>
                        {run.sessionId && (
                          <button
                            type="button"
                            onClick={() =>
                              void openOrResumeSession({
                                sessionId: run.sessionId,
                                sessionFile: run.sessionFile,
                              })
                            }
                            className="macos-pill-btn flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium hover:bg-[var(--bg-overlay)]"
                            style={{ color: "var(--pi-blue-strong)", border: "0.5px solid var(--border-2)" }}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{msg.scheduled.openSession}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                      {run.error && (
                        <div className="mt-1.5 font-mono text-[11px]" style={{ color: "var(--status-error)" }}>
                          {run.error}
                        </div>
                      )}
                      {run.outputPreview && (
                        <p className="mt-1.5 line-clamp-2 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                          {run.outputPreview}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </SettingsCard>
          </div>
        </main>
      </div>
    </div>
  );
}
