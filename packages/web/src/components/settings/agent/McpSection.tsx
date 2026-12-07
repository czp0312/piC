import { useEffect, useState } from "react";
import { LogIn, LogOut, Plus, RefreshCw, Server, Trash2, Upload } from "lucide-react";
import type { McpServerConfig } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../../common/BrandMark.js";

interface RuntimeMcpServer {
  name: string;
  state?: string;
  tools?: string[];
  exposure?: string;
}

export function McpSection() {
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [scope, setScope] = useState<"user" | "project">("user");
  const [servers, setServers] = useState<Record<string, McpServerConfig>>({});
  const [runtimeMap, setRuntimeMap] = useState<Record<string, RuntimeMcpServer>>({});
  const [loadingRuntime, setLoadingRuntime] = useState(false);

  // Clean collapsible Add Server & JSON Import panels
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [importDraft, setImportDraft] = useState('{\n  "mcpServers": {\n    \n  }\n}');
  const [formError, setFormError] = useState("");

  const [name, setName] = useState("");
  const [mode, setMode] = useState<"stdio" | "http">("stdio");
  const [command, setCommand] = useState("npx");
  const [args, setArgs] = useState("-y @modelcontextprotocol/server-filesystem .");
  const [url, setUrl] = useState("https://example.com/mcp");
  const [exposure, setExposure] = useState<"codemode" | "deferred" | "direct" | "hidden">("codemode");

  async function loadConfig() {
    const projectDir = scope === "project" ? activeWs?.path : undefined;
    if (scope === "project" && !projectDir) {
      setServers({});
      return;
    }
    const cfg = await rpc<{ mcpServers: Record<string, McpServerConfig> }>("mcp.getConfig", {
      scope,
      projectDir,
    }).catch(() => ({ mcpServers: {} }));
    setServers(cfg.mcpServers ?? {});
  }

  async function probeRuntime() {
    setLoadingRuntime(true);
    try {
      const rt = await rpc<{ servers: RuntimeMcpServer[] }>("mcp.listRuntime", {
        projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
      }).catch(() => ({ servers: [] }));
      const next: Record<string, RuntimeMcpServer> = {};
      for (const s of rt.servers) next[s.name] = s;
      setRuntimeMap(next);
    } finally {
      setLoadingRuntime(false);
    }
  }

  useEffect(() => {
    void loadConfig();
  }, [scope, activeWs?.id]);

  useEffect(() => {
    void probeRuntime();
  }, []);

  async function saveServers(next: Record<string, McpServerConfig>) {
    await rpc("mcp.saveConfig", {
      scope,
      mcpServers: next,
      projectDir: scope === "project" ? activeWs?.path : undefined,
    });
    setServers(next);
    pushToast(msg.common.saved, "info");
  }

  async function handleAddServer() {
    if (scope === "project" && !activeWs?.path) {
      setFormError(msg.sidepane.noWorkspace);
      return;
    }
    const clean = name.trim();
    if (!clean) {
      setFormError("Please enter a server name (e.g. github).");
      return;
    }
    if (mode === "stdio" && !command.trim()) {
      setFormError("Please enter the command to run (e.g. npx).");
      return;
    }
    if (mode === "http" && !url.trim()) {
      setFormError("Please enter a valid Streamable HTTP URL.");
      return;
    }
    setFormError("");
    const entry: McpServerConfig =
      mode === "stdio"
        ? {
            command: command.trim(),
            args: args.trim().split(/\s+/).filter(Boolean),
            exposure,
            enabled: true,
          }
        : {
            url: url.trim(),
            exposure,
            enabled: true,
          };
    await saveServers({ ...servers, [clean]: entry });
    setName("");
    setShowAddForm(false);
  }

  async function handleImportJson() {
    if (!importDraft.trim()) return;
    try {
      const parsed = JSON.parse(importDraft) as Record<string, unknown>;
      const imported = (parsed.mcpServers ?? parsed) as Record<string, McpServerConfig>;
      await saveServers({ ...servers, ...imported });
      setShowImportForm(false);
      setFormError("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Invalid JSON");
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.mcp}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as "user" | "project")}
              className="rounded-xl px-2.5 py-1 text-[12px] outline-none"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            >
              <option value="user">{msg.common.userScope}</option>
              <option value="project">{msg.common.projectScope}</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setShowImportForm((v) => !v);
                setShowAddForm(false);
              }}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void probeRuntime()}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRuntime ? "animate-spin" : ""}`} />
              <span>Probe</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setShowAddForm((v) => !v);
                setShowImportForm(false);
              }}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Server</span>
            </button>
          </div>
        }
      >
        {/* Collapsible Add Server Card */}
        {showAddForm && (
          <div
            className="mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  Server Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. github"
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
                  Transport
                </label>
                <div
                  className="grid grid-cols-2 gap-1 rounded-full p-0.5"
                  style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
                >
                  {(["stdio", "http"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className="rounded-full py-1.5 text-[11.5px] font-medium uppercase"
                      style={{
                        background: mode === m ? "var(--accent-tint)" : "transparent",
                        color: mode === m ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  Tool Exposure
                </label>
                <select
                  value={exposure}
                  onChange={(e) =>
                    setExposure(e.target.value as "codemode" | "deferred" | "direct" | "hidden")
                  }
                  className="h-9 w-full rounded-xl px-3 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="codemode">codemode</option>
                  <option value="deferred">deferred</option>
                  <option value="direct">direct</option>
                  <option value="hidden">hidden</option>
                </select>
              </div>
            </div>

            {mode === "stdio" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                    Command
                  </label>
                  <input
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                    placeholder="npx"
                    className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                    Arguments
                  </label>
                  <input
                    value={args}
                    onChange={(e) => setArgs(e.target.value)}
                    placeholder="-y @modelcontextprotocol/server-filesystem ."
                    className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  Streamable HTTP URL
                </label>
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/mcp"
                  className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            )}

            {formError && (
              <div className="text-[12px]" style={{ color: "var(--status-error)" }}>
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="macos-pill-btn px-4 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleAddServer()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}

        {/* Inline JSON Import Card */}
        {showImportForm && (
          <div
            className="mb-4 space-y-2.5 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="font-medium" style={{ color: "var(--text-secondary)" }}>
              Paste JSON (`{`{"mcpServers": {...}}`}` or `{`{...}`}`)
            </div>
            <textarea
              rows={5}
              value={importDraft}
              onChange={(e) => setImportDraft(e.target.value)}
              className="w-full rounded-xl p-3 font-mono text-[12px] outline-none"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            />
            {formError && (
              <div className="text-[12px]" style={{ color: "var(--status-error)" }}>
                {formError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportForm(false)}
                className="macos-pill-btn px-4 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleImportJson()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                Import
              </button>
            </div>
          </div>
        )}

        {/* List */}
        <div className="space-y-2">
          {Object.entries(servers).length === 0 ? (
            <div className="py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              No MCP servers configured in this scope.
            </div>
          ) : (
            Object.entries(servers).map(([srvName, cfg]) => {
              const rt = runtimeMap[srvName];
              return (
                <div
                  key={srvName}
                  className="rounded-2xl p-3.5 text-[12px]"
                  style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Server className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                      <span className="font-semibold">{srvName}</span>
                      {rt?.state && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px]"
                          style={{
                            background:
                              rt.state === "connected"
                                ? "rgba(46,158,104,0.15)"
                                : "var(--bg-surface-3)",
                            color:
                              rt.state === "connected"
                                ? "var(--status-online)"
                                : "var(--text-secondary)",
                          }}
                        >
                          {rt.state} ({rt.tools?.length ?? 0} tools)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={cfg.exposure ?? "codemode"}
                        onChange={(e) => {
                          const next = {
                            ...servers,
                            [srvName]: {
                              ...cfg,
                              exposure: e.target.value as McpServerConfig["exposure"],
                            },
                          };
                          void saveServers(next);
                        }}
                        className="rounded-xl px-2.5 py-1 text-[11px] outline-none"
                        style={{
                          background: "var(--bg-overlay)",
                          border: "0.5px solid var(--border-2)",
                        }}
                      >
                        <option value="codemode">codemode</option>
                        <option value="deferred">deferred</option>
                        <option value="direct">direct</option>
                        <option value="hidden">hidden</option>
                      </select>

                      {cfg.url && (
                        <>
                          <button
                            type="button"
                            title="OAuth Login"
                            onClick={async () => {
                              await rpc("mcp.auth", {
                                action: "login",
                                server: srvName,
                                local: scope === "project",
                                projectDir: activeWs?.path,
                              });
                              await probeRuntime();
                            }}
                            className="rounded-full p-1 hover:bg-[var(--hover-bg)]"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="OAuth Logout"
                            onClick={async () => {
                              await rpc("mcp.auth", {
                                action: "logout",
                                server: srvName,
                                local: scope === "project",
                                projectDir: activeWs?.path,
                              });
                              await probeRuntime();
                            }}
                            className="rounded-full p-1 hover:bg-[var(--hover-bg)]"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      <ToggleSwitch
                        checked={cfg.enabled ?? true}
                        onChange={(v) =>
                          void saveServers({
                            ...servers,
                            [srvName]: { ...cfg, enabled: v },
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...servers };
                          delete next[srvName];
                          void saveServers(next);
                        }}
                        className="rounded-full p-1 hover:bg-[var(--hover-bg)]"
                        style={{ color: "var(--status-error)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-1 truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    {cfg.url || `${cfg.command ?? ""} ${(cfg.args ?? []).join(" ")}`}
                  </div>
                  {rt?.tools && rt.tools.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {rt.tools.slice(0, 14).map((t) => (
                        <span
                          key={t}
                          className="rounded-full px-2 py-0.5 font-mono text-[10px]"
                          style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
