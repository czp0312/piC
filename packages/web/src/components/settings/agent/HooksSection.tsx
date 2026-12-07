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

  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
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

  async function addRule() {
    if (!name.trim()) {
      setFormError("Please enter a rule name.");
      return;
    }
    setFormError("");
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
    setShowCreate(false);
    await saveRules([...rules, rule]);
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.hooks}
        description="Managed rules compile automatically into ~/.pi/agent/extensions/pic-managed-hooks.ts."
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
            <span>Add Hook</span>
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
                  Rule Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Confirm bash execution"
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
                  Lifecycle Event
                </label>
                <select
                  value={event}
                  onChange={(e) => setEvent(e.target.value as HookRule["event"])}
                  className="h-9 w-full rounded-xl px-3 outline-none"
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
              </div>

              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  Tool Matcher (* or regex)
                </label>
                <input
                  value={matcher}
                  onChange={(e) => setMatcher(e.target.value)}
                  placeholder="bash"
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
                  Action
                </label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as HookRule["action"])}
                  className="h-9 w-full rounded-xl px-3 outline-none"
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
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                Message / Shell Command Payload
              </label>
              <input
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                placeholder="Prompt message, block reason, or shell command"
                className="w-full rounded-xl px-3 py-2 font-mono outline-none"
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
                onClick={() => void addRule()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {rules.length === 0 ? (
            <div className="py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              No managed hook rules configured yet.
            </div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <Webhook className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                    <span>{r.name}</span>
                    <span
                      className="rounded-full px-2 py-0.5 font-mono text-[10px]"
                      style={{ background: "var(--bg-overlay)", color: "var(--pi-blue-strong)" }}
                    >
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
                    className="rounded-full p-1 hover:bg-[var(--hover-bg)]"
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <span className="font-mono font-medium">{ext.extensionName}</span>
                <div className="flex flex-wrap gap-1">
                  {ext.events.map((ev) => (
                    <span
                      key={ev}
                      className="rounded-full px-2 py-0.5 font-mono text-[10px]"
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
