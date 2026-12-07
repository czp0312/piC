import { useEffect, useState } from "react";
import { Bot, Cpu, Globe, Folder, Play, Plus, Trash2 } from "lucide-react";
import type { SubagentProfile, ThinkingLevel } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { findModelDisplay, ModelSelector } from "../../common/ModelSelector.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

const TOOL_CHOICES = ["read", "bash", "powershell", "edit", "write", "grep", "find", "ls"];

export function SubagentsSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const availableModels = useAppStore((s) => s.availableModels);
  const refreshAvailableModels = useAppStore((s) => s.refreshAvailableModels);
  const appSettings = useAppStore((s) => s.appSettings);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const localProjectDir = activeWs?.hostKind === "local" ? activeWs.path : undefined;

  const [profiles, setProfiles] = useState<SubagentProfile[]>([]);
  const [scopeFilter, setScopeFilter] = useState<"all" | "user" | "project">("all");
  const [editing, setEditing] = useState<SubagentProfile | null>(null);
  const [formError, setFormError] = useState("");

  async function loadSubagents() {
    const list = await rpc<SubagentProfile[]>("resources.listSubagents", {
      projectDir: localProjectDir,
    }).catch(() => []);
    setProfiles(list);
  }

  useEffect(() => {
    void loadSubagents();
    if (availableModels.length === 0) {
      void refreshAvailableModels();
    }
  }, [localProjectDir]);

  async function saveAll(next: SubagentProfile[]) {
    const saved = await rpc<SubagentProfile[]>("resources.saveSubagents", {
      profiles: next,
      projectDir: localProjectDir,
    });
    setProfiles(saved);
    pushToast(msg.common.saved, "info");
  }

  function startNew() {
    setFormError("");
    setEditing({
      id: `sub-${Date.now().toString(36)}`,
      name: "",
      description: "",
      scope: localProjectDir ? "project" : "user",
      model: appSettings.modelRoles.subagentDefaultModel || undefined,
      thinkingLevel: "medium",
      tools: ["read", "grep", "find", "ls"],
      systemPrompt: "",
      includeAgentsMd: true,
      color: "#4d9abf",
    });
  }

  async function launchSubagent(p: SubagentProfile) {
    await openOrResumeSession({
      workspaceId: activeWorkspaceId ?? undefined,
      model: p.model || appSettings.modelRoles.subagentDefaultModel || undefined,
      thinkingLevel: p.thinkingLevel,
    });
    if (p.systemPrompt) {
      setComposerPrefill(`[Subagent: ${p.name}]\n${p.systemPrompt}\n\nTask: `);
    }
    closeSettings();
  }

  const visibleProfiles = profiles.filter((p) =>
    scopeFilter === "all" ? true : p.scope === scopeFilter,
  );

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.subagents}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-full p-0.5 text-[11.5px]"
              style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
            >
              {(
                [
                  { id: "all", label: msg.settings.plugins.catAll },
                  { id: "user", label: msg.common.userScope },
                  { id: "project", label: msg.common.projectScope },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeFilter(tab.id)}
                  className="rounded-full px-2.5 py-1 font-medium transition-all"
                  style={{
                    background: scopeFilter === tab.id ? "var(--bg-surface-1)" : "transparent",
                    color: scopeFilter === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
                    boxShadow: scopeFilter === tab.id ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={startNew}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.settings.subagents.newSubagent}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          {visibleProfiles.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <Bot className="h-4 w-4 shrink-0" style={{ color: p.color }} />
                  <span>{p.name}</span>
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      background: p.scope === "project" ? "var(--pi-gold-tint)" : "var(--pi-blue-tint)",
                      color: p.scope === "project" ? "var(--pi-gold-ink)" : "var(--pi-blue-strong)",
                    }}
                  >
                    {p.scope === "project" ? <Folder className="h-2.5 w-2.5" /> : <Globe className="h-2.5 w-2.5" />}
                    <span>{p.scope === "project" ? msg.common.projectScope : msg.common.userScope}</span>
                  </span>
                  {p.model && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]"
                      style={{ background: "var(--bg-overlay)", color: "var(--text-primary)" }}
                    >
                      <Cpu className="h-2.5 w-2.5" style={{ color: "var(--pi-blue)" }} />
                      <span>{findModelDisplay(p.model, availableModels)}</span>
                    </span>
                  )}
                  <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}>
                    {p.tools.join(", ")}
                  </span>
                </div>
                {p.description && (
                  <p className="mt-1" style={{ color: "var(--text-secondary)" }}>
                    {p.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void launchSubagent(p)}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  <Play className="h-3 w-3" />
                  <span>{msg.common.launch}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setEditing({ ...p });
                  }}
                  className="macos-pill-btn px-3 py-1"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  {msg.common.edit}
                </button>
                <button
                  type="button"
                  onClick={() => void saveAll(profiles.filter((item) => item.id !== p.id))}
                  className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                  style={{ color: "var(--status-error)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {editing && (
          <div
            className="mt-4 space-y-3 rounded-2xl p-4"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.subagents.name}
                </label>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder={msg.settings.subagents.namePlaceholder}
                  className="w-full rounded-xl px-3 py-2 text-[13px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.subagents.scope}
                </label>
                <div
                  className="grid grid-cols-2 gap-1 rounded-full p-0.5 text-[12px]"
                  style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
                >
                  {(["user", "project"] as const).map((sc) => {
                    const disabled = sc === "project" && !localProjectDir;
                    return (
                      <button
                        key={sc}
                        type="button"
                        disabled={disabled}
                        title={disabled ? msg.sidepane.noWorkspace : undefined}
                        onClick={() => setEditing({ ...editing, scope: sc })}
                        className="rounded-full py-1.5 font-medium transition-all disabled:opacity-40"
                        style={{
                          background: editing.scope === sc ? "var(--accent-tint)" : "transparent",
                          color: editing.scope === sc ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {sc === "user" ? msg.common.userScope : msg.common.projectScope}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.subagents.customModel}
                </label>
                <ModelSelector
                  value={editing.model ?? ""}
                  onChange={(val) => setEditing({ ...editing, model: val || undefined })}
                  models={availableModels}
                  specialOptions={[{ value: "", label: msg.settings.models.autoOption }]}
                  align="left"
                  widthClass="w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.subagents.thinkingLevel}
                </label>
                <SelectDropdown<ThinkingLevel>
                  value={editing.thinkingLevel ?? "medium"}
                  onChange={(val) => setEditing({ ...editing, thinkingLevel: val })}
                  className="w-full"
                  options={[
                    { value: "off", label: msg.common.thinkingLevels.off },
                    { value: "minimal", label: msg.common.thinkingLevels.minimal },
                    { value: "low", label: msg.common.thinkingLevels.low },
                    { value: "medium", label: msg.common.thinkingLevels.medium },
                    { value: "high", label: msg.common.thinkingLevels.high },
                    { value: "xhigh", label: msg.common.thinkingLevels.xhigh },
                    { value: "max", label: msg.common.thinkingLevels.max },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.subagents.description}
              </label>
              <input
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder={msg.settings.subagents.descPlaceholder}
                className="w-full rounded-xl px-3 py-2 text-[12.5px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.subagents.allowedTools}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TOOL_CHOICES.map((tool) => {
                  const checked = editing.tools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          tools: checked
                            ? editing.tools.filter((t) => t !== tool)
                            : [...editing.tools, tool],
                        })
                      }
                      className="rounded-full px-3 py-1 font-mono text-[11px] transition-colors"
                      style={{
                        background: checked ? "var(--accent-tint)" : "var(--bg-overlay)",
                        border: `1px solid ${checked ? "var(--accent)" : "var(--border-1)"}`,
                        color: checked ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {tool}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.subagents.systemPrompt}
              </label>
              <textarea
                rows={4}
                value={editing.systemPrompt}
                onChange={(e) => setEditing({ ...editing, systemPrompt: e.target.value })}
                placeholder={msg.settings.subagents.promptPlaceholder}
                className="w-full rounded-xl p-3 font-mono text-[12px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {formError && (
              <div className="text-[12px]" style={{ color: "var(--status-error)" }}>
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="macos-pill-btn px-4 py-1.5 text-[12px]"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!editing.name.trim()) {
                    setFormError(msg.settings.subagents.nameRequired);
                    return;
                  }
                  const normalized: SubagentProfile = { ...editing, name: editing.name.trim() };
                  const exists = profiles.some((x) => x.id === normalized.id);
                  const next = exists
                    ? profiles.map((x) => (x.id === normalized.id ? normalized : x))
                    : [...profiles, normalized];
                  await saveAll(next);
                  setEditing(null);
                }}
                className="macos-pill-btn px-4 py-1.5 text-[12px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
