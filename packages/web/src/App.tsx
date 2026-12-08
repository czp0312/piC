import { Suspense, lazy, useEffect, useState } from "react";
import { AlertTriangle, Copy, Minus, RefreshCw, Square, X } from "lucide-react";
import { applyThemeToDocument } from "./lib/themes.js";
import { useAppStore } from "./stores/appStore.js";
import { Sidebar } from "./components/sidebar/Sidebar.js";
import { AddProjectModal } from "./components/sidebar/AddProjectModal.js";
import { ChatWorkbench } from "./components/chat/ChatWorkbench.js";
import { SidePane } from "./components/sidepane/SidePane.js";
import { CommandPalette } from "./components/common/CommandPalette.js";
import { ToastContainer } from "./components/common/BrandMark.js";

const SettingsPage = lazy(() =>
  import("./components/settings/SettingsPage.js").then((m) => ({ default: m.SettingsPage })),
);
const ScheduledTasksView = lazy(() =>
  import("./components/automation/ScheduledTasksView.js").then((m) => ({
    default: m.ScheduledTasksView,
  })),
);
const BotsView = lazy(() =>
  import("./components/bots/BotsView.js").then((m) => ({ default: m.BotsView })),
);

export function App() {
  const initialize = useAppStore((s) => s.initialize);
  const reconnect = useAppStore((s) => s.reconnect);
  const connectionState = useAppStore((s) => s.connectionState);
  const connectionError = useAppStore((s) => s.connectionError);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const appSettings = useAppStore((s) => s.appSettings);
  const msg = useAppStore((s) => s.messages);
  const viewMode = useAppStore((s) => s.viewMode);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const sidePaneOpen = useAppStore((s) => s.sidePaneOpen);

  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const setSidebarWidth = useAppStore((s) => s.setSidebarWidth);
  const setSidePaneOpen = useAppStore((s) => s.setSidePaneOpen);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openSettings = useAppStore((s) => s.openSettings);
  const createNewSession = useAppStore((s) => s.createNewSessionInWorkspace);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    applyThemeToDocument(appSettings);
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq || appSettings.themeMode !== "system") return;
    const onChange = () => applyThemeToDocument(useAppStore.getState().appSettings);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [appSettings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!useAppStore.getState().commandPaletteOpen);
      } else if (key === ",") {
        e.preventDefault();
        openSettings();
      } else if (key === "n" && !e.shiftKey) {
        e.preventDefault();
        void createNewSession();
      } else if (key === "b" && !e.shiftKey) {
        e.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      } else if (key === "b" && e.shiftKey) {
        e.preventDefault();
        setSidePaneOpen(!sidePaneOpen);
      } else if (key === "`") {
        e.preventDefault();
        setSidePaneOpen(true, "terminal");
      } else if (key === "l" && !e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("pic:focus-composer"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    sidebarCollapsed,
    sidePaneOpen,
    setSidebarCollapsed,
    setSidePaneOpen,
    setCommandPaletteOpen,
    openSettings,
    createNewSession,
  ]);

  const [isMaximized, setIsMaximized] = useState(false);

  const desktopPlatform = typeof window !== "undefined" ? window.picDesktop?.platform : undefined;
  const isDesktop = Boolean(desktopPlatform);

  useEffect(() => {
    if (!isDesktop || desktopPlatform === "darwin") return;
    void window.picDesktop?.isWindowMaximized?.().then((val) => setIsMaximized(Boolean(val)));
    const unsub = window.picDesktop?.onWindowMaximizedChange?.((val) => setIsMaximized(val));
    return () => {
      unsub?.();
    };
  }, [isDesktop, desktopPlatform]);

  const startSidebarResize = (startX: number) => {
    const startWidth = useAppStore.getState().sidebarWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (ev: MouseEvent) => {
      setSidebarWidth(startWidth + (ev.clientX - startX));
    };
    const onUp = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{ background: "var(--bg-window)" }}
    >
      {isDesktop && (
        <div
          onDoubleClick={() => {
            if (desktopPlatform !== "darwin") {
              void window.picDesktop?.toggleMaximizeWindow?.();
            }
          }}
          className={`macos-drag flex h-9 shrink-0 items-center px-3 ${
            desktopPlatform === "darwin" ? "justify-center pl-20" : "justify-between"
          }`}
          style={{ color: "var(--text-secondary)" }}
        >
          {desktopPlatform !== "darwin" && <div className="w-24 shrink-0" />}
          <div className="flex items-center gap-2 text-[12px] font-medium tracking-tight">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--pi-coral)" }} />
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--pi-blue)" }} />
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--pi-gold)" }} />
            </span>
            <span style={{ color: "var(--text-secondary)" }}>{msg.app.name}</span>
          </div>
          {desktopPlatform !== "darwin" && (
            <div className="macos-no-drag flex w-24 shrink-0 items-center justify-end gap-1">
              <button
                type="button"
                aria-label="Minimize"
                onClick={() => void window.picDesktop?.minimizeWindow?.()}
                className="flex h-6.5 w-7 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Maximize"
                onClick={() => void window.picDesktop?.toggleMaximizeWindow?.()}
                className="flex h-6.5 w-7 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                {isMaximized ? (
                  <Copy className="h-3 w-3 rotate-90" />
                ) : (
                  <Square className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close"
                onClick={() => void window.picDesktop?.closeWindow?.()}
                className="flex h-6.5 w-7 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[rgba(224,118,103,0.18)] hover:text-[var(--status-error)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {connectionState !== "connected" && (
        <div className={`shrink-0 px-2 ${isDesktop ? "pb-2" : "pt-2"}`}>
          <div
            className="flex items-center justify-between gap-3 rounded-xl px-4 py-1.5 text-[12px]"
            style={{
              background: "var(--accent-tint)",
              border: "1px solid var(--border-1)",
              color: "var(--text-primary)",
            }}
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
              <span>
                {connectionState === "connecting" ? msg.app.connecting : msg.app.disconnected}
                {connectionError ? ` (${connectionError})` : ""}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void reconnect()}
              className="macos-pill-btn flex items-center gap-1 px-2.5 py-0.5 font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <RefreshCw className="h-3 w-3" />
              <span>{msg.app.retryConnect}</span>
            </button>
          </div>
        </div>
      )}

      {connectionState === "connected" && serverInfo && !serverInfo.piStatus.installed && (
        <div className={`shrink-0 px-2 ${isDesktop ? "pb-2" : "pt-2"}`}>
          <div
            className="flex items-center justify-between gap-3 rounded-xl px-4 py-1.5 text-[12px]"
            style={{
              background: "rgba(217, 83, 79, 0.12)",
              border: "1px solid var(--status-error)",
              color: "var(--text-primary)",
            }}
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--status-error)" }} />
              <span>{serverInfo.piStatus.error || msg.app.piMissing}</span>
            </span>
            <button
              type="button"
              onClick={() => openSettings("general")}
              className="macos-pill-btn px-2.5 py-0.5 font-medium"
              style={{ background: "var(--status-error)", color: "#fff" }}
            >
              {msg.app.openSettings}
            </button>
          </div>
        </div>
      )}

      <div className={`flex min-h-0 flex-1 overflow-hidden px-2 pb-2 ${isDesktop ? "pt-0" : "pt-2"}`}>
        <Sidebar />
        <div
          role="separator"
          aria-orientation="vertical"
          title={msg.sidebar.resizeSidebar}
          onMouseDown={(e) => {
            if (sidebarCollapsed) return;
            e.preventDefault();
            startSidebarResize(e.clientX);
          }}
          className={`group flex shrink-0 items-center justify-center ${
            sidebarCollapsed ? "w-1.5" : "w-1.5 cursor-col-resize"
          }`}
        >
          {!sidebarCollapsed && (
            <span
              className="h-8 w-0.5 rounded-full opacity-0 transition-opacity group-hover:opacity-100"
              style={{ background: "var(--border-3)" }}
            />
          )}
        </div>
        <div key={viewMode} className="pic-view-enter flex min-w-0 flex-1 overflow-hidden">
          {viewMode === "settings" ? (
            <Suspense
              fallback={
                <div className="macos-floating-panel flex flex-1 items-center justify-center text-[13px] opacity-60">
                  {msg.common.loading}
                </div>
              }
            >
              <SettingsPage />
            </Suspense>
          ) : viewMode === "scheduled" ? (
            <Suspense
              fallback={
                <div className="macos-floating-panel flex flex-1 items-center justify-center text-[13px] opacity-60">
                  {msg.common.loading}
                </div>
              }
            >
              <ScheduledTasksView />
            </Suspense>
          ) : viewMode === "bots" ? (
            <Suspense
              fallback={
                <div className="macos-floating-panel flex flex-1 items-center justify-center text-[13px] opacity-60">
                  {msg.common.loading}
                </div>
              }
            >
              <BotsView />
            </Suspense>
          ) : (
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
              <ChatWorkbench />
              <SidePane />
            </div>
          )}
        </div>
      </div>

      <CommandPalette />
      <AddProjectModal />
      <ToastContainer />
    </div>
  );
}
