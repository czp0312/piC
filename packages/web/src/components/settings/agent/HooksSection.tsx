import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Webhook } from "lucide-react";
import type { HookRule } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

interface DiscoveredExtensionHook {
  extensionPath: string;
  extensionName: string;
  events: string[];
  managedByPic: boolean;
}

export function HooksSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const { scopeKey, scope, selectedProject, projectDir, setScopeKey } = useSettingsScope();
  const [rules, setRules] = useState<HookRule[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredExtensionHook[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [event, setEvent] = useState<HookRule["event"]>("tool_call");
  const [matcher, setMatcher] = useState("bash");
  const [action, setAction] = useState<HookRule["action"]>("confirm");
  const [payload, setPayload] = useState("Confirm running shell command?");

  const loadHooks = useCallback(async () => {
    const res = await rpc<{ rules: HookRule[]; discoveredExtensions: DiscoveredExtensionHook[] }>(
      "resources.getHooks",
      { projectDir: scope === "project" ? projectDir : undefined },
    ).catch(() => ({ rules: [], discoveredExtensions: [] }));
    setRules(res.rules);
    setDiscovered(res.discoveredExtensions);
  }, [rpc, scope, projectDir]);

  useEffect(() => {
    void loadHooks();
  }, [loadHooks]);

  const scopedDiscovered = useMemo(() => {
    if (scope === "project" && projectDir) {
      const normProj = projectDir.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      return discovered.filter((ext) => {
        const normExt = ext.extensionPath.replace(/\\/g, "/").toLowerCase();
        return normExt === normProj || normExt.startsWith(`${normProj}/`);
      });
    }
    return discovered;
  }, [discovered, scope, projectDir]);

  async function saveRules(next: HookRule[]) {
    const saved = await rpc<HookRule[]>("resources.saveHooks", { rules: next });
    setRules(saved);
    pushToast(msg.common.saved, "info");
    await loadHooks();
  }

  async function addRule() {
    if (!name.trim()) {
      setFormError(msg.settings.hooks.errName);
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

  const discoveredPath = selectedProject
    ? `${selectedProject.path}/.pi/extensions`
    : "~/.pi/agent/extensions";

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.hooks}
        description={msg.settings.hooks.desc}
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
            <span>{msg.settings.hooks.addHook}</span>
          </button>
        }
      >
        {showCreate && (
          <div
            className="pic-popover-enter mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.hooks.ruleName}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={msg.settings.hooks.ruleNamePlaceholder}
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
                  {msg.settings.hooks.event}
                </label>
                <SelectDropdown<HookRule["event"]>
                  value={event}
                  onChange={setEvent}
                  className="w-full"
                  options={[
                    { value: "tool_call", label: msg.settings.hooks.events.tool_call, description: "tool_call" },
                    { value: "tool_result", label: msg.settings.hooks.events.tool_result, description: "tool_result" },
                    {
                      value: "before_agent_start",
                      label: msg.settings.hooks.events.before_agent_start,
                      description: "before_agent_start",
                    },
                    { value: "session_start", label: msg.settings.hooks.events.session_start, description: "session_start" },
                    { value: "turn_end", label: msg.settings.hooks.events.turn_end, description: "turn_end" },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.hooks.matcher}
                </label>
                <input
                  value={matcher}
                  onChange={(e) => setMatcher(e.target.value)}
                  placeholder={msg.settings.hooks.matcherPlaceholder}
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
                  {msg.settings.hooks.action}
                </label>
                <SelectDropdown<HookRule["action"]>
                  value={action}
                  onChange={setAction}
                  className="w-full"
                  options={[
                    { value: "confirm", label: msg.settings.hooks.actions.confirm, description: "confirm" },
                    { value: "block", label: msg.settings.hooks.actions.block, description: "block" },
                    { value: "notify", label: msg.settings.hooks.actions.notify, description: "notify" },
                    { value: "shell", label: msg.settings.hooks.actions.shell, description: "shell" },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.hooks.payload}
              </label>
              <input
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                placeholder={msg.settings.hooks.payloadPlaceholder}
                className="pic-input-shell w-full rounded-xl px-3 py-2 font-mono"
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
              {msg.settings.hooks.empty}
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
                      className="rounded-full px-2 py-0.5 text-[10px]"
                      style={{ background: "var(--bg-overlay)", color: "var(--pi-blue-strong)" }}
                    >
                      {msg.settings.hooks.events[r.event]} · <code className="font-mono">{r.matcher}</code> →{" "}
                      {msg.settings.hooks.actions[r.action]}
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
                    className="pic-pressable rounded-full p-1 hover:bg-[var(--hover-bg)]"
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

      <SettingsCard
        title={`${msg.settings.hooks.discoveredTitle} (${scopedDiscovered.length})`}
        description={formatMsg(msg.settings.scope.targetPath, { path: discoveredPath })}
        actions={<SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />}
      >
        {scopedDiscovered.length === 0 ? (
          <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
            {msg.settings.hooks.noDiscovered}
          </div>
        ) : (
          <div className="space-y-2 text-[12px]">
            {scopedDiscovered.map((ext) => (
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
