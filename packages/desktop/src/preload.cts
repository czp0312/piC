import electron = require("electron");

const { contextBridge, ipcRenderer } = electron;

contextBridge.exposeInMainWorld("picDesktop", {
  platform: process.platform,
  locale: Intl.DateTimeFormat().resolvedOptions().locale,
  getDaemonConnectionInfo: () => ipcRenderer.invoke("daemon:getConnectionInfo"),
  pickDirectory: () => ipcRenderer.invoke("dialog:pickDirectory"),
  openExternal: (url: string) => ipcRenderer.invoke("shell:openExternal", url),
  getAppInfo: () => ipcRenderer.invoke("app:getInfo"),
  installUpdate: (installerPath: string) => ipcRenderer.invoke("app:installUpdate", installerPath),
  minimizeWindow: () => ipcRenderer.invoke("pic:window-minimize"),
  toggleMaximizeWindow: () => ipcRenderer.invoke("pic:window-toggle-maximize"),
  closeWindow: () => ipcRenderer.invoke("pic:window-close"),
  isWindowMaximized: () => ipcRenderer.invoke("pic:window-is-maximized"),
  onWindowMaximizedChange: (cb: (maximized: boolean) => void) => {
    const listener = (_event: unknown, maximized: boolean) => cb(maximized);
    ipcRenderer.on("pic:window-maximized-changed", listener);
    return () => ipcRenderer.removeListener("pic:window-maximized-changed", listener);
  },
});
