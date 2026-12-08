import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Cpu, Search, Sparkles } from "lucide-react";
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
  models,
  specialOptions = [],
  placement = "bottom",
  className = "",
}: {
  value: string;
  onSelect: (spec: string, model?: PiModel) => void;
  models: PiModel[];
  specialOptions?: ModelSpecialOption[];
  placement?: "top" | "bottom";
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
            placeholder={msg.common.filterModels}
            className="w-full bg-transparent text-[12px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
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
      <div className="flex h-[300px] min-h-[220px]">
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
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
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
    <div ref={containerRef} className={`relative ${widthClass}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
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

      {open && (
        <div className={`absolute top-10 z-40 ${align === "right" ? "right-0" : "left-0"}`}>
          <TwoColumnModelPanel
            value={value}
            models={models}
            specialOptions={specialOptions}
            onSelect={(spec) => {
              onChange(spec);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
