import { useEffect, useState } from "react";
import { Monitor } from "lucide-react";
import { formatMsg } from "../../../i18n/index.js";
import { formatPlatformLabel } from "../../../lib/format.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

interface ComputerStatus {
  platform: string;
  arch: string;
  cuaMcpConfigured: boolean;
  automationSupported: boolean;
  notes: string;
}

export function ComputerControlSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const [status, setStatus] = useState<ComputerStatus | null>(null);

  useEffect(() => {
    void rpc<ComputerStatus>("capabilities.getComputerStatus")
      .then(setStatus)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.computer}>
        <SettingsRow label={msg.settings.computer.enable}>
          <ToggleSwitch
            checked={appSettings.computerControl.enabled}
            onChange={(v) =>
              void updateAppSettings({
                computerControl: { ...appSettings.computerControl, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.computer.policy}>
          <SelectDropdown<"always_ask" | "destructive_only" | "trusted">
            value={appSettings.computerControl.confirmationPolicy}
            onChange={(v) =>
              void updateAppSettings({
                computerControl: { ...appSettings.computerControl, confirmationPolicy: v },
              })
            }
            align="right"
            className="w-52"
            options={[
              { value: "always_ask", label: msg.settings.computer.policyAlwaysAsk },
              { value: "destructive_only", label: msg.settings.computer.policyDestructiveOnly },
              { value: "trusted", label: msg.settings.computer.policyTrusted },
            ]}
          />
        </SettingsRow>

        <SettingsRow
          label={formatMsg(msg.settings.computer.captureScale, {
            scale: String(appSettings.computerControl.captureScale),
          })}
        >
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.25"
            value={appSettings.computerControl.captureScale}
            onChange={(e) =>
              void updateAppSettings({
                computerControl: {
                  ...appSettings.computerControl,
                  captureScale: Number(e.target.value),
                },
              })
            }
          />
        </SettingsRow>

        {status && (
          <div
            className="mt-3 rounded-2xl p-3.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)" }}
          >
            <div className="flex items-center gap-2 font-medium">
              <Monitor className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>
                {formatPlatformLabel(status.platform, status.arch)} ·{" "}
                {status.cuaMcpConfigured
                  ? msg.settings.computer.desktopMcpActive
                  : msg.settings.computer.nativeShellTools}
              </span>
            </div>
            <p className="mt-1" style={{ color: "var(--text-secondary)" }}>
              {status.notes}
            </p>
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
