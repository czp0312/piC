import { useEffect, useState } from "react";
import { Check, Copy, QrCode, Smartphone, Trash2 } from "lucide-react";
import type { MobilePairingStatus } from "@pic/protocol";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

export function MobileSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const [pairing, setPairing] = useState<MobilePairingStatus | null>(null);
  const [relayUrl, setRelayUrl] = useState(appSettings.mobileAccess.relayUrl);
  const [portInput, setPortInput] = useState(String(appSettings.mobileAccess.port));
  const [newPassword, setNewPassword] = useState("");
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    setRelayUrl(appSettings.mobileAccess.relayUrl);
    setPortInput(String(appSettings.mobileAccess.port));
  }, [appSettings.mobileAccess]);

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
      <SettingsCard
        title={msg.settings.general.mobileTitle}
        description={msg.settings.general.mobileDesc}
        actions={
          <span
            className="flex items-center gap-1.5 text-[11px]"
            style={{ color: "var(--text-tertiary)" }}
          >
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

        <SettingsRow
          label={msg.settings.general.mobileLan}
          description={msg.settings.general.mobileLanDesc}
        >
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
            className="w-28 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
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
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-primary)" }}
          >
            {msg.common.save}
          </button>
        </SettingsRow>

        <SettingsRow
          label={msg.settings.general.mobileRelay}
          description={msg.settings.general.mobileRelayDesc}
        >
          <input
            value={relayUrl}
            onChange={(e) => setRelayUrl(e.target.value)}
            placeholder="wss://relay.example.com/ws"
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
              void updateAppSettings({
                mobileAccess: { ...appSettings.mobileAccess, relayUrl },
              })
            }
            className="macos-pill-btn px-3 py-1.5 text-[12px]"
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
            placeholder={
              appSettings.mobileAccess.hasPassword
                ? "••••••••"
                : msg.settings.general.passwordPlaceholder
            }
            className="w-44 rounded-xl px-2.5 py-1.5 text-[12px] outline-none"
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
            className="macos-pill-btn px-3 py-1.5 text-[12px] font-medium"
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
            className="macos-pill-btn px-2.5 py-1.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
          >
            {msg.settings.general.mobileRotateToken}
          </button>
        </SettingsRow>

        {pairing && (
          <div
            className="mt-3 grid grid-cols-1 gap-4 rounded-2xl p-4 sm:grid-cols-[160px_1fr]"
            style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
          >
            <div className="flex flex-col items-center justify-center rounded-xl bg-white p-2">
              <img
                src={pairing.qrDataUrl}
                alt={msg.settings.general.mobileScanQr}
                draggable={false}
                className="h-36 w-36"
              />
            </div>
            <div className="min-w-0 space-y-2 text-[12px]">
              <div>
                <div className="flex items-center gap-1.5 font-semibold">
                  <QrCode className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  <span>{msg.settings.general.mobileScanQr}</span>
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.general.mobileScanQrDesc}
                </div>
              </div>
              <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.general.publicKey}: {pairing.offer.daemonPublicKeyB64.slice(0, 20)}...
              </div>
              <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {msg.settings.general.lanAddress}: {pairing.offer.endpoints.lan.join(", ") || "—"}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  readOnly
                  value={pairing.offerUri}
                  className="min-w-0 flex-1 rounded-xl px-2.5 py-1 font-mono text-[11px]"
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
                  className="macos-pill-btn flex items-center gap-1 px-2.5 py-1 font-medium"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  {copiedUri ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedUri ? msg.common.copied : msg.common.copy}</span>
                </button>
              </div>
            </div>
          </div>
        )}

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
                  className="flex items-center justify-between rounded-xl px-3 py-2 text-[12px]"
                  style={{ background: "var(--bg-surface-2)" }}
                >
                  <span>
                    <strong className="mr-2 uppercase">{c.clientType}</strong>
                    <span className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      {c.clientId} ({c.remoteAddress || msg.settings.general.localClient})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await rpc("mobile.disconnectClient", { clientId: c.clientId });
                      await refreshPairing();
                    }}
                    className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] hover:bg-[var(--hover-bg)]"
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
