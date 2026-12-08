import { useEffect, useState } from "react";
import { CopyPlus, GitBranch, GitFork, RefreshCw, X } from "lucide-react";
import type { ContentBlock, SessionSummary, SessionTreeNode } from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";

interface TreePayload {
  tree: SessionTreeNode[];
  leafId: string | null;
  relatedBranches: SessionSummary[];
}

function summarizeNode(node: SessionTreeNode): string {
  const m = node.entry.message;
  if (!m) return node.entry.type;
  if (typeof m.content === "string") return m.content.trim().slice(0, 90);
  const parts = (m.content as ContentBlock[])
    .filter((b): b is { type: "text"; text: string } => b.type === "text" && Boolean(b.text))
    .map((b) => b.text);
  if (parts.length > 0) return parts.join(" ").trim().slice(0, 90);
  const tools = (m.content as ContentBlock[])
    .filter((b): b is { type: "toolCall"; id: string; name: string; arguments: Record<string, unknown> } => b.type === "toolCall")
    .map((b) => b.name);
  if (tools.length > 0) return `[Tools: ${tools.join(", ")}]`;
  return m.role;
}

function TreeBranchNodeRow({
  node,
  depth,
  leafId,
  onFork,
  forkLabel,
  activeLeafLabel,
}: {
  node: SessionTreeNode;
  depth: number;
  leafId: string | null;
  onFork: (entryId: string, role?: "user" | "assistant") => void;
  forkLabel: string;
  activeLeafLabel: string;
}) {
  const role = node.entry.message?.role;
  const isMessage = node.entry.type === "message" && (role === "user" || role === "assistant");
  const isLeaf = node.entry.id === leafId;
  const snippet = summarizeNode(node);

  return (
    <div>
      {isMessage && (
        <div
          className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[12px] hover:bg-[var(--hover-bg)]"
          style={{
            marginLeft: Math.min(depth, 5) * 12,
            background: isLeaf ? "var(--accent-tint)" : undefined,
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] font-bold"
              style={{
                background: role === "user" ? "var(--pi-blue-tint)" : "var(--bg-surface-2)",
                color: role === "user" ? "var(--pi-blue-strong)" : "var(--text-secondary)",
              }}
            >
              {role === "user" ? "U" : "A"}
            </span>
            <span
              className="min-w-0 flex-1 truncate"
              style={{ color: isLeaf ? "var(--text-primary)" : "var(--text-secondary)" }}
            >
              {snippet || role}
            </span>
            {isLeaf && (
              <span
                className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {activeLeafLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            title={forkLabel}
            onClick={() => onFork(node.entry.id, role)}
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium opacity-0 transition-opacity hover:bg-[var(--bg-overlay)] group-hover:opacity-100"
            style={{ color: "var(--pi-blue-strong)", border: "0.5px solid var(--border-2)" }}
          >
            <GitFork className="h-3 w-3" />
            <span>{forkLabel}</span>
          </button>
        </div>
      )}

      {node.children.map((child) => (
        <TreeBranchNodeRow
          key={child.entry.id}
          node={child}
          depth={isMessage ? depth + 1 : depth}
          leafId={leafId}
          onFork={onFork}
          forkLabel={forkLabel}
          activeLeafLabel={activeLeafLabel}
        />
      ))}
    </div>
  );
}

export function BranchDrawer({
  sessionId,
  sessionFile,
  onClose,
}: {
  sessionId: string;
  sessionFile?: string;
  onClose: () => void;
}) {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const forkFromMessage = useAppStore((s) => s.forkFromMessage);
  const cloneActiveSession = useAppStore((s) => s.cloneActiveSession);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);

  const [data, setData] = useState<TreePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [forkingId, setForkingId] = useState<string | null>(null);

  async function loadTree() {
    setLoading(true);
    try {
      const res = await rpc<TreePayload>("pi.getTree", { sessionId, sessionFile });
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTree();
  }, [sessionId, sessionFile]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="macos-glass pic-drawer-right-enter flex h-full w-80 shrink-0 flex-col overflow-hidden rounded-[18px]"
      style={{
        background: "var(--bg-sidebar)",
        border: "1px solid var(--border-1)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className="hairline-b flex h-11 shrink-0 items-center justify-between px-3.5">
        <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
          <GitBranch className="h-4 w-4" style={{ color: "var(--pi-blue)" }} />
          <span>{msg.chat.branchDrawerTitle}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void loadTree()}
            className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="hairline-b p-3">
          <button
            type="button"
            disabled={forkingId !== null}
            onClick={() => {
              setForkingId("__clone__");
              void cloneActiveSession().finally(() => {
                setForkingId(null);
                onClose();
              });
            }}
            className="macos-pill-btn flex w-full items-center justify-center gap-1.5 py-2 text-[12px] font-medium disabled:opacity-50"
            style={{
              background: "var(--accent)",
              color: "var(--accent-text)",
            }}
          >
            <CopyPlus className="h-3.5 w-3.5" />
            <span>{msg.chat.cloneBranch}</span>
          </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {data && data.relatedBranches.length > 1 && (
          <div>
            <div className="mb-1.5 px-1 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
              {msg.chat.relatedBranches}
            </div>
            <div className="space-y-1">
              {data.relatedBranches.map((br) => {
                const isCurrent = br.id === sessionId;
                const title = br.name || br.firstPrompt || msg.sidebar.newSession;
                return (
                  <button
                    key={br.id}
                    type="button"
                    onClick={() => {
                      if (!isCurrent) {
                        void openOrResumeSession({
                          sessionId: br.id,
                          sessionFile: br.filePath || undefined,
                          workspaceId: br.workspaceId,
                          noProject: br.isScratchpad,
                          cwd: br.cwd,
                        });
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                    style={{
                      background: isCurrent ? "var(--pi-blue-tint)" : "var(--bg-surface-2)",
                      color: isCurrent ? "var(--pi-blue-strong)" : "var(--text-primary)",
                      border: "0.5px solid var(--border-1)",
                    }}
                  >
                    <span className="truncate font-medium">{title}</span>
                    {isCurrent && (
                      <span className="shrink-0 text-[10px] font-semibold">{msg.chat.currentLeaf}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 px-1 text-[11px] font-semibold" style={{ color: "var(--text-tertiary)" }}>
            {msg.chat.branchTreeNodes}
          </div>
          {!data || data.tree.length === 0 ? (
            <div className="px-2 py-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {msg.sidebar.noSessions}
            </div>
          ) : (
            <div className="space-y-0.5">
              {data.tree.map((root) => (
                <TreeBranchNodeRow
                  key={root.entry.id}
                  node={root}
                  depth={0}
                  leafId={data.leafId}
                  forkLabel={msg.chat.forkHere}
                  activeLeafLabel={msg.chat.currentLeaf}
                  onFork={(entryId, role) => {
                    if (forkingId) return;
                    setForkingId(entryId);
                    void forkFromMessage(entryId, {
                      position: role === "user" ? "before" : "at",
                      messageRole: role,
                    }).finally(() => {
                      setForkingId(null);
                      onClose();
                    });
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
