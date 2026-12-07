import { useEffect, useState } from "react";
import { Globe, RefreshCw } from "lucide-react";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

interface BrowserStatus {
  cdpReachable: boolean;
  cdpVersion?: string;
  playwrightMcpConfigured: boolean;
  browserMcpServers: string[];
}

export function BrowserControlSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const [status, setStatus] = useState<BrowserStatus | null>(null);
  const [cdpUrl, setCdpUrl] = useState(appSettings.browserControl.cdpUrl);

  async function probe() {
    const res = await rpc<BrowserStatus>("capabilities.getBrowserStatus").catch(() => null);
    setStatus(res);
  }

  useEffect(() => {
    void probe();
  }, []);

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.browser}
        actions={
          <button
            type="button"
            onClick={() => void probe()}
            className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
            style={{ border: "1px solid var(--border-2)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{msg.common.refresh}</span>
          </button>
        }
      >
        <SettingsRow label={msg.settings.browser.enable}>
          <ToggleSwitch
            checked={appSettings.browserControl.enabled}
            onChange={(v) =>
              void updateAppSettings({
                browserControl: { ...appSettings.browserControl, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.browser.cdpUrl}>
          <input
            value={cdpUrl}
            onChange={(e) => setCdpUrl(e.target.value)}
            className="w-60 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={async () => {
              await updateAppSettings({
                browserControl: { ...appSettings.browserControl, cdpUrl },
              });
              await probe();
            }}
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.browser.allowInsecure}>
          <ToggleSwitch
            checked={appSettings.browserControl.allowInsecureCerts}
            onChange={(v) =>
              void updateAppSettings({
                browserControl: { ...appSettings.browserControl, allowInsecureCerts: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.browser.preferHeadless}>
          <ToggleSwitch
            checked={appSettings.browserControl.preferHeadless}
            onChange={(v) =>
              void updateAppSettings({
                browserControl: { ...appSettings.browserControl, preferHeadless: v },
              })
            }
          />
        </SettingsRow>

        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)" }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium">
              <Globe className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>
                {msg.settings.browser.mcpLabel}:{" "}
                {status?.playwrightMcpConfigured
                  ? status.browserMcpServers.join(", ")
                  : msg.settings.browser.notConfigured}
              </span>
            </div>
            <div style={{ color: "var(--text-secondary)" }}>
              {msg.settings.browser.cdpStatus}:{" "}
              {status?.cdpReachable
                ? formatMsg(msg.settings.browser.connected, {
                    version: status.cdpVersion || "",
                  })
                : msg.settings.browser.offline}
            </div>
          </div>

          {!status?.playwrightMcpConfigured && (
            <button
              type="button"
              onClick={async () => {
                await rpc("capabilities.installPlaywrightMcp");
                pushToast(msg.settings.browser.installedToast, "info");
                await probe();
              }}
              className="macos-pill-btn px-3.5 py-1.5 font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              {msg.settings.browser.installPlaywright}
            </button>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
