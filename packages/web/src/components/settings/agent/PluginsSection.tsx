import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import {
  BUILTIN_PLUGIN_META,
  type BuiltinPluginId,
  type InstalledPackageInfo,
  type MarketplacePackage,
  type PackageCategory,
} from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, ToggleSwitch } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

const BUILTIN_IDS = [
  "builtin:mcp",
  "builtin:codemode",
  "builtin:tool-search",
  "builtin:llama.cpp",
] as const;

const BUILTIN_PIC_ICONS: Record<BuiltinPluginId, typeof Sliders> = {
  "pic-modes": Sliders,
  "pic-hooks": Webhook,
  "pic-scheduler": Clock,
  "pic-bots": Bot,
  "pic-auto-title": Sparkles,
};

export function PluginsSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const openSettings = useAppStore((s) => s.openSettings);
  const openScheduled = useAppStore((s) => s.openScheduled);
  const openBots = useAppStore((s) => s.openBots);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const { scopeKey, scope, selectedProject, projectDir, setScopeKey } = useSettingsScope();

  const [tab, setTab] = useState<"installed" | "marketplace">("installed");
  const [installed, setInstalled] = useState<InstalledPackageInfo[]>([]);
  const [manualSource, setManualSource] = useState("");

  // Marketplace state
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PackageCategory>("all");
  const [sort, setSort] = useState<"downloads" | "recent" | "name">("downloads");
  const [catalog, setCatalog] = useState<MarketplacePackage[]>([]);
  const [catalogSource, setCatalogSource] = useState<string>("pi.dev");
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [busyPkg, setBusyPkg] = useState<string | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);

  const loadInstalled = useCallback(async () => {
    const list = await rpc<InstalledPackageInfo[]>("packages.listInstalled", {
      projectDir,
    }).catch(() => []);
    setInstalled(list);
  }, [rpc, projectDir]);

  const loadMarketplace = useCallback(
    async (forceRefresh = false) => {
      setLoadingMarket(true);
      try {
        const res = await rpc<{
          packages: MarketplacePackage[];
          total: number;
          source: string;
        }>(
          "packages.searchMarketplace",
          {
            query,
            category,
            sort,
            forceRefresh,
            projectDir,
          },
          25_000,
        );
        setCatalog(res.packages);
        setCatalogSource(res.source);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : msg.settings.plugins.loadFailed, "error");
      } finally {
        setLoadingMarket(false);
      }
    },
    [rpc, query, category, sort, projectDir, pushToast, msg.settings.plugins.loadFailed],
  );

  useEffect(() => {
    void loadInstalled();
  }, [scopeKey, loadInstalled]);

  useEffect(() => {
    if (tab === "marketplace") {
      void loadMarketplace(false);
    }
  }, [tab, category, sort, scopeKey, projectDir]);

  const scopedInstalled = useMemo(
    () => installed.filter((pkg) => pkg.scope === scope),
    [installed, scope],
  );

  async function handleInstall(source: string) {
    setBusyPkg(source);
    setInstallError(null);
    try {
      const res = await rpc<{ exitCode: number; stdout: string; stderr: string }>(
        "packages.install",
        {
          source,
          local: scope === "project",
          projectDir,
        },
        120_000,
      );
      if (res.exitCode !== 0) {
        const errMsg = res.stderr || msg.settings.plugins.installFailed;
        setInstallError(errMsg);
        pushToast(errMsg, "error");
      } else {
        pushToast(formatMsg(msg.settings.plugins.installedToast, { source }), "info");
        setManualSource("");
        await loadInstalled();
        if (tab === "marketplace") {
          await loadMarketplace(false);
        }
      }
    } finally {
      setBusyPkg(null);
    }
  }

  async function handleRemove(source: string, isLocal = false) {
    setBusyPkg(source);
    setInstallError(null);
    try {
      const res = await rpc<{ exitCode: number; stderr: string }>(
        "packages.remove",
        {
          source,
          local: isLocal,
          projectDir,
        },
        60_000,
      );
      if (res.exitCode !== 0) {
        const errMsg = res.stderr || msg.settings.plugins.removeFailed;
        setInstallError(errMsg);
        pushToast(errMsg, "error");
      } else {
        pushToast(formatMsg(msg.settings.plugins.removedToast, { source }), "info");
        await loadInstalled();
        if (tab === "marketplace") {
          await loadMarketplace(false);
        }
      }
    } finally {
      setBusyPkg(null);
    }
  }

  const disabledBuiltins = new Set(
    (piSettings.extensions ?? [])
      .filter((e) => e.startsWith("-builtin:"))
      .map((e) => e.slice(1)),
  );

  function toggleBuiltin(id: string) {
    const current = [...(piSettings.extensions ?? [])].filter(
      (e) => e !== id && e !== `-${id}` && e !== `+${id}`,
    );
    if (!disabledBuiltins.has(id)) {
      current.push(`-${id}`);
    }
    void updatePiSettings({ extensions: current });
  }

  const scopeDisplayName = selectedProject ? selectedProject.name : msg.settings.scope.global;
  const scopeConfigPath = selectedProject
    ? `${selectedProject.path}/.pi/settings.json`
    : "~/.pi/agent/settings.json";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<"installed" | "marketplace">
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "installed",
              label: `${msg.settings.plugins.installedTab} (${scopedInstalled.length + BUILTIN_PLUGIN_META.length})`,
            },
            { value: "marketplace", label: msg.settings.plugins.marketplaceTab },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />

          {tab === "installed" && (
            <button
              type="button"
              disabled={busyPkg === "__update_all__"}
              onClick={async () => {
                setBusyPkg("__update_all__");
                try {
                  await rpc("packages.update", {}, 120_000);
                  pushToast(msg.settings.plugins.updatedToast, "info");
                  await loadInstalled();
                } finally {
                  setBusyPkg(null);
                }
              }}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1.5 text-[12px] hover:bg-[var(--hover-bg)]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyPkg === "__update_all__" ? "animate-spin" : ""}`} />
              <span>{msg.settings.plugins.updateAll}</span>
            </button>
          )}
        </div>
      </div>

      {installError && (
        <div
          className="flex items-start justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
          style={{
            background: "rgba(217, 83, 79, 0.1)",
            border: "1px solid var(--status-error)",
            color: "var(--text-primary)",
          }}
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--status-error)" }} />
            <pre className="min-w-0 whitespace-pre-wrap break-all font-mono text-[11.5px]">
              {installError}
            </pre>
          </div>
          <button
            type="button"
            onClick={() => setInstallError(null)}
            className="rounded-full p-1 hover:bg-[var(--hover-bg)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {tab === "installed" ? (
        <div key="installed" className="pic-view-enter space-y-4">
          {/* Card 1 (TOP): User-installed packages + manual install */}
          <SettingsCard
            title={`${msg.settings.plugins.userInstalledTitle} (${scopedInstalled.length})`}
            description={scopeConfigPath}
          >
            <div className="space-y-2">
              {scopedInstalled.length === 0 ? (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-[12px]"
                  style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)", color: "var(--text-tertiary)" }}
                >
                  <span>{msg.settings.plugins.noInstalledInScope}</span>
                  <button
                    type="button"
                    onClick={() => setTab("marketplace")}
                    className="macos-pill-btn shrink-0 px-3 py-1 text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                    style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                  >
                    {msg.settings.plugins.marketplaceTab}
                  </button>
                </div>
              ) : (
                scopedInstalled.map((pkg) => (
                  <div
                    key={`${pkg.scope}:${pkg.source}`}
                    className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[12px]"
                    style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold">
                        <Package className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        <span className="truncate">{pkg.name}</span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px]"
                          style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                        >
                          {pkg.scope === "project" ? scopeDisplayName : msg.settings.plugins.scopeUser} · {pkg.kind}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {pkg.source}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyPkg === pkg.source}
                      onClick={() => void handleRemove(pkg.source, pkg.scope === "project")}
                      className="pic-pressable rounded-lg p-1.5 hover:bg-[var(--hover-bg)] disabled:opacity-50"
                      style={{ color: "var(--status-error)" }}
                      title={msg.settings.plugins.remove}
                    >
                      {busyPkg === pkg.source ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 pt-3" style={{ borderTop: "0.5px solid var(--divider)" }}>
              <div className="mb-2 flex items-center justify-between text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                <span>{msg.settings.plugins.manualInstall}</span>
                <span className="truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                  {formatMsg(msg.settings.plugins.installToScope, { scope: scopeDisplayName })}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={manualSource}
                  onChange={(e) => setManualSource(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && manualSource.trim() && !busyPkg) {
                      void handleInstall(manualSource.trim());
                    }
                  }}
                  placeholder={msg.settings.plugins.manualPlaceholder}
                  className="pic-input-shell min-w-[240px] flex-1 rounded-xl px-3 py-1.5 font-mono text-[12px]"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  disabled={!manualSource.trim() || Boolean(busyPkg)}
                  onClick={() => void handleInstall(manualSource.trim())}
                  className="macos-pill-btn flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-50"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  {busyPkg && busyPkg === manualSource.trim() && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>{msg.settings.plugins.install}</span>
                </button>
              </div>
            </div>
          </SettingsCard>

          {/* Card 2 (BELOW): piC Built-in Plugins */}
          <SettingsCard
            title={msg.settings.plugins.builtinPicTitle}
            description={msg.settings.plugins.builtinPicDesc}
          >
            <div className="space-y-2">
              {BUILTIN_PLUGIN_META.map((item) => {
                const Icon = BUILTIN_PIC_ICONS[item.id];
                const info = msg.settings.plugins.builtinList[item.id];
                const enabled = appSettings.builtinPlugins?.[item.id] !== false;
                const kindLabel =
                  item.kind === "pi-extension"
                    ? msg.settings.plugins.kindExtension
                    : msg.settings.plugins.kindDaemon;

                const handleOpenPluginTarget = () => {
                  if (item.id === "pic-hooks") openSettings("hooks");
                  else if (item.id === "pic-modes") openSettings("behavior");
                  else if (item.id === "pic-auto-title") openSettings("models");
                  else if (item.id === "pic-scheduler") openScheduled();
                  else if (item.id === "pic-bots") openBots();
                };

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "0.5px solid var(--border-1)",
                    }}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                            {info.name}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                            style={{ background: "var(--bg-overlay)", color: "var(--text-tertiary)" }}
                          >
                            {item.id}
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{
                              background:
                                item.kind === "pi-extension"
                                  ? "var(--pi-blue-tint)"
                                  : "var(--accent-tint)",
                              color:
                                item.kind === "pi-extension"
                                  ? "var(--pi-blue-strong)"
                                  : "var(--accent)",
                            }}
                          >
                            {kindLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                          {info.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleOpenPluginTarget}
                        className="macos-pill-btn px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-overlay)]"
                        style={{
                          border: "0.5px solid var(--border-2)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {msg.settings.plugins.configure}
                      </button>
                      <ToggleSwitch
                        checked={enabled}
                        label={info.name}
                        onChange={(next) => {
                          const merged = { ...appSettings.builtinPlugins, [item.id]: next };
                          void updateAppSettings({ builtinPlugins: merged });
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </SettingsCard>

          {/* Card 3 (BOTTOM): Pi Native Built-in Extensions */}
          <SettingsCard title={msg.settings.plugins.builtinTitle}>
            <div className="flex flex-wrap gap-2">
              {BUILTIN_IDS.map((id) => {
                const enabled = !disabledBuiltins.has(id);
                const label =
                  id === "builtin:mcp"
                    ? msg.settings.plugins.builtinMcp
                    : id === "builtin:codemode"
                      ? msg.settings.plugins.builtinCodemode
                      : id === "builtin:tool-search"
                        ? msg.settings.plugins.builtinToolSearch
                        : msg.settings.plugins.builtinLlama;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleBuiltin(id)}
                    className="pic-pressable rounded-xl px-3 py-1.5 text-[12px] font-medium"
                    style={{
                      background: enabled ? "var(--accent-tint)" : "var(--bg-surface-2)",
                      border: `1px solid ${enabled ? "var(--accent)" : "var(--border-1)"}`,
                      color: enabled ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {label} ({id})
                  </button>
                );
              })}
            </div>
          </SettingsCard>
        </div>
      ) : (
        <div key="marketplace" className="pic-view-enter">
          <SettingsCard
            title={msg.settings.plugins.catalogTitle}
            description={formatMsg(msg.settings.plugins.catalogSummary, {
              source: catalogSource,
              count: catalog.length,
            })}
            actions={
              <button
                type="button"
                onClick={() => void loadMarketplace(true)}
                className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
                style={{ border: "1px solid var(--border-2)" }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingMarket ? "animate-spin" : ""}`} />
                <span>{msg.settings.plugins.refresh}</span>
              </button>
            }
          >
            {/* Search + Sort + Category Filter */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div
                className="pic-input-shell flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5"
                style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
              >
                <Search className="h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void loadMarketplace(false);
                  }}
                  placeholder={msg.settings.plugins.searchPlaceholder}
                  className="w-full bg-transparent text-[13px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>

              <SelectDropdown<"downloads" | "recent" | "name">
                value={sort}
                onChange={setSort}
                align="right"
                className="w-40"
                options={[
                  { value: "downloads", label: msg.settings.plugins.sortDownloads },
                  { value: "recent", label: msg.settings.plugins.sortRecent },
                  { value: "name", label: msg.settings.plugins.sortName },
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
                  { id: "all", label: msg.settings.plugins.catAll },
                  { id: "extension", label: msg.settings.plugins.catExtension },
                  { id: "skill", label: msg.settings.plugins.catSkill },
                  { id: "theme", label: msg.settings.plugins.catTheme },
                  { id: "prompt", label: msg.settings.plugins.catPrompt },
                  { id: "package", label: msg.settings.plugins.catPackage },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="pic-pressable rounded-full px-3 py-1 text-[11px] font-medium"
                  style={{
                    background: category === cat.id ? "var(--accent)" : "var(--bg-surface-2)",
                    color: category === cat.id ? "var(--accent-text)" : "var(--text-secondary)",
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {loadingMarket ? (
              <div className="flex h-40 items-center justify-center gap-2 text-[13px]" style={{ color: "var(--text-secondary)" }}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{msg.common.loading}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {catalog.slice(0, 60).map((pkg) => {
                  const npmSource = `npm:${pkg.name}`;
                  const installedEntry = scopedInstalled.find(
                    (p) => p.name === pkg.name || p.source === npmSource || p.source === pkg.name,
                  );
                  const isInstalledInScope = Boolean(installedEntry);
                  const busy = busyPkg === npmSource || (installedEntry ? busyPkg === installedEntry.source : false);
                  return (
                    <div
                      key={pkg.name}
                      className="flex flex-col justify-between rounded-xl p-3.5"
                      style={{
                        background: "var(--bg-surface-2)",
                        border: "0.5px solid var(--border-1)",
                      }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate font-mono text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
                            {pkg.name}
                          </span>
                          <div className="flex shrink-0 gap-1">
                            {pkg.types.map((t) => (
                              <span
                                key={t}
                                className="rounded px-1.5 py-0.5 text-[10px] capitalize"
                                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                          {pkg.description || msg.settings.plugins.defaultDesc}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 pt-2 text-[11px]" style={{ borderTop: "0.5px solid var(--divider)" }}>
                        <div className="flex items-center gap-2 truncate" style={{ color: "var(--text-tertiary)" }}>
                          <span>{pkg.author || msg.settings.plugins.communityAuthor}</span>
                          <span>·</span>
                          <span className="tabular-nums">{pkg.downloadsLabel || `${pkg.downloads.toLocaleString()}/mo`}</span>
                          {pkg.dateLabel && (
                            <>
                              <span>·</span>
                              <span>{pkg.dateLabel}</span>
                            </>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <a
                            href={pkg.repoUrl || pkg.piDevUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded p-1 hover:bg-[var(--hover-bg)]"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          {isInstalledInScope && installedEntry ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleRemove(installedEntry.source, scope === "project")
                              }
                              className="rounded-lg px-2.5 py-1 font-medium"
                              style={{
                                background: "var(--bg-overlay)",
                                border: "1px solid var(--border-2)",
                                color: "var(--status-error)",
                              }}
                            >
                              {busy ? "..." : msg.settings.plugins.remove}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleInstall(npmSource)}
                              className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
                              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                            >
                              <Download className="h-3 w-3" />
                              <span>{busy ? "..." : msg.settings.plugins.install}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SettingsCard>
        </div>
      )}
    </div>
  );
}
