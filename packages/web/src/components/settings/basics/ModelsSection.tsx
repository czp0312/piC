import { useEffect, useState } from "react";
import { ChevronDown, KeyRound, LogIn, LogOut, Plus, RefreshCw, Trash2 } from "lucide-react";
import type {
  CustomModelDef,
  CustomProviderConfig,
  PiAuthProviderStatus,
  PiModelsConfig,
  ThinkingLevel,
} from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow } from "../../common/BrandMark.js";
import { ModelSelector } from "../../common/ModelSelector.js";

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
      setProviderError("Provider ID and Base URL are required.");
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
          <select
            value={piSettings.defaultThinkingLevel ?? "medium"}
            onChange={(e) =>
              void updatePiSettings({ defaultThinkingLevel: e.target.value as ThinkingLevel })
            }
            className="rounded-xl px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            {["off", "minimal", "low", "medium", "high", "xhigh", "max"].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </SettingsRow>

        <SettingsRow label={msg.settings.models.cacheWarming}>
          <select
            value={piSettings.cacheWarming ?? "idle"}
            onChange={(e) =>
              void updatePiSettings({
                cacheWarming: e.target.value as "off" | "streaming" | "idle",
              })
            }
            className="rounded-xl px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="idle">idle</option>
            <option value="streaming">streaming</option>
            <option value="off">off</option>
          </select>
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

      {/* Subscriptions & Provider Auth */}
      <SettingsCard title={msg.settings.models.authTitle}>
        <div className="space-y-2.5">
          {authList.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="min-w-[180px]">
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
                <div className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                  {p.maskedKey || (p.envConfigured ? `ENV: ${p.envVar}` : p.envVar || p.id)}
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
                {p.supportsOAuth && (
                  <button
                    type="button"
                    onClick={async () => {
                      pushToast(`Opening OAuth login for ${p.name}...`, "info");
                      await rpc("models.loginOAuth", { providerId: p.id }, 120_000);
                      await loadData();
                    }}
                    className="macos-pill-btn flex items-center gap-1 px-3 py-1 font-medium"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    <LogIn className="h-3 w-3" />
                    <span>{msg.settings.models.signInOAuth}</span>
                  </button>
                )}
                {p.hasStoredCredential && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await rpc<PiAuthProviderStatus[]>("models.removeAuth", {
                        providerId: p.id,
                      });
                      setAuthList(next);
                    }}
                    className="rounded-full p-1.5"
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

      {/* Custom Compatible Providers (models.json) */}
      <SettingsCard
        title={msg.settings.models.customTitle}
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
                <select
                  value={newApi}
                  onChange={(e) => setNewApi(e.target.value)}
                  className="w-full rounded-xl px-3 py-1.5 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="openai-completions">openai-completions</option>
                  <option value="openai-responses">openai-responses</option>
                  <option value="anthropic-messages">anthropic-messages</option>
                  <option value="google-generative-ai">google-generative-ai</option>
                </select>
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
