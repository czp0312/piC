import { useEffect, useState } from "react";
import { KeyRound, LogIn, LogOut, Plus, Trash2 } from "lucide-react";
import type {
  CustomModelDef,
  CustomProviderConfig,
  PiAuthProviderStatus,
  PiModelsConfig,
  ThinkingLevel,
} from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow } from "../../common/BrandMark.js";

export function ModelsSection() {
  const msg = useAppStore((s) => s.messages);
  const piSettings = useAppStore((s) => s.piSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const [authList, setAuthList] = useState<PiAuthProviderStatus[]>([]);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [modelsConfig, setModelsConfig] = useState<PiModelsConfig>({ providers: {} });

  // New custom provider form
  const [newProvId, setNewProvId] = useState("");
  const [newBaseUrl, setNewBaseUrl] = useState("https://api.openai.com/v1");
  const [newApi, setNewApi] = useState("openai-completions");
  const [newApiKey, setNewApiKey] = useState("");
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
  }, []);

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
  }

  function handleAddCustomProvider() {
    const id = newProvId.trim();
    if (!id) return;
    const providers: Record<string, CustomProviderConfig> = { ...modelsConfig.providers };
    providers[id] = {
      baseUrl: newBaseUrl.trim(),
      api: newApi,
      apiKey: newApiKey.trim() || undefined,
      models: [],
    };
    setNewProvId("");
    setNewApiKey("");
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

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.models.defaultsTitle}>
        <SettingsRow label={msg.settings.models.defaultProvider}>
          <input
            value={piSettings.defaultProvider ?? ""}
            onChange={(e) =>
              void updatePiSettings({ defaultProvider: e.target.value || undefined })
            }
            placeholder="e.g. anthropic"
            className="w-48 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
        </SettingsRow>
        <SettingsRow label={msg.settings.models.defaultModel}>
          <input
            value={piSettings.defaultModel ?? ""}
            onChange={(e) =>
              void updatePiSettings({ defaultModel: e.target.value || undefined })
            }
            placeholder="e.g. claude-sonnet-4-5"
            className="w-56 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
        </SettingsRow>
        <SettingsRow label={msg.settings.models.defaultThinking}>
          <select
            value={piSettings.defaultThinkingLevel ?? "medium"}
            onChange={(e) =>
              void updatePiSettings({ defaultThinkingLevel: e.target.value as ThinkingLevel })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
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
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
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
      </SettingsCard>

      {/* Subscriptions & Provider Auth */}
      <SettingsCard title={msg.settings.models.authTitle}>
        <div className="space-y-2.5">
          {authList.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12px]"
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
                  className="w-40 rounded-lg px-2.5 py-1 text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveKey(p.id)}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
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
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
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
                    className="rounded-lg p-1.5"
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
      <SettingsCard title={msg.settings.models.customTitle}>
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            value={newProvId}
            onChange={(e) => setNewProvId(e.target.value)}
            placeholder={msg.settings.models.providerId}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <input
            value={newBaseUrl}
            onChange={(e) => setNewBaseUrl(e.target.value)}
            placeholder={msg.settings.models.baseUrl}
            className="rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none sm:col-span-2"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <select
            value={newApi}
            onChange={(e) => setNewApi(e.target.value)}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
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
          <input
            value={newApiKey}
            onChange={(e) => setNewApiKey(e.target.value)}
            placeholder={msg.settings.models.apiKeyOrEnv}
            className="rounded-lg px-2.5 py-1.5 text-[12px] outline-none sm:col-span-3"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={handleAddCustomProvider}
            className="flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{msg.settings.models.addProvider}</span>
          </button>
        </div>

        <div className="space-y-3">
          {Object.entries(modelsConfig.providers ?? {}).map(([provId, prov]) => (
            <div
              key={provId}
              className="rounded-xl p-3 text-[12px]"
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
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px]"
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

              <div className="mt-2 flex gap-2">
                <input
                  value={newModelDraft[provId] ?? ""}
                  onChange={(e) =>
                    setNewModelDraft((prev) => ({ ...prev, [provId]: e.target.value }))
                  }
                  placeholder="Add model ID (e.g. qwen3-coder)"
                  className="flex-1 rounded-lg px-2.5 py-1 font-mono text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleAddModelToProvider(provId)}
                  className="rounded-lg px-3 py-1 font-medium"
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
