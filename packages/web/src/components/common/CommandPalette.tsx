import { useMemo, useState } from "react";
import { Folder, MessageSquare, Search, Settings, Sparkles } from "lucide-react";
import { useAppStore, type SettingsSectionId } from "../../stores/appStore.js";

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const msg = useAppStore((s) => s.messages);
  const sessions = useAppStore((s) => s.sessions);
  const workspaces = useAppStore((s) => s.workspaces);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const createNewSession = useAppStore((s) => s.createNewSessionInWorkspace);
  const openSettings = useAppStore((s) => s.openSettings);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const closeSettings = useAppStore((s) => s.closeSettings);

  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{
      id: string;
      group: string;
      label: string;
      detail?: string;
      kind: "action" | "workspace" | "session" | "setting";
      run: () => void;
    }> = [
      {
        id: "act-new",
        group: msg.palette.actions,
        label: msg.sidebar.newSession,
        kind: "action",
        run: () => void createNewSession(),
      },
    ];

    for (const key of Object.keys(msg.settings.sections) as SettingsSectionId[]) {
      list.push({
        id: `set-${key}`,
        group: msg.palette.settings,
        label: msg.settings.sections[key],
        kind: "setting",
        run: () => openSettings(key),
      });
    }

    for (const w of workspaces) {
      list.push({
        id: `ws-${w.id}`,
        group: msg.palette.workspaces,
        label: w.name,
        detail: w.deviceLabel ? `${w.deviceLabel} · ${w.path}` : w.path,
        kind: "workspace",
        run: () => {
          selectWorkspace(w.id);
          closeSettings();
        },
      });
    }

    for (const s of sessions.slice(0, 30)) {
      list.push({
        id: `sess-${s.id}`,
        group: msg.palette.sessions,
        label: s.name || s.firstPrompt || s.id,
        detail: s.cwd,
        kind: "session",
        run: () =>
          void openOrResumeSession({
            sessionId: s.id,
            sessionFile: s.filePath || undefined,
            cwd: s.cwd,
          }),
      });
    }

    if (!q) return list.slice(0, 20);
    return list.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        (i.detail || "").toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q),
    );
  }, [query, msg, workspaces, sessions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      style={{ background: "var(--scrim)" }}
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl"
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-2)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3"
          style={{ borderBottom: "0.5px solid var(--border-1)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--text-tertiary)" }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter" && items[0]) {
                items[0].run();
                setOpen(false);
              }
            }}
            placeholder={msg.palette.placeholder}
            className="w-full bg-transparent text-[15px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="p-6 text-center text-[13px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.palette.noResults}
            </div>
          ) : (
            items.map((item) => {
              const Icon =
                item.kind === "workspace"
                  ? Folder
                  : item.kind === "session"
                    ? MessageSquare
                    : item.kind === "setting"
                      ? Settings
                      : Sparkles;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover-bg)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
                    <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                      {item.label}
                    </span>
                    {item.detail && (
                      <span className="truncate text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {item.detail}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[11px]" style={{ color: "var(--text-caption)" }}>
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
