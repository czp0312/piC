import { useEffect, useRef, useState } from "react";
import {
  FileCode2,
  Folder,
  GitBranch,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";
import type { DirectoryEntry } from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";

interface GitStatusSummary {
  isRepo: boolean;
  branch: string;
  changes: Array<{ status: string; path: string }>;
  diff: string;
}

export function SidePane() {
  const open = useAppStore((s) => s.sidePaneOpen);
  const tab = useAppStore((s) => s.sidePaneTab);
  const setOpen = useAppStore((s) => s.setSidePaneOpen);
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const activeBucket = useAppStore((s) =>
    s.activeSessionId ? s.openSessions[s.activeSessionId] : undefined,
  );
  const compactActiveSession = useAppStore((s) => s.compactActiveSession);
  const rpc = useAppStore((s) => s.rpc);
  const client = useAppStore((s) => s.client);

  const ws = workspaces.find((w) => w.id === activeWorkspaceId);

  const [gitInfo, setGitInfo] = useState<GitStatusSummary | null>(null);
  const [files, setFiles] = useState<DirectoryEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<{ path: string; content: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Interactive Terminal state
  const [terminalId, setTerminalId] = useState<string | null>(null);
  const [termOutput, setTermOutput] = useState<string>("");
  const [termInput, setTermInput] = useState<string>("");
  const termPreRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (!open || !ws) return;
    if (tab === "git") void loadGit();
    if (tab === "files") void loadFiles();
  }, [open, tab, ws?.id]);

  useEffect(() => {
    if (!client) return;
    const u1 = client.onTopic("terminal.data", (evt) => {
      const payload = evt.payload as { terminalId: string; data: string };
      if (payload.terminalId === terminalId) {
        setTermOutput((prev) => (prev + payload.data).slice(-50_000));
      }
    });
    const u2 = client.onTopic("terminal.exit", (evt) => {
      const payload = evt.payload as { terminalId: string; code: number | null };
      if (payload.terminalId === terminalId) {
        setTermOutput((prev) => `${prev}\n[process exited with code ${payload.code}]\n`);
        setTerminalId(null);
      }
    });
    return () => {
      u1();
      u2();
    };
  }, [client, terminalId]);

  useEffect(() => {
    if (termPreRef.current) {
      termPreRef.current.scrollTop = termPreRef.current.scrollHeight;
    }
  }, [termOutput]);

  if (!open) return null;

  async function loadGit() {
    if (!ws) return;
    setLoading(true);
    try {
      const res = await rpc<GitStatusSummary>("workspace.gitStatus", { workspaceId: ws.id });
      setGitInfo(res);
    } catch {
      setGitInfo(null);
    } finally {
      setLoading(false);
    }
  }

  async function loadFiles(subPath?: string) {
    if (!ws) return;
    setLoading(true);
    try {
      const list = await rpc<DirectoryEntry[]>("workspace.listFiles", {
        workspaceId: ws.id,
        subPath,
      });
      setFiles(list);
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }

  async function openFile(filePath: string) {
    if (!ws) return;
    const res = await rpc<{ path: string; content: string }>("workspace.readFile", {
      workspaceId: ws.id,
      filePath,
    });
    setSelectedFile(res);
  }

  async function startTerminal() {
    if (!ws) return;
    setTermOutput("");
    const info = await rpc<{ id: string; title: string }>("terminal.create", {
      workspaceId: ws.id,
    });
    setTerminalId(info.id);
  }

  async function sendTerminalLine() {
    if (!terminalId || !termInput) return;
    await rpc("terminal.write", { terminalId, data: termInput + "\n" });
    setTermInput("");
  }

  return (
    <aside
      className="macos-floating-panel flex h-full w-[380px] shrink-0 flex-col overflow-hidden"
    >
      {/* Header Tabs */}
      <div className="hairline-b flex h-11 shrink-0 items-center justify-between px-3">
        <div
          className="flex items-center gap-0.5 rounded-full p-0.5"
          style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
        >
          {(
            [
              { id: "git", label: msg.sidepane.git },
              { id: "files", label: msg.sidepane.files },
              { id: "context", label: msg.sidepane.context },
              { id: "terminal", label: msg.sidepane.terminal },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setOpen(true, item.id)}
              className="rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-all"
              style={{
                background: tab === item.id ? "var(--bg-surface-1)" : "transparent",
                color: tab === item.id ? "var(--text-primary)" : "var(--text-secondary)",
                boxShadow: tab === item.id ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full p-1.5 transition-colors hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 text-[12px]">
        {!ws && tab !== "context" ? (
          <div className="p-4 text-center" style={{ color: "var(--text-tertiary)" }}>
            {msg.sidepane.noWorkspace}
          </div>
        ) : tab === "git" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-medium">
                <GitBranch className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span>{gitInfo?.branch || "—"}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadGit()}
                className="rounded p-1 hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>

            {!gitInfo?.isRepo ? (
              <div style={{ color: "var(--text-tertiary)" }}>{msg.sidepane.noGitRepo}</div>
            ) : gitInfo.changes.length === 0 ? (
              <div style={{ color: "var(--text-tertiary)" }}>{msg.sidepane.cleanTree}</div>
            ) : (
              <>
                <div
                  className="rounded-xl p-2"
                  style={{ background: "var(--bg-surface-1)", border: "1px solid var(--border-1)" }}
                >
                  {gitInfo.changes.map((c) => (
                    <div
                      key={`${c.status}:${c.path}`}
                      className="flex items-center justify-between gap-2 py-1 font-mono text-[11px]"
                    >
                      <span className="truncate">{c.path}</span>
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px]"
                        style={{ background: "var(--accent-tint)", color: "var(--accent)" }}
                      >
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
                {gitInfo.diff && (
                  <pre
                    className="max-h-[420px] overflow-auto rounded-xl p-2.5 font-mono text-[11px] whitespace-pre"
                    style={{
                      background: "var(--bg-code)",
                      border: "1px solid var(--border-1)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {gitInfo.diff}
                  </pre>
                )}
              </>
            )}
          </div>
        ) : tab === "files" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="truncate font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {ws?.path}
              </span>
              <button
                type="button"
                onClick={() => void loadFiles()}
                className="rounded p-1 hover:bg-[var(--hover-bg)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
            <div
              className="max-h-60 overflow-y-auto rounded-xl p-1.5"
              style={{ background: "var(--bg-surface-1)", border: "1px solid var(--border-1)" }}
            >
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => (f.isDirectory ? void loadFiles(f.path) : void openFile(f.path))}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-[var(--hover-bg)]"
                >
                  {f.isDirectory ? (
                    <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  ) : (
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                  )}
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
            {selectedFile && (
              <div
                className="overflow-hidden rounded-xl"
                style={{ background: "var(--bg-code)", border: "1px solid var(--border-1)" }}
              >
                <div
                  className="flex items-center justify-between px-2.5 py-1.5 font-mono text-[11px]"
                  style={{ borderBottom: "0.5px solid var(--border-1)", color: "var(--text-secondary)" }}
                >
                  <span className="truncate">{selectedFile.path}</span>
                  <button type="button" onClick={() => setSelectedFile(null)}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <pre className="max-h-80 overflow-auto p-2.5 font-mono text-[11px]">
                  {selectedFile.content}
                </pre>
              </div>
            )}
          </div>
        ) : tab === "context" ? (
          <div className="space-y-3">
            <div
              className="rounded-xl p-3"
              style={{ background: "var(--bg-surface-1)", border: "1px solid var(--border-1)" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">{msg.sidepane.sessionTokens}</span>
                <span className="font-mono tabular-nums" style={{ color: "var(--accent)" }}>
                  {(activeBucket?.stats?.tokens?.total ?? 0).toLocaleString()}
                </span>
              </div>
              {activeBucket?.stats?.contextUsage && (
                <div className="mt-2">
                  <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--bg-surface-3)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, activeBucket.stats.contextUsage.percent ?? 0)}%`,
                        background: "var(--accent)",
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    <span>{(activeBucket.stats.contextUsage.tokens ?? 0).toLocaleString()}</span>
                    <span>{(activeBucket.stats.contextUsage.contextWindow ?? 0).toLocaleString()}</span>
                  </div>
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg p-2" style={{ background: "var(--bg-surface-2)" }}>
                  <div style={{ color: "var(--text-tertiary)" }}>{msg.sidepane.cost}</div>
                  <div className="mt-0.5 font-mono font-semibold">
                    ${(activeBucket?.stats?.cost ?? 0).toFixed(4)}
                  </div>
                </div>
                <div className="rounded-lg p-2" style={{ background: "var(--bg-surface-2)" }}>
                  <div style={{ color: "var(--text-tertiary)" }}>{msg.sidepane.toolsCount}</div>
                  <div className="mt-0.5 font-mono font-semibold">
                    {activeBucket?.stats?.toolCalls ?? 0}
                  </div>
                </div>
              </div>
              {activeBucket && (
                <button
                  type="button"
                  onClick={() => void compactActiveSession()}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium"
                  style={{
                    background: "var(--bg-surface-2)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>{msg.sidepane.compactNow}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium">
                <TerminalIcon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span>{ws?.deviceLabel || ws?.name || "Shell"}</span>
              </span>
              {terminalId ? (
                <button
                  type="button"
                  onClick={() => {
                    void rpc("terminal.kill", { terminalId });
                    setTerminalId(null);
                  }}
                  className="rounded px-2 py-1 text-[11px]"
                  style={{ background: "var(--bg-surface-2)", color: "var(--status-error)" }}
                >
                  {msg.sidepane.killTerminal}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startTerminal()}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  <Plus className="h-3 w-3" />
                  <span>{msg.sidepane.newTerminal}</span>
                </button>
              )}
            </div>

            {!terminalId && !termOutput ? (
              <div
                className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl p-4 text-center"
                style={{ background: "var(--bg-surface-1)", border: "1px solid var(--border-1)" }}
              >
                <p style={{ color: "var(--text-secondary)" }}>{msg.sidepane.terminalEmpty}</p>
                <button
                  type="button"
                  onClick={() => void startTerminal()}
                  className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium"
                  style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{msg.sidepane.newTerminal}</span>
                </button>
              </div>
            ) : (
              <>
                <pre
                  ref={termPreRef}
                  className="min-h-0 flex-1 overflow-auto rounded-xl p-2.5 font-mono text-[11px] whitespace-pre-wrap"
                  style={{
                    background: "#121212",
                    color: "#eaeaea",
                    border: "1px solid var(--border-1)",
                  }}
                >
                  {termOutput || "..."}
                </pre>
                {terminalId && (
                  <div className="flex gap-1.5">
                    <input
                      value={termInput}
                      onChange={(e) => setTermInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void sendTerminalLine();
                      }}
                      placeholder={msg.sidepane.terminalPlaceholder}
                      className="min-w-0 flex-1 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void sendTerminalLine()}
                      className="macos-pill-btn px-3 py-1.5 font-medium"
                      style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                    >
                      {msg.sidepane.run}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
