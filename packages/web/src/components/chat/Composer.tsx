import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Compass,
  Cpu,
  FileText,
  Folder,
  FolderPlus,
  MessageSquare,
  Paperclip,
  Server,
  Shield,
  Slash,
  Sparkles,
  Square,
  Target,
  X,
} from "lucide-react";
import {
  getSupportedThinkingLevels,
  type ImageContent,
  type PermissionMode,
  type PiModel,
  type ThinkingLevel,
  type WorkflowMode,
} from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";
import { TwoColumnModelPanel } from "../common/ModelSelector.js";
import { ContextMeter } from "./ContextMeter.js";

interface AttachedFileDraft {
  id: string;
  name: string;
  size: number;
  content?: string;
  binary?: boolean;
}

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".json",
  ".jsonl",
  ".yaml",
  ".yml",
  ".toml",
  ".xml",
  ".html",
  ".css",
  ".scss",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".c",
  ".cc",
  ".cpp",
  ".h",
  ".hpp",
  ".cs",
  ".rb",
  ".php",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".sql",
  ".csv",
  ".tsv",
  ".env",
  ".gitignore",
  ".log",
  ".ini",
  ".cfg",
  ".conf",
  ".svg",
]);

function isLikelyTextFile(file: File): boolean {
  if (file.type.startsWith("text/") || file.type === "application/json" || file.type === "application/xml") {
    return true;
  }
  const dot = file.name.lastIndexOf(".");
  if (dot >= 0) {
    return TEXT_EXTENSIONS.has(file.name.slice(dot).toLowerCase());
  }
  return false;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type PopoverKind = "model" | "thinking" | "project" | "permission" | "workflow" | null;

export function Composer({ heroMode = false }: { heroMode?: boolean }) {
  const msg = useAppStore((s) => s.messages);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const noProjectMode = useAppStore((s) => s.noProjectMode);
  const sessions = useAppStore((s) => s.sessions);
  const availableModels = useAppStore((s) => s.availableModels);
  const piSettings = useAppStore((s) => s.piSettings);
  const appSettings = useAppStore((s) => s.appSettings);
  const bucket = useAppStore((s) => (s.activeSessionId ? s.openSessions[s.activeSessionId] : undefined));
  const prefill = useAppStore((s) => s.composerPrefill);
  const setPrefill = useAppStore((s) => s.setComposerPrefill);

  const sendPrompt = useAppStore((s) => s.sendPrompt);
  const abortActiveRun = useAppStore((s) => s.abortActiveRun);
  const clearActiveQueue = useAppStore((s) => s.clearActiveQueue);
  const setSessionModel = useAppStore((s) => s.setSessionModel);
  const setSessionThinkingLevel = useAppStore((s) => s.setSessionThinkingLevel);
  const setSessionMode = useAppStore((s) => s.setSessionMode);
  const compactActiveSession = useAppStore((s) => s.compactActiveSession);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const openOrResumeSession = useAppStore((s) => s.openOrResumeSession);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const updatePiSettings = useAppStore((s) => s.updatePiSettings);

  const [text, setText] = useState("");
  const [images, setImages] = useState<ImageContent[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFileDraft[]>([]);
  const [focused, setFocused] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [openPopover, setOpenPopover] = useState<PopoverKind>(null);
  const [streamBehavior, setStreamBehavior] = useState<"steer" | "followUp">("steer");

  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openPopover) return;
    const onMouseDown = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPopover(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openPopover]);

  useEffect(() => {
    if (prefill) {
      setText(prefill);
      setPrefill("");
      textareaRef.current?.focus();
    }
  }, [prefill, setPrefill]);

  const isStreaming = Boolean(bucket?.state.isStreaming);
  const models: PiModel[] =
    bucket?.models && bucket.models.length > 0 ? bucket.models : availableModels;

  const currentModel: PiModel | null | undefined = useMemo(() => {
    if (bucket?.state.model) return bucket.state.model;
    if (piSettings.defaultProvider && piSettings.defaultModel) {
      return (
        models.find(
          (m) =>
            m.provider === piSettings.defaultProvider && m.id === piSettings.defaultModel,
        ) ?? null
      );
    }
    return models[0] ?? null;
  }, [bucket?.state.model, models, piSettings.defaultProvider, piSettings.defaultModel]);

  const supportedThinkingLevels: ThinkingLevel[] = useMemo(() => {
    if (bucket?.availableThinkingLevels && bucket.availableThinkingLevels.length > 0) {
      return bucket.availableThinkingLevels;
    }
    return getSupportedThinkingLevels(currentModel);
  }, [bucket?.availableThinkingLevels, currentModel]);

  const rawThinking = bucket?.state.thinkingLevel ?? piSettings.defaultThinkingLevel ?? "medium";
  const currentThinking: ThinkingLevel = supportedThinkingLevels.includes(rawThinking)
    ? rawThinking
    : supportedThinkingLevels[supportedThinkingLevels.length - 1] ?? "off";

  const permissionMode: PermissionMode =
    bucket?.state.permissionMode ?? appSettings.defaultPermissionMode ?? "auto";
  const workflowMode: WorkflowMode =
    bucket?.state.workflowMode ?? appSettings.defaultWorkflowMode ?? "default";

  const commands = bucket?.commands ?? [];
  const activeProjects = useMemo(() => workspaces.filter((w) => !w.archived), [workspaces]);
  const currentWorkspace = useMemo(() => {
    if (noProjectMode) return undefined;
    if (bucket?.sessionId) {
      const s = sessions.find((item) => item.id === bucket.sessionId);
      if (s?.isScratchpad) return undefined;
      if (bucket.workspaceId) {
        return activeProjects.find((w) => w.id === bucket.workspaceId);
      }
      return undefined;
    }
    return activeProjects.find((w) => w.id === activeWorkspaceId);
  }, [noProjectMode, bucket?.sessionId, bucket?.workspaceId, sessions, activeProjects, activeWorkspaceId]);

  const slashSuggestions = useMemo(() => {
    if (!text.startsWith("/")) return [];
    const needle = text.slice(1).toLowerCase();
    return commands.filter((c) => c.name.toLowerCase().includes(needle)).slice(0, 8);
  }, [commands, text]);

  const hasDraft = Boolean(text.trim() || images.length > 0 || attachedFiles.length > 0);
  const queueCount =
    (bucket?.queues.steering.length ?? 0) + (bucket?.queues.followUp.length ?? 0);

  async function processIncomingFiles(files: File[]) {
    for (const file of files) {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          const result = String(reader.result || "");
          const comma = result.indexOf(",");
          if (comma >= 0) {
            setImages((prev) => [
              ...prev,
              {
                type: "image",
                data: result.slice(comma + 1),
                mimeType: file.type || "image/png",
              },
            ]);
          }
        });
        reader.readAsDataURL(file);
        continue;
      }

      const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      if (isLikelyTextFile(file) && file.size <= 256 * 1024) {
        const content = await file.text().catch(() => undefined);
        setAttachedFiles((prev) => [
          ...prev,
          { id, name: file.name, size: file.size, content, binary: content === undefined },
        ]);
      } else {
        setAttachedFiles((prev) => [
          ...prev,
          { id, name: file.name, size: file.size, binary: true },
        ]);
      }
    }
  }

  async function handleSend(behavior?: "steer" | "followUp") {
    if (!hasDraft) return;
    const rawText = text.trim();
    const imgs = images;
    const files = attachedFiles;

    let finalPrompt = rawText;
    if (files.length > 0) {
      const blocks = files.map((f) =>
        f.content !== undefined
          ? `<attached_file name="${f.name}" size="${formatBytes(f.size)}">\n${f.content}\n</attached_file>`
          : `[Attached binary file: ${f.name} (${formatBytes(f.size)})]`,
      );
      finalPrompt = [...blocks, ...(rawText ? [rawText] : [])].join("\n\n");
    }

    setText("");
    setImages([]);
    setAttachedFiles([]);

    await sendPrompt(finalPrompt, {
      images: imgs.length > 0 ? imgs : undefined,
      behavior: isStreaming ? behavior ?? streamBehavior : undefined,
    });
  }

  function handleStop() {
    void (async () => {
      const restored = await clearActiveQueue();
      await abortActiveRun();
      if (restored.length > 0 && !text) {
        setText(restored.join("\n"));
      }
    })();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (hasDraft) {
        void handleSend();
      }
    } else if (e.key === "Escape" && isStreaming) {
      e.preventDefault();
      handleStop();
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      void processIncomingFiles(files);
    }
    e.target.value = "";
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(e.clipboardData?.files ?? []);
    if (items.length > 0) {
      e.preventDefault();
      void processIncomingFiles(items);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length > 0) {
      void processIncomingFiles(files);
    }
  }

  async function handleSwitchProject(workspaceId: string | null) {
    setOpenPopover(null);
    if (workspaceId === null) {
      selectWorkspace(null);
      if (bucket && (bucket.messages.length > 0 || bucket.workspaceId)) {
        await openOrResumeSession({ noProject: true });
      }
      return;
    }
    selectWorkspace(workspaceId);
    const targetWs = activeProjects.find((w) => w.id === workspaceId);
    if (targetWs && bucket && (bucket.messages.length > 0 || bucket.workspaceId !== targetWs.id)) {
      await openOrResumeSession({
        workspaceId: targetWs.id,
        cwd: targetWs.path,
        remoteDeviceId: targetWs.remoteDeviceId,
      });
    }
  }

  const togglePopover = (kind: Exclude<PopoverKind, null>) => {
    setOpenPopover((prev) => (prev === kind ? null : kind));
  };

  const currentModelSpec = currentModel ? `${currentModel.provider}/${currentModel.id}` : "";

  const permissionOptions: Array<{
    value: PermissionMode;
    label: string;
    desc: string;
    dot: string;
  }> = [
    {
      value: "read-only",
      label: msg.chat.permissions.readOnly,
      desc: msg.chat.permissions.readOnlyDesc,
      dot: "var(--pi-blue)",
    },
    {
      value: "edit",
      label: msg.chat.permissions.edit,
      desc: msg.chat.permissions.editDesc,
      dot: "var(--pi-gold)",
    },
    {
      value: "auto",
      label: msg.chat.permissions.auto,
      desc: msg.chat.permissions.autoDesc,
      dot: "var(--status-online)",
    },
    {
      value: "full",
      label: msg.chat.permissions.full,
      desc: msg.chat.permissions.fullDesc,
      dot: "var(--pi-coral)",
    },
  ];

  const workflowOptions: Array<{
    value: WorkflowMode;
    label: string;
    desc: string;
  }> = [
    {
      value: "default",
      label: msg.chat.workflows.default,
      desc: msg.chat.workflows.defaultDesc,
    },
    {
      value: "plan",
      label: msg.chat.workflows.plan,
      desc: msg.chat.workflows.planDesc,
    },
    {
      value: "goal",
      label: msg.chat.workflows.goal,
      desc: msg.chat.workflows.goalDesc,
    },
  ];

  const activePermissionMeta =
    permissionOptions.find((o) => o.value === permissionMode) ?? permissionOptions[2]!;
  const activeWorkflowMeta =
    workflowOptions.find((o) => o.value === workflowMode) ?? workflowOptions[0]!;

  const hasAttachments = images.length > 0 || attachedFiles.length > 0;

  return (
    <div ref={composerRef} className={`relative w-full ${heroMode ? "" : "composer-fade pt-1"}`}>
      <div className="mx-auto w-full max-w-3xl px-4 pb-3">
        {/* Queued messages bar */}
        {queueCount > 0 && (
          <div
            className="mb-2 flex items-center justify-between rounded-lg px-3 py-1.5 text-[12px]"
            style={{
              background: "var(--bg-surface-2)",
              border: "0.5px solid var(--border-1)",
              color: "var(--text-secondary)",
            }}
          >
            <span className="truncate">
              {bucket?.queues.steering.length
                ? `${msg.chat.queuedSteering}: ${bucket.queues.steering.join(" | ")}`
                : `${msg.chat.queuedFollowUp}: ${bucket?.queues.followUp.join(" | ")}`}
            </span>
            <button
              type="button"
              onClick={() => void clearActiveQueue()}
              className="ml-2 shrink-0 text-[11px] font-medium hover:underline"
              style={{ color: "var(--accent)" }}
            >
              {msg.chat.clearQueue}
            </button>
          </div>
        )}

        {/* Slash Command Autocomplete */}
        {slashSuggestions.length > 0 && (
          <div
            className="macos-glass mb-2 max-h-52 overflow-y-auto rounded-2xl p-1.5"
            style={{
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {slashSuggestions.map((cmd) => (
              <button
                key={`${cmd.source}:${cmd.name}`}
                type="button"
                onClick={() => {
                  setText(`/${cmd.name} `);
                  textareaRef.current?.focus();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
              >
                <span className="font-mono font-medium" style={{ color: "var(--accent)" }}>
                  /{cmd.name}
                </span>
                <span className="min-w-0 flex-1 truncate" style={{ color: "var(--text-secondary)" }}>
                  {cmd.description || cmd.source}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Attachment Rail (Images + Files) */}
        {hasAttachments && (
          <div
            className="flex flex-wrap gap-2 rounded-t-[20px] p-2.5 pb-2"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              borderBottom: "none",
            }}
          >
            {images.map((img, i) => (
              <div
                key={`img-${i}`}
                className="relative h-14 w-14 overflow-hidden rounded-xl border border-[var(--border-1)]"
              >
                <img
                  src={`data:${img.mimeType};base64,${img.data}`}
                  alt="attachment"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                  className="absolute top-1 right-1 rounded-full bg-black/65 p-0.5 text-white"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
            {attachedFiles.map((file) => (
              <div
                key={file.id}
                className="flex max-w-[220px] items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11.5px]"
                style={{
                  background: "var(--bg-surface-2)",
                  border: "1px solid var(--border-1)",
                  color: "var(--text-primary)",
                }}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{file.name}</div>
                  <div className="text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                    {formatBytes(file.size)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))
                  }
                  className="rounded-full p-0.5 opacity-60 hover:bg-[var(--hover-bg)] hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Main Input Box with Drag-and-Drop & Merged Send/Stop Control */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`relative transition-all ${hasAttachments ? "rounded-b-[20px]" : "rounded-[22px]"} ${heroMode ? "min-h-[92px]" : ""}`}
          style={{
            background: "var(--bg-input)",
            border: `1px solid ${
              dragActive
                ? "var(--pi-blue)"
                : focused
                  ? "var(--focus-rim)"
                  : "var(--border-2)"
            }`,
            boxShadow: focused ? "var(--focus-halo)" : "var(--shadow-card)",
          }}
        >
          <textarea
            ref={textareaRef}
            rows={heroMode ? 3 : 1}
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={isStreaming ? msg.chat.placeholderStreaming : msg.chat.placeholder}
            className="max-h-[180px] min-h-[44px] w-full resize-none bg-transparent py-3 pr-20 pl-4 text-[14px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />

          {/* Merged Paseo-style Send / Stop Action Area */}
          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
            {isStreaming && !hasDraft ? (
              <button
                type="button"
                title={msg.chat.stop}
                onClick={handleStop}
                className="macos-pill-btn flex h-8 w-8 items-center justify-center transition-transform active:scale-95"
                style={{
                  background: "var(--accent-tint)",
                  border: "1px solid var(--accent)",
                  color: "var(--accent)",
                }}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <>
                {isStreaming && (
                  <button
                    type="button"
                    title={msg.chat.stop}
                    onClick={handleStop}
                    className="macos-pill-btn flex h-7 w-7 items-center justify-center hover:bg-[var(--hover-bg)]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "0.5px solid var(--border-2)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                  </button>
                )}
                <button
                  type="button"
                  title={
                    isStreaming
                      ? streamBehavior === "steer"
                        ? msg.chat.steer
                        : msg.chat.followUp
                      : msg.chat.send
                  }
                  disabled={!hasDraft}
                  onClick={() => void handleSend()}
                  className="macos-pill-btn flex h-8 w-8 items-center justify-center transition-all disabled:opacity-35"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-text)",
                    boxShadow: hasDraft ? "0 2px 6px rgba(224, 118, 103, 0.28)" : undefined,
                  }}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom Control Row */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px]">
          {/* Left Controls: Attach File, Slash, Project Selector, Permissions, Workflow Mode */}
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              onChange={handleFileInputChange}
            />
            <button
              type="button"
              title={msg.chat.attachFile}
              onClick={() => fileRef.current?.click()}
              className="macos-pill-btn flex h-7 items-center gap-1 px-2 opacity-80 hover:bg-[var(--hover-bg)] hover:opacity-100"
              style={{ color: "var(--text-secondary)" }}
            >
              <Paperclip className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="/commands"
              onClick={() => {
                setText((prev) => (prev.startsWith("/") ? prev : "/" + prev));
                textareaRef.current?.focus();
              }}
              className="macos-pill-btn flex h-7 items-center gap-1 px-2 opacity-80 hover:bg-[var(--hover-bg)] hover:opacity-100"
              style={{ color: "var(--text-secondary)" }}
            >
              <Slash className="h-3.5 w-3.5" />
            </button>

            {/* Project Switcher (incl. No Project / Scratchpad) */}
            <div className="relative">
              <button
                type="button"
                title={msg.chat.projectSwitch}
                onClick={() => togglePopover("project")}
                className="macos-pill-btn flex h-7 max-w-[160px] items-center gap-1.5 px-2.5 text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                style={{
                  background: openPopover === "project" ? "var(--bg-surface-2)" : undefined,
                  color: currentWorkspace ? "var(--text-primary)" : "var(--pi-blue-strong)",
                }}
              >
                {currentWorkspace ? (
                  currentWorkspace.hostKind !== "local" ? (
                    <Server className="h-3 w-3 shrink-0" style={{ color: "var(--pi-blue)" }} />
                  ) : (
                    <Folder className="h-3 w-3 shrink-0" style={{ color: "var(--text-secondary)" }} />
                  )
                ) : (
                  <MessageSquare className="h-3 w-3 shrink-0" style={{ color: "var(--pi-blue)" }} />
                )}
                <span className="truncate">
                  {currentWorkspace ? currentWorkspace.name : msg.chat.noProjectShort}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-55" />
              </button>

              {openPopover === "project" && (
                <div
                  className="macos-glass pic-popover-enter absolute bottom-9 left-0 z-30 w-64 rounded-2xl p-1.5 text-[12px]"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void handleSwitchProject(null)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                    style={{
                      background: !currentWorkspace ? "var(--accent-tint)" : undefined,
                      color: !currentWorkspace ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span>{msg.chat.noProjectOption}</span>
                    </span>
                    {!currentWorkspace && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>

                  {activeProjects.length > 0 && (
                    <div className="my-1 max-h-52 overflow-y-auto pt-1" style={{ borderTop: "0.5px solid var(--divider)" }}>
                      {activeProjects.map((ws) => {
                        const selected = currentWorkspace?.id === ws.id;
                        return (
                          <button
                            key={ws.id}
                            type="button"
                            onClick={() => void handleSwitchProject(ws.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                            style={{
                              background: selected ? "var(--accent-tint)" : undefined,
                              color: selected ? "var(--accent)" : "var(--text-primary)",
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {ws.hostKind !== "local" ? (
                                <Server className="h-3.5 w-3.5 shrink-0 opacity-75" />
                              ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />
                              )}
                              <span className="truncate">{ws.name}</span>
                            </span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-1" style={{ borderTop: "0.5px solid var(--divider)" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPopover(null);
                        setAddProjectModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left font-medium hover:bg-[var(--hover-bg)]"
                      style={{ color: "var(--pi-blue-strong)" }}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      <span>{msg.chat.addNewProject}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Permission Mode Selector */}
            <div className="relative">
              <button
                type="button"
                title={msg.chat.permissionMode}
                onClick={() => togglePopover("permission")}
                className="macos-pill-btn flex h-7 items-center gap-1.5 px-2.5 text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                style={{
                  background: openPopover === "permission" ? "var(--bg-surface-2)" : undefined,
                  color: "var(--text-secondary)",
                }}
              >
                <Shield className="h-3 w-3 shrink-0" style={{ color: activePermissionMeta.dot }} />
                <span>{activePermissionMeta.label}</span>
              </button>

              {openPopover === "permission" && (
                <div
                  className="macos-glass pic-popover-enter absolute bottom-9 left-0 z-30 w-64 rounded-2xl p-1.5 text-[12px]"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {permissionOptions.map((opt) => {
                    const selected = opt.value === permissionMode;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setOpenPopover(null);
                          void setSessionMode({ permissionMode: opt.value });
                        }}
                        className="flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                        style={{
                          background: selected ? "var(--accent-tint)" : undefined,
                        }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium" style={{ color: "var(--text-primary)" }}>
                            <span className="h-2 w-2 rounded-full" style={{ background: opt.dot }} />
                            <span>{opt.label}</span>
                          </div>
                          <div className="mt-0.5 text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                            {opt.desc}
                          </div>
                        </div>
                        {selected && (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Workflow Mode Selector (Standard / Plan / Goal) */}
            <div className="relative">
              <button
                type="button"
                title={msg.chat.workflowMode}
                onClick={() => togglePopover("workflow")}
                className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                style={{
                  background:
                    workflowMode === "plan"
                      ? "var(--pi-blue-tint)"
                      : workflowMode === "goal"
                        ? "var(--accent-tint)"
                        : openPopover === "workflow"
                          ? "var(--bg-surface-2)"
                          : undefined,
                  color:
                    workflowMode === "plan"
                      ? "var(--pi-blue-strong)"
                      : workflowMode === "goal"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                }}
              >
                {workflowMode === "goal" ? (
                  <Target className="h-3 w-3 shrink-0" />
                ) : (
                  <Compass className="h-3 w-3 shrink-0" />
                )}
                <span>{activeWorkflowMeta.label}</span>
              </button>

              {openPopover === "workflow" && (
                <div
                  className="macos-glass pic-popover-enter absolute bottom-9 left-0 z-30 w-60 rounded-2xl p-1.5 text-[12px]"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {workflowOptions.map((opt) => {
                    const selected = opt.value === workflowMode;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setOpenPopover(null);
                          void setSessionMode({ workflowMode: opt.value });
                        }}
                        className="flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                        style={{
                          background: selected ? "var(--accent-tint)" : undefined,
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-medium" style={{ color: "var(--text-primary)" }}>
                            {opt.label}
                          </div>
                          <div className="mt-0.5 text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                            {opt.desc}
                          </div>
                        </div>
                        {selected && (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {isStreaming && (
              <div
                className="ml-0.5 inline-flex rounded-full p-0.5 text-[11px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <button
                  type="button"
                  onClick={() => setStreamBehavior("steer")}
                  className="rounded-full px-2 py-0.5"
                  style={{
                    background: streamBehavior === "steer" ? "var(--bg-overlay)" : "transparent",
                    color: streamBehavior === "steer" ? "var(--text-primary)" : "var(--text-tertiary)",
                  }}
                >
                  {msg.chat.steer}
                </button>
                <button
                  type="button"
                  onClick={() => setStreamBehavior("followUp")}
                  className="rounded-full px-2 py-0.5"
                  style={{
                    background: streamBehavior === "followUp" ? "var(--bg-overlay)" : "transparent",
                    color:
                      streamBehavior === "followUp" ? "var(--text-primary)" : "var(--text-tertiary)",
                  }}
                >
                  {msg.chat.followUp}
                </button>
              </div>
            )}
          </div>

          {/* Right Controls: Context Meter, Model-Aware Thinking Picker, Two-Column Model Picker */}
          <div className="relative flex items-center gap-1">
            {activeSessionId && (
              <ContextMeter stats={bucket?.stats} onCompact={compactActiveSession} />
            )}

            {/* Model-Aware Thinking Level Picker */}
            {supportedThinkingLevels.length > 1 && (
              <div className="relative">
                <button
                  type="button"
                  title={msg.chat.thinkingLevel}
                  onClick={() => togglePopover("thinking")}
                  className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 opacity-85 hover:bg-[var(--hover-bg)] hover:opacity-100"
                  style={{
                    color:
                      currentThinking === "high" ||
                      currentThinking === "xhigh" ||
                      currentThinking === "max"
                        ? "var(--pi-gold-ink)"
                        : "var(--text-secondary)",
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {msg.common.thinkingLevels[currentThinking] ?? currentThinking}
                  </span>
                </button>

                {openPopover === "thinking" && (
                  <div
                    className="macos-glass pic-popover-enter absolute right-0 bottom-9 z-30 w-40 rounded-2xl p-1.5"
                    style={{
                      background: "var(--bg-overlay)",
                      border: "1px solid var(--border-2)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    {supportedThinkingLevels.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setOpenPopover(null);
                          if (activeSessionId) {
                            void setSessionThinkingLevel(lvl);
                          } else {
                            void updatePiSettings({ defaultThinkingLevel: lvl });
                          }
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                        style={{
                          color: currentThinking === lvl ? "var(--accent)" : "var(--text-primary)",
                          background: currentThinking === lvl ? "var(--accent-tint)" : undefined,
                        }}
                      >
                        <span>{msg.common.thinkingLevels[lvl]}</span>
                        {currentThinking === lvl && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Two-Column Model Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePopover("model")}
                className="macos-pill-btn flex h-7 max-w-[230px] items-center gap-1.5 px-2.5 font-medium opacity-90 hover:bg-[var(--hover-bg)] hover:opacity-100"
                style={{ color: "var(--text-primary)" }}
              >
                <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                <span className="truncate">
                  {currentModel ? `${currentModel.name || currentModel.id}` : msg.chat.modelSelect}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
              </button>

              {openPopover === "model" && (
                <div className="absolute right-0 bottom-9 z-40">
                  <TwoColumnModelPanel
                    value={currentModelSpec}
                    models={models}
                    onSelect={(_spec, modelObj) => {
                      setOpenPopover(null);
                      if (!modelObj) return;
                      if (activeSessionId) {
                        void setSessionModel(modelObj.provider, modelObj.id);
                      } else {
                        void updatePiSettings({
                          defaultProvider: modelObj.provider,
                          defaultModel: modelObj.id,
                        });
                      }
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
