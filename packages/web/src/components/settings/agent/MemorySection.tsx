import { useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import type { MemoryEntry } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

export function MemorySection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [selected, setSelected] = useState<MemoryEntry | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftScope, setDraftScope] = useState<"user" | "project">("user");

  async function loadMemories() {
    const list = await rpc<MemoryEntry[]>("resources.listMemories", {
      projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
    }).catch(() => []);
    setEntries(list);
  }

  useEffect(() => {
    void loadMemories();
  }, [activeWs?.id]);

  async function handleSave() {
    await rpc("resources.saveMemory", {
      scope: selected?.scope ?? draftScope,
      title: selected?.title ?? (draftTitle.trim() || "note"),
      content: draftContent,
      filePath: selected?.filePath,
      projectDir: activeWs?.path,
    });
    pushToast(msg.common.saved, "info");
    await loadMemories();
  }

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
        title={msg.settings.memory.docsTitle}
        actions={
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
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[240px_1fr]">
          <div className="space-y-1">
            {entries.map((e) => (
              <div
                key={e.id}
                onClick={() => {
                  setSelected(e);
                  setDraftTitle(e.title);
                  setDraftContent(e.content);
                  setDraftScope(e.scope);
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-[12px] hover:bg-[var(--hover-bg)]"
                style={{
                  background: selected?.id === e.id ? "var(--accent-tint)" : undefined,
                }}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{e.title}</div>
                  <div className="text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                    {e.scope === "project" ? msg.common.projectShort : msg.common.userShort}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async (ev) => {
                    ev.stopPropagation();
                    await rpc("resources.deleteMemory", { filePath: e.filePath });
                    if (selected?.id === e.id) setSelected(null);
                    await loadMemories();
                  }}
                  className="rounded-full p-1 opacity-60 hover:opacity-100"
                  style={{ color: "var(--status-error)" }}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {!selected && (
              <div className="flex gap-2">
                <input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder={msg.settings.memory.titlePlaceholder}
                  className="flex-1 rounded-xl px-3 py-1.5 text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
                <SelectDropdown<"user" | "project">
                  value={draftScope}
                  onChange={setDraftScope}
                  size="md"
                  align="right"
                  className="w-36"
                  options={[
                    { value: "user", label: msg.common.userShort },
                    { value: "project", label: msg.common.projectShort },
                  ]}
                />
              </div>
            )}
            <textarea
              rows={10}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder={msg.settings.memory.contentPlaceholder}
              className="w-full rounded-xl p-3 font-mono text-[12px] outline-none"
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
