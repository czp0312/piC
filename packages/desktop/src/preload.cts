import electron = require("electron");

const { contextBridge, ipcRenderer } = electron;

contextBridge.exposeInMainWorld("picDesktop", {
  platform: process.platform,
  locale: Intl.DateTimeFormat().resolvedOptions().locale,
  getDaemonConnectionInfo: () => ipcRenderer.invoke("daemon:getConnectionInfo"),
  pickDirectory: () => ipcRenderer.invoke("dialog:pickDirectory"),
  openExternal: (url: string) => ipcRenderer.invoke("shell:openExternal", url),
  getAppInfo: () => ipcRenderer.invoke("app:getInfo"),
});
