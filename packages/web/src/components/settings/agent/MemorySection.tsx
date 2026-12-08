import { useCallback, useEffect, useMemo, useState } from "react";
import { Folder, Globe, Plus, Save, Trash2 } from "lucide-react";
import type { MemoryEntry } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

export function MemorySection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const { scopeKey, scope, selectedProject, projectDir, setScopeKey } = useSettingsScope();

  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [selected, setSelected] = useState<MemoryEntry | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");

  const loadMemories = useCallback(async () => {
    const list = await rpc<MemoryEntry[]>("resources.listMemories", {
      projectDir,
    }).catch(() => []);
    setEntries(list);
  }, [rpc, projectDir]);

  useEffect(() => {
    setSelected(null);
    setDraftTitle("");
    setDraftContent("");
    void loadMemories();
  }, [scopeKey, loadMemories]);

  const scopedEntries = useMemo(
    () => entries.filter((e) => e.scope === scope),
    [entries, scope],
  );

  async function handleSave() {
    const targetScope = selected?.scope ?? scope;
    const saved = await rpc<MemoryEntry>("resources.saveMemory", {
      scope: targetScope,
      title: selected?.title ?? (draftTitle.trim() || "note"),
      content: draftContent,
      filePath: selected?.filePath,
      projectDir,
    });
    pushToast(msg.common.saved, "info");
    setSelected(saved);
    await loadMemories();
  }

  const scopeLabel = selectedProject ? selectedProject.name : msg.settings.scope.global;
  const scopeConfigPath = selectedProject
    ? `${selectedProject.path}/.pi/memory`
    : "~/.pi/agent/memory";

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.memory}>
        <SettingsRow label={msg.settings.memory.enablePersistent}>
          <ToggleSwitch
            checked={appSettings.memoryEnabled}
            onChange={(v) => void updateAppSettings({ memoryEnabled: v })}
          />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard
        title={`${msg.settings.memory.docsTitle} (${scopedEntries.length})`}
        description={formatMsg(msg.settings.scope.targetPath, { path: scopeConfigPath })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setDraftTitle("");
                setDraftContent("");
              }}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.settings.memory.newMemory}</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[240px_1fr]">
          <div className="space-y-1">
            {scopedEntries.length === 0 ? (
              <div
                className="rounded-xl px-3 py-4 text-center text-[11.5px]"
                style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
              >
                {msg.common.noMatches}
              </div>
            ) : (
              scopedEntries.map((e) => (
                <div
                  key={e.id}
                  onClick={() => {
                    setSelected(e);
                    setDraftTitle(e.title);
                    setDraftContent(e.content);
                  }}
                  className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected?.id === e.id ? "var(--accent-tint)" : undefined,
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{e.title}</div>
                    <div className="truncate text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                      {e.scope === "project" ? scopeLabel : msg.common.userShort}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async (ev) => {
                      ev.stopPropagation();
                      await rpc("resources.deleteMemory", { filePath: e.filePath });
                      if (selected?.id === e.id) {
                        setSelected(null);
                        setDraftTitle("");
                        setDraftContent("");
                      }
                      await loadMemories();
                    }}
                    className="rounded-full p-1 opacity-60 hover:opacity-100"
                    style={{ color: "var(--status-error)" }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            {!selected && (
              <div className="flex items-center gap-2">
                <input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder={msg.settings.memory.titlePlaceholder}
                  className="pic-input-shell flex-1 rounded-xl px-3 py-1.5 text-[12px]"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
                <span
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-medium"
                  style={{
                    background: "var(--bg-surface-2)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {scope === "project" ? (
                    <Folder className="h-3.5 w-3.5" style={{ color: "var(--pi-blue)" }} />
                  ) : (
                    <Globe className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  )}
                  <span className="max-w-[120px] truncate">{scopeLabel}</span>
                </span>
              </div>
            )}
            <textarea
              rows={10}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder={msg.settings.memory.contentPlaceholder}
              className="pic-input-shell w-full rounded-xl p-3 font-mono text-[12px]"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSave()}
                className="macos-pill-btn flex items-center gap-1 px-3.5 py-1.5 text-[12px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{msg.common.save}</span>
              </button>
            </div>
          </div>
        </div>
      </SettingsCard>
    </div>
  );
}
