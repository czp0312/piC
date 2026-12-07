import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Cpu, Search } from "lucide-react";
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
  const [search, setSearch] = useState("");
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        (m.name || "").toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    );
  }, [models, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, PiModel[]>();
    for (const m of filtered) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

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
        <div
          className={`macos-glass pic-popover-enter absolute top-10 z-40 flex max-h-80 w-80 flex-col overflow-hidden rounded-2xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{
            background: "var(--bg-overlay)",
            border: "1px solid var(--border-2)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="p-2" style={{ borderBottom: "0.5px solid var(--border-1)" }}>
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
          </div>

          <div className="flex-1 overflow-y-auto p-1.5">
            {specialOptions.length > 0 && (
              <div className="mb-1.5 space-y-0.5 pb-1.5" style={{ borderBottom: "0.5px solid var(--divider)" }}>
                {specialOptions.map((opt) => {
                  const selected = value === opt.value;
                  return (
                    <button
                      key={opt.value || "__auto__"}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                      style={{
                        background: selected ? "var(--accent-tint)" : undefined,
                        color: selected ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-medium">{opt.label}</div>
                        {opt.note && (
                          <div className="truncate text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                            {opt.note}
                          </div>
                        )}
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {grouped.length === 0 ? (
              <div className="p-3 text-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                {models.length === 0 ? msg.common.noModels : msg.common.noMatches}
              </div>
            ) : (
              grouped.map(([provider, list]) => (
                <div key={provider} className="mb-2">
                  <div
                    className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {provider}
                  </div>
                  {list.map((m) => {
                    const spec = formatModelSpec(m);
                    const selected = value === spec || value === m.id;
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => {
                          onChange(spec);
                          setOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                        style={{
                          background: selected ? "var(--accent-tint)" : undefined,
                          color: selected ? "var(--accent)" : "var(--text-primary)",
                        }}
                      >
                        <span className="min-w-0 truncate">{m.name || m.id}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[10px] tabular-nums opacity-70">
                          {m.input?.includes("image") && (
                            <span className="rounded px-1 py-0.5" style={{ background: "var(--pi-blue-tint)", color: "var(--pi-blue-strong)" }}>
                              {msg.common.imageBadge}
                            </span>
                          )}
                          {m.contextWindow ? `${Math.round(m.contextWindow / 1000)}k` : ""}
                        </span>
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
  );
}
