import { useEffect, useState } from "react";
import { Monitor } from "lucide-react";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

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
        <SettingsRow label="Enable Computer Use / Desktop Control">
          <ToggleSwitch
            checked={appSettings.computerControl.enabled}
            onChange={(v) =>
              void updateAppSettings({
                computerControl: { ...appSettings.computerControl, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label="Safety Confirmation Policy">
          <select
            value={appSettings.computerControl.confirmationPolicy}
            onChange={(e) =>
              void updateAppSettings({
                computerControl: {
                  ...appSettings.computerControl,
                  confirmationPolicy: e.target.value as
                    | "always_ask"
                    | "destructive_only"
                    | "trusted",
                },
              })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="always_ask">Always ask before actions</option>
            <option value="destructive_only">Ask on destructive actions</option>
            <option value="trusted">Trusted autonomous mode</option>
          </select>
        </SettingsRow>

        <SettingsRow label={`Screen Capture Scale (${appSettings.computerControl.captureScale}x)`}>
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
            className="mt-3 rounded-xl p-3 text-[12px]"
            style={{ background: "var(--bg-surface-2)" }}
          >
            <div className="flex items-center gap-2 font-medium">
              <Monitor className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>
                {status.platform} ({status.arch}) ·{" "}
                {status.cuaMcpConfigured ? "Desktop MCP Active" : "Native PowerShell / Shell Tools"}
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
