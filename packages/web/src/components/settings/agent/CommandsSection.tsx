import { useCallback, useEffect, useMemo, useState } from "react";
import { Play, Plus, Slash, Trash2 } from "lucide-react";
import type { CommandTemplate } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

export function CommandsSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);
  const closeSettings = useAppStore((s) => s.closeSettings);

  const { scopeKey, scope, selectedProject, projectDir, setScopeKey } = useSettingsScope();

  const [commands, setCommands] = useState<CommandTemplate[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [argumentHint, setArgumentHint] = useState("[focus]");
  const [body, setBody] = useState("Review staged changes focusing on ${1:-correctness}.");

  const loadCommands = useCallback(async () => {
    const list = await rpc<CommandTemplate[]>("resources.listCommands", {
      projectDir,
    }).catch(() => []);
    setCommands(list);
  }, [rpc, projectDir]);

  useEffect(() => {
    void loadCommands();
  }, [loadCommands]);

  const scopedCommands = useMemo(
    () => commands.filter((c) => c.scope === scope),
    [commands, scope],
  );

  async function handleSave() {
    if (!name.trim()) {
      setFormError(msg.settings.commands.errName);
      return;
    }
    if (scope === "project" && !projectDir) {
      setFormError(msg.settings.personalization.selectProjectFirst);
      return;
    }
    setFormError("");
    await rpc("resources.saveCommand", {
      name: name.trim(),
      description: description.trim(),
      argumentHint: argumentHint.trim() || undefined,
      body,
      scope,
      projectDir,
    });
    setName("");
    setDescription("");
    setShowCreate(false);
    pushToast(msg.common.saved, "info");
    await loadCommands();
  }

  const scopeConfigPath = selectedProject
    ? `${selectedProject.path}/.pi/prompts`
    : "~/.pi/agent/prompts";

  return (
    <div className="space-y-4">
      <SettingsCard
        title={`${msg.settings.sections.commands} (${scopedCommands.length})`}
        description={formatMsg(msg.settings.scope.targetPath, { path: scopeConfigPath })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />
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
              <span>{msg.settings.commands.newCommand}</span>
            </button>
          </div>
        }
      >
        {showCreate && (
          <div
            className="pic-popover-enter mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.commands.name}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="review"
                  className="pic-input-shell w-full rounded-xl px-3 py-2 font-mono"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.commands.argHint}
                </label>
                <input
                  value={argumentHint}
                  onChange={(e) => setArgumentHint(e.target.value)}
                  placeholder="[focus]"
                  className="pic-input-shell w-full rounded-xl px-3 py-2 font-mono"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.commands.scope}
                </label>
                <SettingsScopeMenu
                  value={scopeKey}
                  onChange={setScopeKey}
                  size="md"
                  align="right"
                  className="w-full max-w-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.commands.description}
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={msg.settings.commands.descPlaceholder}
                className="pic-input-shell w-full rounded-xl px-3 py-2"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.commands.templateBody}
              </label>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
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
                onClick={() => setShowCreate(false)}
                className="macos-pill-btn px-4 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {scopedCommands.length === 0 ? (
            <div className="py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.settings.commands.empty}
            </div>
          ) : (
            scopedCommands.map((cmd) => (
              <div
                key={cmd.id}
                className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono font-semibold">
                    <Slash className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                    <span>/{cmd.name}</span>
                    {cmd.argumentHint && (
                      <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {cmd.argumentHint}
                      </span>
                    )}
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px]"
                      style={{ background: "var(--bg-overlay)", color: "var(--pi-blue-strong)" }}
                    >
                      {cmd.scope === "project" && selectedProject
                        ? selectedProject.name
                        : msg.common.userShort}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
                    {cmd.description}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setComposerPrefill(`/${cmd.name} `);
                      closeSettings();
                    }}
                    className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                    style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                  >
                    <Play className="h-3 w-3" />
                    <span>{msg.common.use}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await rpc("resources.deleteCommand", { filePath: cmd.filePath });
                      await loadCommands();
                    }}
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
      </SettingsCard>
    </div>
  );
}
