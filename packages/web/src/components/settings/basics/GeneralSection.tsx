import { useEffect, useState } from "react";
import { Check, Copy, QrCode, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import type { LocalePreference, MobilePairingStatus } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

export function GeneralSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const piSettings = useAppStore((s) => s.piSettings);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);
  const rpc = useAppStore((s) => s.rpc);
  const reconnect = useAppStore((s) => s.reconnect);
  const pushToast = useAppStore((s) => s.pushToast);

  const [piPath, setPiPath] = useState(appSettings.piBinaryPath);
  const [defaultWs, setDefaultWs] = useState(appSettings.defaultWorkspace);
  const [shellPath, setShellPath] = useState(piSettings.shellPath ?? "");
  const [shellPrefix, setShellPrefix] = useState(piSettings.shellCommandPrefix ?? "");
  const [httpProxy, setHttpProxy] = useState(piSettings.httpProxy ?? "");

  // Mobile pairing state
  const [pairing, setPairing] = useState<MobilePairingStatus | null>(null);
  const [relayUrl, setRelayUrl] = useState(appSettings.mobileAccess.relayUrl);
  const [portInput, setPortInput] = useState(String(appSettings.mobileAccess.port));
  const [newPassword, setNewPassword] = useState("");
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    setPiPath(appSettings.piBinaryPath);
    setDefaultWs(appSettings.defaultWorkspace);
    setRelayUrl(appSettings.mobileAccess.relayUrl);
    setPortInput(String(appSettings.mobileAccess.port));
  }, [appSettings]);

  useEffect(() => {
    setShellPath(piSettings.shellPath ?? "");
    setShellPrefix(piSettings.shellCommandPrefix ?? "");
    setHttpProxy(piSettings.httpProxy ?? "");
  }, [piSettings]);

  async function refreshPairing() {
    try {
      const res = await rpc<MobilePairingStatus>("mobile.getPairingOffer");
      setPairing(res);
    } catch {
      // Ignore if disconnected
    }
  }

  useEffect(() => {
    void refreshPairing();
  }, [appSettings.mobileAccess]);

  return (
    <div className="space-y-4">
      {/* Language & Desktop */}
      <SettingsCard title={msg.settings.sections.general}>
        <SettingsRow
          label={msg.settings.general.language}
          description={msg.settings.general.languageDesc}
        >
          <select
            value={appSettings.locale}
            onChange={(e) =>
              void updateAppSettings({ locale: e.target.value as LocalePreference })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="system">{msg.settings.general.langSystem}</option>
            <option value="zh-CN">{msg.settings.general.langZh}</option>
            <option value="en-US">{msg.settings.general.langEn}</option>
          </select>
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

      {/* Pi CLI Runtime */}
      <SettingsCard
        title={msg.settings.general.piStatusTitle}
        actions={
          <button
            type="button"
            onClick={() => void reconnect()}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
            style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{msg.settings.general.recheck}</span>
          </button>
        }
      >
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-[12px]"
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
            placeholder="Auto-detected from PATH"
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updateAppSettings({ piBinaryPath: piPath })}
            className="rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.defaultWorkspace}>
          <input
            value={defaultWs}
            onChange={(e) => setDefaultWs(e.target.value)}
            placeholder="e.g. D:\\Code\\Workspace"
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updateAppSettings({ defaultWorkspace: defaultWs })}
            className="rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.shellPath}>
          <input
            value={shellPath}
            onChange={(e) => setShellPath(e.target.value)}
            placeholder="Default Git Bash / zsh"
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updatePiSettings({ shellPath: shellPath || undefined })}
            className="rounded-lg px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.shellPrefix}>
          <input
            value={shellPrefix}
            onChange={(e) => setShellPrefix(e.target.value)}
            placeholder="Optional prefix"
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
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
            className="rounded-lg px-3 py-1.5 text-[12px]"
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
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => void updatePiSettings({ httpProxy: httpProxy || undefined })}
            className="rounded-lg px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.transport}>
          <select
            value={piSettings.transport ?? "auto"}
            onChange={(e) =>
              void updatePiSettings({
                transport: e.target.value as "auto" | "sse" | "websocket" | "websocket-cached",
              })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="auto">auto</option>
            <option value="sse">sse</option>
            <option value="websocket">websocket</option>
            <option value="websocket-cached">websocket-cached</option>
          </select>
        </SettingsRow>
      </SettingsCard>

      {/* Mobile Connection & Pairing */}
      <SettingsCard
        title={msg.settings.general.mobileTitle}
        description={msg.settings.general.mobileDesc}
        actions={
          <span className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            <Smartphone className="h-3.5 w-3.5" />
            <span>{pairing?.offer.serverId || "—"}</span>
          </span>
        }
      >
        <SettingsRow label={msg.settings.general.mobileEnable}>
          <ToggleSwitch
            checked={appSettings.mobileAccess.enabled}
            onChange={(v) =>
              void updateAppSettings({
                mobileAccess: { ...appSettings.mobileAccess, enabled: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.general.mobileLan}>
          <ToggleSwitch
            checked={appSettings.mobileAccess.listenLan}
            onChange={(v) =>
              void updateAppSettings({
                mobileAccess: { ...appSettings.mobileAccess, listenLan: v },
              })
            }
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.general.mobilePort}>
          <input
            type="number"
            value={portInput}
            onChange={(e) => setPortInput(e.target.value)}
            className="w-28 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() =>
              void updateAppSettings({
                mobileAccess: {
                  ...appSettings.mobileAccess,
                  port: Number(portInput) || 6789,
                },
              })
            }
            className="rounded-lg px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.mobileRelay}>
          <input
            value={relayUrl}
            onChange={(e) => setRelayUrl(e.target.value)}
            placeholder="wss://relay.example.com/ws"
            className="w-60 rounded-lg px-2.5 py-1.5 font-mono text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() =>
              void updateAppSettings({
                mobileAccess: { ...appSettings.mobileAccess, relayUrl },
              })
            }
            className="rounded-lg px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow label={msg.settings.general.mobilePassword}>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={appSettings.mobileAccess.hasPassword ? "••••••••" : "New password"}
            className="w-44 rounded-lg px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={async () => {
              await rpc("mobile.setPassword", { password: newPassword || null });
              setNewPassword("");
              pushToast(msg.common.saved, "info");
              await refreshPairing();
            }}
            className="rounded-lg px-3 py-1.5 text-[12px] font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            {msg.common.save}
          </button>
          <button
            type="button"
            onClick={async () => {
              await rpc("mobile.rotateToken");
              pushToast(msg.common.saved, "info");
              await refreshPairing();
            }}
            className="rounded-lg px-2.5 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
          >
            {msg.settings.general.mobileRotateToken}
          </button>
        </SettingsRow>

        {pairing && (
          <div
            className="mt-3 grid grid-cols-1 gap-4 rounded-xl p-4 sm:grid-cols-[160px_1fr]"
            style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
          >
            <div className="flex flex-col items-center justify-center rounded-lg bg-white p-2">
              <img src={pairing.qrDataUrl} alt="Pairing QR" className="h-36 w-36" />
            </div>
            <div className="min-w-0 space-y-2 text-[12px]">
              <div className="flex items-center gap-1.5 font-semibold">
                <QrCode className="h-4 w-4" style={{ color: "var(--accent)" }} />
                <span>{msg.settings.general.mobileScanQr}</span>
              </div>
              <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                Public Key: {pairing.offer.daemonPublicKeyB64.slice(0, 20)}...
              </div>
              <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                LAN: {pairing.offer.endpoints.lan.join(", ") || "—"}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  readOnly
                  value={pairing.offerUri}
                  className="min-w-0 flex-1 rounded-lg px-2.5 py-1 font-mono text-[11px]"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-1)",
                    color: "var(--text-tertiary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(pairing.offerUri);
                    setCopiedUri(true);
                    setTimeout(() => setCopiedUri(false), 1500);
                  }}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  {copiedUri ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedUri ? msg.common.copied : msg.common.copy}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Connected Clients */}
        <div className="mt-4">
          <div className="mb-2 text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
            {msg.settings.general.mobileClients} ({pairing?.clients.length ?? 0})
          </div>
          {!pairing || pairing.clients.length === 0 ? (
            <div className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.settings.general.noClients}
            </div>
          ) : (
            <div className="space-y-1.5">
              {pairing.clients.map((c) => (
                <div
                  key={c.clientId}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-[12px]"
                  style={{ background: "var(--bg-surface-2)" }}
                >
                  <span>
                    <strong className="mr-2 uppercase">{c.clientType}</strong>
                    <span className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      {c.clientId} ({c.remoteAddress || "local"})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await rpc("mobile.disconnectClient", { clientId: c.clientId });
                      await refreshPairing();
                    }}
                    className="flex items-center gap-1 rounded px-2 py-1 text-[11px]"
                    style={{ color: "var(--status-error)" }}
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{msg.settings.general.disconnect}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
