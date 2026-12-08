import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileDiff,
  FolderInput,
  FolderTree,
  GitBranch,
  GitFork,
  MessageSquare,
  Pencil,
  RotateCcw,
  Server,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { ChatMessage, ContentBlock, ExtensionUiRequest } from "@pic/protocol";
import { formatMsg, type TranslationDict } from "../../i18n/index.js";
import { useAppStore, type LiveToolExecution, type SidePaneTab } from "../../stores/appStore.js";
import { BotPortrait } from "../bots/BotPortrait.js";
import { BrandPiLogo } from "../common/BrandMark.js";
import { BranchDrawer } from "./BranchDrawer.js";
import { Composer } from "./Composer.js";
import { MarkdownBlock } from "./MarkdownBlock.js";
import { ProcessColumn, type ProcessStep } from "./ProcessColumn.js";

function extractText(content: string | ContentBlock[]): string {
  if (typeof content === "string") return content;
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

const EMPTY_LIVE_TOOLS: Record<string, LiveToolExecution> = {};

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const UserBubble = memo(function UserBubble({
  messageId,
  messageIndex,
  text,
  msg,
  canFork,
  forking,
  onEditResend,
  onFork,
}: {
  messageId: string;
  messageIndex: number;
  text: string;
  msg: TranslationDict;
  canFork?: boolean;
  forking?: boolean;
  onEditResend?: (text: string) => void;
  onFork?: (
    entryId: string,
    meta: {
      position: "at" | "before";
      messageRole: ChatMessage["role"];
      messageText: string;
      messageIndex: number;
    },
  ) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const isLong = text.length > 600 || text.split("\n").length > 10;

  return (
    <div className="group flex flex-col items-end">
      <div
        className="relative max-w-[85%] rounded-[20px] rounded-br-[6px] px-4 py-2.5 text-[14px] leading-relaxed"
        style={{
          background: "var(--bg-bubble)",
          border: "0.5px solid var(--border-1)",
          color: "var(--text-primary)",
        }}
      >
        <div
          className={`whitespace-pre-wrap break-words ${isLong && !expanded ? "max-h-[260px] overflow-hidden" : ""}`}
        >
          {text}
        </div>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1.5 flex items-center gap-1 text-[11px] font-medium"
            style={{ color: "var(--accent)" }}
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            <span>{expanded ? msg.chat.collapseMessage : msg.chat.expandMessage}</span>
          </button>
        )}
      </div>

      <div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
          className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-tertiary)" }}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? msg.common.copied : msg.chat.copyMessage}</span>
        </button>
        {onEditResend && (
          <button
            type="button"
            onClick={() => onEditResend(text)}
            className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-tertiary)" }}
          >
            <Pencil className="h-3 w-3" />
            <span>{msg.chat.editResend}</span>
          </button>
        )}
        {canFork && onFork && (
          <button
            type="button"
            disabled={forking}
            onClick={() =>
              onFork(messageId, {
                position: "before",
                messageRole: "user",
                messageText: text,
                messageIndex,
              })
            }
            className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)] disabled:opacity-45"
            style={{ color: "var(--text-tertiary)" }}
          >
            <GitFork className="h-3 w-3" />
            <span>{msg.chat.forkHere}</span>
          </button>
        )}
      </div>
    </div>
  );
});

