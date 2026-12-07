import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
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
      PIC_STATIC_WEB_DIR: fs.existsSync(webDistDir) ? webDistDir : "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  daemonProcess.stdout?.on("data", (chunk: Buffer) => {
    process.stdout.write(`[daemon] ${chunk.toString()}`);
  });
  daemonProcess.stderr?.on("data", (chunk: Buffer) => {
    process.stderr.write(`[daemon] ${chunk.toString()}`);
  });

  await waitForDaemonHealth(daemonPort);
}

function createWindow(): void {
  const isDark = nativeTheme.shouldUseDarkColors;
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    show: false,
    backgroundColor: isDark ? "#191919" : "#ffffff",
    title: "piC",
    webPreferences: {
      preload: path.join(currentDir, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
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
