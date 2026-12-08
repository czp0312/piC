import { useEffect, useState } from "react";
import {
  Database,
  Download,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Upload,
} from "lucide-react";
import type { MarketIndexSource, MarketplaceMcpServer, McpServerConfig } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

interface RuntimeMcpServer {
  name: string;
  state?: string;
  tools?: string[];
  exposure?: string;
}

const PAGE_SIZE = 48;

export function McpSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [tab, setTab] = useState<"configured" | "marketplace">("configured");
  const [scope, setScope] = useState<"user" | "project">("user");
  const [servers, setServers] = useState<Record<string, McpServerConfig>>({});
  const [runtimeMap, setRuntimeMap] = useState<Record<string, RuntimeMcpServer>>({});
  const [loadingRuntime, setLoadingRuntime] = useState(false);

  // Marketplace state
  const [marketQuery, setMarketQuery] = useState("");
  const [marketCat, setMarketCat] = useState<
    "all" | "dev" | "search" | "docs" | "database" | "productivity"
  >("all");
  const [marketSort, setMarketSort] = useState<"popular" | "name">("popular");
  const [marketServers, setMarketServers] = useState<MarketplaceMcpServer[]>([]);
  const [activeSourcesLabel, setActiveSourcesLabel] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [configuringServerId, setConfiguringServerId] = useState<string | null>(null);
  const [inputDrafts, setInputDrafts] = useState<Record<string, Record<string, string>>>({});
  const [busyMarketId, setBusyMarketId] = useState<string | null>(null);

  // Custom index sources state
  const [showSources, setShowSources] = useState(false);
  const [srcType, setSrcType] = useState<"github-repo" | "json-url">("github-repo");
  const [srcName, setSrcName] = useState("");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcErr, setSrcErr] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [importDraft, setImportDraft] = useState('{\n  "mcpServers": {\n    \n  }\n}');
  const [formError, setFormError] = useState("");

  const [name, setName] = useState("");
  const [mode, setMode] = useState<"stdio" | "http">("stdio");
  const [command, setCommand] = useState("npx");
  const [args, setArgs] = useState("-y @modelcontextprotocol/server-filesystem .");
  const [url, setUrl] = useState("https://example.com/mcp");
  const [exposure, setExposure] = useState<"codemode" | "deferred" | "direct" | "hidden">(
    "codemode",
  );

  const sources = appSettings.mcpMarketSources ?? [];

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

  async function loadMarketplace(forceRefresh = false) {
    setLoadingMarket(true);
    try {
      const res = await rpc<{
        servers: MarketplaceMcpServer[];
        total?: number;
        source?: string;
        activeSources?: string[];
      }>(
        "mcp.searchMarketplace",
        {
          query: marketQuery,
          category: marketCat,
          sort: marketSort,
          forceRefresh,
          projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
        },
        25_000,
      );
      setMarketServers(res.servers);
      setActiveSourcesLabel(res.activeSources?.join(" + ") || res.source || "curated");
      setVisibleCount(PAGE_SIZE);
    } catch {
      setMarketServers([]);
    } finally {
      setLoadingMarket(false);
    }
  }

  useEffect(() => {
    if (tab === "marketplace") {
      void loadMarketplace(false);
    }
  }, [tab, marketCat, marketSort, appSettings.mcpMarketSources]);

  useEffect(() => {
    void probeRuntime();
  }, []);

  async function handleToggleSource(id: string, enabled: boolean) {
    const next = sources.map((s) => (s.id === id ? { ...s, enabled } : s));
    await updateAppSettings({ mcpMarketSources: next });
  }

  async function handleRemoveSource(id: string) {
    const next = sources.filter((s) => s.id !== id);
    await updateAppSettings({ mcpMarketSources: next });
    pushToast(msg.settings.mcp.sourceRemoved, "info");
  }

  async function handleAddSource() {
    const cleanName = srcName.trim();
    const cleanUrl = srcUrl.trim();
    if (!cleanName || !cleanUrl) {
      setSrcErr(msg.settings.mcp.sourceErrRequired);
      return;
    }
    setSrcErr("");
    const newSrc: MarketIndexSource = {
      id: `mcp-src-${Date.now().toString(36)}`,
      name: cleanName,
      kind: "mcp",
      type: srcType,
      url: cleanUrl,
      enabled: true,
      builtin: false,
    };
    await updateAppSettings({ mcpMarketSources: [...sources, newSrc] });
    setSrcName("");
    setSrcUrl("");
    pushToast(msg.settings.mcp.sourceAdded, "info");
  }

  async function handleInstallFromMarket(srv: MarketplaceMcpServer) {
    if (scope === "project" && !activeWs?.path) {
      pushToast(msg.sidepane.noWorkspace, "error");
      return;
    }
    setBusyMarketId(srv.id);
    try {
      const values = inputDrafts[srv.id] ?? {};
      await rpc("mcp.installFromMarket", {
        server: srv,
        scope,
        projectDir: scope === "project" ? activeWs?.path : undefined,
        inputValues: values,
      });
      pushToast(formatMsg(msg.settings.mcp.installedMarketToast, { name: srv.name }), "info");
      setConfiguringServerId(null);
      await loadConfig();
      await loadMarketplace(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusyMarketId(null);
    }
  }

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
      setFormError(msg.settings.mcp.errName);
      return;
    }
    if (mode === "stdio" && !command.trim()) {
      setFormError(msg.settings.mcp.errCommand);
      return;
    }
    if (mode === "http" && !url.trim()) {
      setFormError(msg.settings.mcp.errUrl);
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
      setFormError(err instanceof Error ? err.message : msg.settings.mcp.errJson);
    }
  }

  const exposureOptions = [
    { value: "codemode" as const, label: "codemode" },
    { value: "deferred" as const, label: "deferred" },
    { value: "direct" as const, label: "direct" },
    { value: "hidden" as const, label: "hidden" },
  ];

  const visibleServers = marketServers.slice(0, visibleCount);
  const remainingCount = Math.max(0, marketServers.length - visibleCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<"configured" | "marketplace">
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "configured",
              label: `${msg.settings.mcp.configuredTab} (${Object.keys(servers).length})`,
            },
            { value: "marketplace", label: msg.settings.mcp.marketplaceTab },
          ]}
        />

        <SelectDropdown<"user" | "project">
          value={scope}
          onChange={setScope}
          size="sm"
          align="right"
          className="w-36"
          options={[
            { value: "user", label: msg.common.userScope, description: msg.common.userScopeDesc },
            { value: "project", label: msg.common.projectScope, description: msg.common.projectScopeDesc },
          ]}
        />
      </div>

      {tab === "marketplace" ? (
        <div key="marketplace" className="pic-view-enter">
          <SettingsCard
            title={msg.settings.mcp.marketplaceTab}
            description={formatMsg(msg.settings.mcp.catalogSummary, {
              count: marketServers.length.toLocaleString(),
              sources: activeSourcesLabel || "curated",
            })}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowSources((v) => !v)}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
                  style={{
                    border: `1px solid ${showSources ? "var(--accent)" : "var(--border-2)"}`,
                    color: showSources ? "var(--accent)" : "var(--text-primary)",
                    background: showSources ? "var(--accent-tint)" : undefined,
                  }}
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>{msg.settings.mcp.sourcesBtn} ({sources.filter((s) => s.enabled).length})</span>
                </button>
                <button
                  type="button"
                  disabled={loadingMarket}
                  onClick={() => void loadMarketplace(true)}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)" }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingMarket ? "animate-spin" : ""}`} />
                  <span>{msg.settings.mcp.refresh}</span>
                </button>
              </div>
            }
          >
            {showSources && (
              <div
                className="pic-popover-enter mb-4 space-y-3 rounded-2xl p-3.5 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
              >
                <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  {msg.settings.mcp.sourcesTitle}
                </div>

                <div className="space-y-1.5">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2"
                      style={{ background: "var(--bg-surface-1)", border: "0.5px solid var(--border-1)" }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-medium">
                          <span className="truncate">{src.name}</span>
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px]"
                            style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
                          >
                            {src.builtin ? msg.settings.mcp.sourceBuiltin : msg.settings.mcp.sourceCustom}
                          </span>
                        </div>
                        <div className="truncate font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                          {src.description || src.url}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <ToggleSwitch
                          checked={src.enabled}
                          onChange={(v) => void handleToggleSource(src.id, v)}
                        />
                        {!src.builtin && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveSource(src.id)}
                            className="pic-pressable rounded-full p-1 hover:bg-[var(--hover-bg)]"
                            style={{ color: "var(--status-error)" }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2" style={{ borderTop: "0.5px solid var(--divider)" }}>
                  <div className="mb-2 font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.settings.mcp.addSource}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={srcName}
                      onChange={(e) => setSrcName(e.target.value)}
                      placeholder={msg.settings.mcp.sourceNamePlaceholder}
                      className="rounded-xl px-3 py-1.5 outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <SelectDropdown<"github-repo" | "json-url">
                      value={srcType}
                      onChange={setSrcType}
                      size="sm"
                      className="w-full"
                      options={[
                        { value: "github-repo", label: msg.settings.mcp.sourceTypeGithub },
                        { value: "json-url", label: msg.settings.mcp.sourceTypeJson },
                      ]}
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={srcUrl}
                        onChange={(e) => setSrcUrl(e.target.value)}
                        placeholder={
                          srcType === "github-repo"
                            ? msg.settings.mcp.sourceUrlGithubPlaceholder
                            : msg.settings.mcp.sourceUrlJsonPlaceholder
                        }
                        className="min-w-0 flex-1 rounded-xl px-3 py-1.5 font-mono outline-none"
                        style={{
                          background: "var(--bg-input)",
                          border: "1px solid var(--border-2)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddSource()}
                        className="macos-pill-btn shrink-0 px-3 py-1.5 font-medium"
                        style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                      >
                        {msg.common.add}
                      </button>
                    </div>
                  </div>
                  {srcErr && (
                    <div className="mt-1.5 text-[11px]" style={{ color: "var(--status-error)" }}>
                      {srcErr}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div
                className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5"
                style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
              >
                <Search className="h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
                <input
                  value={marketQuery}
                  onChange={(e) => setMarketQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void loadMarketplace(false);
                  }}
                  placeholder={msg.settings.mcp.searchMarketplace}
                  className="w-full bg-transparent text-[12px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>

              <SelectDropdown<"popular" | "name">
                value={marketSort}
                onChange={setMarketSort}
                size="sm"
                align="right"
                className="w-36"
                options={[
                  { value: "popular", label: msg.settings.mcp.sortPopular },
                  { value: "name", label: msg.settings.mcp.sortName },
                ]}
              />

              <button
                type="button"
                onClick={() => void loadMarketplace(false)}
                className="macos-pill-btn px-3.5 py-1.5 text-[12px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.search}
              </button>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: msg.settings.mcp.catAll },
                  { id: "dev", label: msg.settings.mcp.catDev },
                  { id: "search", label: msg.settings.mcp.catSearch },
                  { id: "docs", label: msg.settings.mcp.catDocs },
                  { id: "database", label: msg.settings.mcp.catDatabase },
                  { id: "productivity", label: msg.settings.mcp.catProductivity },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMarketCat(cat.id)}
                  className="pic-pressable rounded-full px-3 py-1 text-[11px] font-medium"
                  style={{
                    background: marketCat === cat.id ? "var(--accent)" : "var(--bg-surface-2)",
                    color: marketCat === cat.id ? "var(--accent-text)" : "var(--text-secondary)",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {loadingMarket ? (
              <div className="flex h-32 items-center justify-center gap-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{msg.common.loading}</span>
              </div>
            ) : visibleServers.length === 0 ? (
              <div className="py-8 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                {msg.settings.mcp.emptyMarket}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {visibleServers.map((srv) => {
                    const busy = busyMarketId === srv.id;
                    const hasInputs = Boolean(srv.inputs && srv.inputs.length > 0);
                    const isConfiguring = configuringServerId === srv.id;
                    return (
                      <div
                        key={srv.id}
                        className="flex flex-col justify-between rounded-2xl p-3.5 text-[12px]"
                        style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                              <Server className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                              <span className="truncate">{srv.name}</span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {srv.isOfficial && (
                                <span
                                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                                  style={{ background: "var(--pi-blue-tint)", color: "var(--pi-blue-strong)" }}
                                >
                                  {msg.settings.mcp.official}
                                </span>
                              )}
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase"
                                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                              >
                                {srv.transport}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1.5 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                            {srv.description}
                          </p>

                          {isConfiguring && srv.inputs && (
                            <div
                              className="pic-popover-enter mt-3 space-y-2 rounded-xl p-2.5"
                              style={{ background: "var(--bg-overlay)", border: "0.5px solid var(--border-1)" }}
                            >
                              {srv.inputs.map((inp) => (
                                <div key={inp.name}>
                                  <label className="mb-1 block text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                                    {inp.label}
                                    {inp.required ? " *" : ""}
                                  </label>
                                  <input
                                    type={inp.secret ? "password" : "text"}
                                    value={inputDrafts[srv.id]?.[inp.name] ?? inp.defaultValue ?? ""}
                                    onChange={(e) =>
                                      setInputDrafts((prev) => ({
                                        ...prev,
                                        [srv.id]: {
                                          ...prev[srv.id],
                                          [inp.name]: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder={inp.placeholder || inp.name}
                                    className="w-full rounded-lg px-2.5 py-1 font-mono text-[11.5px] outline-none"
                                    style={{
                                      background: "var(--bg-input)",
                                      border: "1px solid var(--border-2)",
                                      color: "var(--text-primary)",
                                    }}
                                  />
                                </div>
                              ))}
                              <div className="flex justify-end gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setConfiguringServerId(null)}
                                  className="macos-pill-btn px-2.5 py-1 text-[11px]"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  {msg.common.cancel}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleInstallFromMarket(srv)}
                                  className="macos-pill-btn px-3 py-1 text-[11px] font-medium"
                                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                                >
                                  {busy ? "..." : msg.settings.mcp.install}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div
                          className="mt-3 flex items-center justify-between gap-2 pt-2 text-[11px]"
                          style={{ borderTop: "0.5px solid var(--divider)" }}
                        >
                          <div className="flex min-w-0 items-center gap-1.5 truncate">
                            <span className="truncate font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                              {srv.url || `${srv.command ?? ""} ${(srv.args ?? []).join(" ")}`}
                            </span>
                            {srv.indexSource && (
                              <span
                                className="max-w-[90px] shrink-0 truncate rounded px-1.5 py-0.5 text-[10px]"
                                title={srv.indexSource}
                                style={{ background: "var(--bg-overlay)", color: "var(--text-tertiary)" }}
                              >
                                {srv.indexSource}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {srv.homepage && (
                              <a
                                href={srv.homepage}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded p-1 hover:bg-[var(--hover-bg)]"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            {!isConfiguring && (
                              <button
                                type="button"
                                disabled={busy || Boolean(srv.installed)}
                                onClick={() => {
                                  if (hasInputs) {
                                    setConfiguringServerId(srv.id);
                                  } else {
                                    void handleInstallFromMarket(srv);
                                  }
                                }}
                                className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium disabled:opacity-60"
                                style={{
                                  background: srv.installed ? "var(--bg-overlay)" : "var(--accent)",
                                  color: srv.installed ? "var(--text-secondary)" : "var(--accent-text)",
                                  border: srv.installed ? "1px solid var(--border-2)" : undefined,
                                }}
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : !srv.installed ? (
                                  <Download className="h-3 w-3" />
                                ) : null}
                                <span>
                                  {srv.installed
                                    ? msg.settings.mcp.installed
                                    : hasInputs
                                      ? msg.settings.mcp.configureInstall
                                      : msg.settings.mcp.install}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {remainingCount > 0 && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      className="macos-pill-btn px-4 py-1.5 text-[12px] font-medium tabular-nums hover:bg-[var(--hover-bg)]"
                      style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
                    >
                      {formatMsg(msg.settings.mcp.loadMore, { remaining: remainingCount.toLocaleString() })}
                    </button>
                  </div>
                )}
              </>
            )}
          </SettingsCard>
        </div>
      ) : (
        <div key="configured" className="pic-view-enter">
          <SettingsCard
            title={msg.settings.sections.mcp}
            actions={
              <div className="flex flex-wrap items-center gap-2">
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
                  <span>{msg.common.importJson}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void probeRuntime()}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)" }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRuntime ? "animate-spin" : ""}`} />
                  <span>{msg.common.probe}</span>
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
                  <span>{msg.settings.mcp.addServer}</span>
                </button>
              </div>
            }
          >
            {showAddForm && (
              <div
                className="pic-popover-enter mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.mcp.serverName}
                    </label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={msg.settings.mcp.serverNamePlaceholder}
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
                      {msg.settings.mcp.transport}
                    </label>
                    <SegmentedControl<"stdio" | "http">
                      value={mode}
                      onChange={setMode}
                      rounded="full"
                      options={[
                        { value: "stdio", label: "STDIO" },
                        { value: "http", label: "HTTP" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.mcp.toolExposure}
                    </label>
                    <SelectDropdown<"codemode" | "deferred" | "direct" | "hidden">
                      value={exposure}
                      onChange={setExposure}
                      className="w-full"
                      options={exposureOptions}
                    />
                  </div>
                </div>

                {mode === "stdio" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                        {msg.settings.mcp.command}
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
                        {msg.settings.mcp.args}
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
                      {msg.settings.mcp.httpUrl}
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

            {showImportForm && (
              <div
                className="pic-popover-enter mb-4 space-y-2.5 rounded-2xl p-4 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
              >
                <div className="font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.mcp.pasteJson}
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
                    {msg.common.import}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {Object.entries(servers).length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center text-[12px]">
                  <span style={{ color: "var(--text-tertiary)" }}>{msg.settings.mcp.empty}</span>
                  <button
                    type="button"
                    onClick={() => setTab("marketplace")}
                    className="macos-pill-btn px-3 py-1 font-medium hover:bg-[var(--hover-bg)]"
                    style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                  >
                    {msg.settings.mcp.emptyAction}
                  </button>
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
                              className="rounded-full px-2 py-0.5 text-[10px] tabular-nums"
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
                              {rt.state === "connected" ? msg.settings.mcp.connected : rt.state} (
                              {formatMsg(msg.settings.mcp.toolsCount, {
                                count: rt.tools?.length ?? 0,
                              })}
                              )
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <SelectDropdown<"codemode" | "deferred" | "direct" | "hidden">
                            value={
                              (cfg.exposure ?? "codemode") as
                                | "codemode"
                                | "deferred"
                                | "direct"
                                | "hidden"
                            }
                            onChange={(v) => {
                              const next = {
                                ...servers,
                                [srvName]: {
                                  ...cfg,
                                  exposure: v,
                                },
                              };
                              void saveServers(next);
                            }}
                            size="sm"
                            align="right"
                            className="w-28"
                            options={exposureOptions}
                          />

                          {cfg.url && (
                            <>
                              <button
                                type="button"
                                title={msg.settings.mcp.oauthLogin}
                                onClick={async () => {
                                  await rpc("mcp.auth", {
                                    action: "login",
                                    server: srvName,
                                    local: scope === "project",
                                    projectDir: activeWs?.path,
                                  });
                                  await probeRuntime();
                                }}
                                className="pic-pressable rounded-full p-1 hover:bg-[var(--hover-bg)]"
                              >
                                <LogIn className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={msg.settings.mcp.oauthLogout}
                                onClick={async () => {
                                  await rpc("mcp.auth", {
                                    action: "logout",
                                    server: srvName,
                                    local: scope === "project",
                                    projectDir: activeWs?.path,
                                  });
                                  await probeRuntime();
                                }}
                                className="pic-pressable rounded-full p-1 hover:bg-[var(--hover-bg)]"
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
                            className="pic-pressable rounded-full p-1 hover:bg-[var(--hover-bg)]"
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
      )}
    </div>
  );
}
