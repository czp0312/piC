import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, Folder, MessageSquare, Search, Trash2 } from "lucide-react";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";

type FilterKind = "all" | "chats" | "projects";

export function ArchivedSection() {
  const msg = useAppStore((s) => s.messages);
  const sessions = useAppStore((s) => s.sessions);
  const workspaces = useAppStore((s) => s.workspaces);
  const archiveSession = useAppStore((s) => s.archiveSession);
  const archiveWorkspace = useAppStore((s) => s.archiveWorkspace);
  const deleteSession = useAppStore((s) => s.deleteSession);
  const restoreArchivedBulk = useAppStore((s) => s.restoreArchivedBulk);
  const pushToast = useAppStore((s) => s.pushToast);

  const [filter, setFilter] = useState<FilterKind>("all");
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const archivedWorkspaces = useMemo(
    () => workspaces.filter((w) => w.archived),
    [workspaces],
  );
  const archivedSessions = useMemo(
    () => sessions.filter((s) => s.archived),
    [sessions],
  );

  const filteredWorkspaces = useMemo(() => {
    if (filter === "chats") return [];
    const q = query.trim().toLowerCase();
    if (!q) return archivedWorkspaces;
    return archivedWorkspaces.filter(
      (w) => w.name.toLowerCase().includes(q) || w.path.toLowerCase().includes(q),
    );
  }, [archivedWorkspaces, filter, query]);

  const filteredSessions = useMemo(() => {
    if (filter === "projects") return [];
    const q = query.trim().toLowerCase();
    if (!q) return archivedSessions;
    return archivedSessions.filter(
      (s) =>
        (s.name || "").toLowerCase().includes(q) ||
        (s.firstPrompt || "").toLowerCase().includes(q) ||
        (s.cwd || "").toLowerCase().includes(q),
    );
  }, [archivedSessions, filter, query]);

  const totalArchived = archivedWorkspaces.length + archivedSessions.length;

  async function handleRestoreAll() {
    if (totalArchived === 0) return;
    setBusy(true);
    try {
      await restoreArchivedBulk(
        archivedSessions.map((s) => s.id),
        archivedWorkspaces.map((w) => w.id),
      );
      pushToast(msg.settings.archived.restoredToast, "info");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.archived.title}
        description={msg.settings.archived.desc}
        actions={
          totalArchived > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRestoreAll()}
              className="macos-pill-btn flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--hover-bg)] disabled:opacity-50"
              style={{ border: "1px solid var(--border-2)", color: "var(--pi-blue-strong)" }}
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              <span>{msg.settings.archived.restoreAll}</span>
            </button>
          )
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div
            className="pic-input-shell flex min-w-[220px] flex-1 items-center gap-2 rounded-xl px-3 py-1.5"
            style={{ background: "var(--bg-input)", border: "1px solid var(--border-2)" }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={msg.settings.archived.searchPlaceholder}
              className="w-full bg-transparent text-[13px] outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <SegmentedControl<FilterKind>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: `${msg.settings.archived.filterAll} (${totalArchived})` },
              {
                value: "chats",
                label: `${msg.settings.archived.filterChats} (${archivedSessions.length})`,
              },
              {
                value: "projects",
                label: `${msg.settings.archived.filterProjects} (${archivedWorkspaces.length})`,
              },
            ]}
          />
        </div>

        {filteredWorkspaces.length === 0 && filteredSessions.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-2xl py-10 text-center"
            style={{ background: "var(--bg-surface-2)", border: "1px dashed var(--border-2)" }}
          >
            <Archive className="mb-2 h-6 w-6 opacity-45" style={{ color: "var(--text-tertiary)" }} />
            <p className="text-[12.5px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.settings.archived.empty}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredWorkspaces.map((ws) => (
              <div
                key={`ws-${ws.id}`}
                className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Folder className="h-4 w-4 shrink-0" style={{ color: "var(--pi-gold-ink)" }} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                        {ws.name}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px]"
                        style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                      >
                        {msg.settings.archived.projectTag}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      {ws.path}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void archiveWorkspace(ws.id, false).then(() => {
                      pushToast(msg.settings.archived.restoredToast, "info");
                    });
                  }}
                  className="macos-pill-btn flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium hover:bg-[var(--bg-overlay)]"
                  style={{ color: "var(--pi-blue-strong)", border: "1px solid var(--border-2)" }}
                >
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  <span>{msg.sidebar.unarchive}</span>
                </button>
              </div>
            ))}

            {filteredSessions.map((sess) => {
              const title = sess.name || sess.firstPrompt || msg.sidebar.newSession;
              const confirming = confirmDeleteId === sess.id;
              return (
                <div
                  key={`sess-${sess.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[12px]"
                  style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MessageSquare className="h-4 w-4 shrink-0" style={{ color: "var(--pi-blue)" }} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                          {title}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px]"
                          style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
                        >
                          {msg.settings.archived.chatTag}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {sess.cwd || msg.sidebar.scratchpad} ·{" "}
                        {new Date(sess.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void archiveSession(sess.id, false).then(() => {
                          pushToast(msg.settings.archived.restoredToast, "info");
                        });
                      }}
                      className="macos-pill-btn flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium hover:bg-[var(--bg-overlay)]"
                      style={{ color: "var(--pi-blue-strong)", border: "1px solid var(--border-2)" }}
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      <span>{msg.sidebar.unarchive}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!confirming) {
                          setConfirmDeleteId(sess.id);
                          return;
                        }
                        setConfirmDeleteId(null);
                        void deleteSession(sess.id, sess.filePath).then(() => {
                          pushToast(msg.settings.archived.deletedToast, "info");
                        });
                      }}
                      onBlur={() => {
                        if (confirming) setConfirmDeleteId(null);
                      }}
                      className="macos-pill-btn flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium hover:opacity-90"
                      style={{
                        background: confirming ? "var(--status-error)" : "transparent",
                        color: confirming ? "#fff" : "var(--status-error)",
                        border: `1px solid ${confirming ? "var(--status-error)" : "var(--border-2)"}`,
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirming
                          ? msg.sidebar.confirmDeleteSession
                          : msg.settings.archived.confirmDelete}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