const AssistantMessageView = memo(function AssistantMessageView({
  message,
  messageIndex,
  toolResultsByCallId,
  liveTools,
  isStreamingMsg,
  msg,
  canFork,
  forking,
  regenPrompt,
  onFork,
  onRegenerate,
}: {
  message: ChatMessage;
  messageIndex: number;
  toolResultsByCallId: Map<string, ChatMessage>;
  liveTools: Record<string, LiveToolExecution>;
  isStreamingMsg?: boolean;
  msg: TranslationDict;
  canFork?: boolean;
  forking?: boolean;
  regenPrompt?: string;
  onFork?: (
    entryId: string,
    meta: {
      position: "at" | "before";
      messageRole: ChatMessage["role"];
      messageText: string;
      messageIndex: number;
    },
  ) => void;
  onRegenerate?: (promptText: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const blocks: ContentBlock[] =
    typeof message.content === "string"
      ? [{ type: "text", text: message.content }]
      : message.content;

  const processSteps: ProcessStep[] = [];
  const textParts: string[] = [];

  blocks.forEach((b, idx) => {
    if (b.type === "thinking" && b.thinking.trim()) {
      processSteps.push({
        id: `think-${message.id}-${idx}`,
        kind: "thinking",
        title: msg.chat.thinking,
        status: "done",
        outputText: b.thinking,
      });
    } else if (b.type === "toolCall") {
      const live = liveTools[b.id];
      const resultMsg = toolResultsByCallId.get(b.id);
      const output =
        live?.output || (resultMsg ? extractText(resultMsg.content) : "");
      const status: ProcessStep["status"] = live
        ? live.status
        : resultMsg?.isError
          ? "error"
          : "done";
      const args = b.arguments ?? {};
      const isBotDelegate = b.name === "delegate_to_bot";
      const displayTitle =
        isBotDelegate && typeof args.bot === "string" && args.bot.trim()
          ? `Bot · ${args.bot.trim()}`
          : b.name;
      const subtitle =
        isBotDelegate && typeof args.task === "string"
          ? args.task
          : typeof args.path === "string"
            ? args.path
            : typeof args.command === "string"
              ? args.command
              : undefined;
      const oldText =
        typeof args.oldText === "string"
          ? args.oldText
          : typeof args.old_string === "string"
            ? args.old_string
            : undefined;
      const newText =
        typeof args.newText === "string"
          ? args.newText
          : typeof args.new_string === "string"
            ? args.new_string
            : undefined;

      processSteps.push({
        id: b.id,
        kind: "tool",
        title: displayTitle,
        subtitle,
        status,
        durationMs: live?.durationMs ?? resultMsg?.durationMs,
        argsText:
          Object.keys(args).length > 0 ? JSON.stringify(args, null, 2) : undefined,
        outputText: output || undefined,
        editDiff:
          b.name === "edit" && oldText !== undefined && newText !== undefined
            ? { oldText, newText }
            : undefined,
      });
    } else if (b.type === "text" && b.text) {
      textParts.push(b.text);
    }
  });

  const fullMarkdown = textParts.join("\n\n");
  const totalTok =
    message.usage?.totalTokens ??
    (message.usage ? (message.usage.input ?? 0) + (message.usage.output ?? 0) : 0);

  return (
    <div className="group space-y-2">
      {processSteps.length > 0 && (
        <ProcessColumn
          steps={processSteps}
          summaryLabel={formatMsg(msg.chat.thoughtProcess, { count: processSteps.length })}
        />
      )}
      {fullMarkdown && <MarkdownBlock content={fullMarkdown} />}
      {!isStreamingMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
            {fullMarkdown && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(fullMarkdown);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                }}
                className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-tertiary)" }}
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? msg.common.copied : msg.chat.copyMessage}</span>
              </button>
            )}
            {regenPrompt && onRegenerate && (
              <button
                type="button"
                onClick={() => onRegenerate(regenPrompt)}
                className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-tertiary)" }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{msg.chat.regenerate}</span>
              </button>
            )}
            {canFork && onFork && (
              <button
                type="button"
                disabled={forking}
                onClick={() =>
                  onFork(message.id, {
                    position: "at",
                    messageRole: "assistant",
                    messageText: fullMarkdown,
                    messageIndex,
                  })
                }
                className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 text-[10.5px] hover:bg-[var(--hover-bg)] disabled:opacity-45"
                style={{ color: "var(--text-tertiary)" }}
              >
                <GitFork className="h-3 w-3" />
                <span>{msg.chat.forkHere}</span>
              </button>
            )}
          </div>

          {(message.model || totalTok > 0) && (
            <div
              className="flex items-center gap-1.5 text-[10.5px] tabular-nums opacity-60 transition-opacity group-hover:opacity-90"
              style={{ color: "var(--text-caption)" }}
            >
              {message.model && <span className="font-mono">{message.model}</span>}
              {totalTok > 0 && <span>· {formatCompactCount(totalTok)} tok</span>}
              {message.usage?.cost?.total ? (
                <span>· ${message.usage.cost.total.toFixed(4)}</span>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

function ExtensionDialogCard({
  sessionId,
  dialog,
}: {
  sessionId: string;
  dialog: ExtensionUiRequest;
}) {
  const msg = useAppStore((s) => s.messages);
  const respond = useAppStore((s) => s.respondExtensionDialog);
  const [inputVal, setInputVal] = useState(dialog.prefill ?? "");

  return (
    <div className="mx-auto mb-3 w-full max-w-3xl px-4">
      <div
        className="pic-popover-up-enter rounded-2xl p-4"
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--accent)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
          {dialog.title || "Pi Extension Request"}
        </div>
        {dialog.message && (
          <p className="mt-1 text-[12px]" style={{ color: "var(--text-secondary)" }}>
            {dialog.message}
          </p>
        )}

        {dialog.method === "select" && dialog.options && (
          <div className="mt-3 flex flex-wrap gap-2">
            {dialog.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => void respond(sessionId, { id: dialog.id, value: opt })}
                className="pic-pressable rounded-lg px-3 py-1.5 text-[12px] font-medium hover:opacity-90"
                style={{
                  background: "var(--bg-surface-2)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              >
                {opt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void respond(sessionId, { id: dialog.id, cancelled: true })}
              className="rounded-lg px-3 py-1.5 text-[12px]"
              style={{ color: "var(--text-tertiary)" }}
            >
              {msg.chat.dialogCancel}
            </button>
          </div>
        )}

        {dialog.method === "confirm" && (
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void respond(sessionId, { id: dialog.id, confirmed: false })}
              className="pic-pressable rounded-lg px-3 py-1.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
            >
              {msg.chat.dialogCancel}
            </button>
            <button
              type="button"
              onClick={() => void respond(sessionId, { id: dialog.id, confirmed: true })}
              className="pic-pressable rounded-lg px-3.5 py-1.5 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              {msg.chat.dialogConfirm}
            </button>
          </div>
        )}

        {(dialog.method === "input" || dialog.method === "editor") && (
          <div className="mt-3 space-y-2">
            {dialog.method === "editor" ? (
              <textarea
                rows={4}
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                className="pic-input-shell w-full rounded-lg p-2.5 font-mono text-[12px]"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            ) : (
              <input
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder={dialog.placeholder}
                className="pic-input-shell w-full rounded-lg px-3 py-2 text-[13px]"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void respond(sessionId, { id: dialog.id, cancelled: true })}
                className="rounded-lg px-3 py-1.5 text-[12px]"
                style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
              >
                {msg.chat.dialogCancel}
              </button>
              <button
                type="button"
                onClick={() => void respond(sessionId, { id: dialog.id, value: inputVal })}
                className="rounded-lg px-3.5 py-1.5 text-[12px] font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.chat.dialogSubmit}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatWorkbench() {
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const bots = useAppStore((s) => s.bots);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const noProjectMode = useAppStore((s) => s.noProjectMode);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const switchingSessionId = useAppStore((s) => s.switchingSessionId);
  const sessions = useAppStore((s) => s.sessions);
  const bucket = useAppStore((s) => (s.activeSessionId ? s.openSessions[s.activeSessionId] : undefined));
  const homeLayout = useAppStore((s) => s.appSettings.homeLayout);
  const sidePaneOpen = useAppStore((s) => s.sidePaneOpen);
  const sidePaneTab = useAppStore((s) => s.sidePaneTab);

  const setSidePaneOpen = useAppStore((s) => s.setSidePaneOpen);
  const renameActiveSession = useAppStore((s) => s.renameActiveSession);
  const regenerateActiveSessionTitle = useAppStore((s) => s.regenerateActiveSessionTitle);
  const forkFromMessage = useAppStore((s) => s.forkFromMessage);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const sendPrompt = useAppStore((s) => s.sendPrompt);
  const exportSession = useAppStore((s) => s.exportSession);
  const migrateSessionCwd = useAppStore((s) => s.migrateSessionCwd);
  const setComposerPrefill = useAppStore((s) => s.setComposerPrefill);
  const openBots = useAppStore((s) => s.openBots);

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [generatingTitle, setGeneratingTitle] = useState(false);
  const [branchDrawerOpen, setBranchDrawerOpen] = useState(false);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const onOpenBranches = () => setBranchDrawerOpen(true);
    window.addEventListener("pic:open-branches", onOpenBranches);
    return () => window.removeEventListener("pic:open-branches", onOpenBranches);
  }, []);

  const currentSummary = sessions.find((s) => s.id === activeSessionId);
  const isScratchpadSession = Boolean(
    noProjectMode || currentSummary?.isScratchpad || (bucket?.sessionId && !bucket.workspaceId),
  );
  const activeWorkspace = isScratchpadSession
    ? undefined
    : workspaces.find((w) => w.id === (bucket?.workspaceId ?? activeWorkspaceId));
  const currentBot = (bucket?.state.botId || currentSummary?.botId)
    ? bots.find((b) => b.id === (bucket?.state.botId || currentSummary?.botId))
    : undefined;
  const parentBranch = currentSummary?.parentSession
    ? sessions.find((s) => s.filePath === currentSummary.parentSession)
    : undefined;

  const toolResultsByCallId = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    if (!bucket) return map;
    for (const m of bucket.messages) {
      if (m.role === "toolResult" && m.toolCallId) {
        map.set(m.toolCallId, m);
      }
    }
    return map;
  }, [bucket?.messages]);

  const visibleMessages = useMemo(() => {
    if (!bucket) return [];
    const list = bucket.messages.filter((m) => m.role !== "toolResult");
    if (bucket.streamingMessage) {
      list.push(bucket.streamingMessage);
    }
    return list;
  }, [bucket?.messages, bucket?.streamingMessage]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    stickToBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom && el.scrollHeight > el.clientHeight + 120);
  }, []);

  useEffect(() => {
    stickToBottomRef.current = true;
    setShowJumpToBottom(false);
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeSessionId]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleMessages.length, bucket?.streamingMessage?.content]);

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    setShowJumpToBottom(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  const toggleSideTab = (tab: SidePaneTab) => {
    if (sidePaneOpen && sidePaneTab === tab) {
      setSidePaneOpen(false);
    } else {
      setSidePaneOpen(true, tab);
    }
  };

  const sessionTitle =
    bucket?.state.sessionName ||
    currentSummary?.name ||
    (bucket?.messages.find((m) => m.role === "user")
      ? extractText(bucket.messages.find((m) => m.role === "user")!.content).slice(0, 48)
      : msg.sidebar.newSession);

  const isEmpty = !activeSessionId || visibleMessages.length === 0;
  const isReadOnlyMissingDir = Boolean(bucket?.state.readOnly && bucket?.state.missingCwd);
  const canForkMessages = Boolean(activeSessionId && !bucket?.state.isStreaming && !isReadOnlyMissingDir);
  const canRegenMessages = Boolean(!bucket?.state.isStreaming && !isReadOnlyMissingDir);

  const [forkingMessageId, setForkingMessageId] = useState<string | null>(null);

  const handleForkMessage = useCallback(
    (
      entryId: string,
      meta: {
        position: "at" | "before";
        messageRole: ChatMessage["role"];
        messageText: string;
        messageIndex: number;
      },
    ) => {
      if (forkingMessageId) return;
      setForkingMessageId(entryId);
      void forkFromMessage(entryId, meta).finally(() => {
        setForkingMessageId(null);
      });
    },
    [forkFromMessage, forkingMessageId],
  );

  const handleEditResend = useCallback(
    (text: string) => {
      setComposerPrefill(text);
    },
    [setComposerPrefill],
  );

  const handleRegenerate = useCallback(
    (promptText: string) => {
      void sendPrompt(promptText);
    },
    [sendPrompt],
  );

  const findPrecedingUserText = (indexInVisible: number): string | undefined => {
    for (let i = indexInVisible - 1; i >= 0; i -= 1) {
      const m = visibleMessages[i];
      if (m?.role === "user") {
        return extractText(m.content);
      }
    }
    return undefined;
  };

  return (
    <div className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
      <div className="macos-floating-panel relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* 44px Header Band */}
        <header className="hairline-b flex h-11 shrink-0 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {currentBot && (
              <button
                type="button"
                onClick={() => openBots(currentBot.id)}
                title={msg.sidebar.botSettings}
                className="flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pr-2 pl-1 hover:bg-[var(--hover-bg)]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <BotPortrait portrait={currentBot.portrait} color={currentBot.color} size={20} />
                <span className="text-[11.5px] font-medium" style={{ color: "var(--text-primary)" }}>
                  {currentBot.name}
                </span>
              </button>
            )}

            {renaming && activeSessionId ? (
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => {
                  setRenaming(false);
                  if (nameDraft.trim()) void renameActiveSession(nameDraft.trim());
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setRenaming(false);
                    if (nameDraft.trim()) void renameActiveSession(nameDraft.trim());
                  } else if (e.key === "Escape") {
                    setRenaming(false);
                  }
                }}
                className="pic-input-shell rounded-lg px-2 py-0.5 text-[13px] font-medium"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            ) : (
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  disabled={!activeSessionId}
                  onClick={() => {
                    setNameDraft(sessionTitle);
                    setRenaming(true);
                  }}
                  className="group flex min-w-0 items-center gap-1.5 text-[13px] font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span className="truncate">{activeSessionId ? sessionTitle : msg.app.name}</span>
                  {activeSessionId && (
                    <Pencil className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-60" />
                  )}
                </button>
                {activeSessionId && visibleMessages.length > 0 && !isReadOnlyMissingDir && (
                  <button
                    type="button"
                    disabled={generatingTitle}
                    title={msg.chat.autoTitle}
                    onClick={() => {
                      setGeneratingTitle(true);
                      void regenerateActiveSessionTitle().finally(() => setGeneratingTitle(false));
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-70 transition-all hover:bg-[var(--hover-bg)] hover:opacity-100 disabled:opacity-40"
                    style={{ color: "var(--pi-gold-ink)" }}
                  >
                    <Sparkles className={`h-3.5 w-3.5 ${generatingTitle ? "animate-pulse" : ""}`} />
                  </button>
                )}
              </div>
            )}

            {isReadOnlyMissingDir ? (
              <span
                className="hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex"
                style={{
                  background: "var(--pi-gold-tint)",
                  color: "var(--pi-gold-ink)",
                }}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>{msg.chat.missingDirBadge}</span>
              </span>
            ) : activeWorkspace ? (
              <span
                className="hidden items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex"
                style={{
                  background:
                    activeWorkspace.hostKind === "local" ? "var(--bg-surface-2)" : "var(--pi-blue-tint)",
                  border: "0.5px solid var(--border-1)",
                  color:
                    activeWorkspace.hostKind === "local"
                      ? "var(--text-secondary)"
                      : "var(--pi-blue-strong)",
                }}
              >
                {activeWorkspace.hostKind !== "local" && (
                  <Server className="h-3 w-3" style={{ color: "var(--pi-blue)" }} />
                )}
                <span className="max-w-[180px] truncate">{activeWorkspace.name}</span>
                {activeWorkspace.deviceLabel && (
                  <span style={{ color: "var(--text-tertiary)" }}>· {activeWorkspace.deviceLabel}</span>
                )}
              </span>
            ) : (
              <span
                className="hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex"
                style={{
                  background: "var(--bg-surface-2)",
                  border: "0.5px solid var(--border-1)",
                  color: "var(--text-tertiary)",
                }}
              >
                <MessageSquare className="h-3 w-3" />
                <span>{msg.chat.noProjectShort}</span>
              </span>
            )}

            {parentBranch && (
              <button
                type="button"
                onClick={() =>
                  void openOrResumeSession({
                    sessionId: parentBranch.id,
                    sessionFile: parentBranch.filePath,
                    workspaceId: parentBranch.workspaceId,
                    noProject: parentBranch.isScratchpad,
                    cwd: parentBranch.cwd,
                  })
                }
                className="hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] hover:opacity-85 md:inline-flex"
                style={{
                  background: "var(--accent-tint)",
                  color: "var(--accent)",
                }}
              >
                <GitFork className="h-2.5 w-2.5" />
                <span className="max-w-[120px] truncate">
                  {parentBranch.name || parentBranch.firstPrompt || msg.sidebar.newSession}
                </span>
              </button>
            )}
          </div>

          {/* Right Side Pane Pill Buttons */}
          <div className="flex shrink-0 items-center gap-1">
            {activeSessionId && (
              <>
                <button
                  type="button"
                  title={msg.chat.exportMarkdown}
                  onClick={() => void exportSession(activeSessionId, bucket?.filePath)}
                  className="macos-pill-btn flex h-7 w-7 items-center justify-center hover:bg-[var(--hover-bg)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title={msg.chat.sessionTree}
                  onClick={() => setBranchDrawerOpen((v) => !v)}
                  className="macos-pill-btn flex h-7 items-center gap-1.5 px-2.5 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                  style={{
                    background: branchDrawerOpen ? "var(--accent-tint)" : undefined,
                    color: branchDrawerOpen ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{msg.chat.sessionTree}</span>
                </button>
              </>
            )}
            {(
              [
                { id: "git", icon: FileDiff, label: msg.sidepane.git },
                { id: "files", icon: FolderTree, label: msg.sidepane.files },
                { id: "context", icon: Activity, label: msg.sidepane.context },
                { id: "terminal", icon: Terminal, label: msg.sidepane.terminal },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const active = sidePaneOpen && sidePaneTab === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  title={btn.label}
                  onClick={() => toggleSideTab(btn.id)}
                  className="macos-pill-btn flex h-7 items-center gap-1.5 px-2.5 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                  style={{
                    background: active ? "var(--pi-blue-tint)" : undefined,
                    color: active ? "var(--pi-blue-strong)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{btn.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Content */}
        {switchingSessionId && !bucket ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="flex items-center gap-2 text-[13px]" style={{ color: "var(--text-secondary)" }}>
              <span className="pic-dot" />
              <span className="pic-dot" />
              <span className="pic-dot" />
              <span className="ml-1">{msg.common.loading}</span>
            </div>
          </div>
        ) : isEmpty ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
            <div className="w-full max-w-3xl">
              <div className={`mb-7 ${homeLayout === "classic" ? "text-center" : "px-4"}`}>
                <div className={`mb-3.5 inline-flex items-center gap-3 ${homeLayout === "classic" ? "justify-center" : ""}`}>
                  <BrandPiLogo size={homeLayout === "classic" ? 64 : 38} badge />
                  {homeLayout === "studio" && (
                    <h1 className="text-[21px] font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
                      {msg.chat.homeGreetingStudio}
                    </h1>
                  )}
                </div>
                {homeLayout === "classic" && (
                  <h1
                    className="text-[36px] font-normal tracking-tight"
                    style={{ fontFamily: "var(--font-prose)", color: "var(--text-primary)" }}
                  >
                    {msg.chat.homeGreetingClassic}
                  </h1>
                )}
                <p className="mt-1.5 text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  {activeWorkspace
                    ? formatMsg(msg.chat.selectWorkspacePrompt, { name: activeWorkspace.name })
                    : noProjectMode
                      ? msg.chat.noProjectOption
                      : msg.chat.homeSub}
                </p>
              </div>

              <Composer heroMode />

              <div className="mx-auto mt-3.5 flex max-w-3xl flex-wrap justify-center gap-2 px-4 sm:justify-start">
                {[
                  { text: msg.chat.quickStarts.review, dot: "var(--pi-coral)" },
                  { text: msg.chat.quickStarts.tests, dot: "var(--pi-blue)" },
                  { text: msg.chat.quickStarts.explain, dot: "var(--pi-gold)" },
                ].map((item) => (
                  <button
                    key={item.text}
                    type="button"
                    onClick={() => void sendPrompt(item.text)}
                    className="macos-pill-btn flex items-center gap-2 px-3.5 py-1.5 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                    style={{
                      background: "var(--bg-surface-1)",
                      border: "1px solid var(--border-1)",
                      boxShadow: "0 1px 2px rgba(0, 0, 0, 0.03)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.dot }} />
                    <span>{item.text}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="pic-scroll-stable flex-1 overflow-y-auto px-4 pt-6 pb-10"
            >
              <div className="mx-auto flex max-w-3xl flex-col gap-6">
                {visibleMessages.map((m, idx) => {
                  const isStreamingMsg = Boolean(bucket?.streamingMessage && m.id === bucket.streamingMessage.id);
                  if (m.role === "user") {
                    const text = extractText(m.content);
                    return (
                      <UserBubble
                        key={m.id}
                        messageId={m.id}
                        messageIndex={idx}
                        text={text}
                        msg={msg}
                        canFork={canForkMessages}
                        forking={forkingMessageId === m.id}
                        onEditResend={handleEditResend}
                        onFork={handleForkMessage}
                      />
                    );
                  }
                  if (m.role === "compactionSummary") {
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl px-4 py-2.5 text-[12px]"
                        style={{
                          background: "var(--bg-surface-2)",
                          border: "0.5px solid var(--border-1)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <strong className="mr-1.5">{msg.chat.compactedContext}</strong>
                        {m.summary || extractText(m.content)}
                      </div>
                    );
                  }
                  const prevUserText = canRegenMessages ? findPrecedingUserText(idx) : undefined;
                  return (
                    <AssistantMessageView
                      key={m.id}
                      message={m}
                      messageIndex={idx}
                      toolResultsByCallId={toolResultsByCallId}
                      liveTools={isStreamingMsg ? (bucket?.tools ?? EMPTY_LIVE_TOOLS) : EMPTY_LIVE_TOOLS}
                      isStreamingMsg={isStreamingMsg}
                      msg={msg}
                      canFork={canForkMessages}
                      forking={forkingMessageId === m.id}
                      regenPrompt={prevUserText}
                      onRegenerate={handleRegenerate}
                      onFork={handleForkMessage}
                    />
                  );
                })}

                {bucket?.state.isStreaming && (
                  <div className="flex items-center gap-2.5 py-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                    <div className="flex items-center gap-1">
                      <span className="pic-dot" />
                      <span className="pic-dot" />
                      <span className="pic-dot" />
                    </div>
                    <span>{msg.chat.runningTools}</span>
                  </div>
                )}
              </div>
            </div>

            {showJumpToBottom && (
              <div className="pointer-events-none flex justify-center pb-1">
                <button
                  type="button"
                  onClick={jumpToBottom}
                  className="macos-glass macos-pill-btn pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-[11.5px] font-medium"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ArrowDown className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  <span>{msg.chat.scrollToBottom}</span>
                </button>
              </div>
            )}

            {isReadOnlyMissingDir && bucket?.filePath && (
              <div className="mx-auto mb-2 w-full max-w-3xl px-4">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-[12px]"
                  style={{
                    background: "var(--pi-gold-tint)",
                    border: "1px solid var(--pi-gold)",
                    color: "var(--text-primary)",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--pi-gold-ink)" }}>
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {formatMsg(msg.chat.readOnlyBannerTitle, {
                          path: bucket.state.missingCwd || "",
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      {msg.chat.readOnlyBannerDesc}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void migrateSessionCwd({
                          sessionId: bucket.sessionId,
                          sessionFile: bucket.filePath!,
                          workspaceId: activeWorkspaceId ?? undefined,
                          noProject: !activeWorkspaceId,
                        })
                      }
                      className="macos-pill-btn flex items-center gap-1 px-3 py-1.5 text-[11.5px] font-medium"
                      style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                    >
                      <FolderInput className="h-3.5 w-3.5" />
                      <span>{msg.chat.migrateToScratch}</span>
                    </button>
                    {window.picDesktop?.pickDirectory && (
                      <button
                        type="button"
                        onClick={async () => {
                          const picked = await window.picDesktop?.pickDirectory();
                          if (picked) {
                            await migrateSessionCwd({
                              sessionId: bucket.sessionId,
                              sessionFile: bucket.filePath!,
                              targetCwd: picked,
                            });
                          }
                        }}
                        className="macos-pill-btn px-3 py-1.5 text-[11.5px] font-medium hover:bg-[var(--bg-overlay)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                      >
                        {msg.chat.chooseNewFolder}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {bucket?.pendingDialogs.map((dialog) => (
              <ExtensionDialogCard
                key={dialog.id}
                sessionId={bucket.sessionId}
                dialog={dialog}
              />
            ))}

            <Composer />
          </>
        )}
      </div>

      {branchDrawerOpen && activeSessionId && (
        <BranchDrawer
          sessionId={activeSessionId}
          sessionFile={bucket?.filePath}
          onClose={() => setBranchDrawerOpen(false)}
        />
      )}
    </div>
  );
}
