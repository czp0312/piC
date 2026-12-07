import { useEffect, useState } from "react";
import { Bot, Play, Plus, Trash2 } from "lucide-react";
import type { SubagentProfile, ThinkingLevel } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";

const TOOL_CHOICES = ["read", "bash", "powershell", "edit", "write", "grep", "find", "ls"];

export function SubagentsSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);

  const [profiles, setProfiles] = useState<SubagentProfile[]>([]);
  const [editing, setEditing] = useState<SubagentProfile | null>(null);

  useEffect(() => {
    void rpc<SubagentProfile[]>("resources.listSubagents")
      .then(setProfiles)
      .catch(() => {});
  }, []);

  async function saveAll(next: SubagentProfile[]) {
    const saved = await rpc<SubagentProfile[]>("resources.saveSubagents", { profiles: next });
    setProfiles(saved);
    pushToast(msg.common.saved, "info");
  }

  function startNew() {
    setEditing({
      id: `sub-${Date.now().toString(36)}`,
      name: "New Subagent",
      description: "",
      scope: "user",
      tools: ["read", "grep", "find", "ls"],
      systemPrompt: "",
      includeAgentsMd: true,
      color: "#d97757",
    });
  }

  async function launchSubagent(p: SubagentProfile) {
    await openOrResumeSession({
      workspaceId: activeWorkspaceId ?? undefined,
    });
    if (p.systemPrompt) {
      setComposerPrefill(`[Subagent: ${p.name}]\n${p.systemPrompt}\n\nTask: `);
    }
    closeSettings();
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.subagents}
        actions={
          <button
            type="button"
            onClick={startNew}
            className="flex items-center gap-1 rounded-lg px-3 py-1 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Subagent</span>
          </button>
        }
      >
        <div className="space-y-2.5">
          {profiles.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <Bot className="h-4 w-4" style={{ color: p.color }} />
                  <span>{p.name}</span>
                  <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: "var(--bg-overlay)" }}>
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
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  <Play className="h-3 w-3" />
                  <span>Launch</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ ...p })}
                  className="rounded-lg px-2.5 py-1"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  {msg.common.edit}
                </button>
                <button
                  type="button"
                  onClick={() => void saveAll(profiles.filter((item) => item.id !== p.id))}
                  className="rounded p-1.5"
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
            className="mt-4 space-y-3 rounded-xl p-4"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Subagent name"
                className="rounded-lg px-2.5 py-1.5 text-[13px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
              <select
                value={editing.thinkingLevel ?? "medium"}
                onChange={(e) =>
                  setEditing({ ...editing, thinkingLevel: e.target.value as ThinkingLevel })
                }
                className="rounded-lg px-2.5 py-1.5 text-[13px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              >
                {["off", "minimal", "low", "medium", "high", "xhigh", "max"].map((l) => (
                  <option key={l} value={l}>
                    Thinking: {l}
                  </option>
                ))}
              </select>
            </div>
            <input
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Short description"
              className="w-full rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            />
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
                    className="rounded-md px-2.5 py-1 font-mono text-[11px]"
                    style={{
                      background: checked ? "var(--accent-tint)" : "var(--bg-overlay)",
                      color: checked ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {tool}
                  </button>
                );
              })}
            </div>
            <textarea
              rows={4}
              value={editing.systemPrompt}
              onChange={(e) => setEditing({ ...editing, systemPrompt: e.target.value })}
              placeholder="System prompt instructions for this subagent..."
              className="w-full rounded-lg p-2.5 font-mono text-[12px] outline-none"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg px-3 py-1.5 text-[12px]"
                style={{ background: "var(--bg-overlay)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const exists = profiles.some((x) => x.id === editing.id);
                  const next = exists
                    ? profiles.map((x) => (x.id === editing.id ? editing : x))
                    : [...profiles, editing];
                  await saveAll(next);
                  setEditing(null);
                }}
                className="rounded-lg px-3.5 py-1.5 text-[12px] font-medium"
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
