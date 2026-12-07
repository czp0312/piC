import type { ConfigStore } from "../config-store.js";
import type { PiConfigManager } from "../pi/pi-config.js";

export interface BrowserControlStatus {
  cdpReachable: boolean;
  cdpVersion?: string;
  playwrightMcpConfigured: boolean;
  browserMcpServers: string[];
}

export interface ComputerControlStatus {
  platform: string;
  arch: string;
  cuaMcpConfigured: boolean;
  automationSupported: boolean;
  notes: string;
}

export class CapabilitiesService {
  constructor(
    private readonly store: ConfigStore,
    private readonly piConfig: PiConfigManager,
  ) {}

  async getBrowserStatus(): Promise<BrowserControlStatus> {
    const settings = this.store.getAppSettings();
    const mcp = this.piConfig.getMcpServers("user");
    const browserServers = Object.entries(mcp.mcpServers)
      .filter(([name, cfg]) => {
        const hay = `${name} ${cfg.command ?? ""} ${(cfg.args ?? []).join(" ")}`.toLowerCase();
        return hay.includes("playwright") || hay.includes("browser") || hay.includes("puppeteer") || hay.includes("chrome");
      })
      .map(([name]) => name);

    let cdpReachable = false;
    let cdpVersion: string | undefined;
    try {
      const base = settings.browserControl.cdpUrl.replace(/\/$/, "");
      const res = await fetch(`${base}/json/version`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        const data = (await res.json()) as { Browser?: string };
        cdpReachable = true;
        cdpVersion = data.Browser;
      }
    } catch {
      cdpReachable = false;
    }

    return {
      cdpReachable,
      cdpVersion,
      playwrightMcpConfigured: browserServers.length > 0,
      browserMcpServers: browserServers,
    };
  }

  installPlaywrightMcp(): { serverName: string; configured: boolean } {
    const mcp = this.piConfig.getMcpServers("user");
    const next = {
      ...mcp.mcpServers,
      playwright: {
        command: process.platform === "win32" ? "npx.cmd" : "npx",
        args: ["-y", "@playwright/mcp@latest"],
        exposure: "deferred" as const,
        description: "Browser automation and web page control via Playwright",
      },
    };
    this.piConfig.saveMcpServers("user", next);
    return { serverName: "playwright", configured: true };
  }

  getComputerStatus(): ComputerControlStatus {
    const mcp = this.piConfig.getMcpServers("user");
    const hasCua = Object.keys(mcp.mcpServers).some(
      (k) => k.toLowerCase().includes("computer") || k.toLowerCase().includes("cua") || k.toLowerCase().includes("desktop"),
    );

    const notes =
      process.platform === "win32"
        ? "Windows UI Automation & PowerShell scripting available through Pi."
        : process.platform === "darwin"
          ? "macOS requires Accessibility and Screen Recording permissions for desktop control."
          : "Linux X11/Wayland automation available when desktop MCP server is installed.";

    return {
      platform: process.platform,
      arch: process.arch,
      cuaMcpConfigured: hasCua,
      automationSupported: true,
      notes,
    };
  }
}
