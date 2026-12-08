import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { LocalePreference } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

export function GeneralSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const piSettings = useAppStore((s) => s.piSettings);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const reconnect = useAppStore((s) => s.reconnect);

  const [piPath, setPiPath] = useState(appSettings.piBinaryPath);
  const [defaultWs, setDefaultWs] = useState(appSettings.defaultWorkspace);
  const [shellPath, setShellPath] = useState(piSettings.shellPath ?? "");
  const [shellPrefix, setShellPrefix] = useState(piSettings.shellCommandPrefix ?? "");
  const [httpProxy, setHttpProxy] = useState(piSettings.httpProxy ?? "");

  useEffect(() => {
    setPiPath(appSettings.piBinaryPath);
    setDefaultWs(appSettings.defaultWorkspace);
  }, [appSettings.piBinaryPath, appSettings.defaultWorkspace]);

  useEffect(() => {
    setShellPath(piSettings.shellPath ?? "");
    setShellPrefix(piSettings.shellCommandPrefix ?? "");
    setHttpProxy(piSettings.httpProxy ?? "");
  }, [piSettings]);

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
            onClick={() => void reconnect()}
            className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
            style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{msg.settings.general.recheck}</span>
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

        <SettingsRow label={msg.settings.general.piBinaryPath}>
          <input
            value={piPath}
            onChange={(e) => setPiPath(e.target.value)}
            placeholder={msg.settings.general.piPathPlaceholder}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updateAppSettings({ piBinaryPath: piPath })}
            className="macos-pill-btn px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.defaultWorkspace}>
          <input
            value={defaultWs}
            onChange={(e) => setDefaultWs(e.target.value)}
            placeholder={msg.settings.general.defaultWsPlaceholder}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updateAppSettings({ defaultWorkspace: defaultWs })}
            className="macos-pill-btn px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.shellPath}>
          <input
            value={shellPath}
            onChange={(e) => setShellPath(e.target.value)}
            placeholder={msg.settings.general.shellPathPlaceholder}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updatePiSettings({ shellPath: shellPath || undefined })}
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.shellPrefix}>
          <input
            value={shellPrefix}
            onChange={(e) => setShellPrefix(e.target.value)}
            placeholder={msg.settings.general.shellPrefixPlaceholder}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() =>
              void updatePiSettings({ shellCommandPrefix: shellPrefix || undefined })
            }
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.httpProxy}>
          <input
            value={httpProxy}
            onChange={(e) => setHttpProxy(e.target.value)}
            placeholder="http://127.0.0.1:7890"
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updatePiSettings({ httpProxy: httpProxy || undefined })}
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
    </div>
  );
}
