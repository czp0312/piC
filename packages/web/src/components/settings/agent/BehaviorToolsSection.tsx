import { useEffect, useState } from "react";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

const ALL_TOOLS = [
  "read",
  "bash",
  "powershell",
  "edit",
  "write",
  "grep",
  "find",
  "ls",
  "codemode",
  "tool_search",
];

export function BehaviorToolsSection() {
  const msg = useAppStore((s) => s.messages);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const rpc = useAppStore((s) => s.rpc);

  const [trustMap, setTrustMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void rpc<Record<string, boolean>>("settings.getTrustMap")
      .then(setTrustMap)
      .catch(() => {});
  }, []);

  const activeTools = new Set(piSettings.defaultTools ?? ["read", "bash", "edit", "write"]);

  function toggleTool(tool: string) {
    const next = new Set(activeTools);
    if (next.has(tool)) next.delete(tool);
    else next.add(tool);
    void updatePiSettings({ defaultTools: Array.from(next) });
  }

  return (
    <div className="space-y-4">
      <SettingsCard title="Built-in Pi Tools (defaultTools)">
        <div className="flex flex-wrap gap-2">
          {ALL_TOOLS.map((tool) => {
            const enabled = activeTools.has(tool);
            return (
              <button
                key={tool}
                type="button"
                onClick={() => toggleTool(tool)}
                className="rounded-lg px-3 py-1.5 font-mono text-[12px] font-medium transition-colors"
                style={{
                  background: enabled ? "var(--accent-tint)" : "var(--bg-surface-2)",
                  border: `1px solid ${enabled ? "var(--accent)" : "var(--border-1)"}`,
                  color: enabled ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {tool}
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard title={msg.settings.sections.behavior}>
        <SettingsRow label="Hide Thinking Blocks in Transcript">
          <ToggleSwitch
            checked={Boolean(piSettings.hideThinkingBlock)}
            onChange={(v) => void updatePiSettings({ hideThinkingBlock: v })}
          />
        </SettingsRow>

        <SettingsRow label="Steering Queue Delivery">
          <select
            value={piSettings.steeringMode ?? "one-at-a-time"}
            onChange={(e) =>
              void updatePiSettings({
                steeringMode: e.target.value as "all" | "one-at-a-time",
              })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="one-at-a-time">one-at-a-time</option>
            <option value="all">all</option>
          </select>
        </SettingsRow>

        <SettingsRow label="Follow-Up Queue Delivery">
          <select
            value={piSettings.followUpMode ?? "one-at-a-time"}
            onChange={(e) =>
              void updatePiSettings({
                followUpMode: e.target.value as "all" | "one-at-a-time",
              })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="one-at-a-time">one-at-a-time</option>
            <option value="all">all</option>
          </select>
        </SettingsRow>

        <SettingsRow label="Auto Compaction">
          <ToggleSwitch
            checked={piSettings.compaction?.enabled ?? true}
            onChange={(v) =>
              void updatePiSettings({
                compaction: { ...piSettings.compaction, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label="Default Project Trust">
          <select
            value={piSettings.defaultProjectTrust ?? "ask"}
            onChange={(e) =>
              void updatePiSettings({
                defaultProjectTrust: e.target.value as "ask" | "always" | "never",
              })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="ask">ask</option>
            <option value="always">always</option>
            <option value="never">never</option>
          </select>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title="Saved Project Trust Decisions (trust.json)">
        {Object.keys(trustMap).length === 0 ? (
          <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            No per-directory trust overrides saved.
          </div>
        ) : (
          <div className="space-y-1.5 text-[12px]">
            {Object.entries(trustMap).map(([dir, trusted]) => (
              <div
                key={dir}
                className="flex items-center justify-between rounded-lg px-3 py-2"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <span className="truncate font-mono">{dir}</span>
                <ToggleSwitch
                  checked={trusted}
                  onChange={async (v) => {
                    const next = await rpc<Record<string, boolean>>("settings.setProjectTrust", {
                      projectDir: dir,
                      trusted: v,
                    });
                    setTrustMap(next);
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
