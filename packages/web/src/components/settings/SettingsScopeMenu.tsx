import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Folder, Globe, Plus, Search } from "lucide-react";
import { useAppStore } from "../../stores/appStore.js";
import {
  GLOBAL_SCOPE_KEY,
  buildProjectScopeKey,
  getParentFolderName,
  getSelectableLocalProjects,
  resolveSettingsScope,
} from "./useSettingsScope.js";

interface MenuCoords {
  placement: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
}

const PROJECT_SEARCH_THRESHOLD = 6;

export interface SettingsScopeMenuProps {
  value: string;
  onChange: (scopeKey: string) => void;
  align?: "left" | "right";
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
}

/**
 * ZCode-inspired Scope & Project picker for Settings.
 * Lets the user switch cleanly between Global (~/.pi/agent) and any local project (.pi).
 */
export function SettingsScopeMenu({
  value,
  onChange,
  align = "right",
  size = "sm",
  className = "",
  disabled = false,
}: SettingsScopeMenuProps) {
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const localProjects = useMemo(() => getSelectableLocalProjects(workspaces), [workspaces]);
  const hasRemoteProjects = useMemo(
    () => workspaces.some((w) => !w.archived && w.hostKind !== "local"),
    [workspaces],
  );
  const resolved = useMemo(() => resolveSettingsScope(value, workspaces), [value, workspaces]);

  const labelCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const proj of localProjects) {
      counts.set(proj.name, (counts.get(proj.name) ?? 0) + 1);
    }
    return counts;
  }, [localProjects]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return localProjects;
    return localProjects.filter(
      (proj) =>
        proj.name.toLowerCase().includes(q) || proj.path.toLowerCase().includes(q),
    );
  }, [localProjects, query]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.min(window.innerWidth - 16, Math.max(rect.width, 288));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 280 && rect.top > 280;

    let left = align === "right" ? rect.right - menuWidth : rect.left;
    if (left + menuWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuWidth - 8);
    }
    if (left < 8) left = 8;

    setCoords(
      openUpward
        ? {
            placement: "top",
            bottom: window.innerHeight - rect.top + 6,
            left,
            minWidth: menuWidth,
          }
        : {
            placement: "bottom",
            top: rect.bottom + 6,
            left,
            minWidth: menuWidth,
          },
    );
  }, [align]);

  useLayoutEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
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
  }, [open]);

  const sizeClasses = size === "sm" ? "h-8 px-2.5 text-[12px]" : "h-9 px-3 text-[12.5px]";
  const selectedProj = resolved.selectedProject;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selectedProj ? selectedProj.path : msg.settings.scope.globalDesc}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        className={`pic-pressable inline-flex max-w-[220px] items-center justify-between gap-1.5 rounded-xl text-left outline-none hover:bg-[var(--hover-bg)] disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${className}`}
        style={{
          background: "var(--bg-input)",
          border: `1px solid ${open ? "var(--focus-rim)" : "var(--border-2)"}`,
          color: "var(--text-primary)",
        }}
      >
        {selectedProj ? (
          <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
        ) : (
          <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
        )}
        <span className="min-w-0 flex-1 truncate font-medium">
          {selectedProj ? selectedProj.name : msg.settings.scope.global}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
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
            role="listbox"
            className={`macos-glass ${
              coords.placement === "top" ? "pic-popover-up-enter" : "pic-popover-enter"
            } fixed z-[75] w-72 max-w-[calc(100vw-2rem)] rounded-[14px] p-1.5`}
            style={{
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              minWidth: coords.minWidth,
              background: "var(--bg-overlay)",
              border: "1px solid var(--border-2)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {/* Global option */}
            <button
              type="button"
              role="option"
              aria-selected={resolved.scope === "user"}
              onClick={() => {
                onChange(GLOBAL_SCOPE_KEY);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2.5 rounded-[9px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--hover-bg)]"
              style={{
                background: resolved.scope === "user" ? "var(--accent-tint)" : undefined,
                color: resolved.scope === "user" ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Globe className="h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium">
                    {msg.settings.scope.global}
                  </div>
                  <div className="truncate font-mono text-[10.5px]" style={{ color: "var(--text-tertiary)" }}>
                    {msg.settings.scope.globalDesc}
                  </div>
                </div>
              </div>
              {resolved.scope === "user" && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>

            <div className="my-1.5" style={{ borderTop: "0.5px solid var(--divider)" }} />

            {/* Projects section header */}
            <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              <span>{msg.settings.scope.projects}</span>
              <span className="rounded-full px-1.5 py-0.5 text-[10px] tabular-nums" style={{ background: "var(--bg-surface-2)" }}>
                {localProjects.length}
              </span>
            </div>

            {localProjects.length > PROJECT_SEARCH_THRESHOLD && (
              <div className="px-1.5 pb-1.5" onKeyDown={(e) => e.stopPropagation()}>
                <div
                  className="flex items-center gap-1.5 rounded-[9px] px-2.5 py-1"
                  style={{ background: "var(--bg-input)", border: "1px solid var(--border-1)" }}
                >
                  <Search className="h-3 w-3 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={msg.settings.scope.searchProjects}
                    className="w-full bg-transparent text-[12px] outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>
              </div>
            )}

            <div className="max-h-60 space-y-0.5 overflow-y-auto px-0.5">
              {localProjects.length === 0 ? (
                <div className="space-y-2 px-2.5 py-2.5 text-[11.5px]" style={{ color: "var(--text-tertiary)" }}>
                  <div>{msg.settings.scope.noLocalProjects}</div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setAddProjectModalOpen(true);
                    }}
                    className="macos-pill-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--hover-bg)]"
                    style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                  >
                    <Plus className="h-3 w-3" />
                    <span>{msg.settings.scope.addProject}</span>
                  </button>
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="px-2.5 py-2 text-[11.5px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.scope.noMatchingProjects}
                </div>
              ) : (
                filteredProjects.map((proj) => {
                  const optKey = buildProjectScopeKey(proj.id);
                  const isSelected = resolved.scopeKey === optKey;
                  const isActive = proj.id === activeWorkspaceId;
                  const duplicateName = (labelCounts.get(proj.name) ?? 0) > 1;
                  const parentName = duplicateName ? getParentFolderName(proj.path) : null;

                  return (
                    <button
                      key={proj.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      title={proj.path}
                      onClick={() => {
                        onChange(optKey);
                        setOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                      style={{
                        background: isSelected ? "var(--accent-tint)" : undefined,
                        color: isSelected ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <Folder
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          style={{ color: isSelected ? "var(--accent)" : "var(--pi-blue)" }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[12.5px] font-medium">{proj.name}</span>
                            {parentName && (
                              <span
                                className="max-w-[76px] shrink-0 truncate rounded px-1 py-0.2 text-[10px]"
                                style={{ background: "var(--bg-surface-2)", color: "var(--text-tertiary)" }}
                              >
                                {parentName}
                              </span>
                            )}
                            {isActive && (
                              <span
                                className="shrink-0 rounded-full px-1.5 py-0.2 text-[9.5px] font-medium"
                                style={{
                                  background: "var(--pi-blue-tint)",
                                  color: "var(--pi-blue-strong)",
                                }}
                              >
                                {msg.settings.scope.currentBadge}
                              </span>
                            )}
                          </div>
                          <div
                            className="truncate font-mono text-[10.5px]"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {proj.path}
                          </div>
                        </div>
                      </div>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            {hasRemoteProjects && (
              <div
                className="mt-1.5 px-2.5 pt-1.5 text-[10.5px]"
                style={{
                  borderTop: "0.5px solid var(--divider)",
                  color: "var(--text-tertiary)",
                }}
              >
                {msg.settings.scope.localOnlyHint}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
