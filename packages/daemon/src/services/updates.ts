import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type {
  UpdateComponentStatus,
  UpdateReleaseAsset,
  UpdateStatusSnapshot,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";
import { checkPiHealth } from "../pi/cli-locator.js";
import {
  buildCleanChildEnv,
  resolveNpmCliScript,
  runPiCliCommand,
  stripAnsi,
} from "../pi/pi-commands.js";

const execFileAsync = promisify(execFile);

const PI_NPM_REGISTRY_URL = "https://registry.npmjs.org/@earendil-works/pi-coding-agent/latest";
const DEFAULT_GITHUB_REPO = "czp0312/piC";

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function parseSemver(raw: string | null | undefined): ParsedSemver | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^v/i, "").split("+")[0] ?? "";
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  return {
    major: Number.parseInt(match[1]!, 10),
    minor: Number.parseInt(match[2]!, 10),
    patch: Number.parseInt(match[3]!, 10),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/**
 * Returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal (or unparseable fallback string compare).
 */
export function compareSemver(a: string | null | undefined, b: string | null | undefined): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const ai = pa.prerelease[i];
    const bi = pb.prerelease[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const diff = Number.parseInt(ai, 10) - Number.parseInt(bi, 10);
      if (diff !== 0) return diff;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ai !== bi) {
      return ai < bi ? -1 : 1;
    }
  }
  return 0;
}

export function selectReleaseAssetForPlatform(
  assets: Array<{ name?: string; browser_download_url?: string; size?: number }>,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): UpdateReleaseAsset | undefined {
  const valid = assets
    .filter(
      (a): a is { name: string; browser_download_url: string; size: number } =>
        typeof a.name === "string" &&
        typeof a.browser_download_url === "string" &&
        a.name.length > 0 &&
        /^https?:\/\//i.test(a.browser_download_url) &&
        !a.name.endsWith(".blockmap"),
    )
    .map((a) => ({
      name: a.name,
      url: a.browser_download_url,
      size: typeof a.size === "number" ? a.size : 0,
    }));

  if (valid.length === 0) return undefined;

  if (platform === "win32") {
    const setupExe = valid.find((a) => /setup.*\.exe$/i.test(a.name));
    if (setupExe) return setupExe;
    const anyExe = valid.find((a) => /\.exe$/i.test(a.name));
    if (anyExe) return anyExe;
    const winZip = valid.find((a) => /win.*\.zip$/i.test(a.name));
    if (winZip) return winZip;
  } else if (platform === "darwin") {
    const archHint = arch === "arm64" ? /arm64|aarch64/i : /x64|amd64/i;
    const exactDmg = valid.find((a) => /\.dmg$/i.test(a.name) && archHint.test(a.name));
    if (exactDmg) return exactDmg;
    const anyDmg = valid.find((a) => /\.dmg$/i.test(a.name));
    if (anyDmg) return anyDmg;
  } else {
    const appImage = valid.find((a) => /\.AppImage$/i.test(a.name));
    if (appImage) return appImage;
    const deb = valid.find((a) => /\.deb$/i.test(a.name));
    if (deb) return deb;
  }

  return valid[0];
}

