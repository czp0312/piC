import { useEffect, useState, type KeyboardEvent } from "react";
import { RotateCcw } from "lucide-react";
import type { ShortcutBinding } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";

function formatKeyEvent(e: KeyboardEvent): string | null {
  if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");
  const keyName = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  parts.push(keyName);
  return parts.join("+");
}

export function ShortcutsSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>([]);
  const [search, setSearch] = useState("");
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [piKeybindingsText, setPiKeybindingsText] = useState("{}");

  useEffect(() => {
    void (async () => {
      const [list, piKb] = await Promise.all([
        rpc<ShortcutBinding[]>("settings.getShortcuts").catch(() => []),
        rpc<Record<string, unknown>>("settings.getKeybindings").catch(() => ({})),
      ]);
      setShortcuts(list);
      setPiKeybindingsText(JSON.stringify(piKb, null, 2));
    })();
  }, []);

  async function saveShortcuts(next: ShortcutBinding[]) {
    const saved = await rpc<ShortcutBinding[]>("settings.saveShortcuts", { shortcuts: next });
    setShortcuts(saved);
    pushToast(msg.common.saved, "info");
  }

  function handleRecordKey(commandId: string, e: KeyboardEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    const chord = formatKeyEvent(e);
    if (!chord) return;
    const conflict = shortcuts.find((s) => s.commandId !== commandId && s.keys === chord);
    if (conflict) {
      pushToast(`Conflict with ${conflict.commandId} (${chord})`, "warning");
    }
    const next = shortcuts.map((s) => (s.commandId === commandId ? { ...s, keys: chord } : s));
    setRecordingId(null);
    void saveShortcuts(next);
  }

  const filtered = shortcuts.filter(
    (s) =>
      s.commandId.toLowerCase().includes(search.toLowerCase()) ||
      s.keys.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.shortcuts}
        actions={
          <button
            type="button"
            onClick={() =>
              void saveShortcuts(shortcuts.map((s) => ({ ...s, keys: s.defaultKeys })))
            }
            className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px]"
            style={{ border: "1px solid var(--border-2)" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All</span>
          </button>
        }
      >
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter shortcuts..."
          className="mb-3 w-full rounded-lg px-3 py-1.5 text-[13px] outline-none"
          style={{
            background: "var(--bg-input)",
            border: "1px solid var(--border-2)",
            color: "var(--text-primary)",
          }}
        />

        <div className="space-y-1.5">
          {filtered.map((item) => {
            const isRecording = recordingId === item.commandId;
            return (
              <div
                key={item.commandId}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-[13px]"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <div>
                  <div className="font-medium">{item.commandId}</div>
                  <div className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    {item.scope}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRecordingId(isRecording ? null : item.commandId)}
                    onKeyDown={(e) => {
                      if (isRecording) handleRecordKey(item.commandId, e);
                    }}
                    className="rounded-md px-2.5 py-1 font-mono text-[12px]"
                    style={{
                      background: isRecording ? "var(--accent-tint)" : "var(--bg-overlay)",
                      border: `1px solid ${isRecording ? "var(--accent)" : "var(--border-2)"}`,
                      color: isRecording ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {isRecording ? "Press keys..." : item.keys}
                  </button>
                  {item.keys !== item.defaultKeys && (
                    <button
                      type="button"
                      onClick={() =>
                        void saveShortcuts(
                          shortcuts.map((s) =>
                            s.commandId === item.commandId ? { ...s, keys: s.defaultKeys } : s,
                          ),
                        )
                      }
                      className="rounded p-1 opacity-70 hover:opacity-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard title="Pi CLI Keybindings (~/.pi/agent/keybindings.json)">
        <textarea
          rows={6}
          value={piKeybindingsText}
          onChange={(e) => setPiKeybindingsText(e.target.value)}
          className="w-full rounded-lg p-3 font-mono text-[12px] outline-none"
          style={{
            background: "var(--bg-input)",
            border: "1px solid var(--border-2)",
            color: "var(--text-primary)",
          }}
        />
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={async () => {
              try {
                const parsed = JSON.parse(piKeybindingsText) as Record<string, unknown>;
                await rpc("settings.saveKeybindings", { data: parsed });
                pushToast(msg.common.saved, "info");
              } catch (err) {
                pushToast(err instanceof Error ? err.message : "Invalid JSON", "error");
              }
            }}
            className="rounded-lg px-3.5 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            {msg.common.save}
          </button>
        </div>
      </SettingsCard>
    </div>
  );
}
