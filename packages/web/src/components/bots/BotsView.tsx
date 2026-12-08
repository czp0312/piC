import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Brain,
  Clock,
  Folder,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  ALL_THINKING_LEVELS,
  BOT_PORTRAIT_CHOICES,
  type BotMemoryCategory,
  type BotPortrait as BotPortraitKind,
  type PermissionMode,
  type ThinkingLevel,
} from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../common/BrandMark.js";
import { ModelSelector } from "../common/ModelSelector.js";
import { SegmentedControl } from "../common/SegmentedControl.js";
import { SelectDropdown } from "../common/SelectDropdown.js";
import { BotPortrait } from "./BotPortrait.js";

const COLOR_SWATCHES = [
  "#83CBAC",
  "#4D9ABF",
  "#E07667",
  "#F1BE58",
  "#8A6EE2",
  "#3E9A74",
  "#D97757",
  "#5D76A9",
];

type BotTab = "profile" | "sessions" | "memory" | "skills" | "tasks";

export function BotsView() {
  const msg = useAppStore((s) => s.messages);
  const bots = useAppStore((s) => s.bots);
  const activeBotId = useAppStore((s) => s.activeBotId);
  const workspaces = useAppStore((s) => s.workspaces);
  const sessions = useAppStore((s) => s.sessions);
  const availableModels = useAppStore((s) => s.availableModels);
  const scheduledTasks = useAppStore((s) => s.scheduledTasks);

  const openBots = useAppStore((s) => s.openBots);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const upsertBot = useAppStore((s) => s.upsertBot);
  const deleteBot = useAppStore((s) => s.deleteBot);
  const openBotChat = useAppStore((s) => s.openBotChat);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const upsertBotMemory = useAppStore((s) => s.upsertBotMemory);
  const deleteBotMemory = useAppStore((s) => s.deleteBotMemory);
  const upsertBotSkill = useAppStore((s) => s.upsertBotSkill);
  const deleteBotSkill = useAppStore((s) => s.deleteBotSkill);
  const toggleScheduledTask = useAppStore((s) => s.toggleScheduledTask);
  const openScheduled = useAppStore((s) => s.openScheduled);
  const pushToast = useAppStore((s) => s.pushToast);

  const selectedBot = bots.find((b) => b.id === activeBotId) ?? bots[0];
  const [tab, setTab] = useState<BotTab>("profile");

  // Profile form state
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [delegationNote, setDelegationNote] = useState("");
  const [portrait, setPortrait] = useState<BotPortraitKind>("bean");
  const [color, setColor] = useState("#83CBAC");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [workspaceId, setWorkspaceId] = useState("");
  const [model, setModel] = useState("");
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>("medium");
  const [permissionMode, setPermissionMode] = useState<PermissionMode>("auto");

  // Memory composer
  const [memSummary, setMemSummary] = useState("");
  const [memDetail, setMemDetail] = useState("");
  const [memCategory, setMemCategory] = useState<BotMemoryCategory>("facts");
  const [memImportance, setMemImportance] = useState("3");

  // Skill composer
  const [skillName, setSkillName] = useState("");
  const [skillDesc, setSkillDesc] = useState("");
  const [skillBody, setSkillBody] = useState("");

  useEffect(() => {
    if (!selectedBot) return;
    setName(selectedBot.name);
    setRole(selectedBot.role);
    setDelegationNote(selectedBot.delegationNote);
    setPortrait(selectedBot.portrait);
    setColor(selectedBot.color);
    setMemoryEnabled(selectedBot.memoryEnabled);
    setWorkspaceId(selectedBot.workspaceId ?? "");
    setModel(selectedBot.model ?? "");
    setThinkingLevel(selectedBot.thinkingLevel ?? "medium");
    setPermissionMode(selectedBot.permissionMode ?? "auto");
  }, [selectedBot]);

  async function handleSaveProfile() {
    if (!selectedBot) return;
    await upsertBot({
      id: selectedBot.id,
      name: name.trim() || selectedBot.name,
      role,
      delegationNote,
      portrait,
      color,
      memoryEnabled,
      workspaceId,
      model,
      thinkingLevel,
      permissionMode,
    });
    pushToast(msg.bots.botSavedToast, "info");
  }

  async function handleCreateBot() {
    const created = await upsertBot({
      name: `${msg.bots.newBot} ${bots.length}`,
      portrait: BOT_PORTRAIT_CHOICES[bots.length % BOT_PORTRAIT_CHOICES.length],
      color: COLOR_SWATCHES[bots.length % COLOR_SWATCHES.length],
    });
    openBots(created.id);
    setTab("profile");
  }

  const activeWorkspaces = workspaces.filter((w) => !w.archived);
  const linkedTasks = selectedBot
    ? scheduledTasks.filter((t) => t.botId === selectedBot.id)
    : [];
  const botSessions = selectedBot
    ? sessions
        .filter(
          (s) =>
            !s.archived &&
            (s.botId === selectedBot.id ||
              s.id === selectedBot.mainSessionId ||
              selectedBot.sessionIds.includes(s.id)),
        )
        .toSorted((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
    : [];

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
            {msg.bots.title}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void handleCreateBot()}
          className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium"
          style={{ background: "var(--accent)", color: "var(--accent-text)" }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{msg.bots.newBot}</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Bot Rail */}
        <aside
          className="hairline-r flex w-64 shrink-0 flex-col overflow-y-auto p-3"
          style={{ background: "var(--bg-sidebar)" }}
        >
          <div className="space-y-1">
            {bots.map((bot) => {
              const selected = selectedBot?.id === bot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => openBots(bot.id)}
                  className="pic-pressable flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--bg-surface-1)" : undefined,
                    border: selected ? "1px solid var(--border-1)" : "1px solid transparent",
                  }}
                >
                  <BotPortrait
                    portrait={bot.portrait}
                    color={bot.color}
                    size={28}
                    active={Boolean(bot.mainSessionId)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="truncate text-[13px] font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {bot.name}
                      </span>
                      {bot.primary && (
                        <span
                          className="shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium"
                          style={{
                            background: "var(--accent-tint)",
                            color: "var(--accent)",
                          }}
                        >
                          {msg.bots.primaryBadge}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      {bot.delegationNote || bot.role || msg.bots.noWorkspace}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Workspace */}
        <main className="pic-scroll-stable flex-1 overflow-y-auto p-6">
          {selectedBot && (
            <div key={selectedBot.id} className="pic-view-enter mx-auto max-w-3xl space-y-4">
              {/* Header Card */}
              <SettingsCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BotPortrait portrait={portrait} color={color} size={42} />
                    <div>
                      <h2 className="text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                        {selectedBot.name}
                      </h2>
                      <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                        {selectedBot.delegationNote || msg.bots.conceptHint}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openBotChat(selectedBot.id, false)}
                      className="macos-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium"
                      style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{msg.bots.startChat}</span>
                    </button>
                    {selectedBot.mainSessionId && (
                      <button
                        type="button"
                        onClick={() => void openBotChat(selectedBot.id, true)}
                        className="macos-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-[12px] hover:bg-[var(--hover-bg)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--text-secondary)" }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{msg.bots.resetChat}</span>
                      </button>
                    )}
                    {!selectedBot.primary && (
                      <button
                        type="button"
                        onClick={() => void deleteBot(selectedBot.id)}
                        title={msg.bots.deleteBot}
                        className="macos-pill-btn flex h-8 w-8 items-center justify-center hover:bg-[var(--hover-bg)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--status-error)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </SettingsCard>

              <SegmentedControl<BotTab>
                value={tab}
                onChange={setTab}
                options={[
                  { value: "profile", label: msg.bots.tabProfile },
                  {
                    value: "sessions",
                    label: `${msg.bots.tabSessions} (${botSessions.length})`,
                  },
                  {
                    value: "memory",
                    label: `${msg.bots.tabMemory} (${selectedBot.memories.length})`,
                  },
                  {
                    value: "skills",
                    label: `${msg.bots.tabSkills} (${selectedBot.skills.length})`,
                  },
                  {
                    value: "tasks",
                    label: `${msg.bots.tabTasks} (${linkedTasks.length})`,
                  },
                ]}
              />

              {tab === "sessions" && (
                <SettingsCard title={msg.bots.tabSessions}>
                  {botSessions.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.bots.noSessions}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {botSessions.map((sess) => {
                        const normCwd = (sess.cwd || "").replace(/\\/g, "/").toLowerCase();
                        const sessWs =
                          workspaces.find((w) => w.id === sess.workspaceId) ??
                          workspaces.find((w) => w.path.replace(/\\/g, "/").toLowerCase() === normCwd);
                        const label = sess.name || sess.firstPrompt || msg.sidebar.newSession;
                        return (
                          <button
                            key={sess.id}
                            type="button"
                            onClick={() =>
                              void openOrResumeSession({
                                sessionId: sess.id,
                                sessionFile: sess.filePath || undefined,
                                workspaceId: sessWs?.id,
                                noProject: !sessWs,
                                cwd: sessWs?.path || sess.cwd,
                                remoteDeviceId: sessWs?.remoteDeviceId,
                              })
                            }
                            className="pic-pressable flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                            style={{
                              background: "var(--bg-surface-2)",
                              border: "0.5px solid var(--border-1)",
                            }}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <MessageSquare className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                                  {label}
                                </div>
                                <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                                  {sess.updatedAt ? new Date(sess.updatedAt).toLocaleString() : ""}
                                </div>
                              </div>
                            </div>
                            <span
                              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                              style={{
                                background: "var(--bg-overlay)",
                                border: "0.5px solid var(--border-1)",
                                color: sessWs ? "var(--text-secondary)" : "var(--pi-blue-strong)",
                              }}
                            >
                              {sessWs ? (
                                <>
                                  <Folder className="h-3 w-3" />
                                  <span className="max-w-[140px] truncate">{sessWs.name}</span>
                                </>
                              ) : (
                                <span>{msg.bots.noWorkspace}</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </SettingsCard>
              )}

              {tab === "profile" && (
                <SettingsCard
                  actions={
                    <button
                      type="button"
                      onClick={() => void handleSaveProfile()}
                      className="macos-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium"
                      style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{msg.bots.saveProfile}</span>
                    </button>
                  }
                >
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                          {msg.bots.nameLabel}
                        </label>
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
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
                          {msg.bots.workspaceLabel}
                        </label>
                        <SelectDropdown
                          value={workspaceId}
                          onChange={setWorkspaceId}
                          className="w-full"
                          options={[
                            { value: "", label: msg.bots.noWorkspace },
                            ...activeWorkspaces.map((ws) => ({ value: ws.id, label: ws.name })),
                          ]}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                          {msg.bots.portraitLabel}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {BOT_PORTRAIT_CHOICES.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setPortrait(p)}
                              className="pic-pressable flex h-9 w-9 items-center justify-center rounded-xl"
                              style={{
                                background: portrait === p ? "var(--accent-tint)" : "var(--bg-surface-2)",
                                border: `1px solid ${portrait === p ? "var(--accent)" : "var(--border-1)"}`,
                              }}
                            >
                              <BotPortrait portrait={p} color={color} size={22} />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                          {msg.bots.colorLabel}
                        </label>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {COLOR_SWATCHES.map((sw) => (
                            <button
                              key={sw}
                              type="button"
                              onClick={() => setColor(sw)}
                              className="pic-pressable h-7 w-7 rounded-full"
                              style={{
                                background: sw,
                                border:
                                  color.toLowerCase() === sw.toLowerCase()
                                    ? "2px solid var(--text-primary)"
                                    : "2px solid transparent",
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                        {msg.bots.delegationLabel}
                      </label>
                      <input
                        value={delegationNote}
                        onChange={(e) => setDelegationNote(e.target.value)}
                        placeholder={msg.bots.delegationPlaceholder}
                        className="pic-input-shell w-full rounded-xl px-3 py-2 text-[12.5px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                        {msg.bots.roleLabel}
                      </label>
                      <textarea
                        rows={4}
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        placeholder={msg.bots.rolePlaceholder}
                        className="pic-input-shell w-full rounded-xl p-3 text-[12.5px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                          {msg.bots.modelLabel}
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
                          {msg.bots.thinkingLabel}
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
                          {msg.bots.permissionLabel}
                        </label>
                        <SelectDropdown<PermissionMode>
                          value={permissionMode}
                          onChange={setPermissionMode}
                          className="w-full"
                          options={[
                            { value: "read-only", label: msg.chat.permissions.readOnly },
                            { value: "edit", label: msg.chat.permissions.edit },
                            { value: "auto", label: msg.chat.permissions.auto },
                            { value: "full", label: msg.chat.permissions.full },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2" style={{ borderTop: "0.5px solid var(--divider)" }}>
                      <div className="flex items-center gap-2 text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
                        <Brain className="h-4 w-4" style={{ color: "var(--pi-blue)" }} />
                        <span>{msg.bots.memoryEnabledLabel}</span>
                      </div>
                      <ToggleSwitch checked={memoryEnabled} onChange={setMemoryEnabled} />
                    </div>
                  </div>
                </SettingsCard>
              )}

              {tab === "memory" && (
                <SettingsCard title={msg.bots.tabMemory}>
                  <div className="mb-4 space-y-2 rounded-xl p-3" style={{ background: "var(--bg-surface-2)" }}>
                    <div className="flex flex-wrap gap-2">
                      <SelectDropdown<BotMemoryCategory>
                        value={memCategory}
                        onChange={setMemCategory}
                        className="w-32"
                        options={[
                          { value: "preferences", label: msg.bots.categories.preferences },
                          { value: "facts", label: msg.bots.categories.facts },
                          { value: "events", label: msg.bots.categories.events },
                          { value: "experience", label: msg.bots.categories.experience },
                          { value: "rules", label: msg.bots.categories.rules },
                        ]}
                      />
                      <SelectDropdown
                        value={memImportance}
                        onChange={setMemImportance}
                        className="w-32"
                        options={["5", "4", "3", "2", "1"].map((n) => ({
                          value: n,
                          label: `${msg.bots.importanceLabel} ${n}`,
                        }))}
                      />
                      <input
                        value={memSummary}
                        onChange={(e) => setMemSummary(e.target.value)}
                        placeholder={msg.bots.memorySummaryPlaceholder}
                        className="pic-input-shell min-w-[200px] flex-1 rounded-xl px-3 py-1.5 text-[12.5px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={memDetail}
                        onChange={(e) => setMemDetail(e.target.value)}
                        placeholder={msg.bots.memoryDetailPlaceholder}
                        className="pic-input-shell flex-1 rounded-xl px-3 py-1.5 text-[12px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <button
                        type="button"
                        disabled={!memSummary.trim()}
                        onClick={() => {
                          if (!memSummary.trim()) return;
                          void upsertBotMemory(selectedBot.id, {
                            category: memCategory,
                            summary: memSummary.trim(),
                            detail: memDetail.trim(),
                            importance: Number(memImportance),
                          });
                          setMemSummary("");
                          setMemDetail("");
                        }}
                        className="macos-pill-btn flex items-center gap-1 px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-45"
                        style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{msg.bots.addMemory}</span>
                      </button>
                    </div>
                  </div>

                  {selectedBot.memories.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.bots.noMemories}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedBot.memories.map((mem) => (
                        <div
                          key={mem.id}
                          className="flex items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                          style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{ background: "var(--pi-blue-tint)", color: "var(--pi-blue-strong)" }}
                              >
                                {msg.bots.categories[mem.category]}
                              </span>
                              <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                                {mem.summary}
                              </span>
                            </div>
                            {mem.detail && (
                              <p className="mt-1 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                                {mem.detail}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void upsertBotMemory(selectedBot.id, {
                                  id: mem.id,
                                  summary: mem.summary,
                                  pinned: !mem.pinned,
                                })
                              }
                              className="rounded p-1 hover:bg-[var(--hover-bg)]"
                              style={{ color: mem.pinned ? "var(--pi-gold-ink)" : "var(--text-tertiary)" }}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteBotMemory(selectedBot.id, mem.id)}
                              className="rounded p-1 hover:bg-[var(--hover-bg)]"
                              style={{ color: "var(--status-error)" }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SettingsCard>
              )}

              {tab === "skills" && (
                <SettingsCard title={msg.bots.tabSkills}>
                  <div className="mb-4 space-y-2 rounded-xl p-3" style={{ background: "var(--bg-surface-2)" }}>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={skillName}
                        onChange={(e) => setSkillName(e.target.value)}
                        placeholder={msg.bots.skillNamePlaceholder}
                        className="pic-input-shell min-w-[180px] flex-1 rounded-xl px-3 py-1.5 font-mono text-[12px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <input
                        value={skillDesc}
                        onChange={(e) => setSkillDesc(e.target.value)}
                        placeholder={msg.bots.skillDescPlaceholder}
                        className="pic-input-shell min-w-[200px] flex-1 rounded-xl px-3 py-1.5 text-[12px]"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={skillBody}
                      onChange={(e) => setSkillBody(e.target.value)}
                      placeholder={msg.bots.skillBodyPlaceholder}
                      className="pic-input-shell w-full rounded-xl p-2.5 text-[12px]"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!skillName.trim()}
                        onClick={() => {
                          if (!skillName.trim()) return;
                          void upsertBotSkill(selectedBot.id, {
                            name: skillName.trim(),
                            description: skillDesc.trim(),
                            body: skillBody,
                            enabled: true,
                          });
                          setSkillName("");
                          setSkillDesc("");
                          setSkillBody("");
                        }}
                        className="macos-pill-btn flex items-center gap-1 px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-45"
                        style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>{msg.bots.addSkill}</span>
                      </button>
                    </div>
                  </div>

                  {selectedBot.skills.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.bots.noSkills}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedBot.skills.map((sk) => (
                        <div
                          key={sk.id}
                          className="flex items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                          style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                              <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                              <span>{sk.name}</span>
                            </div>
                            {sk.description && (
                              <div className="mt-0.5 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                                {sk.description}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <ToggleSwitch
                              checked={sk.enabled}
                              onChange={(next) =>
                                void upsertBotSkill(selectedBot.id, {
                                  id: sk.id,
                                  name: sk.name,
                                  enabled: next,
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => void deleteBotSkill(selectedBot.id, sk.id)}
                              className="rounded p-1 hover:bg-[var(--hover-bg)]"
                              style={{ color: "var(--status-error)" }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SettingsCard>
              )}

              {tab === "tasks" && (
                <SettingsCard
                  title={msg.bots.tabTasks}
                  actions={
                    <button
                      type="button"
                      onClick={openScheduled}
                      className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                      style={{ border: "1px solid var(--border-2)", color: "var(--pi-blue-strong)" }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{msg.bots.createLinkedTask}</span>
                    </button>
                  }
                >
                  {linkedTasks.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.bots.noTasks}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {linkedTasks.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                          style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                              {t.title}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                              {t.scheduleKind === "cron"
                                ? t.cron
                                : t.scheduleKind === "interval"
                                  ? `${t.intervalMinutes}m`
                                  : t.runAt}
                            </div>
                          </div>
                          <ToggleSwitch
                            checked={t.enabled}
                            onChange={(next) => void toggleScheduledTask(t.id, next)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </SettingsCard>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
