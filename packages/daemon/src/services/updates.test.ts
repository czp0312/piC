import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../config-store.js";
import { compareSemver, selectReleaseAssetForPlatform, UpdateService } from "./updates.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-updates-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("UpdateService", () => {
  it("compares semantic versions including v-prefixes and prereleases accurately", () => {
    expect(compareSemver("0.2.0", "0.1.0")).toBeGreaterThan(0);
    expect(compareSemver("v1.8.0", "1.7.9")).toBeGreaterThan(0);
    expect(compareSemver("0.1.0", "v0.1.0")).toBe(0);
    expect(compareSemver("0.2.0-beta.1", "0.2.0")).toBeLessThan(0);
    expect(compareSemver("0.2.0-beta.2", "0.2.0-beta.1")).toBeGreaterThan(0);
    expect(compareSemver("0.1.0", "0.2.0")).toBeLessThan(0);
  });

  it("selects platform-appropriate installer assets and skips blockmaps", () => {
    const assets = [
      { name: "piC-0.2.0-setup-x64.exe.blockmap", browser_download_url: "https://example.com/a.blockmap", size: 100 },
      { name: "piC-0.2.0-win-x64.zip", browser_download_url: "https://example.com/win.zip", size: 500 },
      { name: "piC-0.2.0-setup-x64.exe", browser_download_url: "https://example.com/setup.exe", size: 400 },
      { name: "piC-0.2.0-mac-arm64.dmg", browser_download_url: "https://example.com/mac.dmg", size: 450 },
      { name: "piC-0.2.0-linux-x64.AppImage", browser_download_url: "https://example.com/linux.AppImage", size: 420 },
    ];
    expect(selectReleaseAssetForPlatform(assets, "win32", "x64")?.name).toBe("piC-0.2.0-setup-x64.exe");
    expect(selectReleaseAssetForPlatform(assets, "darwin", "arm64")?.name).toBe("piC-0.2.0-mac-arm64.dmg");
    expect(selectReleaseAssetForPlatform(assets, "linux", "x64")?.name).toBe("piC-0.2.0-linux-x64.AppImage");
  });

  it("detects both Pi CLI and piC updates, respects user auto-update switches, and downloads installer atomically", async () => {
    const root = makeTempDir();
    const dataDir = path.join(root, "data");
    const agentDir = path.join(root, "agent");
    const fakePi = path.join(root, "fake-pi.mjs");
    fs.mkdirSync(agentDir, { recursive: true });
    fs.writeFileSync(fakePi, 'console.log("1.6.0");\n', "utf8");

    const store = new ConfigStore(dataDir);
    store.updateAppSettings({
      piBinaryPath: fakePi,
      updates: {
        autoCheck: true,
        autoUpdatePiCli: false,
        autoUpdateApp: false,
        checkIntervalHours: 12,
      },
    });

    const fakeInstallerBytes = Buffer.from("MZ-fake-nsis-installer-payload");
    const fakeFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("registry.npmjs.org")) {
        return new Response(JSON.stringify({ version: "1.8.0" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("api.github.com/repos/czp0312/piC/releases/latest")) {
        return new Response(
          JSON.stringify({
            tag_name: "v0.2.0",
            html_url: "https://github.com/czp0312/piC/releases/tag/v0.2.0",
            body: "Release notes for v0.2.0",
            published_at: "2026-12-08T08:00:00Z",
            assets: [
              {
                name: "piC-0.2.0-setup-x64.exe",
                browser_download_url: "https://downloads.example.com/piC-0.2.0-setup-x64.exe",
                size: fakeInstallerBytes.length,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("downloads.example.com/piC-0.2.0-setup-x64.exe")) {
        return new Response(fakeInstallerBytes, { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    };

    const service = new UpdateService(store, {
      currentAppVersion: "0.1.0",
      agentDir,
      githubRepo: "czp0312/piC",
      fetchImpl: fakeFetch,
    });

    const snap = await service.checkForUpdates({ allowAutoUpdate: true });
    expect(snap.piCli.currentVersion).toBe("1.6.0");
    expect(snap.piCli.latestVersion).toBe("1.8.0");
    expect(snap.piCli.hasUpdate).toBe(true);
    expect(snap.piCli.state).toBe("available");

    expect(snap.app.currentVersion).toBe("0.1.0");
    expect(snap.app.latestVersion).toBe("0.2.0");
    expect(snap.app.hasUpdate).toBe(true);
    expect(snap.app.state).toBe("available");
    expect(snap.app.asset?.name).toBe("piC-0.2.0-setup-x64.exe");
    // Auto-update was off, so installer should NOT have been downloaded yet
    expect(snap.app.downloadedPath).toBeUndefined();

    // Download installer explicitly
    const dl = await service.downloadAppUpdate();
    expect(dl.ok).toBe(true);
    expect(dl.filePath).toBeTruthy();
    expect(fs.existsSync(dl.filePath!)).toBe(true);
    expect(fs.readFileSync(dl.filePath!).equals(fakeInstallerBytes)).toBe(true);
    expect(service.getStatus().app.state).toBe("downloaded");
  });
});
