import { useEffect, useState } from "react";
import { Plus, Trash2, Webhook } from "lucide-react";
import type { HookRule } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../../common/BrandMark.js";

interface DiscoveredExtensionHook {
  extensionPath: string;
  extensionName: string;
  events: string[];
  managedByPic: boolean;
}

export function HooksSection() {
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [rules, setRules] = useState<HookRule[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredExtensionHook[]>([]);

  const [name, setName] = useState("");
  const [event, setEvent] = useState<HookRule["event"]>("tool_call");
  const [matcher, setMatcher] = useState("bash");
  const [action, setAction] = useState<HookRule["action"]>("confirm");
  const [payload, setPayload] = useState("Confirm running shell command?");

  async function loadHooks() {
    const res = await rpc<{ rules: HookRule[]; discoveredExtensions: DiscoveredExtensionHook[] }>(
      "resources.getHooks",
      { projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined },
    ).catch(() => ({ rules: [], discoveredExtensions: [] }));
    setRules(res.rules);
    setDiscovered(res.discoveredExtensions);
  }

  useEffect(() => {
    void loadHooks();
  }, [activeWs?.id]);

  async function saveRules(next: HookRule[]) {
    const saved = await rpc<HookRule[]>("resources.saveHooks", { rules: next });
    setRules(saved);
    pushToast(msg.common.saved, "info");
    await loadHooks();
  }

  function addRule() {
    if (!name.trim()) return;
    const rule: HookRule = {
      id: `hook-${Date.now().toString(36)}`,
      name: name.trim(),
      enabled: true,
      event,
      matcher: matcher.trim() || "*",
      action,
      payload,
    };
    setName("");
    void saveRules([...rules, rule]);
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.hooks}
        description="Managed rules compile automatically into ~/.pi/agent/extensions/pic-managed-hooks.ts."
      >
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rule name"
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <select
            value={event}
            onChange={(e) => setEvent(e.target.value as HookRule["event"])}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="tool_call">tool_call</option>
            <option value="tool_result">tool_result</option>
            <option value="before_agent_start">before_agent_start</option>
            <option value="session_start">session_start</option>
            <option value="turn_end">turn_end</option>
          </select>
          <input
            value={matcher}
            onChange={(e) => setMatcher(e.target.value)}
            placeholder="Tool matcher (* or regex)"
            className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <select
            value={action}
            onChange={(e) => setAction(e.target.value as HookRule["action"])}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="confirm">confirm</option>
            <option value="block">block</option>
            <option value="notify">notify</option>
            <option value="shell">shell</option>
          </select>
          <button
            type="button"
            onClick={addRule}
            className="flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Hook</span>
          </button>

          <input
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            placeholder="Prompt message, block reason, or shell command"
            className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none sm:col-span-5"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-2">
          {rules.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div>
                <div className="flex items-center gap-2 font-semibold">
                  <Webhook className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  <span>{r.name}</span>
                  <span className="rounded px-1.5 py-0.5 font-mono text-[10px]" style={{ background: "var(--bg-overlay)" }}>
                    {r.event} · {r.matcher} → {r.action}
                  </span>
                </div>
                {r.payload && (
                  <div className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    {r.payload}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <ToggleSwitch
                  checked={r.enabled}
                  onChange={(v) =>
                    void saveRules(rules.map((item) => (item.id === r.id ? { ...item, enabled: v } : item)))
                  }
                />
                <button
                  type="button"
                  onClick={() => void saveRules(rules.filter((item) => item.id !== r.id))}
                  style={{ color: "var(--status-error)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title="Discovered Extension Event Hooks">
        {discovered.length === 0 ? (
          <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            No extension hooks discovered in ~/.pi/agent/extensions or .pi/extensions.
          </div>
        ) : (
          <div className="space-y-2 text-[12px]">
            {discovered.map((ext) => (
              <div
                key={ext.extensionPath}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <span className="font-mono font-medium">{ext.extensionName}</span>
                <div className="flex flex-wrap gap-1">
                  {ext.events.map((ev) => (
                    <span
                      key={ev}
                      className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                      style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                    >
                      {ev}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
