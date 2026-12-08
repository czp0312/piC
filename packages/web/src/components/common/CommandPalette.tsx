import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, Bot, Clock, CornerDownLeft, Download, Folder, MessageSquare, Search, X } from "lucide-react";
import { formatMsg } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const msg = useAppStore((s) => s.messages);
  const sessions = useAppStore((s) => s.sessions);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const openScheduled = useAppStore((s) => s.openScheduled);
  const openBots = useAppStore((s) => s.openBots);
  const openSettings = useAppStore((s) => s.openSettings);
  const exportSession = useAppStore((s) => s.exportSession);

  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      setQuery("");
      setActiveIndex(0);
      const focusTimer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 25);
      return () => window.clearTimeout(focusTimer);
    }
    if (mounted) {
      setClosing(true);
      const exitTimer = window.setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, 170);
      return () => window.clearTimeout(exitTimer);
    }
    return undefined;
  }, [open, mounted]);

  const chatItems = useMemo(() => {
    const sorted = sessions.toSorted((a, b) => {
      if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    });

    const mapped = sorted.map((s) => {
      const normCwd = (s.cwd || "").replace(/\\/g, "/").toLowerCase();
      const ws =
        workspaces.find((w) => w.id === s.workspaceId) ??
        workspaces.find((w) => w.path.replace(/\\/g, "/").toLowerCase() === normCwd);
      const label = s.name || s.firstPrompt || msg.sidebar.newSession;
      const preview =
        s.name && s.firstPrompt && s.firstPrompt !== s.name ? s.firstPrompt : "";
      return {
        session: s,
        workspace: ws,
        label,
        preview,
        projectName: ws?.name || "",
      };
    });

    const q = query.trim().toLowerCase();
    if (!q) return mapped.slice(0, 30);
    return mapped.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.preview.toLowerCase().includes(q) ||
        item.projectName.toLowerCase().includes(q) ||
        (item.session.cwd || "").toLowerCase().includes(q),
    );
  }, [sessions, workspaces, query, msg.sidebar.newSession]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!mounted) return null;

  const selectItem = (item: (typeof chatItems)[number]) => {
    setOpen(false);
    void openOrResumeSession({
      sessionId: item.session.id,
      sessionFile: item.session.filePath || undefined,
      workspaceId: item.workspace?.id,
      noProject: item.session.isScratchpad,
      cwd: item.workspace?.path || item.session.cwd,
      remoteDeviceId: item.workspace?.remoteDeviceId,
    });
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-start justify-center px-4 pt-[11vh] ${
        closing ? "pic-backdrop-exit" : "pic-backdrop-enter"
      }`}
      style={{
        background: "var(--scrim)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
      }}
      onClick={() => setOpen(false)}
    >
      <div
        className={`macos-glass w-full max-w-2xl overflow-hidden rounded-[22px] ${
          closing ? "pic-spotlight-exit" : "pic-spotlight-enter"
        }`}
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-2)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: "0.5px solid var(--border-1)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) =>
                  chatItems.length ? (prev + 1) % chatItems.length : 0,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) =>
                  chatItems.length ? (prev - 1 + chatItems.length) % chatItems.length : 0,
                );
              } else if (e.key === "Enter" && chatItems[activeIndex]) {
                e.preventDefault();
                selectItem(chatItems[activeIndex]);
              }
            }}
            placeholder={msg.palette.placeholder}
            className="w-full bg-transparent text-[15px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {query && (
            <button
              type="button"
              title={msg.common.clear}
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="rounded-full p-1 transition-colors hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--text-tertiary)" }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {!query.trim() && (
            <div className="mb-2 flex flex-wrap gap-1.5 px-1 pb-2" style={{ borderBottom: "0.5px solid var(--divider)" }}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openScheduled();
                }}
                className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] hover:bg-[var(--hover-bg)]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)", color: "var(--text-secondary)" }}
              >
                <Clock className="h-3 w-3" style={{ color: "var(--pi-blue)" }} />
                <span>{msg.palette.quickScheduled}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openBots();
                }}
                className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] hover:bg-[var(--hover-bg)]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)", color: "var(--text-secondary)" }}
              >
                <Bot className="h-3 w-3" style={{ color: "var(--accent)" }} />
                <span>{msg.palette.quickBots}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openSettings("archived");
                }}
                className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] hover:bg-[var(--hover-bg)]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)", color: "var(--text-secondary)" }}
              >
                <Archive className="h-3 w-3" style={{ color: "var(--text-tertiary)" }} />
                <span>{msg.palette.quickArchived}</span>
              </button>
              {activeSessionId && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void exportSession(activeSessionId);
                  }}
                  className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] hover:bg-[var(--hover-bg)]"
                  style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)", color: "var(--text-secondary)" }}
                >
                  <Download className="h-3 w-3" style={{ color: "var(--status-online)" }} />
                  <span>{msg.palette.quickExport}</span>
                </button>
              )}
            </div>
          )}
          {chatItems.length === 0 ? (
            <div className="p-8 text-center text-[13px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.palette.noResults}
            </div>
          ) : (
            chatItems.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.session.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectItem(item)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors"
                  style={{
                    background: selected ? "var(--hover-bg)" : "transparent",
                  }}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        item.session.isRunning ? "animate-pulse" : ""
                      }`}
                      style={{
                        background: item.session.isRunning
                          ? "var(--accent)"
                          : selected
                            ? "var(--pi-blue)"
                            : "var(--border-3)",
                      }}
                    />
                    <MessageSquare
                      className="h-4 w-4 shrink-0"
                      style={{ color: selected ? "var(--accent)" : "var(--text-secondary)" }}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.label}
                      </span>
                      {item.preview && (
                        <span
                          className="block truncate text-[11.5px]"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          {item.preview}
                        </span>
                      )}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    {item.projectName && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                        style={{
                          background: "var(--bg-surface-2)",
                          color: "var(--text-secondary)",
                          border: "0.5px solid var(--border-1)",
                        }}
                      >
                        <Folder className="h-3 w-3" />
                        <span>{item.projectName}</span>
                      </span>
                    )}
                    {selected && (
                      <CornerDownLeft
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: "var(--text-tertiary)" }}
                      />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div
          className="flex items-center justify-between px-4 py-2 text-[11px]"
          style={{
            borderTop: "0.5px solid var(--border-1)",
            color: "var(--text-tertiary)",
            background: "var(--bg-surface-2)",
          }}
        >
          <span>{formatMsg(msg.palette.countLabel, { count: chatItems.length })}</span>
          <span>{msg.palette.hint}</span>
        </div>
      </div>
    </div>
  );
}
