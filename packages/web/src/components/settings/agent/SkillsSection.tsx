import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Database,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wand2,
} from "lucide-react";
import type { MarketIndexSource, MarketplaceSkill, SkillEntry } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { formatCompactNumber } from "../../../lib/format.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

const PAGE_SIZE = 48;

export function SkillsSection() {
  const msg = useAppStore((s) => s.messages);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);
  const closeSettings = useAppStore((s) => s.closeSettings);

  const { scopeKey, scope, selectedProject, projectDir, setScopeKey } = useSettingsScope();
  const [tab, setTab] = useState<"installed" | "marketplace">("installed");
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("# Instructions\n\nDescribe when and how to run this skill.");

  // Marketplace state
  const [marketQuery, setMarketQuery] = useState("");
  const [marketCat, setMarketCat] = useState<"all" | "dev" | "docs" | "design" | "productivity">("all");
  const [marketSort, setMarketSort] = useState<"popular" | "name">("popular");
  const [marketSkills, setMarketSkills] = useState<MarketplaceSkill[]>([]);
  const [activeSourcesLabel, setActiveSourcesLabel] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [busySkillId, setBusySkillId] = useState<string | null>(null);

  // Custom index sources state
  const [showSources, setShowSources] = useState(false);
  const [srcType, setSrcType] = useState<"github-repo" | "json-url">("github-repo");
  const [srcName, setSrcName] = useState("");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcErr, setSrcErr] = useState("");

  const sources = appSettings.skillMarketSources ?? [];

  const loadSkills = useCallback(async () => {
    const list = await rpc<SkillEntry[]>("resources.listSkills", {
      projectDir,
    }).catch(() => []);
    setSkills(list);
  }, [rpc, projectDir]);

  async function loadMarketplace(forceRefresh = false) {
    setLoadingMarket(true);
    try {
      const res = await rpc<{
        skills: MarketplaceSkill[];
        total?: number;
        source?: string;
        activeSources?: string[];
      }>(
        "skills.searchMarketplace",
        {
          query: marketQuery,
          category: marketCat,
          sort: marketSort,
          forceRefresh,
          projectDir,
        },
        25_000,
      );
      setMarketSkills(res.skills);
      setActiveSourcesLabel(res.activeSources?.join(" + ") || res.source || "curated");
      setVisibleCount(PAGE_SIZE);
    } catch {
      setMarketSkills([]);
    } finally {
      setLoadingMarket(false);
    }
  }

  useEffect(() => {
    void loadSkills();
  }, [scope, loadSkills]);

  useEffect(() => {
    if (tab === "marketplace") {
      void loadMarketplace(false);
    }
  }, [tab, marketCat, marketSort, appSettings.skillMarketSources, scope, projectDir]);

  const scopedSkills = useMemo(
    () =>
      scope === "user"
        ? skills.filter((s) => s.scope === "user" || s.scope === "agents")
        : skills.filter((s) => s.scope === "project"),
    [skills, scope],
  );

  async function handleToggleSource(id: string, enabled: boolean) {
    const next = sources.map((s) => (s.id === id ? { ...s, enabled } : s));
    await updateAppSettings({ skillMarketSources: next });
  }

  async function handleRemoveSource(id: string) {
    const next = sources.filter((s) => s.id !== id);
    await updateAppSettings({ skillMarketSources: next });
    pushToast(msg.settings.skills.sourceRemoved, "info");
  }

  async function handleAddSource() {
    const cleanName = srcName.trim();
    const cleanUrl = srcUrl.trim();
    if (!cleanName || !cleanUrl) {
      setSrcErr(msg.settings.skills.sourceErrRequired);
      return;
    }
    setSrcErr("");
    const newSrc: MarketIndexSource = {
      id: `skill-src-${Date.now().toString(36)}`,
      name: cleanName,
      kind: "skills",
      type: srcType,
      url: cleanUrl,
      enabled: true,
      builtin: false,
    };
    await updateAppSettings({ skillMarketSources: [...sources, newSrc] });
    setSrcName("");
    setSrcUrl("");
    pushToast(msg.settings.skills.sourceAdded, "info");
  }

  async function handleSaveSkill() {
    if (!name.trim()) {
      setFormError(msg.settings.skills.errName);
      return;
    }
    if (scope === "project" && !projectDir) {
      setFormError(msg.settings.personalization.selectProjectFirst);
      return;
    }
    setFormError("");
    await rpc("resources.saveSkill", {
      name: name.trim(),
      description: description.trim() || msg.settings.skills.defaultDesc,
      body,
      scope,
      projectDir,
    });
    setShowCreate(false);
    setName("");
    setDescription("");
    pushToast(msg.common.saved, "info");
    await loadSkills();
  }

  async function handleInstallFromMarket(sk: MarketplaceSkill) {
    if (scope === "project" && !projectDir) {
      pushToast(msg.settings.personalization.selectProjectFirst, "error");
      return;
    }
    setBusySkillId(sk.id);
    try {
      await rpc(
        "skills.installFromMarket",
        {
          source: sk.source,
          skillId: sk.skillId,
          skillPath: sk.skillPath,
          name: sk.name,
          description: sk.description,
          scope,
          projectDir,
        },
        20_000,
      );
      pushToast(formatMsg(msg.settings.skills.installedMarketToast, { name: sk.name }), "info");
      await loadSkills();
      await loadMarketplace(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusySkillId(null);
    }
  }

  const visibleSkills = marketSkills.slice(0, visibleCount);
  const remainingCount = Math.max(0, marketSkills.length - visibleCount);
  const installedSkillNames = useMemo(
    () => new Set(scopedSkills.map((s) => s.name)),
    [scopedSkills],
  );
  const scopeConfigPath = selectedProject
    ? `${selectedProject.path}/.pi/skills`
    : "~/.pi/agent/skills";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<"installed" | "marketplace">
          value={tab}
          onChange={setTab}
          options={[
            { value: "installed", label: `${msg.settings.skills.installedTab} (${scopedSkills.length})` },
            { value: "marketplace", label: msg.settings.skills.marketplaceTab },
          ]}
        />

        <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />
      </div>

      {tab === "installed" ? (
        <div key="installed" className="pic-view-enter space-y-4">
          <SettingsCard title={msg.settings.sections.skills}>
            <SettingsRow label={msg.settings.skills.enableCommands}>
              <ToggleSwitch
                checked={piSettings.enableSkillCommands ?? true}
                onChange={(v) => void updatePiSettings({ enableSkillCommands: v })}
              />
            </SettingsRow>
          </SettingsCard>

          <SettingsCard
            title={`${msg.settings.skills.discoveredTitle} (${scopedSkills.length})`}
            description={formatMsg(msg.settings.scope.targetPath, { path: scopeConfigPath })}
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
                <span>{msg.settings.skills.newSkill}</span>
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
                      {msg.settings.skills.name}
                    </label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={msg.settings.skills.namePlaceholder}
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
                      {msg.settings.skills.scope}
                    </label>
                    <SettingsScopeMenu
                      value={scopeKey}
                      onChange={setScopeKey}
                      size="md"
                      align="right"
                      className="w-full max-w-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.settings.skills.triggerDesc}
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={msg.settings.skills.triggerPlaceholder}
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
                    {msg.settings.skills.instructions}
                  </label>
                  <textarea
                    rows={5}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full rounded-xl p-3 font-mono text-[12px] outline-none"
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
                    onClick={() => void handleSaveSkill()}
                    className="macos-pill-btn px-4 py-1.5 font-medium"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    {msg.common.save}
                  </button>
                </div>
              </div>
            )}

            {scopedSkills.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center text-[12px]">
                <span style={{ color: "var(--text-tertiary)" }}>{msg.settings.skills.emptyInstalled}</span>
                <button
                  type="button"
                  onClick={() => setTab("marketplace")}
                  className="macos-pill-btn px-3 py-1 font-medium hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                >
                  {msg.settings.skills.marketplaceTab}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {scopedSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
                    style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold">
                        <Wand2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        <span className="truncate font-mono">{skill.name}</span>
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px]" style={{ background: "var(--bg-overlay)" }}>
                          {skill.scope === "project" && selectedProject
                            ? selectedProject.name
                            : msg.common.userShort}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                        {skill.description}
                      </p>
                      <div className="mt-0.5 truncate font-mono text-[10px]" style={{ color: "var(--text-caption)" }}>
                        {skill.filePath}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setComposerPrefill(`/skill:${skill.name} `);
                          closeSettings();
                        }}
                        className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium hover:bg-[var(--hover-bg)]"
                        style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                      >
                        <Play className="h-3 w-3" />
                        <span>{msg.common.tryIt}</span>
                      </button>
                      {(skill.scope === "user" || skill.scope === "project") && (
                        <button
                          type="button"
                          onClick={async () => {
                            await rpc("resources.deleteSkill", { dirPath: skill.dirPath });
                            await loadSkills();
                          }}
                          className="pic-pressable rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                          style={{ color: "var(--status-error)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SettingsCard>
        </div>
      ) : (
        <div key="marketplace" className="pic-view-enter">
          <SettingsCard
            title={msg.settings.skills.marketplaceTab}
            description={formatMsg(msg.settings.skills.catalogSummary, {
              count: marketSkills.length.toLocaleString(),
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
                  <span>{msg.settings.skills.sourcesBtn} ({sources.filter((s) => s.enabled).length})</span>
                </button>
                <button
                  type="button"
                  disabled={loadingMarket}
                  onClick={() => void loadMarketplace(true)}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)" }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingMarket ? "animate-spin" : ""}`} />
                  <span>{msg.settings.skills.refresh}</span>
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
                  {msg.settings.skills.sourcesTitle}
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
                            {src.builtin ? msg.settings.skills.sourceBuiltin : msg.settings.skills.sourceCustom}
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
                    {msg.settings.skills.addSource}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      value={srcName}
                      onChange={(e) => setSrcName(e.target.value)}
                      placeholder={msg.settings.skills.sourceNamePlaceholder}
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
                        { value: "github-repo", label: msg.settings.skills.sourceTypeGithub },
                        { value: "json-url", label: msg.settings.skills.sourceTypeJson },
                      ]}
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={srcUrl}
                        onChange={(e) => setSrcUrl(e.target.value)}
                        placeholder={
                          srcType === "github-repo"
                            ? msg.settings.skills.sourceUrlGithubPlaceholder
                            : msg.settings.skills.sourceUrlJsonPlaceholder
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
                  placeholder={msg.settings.skills.searchMarketplace}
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
                  { value: "popular", label: msg.settings.skills.sortPopular },
                  { value: "name", label: msg.settings.skills.sortName },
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
                  { id: "all", label: msg.settings.skills.catAll },
                  { id: "dev", label: msg.settings.skills.catDev },
                  { id: "docs", label: msg.settings.skills.catDocs },
                  { id: "design", label: msg.settings.skills.catDesign },
                  { id: "productivity", label: msg.settings.skills.catProductivity },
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
            ) : visibleSkills.length === 0 ? (
              <div className="py-8 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                {msg.settings.skills.emptyMarket}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {visibleSkills.map((sk) => {
                    const busy = busySkillId === sk.id;
                    const isInstalledInScope = installedSkillNames.has(sk.name);
                    return (
                      <div
                        key={sk.id}
                        className="flex flex-col justify-between rounded-2xl p-3.5 text-[12px]"
                        style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                                <Wand2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                                <span className="truncate">{sk.name}</span>
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                                {sk.source}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {sk.isOfficial && (
                                <span
                                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                                  style={{ background: "var(--pi-blue-tint)", color: "var(--pi-blue-strong)" }}
                                >
                                  {msg.settings.skills.official}
                                </span>
                              )}
                              {sk.indexSource && (
                                <span
                                  className="max-w-[96px] truncate rounded px-1.5 py-0.5 text-[10px]"
                                  title={sk.indexSource}
                                  style={{ background: "var(--bg-overlay)", color: "var(--text-tertiary)" }}
                                >
                                  {sk.indexSource}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="mt-2 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                            {sk.description}
                          </p>
                        </div>

                        <div
                          className="mt-3 flex items-center justify-between gap-2 pt-2 text-[11px]"
                          style={{ borderTop: "0.5px solid var(--divider)" }}
                        >
                          <span className="tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                            {sk.installs > 0
                              ? formatMsg(msg.settings.skills.installsCount, {
                                  count: formatCompactNumber(sk.installs),
                                })
                              : sk.category}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {sk.repoUrl && (
                              <a
                                href={sk.repoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded p-1 hover:bg-[var(--hover-bg)]"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={busy || isInstalledInScope}
                              onClick={() => void handleInstallFromMarket(sk)}
                              className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium disabled:opacity-60"
                              style={{
                                background: isInstalledInScope ? "var(--bg-overlay)" : "var(--accent)",
                                color: isInstalledInScope ? "var(--text-secondary)" : "var(--accent-text)",
                                border: isInstalledInScope ? "1px solid var(--border-2)" : undefined,
                              }}
                            >
                              {busy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : !isInstalledInScope ? (
                                <Download className="h-3 w-3" />
                              ) : null}
                              <span>
                                {isInstalledInScope ? msg.settings.skills.installed : msg.settings.skills.install}
                              </span>
                            </button>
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
                      {formatMsg(msg.settings.skills.loadMore, { remaining: remainingCount.toLocaleString() })}
                    </button>
                  </div>
                )}
              </>
            )}
          </SettingsCard>
        </div>
      )}
    </div>
  );
}
