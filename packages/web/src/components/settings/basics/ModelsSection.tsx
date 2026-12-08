import { useEffect, useMemo, useState } from "react";
import { ChevronDown, KeyRound, LogIn, LogOut, Plus, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import {
  getSupportedThinkingLevels,
  type CustomModelDef,
  type CustomProviderConfig,
  type PiAuthProviderStatus,
  type PiModelsConfig,
  type ThinkingLevel,
} from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow } from "../../common/BrandMark.js";
import { ModelSelector } from "../../common/ModelSelector.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

export function ModelsSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const piSettings = useAppStore((s) => s.piSettings);
  const availableModels = useAppStore((s) => s.availableModels);
  const refreshAvailableModels = useAppStore((s) => s.refreshAvailableModels);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const [authList, setAuthList] = useState<PiAuthProviderStatus[]>([]);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [modelsConfig, setModelsConfig] = useState<PiModelsConfig>({ providers: {} });
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [showManual, setShowManual] = useState(false);

  // New custom provider collapsible form
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [newProvId, setNewProvId] = useState("");
  const [newBaseUrl, setNewBaseUrl] = useState("https://api.openai.com/v1");
  const [newApi, setNewApi] = useState("openai-completions");
  const [newApiKey, setNewApiKey] = useState("");
  const [providerError, setProviderError] = useState("");
  const [newModelDraft, setNewModelDraft] = useState<Record<string, string>>({});
  const [providerQuery, setProviderQuery] = useState("");
  const [providerCategory, setProviderCategory] = useState<"all" | "popular" | "china" | "cloud">("all");

  async function loadData() {
    const [auths, custom] = await Promise.all([
      rpc<PiAuthProviderStatus[]>("models.listAuthStatuses").catch(() => []),
      rpc<PiModelsConfig>("models.getCustomConfig").catch(() => ({ providers: {} })),
    ]);
    setAuthList(auths);
    setModelsConfig(custom);
  }

  useEffect(() => {
    void loadData();
    if (availableModels.length === 0) {
      void refreshAvailableModels();
    }
  }, []);

  async function handleRefreshModels() {
    setRefreshingModels(true);
    try {
      await refreshAvailableModels(true);
    } finally {
      setRefreshingModels(false);
    }
  }

  async function handleSaveKey(providerId: string) {
    const key = keyDrafts[providerId]?.trim();
    if (!key) return;
    const next = await rpc<PiAuthProviderStatus[]>("models.setApiKey", { providerId, apiKey: key });
    setAuthList(next);
    setKeyDrafts((prev) => ({ ...prev, [providerId]: "" }));
    pushToast(msg.common.saved, "info");
  }

  async function handleSaveModelsConfig(nextConfig: PiModelsConfig) {
    const saved = await rpc<PiModelsConfig>("models.saveCustomConfig", { config: nextConfig });
    setModelsConfig(saved);
    pushToast(msg.common.saved, "info");
    void refreshAvailableModels(true);
  }

  function handleAddCustomProvider() {
    const id = newProvId.trim();
    if (!id || !newBaseUrl.trim()) {
      setProviderError(msg.settings.models.providerRequired);
      return;
    }
    setProviderError("");
    const providers: Record<string, CustomProviderConfig> = { ...modelsConfig.providers };
    providers[id] = {
      baseUrl: newBaseUrl.trim(),
      api: newApi,
      apiKey: newApiKey.trim() || undefined,
      models: [],
    };
    setNewProvId("");
    setNewApiKey("");
    setShowAddProvider(false);
    void handleSaveModelsConfig({ providers });
  }

  function handleAddModelToProvider(providerId: string) {
    const modelId = newModelDraft[providerId]?.trim();
    if (!modelId) return;
    const providers: Record<string, CustomProviderConfig> = { ...modelsConfig.providers };
    const existing: CustomProviderConfig = providers[providerId] ?? {};
    const newModel: CustomModelDef = {
      id: modelId,
      name: modelId,
      reasoning: true,
      input: ["text", "image"],
      contextWindow: 128000,
      maxTokens: 16384,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    };
    providers[providerId] = {
      ...existing,
      models: [...(existing.models ?? []), newModel],
    };
    setNewModelDraft((prev) => ({ ...prev, [providerId]: "" }));
    void handleSaveModelsConfig({ providers });
  }

  const defaultSpec =
    piSettings.defaultProvider && piSettings.defaultModel
      ? `${piSettings.defaultProvider}/${piSettings.defaultModel}`
      : piSettings.defaultModel ?? "";

  const selectedDefaultModelObj = useMemo(() => {
    if (!defaultSpec) return null;
    return (
      availableModels.find(
        (m) => `${m.provider}/${m.id}` === defaultSpec || m.id === defaultSpec,
      ) ?? null
    );
  }, [availableModels, defaultSpec]);

  const supportedDefaultThinkingLevels = useMemo(
    () => getSupportedThinkingLevels(selectedDefaultModelObj),
    [selectedDefaultModelObj],
  );

  const subscriptionProviders = useMemo(
    () => authList.filter((p) => p.supportsOAuth),
    [authList],
  );

  const filteredBuiltinApiProviders = useMemo(() => {
    const q = providerQuery.trim().toLowerCase();
    return authList
      .filter((p) => p.supportsApiKey !== false)
      .filter((p) => {
        if (providerCategory !== "all" && p.category !== providerCategory) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.envVar || "").toLowerCase().includes(q)
        );
      })
      .toSorted((a, b) => {
        if (a.ready !== b.ready) return a.ready ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [authList, providerQuery, providerCategory]);

  const resolvedDefaultThinking: ThinkingLevel = supportedDefaultThinkingLevels.includes(
    piSettings.defaultThinkingLevel ?? "medium",
  )
    ? (piSettings.defaultThinkingLevel ?? "medium")
    : supportedDefaultThinkingLevels[supportedDefaultThinkingLevels.length - 1] ?? "off";

  const handleSelectDefaultModel = (spec: string) => {
    if (!spec) {
      void updatePiSettings({ defaultProvider: undefined, defaultModel: undefined });
      return;
    }
    const firstSlash = spec.indexOf("/");
    if (firstSlash > 0) {
      void updatePiSettings({
        defaultProvider: spec.slice(0, firstSlash),
        defaultModel: spec.slice(firstSlash + 1),
      });
    } else {
      void updatePiSettings({ defaultModel: spec });
    }
  };

  const roles = appSettings.modelRoles;
  const imageModels = availableModels.filter((m) => m.input?.includes("image"));
  const imagePool = imageModels.length > 0 ? imageModels : availableModels;

  const updateRole = (patch: Partial<typeof roles>) => {
    void updateAppSettings({ modelRoles: { ...roles, ...patch } });
  };

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.models.defaultsTitle}
        actions={
          <button
            type="button"
            onClick={() => void handleRefreshModels()}
            className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
            style={{ border: "1px solid var(--border-2)" }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingModels ? "animate-spin" : ""}`} />
            <span>{msg.settings.models.refreshModels}</span>
          </button>
        }
      >
        <SettingsRow label={msg.settings.models.defaultChatModel}>
          <ModelSelector
            value={defaultSpec}
            onChange={handleSelectDefaultModel}
            models={availableModels}
            specialOptions={[{ value: "", label: msg.settings.models.autoOption }]}
            placeholder={msg.settings.models.defaultChatModel}
            widthClass="w-72"
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.models.defaultThinking}>
          <SelectDropdown<ThinkingLevel>
            value={resolvedDefaultThinking}
            onChange={(v) => void updatePiSettings({ defaultThinkingLevel: v })}
            align="right"
            className="w-40"
            options={supportedDefaultThinkingLevels.map((lvl) => ({
              value: lvl,
              label: msg.common.thinkingLevels[lvl],
            }))}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.models.cacheWarming}>
          <SelectDropdown<"idle" | "streaming" | "off">
            value={piSettings.cacheWarming ?? "idle"}
            onChange={(v) => void updatePiSettings({ cacheWarming: v })}
            align="right"
            className="w-40"
            options={[
              { value: "idle", label: msg.settings.models.cacheIdle },
              { value: "streaming", label: msg.settings.models.cacheStreaming },
              { value: "off", label: msg.settings.models.cacheOff },
            ]}
          />
        </SettingsRow>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="flex items-center gap-1 text-[11.5px] font-medium hover:underline"
            style={{ color: "var(--text-tertiary)" }}
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showManual ? "rotate-180" : ""}`} />
            <span>{msg.settings.models.manualOverride}</span>
          </button>
          {showManual && (
            <div className="mt-2 grid grid-cols-1 gap-2 rounded-xl p-3 sm:grid-cols-2" style={{ background: "var(--bg-surface-2)" }}>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.defaultProvider}
                </label>
                <input
                  value={piSettings.defaultProvider ?? ""}
                  onChange={(e) =>
                    void updatePiSettings({ defaultProvider: e.target.value || undefined })
                  }
                  placeholder="e.g. magpie"
                  className="w-full rounded-xl px-3 py-1.5 font-mono text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.defaultModel}
                </label>
                <input
                  value={piSettings.defaultModel ?? ""}
                  onChange={(e) =>
                    void updatePiSettings({ defaultModel: e.target.value || undefined })
                  }
                  placeholder="e.g. group/ds-flash"
                  className="w-full rounded-xl px-3 py-1.5 font-mono text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </SettingsCard>

      {/* Specialized Model Roles (Magpie-inspired) */}
      <SettingsCard
        title={msg.settings.models.rolesTitle}
        description={msg.settings.models.rolesDesc}
      >
        <SettingsRow
          label={msg.settings.models.titleModel}
          description={msg.settings.models.titleModelDesc}
        >
          <ModelSelector
            value={roles.titleModel}
            onChange={(v) => updateRole({ titleModel: v })}
            models={availableModels}
            specialOptions={[
              { value: "", label: msg.settings.models.autoOption },
              { value: "off", label: msg.settings.models.offOption },
            ]}
            widthClass="w-72"
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.models.imageGenModel}
          description={msg.settings.models.imageGenModelDesc}
        >
          <ModelSelector
            value={roles.imageGenModel}
            onChange={(v) => updateRole({ imageGenModel: v })}
            models={imagePool}
            specialOptions={[
              { value: "", label: msg.settings.models.autoOption },
              { value: "off", label: msg.settings.models.offOption },
            ]}
            widthClass="w-72"
          />
        </SettingsRow>

        {roles.imageGenModel !== "off" && (
          <SettingsRow label={msg.settings.models.imageGenTimeout}>
            <div
              className="inline-flex rounded-full p-0.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
            >
              {[5, 10, 15, 30, 60].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => updateRole({ imageGenTimeoutMin: min })}
                  className="rounded-full px-3 py-1 font-medium transition-all"
                  style={{
                    background:
                      roles.imageGenTimeoutMin === min ? "var(--bg-surface-1)" : "transparent",
                    color:
                      roles.imageGenTimeoutMin === min
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    boxShadow:
                      roles.imageGenTimeoutMin === min ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
                  }}
                >
                  {min}m
                </button>
              ))}
            </div>
          </SettingsRow>
        )}

        <SettingsRow
          label={msg.settings.models.compactModel}
          description={msg.settings.models.compactModelDesc}
        >
          <ModelSelector
            value={roles.compactModel}
            onChange={(v) => updateRole({ compactModel: v })}
            models={availableModels}
            specialOptions={[{ value: "", label: msg.settings.models.autoOption }]}
            widthClass="w-72"
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.models.fastModel}
          description={msg.settings.models.fastModelDesc}
        >
          <ModelSelector
            value={roles.fastModel}
            onChange={(v) => updateRole({ fastModel: v })}
            models={availableModels}
            specialOptions={[{ value: "", label: msg.settings.models.autoOption }]}
            widthClass="w-72"
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.models.subagentDefaultModel}
          description={msg.settings.models.subagentDefaultModelDesc}
        >
          <ModelSelector
            value={roles.subagentDefaultModel}
            onChange={(v) => updateRole({ subagentDefaultModel: v })}
            models={availableModels}
            specialOptions={[{ value: "", label: msg.settings.models.autoOption }]}
            widthClass="w-72"
          />
        </SettingsRow>
      </SettingsCard>

      {/* 1. Subscriptions (Pi Built-in OAuth Providers) */}
      <SettingsCard
        title={msg.settings.models.subscriptionsTitle}
        description={msg.settings.models.subscriptionsDesc}
      >
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {subscriptionProviders.map((p) => (
            <div
              key={`sub-${p.id}`}
              className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: p.ready ? "var(--status-online)" : "var(--text-tertiary)" }}
                  />
                  <span className="truncate">{p.oauthName || p.name}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px]">
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      background: p.ready ? "rgba(46,158,104,0.16)" : "var(--bg-surface-3)",
                      color: p.ready ? "var(--status-online)" : "var(--text-tertiary)",
                    }}
                  >
                    {p.ready ? msg.settings.models.ready : msg.settings.models.notReady}
                  </span>
                  <span className="truncate font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                    {p.maskedKey || p.id}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    pushToast(
                      formatMsg(msg.settings.models.oauthOpening, { name: p.oauthName || p.name }),
                      "info",
                    );
                    await rpc("models.loginOAuth", { providerId: p.id }, 120_000);
                    await loadData();
                    void handleRefreshModels();
                  }}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  <LogIn className="h-3 w-3" />
                  <span>{msg.settings.models.signInOAuth}</span>
                </button>
                {p.hasStoredCredential && (
                  <button
                    type="button"
                    title={msg.settings.models.logout}
                    onClick={async () => {
                      const next = await rpc<PiAuthProviderStatus[]>("models.removeAuth", {
                        providerId: p.id,
                      });
                      setAuthList(next);
                      void handleRefreshModels();
                    }}
                    className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--status-error)" }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      {/* 2. Pi Built-in API Providers */}
      <SettingsCard
        title={msg.settings.models.builtinApisTitle}
        description={msg.settings.models.builtinApisDesc}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5"
            style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
            <input
              value={providerQuery}
              onChange={(e) => setProviderQuery(e.target.value)}
              placeholder={msg.settings.models.searchProviders}
              className="w-full bg-transparent text-[12px] outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: msg.settings.models.catAll },
                { id: "popular", label: msg.settings.models.catPopular },
                { id: "china", label: msg.settings.models.catChina },
                { id: "cloud", label: msg.settings.models.catCloud },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setProviderCategory(cat.id)}
                className="rounded-full px-3 py-1 text-[11px] font-medium"
                style={{
                  background: providerCategory === cat.id ? "var(--accent)" : "var(--bg-surface-2)",
                  color:
                    providerCategory === cat.id ? "var(--accent-text)" : "var(--text-secondary)",
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {filteredBuiltinApiProviders.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <span>{p.name}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px]"
                    style={{
                      background: p.ready ? "rgba(46,158,104,0.16)" : "var(--bg-surface-3)",
                      color: p.ready ? "var(--status-online)" : "var(--text-tertiary)",
                    }}
                  >
                    {p.ready ? msg.settings.models.ready : msg.settings.models.notReady}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                  <span>{p.maskedKey || (p.envConfigured ? `ENV: ${p.envVar}` : p.envVar || p.id)}</span>
                  {p.baseUrl && <span className="truncate opacity-70">· {p.baseUrl}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="password"
                  value={keyDrafts[p.id] ?? ""}
                  onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  placeholder="API Key"
                  className="w-40 rounded-xl px-2.5 py-1 text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveKey(p.id)}
                  className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  <KeyRound className="h-3 w-3" />
                  <span>{msg.settings.models.setApiKey}</span>
                </button>
                {p.hasStoredCredential && (
                  <button
                    type="button"
                    title={msg.settings.models.logout}
                    onClick={async () => {
                      const next = await rpc<PiAuthProviderStatus[]>("models.removeAuth", {
                        providerId: p.id,
                      });
                      setAuthList(next);
                    }}
                    className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--status-error)" }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      {/* 3. Custom Compatible Providers (models.json) */}
      <SettingsCard
        title={msg.settings.models.customTitle}
        description={msg.settings.models.customDesc}
        actions={
          <button
            type="button"
            onClick={() => {
              setProviderError("");
              setShowAddProvider((v) => !v);
            }}
            className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{msg.settings.models.addProvider}</span>
          </button>
        }
      >
        {showAddProvider && (
          <div
            className="mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.providerId}
                </label>
                <input
                  value={newProvId}
                  onChange={(e) => setNewProvId(e.target.value)}
                  placeholder="e.g. openrouter-custom"
                  className="w-full rounded-xl px-3 py-1.5 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.apiFormat}
                </label>
                <SelectDropdown
                  value={newApi}
                  onChange={setNewApi}
                  className="w-full"
                  options={[
                    { value: "openai-completions", label: "openai-completions" },
                    { value: "openai-responses", label: "openai-responses" },
                    { value: "anthropic-messages", label: "anthropic-messages" },
                    { value: "google-generative-ai", label: "google-generative-ai" },
                  ]}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.baseUrl}
                </label>
                <input
                  value={newBaseUrl}
                  onChange={(e) => setNewBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="w-full rounded-xl px-3 py-1.5 font-mono outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.models.apiKeyOrEnv}
                </label>
                <input
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="sk-... or $MY_API_KEY"
                  className="w-full rounded-xl px-3 py-1.5 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>
            {providerError && (
              <div className="text-[12px]" style={{ color: "var(--status-error)" }}>
                {providerError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddProvider(false)}
                className="macos-pill-btn px-3.5 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleAddCustomProvider}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.common.save}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {Object.entries(modelsConfig.providers ?? {}).map(([provId, prov]) => (
            <div
              key={provId}
              className="rounded-2xl p-3.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold">{prov.name || provId}</span>
                  <span className="ml-2 font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    {prov.baseUrl} ({prov.api || "auto"})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, CustomProviderConfig> = { ...modelsConfig.providers };
                    delete next[provId];
                    void handleSaveModelsConfig({ providers: next });
                  }}
                  style={{ color: "var(--status-error)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {(prov.models ?? []).map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px]"
                    style={{ background: "var(--bg-overlay)", border: "0.5px solid var(--border-1)" }}
                  >
                    <span>{m.id}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, CustomProviderConfig> = { ...modelsConfig.providers };
                        next[provId] = {
                          ...prov,
                          models: (prov.models ?? []).filter((item) => item.id !== m.id),
                        };
                        void handleSaveModelsConfig({ providers: next });
                      }}
                      className="opacity-60 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <div className="mt-2.5 flex gap-2">
                <input
                  value={newModelDraft[provId] ?? ""}
                  onChange={(e) =>
                    setNewModelDraft((prev) => ({ ...prev, [provId]: e.target.value }))
                  }
                  placeholder="Add model ID (e.g. qwen3-coder)"
                  className="flex-1 rounded-xl px-3 py-1 font-mono text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleAddModelToProvider(provId)}
                  className="macos-pill-btn px-3 py-1 font-medium"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  {msg.settings.models.addModel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
