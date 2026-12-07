import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import {
  ArrowUp,
  ChevronDown,
  Cpu,
  ImagePlus,
  Minimize2,
  Slash,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { ImageContent, PiModel, ThinkingLevel } from "@pic/protocol";
import { formatMsg } from "../../i18n/index.js";
import { useAppStore } from "../../stores/appStore.js";

const THINKING_LEVELS: ThinkingLevel[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export function Composer({ heroMode = false }: { heroMode?: boolean }) {
  const msg = useAppStore((s) => s.messages);
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const bucket = useAppStore((s) => (s.activeSessionId ? s.openSessions[s.activeSessionId] : undefined));
  const prefill = useAppStore((s) => s.composerPrefill);
  const setPrefill = useAppStore((s) => s.setComposerPrefill);

  const sendPrompt = useAppStore((s) => s.sendPrompt);
  const abortActiveRun = useAppStore((s) => s.abortActiveRun);
  const clearActiveQueue = useAppStore((s) => s.clearActiveQueue);
  const setSessionModel = useAppStore((s) => s.setSessionModel);
  const setSessionThinkingLevel = useAppStore((s) => s.setSessionThinkingLevel);
  const compactActiveSession = useAppStore((s) => s.compactActiveSession);

  const [text, setText] = useState("");
  const [images, setImages] = useState<ImageContent[]>([]);
  const [focused, setFocused] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [thinkingMenuOpen, setThinkingMenuOpen] = useState(false);
  const [streamBehavior, setStreamBehavior] = useState<"steer" | "followUp">("steer");
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const thinkingPickerRef = useRef<HTMLDivElement>(null);
  const modelPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!modelPickerOpen && !thinkingMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (modelPickerOpen && modelPickerRef.current && !modelPickerRef.current.contains(target)) {
        setModelPickerOpen(false);
      }
      if (
        thinkingMenuOpen &&
        thinkingPickerRef.current &&
        !thinkingPickerRef.current.contains(target)
      ) {
        setThinkingMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setModelPickerOpen(false);
        setThinkingMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modelPickerOpen, thinkingMenuOpen]);

  useEffect(() => {
    if (prefill) {
      setText(prefill);
      setPrefill("");
      textareaRef.current?.focus();
    }
  }, [prefill, setPrefill]);

  const isStreaming = Boolean(bucket?.state.isStreaming);
  const currentModel = bucket?.state.model;
  const currentThinking = bucket?.state.thinkingLevel ?? "medium";
  const commands = bucket?.commands ?? [];
  const models = bucket?.models ?? [];
  const contextPercent = bucket?.stats?.contextUsage?.percent;

  const slashSuggestions = useMemo(() => {
    if (!text.startsWith("/")) return [];
    const needle = text.slice(1).toLowerCase();
    return commands
      .filter((c) => c.name.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [commands, text]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        (m.name || "").toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    );
  }, [models, modelSearch]);

  const groupedModels = useMemo(() => {
    const map = new Map<string, PiModel[]>();
    for (const m of filteredModels) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return Array.from(map.entries());
  }, [filteredModels]);

  async function handleSend(behavior?: "steer" | "followUp") {
    const trimmed = text.trim();
    if (!trimmed && images.length === 0) return;
    setText("");
    const imgs = images;
    setImages([]);
    await sendPrompt(trimmed, {
      images: imgs.length > 0 ? imgs : undefined,
      behavior: isStreaming ? behavior ?? streamBehavior : undefined,
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSend();
    } else if (e.key === "Escape" && isStreaming) {
      e.preventDefault();
      void (async () => {
        const restored = await clearActiveQueue();
        await abortActiveRun();
        if (restored.length > 0 && !text) {
          setText(restored.join("\n"));
        }
      })();
    }
  }

  function handleImageSelect(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    for (const file of Array.from(files)) {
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
    }
    e.target.value = "";
  }

  const queueCount =
    (bucket?.queues.steering.length ?? 0) + (bucket?.queues.followUp.length ?? 0);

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

        {/* Attachment Thumbnail Rail */}
        {images.length > 0 && (
          <div
            className="flex gap-2 rounded-t-[20px] p-2.5 pb-2"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              borderBottom: "none",
            }}
          >
            {images.map((img, i) => (
              <div key={i} className="relative h-16 w-16 overflow-hidden rounded-xl border border-[var(--border-1)]">
                <img
                  src={`data:${img.mimeType};base64,${img.data}`}
                  alt="attachment"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                  className="absolute top-1 right-1 rounded-full bg-black/60 p-0.5 text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Main Input Box */}
        <div
          className={`relative transition-all ${images.length > 0 ? "rounded-b-[20px]" : "rounded-[22px]"} ${heroMode ? "min-h-[92px]" : ""}`}
          style={{
            background: "var(--bg-input)",
            border: `1px solid ${focused ? "var(--focus-rim)" : "var(--border-2)"}`,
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
            placeholder={isStreaming ? msg.chat.placeholderStreaming : msg.chat.placeholder}
            className="max-h-[180px] min-h-[44px] w-full resize-none bg-transparent py-3 pr-14 pl-4 text-[14px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />

          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
            {isStreaming && (
              <button
                type="button"
                title={msg.chat.stop}
                onClick={() => void abortActiveRun()}
                className="macos-pill-btn flex h-8 w-8 items-center justify-center border hover:bg-[var(--hover-bg)]"
                style={{ borderColor: "var(--border-2)", color: "var(--text-primary)" }}
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            )}
            <button
              type="button"
              title={isStreaming ? (streamBehavior === "steer" ? msg.chat.steer : msg.chat.followUp) : msg.chat.send}
              disabled={!text.trim() && images.length === 0}
              onClick={() => void handleSend()}
              className="macos-pill-btn flex h-8 w-8 items-center justify-center disabled:opacity-35"
              style={{
                background: "var(--accent)",
                color: "var(--accent-text)",
                boxShadow: "0 2px 6px rgba(224, 118, 103, 0.28)",
              }}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Transparent Toolbar */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px]">
          <div className="flex items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImageSelect}
            />
            <button
              type="button"
              title={msg.chat.attachImage}
              onClick={() => fileRef.current?.click()}
              className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 opacity-80 hover:bg-[var(--hover-bg)] hover:opacity-100"
              style={{ color: "var(--text-secondary)" }}
            >
              <ImagePlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="/commands"
              onClick={() => {
                setText((prev) => (prev.startsWith("/") ? prev : "/" + prev));
                textareaRef.current?.focus();
              }}
              className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 opacity-80 hover:bg-[var(--hover-bg)] hover:opacity-100"
              style={{ color: "var(--text-secondary)" }}
            >
              <Slash className="h-3.5 w-3.5" />
            </button>

            {isStreaming && (
              <div
                className="ml-1 inline-flex rounded-full p-0.5 text-[11px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <button
                  type="button"
                  onClick={() => setStreamBehavior("steer")}
                  className="rounded-full px-2.5 py-0.5"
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
                  className="rounded-full px-2.5 py-0.5"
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

          <div className="relative flex items-center gap-1">
            {activeSessionId && typeof contextPercent === "number" && (
              <button
                type="button"
                title={msg.chat.compactContext}
                onClick={() => void compactActiveSession()}
                className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 text-[11px] tabular-nums opacity-80 hover:bg-[var(--hover-bg)] hover:opacity-100"
                style={{ color: "var(--text-secondary)" }}
              >
                <Minimize2 className="h-3 w-3" />
                <span>{formatMsg(msg.chat.contextUsed, { percent: Math.round(contextPercent) })}</span>
              </button>
            )}

            {/* Thinking Level Picker */}
            <div ref={thinkingPickerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setThinkingMenuOpen((v) => !v);
                  setModelPickerOpen(false);
                }}
                className="macos-pill-btn flex h-7 items-center gap-1 px-2.5 opacity-85 hover:bg-[var(--hover-bg)] hover:opacity-100"
                style={{
                  color:
                    currentThinking === "high" || currentThinking === "xhigh" || currentThinking === "max"
                      ? "var(--pi-gold-ink)"
                      : "var(--text-secondary)",
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {msg.common.thinkingLevels[currentThinking as keyof typeof msg.common.thinkingLevels] ??
                    currentThinking}
                </span>
              </button>

              {thinkingMenuOpen && (
                <div
                  className="macos-glass pic-popover-enter absolute right-0 bottom-9 z-30 w-40 rounded-2xl p-1.5"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {THINKING_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setThinkingMenuOpen(false);
                        void setSessionThinkingLevel(lvl);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                      style={{
                        color: currentThinking === lvl ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <span>{msg.common.thinkingLevels[lvl]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Model Picker */}
            <div ref={modelPickerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setModelPickerOpen((v) => !v);
                  setThinkingMenuOpen(false);
                }}
                className="macos-pill-btn flex h-7 max-w-[240px] items-center gap-1.5 px-2.5 font-medium opacity-90 hover:bg-[var(--hover-bg)] hover:opacity-100"
                style={{ color: "var(--text-primary)" }}
              >
                <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                <span className="truncate">
                  {currentModel ? `${currentModel.name || currentModel.id}` : msg.chat.modelSelect}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
              </button>

              {modelPickerOpen && (
                <div
                  className="macos-glass pic-popover-enter absolute right-0 bottom-9 z-30 flex max-h-80 w-80 flex-col overflow-hidden rounded-2xl"
                  style={{
                    background: "var(--bg-overlay)",
                    border: "1px solid var(--border-2)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="p-2" style={{ borderBottom: "0.5px solid var(--border-1)" }}>
                    <input
                      autoFocus
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder={msg.common.filterModels}
                      className="w-full rounded-xl px-3 py-1.5 text-[12px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-1)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto p-1.5">
                    {groupedModels.length === 0 ? (
                      <div className="p-3 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                        {models.length === 0 ? msg.common.noModels : msg.common.noMatches}
                      </div>
                    ) : (
                      groupedModels.map(([provider, list]) => (
                        <div key={provider} className="mb-2">
                          <div
                            className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {provider}
                          </div>
                          {list.map((m) => {
                            const selected =
                              currentModel?.provider === m.provider && currentModel?.id === m.id;
                            return (
                              <button
                                key={`${m.provider}/${m.id}`}
                                type="button"
                                onClick={() => {
                                  setModelPickerOpen(false);
                                  void setSessionModel(m.provider, m.id);
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                                style={{
                                  color: selected ? "var(--accent)" : "var(--text-primary)",
                                  background: selected ? "var(--accent-tint)" : undefined,
                                }}
                              >
                                <span className="truncate">{m.name || m.id}</span>
                                {m.contextWindow && (
                                  <span className="ml-2 shrink-0 text-[10px] tabular-nums opacity-65">
                                    {Math.round(m.contextWindow / 1000)}k
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
