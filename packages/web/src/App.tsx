import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { applyThemeToDocument } from "./lib/themes.js";
import { useAppStore } from "./stores/appStore.js";
import { Sidebar } from "./components/sidebar/Sidebar.js";
import { AddProjectModal } from "./components/sidebar/AddProjectModal.js";
import { ChatWorkbench } from "./components/chat/ChatWorkbench.js";
import { SidePane } from "./components/sidepane/SidePane.js";
import { CommandPalette } from "./components/common/CommandPalette.js";
import { ToastContainer } from "./components/common/BrandMark.js";
import { SettingsPage } from "./components/settings/SettingsPage.js";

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

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ background: "var(--bg-canvas)" }}>
      {connectionState !== "connected" && (
        <div
          className="flex shrink-0 items-center justify-between gap-3 px-4 py-1.5 text-[12px]"
          style={{
            background: "var(--accent-tint)",
            borderBottom: "0.5px solid var(--border-1)",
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
            className="flex items-center gap-1 rounded px-2 py-0.5 font-medium"
            style={{ background: "var(--accent)", color: "var(--accent-text)" }}
          >
            <RefreshCw className="h-3 w-3" />
            <span>{msg.app.retryConnect}</span>
          </button>
        </div>
      )}

      {connectionState === "connected" && serverInfo && !serverInfo.piStatus.installed && (
        <div
          className="flex shrink-0 items-center justify-between gap-3 px-4 py-1.5 text-[12px]"
          style={{
            background: "rgba(214,69,69,0.12)",
            borderBottom: "0.5px solid var(--status-error)",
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
            className="rounded px-2 py-0.5 font-medium"
            style={{ background: "var(--status-error)", color: "#fff" }}
          >
            {msg.app.openSettings}
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />
        {viewMode === "settings" ? (
          <SettingsPage />
        ) : (
          <>
            <ChatWorkbench />
            <SidePane />
          </>
        )}
      </div>

      <CommandPalette />
      <AddProjectModal />
      <ToastContainer />
    </div>
  );
}
