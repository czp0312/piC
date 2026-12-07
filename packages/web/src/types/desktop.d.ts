export interface DesktopBridge {
  platform: string;
  locale?: string;
  getDaemonConnectionInfo: () => Promise<{ wsUrl: string; token: string }>;
  pickDirectory: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
  getAppInfo: () => Promise<{
    name: string;
    version: string;
    electronVersion: string;
    chromeVersion: string;
    nodeVersion: string;
  }>;
}

declare global {
  interface Window {
    picDesktop?: DesktopBridge;
  }
}

export {};
