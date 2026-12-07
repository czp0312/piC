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

  // Add/Edit form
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

  function handleAddServer() {
    const clean = name.trim();
    if (!clean) return;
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
    setName("");
    void saveServers({ ...servers, [clean]: entry });
  }

  function handleImportJson() {
    const raw = window.prompt('Paste JSON containing {"mcpServers": {...}} or {...}:');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const imported = (parsed.mcpServers ?? parsed) as Record<string, McpServerConfig>;
      void saveServers({ ...servers, ...imported });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Invalid JSON", "error");
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.mcp}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as "user" | "project")}
              className="rounded-lg px-2.5 py-1 text-[12px] outline-none"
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
              onClick={handleImportJson}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void probeRuntime()}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRuntime ? "animate-spin" : ""}`} />
              <span>Probe</span>
            </button>
          </div>
        }
      >
        {/* Add MCP Form */}
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Server name (e.g. github)"
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "stdio" | "http")}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="stdio">stdio</option>
            <option value="http">streamable HTTP</option>
          </select>
          <select
            value={exposure}
            onChange={(e) =>
              setExposure(e.target.value as "codemode" | "deferred" | "direct" | "hidden")
            }
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="codemode">exposure: codemode</option>
            <option value="deferred">exposure: deferred</option>
            <option value="direct">exposure: direct</option>
            <option value="hidden">exposure: hidden</option>
          </select>
          <button
            type="button"
            onClick={handleAddServer}
            className="flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Server</span>
          </button>

          {mode === "stdio" ? (
            <>
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Command (e.g. npx)"
                className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
              <input
                value={args}
                onChange={(e) => setArgs(e.target.value)}
                placeholder="Args (space separated)"
                className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none sm:col-span-3"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            </>
          ) : (
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Streamable HTTP URL (https://...)"
              className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none sm:col-span-4"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            />
          )}
        </div>

        {/* List */}
        <div className="space-y-2">
          {Object.entries(servers).map(([srvName, cfg]) => {
            const rt = runtimeMap[srvName];
            return (
              <div
                key={srvName}
                className="rounded-xl p-3 text-[12px]"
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
                      className="rounded px-2 py-1 text-[11px] outline-none"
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
                          className="rounded p-1 hover:bg-[var(--hover-bg)]"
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
                          className="rounded p-1 hover:bg-[var(--hover-bg)]"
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
                        className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                        style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SettingsCard>
    </div>
  );
}
