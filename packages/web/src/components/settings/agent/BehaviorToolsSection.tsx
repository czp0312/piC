import { useEffect, useState } from "react";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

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
      <SettingsCard title={msg.settings.behavior.builtinTools}>
        <div className="flex flex-wrap gap-2">
          {ALL_TOOLS.map((tool) => {
            const enabled = activeTools.has(tool);
            return (
              <button
                key={tool}
                type="button"
                onClick={() => toggleTool(tool)}
                className="rounded-xl px-3 py-1.5 font-mono text-[12px] font-medium transition-colors"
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
        <SettingsRow label={msg.settings.behavior.hideThinking}>
          <ToggleSwitch
            checked={Boolean(piSettings.hideThinkingBlock)}
            onChange={(v) => void updatePiSettings({ hideThinkingBlock: v })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.behavior.steeringMode}>
          <SelectDropdown<"one-at-a-time" | "all">
            value={piSettings.steeringMode ?? "one-at-a-time"}
            onChange={(v) => void updatePiSettings({ steeringMode: v })}
            align="right"
            className="w-40"
            options={[
              { value: "one-at-a-time", label: msg.settings.behavior.modeOneAtATime },
              { value: "all", label: msg.settings.behavior.modeAll },
            ]}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.behavior.followUpMode}>
          <SelectDropdown<"one-at-a-time" | "all">
            value={piSettings.followUpMode ?? "one-at-a-time"}
            onChange={(v) => void updatePiSettings({ followUpMode: v })}
            align="right"
            className="w-40"
            options={[
              { value: "one-at-a-time", label: msg.settings.behavior.modeOneAtATime },
              { value: "all", label: msg.settings.behavior.modeAll },
            ]}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.behavior.autoCompaction}>
          <ToggleSwitch
            checked={piSettings.compaction?.enabled ?? true}
            onChange={(v) =>
              void updatePiSettings({
                compaction: { ...piSettings.compaction, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.behavior.defaultTrust}>
          <SelectDropdown<"ask" | "always" | "never">
            value={piSettings.defaultProjectTrust ?? "ask"}
            onChange={(v) => void updatePiSettings({ defaultProjectTrust: v })}
            align="right"
            className="w-40"
            options={[
              { value: "ask", label: msg.settings.behavior.trustAsk },
              { value: "always", label: msg.settings.behavior.trustAlways },
              { value: "never", label: msg.settings.behavior.trustNever },
            ]}
          />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard title={msg.settings.behavior.savedTrustTitle}>
        {Object.keys(trustMap).length === 0 ? (
          <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            {msg.settings.behavior.noSavedTrust}
          </div>
        ) : (
          <div className="space-y-1.5 text-[12px]">
            {Object.entries(trustMap).map(([dir, trusted]) => (
              <div
                key={dir}
                className="flex items-center justify-between rounded-xl px-3 py-2"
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
