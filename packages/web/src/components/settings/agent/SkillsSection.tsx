import { useEffect, useState } from "react";
import { Download, ExternalLink, Loader2, Play, Plus, Search, Trash2, Wand2 } from "lucide-react";
import type { MarketplaceSkill, SkillEntry } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

export function SkillsSection() {
  const msg = useAppStore((s) => s.messages);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);
  const closeSettings = useAppStore((s) => s.closeSettings);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [tab, setTab] = useState<"installed" | "marketplace">("installed");
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("# Instructions\n\nDescribe when and how to run this skill.");
  const [scope, setScope] = useState<"user" | "project">("user");

  // Marketplace state
  const [marketQuery, setMarketQuery] = useState("");
  const [marketCat, setMarketCat] = useState<"all" | "dev" | "docs" | "design" | "productivity">("all");
  const [marketSkills, setMarketSkills] = useState<MarketplaceSkill[]>([]);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [busySkillId, setBusySkillId] = useState<string | null>(null);

  async function loadSkills() {
    const list = await rpc<SkillEntry[]>("resources.listSkills", {
      projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
    }).catch(() => []);
    setSkills(list);
  }

  async function loadMarketplace() {
    setLoadingMarket(true);
    try {
      const res = await rpc<{ skills: MarketplaceSkill[] }>("skills.searchMarketplace", {
        query: marketQuery,
        category: marketCat,
        projectDir: activeWs?.hostKind === "local" ? activeWs.path : undefined,
      });
      setMarketSkills(res.skills);
    } catch {
      setMarketSkills([]);
    } finally {
      setLoadingMarket(false);
    }
  }

  useEffect(() => {
    void loadSkills();
  }, [activeWs?.id]);

  useEffect(() => {
    if (tab === "marketplace") {
      void loadMarketplace();
    }
  }, [tab, marketCat]);

  async function handleSaveSkill() {
    if (!name.trim()) {
      setFormError(msg.settings.skills.errName);
      return;
    }
    if (scope === "project" && !activeWs?.path) {
      setFormError(msg.sidepane.noWorkspace);
      return;
    }
    setFormError("");
    await rpc("resources.saveSkill", {
      name: name.trim(),
      description: description.trim() || msg.settings.skills.defaultDesc,
      body,
      scope,
      projectDir: activeWs?.path,
    });
    setShowCreate(false);
    setName("");
    setDescription("");
    pushToast(msg.common.saved, "info");
    await loadSkills();
  }

  async function handleInstallFromMarket(sk: MarketplaceSkill) {
    if (scope === "project" && !activeWs?.path) {
      pushToast(msg.sidepane.noWorkspace, "error");
      return;
    }
    setBusySkillId(sk.id);
    try {
      await rpc(
        "skills.installFromMarket",
        {
          source: sk.source,
          skillId: sk.skillId,
          name: sk.name,
          description: sk.description,
          scope,
          projectDir: scope === "project" ? activeWs?.path : undefined,
        },
        20_000,
      );
      pushToast(formatMsg(msg.settings.skills.installedMarketToast, { name: sk.name }), "info");
      await loadSkills();
      await loadMarketplace();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusySkillId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg p-0.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
        >
          <button
            type="button"
            onClick={() => setTab("installed")}
            className="rounded-md px-3 py-1 font-medium"
            style={{
              background: tab === "installed" ? "var(--bg-overlay)" : "transparent",
              color: tab === "installed" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            {msg.settings.skills.installedTab} ({skills.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("marketplace")}
            className="rounded-md px-3 py-1 font-medium"
            style={{
              background: tab === "marketplace" ? "var(--bg-overlay)" : "transparent",
              color: tab === "marketplace" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            {msg.settings.skills.marketplaceTab}
          </button>
        </div>

        <SelectDropdown<"user" | "project">
          value={scope}
          onChange={setScope}
          size="sm"
          align="right"
          className="w-40"
          options={[
            { value: "user", label: msg.common.userScope },
            { value: "project", label: msg.common.projectScope },
          ]}
        />
      </div>

      {tab === "installed" ? (
        <>
          <SettingsCard title={msg.settings.sections.skills}>
            <SettingsRow label={msg.settings.skills.enableCommands}>
              <ToggleSwitch
                checked={piSettings.enableSkillCommands ?? true}
                onChange={(v) => void updatePiSettings({ enableSkillCommands: v })}
              />
            </SettingsRow>
          </SettingsCard>

          <SettingsCard
            title={formatMsg(msg.settings.skills.discoveredTitle, { count: skills.length })}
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
                className="mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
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
                    <SelectDropdown<"user" | "project">
                      value={scope}
                      onChange={setScope}
                      className="w-full"
                      options={[
                        { value: "user", label: msg.common.userScope },
                        { value: "project", label: msg.common.projectScope },
                      ]}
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

            <div className="space-y-2">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
                  style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-semibold">
                      <Wand2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                      <span className="font-mono">{skill.name}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: "var(--bg-overlay)" }}>
                        {skill.scope === "project" ? msg.common.projectShort : msg.common.userShort}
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
                      className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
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
                        className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                        style={{ color: "var(--status-error)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SettingsCard>
        </>
      ) : (
        <SettingsCard title={msg.settings.skills.marketplaceTab}>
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
                  if (e.key === "Enter") void loadMarketplace();
                }}
                placeholder={msg.settings.skills.searchMarketplace}
                className="w-full bg-transparent text-[12px] outline-none"
                style={{ color: "var(--text-primary)" }}
              />
            </div>
            <button
              type="button"
              onClick={() => void loadMarketplace()}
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
                className="rounded-full px-3 py-1 text-[11px] font-medium"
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
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {marketSkills.map((sk) => {
                const busy = busySkillId === sk.id;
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
                        {sk.isOfficial && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{ background: "var(--pi-blue-tint)", color: "var(--pi-blue-strong)" }}
                          >
                            {msg.settings.skills.official}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                        {sk.description}
                      </p>
                    </div>

                    <div
                      className="mt-3 flex items-center justify-between gap-2 pt-2 text-[11px]"
                      style={{ borderTop: "0.5px solid var(--divider)" }}
                    >
                      <span style={{ color: "var(--text-tertiary)" }}>
                        {sk.installs > 0
                          ? formatMsg(msg.settings.skills.installsCount, {
                              count: sk.installs.toLocaleString(),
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
                          disabled={busy || Boolean(sk.installed)}
                          onClick={() => void handleInstallFromMarket(sk)}
                          className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium disabled:opacity-60"
                          style={{
                            background: sk.installed ? "var(--bg-overlay)" : "var(--accent)",
                            color: sk.installed ? "var(--text-secondary)" : "var(--accent-text)",
                            border: sk.installed ? "1px solid var(--border-2)" : undefined,
                          }}
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : !sk.installed ? (
                            <Download className="h-3 w-3" />
                          ) : null}
                          <span>
                            {sk.installed ? msg.settings.skills.installed : msg.settings.skills.install}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SettingsCard>
      )}
    </div>
  );
}
