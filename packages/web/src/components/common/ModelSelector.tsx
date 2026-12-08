import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Cpu, Search, Sparkles, X } from "lucide-react";
import type { PiModel } from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";

export interface ModelSpecialOption {
  value: string;
  label: string;
  note?: string;
}

export function formatModelSpec(model: PiModel): string {
  return `${model.provider}/${model.id}`;
}

export function findModelDisplay(value: string, models: PiModel[]): string {
  if (!value) return "";
  const match = models.find((m) => `${m.provider}/${m.id}` === value || m.id === value);
  if (match) return `${match.name || match.id} · ${match.provider}`;
  return value;
}

const ALL_KEY = "__all__";

/** Shared two-column (Providers | Models) picker panel used in both Composer and Settings. */
export function TwoColumnModelPanel({
  value,
  onSelect,
  onClose,
  models,
  specialOptions = [],
  placement = "bottom",
  maxHeight,
  className = "",
}: {
  value: string;
  onSelect: (spec: string, model?: PiModel) => void;
  onClose?: () => void;
  models: PiModel[];
  specialOptions?: ModelSpecialOption[];
  placement?: "top" | "bottom";
  maxHeight?: number;
  className?: string;
}) {
  const msg = useAppStore((s) => s.messages);
  const [search, setSearch] = useState("");

  const activeProviderFromValue = useMemo(() => {
    const slash = value.indexOf("/");
    if (slash > 0) return value.slice(0, slash);
    const match = models.find((m) => m.id === value);
    return match?.provider;
  }, [value, models]);

  const [selectedProvider, setSelectedProvider] = useState<string>(
    activeProviderFromValue || ALL_KEY,
  );

  const filteredBySearch = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        (m.name || "").toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    );
  }, [models, search]);

  const providerEntries = useMemo(() => {
    const map = new Map<string, PiModel[]>();
    for (const m of filteredBySearch) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return Array.from(map.entries()).toSorted((a, b) => {
      if (a[0] === activeProviderFromValue) return -1;
      if (b[0] === activeProviderFromValue) return 1;
      return a[0].localeCompare(b[0]);
    });
  }, [filteredBySearch, activeProviderFromValue]);

  // If search changes or provider disappears, fall back smoothly to All
  const effectiveProvider = useMemo(() => {
    if (search.trim()) {
      if (selectedProvider !== ALL_KEY && providerEntries.some(([p]) => p === selectedProvider)) {
        return selectedProvider;
      }
      return ALL_KEY;
    }
    if (selectedProvider === ALL_KEY) return ALL_KEY;
    if (providerEntries.some(([p]) => p === selectedProvider)) return selectedProvider;
    return providerEntries[0]?.[0] ?? ALL_KEY;
  }, [search, selectedProvider, providerEntries]);

  const displayedGroups = useMemo(() => {
    if (effectiveProvider === ALL_KEY) return providerEntries;
    return providerEntries.filter(([p]) => p === effectiveProvider);
  }, [effectiveProvider, providerEntries]);

  return (
    <div
      className={`macos-glass ${
        placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
      } flex w-[476px] max-w-[92vw] flex-col overflow-hidden rounded-2xl ${className}`}
      style={{
        background: "var(--bg-overlay)",
        border: "1px solid var(--border-2)",
        boxShadow: "var(--shadow-popover)",
        ...(maxHeight ? { maxHeight } : {}),
      }}
    >
      {/* Search + Special Options Bar */}
      <div className="space-y-1.5 p-2" style={{ borderBottom: "0.5px solid var(--border-1)" }}>
        <div
          className="flex items-center gap-2 rounded-xl px-2.5 py-1.5"
          style={{ background: "var(--bg-input)", border: "1px solid var(--border-1)" }}
        >
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onClose?.();
              } else if (e.key === "Enter") {
                const firstModel = displayedGroups[0]?.[1]?.[0];
                if (firstModel) {
                  e.preventDefault();
                  onSelect(formatModelSpec(firstModel), firstModel);
                }
              }
            }}
            placeholder={msg.common.filterModels}
            className="w-full bg-transparent text-[12px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {search && (
            <button
              type="button"
              title={msg.common.clear}
              onClick={() => setSearch("")}
              className="rounded-full p-0.5 opacity-60 hover:bg-[var(--hover-bg)] hover:opacity-100"
              style={{ color: "var(--text-tertiary)" }}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {specialOptions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {specialOptions.map((opt) => {
              const selected = value === opt.value;
              return (
                <button
                  key={opt.value || "__auto__"}
                  type="button"
                  onClick={() => onSelect(opt.value)}
                  className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--accent-tint)" : "var(--bg-surface-2)",
                    border: `0.5px solid ${selected ? "var(--accent)" : "var(--border-1)"}`,
                    color: selected ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {selected && <Check className="h-3 w-3" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Two-Column Split: Providers Left | Models Right */}
      <div
        className="flex min-h-0 flex-1"
        style={{ height: maxHeight ? Math.max(180, Math.min(300, maxHeight - 60)) : 300 }}
      >
        {/* Left Provider Column */}
        <div
          className="w-[152px] shrink-0 overflow-y-auto p-1.5"
          style={{
            background: "var(--bg-surface-2)",
            borderRight: "0.5px solid var(--divider)",
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedProvider(ALL_KEY)}
            className="mb-0.5 flex w-full items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors hover:bg-[var(--hover-bg)]"
            style={{
              background: effectiveProvider === ALL_KEY ? "var(--bg-overlay)" : undefined,
              color: effectiveProvider === ALL_KEY ? "var(--text-primary)" : "var(--text-secondary)",
              boxShadow: effectiveProvider === ALL_KEY ? "0 1px 2px rgba(0,0,0,0.05)" : undefined,
            }}
          >
            <span className="truncate">{msg.common.allProviders}</span>
            <span
              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums"
              style={{ background: "var(--bg-surface-3)", color: "var(--text-tertiary)" }}
            >
              {filteredBySearch.length}
            </span>
          </button>

          {providerEntries.map(([provider, list]) => {
            const active = effectiveProvider === provider;
            const hasCurrent = provider === activeProviderFromValue;
            return (
              <button
                key={provider}
                type="button"
                onClick={() => setSelectedProvider(provider)}
                className="mb-0.5 flex w-full items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] transition-colors hover:bg-[var(--hover-bg)]"
                style={{
                  background: active ? "var(--bg-overlay)" : undefined,
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
                  fontWeight: active || hasCurrent ? 600 : 400,
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.05)" : undefined,
                }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {hasCurrent && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: "var(--accent)" }}
                    />
                  )}
                  <span className="truncate">{provider}</span>
                </span>
                <span
                  className="shrink-0 text-[10px] tabular-nums"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {list.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Models Column */}
        <div className="min-w-0 flex-1 overflow-y-auto p-1.5">
          {displayedGroups.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {models.length === 0 ? msg.common.noModels : msg.common.noMatches}
            </div>
          ) : (
            displayedGroups.map(([provider, list]) => (
              <div key={provider} className="mb-2 last:mb-0">
                {effectiveProvider === ALL_KEY && (
                  <div
                    className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {provider}
                  </div>
                )}
                {list.map((m) => {
                  const spec = formatModelSpec(m);
                  const selected = value === spec || value === m.id;
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => onSelect(spec, m)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                      style={{
                        background: selected ? "var(--accent-tint)" : undefined,
                        color: selected ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        <span className="truncate font-medium">{m.name || m.id}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[10px] tabular-nums">
                        {m.reasoning && (
                          <Sparkles
                            className="h-3 w-3"
                            style={{ color: "var(--pi-gold-ink)" }}
                          />
                        )}
                        {m.input?.includes("image") && (
                          <span
                            className="rounded px-1 py-0.5"
                            style={{
                              background: "var(--pi-blue-tint)",
                              color: "var(--pi-blue-strong)",
                            }}
                          >
                            {msg.common.imageBadge}
                          </span>
                        )}
                        {m.contextWindow ? (
                          <span style={{ color: "var(--text-tertiary)" }}>
                            {Math.round(m.contextWindow / 1000)}k
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ModelSelector({
  value,
  onChange,
  models,
  specialOptions = [],
  placeholder,
  align = "right",
  widthClass = "w-64",
}: {
  value: string;
  onChange: (nextValue: string) => void;
  models: PiModel[];
  specialOptions?: ModelSpecialOption[];
  placeholder?: string;
  align?: "left" | "right";
  widthClass?: string;
}) {
  const msg = useAppStore((s) => s.messages);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    placement: "top" | "bottom";
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelWidth = Math.min(476, Math.max(280, window.innerWidth - 16));
    const panelHeight = 368;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < panelHeight && rect.top > spaceBelow;

    let left = align === "right" ? rect.right - panelWidth : rect.left;
    if (left + panelWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - panelWidth - 8);
    }
    if (left < 8) {
      left = 8;
    }

    setCoords(
      openUpward
        ? { placement: "top", bottom: window.innerHeight - rect.top + 6, left }
        : { placement: "bottom", top: rect.bottom + 6, left },
    );
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    const onGlobalClose = (e: Event) => {
      const detail = (e as CustomEvent<{ source?: string }>).detail;
      if (detail?.source !== "model-selector") {
        setOpen(false);
      }
    };
    window.addEventListener("pic:close-popovers", onGlobalClose);
    return () => window.removeEventListener("pic:close-popovers", onGlobalClose);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onResize = () => setOpen(false);

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const activeSpecial = specialOptions.find((opt) => opt.value === value);
  const resolvedPlaceholder = placeholder ?? msg.common.selectModel;
  const displayLabel = activeSpecial
    ? activeSpecial.label
    : value
      ? findModelDisplay(value, models)
      : resolvedPlaceholder;

  return (
    <div className={`relative ${widthClass}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              window.dispatchEvent(
                new CustomEvent("pic:close-popovers", { detail: { source: "model-selector" } }),
              );
            }
            return next;
          });
        }}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[12.5px] transition-colors hover:bg-[var(--hover-bg)]"
        style={{
          background: "var(--bg-input)",
          border: `1px solid ${open ? "var(--focus-rim)" : "var(--border-2)"}`,
          color: "var(--text-primary)",
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Cpu
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: value === "off" ? "var(--text-tertiary)" : "var(--pi-blue)" }}
          />
          <span className="truncate font-medium">{displayLabel}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[70]"
            style={{
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
            }}
          >
            <TwoColumnModelPanel
              placement={coords.placement}
              value={value}
              models={models}
              specialOptions={specialOptions}
              onClose={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              onSelect={(spec) => {
                onChange(spec);
                setOpen(false);
                triggerRef.current?.focus();
              }}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
