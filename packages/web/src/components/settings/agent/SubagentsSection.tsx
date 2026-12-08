import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Cpu, Folder, Globe, Play, Plus, Trash2 } from "lucide-react";
import type { SubagentProfile, ThinkingLevel } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { findModelDisplay, ModelSelector } from "../../common/ModelSelector.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

const TOOL_CHOICES = ["read", "bash", "powershell", "edit", "write", "grep", "find", "ls"];

export function SubagentsSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const availableModels = useAppStore((s) => s.availableModels);
  const refreshAvailableModels = useAppStore((s) => s.refreshAvailableModels);
  const appSettings = useAppStore((s) => s.appSettings);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);

  const {
    scopeKey,
    scope,
    selectedProject,
    projectDir,
    activeWorkspaceId,
    setScopeKey,
  } = useSettingsScope();

  const [profiles, setProfiles] = useState<SubagentProfile[]>([]);
  const [editing, setEditing] = useState<SubagentProfile | null>(null);
  const [formError, setFormError] = useState("");

  const loadSubagents = useCallback(async () => {
    const list = await rpc<SubagentProfile[]>("resources.listSubagents", {
      projectDir,
    }).catch(() => []);
    setProfiles(list);
  }, [rpc, projectDir]);

  useEffect(() => {
    setEditing(null);
    setFormError("");
    void loadSubagents();
    if (availableModels.length === 0) {
      void refreshAvailableModels();
    }
  }, [scopeKey, loadSubagents, availableModels.length, refreshAvailableModels]);

  async function saveAll(next: SubagentProfile[]) {
    const saved = await rpc<SubagentProfile[]>("resources.saveSubagents", {
      profiles: next,
      projectDir,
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
      scope,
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
      workspaceId: p.scope === "project" ? selectedProject?.id : (activeWorkspaceId ?? undefined),
      model: p.model || appSettings.modelRoles.subagentDefaultModel || undefined,
      thinkingLevel: p.thinkingLevel,
    });
    if (p.systemPrompt) {
      setComposerPrefill(`[Subagent: ${p.name}]\n${p.systemPrompt}\n\nTask: `);
    }
    closeSettings();
  }

  const visibleProfiles = useMemo(
    () => profiles.filter((p) => p.scope === scope),
    [profiles, scope],
  );
  const scopeLabel = selectedProject ? selectedProject.name : msg.settings.scope.global;
  const scopeConfigPath = selectedProject
    ? `${selectedProject.path}/.pi/subagents.json`
    : "~/.pi/agent";

  return (
    <div className="space-y-4">
      <SettingsCard
        title={`${msg.settings.sections.subagents} (${visibleProfiles.length})`}
        description={formatMsg(msg.settings.scope.targetPath, { path: scopeConfigPath })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />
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
          {visibleProfiles.length === 0 ? (
            <div className="py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.common.noMatches}
            </div>
          ) : (
            visibleProfiles.map((p) => (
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
                      <span>{p.scope === "project" && selectedProject ? selectedProject.name : msg.common.userScope}</span>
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
                    className="pic-pressable rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--status-error)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {editing && (
          <div
            className="pic-popover-enter mt-4 space-y-3 rounded-2xl p-4"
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
                  className="pic-input-shell w-full rounded-xl px-3 py-2 text-[13px]"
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
                  className="flex h-9 items-center gap-2 rounded-xl px-3 text-[12.5px] font-medium"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {editing.scope === "project" ? (
                    <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                  ) : (
                    <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  )}
                  <span className="truncate">{scopeLabel}</span>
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
                className="pic-input-shell w-full rounded-xl px-3 py-2 text-[12.5px]"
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
                      className="pic-pressable rounded-full px-3 py-1 font-mono text-[11px] transition-colors"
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
                className="pic-input-shell w-full rounded-xl p-3 font-mono text-[12px]"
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
                  const normalized: SubagentProfile = {
                    ...editing,
                    name: editing.name.trim(),
                    scope,
                  };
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
