import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import type { UpdateComponentStatus } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

function StatusBadge({
  item,
  isApp,
  msg,
}: {
  item: UpdateComponentStatus | undefined;
  isApp: boolean;
  msg: ReturnType<typeof useAppStore.getState>["messages"];
}) {
  if (!item || item.state === "idle") {
    return (
      <span
        className="rounded-full px-2 py-0.5 text-[11px]"
        style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
      >
        {msg.settings.updates.neverChecked}
      </span>
    );
  }
  if (item.state === "checking") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
        style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
      >
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>{msg.settings.updates.checking}</span>
      </span>
    );
  }
  if (item.state === "updating") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
        style={{ background: "var(--accent-tint)", color: "var(--accent)" }}
      >
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>{isApp ? msg.settings.updates.downloading : msg.settings.updates.updating}</span>
      </span>
    );
  }
  if (item.state === "downloaded" && item.latestVersion) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
        style={{ background: "var(--accent-tint)", color: "var(--accent)" }}
      >
        <CheckCircle2 className="h-3 w-3" />
        <span>{formatMsg(msg.settings.updates.readyToInstall, { version: item.latestVersion })}</span>
      </span>
    );
  }
  if (item.hasUpdate && item.latestVersion) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
        style={{ background: "var(--accent-tint)", color: "var(--accent)" }}
      >
        <Download className="h-3 w-3" />
        <span>{formatMsg(msg.settings.updates.updateAvailable, { version: item.latestVersion })}</span>
      </span>
    );
  }
  if (item.state === "error") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
        title={item.error}
        style={{ background: "rgba(217, 83, 79, 0.12)", color: "var(--status-error)" }}
      >
        <AlertCircle className="h-3 w-3" />
        <span>{msg.settings.updates.checkFailed}</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
      style={{ background: "rgba(46, 158, 104, 0.12)", color: "var(--status-online)" }}
    >
      <CheckCircle2 className="h-3 w-3" />
      <span>{msg.settings.updates.upToDate}</span>
    </span>
  );
}

