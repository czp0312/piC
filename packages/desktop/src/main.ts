import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from "electron";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let daemonProcess: ChildProcess | null = null;
let daemonPort = 6789;
let isQuitting = false;

function findFreePort(preferred: number): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", () => {
      const fallback = net.createServer();
      fallback.listen(0, "127.0.0.1", () => {
        const addr = fallback.address();
        const port = typeof addr === "object" && addr ? addr.port : 6789;
        fallback.close(() => resolve(port));
      });
    });
    srv.listen(preferred, "127.0.0.1", () => {
      srv.close(() => resolve(preferred));
    });
  });
}

function resolveDaemonEntry(): string {
  const packaged = path.join(process.resourcesPath, "daemon-dist", "index.js");
  if (app.isPackaged && fs.existsSync(packaged)) {
    return packaged;
  }
  return path.resolve(currentDir, "../../daemon/dist/index.js");
}

function resolveWebIndexHtml(): string {
  const packaged = path.join(process.resourcesPath, "web-dist", "index.html");
  if (app.isPackaged && fs.existsSync(packaged)) {
    return packaged;
  }
  return path.resolve(currentDir, "../../web/dist/index.html");
}

async function waitForDaemonHealth(port: number, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for piC daemon on port ${port}`);
}

async function startManagedDaemon(): Promise<void> {
  const entry = resolveDaemonEntry();
  if (!fs.existsSync(entry)) {
    throw new Error(`Daemon entrypoint not found: ${entry}. Build @pic/daemon first.`);
  }
  daemonPort = await findFreePort(6789);
  const webDistDir = path.dirname(resolveWebIndexHtml());

  daemonProcess = spawn(process.execPath, [entry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      PIC_HOST: "127.0.0.1",
      PIC_PORT: String(daemonPort),
      PIC_VERSION: app.getVersion(),
      PIC_STATIC_WEB_DIR: fs.existsSync(webDistDir) ? webDistDir : "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let exitedError: Error | null = null;
  const stderrChunks: string[] = [];

  daemonProcess.stdout?.on("data", (chunk: Buffer) => {
    process.stdout.write(`[daemon] ${chunk.toString()}`);
  });
  daemonProcess.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    stderrChunks.push(text);
    process.stderr.write(`[daemon] ${text}`);
  });
  daemonProcess.on("exit", (code, signal) => {
    if (!isQuitting && code !== 0) {
      exitedError = new Error(
        `Daemon exited prematurely (code=${code ?? "null"}, signal=${signal ?? "null"}): ${stderrChunks.join("").trim()}`,
      );
      console.error(`[daemon] ${exitedError.message}`);
    }
  });

  const start = Date.now();
  while (Date.now() - start < 15_000) {
    if (exitedError) throw exitedError;
    try {
      const res = await fetch(`http://127.0.0.1:${daemonPort}/api/health`);
      if (res.ok) return;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  await waitForDaemonHealth(daemonPort, 100);
}

function createWindow(): void {
  const isDark = nativeTheme.shouldUseDarkColors;
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 940,
    minHeight: 620,
    show: false,
    titleBarStyle: "hidden",
    ...(process.platform === "darwin" ? { trafficLightPosition: { x: 14, y: 14 } } : {}),
    backgroundColor: isDark ? "#151413" : "#ebe7e4",
    title: "piC",
    webPreferences: {
      preload: path.join(currentDir, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const onThemeUpdate = (): void => {
    const darkNow = nativeTheme.shouldUseDarkColors;
    win.setBackgroundColor(darkNow ? "#151413" : "#ebe7e4");
  };
  nativeTheme.on("updated", onThemeUpdate);
  const onMaximizeChange = (): void => {
    if (!win.isDestroyed()) {
      win.webContents.send("pic:window-maximized-changed", win.isMaximized());
    }
  };
  win.on("maximize", onMaximizeChange);
  win.on("unmaximize", onMaximizeChange);
  win.on("closed", () => {
    nativeTheme.off("updated", onThemeUpdate);
    win.off("maximize", onMaximizeChange);
    win.off("unmaximize", onMaximizeChange);
  });

  mainWindow = win;

  win.once("ready-to-show", () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  const devUrl = process.env.PIC_DEV_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(resolveWebIndexHtml());
  }

  win.on("closed", () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle("daemon:getConnectionInfo", () => ({
    wsUrl: `ws://127.0.0.1:${daemonPort}/ws`,
    token: "",
  }));

  ipcMain.handle("dialog:pickDirectory", async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openDirectory", "createDirectory"],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  ipcMain.handle("shell:openExternal", async (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle("app:getInfo", () => ({
    name: app.getName(),
    version: app.getVersion(),
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    nodeVersion: process.versions.node,
  }));

  ipcMain.handle("app:installUpdate", async (_event, installerPath: string) => {
    const raw = typeof installerPath === "string" ? installerPath.trim() : "";
    if (!raw) return { ok: false, error: "Installer path is empty" };
    const dataDir = process.env.PIC_DATA_DIR?.trim()
      ? path.resolve(process.env.PIC_DATA_DIR.trim())
      : path.join(os.homedir(), ".pic");
    const updatesRoot = path.resolve(dataDir, "updates");
    const resolved = path.resolve(raw);
    const normRoot = process.platform === "win32" ? updatesRoot.toLowerCase() : updatesRoot;
    const normTarget = process.platform === "win32" ? resolved.toLowerCase() : resolved;
    if (
      !normTarget.startsWith(normRoot + path.sep) ||
      !fs.existsSync(resolved) ||
      !fs.statSync(resolved).isFile()
    ) {
      return { ok: false, error: "Installer file is invalid or outside updates directory" };
    }
    const openErr = await shell.openPath(resolved);
    if (openErr) {
      return { ok: false, error: openErr };
    }
    if (process.platform === "win32" && /\.exe$/i.test(resolved)) {
      setTimeout(() => {
        isQuitting = true;
        app.quit();
      }, 450);
    }
    return { ok: true };
  });

  ipcMain.handle("pic:window-minimize", () => {
    mainWindow?.minimize();
  });

  ipcMain.handle("pic:window-toggle-maximize", () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle("pic:window-close", () => {
    mainWindow?.close();
  });

  ipcMain.handle("pic:window-is-maximized", () => {
    return mainWindow?.isMaximized() ?? false;
  });
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  try {
    await startManagedDaemon();
  } catch (err) {
    console.error("Failed to start daemon:", err);
  }
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  if (daemonProcess && daemonProcess.exitCode === null) {
    daemonProcess.kill();
    daemonProcess = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" || isQuitting) {
    app.quit();
  }
});
