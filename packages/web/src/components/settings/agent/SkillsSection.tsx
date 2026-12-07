import { useEffect, useState } from "react";
import { Play, Plus, Trash2, Wand2 } from "lucide-react";
import type { SkillEntry } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

export function SkillsSection() {
  const msg = useAppStore((s) => s.messages);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);
  const closeSettings = useAppStore((s) => s.closeSettings);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("# Instructions\n\nDescribe when and how to run this skill.");
  const [scope, setScope] = useState<"user" | "project">("user");

  async function loadSkills() {
    const list = await rpc<SkillEntry[]>("resources.listSkills", {
      projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
    }).catch(() => []);
    setSkills(list);
  }

  useEffect(() => {
    void loadSkills();
  }, [activeWs?.id]);

  async function handleSaveSkill() {
    if (!name.trim()) {
      setFormError(msg.settings.skills.errName);
      return;
    }
    if (scope === "project" && !activeWs?.path) {
      setFormError(msg.sidepane.noWorkspace);
      return;
    }
    setFormError("");
    await rpc("resources.saveSkill", {
      name: name.trim(),
      description: description.trim() || msg.settings.skills.defaultDesc,
      body,
      scope,
      projectDir: activeWs?.path,
    });
    setShowCreate(false);
    setName("");
    setDescription("");
    pushToast(msg.common.saved, "info");
    await loadSkills();
  }

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.skills}>
        <SettingsRow label={msg.settings.skills.enableCommands}>
          <ToggleSwitch
            checked={piSettings.enableSkillCommands ?? true}
            onChange={(v) => void updatePiSettings({ enableSkillCommands: v })}
          />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard
        title={formatMsg(msg.settings.skills.discoveredTitle, { count: skills.length })}
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError("");
              setShowCreate((v) => !v);
            }}
            className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{msg.settings.skills.newSkill}</span>
          </button>
        }
      >
        {showCreate && (
          <div
            className="mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.skills.name}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={msg.settings.skills.namePlaceholder}
                  className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.skills.scope}
                </label>
                <SelectDropdown<"user" | "project">
                  value={scope}
                  onChange={setScope}
                  className="w-full"
                  options={[
                    { value: "user", label: msg.common.userScope },
                    { value: "project", label: msg.common.projectScope },
                  ]}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.skills.triggerDesc}
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={msg.settings.skills.triggerPlaceholder}
                className="w-full rounded-xl px-3 py-2 outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.skills.instructions}
              </label>
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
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
                onClick={() => setShowCreate(false)}
                className="macos-pill-btn px-4 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSkill()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {skills.map((skill) => (
            <div
              key={skill.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <Wand2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  <span className="font-mono">{skill.name}</span>
                  <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: "var(--bg-overlay)" }}>
                    {skill.scope === "project" ? msg.common.projectShort : msg.common.userShort}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                  {skill.description}
                </p>
                <div className="mt-0.5 truncate font-mono text-[10px]" style={{ color: "var(--text-caption)" }}>
                  {skill.filePath}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setComposerPrefill(`/skill:${skill.name} `);
                    closeSettings();
                  }}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  <Play className="h-3 w-3" />
                  <span>{msg.common.tryIt}</span>
                </button>
                {(skill.scope === "user" || skill.scope === "project") && (
                  <button
                    type="button"
                    onClick={async () => {
                      await rpc("resources.deleteSkill", { dirPath: skill.dirPath });
                      await loadSkills();
                    }}
                    className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--status-error)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
