import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  Compass,
  Cpu,
  FileCode2,
  FileText,
  Folder,
  FolderPlus,
  Laptop,
  MessageSquare,
  Paperclip,
  Plus,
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
  type DirectoryEntry,
  type ImageContent,
  type PermissionMode,
  type PiModel,
  type ThinkingLevel,
  type WorkflowMode,
} from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";
import { TwoColumnModelPanel } from "../common/ModelSelector.js";
import { SegmentedControl } from "../common/SegmentedControl.js";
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

type PopoverKind = "plus" | "model" | "thinking" | "project" | "permission" | "workflow" | null;

export function Composer({ heroMode = false }: { heroMode?: boolean }) {
  const msg = useAppStore((s) => s.messages);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const noProjectMode = useAppStore((s) => s.noProjectMode);
  const sessions = useAppStore((s) => s.sessions);
  const availableModels = useAppStore((s) => s.availableModels);
  const bots = useAppStore((s) => s.bots);
  const piSettings = useAppStore((s) => s.piSettings);
  const appSettings = useAppStore((s) => s.appSettings);
  const bucket = useAppStore((s) => (s.activeSessionId ? s.openSessions[s.activeSessionId] : undefined));
  const prefill = useAppStore((s) => s.composerPrefill);
  const setPrefill = useAppStore((s) => s.setComposerPrefill);

  const rpc = useAppStore((s) => s.rpc);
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
  const [slashIndex, setSlashIndex] = useState(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [workspaceEntries, setWorkspaceEntries] = useState<DirectoryEntry[]>([]);
  const [loadedMentionWsId, setLoadedMentionWsId] = useState<string | null>(null);
  const [inputHistory, setInputHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [historyDraft, setHistoryDraft] = useState<string>("");
  const [dismissedSuggestionText, setDismissedSuggestionText] = useState<string | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{
    placement: "top" | "bottom";
    top?: number;
    bottom?: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerContainerRef = useRef<HTMLDivElement>(null);
  const inputShellRef = useRef<HTMLDivElement>(null);
  const slashMenuRef = useRef<HTMLDivElement>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);
  const plusSlotRef = useRef<HTMLDivElement>(null);
  const projectSlotRef = useRef<HTMLDivElement>(null);
  const permissionSlotRef = useRef<HTMLDivElement>(null);
  const workflowSlotRef = useRef<HTMLDivElement>(null);
  const thinkingSlotRef = useRef<HTMLDivElement>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const popoverPanelRef = useRef<HTMLDivElement>(null);

  const updateDraftText = useCallback((next: string) => {
    setDismissedSuggestionText(null);
    setText(next);
  }, []);

  const updatePopoverPosition = useCallback(
    (kind: Exclude<PopoverKind, null | "project">) => {
      const triggerEl =
        kind === "plus"
          ? plusSlotRef.current
          : kind === "permission"
            ? permissionSlotRef.current
            : kind === "workflow"
              ? workflowSlotRef.current
              : kind === "thinking"
                ? thinkingSlotRef.current
                : modelTriggerRef.current;
      if (!triggerEl) return;

      const triggerRect = triggerEl.getBoundingClientRect();
      const containerRect = (
        composerContainerRef.current ??
        inputShellRef.current ??
        triggerEl
      ).getBoundingClientRect();

      const spec =
        kind === "plus"
          ? { width: 288, preferredHeight: 360, align: "left" as const }
          : kind === "permission"
            ? { width: 256, preferredHeight: 280, align: "left" as const }
            : kind === "workflow"
              ? { width: 248, preferredHeight: 240, align: "left" as const }
              : kind === "thinking"
                ? { width: 168, preferredHeight: 260, align: "right" as const }
                : {
                    width: Math.min(476, Math.max(280, window.innerWidth - 16)),
                    preferredHeight: 368,
                    align: "right" as const,
                  };

      const spaceBelow = Math.max(0, window.innerHeight - containerRect.bottom - 14);
      const spaceAbove = Math.max(0, containerRect.top - 14);
      const openBelow = heroMode
        ? spaceBelow >= Math.min(spec.preferredHeight, 220) || spaceBelow >= spaceAbove
        : spaceBelow >= spec.preferredHeight && spaceBelow > spaceAbove;

      let left =
        spec.align === "right" ? triggerRect.right - spec.width : triggerRect.left;
      if (left + spec.width > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - spec.width - 8);
      }
      if (left < 8) left = 8;

      const maxHeight = Math.max(
        180,
        Math.min(spec.preferredHeight, openBelow ? spaceBelow : spaceAbove),
      );

      setPopoverCoords(
        openBelow
          ? { placement: "bottom", top: containerRect.bottom + 8, left, maxHeight }
          : {
              placement: "top",
              bottom: window.innerHeight - containerRect.top + 8,
              left,
              maxHeight,
            },
      );
    },
    [heroMode],
  );

  useLayoutEffect(() => {
    if (!openPopover || openPopover === "project") {
      setPopoverCoords(null);
      return;
    }
    updatePopoverPosition(openPopover);
  }, [openPopover, updatePopoverPosition]);

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      if (detail?.source !== "composer") {
        setOpenPopover(null);
      }
    };
    const onFocusComposer = () => {
      textareaRef.current?.focus();
    };
    window.addEventListener("pic:close-popovers", onGlobalClose);
    window.addEventListener("pic:focus-composer", onFocusComposer);
    return () => {
      window.removeEventListener("pic:close-popovers", onGlobalClose);
      window.removeEventListener("pic:focus-composer", onFocusComposer);
    };
  }, []);

  useEffect(() => {
    if (!openPopover) return;
    const isInsideActivePopover = (target: Node) => {
      if (popoverPanelRef.current?.contains(target)) return true;
      if (openPopover === "plus") return Boolean(plusSlotRef.current?.contains(target));
      if (openPopover === "project") return Boolean(projectSlotRef.current?.contains(target));
      if (openPopover === "permission") return Boolean(permissionSlotRef.current?.contains(target));
      if (openPopover === "workflow") return Boolean(workflowSlotRef.current?.contains(target));
      if (openPopover === "thinking") return Boolean(thinkingSlotRef.current?.contains(target));
      return Boolean(modelTriggerRef.current?.contains(target));
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!isInsideActivePopover(target)) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpenPopover(null);
        textareaRef.current?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && isInsideActivePopover(e.target)) {
        return;
      }
      setOpenPopover(null);
    };
    const onResize = () => setOpenPopover(null);

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [openPopover]);

  useEffect(() => {
    if (prefill) {
      updateDraftText(prefill);
      setPrefill("");
      textareaRef.current?.focus();
    }
  }, [prefill, setPrefill, updateDraftText]);

  const isStreaming = Boolean(bucket?.state.isStreaming);
  const isReadOnly = Boolean(bucket?.state.readOnly);
  const botsEnabled = appSettings.builtinPlugins?.["pic-bots"] !== false;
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
    if (!text.startsWith("/") || text.includes("\n") || text.includes(" ")) return [];
    const needle = text.slice(1).toLowerCase();
    return commands.filter((c) => c.name.toLowerCase().includes(needle)).slice(0, 8);
  }, [commands, text]);

  const atMatch = useMemo(() => text.match(/(?:^|\s)@([^\s@]*)$/), [text]);

  useEffect(() => {
    if (!atMatch || !currentWorkspace) return;
    if (loadedMentionWsId === currentWorkspace.id) return;
    setLoadedMentionWsId(currentWorkspace.id);
    void rpc<DirectoryEntry[]>("workspace.listFiles", { workspaceId: currentWorkspace.id })
      .then((entries) => {
        setWorkspaceEntries(entries.filter((e) => !e.name.startsWith(".")));
      })
      .catch(() => setWorkspaceEntries([]));
  }, [atMatch, currentWorkspace, loadedMentionWsId, rpc]);

  const mentionSuggestions = useMemo(() => {
    if (!atMatch) return [];
    const needle = (atMatch[1] ?? "").toLowerCase();
    const out: Array<{ kind: "bot" | "file"; label: string; insert: string }> = [];
    if (botsEnabled) {
      for (const b of bots) {
        if (!needle || b.name.toLowerCase().includes(needle)) {
          out.push({ kind: "bot", label: b.name, insert: `@${b.name} ` });
        }
      }
    }
    for (const entry of workspaceEntries) {
      if (!needle || entry.name.toLowerCase().includes(needle)) {
        out.push({
          kind: "file",
          label: entry.name + (entry.isDirectory ? "/" : ""),
          insert: `@${entry.name} `,
        });
      }
      if (out.length >= 10) break;
    }
    return out.slice(0, 10);
  }, [atMatch, botsEnabled, bots, workspaceEntries]);

  useEffect(() => {
    setSlashIndex(0);
  }, [slashSuggestions.length, text]);

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionSuggestions.length, text]);

  const applyMentionSuggestion = (insertValue: string) => {
    if (!atMatch) return;
    const matchStr = atMatch[0];
    const startIdx = text.length - matchStr.length + (matchStr.startsWith(" ") || matchStr.startsWith("\n") ? 1 : 0);
    updateDraftText(text.slice(0, startIdx) + insertValue);
    textareaRef.current?.focus();
  };

  const showSlashSuggestions =
    slashSuggestions.length > 0 && dismissedSuggestionText !== text;
  const showMentionSuggestions =
    mentionSuggestions.length > 0 && !showSlashSuggestions && dismissedSuggestionText !== text;

  useEffect(() => {
    if (!showSlashSuggestions && !showMentionSuggestions) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        inputShellRef.current?.contains(target) ||
        slashMenuRef.current?.contains(target) ||
        mentionMenuRef.current?.contains(target)
      ) {
        return;
      }
      setDismissedSuggestionText(text);
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [showSlashSuggestions, showMentionSuggestions, text]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextH = Math.max(heroMode ? 68 : 38, Math.min(180, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [text, heroMode]);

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

    if (rawText) {
      setInputHistory((prev) =>
        prev[0] === rawText ? prev : [rawText, ...prev.slice(0, 49)],
      );
    }
    setHistoryCursor(-1);
    setHistoryDraft("");
    setDismissedSuggestionText(null);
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
        updateDraftText(restored.join("\n"));
      }
    })();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (showSlashSuggestions) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % slashSuggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + slashSuggestions.length) % slashSuggestions.length);
        return;
      }
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)) {
        const picked = slashSuggestions[slashIndex];
        if (picked) {
          e.preventDefault();
          updateDraftText(`/${picked.name} `);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setDismissedSuggestionText(text);
        return;
      }
    }

    if (showMentionSuggestions) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionSuggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex((i) => (i - 1 + mentionSuggestions.length) % mentionSuggestions.length);
        return;
      }
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)) {
        const picked = mentionSuggestions[mentionIndex];
        if (picked) {
          e.preventDefault();
          applyMentionSuggestion(picked.insert);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setDismissedSuggestionText(text);
        return;
      }
    }

    if (e.key === "ArrowUp" && inputHistory.length > 0 && !text.includes("\n")) {
      e.preventDefault();
      if (historyCursor === -1) {
        setHistoryDraft(text);
        setHistoryCursor(0);
        updateDraftText(inputHistory[0]!);
      } else if (historyCursor + 1 < inputHistory.length) {
        const nextIdx = historyCursor + 1;
        setHistoryCursor(nextIdx);
        updateDraftText(inputHistory[nextIdx]!);
      }
      return;
    }

    if (e.key === "ArrowDown" && historyCursor >= 0 && !text.includes("\n")) {
      e.preventDefault();
      if (historyCursor === 0) {
        setHistoryCursor(-1);
        updateDraftText(historyDraft);
      } else {
        const nextIdx = historyCursor - 1;
        setHistoryCursor(nextIdx);
        updateDraftText(inputHistory[nextIdx]!);
      }
      return;
    }

    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (hasDraft && !isReadOnly) {
        void handleSend();
      }
    } else if (e.key === "Escape" && isStreaming && !openPopover) {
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
      textareaRef.current?.focus();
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
    textareaRef.current?.focus();
  }

  const togglePopover = (kind: Exclude<PopoverKind, null>) => {
    setOpenPopover((prev) => {
      const next = prev === kind ? null : kind;
      if (next) {
        window.dispatchEvent(
          new CustomEvent("pic:close-popovers", { detail: { source: "composer" } }),
        );
      }
      return next;
    });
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
    <div className={`relative w-full ${heroMode ? "" : "composer-fade pt-1"}`}>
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
        {showSlashSuggestions && (
          <div
            ref={slashMenuRef}
            className="macos-glass pic-popover-up-enter mb-2 max-h-52 overflow-y-auto rounded-2xl p-1.5"
            style={{
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {slashSuggestions.map((cmd, idx) => {
              const selected = idx === slashIndex;
              return (
                <button
                  key={`${cmd.source}:${cmd.name}`}
                  type="button"
                  onMouseEnter={() => setSlashIndex(idx)}
                  onClick={() => {
                    updateDraftText(`/${cmd.name} `);
                    textareaRef.current?.focus();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-left text-[12px] transition-colors"
                  style={{
                    background: selected ? "var(--hover-bg)" : undefined,
                  }}
                >
                  <span className="font-mono font-medium" style={{ color: "var(--accent)" }}>
                    /{cmd.name}
                  </span>
                  <span className="min-w-0 flex-1 truncate" style={{ color: "var(--text-secondary)" }}>
                    {cmd.description || cmd.source}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* @ Mention Autocomplete (Files + Bots) */}
        {showMentionSuggestions && (
          <div
            ref={mentionMenuRef}
            className="macos-glass pic-popover-up-enter mb-2 max-h-52 overflow-y-auto rounded-2xl p-1.5"
            style={{
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {mentionSuggestions.map((item, idx) => {
              const selected = idx === mentionIndex;
              return (
                <button
                  key={`${item.kind}:${item.label}`}
                  type="button"
                  onMouseEnter={() => setMentionIndex(idx)}
                  onClick={() => applyMentionSuggestion(item.insert)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-left text-[12px] transition-colors"
                  style={{
                    background: selected ? "var(--hover-bg)" : undefined,
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {item.kind === "bot" ? (
                      <Bot className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                    )}
                    <span className="truncate font-mono font-medium" style={{ color: "var(--text-primary)" }}>
                      {item.label}
                    </span>
                  </span>
                  <span className="shrink-0 text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                    {item.kind === "bot" ? msg.chat.mentionBots : msg.chat.mentionFiles}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Composer Container (Top Tray + White Input Card) used as non-overlapping popover anchor */}
        <div ref={composerContainerRef} className="relative">
        {/* Codex-Style Top Environment Tray tucked seamlessly behind the input card */}
        <div
          className="mx-3 -mb-3 flex items-center justify-between gap-2 rounded-t-[16px] px-3.5 pt-2 pb-4 text-[12px]"
          style={{
            background: "var(--bg-surface-2)",
            border: "1px solid var(--border-1)",
            borderBottom: "none",
          }}
        >
          {/* Left: Host Indicator + Project Switcher */}
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex shrink-0 items-center gap-1.5 font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {currentWorkspace && currentWorkspace.hostKind !== "local" ? (
                <Server className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
              ) : (
                <Laptop className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
              )}
              <span className="max-w-[120px] truncate">
                {currentWorkspace && currentWorkspace.hostKind !== "local"
                  ? currentWorkspace.deviceLabel || currentWorkspace.hostKind.toUpperCase()
                  : msg.chat.localHost}
              </span>
            </span>

            {/* Project Switcher */}
            <div ref={projectSlotRef} className="relative min-w-0">
              <button
                type="button"
                title={msg.chat.projectSwitch}
                onClick={() => togglePopover("project")}
                className="macos-pill-btn flex h-6 max-w-[210px] items-center gap-1.5 px-2 text-[12px] hover:bg-[var(--hover-bg)]"
                style={{
                  background: openPopover === "project" ? "var(--hover-bg)" : undefined,
                  color: currentWorkspace ? "var(--text-primary)" : "var(--text-tertiary)",
                }}
              >
                <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />
                <span className="truncate font-medium">
                  {currentWorkspace ? currentWorkspace.name : msg.chat.selectProject}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
              </button>

              {openPopover === "project" && (
                <div
                  className="macos-glass pic-popover-up-enter absolute bottom-8 left-0 z-40 w-64 rounded-2xl p-1.5 text-[12px]"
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
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-medium">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                        <span>{msg.chat.noProjectOption}</span>
                      </div>
                      <div className="pl-5.5 text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                        {msg.chat.noProjectDesc}
                      </div>
                    </div>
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
          </div>

          {/* Right: Context Meter in active sessions */}
          <div className="flex shrink-0 items-center">
            {activeSessionId && (
              <ContextMeter stats={bucket?.stats} onCompact={compactActiveSession} />
            )}
          </div>
        </div>

        {/* Unified White Input Card (Attachments + Textarea + All Controls Inside) */}
        <div
          ref={inputShellRef}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className="relative z-10 rounded-[22px] transition-all"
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
          {/* Attachment Rail (Images + Files) inside the same focus shell */}
          {hasAttachments && (
            <div
              className="flex flex-wrap gap-2 px-3 pt-2.5 pb-2"
              style={{ borderBottom: "0.5px solid var(--divider)" }}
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

          <textarea
            ref={textareaRef}
            rows={heroMode ? 2 : 1}
            disabled={isReadOnly}
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => updateDraftText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              isReadOnly
                ? msg.chat.missingDirBadge
                : isStreaming
                  ? msg.chat.placeholderStreaming
                  : msg.chat.placeholder
            }
            className={`max-h-[180px] w-full resize-none bg-transparent px-4 pt-3 pb-1 text-[14px] leading-relaxed outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
              heroMode ? "min-h-[68px]" : "min-h-[38px]"
            }`}
            style={{ color: "var(--text-primary)" }}
          />

          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />

          {/* Inner Card Footer: [+] [Permission] [Active Workflow] on Left; [Model] [Thinking] [Send] on Right */}
          <div className="flex items-center justify-between gap-2 px-3 pt-1 pb-2.5 text-[12px]">
            <div className="flex min-w-0 items-center gap-1.5">
              {/* Codex-style Unified + Action Menu */}
              <div ref={plusSlotRef} className="relative shrink-0">
                <button
                  type="button"
                  title={msg.chat.plusMenuTitle}
                  onClick={() => togglePopover("plus")}
                  className="macos-pill-btn flex h-7 w-7 items-center justify-center hover:bg-[var(--hover-bg)]"
                  style={{
                    background: openPopover === "plus" ? "var(--bg-surface-2)" : undefined,
                    color: "var(--text-primary)",
                  }}
                >
                  <Plus
                    className={`h-4 w-4 transition-transform duration-150 ${
                      openPopover === "plus" ? "rotate-45" : ""
                    }`}
                  />
                </button>
              </div>

              {/* Permission Mode Inline Selector (Codex-style right next to +) */}
              <div ref={permissionSlotRef} className="relative shrink-0">
                <button
                  type="button"
                  title={msg.chat.permissionMode}
                  onClick={() => togglePopover("permission")}
                  className="macos-pill-btn flex h-7 items-center gap-1.5 px-2 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                  style={{
                    background: openPopover === "permission" ? "var(--bg-surface-2)" : undefined,
                    color:
                      permissionMode === "full"
                        ? "var(--accent)"
                        : permissionMode === "edit"
                          ? "var(--pi-blue-strong)"
                          : "var(--text-secondary)",
                  }}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" style={{ color: activePermissionMeta.dot }} />
                  <span className="whitespace-nowrap">{activePermissionMeta.label}</span>
                </button>
              </div>

              {/* Active Non-Default Workflow Pill (Plan / Goal) */}
              {workflowMode !== "default" && (
                <div ref={workflowSlotRef} className="relative shrink-0">
                  <button
                    type="button"
                    title={msg.chat.workflowMode}
                    onClick={() => togglePopover("workflow")}
                    className="macos-pill-btn flex h-7 items-center gap-1 px-2 text-[11.5px] font-medium hover:opacity-90"
                    style={{
                      background: workflowMode === "plan" ? "var(--pi-blue-tint)" : "var(--accent-tint)",
                      color: workflowMode === "plan" ? "var(--pi-blue-strong)" : "var(--accent)",
                    }}
                  >
                    {workflowMode === "goal" ? (
                      <Target className="h-3 w-3 shrink-0" />
                    ) : (
                      <Compass className="h-3 w-3 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">{activeWorkflowMeta.label}</span>
                  </button>
                </div>
              )}

              {isStreaming && (
                <SegmentedControl<"steer" | "followUp">
                  value={streamBehavior}
                  onChange={setStreamBehavior}
                  rounded="full"
                  size="xs"
                  className="shrink-0"
                  options={[
                    { value: "steer", label: msg.chat.steer },
                    { value: "followUp", label: msg.chat.followUp },
                  ]}
                />
              )}
            </div>

            {/* Right: Model + Thinking + Send/Stop (Codex-style compact right cluster) */}
            <div className="flex min-w-0 items-center gap-1">
              {/* Two-Column Model Picker */}
              <div className="relative min-w-0">
                <button
                  ref={modelTriggerRef}
                  type="button"
                  onClick={() => togglePopover("model")}
                  className="macos-pill-btn flex h-7 max-w-[200px] items-center gap-1.5 px-2 text-[12px] font-medium opacity-90 hover:bg-[var(--hover-bg)] hover:opacity-100"
                  style={{
                    background: openPopover === "model" ? "var(--bg-surface-2)" : undefined,
                    color: "var(--text-primary)",
                  }}
                >
                  <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                  <span className="truncate">
                    {currentModel ? `${currentModel.name || currentModel.id}` : msg.chat.modelSelect}
                  </span>
                </button>
              </div>

              {/* Model-Aware Thinking Level Picker */}
              {supportedThinkingLevels.length > 1 && (
                <div ref={thinkingSlotRef} className="relative shrink-0">
                  <button
                    type="button"
                    title={msg.chat.thinkingLevel}
                    onClick={() => togglePopover("thinking")}
                    className="macos-pill-btn flex h-7 items-center gap-1 px-2 text-[11.5px] opacity-85 hover:bg-[var(--hover-bg)] hover:opacity-100"
                    style={{
                      color:
                        currentThinking === "high" ||
                        currentThinking === "xhigh" ||
                        currentThinking === "max"
                          ? "var(--pi-gold-ink)"
                          : "var(--text-tertiary)",
                    }}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="whitespace-nowrap">
                      {msg.common.thinkingLevels[currentThinking] ?? currentThinking}
                    </span>
                  </button>
                </div>
              )}

              {/* Merged Send / Stop Action Area */}
              <div className="ml-1 flex shrink-0 items-center gap-1">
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
          </div>
        </div>
        </div>

        {/* Portal Popovers: anchored cleanly outside the entire composer so they NEVER obscure the input box */}
        {openPopover &&
          openPopover !== "project" &&
          popoverCoords &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={popoverPanelRef}
              className="fixed z-[70]"
              style={{
                top: popoverCoords.top,
                bottom: popoverCoords.bottom,
                left: popoverCoords.left,
              }}
            >
              {openPopover === "plus" && (
                <div
                  className={`macos-glass ${
                    popoverCoords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
                  } w-72 overflow-y-auto rounded-2xl p-1.5 text-[12px]`}
                  style={{
                    maxHeight: popoverCoords.maxHeight,
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div
                    className="px-2.5 pt-1 pb-1 text-[10.5px] font-medium"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {msg.chat.plusSectionAdd}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      fileRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Paperclip className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="font-medium">{msg.chat.attachFile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover("project");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <div className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{msg.chat.projectSwitch}</span>
                      <span className="ml-2 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {currentWorkspace ? currentWorkspace.name : msg.chat.noProjectShort}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      updateDraftText(text.startsWith("/") ? text : "/" + text);
                      textareaRef.current?.focus();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Slash className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <div className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{msg.chat.slashCommandsItem}</span>
                      <span className="ml-2 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {msg.chat.slashCommandsDesc}
                      </span>
                    </div>
                  </button>

                  <div
                    className="mt-1.5 px-2.5 pt-2 pb-1 text-[10.5px] font-medium"
                    style={{
                      borderTop: "0.5px solid var(--divider)",
                      color: "var(--text-tertiary)",
                    }}
                  >
                    {msg.chat.plusSectionMode}
                  </div>
                  {workflowOptions.map((opt) => {
                    const selected = opt.value === workflowMode;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setOpenPopover(null);
                          void setSessionMode({ workflowMode: opt.value });
                          textareaRef.current?.focus();
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                        style={{
                          background: selected ? "var(--accent-tint)" : undefined,
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {opt.value === "goal" ? (
                            <Target className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                          ) : (
                            <Compass
                              className="h-3.5 w-3.5 shrink-0"
                              style={{
                                color: opt.value === "plan" ? "var(--pi-blue)" : "var(--text-secondary)",
                              }}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium" style={{ color: "var(--text-primary)" }}>
                              {opt.label}
                            </div>
                            <div className="truncate text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                              {opt.desc}
                            </div>
                          </div>
                        </div>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />}
                      </button>
                    );
                  })}

                  {botsEnabled && bots.length > 0 && (
                    <>
                      <div
                        className="mt-1.5 px-2.5 pt-2 pb-1 text-[10.5px] font-medium"
                        style={{
                          borderTop: "0.5px solid var(--divider)",
                          color: "var(--text-tertiary)",
                        }}
                      >
                        {msg.chat.plusSectionBots}
                      </div>
                      {bots.map((bot) => (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() => {
                            setOpenPopover(null);
                            const prefix = text.trim() ? `${text.trimEnd()} @${bot.name} ` : `@${bot.name} `;
                            updateDraftText(prefix);
                            textareaRef.current?.focus();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--hover-bg)]"
                        >
                          <Bot className="h-3.5 w-3.5 shrink-0" style={{ color: bot.color || "var(--accent)" }} />
                          <div className="min-w-0 flex-1 truncate">
                            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                              {bot.name}
                            </span>
                            {(bot.delegationNote || bot.role) && (
                              <span className="ml-2 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                                {bot.delegationNote || bot.role}
                              </span>
                            )}
                          </div>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}

              {openPopover === "permission" && (
                <div
                  className={`macos-glass ${
                    popoverCoords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
                  } w-64 overflow-y-auto rounded-2xl p-1.5 text-[12px]`}
                  style={{
                    maxHeight: popoverCoords.maxHeight,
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
                          textareaRef.current?.focus();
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

              {openPopover === "workflow" && (
                <div
                  className={`macos-glass ${
                    popoverCoords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
                  } w-60 overflow-y-auto rounded-2xl p-1.5 text-[12px]`}
                  style={{
                    maxHeight: popoverCoords.maxHeight,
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
                          textareaRef.current?.focus();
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

              {openPopover === "thinking" && (
                <div
                  className={`macos-glass ${
                    popoverCoords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
                  } w-42 overflow-y-auto rounded-2xl p-1.5`}
                  style={{
                    maxHeight: popoverCoords.maxHeight,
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
                        textareaRef.current?.focus();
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

              {openPopover === "model" && (
                <TwoColumnModelPanel
                  placement={popoverCoords.placement}
                  maxHeight={popoverCoords.maxHeight}
                  value={currentModelSpec}
                  models={models}
                  onClose={() => {
                    setOpenPopover(null);
                    textareaRef.current?.focus();
                  }}
                  onSelect={(_spec, modelObj) => {
                    setOpenPopover(null);
                    if (modelObj) {
                      if (activeSessionId) {
                        void setSessionModel(modelObj.provider, modelObj.id);
                      } else {
                        void updatePiSettings({
                          defaultProvider: modelObj.provider,
                          defaultModel: modelObj.id,
                        });
                      }
                    }
                    textareaRef.current?.focus();
                  }}
                />
              )}
            </div>,
            document.body,
          )}
      </div>
    </div>
  );
}