function openExternalUrl(url: string): void {
  if (window.picDesktop?.openExternal) {
    void window.picDesktop.openExternal(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function UpdatesCard() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const checkingUpdates = useAppStore((s) => s.checkingUpdates);
  const updatingPiCli = useAppStore((s) => s.updatingPiCli);
  const downloadingAppUpdate = useAppStore((s) => s.downloadingAppUpdate);

  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const updatePiCli = useAppStore((s) => s.updatePiCli);
  const downloadAppUpdate = useAppStore((s) => s.downloadAppUpdate);
  const installDownloadedAppUpdate = useAppStore((s) => s.installDownloadedAppUpdate);

  const prefs = appSettings.updates;
  const appItem = updateStatus?.app;
  const piItem = updateStatus?.piCli;

  const appCurrentVersion = appItem?.currentVersion || serverInfo?.version || "0.1.0";
  const piCurrentVersion = piItem?.currentVersion || serverInfo?.piStatus.version || null;

  const canDirectInstall = Boolean(typeof window !== "undefined" && window.picDesktop?.installUpdate);

  const checkedTimeLabel = updateStatus?.checkedAt
    ? formatMsg(msg.settings.updates.lastChecked, {
        time: new Date(updateStatus.checkedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      })
    : msg.settings.updates.neverChecked;

  const handleDownloadAndInstallApp = async () => {
    if (appItem?.downloadedPath) {
      await installDownloadedAppUpdate(appItem.downloadedPath);
      return;
    }
    if (canDirectInstall && appItem?.asset) {
      const res = await downloadAppUpdate();
      if (res.ok && res.filePath) {
        await installDownloadedAppUpdate(res.filePath);
      }
      return;
    }
    if (appItem?.releaseUrl) {
      openExternalUrl(appItem.releaseUrl);
    }
  };

  return (
    <SettingsCard
      title={msg.settings.updates.title}
      actions={
        <div className="flex items-center gap-2.5">
          <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            {checkedTimeLabel}
          </span>
          <button
            type="button"
            disabled={checkingUpdates}
            onClick={() => void checkForUpdates(false)}
            className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] hover:bg-[var(--hover-bg)] disabled:opacity-55"
            style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdates ? "animate-spin" : ""}`} />
            <span>{checkingUpdates ? msg.settings.updates.checking : msg.settings.updates.checkNow}</span>
          </button>
        </div>
      }
    >
      {/* Component Version Rows */}
      <div className="mb-3 space-y-2">
        {/* piC App Row */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)" }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                {msg.settings.updates.appLabel}
              </span>
              <span className="font-mono text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                v{appCurrentVersion}
              </span>
              <StatusBadge item={appItem} isApp={true} msg={msg} />
            </div>
            {appItem?.error && (
              <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--status-error)" }}>
                {appItem.error}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {appItem?.downloadedPath && canDirectInstall ? (
              <button
                type="button"
                onClick={() => void installDownloadedAppUpdate(appItem.downloadedPath)}
                className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{msg.settings.updates.installAndRestart}</span>
              </button>
            ) : appItem?.hasUpdate ? (
              <button
                type="button"
                disabled={downloadingAppUpdate}
                onClick={() => void handleDownloadAndInstallApp()}
                className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium disabled:opacity-55"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {downloadingAppUpdate ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : canDirectInstall && appItem.asset ? (
                  <Download className="h-3 w-3" />
                ) : (
                  <ExternalLink className="h-3 w-3" />
                )}
                <span>
                  {downloadingAppUpdate
                    ? msg.settings.updates.downloading
                    : canDirectInstall && appItem.asset
                      ? msg.settings.updates.downloadAndInstall
                      : msg.settings.updates.openRelease}
                </span>
              </button>
            ) : appItem?.releaseUrl ? (
              <button
                type="button"
                onClick={() => openExternalUrl(appItem.releaseUrl!)}
                className="macos-pill-btn flex items-center gap-1 px-2.5 py-1 text-[11.5px] hover:bg-[var(--hover-bg)]"
                style={{ border: "1px solid var(--border-2)", color: "var(--text-secondary)" }}
              >
                <ExternalLink className="h-3 w-3" />
                <span>{msg.settings.updates.openRelease}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Pi CLI Backend Row */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)" }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                {msg.settings.updates.piCliLabel}
              </span>
              <span className="font-mono text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                {piCurrentVersion ? `v${piCurrentVersion}` : msg.settings.about.notFound}
              </span>
              <StatusBadge item={piItem} isApp={false} msg={msg} />
            </div>
            {piItem?.error && (
              <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--status-error)" }}>
                {piItem.error}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {(piItem?.hasUpdate || !piCurrentVersion) && (
              <button
                type="button"
                disabled={updatingPiCli}
                onClick={() => void updatePiCli()}
                className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium disabled:opacity-55"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {updatingPiCli ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Download className="h-3 w-3" />
                )}
                <span>{updatingPiCli ? msg.settings.updates.updating : msg.settings.updates.updateNow}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Autonomous Auto-Update Switches */}
      <SettingsRow
        label={msg.settings.updates.autoCheck}
        description={msg.settings.updates.autoCheckDesc}
      >
        <ToggleSwitch
          checked={prefs.autoCheck}
          onChange={(v) => void updateAppSettings({ updates: { ...prefs, autoCheck: v } })}
        />
      </SettingsRow>

      <SettingsRow
        label={msg.settings.updates.autoUpdatePiCli}
        description={msg.settings.updates.autoUpdatePiCliDesc}
      >
        <ToggleSwitch
          checked={prefs.autoUpdatePiCli}
          onChange={(v) => void updateAppSettings({ updates: { ...prefs, autoUpdatePiCli: v } })}
        />
      </SettingsRow>

      <SettingsRow
        label={msg.settings.updates.autoUpdateApp}
        description={msg.settings.updates.autoUpdateAppDesc}
      >
        <ToggleSwitch
          checked={prefs.autoUpdateApp}
          onChange={(v) => void updateAppSettings({ updates: { ...prefs, autoUpdateApp: v } })}
        />
      </SettingsRow>
    </SettingsCard>
  );
}
