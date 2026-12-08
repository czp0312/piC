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
  installUpdate?: (installerPath: string) => Promise<{ ok: boolean; error?: string }>;
  minimizeWindow?: () => Promise<void>;
  toggleMaximizeWindow?: () => Promise<boolean>;
  closeWindow?: () => Promise<void>;
  isWindowMaximized?: () => Promise<boolean>;
  onWindowMaximizedChange?: (cb: (maximized: boolean) => void) => () => void;
}

declare global {
  interface Window {
    picDesktop?: DesktopBridge;
  }
}

export {};