function resolveGithubRepo(githubUrl: string | undefined): string {
  const match = githubUrl?.match(/github\.com\/([^/\s]+\/[^/\s#?]+)/i);
  if (match?.[1]) {
    const slug = match[1].replace(/\.git$/i, "");
    if (slug.toLowerCase() !== "earendil-works/pi") {
      return slug;
    }
  }
  return DEFAULT_GITHUB_REPO;
}

export interface UpdateServiceOptions {
  currentAppVersion: string;
  agentDir: string;
  githubRepo?: string;
  fetchImpl?: typeof fetch;
  onStatusChanged?: (status: UpdateStatusSnapshot) => void;
}

export class UpdateService {
  private readonly listeners = new Set<(status: UpdateStatusSnapshot) => void>();
  private readonly fetchFn: typeof fetch;
  private status: UpdateStatusSnapshot;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private checkInFlight: Promise<UpdateStatusSnapshot> | null = null;
  private piUpdateInFlight: Promise<{
    ok: boolean;
    previousVersion: string | null;
    currentVersion: string | null;
    output: string;
    error?: string;
  }> | null = null;
  private appDownloadInFlight: Promise<{
    ok: boolean;
    filePath?: string;
    version?: string;
    releaseUrl?: string;
    error?: string;
  }> | null = null;

  constructor(
    private readonly store: ConfigStore,
    private readonly options: UpdateServiceOptions,
  ) {
    this.fetchFn = options.fetchImpl ?? fetch;
    this.status = {
      piCli: {
        currentVersion: null,
        latestVersion: null,
        hasUpdate: false,
        state: "idle",
      },
      app: {
        currentVersion: options.currentAppVersion,
        latestVersion: null,
        hasUpdate: false,
        state: "idle",
      },
    };
  }

  onStatusChanged(listener: (status: UpdateStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getStatus(): UpdateStatusSnapshot {
    return {
      checkedAt: this.status.checkedAt,
      piCli: { ...this.status.piCli },
      app: { ...this.status.app },
    };
  }

  getUpdatesDir(): string {
    const dir = path.join(this.store.dataDir, "updates");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  private emit(): void {
    const snap = this.getStatus();
    this.options.onStatusChanged?.(snap);
    for (const fn of this.listeners) fn(snap);
  }

  start(): void {
    this.syncSchedule(true);
  }

  stop(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  syncSchedule(isStartup = false): void {
    this.stop();
    const settings = this.store.getAppSettings().updates;
    if (!settings.autoCheck) {
      return;
    }
    if (isStartup) {
      this.startupTimer = setTimeout(() => {
        this.startupTimer = null;
        void this.checkForUpdates({ allowAutoUpdate: true }).catch(() => undefined);
      }, 8_000);
      this.startupTimer.unref?.();
    }
    this.pollTimer = setInterval(() => {
      const currentSettings = this.store.getAppSettings().updates;
      if (!currentSettings.autoCheck) return;
      const intervalMs = Math.max(1, currentSettings.checkIntervalHours) * 3_600_000;
      const lastMs = this.status.checkedAt ? Date.parse(this.status.checkedAt) : 0;
      if (!lastMs || Date.now() - lastMs >= intervalMs) {
        void this.checkForUpdates({ allowAutoUpdate: true }).catch(() => undefined);
      }
    }, 30 * 60_000);
    this.pollTimer.unref?.();
  }

  async checkForUpdates(options?: { allowAutoUpdate?: boolean }): Promise<UpdateStatusSnapshot> {
    if (this.checkInFlight) {
      return this.checkInFlight;
    }

    this.checkInFlight = this.runCheck(Boolean(options?.allowAutoUpdate)).finally(() => {
      this.checkInFlight = null;
    });
    return this.checkInFlight;
  }

  private async runCheck(allowAutoUpdate: boolean): Promise<UpdateStatusSnapshot> {
    const appSettings = this.store.getAppSettings();
    const prevPiState = this.status.piCli.state;
    const prevAppState = this.status.app.state;

    if (prevPiState !== "updating") {
      this.status.piCli = { ...this.status.piCli, state: "checking", error: undefined };
    }
    if (prevAppState !== "updating") {
      this.status.app = { ...this.status.app, state: "checking", error: undefined };
    }
    this.emit();

    const [piResult, appResult] = await Promise.all([
      this.checkPiCliUpdate(appSettings.piBinaryPath),
      this.checkAppUpdate(appSettings.aboutLinks.githubUrl),
    ]);

    this.status = {
      checkedAt: new Date().toISOString(),
      piCli: prevPiState === "updating" ? this.status.piCli : piResult,
      app: prevAppState === "updating" ? this.status.app : appResult,
    };
    this.emit();

    if (allowAutoUpdate) {
      const updatePrefs = this.store.getAppSettings().updates;
      if (updatePrefs.autoUpdatePiCli && this.status.piCli.hasUpdate) {
        void this.updatePiCli().catch(() => undefined);
      }
      if (
        updatePrefs.autoUpdateApp &&
        this.status.app.hasUpdate &&
        this.status.app.asset &&
        !this.status.app.downloadedPath
      ) {
        void this.downloadAppUpdate().catch(() => undefined);
      }
    }

    return this.getStatus();
  }

  private async checkPiCliUpdate(customBinaryPath?: string): Promise<UpdateComponentStatus> {
    const health = await checkPiHealth({
      customBinaryPath,
      agentDir: this.options.agentDir,
    });
    const currentVersion = health.installed ? (health.version ?? null) : null;

    try {
      const res = await this.fetchFn(PI_NPM_REGISTRY_URL, {
        headers: { Accept: "application/json", "User-Agent": `piC/${this.options.currentAppVersion}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        throw new Error(`npm registry returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as { version?: string; homepage?: string };
      const latestVersion = typeof data.version === "string" ? data.version.trim() : null;
      const hasUpdate = Boolean(
        latestVersion && (!currentVersion || compareSemver(latestVersion, currentVersion) > 0),
      );
      return {
        currentVersion,
        latestVersion,
        hasUpdate,
        state: hasUpdate ? "available" : "up-to-date",
        releaseUrl: "https://www.npmjs.com/package/@earendil-works/pi-coding-agent",
      };
    } catch (err) {
      return {
        currentVersion,
        latestVersion: this.status.piCli.latestVersion,
        hasUpdate: false,
        state: "error",
        releaseUrl: "https://www.npmjs.com/package/@earendil-works/pi-coding-agent",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async checkAppUpdate(githubUrl?: string): Promise<UpdateComponentStatus> {
    const currentVersion = this.options.currentAppVersion;
    const repo = this.options.githubRepo || resolveGithubRepo(githubUrl);
    const fallbackUrl = `https://github.com/${repo}/releases`;

    try {
      const res = await this.fetchFn(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": `piC/${currentVersion}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 404) {
        return {
          currentVersion,
          latestVersion: currentVersion,
          hasUpdate: false,
          state: "up-to-date",
          releaseUrl: fallbackUrl,
        };
      }
      if (!res.ok) {
        throw new Error(`GitHub Releases API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        published_at?: string;
        assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
      };

      const latestVersion =
        typeof data.tag_name === "string" ? data.tag_name.trim().replace(/^v/i, "") : null;
      const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
      const asset = selectReleaseAssetForPlatform(data.assets ?? []);

      let downloadedPath: string | undefined;
      if (hasUpdate && asset) {
        const candidate = path.join(this.getUpdatesDir(), path.basename(asset.name));
        if (fs.existsSync(candidate)) {
          const stat = fs.statSync(candidate);
          if (stat.isFile() && stat.size > 0 && (!asset.size || stat.size === asset.size)) {
            downloadedPath = candidate;
          }
        }
      }

      return {
        currentVersion,
        latestVersion,
        hasUpdate,
        state: hasUpdate ? (downloadedPath ? "downloaded" : "available") : "up-to-date",
        releaseUrl: data.html_url || fallbackUrl,
        releaseNotes: typeof data.body === "string" ? data.body.slice(0, 4000) : undefined,
        publishedAt: data.published_at,
        asset,
        downloadedPath,
      };
    } catch (err) {
      return {
        currentVersion,
        latestVersion: this.status.app.latestVersion,
        hasUpdate: false,
        state: "error",
        releaseUrl: fallbackUrl,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async updatePiCli(): Promise<{
    ok: boolean;
    previousVersion: string | null;
    currentVersion: string | null;
    output: string;
    error?: string;
  }> {
    if (this.piUpdateInFlight) {
      return this.piUpdateInFlight;
    }

    this.piUpdateInFlight = this.runPiCliUpdate().finally(() => {
      this.piUpdateInFlight = null;
    });
    return this.piUpdateInFlight;
  }

  private async runPiCliUpdate(): Promise<{
    ok: boolean;
    previousVersion: string | null;
    currentVersion: string | null;
    output: string;
    error?: string;
  }> {
    const appSettings = this.store.getAppSettings();
    const beforeHealth = await checkPiHealth({
      customBinaryPath: appSettings.piBinaryPath,
      agentDir: this.options.agentDir,
    });
    const previousVersion = beforeHealth.installed ? (beforeHealth.version ?? null) : null;

    this.status.piCli = {
      ...this.status.piCli,
      currentVersion: previousVersion,
      state: "updating",
      error: undefined,
    };
    this.emit();

    let output = "";
    let succeeded = false;
    let lastError = "";

    // 1. Prefer official `pi update --self` when pi CLI is installed
    if (beforeHealth.installed) {
      try {
        const res = await runPiCliCommand(["update", "--self"], {
          customBinaryPath: appSettings.piBinaryPath,
          agentDir: this.options.agentDir,
          timeoutMs: 180_000,
        });
        output = [res.stdout.trim(), res.stderr.trim()].filter(Boolean).join("\n");
        if (res.exitCode === 0) {
          succeeded = true;
        } else {
          lastError = res.stderr.trim() || `pi update exited with code ${res.exitCode}`;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    // 2. Fallback to `npm install -g @earendil-works/pi-coding-agent@latest`
    if (!succeeded) {
      const npmCli = resolveNpmCliScript();
      if (npmCli) {
        try {
          const childEnv = buildCleanChildEnv(this.options.agentDir);
          childEnv.ELECTRON_RUN_AS_NODE = "1";
          const { stdout, stderr } = await execFileAsync(
            process.execPath,
            [npmCli, "install", "-g", "@earendil-works/pi-coding-agent@latest", "--no-audit", "--no-fund"],
            {
              timeout: 180_000,
              windowsHide: true,
              env: childEnv,
            },
          );
          output = [stripAnsi(stdout).trim(), stripAnsi(stderr).trim()].filter(Boolean).join("\n");
          succeeded = true;
          lastError = "";
        } catch (err) {
          const e = err as { stderr?: string; message?: string };
          lastError = stripAnsi(e.stderr || e.message || "npm global update failed").trim();
        }
      }
    }

    const afterHealth = await checkPiHealth({
      customBinaryPath: appSettings.piBinaryPath,
      agentDir: this.options.agentDir,
    });
    const currentVersion = afterHealth.installed ? (afterHealth.version ?? null) : previousVersion;
    const latestVersion = this.status.piCli.latestVersion;
    const stillHasUpdate = Boolean(
      latestVersion && (!currentVersion || compareSemver(latestVersion, currentVersion) > 0),
    );

    if (succeeded) {
      this.status.piCli = {
        ...this.status.piCli,
        currentVersion,
        hasUpdate: stillHasUpdate,
        state: stillHasUpdate ? "available" : "up-to-date",
        lastOutput: output.slice(0, 2000),
        error: undefined,
      };
      this.emit();
      return { ok: true, previousVersion, currentVersion, output };
    }

    this.status.piCli = {
      ...this.status.piCli,
      currentVersion,
      state: "error",
      lastOutput: output.slice(0, 2000),
      error: lastError || "Failed to update pi CLI",
    };
    this.emit();
    return {
      ok: false,
      previousVersion,
      currentVersion,
      output,
      error: lastError || "Failed to update pi CLI",
    };
  }

  async downloadAppUpdate(): Promise<{
    ok: boolean;
    filePath?: string;
    version?: string;
    releaseUrl?: string;
    error?: string;
  }> {
    if (this.appDownloadInFlight) {
      return this.appDownloadInFlight;
    }

    this.appDownloadInFlight = this.runAppDownload().finally(() => {
      this.appDownloadInFlight = null;
    });
    return this.appDownloadInFlight;
  }

  private async runAppDownload(): Promise<{
    ok: boolean;
    filePath?: string;
    version?: string;
    releaseUrl?: string;
    error?: string;
  }> {
    if (!this.status.app.asset || !this.status.app.latestVersion) {
      await this.checkForUpdates({ allowAutoUpdate: false });
    }
    const asset = this.status.app.asset;
    const version = this.status.app.latestVersion ?? undefined;
    const releaseUrl = this.status.app.releaseUrl;

    if (!asset) {
      return {
        ok: false,
        version,
        releaseUrl,
        error: "No downloadable installer asset found for this platform in the latest release.",
      };
    }

    const updatesDir = this.getUpdatesDir();
    const safeName = path.basename(asset.name);
    const targetPath = path.join(updatesDir, safeName);

    // Already downloaded and valid
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.isFile() && stat.size > 0 && (!asset.size || stat.size === asset.size)) {
        this.status.app = {
          ...this.status.app,
          state: "downloaded",
          downloadedPath: targetPath,
          error: undefined,
        };
        this.emit();
        return { ok: true, filePath: targetPath, version, releaseUrl };
      }
    }

    this.status.app = {
      ...this.status.app,
      state: "updating",
      error: undefined,
    };
    this.emit();

    const tempPath = `${targetPath}.part`;
    try {
      const res = await this.fetchFn(asset.url, {
        headers: { "User-Agent": `piC/${this.options.currentAppVersion}` },
        redirect: "follow",
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) {
        throw new Error(`Installer download failed with HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) {
        throw new Error("Downloaded installer is empty");
      }
      if (asset.size > 0 && buf.length !== asset.size) {
        throw new Error(`Downloaded size mismatch (expected ${asset.size}, got ${buf.length})`);
      }
      fs.writeFileSync(tempPath, buf);
      fs.renameSync(tempPath, targetPath);

      this.status.app = {
        ...this.status.app,
        state: "downloaded",
        downloadedPath: targetPath,
        error: undefined,
      };
      this.emit();
      return { ok: true, filePath: targetPath, version, releaseUrl };
    } catch (err) {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
      const message = err instanceof Error ? err.message : String(err);
      this.status.app = {
        ...this.status.app,
        state: "error",
        error: message,
      };
      this.emit();
      return { ok: false, version, releaseUrl, error: message };
    }
  }
}
