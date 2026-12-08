import { useEffect, useMemo, useState } from "react";
import { FolderOpen, RefreshCw } from "lucide-react";
import type { DetectedOptionItem, LocalePreference } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown, type SelectOption } from "../../common/SelectDropdown.js";
import { UpdatesCard } from "./UpdatesCard.js";

const CUSTOM_VALUE = "__pic_custom__";

function DetectedOptionField({
  value,
  defaultLabel,
  defaultDescription,
  candidates,
  customLabel,
  placeholder,
  saveLabel,
  browseLabel,
  allowBrowseDirectory,
  primarySave,
  onSave,
}: {
  value: string;
  defaultLabel: string;
  defaultDescription?: string;
  candidates: DetectedOptionItem[];
  customLabel: string;
  placeholder: string;
  saveLabel: string;
  browseLabel?: string;
  allowBrowseDirectory?: boolean;
  primarySave?: boolean;
  onSave: (nextValue: string) => void | Promise<void>;
}) {
  const isKnownOption = value === "" || candidates.some((c) => c.value === value);
  const [customMode, setCustomMode] = useState(!isKnownOption);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
    const known = value === "" || candidates.some((c) => c.value === value);
    if (!known) {
      setCustomMode(true);
    }
  }, [value, candidates]);

  const options = useMemo<Array<SelectOption<string>>>(() => {
    const list: Array<SelectOption<string>> = [
      {
        value: "",
        label: defaultLabel,
        ...(defaultDescription ? { description: defaultDescription } : {}),
      },
    ];
    for (const c of candidates) {
      list.push({
        value: c.value,
        label: c.label,
        description: c.description,
      });
    }
    list.push({
      value: CUSTOM_VALUE,
      label: customLabel,
    });
    return list;
  }, [candidates, customLabel, defaultLabel, defaultDescription]);

  const dropdownValue = customMode ? CUSTOM_VALUE : value;
  const canBrowse = Boolean(
    allowBrowseDirectory && typeof window !== "undefined" && window.picDesktop?.pickDirectory,
  );

  const handleSelect = (selected: string) => {
    if (selected === CUSTOM_VALUE) {
      setCustomMode(true);
      setDraft(value);
      return;
    }
    setCustomMode(false);
    setDraft(selected);
    void onSave(selected);
  };

  const handleBrowse = async () => {
    const picked = await window.picDesktop?.pickDirectory?.();
    if (!picked) return;
    setDraft(picked);
    const matchesCandidate = candidates.some((c) => c.value === picked);
    setCustomMode(!matchesCandidate);
    void onSave(picked);
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        <SelectDropdown<string>
          value={dropdownValue}
          onChange={handleSelect}
          align="right"
          className="w-64"
          menuWidthClass="max-w-[360px]"
          options={options}
        />
        {canBrowse && (
          <button
            type="button"
            title={browseLabel}
            onClick={() => void handleBrowse()}
            className="macos-pill-btn flex h-9 items-center gap-1 px-2.5 text-[12px] hover:bg-[var(--hover-bg)]"
            style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {browseLabel && <span>{browseLabel}</span>}
          </button>
        )}
      </div>

      {customMode && (
        <div className="flex items-center gap-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void onSave(draft.trim())}
            className="macos-pill-btn px-3 py-1.5 text-[12px] font-medium"
            style={
              primarySave
                ? { background: "var(--accent)", color: "var(--accent-text)" }
                : { background: "var(--bg-surface-2)", color: "var(--text-primary)" }
            }
          >
            {saveLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function GeneralSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const piSettings = useAppStore((s) => s.piSettings);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const detectedEnv = useAppStore((s) => s.detectedEnv);
  const detectingEnv = useAppStore((s) => s.detectingEnv);
  const connectionState = useAppStore((s) => s.connectionState);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const detectEnvironment = useAppStore((s) => s.detectEnvironment);
  const reconnect = useAppStore((s) => s.reconnect);
  const pushToast = useAppStore((s) => s.pushToast);

  const [httpProxy, setHttpProxy] = useState(piSettings.httpProxy ?? "");

  useEffect(() => {
    setHttpProxy(piSettings.httpProxy ?? "");
  }, [piSettings.httpProxy]);

  useEffect(() => {
    if (connectionState === "connected" && !detectedEnv && !detectingEnv) {
      void detectEnvironment();
    }
  }, [connectionState, detectedEnv, detectingEnv, detectEnvironment]);

  const handleRecheck = async () => {
    await reconnect();
    await detectEnvironment();
  };

  const saveAppField = async (patch: Partial<typeof appSettings>) => {
    await updateAppSettings(patch);
    pushToast(msg.settings.general.savedToast, "info");
  };

  const savePiField = async (patch: Partial<typeof piSettings>) => {
    await updatePiSettings(patch);
    pushToast(msg.settings.general.savedToast, "info");
  };

  const piCandidates = detectedEnv?.piCandidates ?? [];
  const workspaceCandidates = detectedEnv?.workspaceCandidates ?? [];
  const shellCandidates = detectedEnv?.shellCandidates ?? [];
  const shellPrefixPresets = detectedEnv?.shellPrefixPresets ?? [];

  const detectedPiDesc = serverInfo?.piStatus.installed
    ? `pi v${serverInfo.piStatus.version} (${serverInfo.piStatus.binaryPath || serverInfo.piStatus.cliScriptPath || "PATH"})`
    : undefined;

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.general}>
        <SettingsRow label={msg.settings.general.language}>
          <SelectDropdown<LocalePreference>
            value={appSettings.locale}
            onChange={(v) => void updateAppSettings({ locale: v })}
            align="right"
            className="w-40"
            options={[
              { value: "system", label: msg.settings.general.langSystem },
              { value: "zh-CN", label: msg.settings.general.langZh },
              { value: "en-US", label: msg.settings.general.langEn },
            ]}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.general.notifications}>
          <ToggleSwitch
            checked={appSettings.notificationsEnabled}
            onChange={(v) => void updateAppSettings({ notificationsEnabled: v })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.general.closeToTray}>
          <ToggleSwitch
            checked={appSettings.closeToTray}
            onChange={(v) => void updateAppSettings({ closeToTray: v })}
          />
        </SettingsRow>
      </SettingsCard>

      <SettingsCard
        title={msg.settings.general.piStatusTitle}
        actions={
          <button
            type="button"
            disabled={detectingEnv}
            onClick={() => void handleRecheck()}
            className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)] disabled:opacity-55"
            style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${detectingEnv ? "animate-spin" : ""}`} />
            <span>{detectingEnv ? msg.settings.general.detectingEnv : msg.settings.general.recheck}</span>
          </button>
        }
      >
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12px]"
          style={{ background: "var(--bg-surface-2)" }}
        >
          <span className="flex items-center gap-2 font-medium">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                background: serverInfo?.piStatus.installed
                  ? "var(--status-online)"
                  : "var(--status-error)",
              }}
            />
            <span>
              {serverInfo?.piStatus.installed
                ? `pi v${serverInfo.piStatus.version} (${serverInfo.piStatus.cliScriptPath || serverInfo.piStatus.binaryPath})`
                : serverInfo?.piStatus.error || msg.app.piMissing}
            </span>
          </span>
          <span className="font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            {serverInfo?.piStatus.agentDir}
          </span>
        </div>

        <SettingsRow
          label={msg.settings.general.piBinaryPath}
          description={
            piCandidates.length > 0
              ? formatMsg(msg.settings.general.detectedCount, { count: piCandidates.length })
              : undefined
          }
        >
          <DetectedOptionField
            value={appSettings.piBinaryPath}
            defaultLabel={msg.settings.general.autoDetectPath}
            defaultDescription={detectedPiDesc}
            candidates={piCandidates}
            customLabel={msg.settings.general.customOption}
            placeholder={msg.settings.general.piPathPlaceholder}
            saveLabel={msg.common.save}
            primarySave={true}
            onSave={async (next) => {
              await saveAppField({ piBinaryPath: next });
              void reconnect();
            }}
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.general.defaultWorkspace}
          description={
            workspaceCandidates.length > 0
              ? formatMsg(msg.settings.general.detectedCount, { count: workspaceCandidates.length })
              : undefined
          }
        >
          <DetectedOptionField
            value={appSettings.defaultWorkspace}
            defaultLabel={msg.settings.general.noDefaultWorkspace}
            candidates={workspaceCandidates}
            customLabel={msg.settings.general.customOption}
            placeholder={msg.settings.general.defaultWsPlaceholder}
            saveLabel={msg.common.save}
            browseLabel={msg.settings.general.browseFolder}
            allowBrowseDirectory={true}
            onSave={(next) => saveAppField({ defaultWorkspace: next })}
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.general.shellPath}
          description={
            shellCandidates.length > 0
              ? formatMsg(msg.settings.general.detectedCount, { count: shellCandidates.length })
              : undefined
          }
        >
          <DetectedOptionField
            value={piSettings.shellPath ?? ""}
            defaultLabel={msg.settings.general.defaultShellAuto}
            candidates={shellCandidates}
            customLabel={msg.settings.general.customOption}
            placeholder={msg.settings.general.shellPathPlaceholder}
            saveLabel={msg.common.save}
            onSave={(next) => savePiField({ shellPath: next || undefined })}
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.general.shellPrefix}
          description={
            shellPrefixPresets.length > 0
              ? formatMsg(msg.settings.general.detectedCount, { count: shellPrefixPresets.length })
              : undefined
          }
        >
          <DetectedOptionField
            value={piSettings.shellCommandPrefix ?? ""}
            defaultLabel={msg.settings.general.noShellPrefix}
            candidates={shellPrefixPresets}
            customLabel={msg.settings.general.customOption}
            placeholder={msg.settings.general.shellPrefixPlaceholder}
            saveLabel={msg.common.save}
            onSave={(next) => savePiField({ shellCommandPrefix: next || undefined })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.general.httpProxy}>
          <input
            value={httpProxy}
            onChange={(e) => setHttpProxy(e.target.value)}
            placeholder={detectedEnv?.detectedHttpProxy || "http://127.0.0.1:7890"}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void savePiField({ httpProxy: httpProxy.trim() || undefined })}
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.transport}>
          <SelectDropdown<"auto" | "sse" | "websocket" | "websocket-cached">
            value={piSettings.transport ?? "auto"}
            onChange={(v) => void updatePiSettings({ transport: v })}
            align="right"
            className="w-44"
            options={[
              { value: "auto", label: msg.settings.general.transportAuto },
              { value: "sse", label: msg.settings.general.transportSse },
              { value: "websocket", label: msg.settings.general.transportWs },
              {
                value: "websocket-cached",
                label: msg.settings.general.transportWsCached,
                description: msg.settings.general.transportWsCachedDesc,
              },
            ]}
          />
        </SettingsRow>
      </SettingsCard>

      <UpdatesCard />
    </div>
  );
}
