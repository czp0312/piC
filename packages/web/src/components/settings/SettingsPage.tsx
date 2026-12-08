import { Suspense, lazy, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bot,
  Brain,
  Cpu,
  Globe,
  Info,
  Keyboard,
  Monitor,
  Package,
  Palette,
  Plug,
  Search,
  Server,
  Settings,
  Slash,
  Sliders,
  Smartphone,
  Sparkles,
  Wand2,
  Webhook,
  Wrench,
} from "lucide-react";
import { useAppStore, type SettingsCategoryId, type SettingsSectionId } from "../../stores/appStore.js";
import { ArchivedSection } from "./basics/ArchivedSection.js";
import { GeneralSection } from "./basics/GeneralSection.js";
import { MobileSection } from "./basics/MobileSection.js";
import { AppearanceSection } from "./basics/AppearanceSection.js";
import { ModelsSection } from "./basics/ModelsSection.js";
import { BrowserControlSection } from "./basics/BrowserControlSection.js";
import { ComputerControlSection } from "./basics/ComputerControlSection.js";
import { RemoteDevicesSection } from "./basics/RemoteDevicesSection.js";
import { ShortcutsSection } from "./basics/ShortcutsSection.js";
import { PersonalizationSection } from "./agent/PersonalizationSection.js";
import { BehaviorToolsSection } from "./agent/BehaviorToolsSection.js";
import { MemorySection } from "./agent/MemorySection.js";
import { SubagentsSection } from "./agent/SubagentsSection.js";
import { PluginsSection } from "./agent/PluginsSection.js";
import { McpSection } from "./agent/McpSection.js";
import { SkillsSection } from "./agent/SkillsSection.js";
import { CommandsSection } from "./agent/CommandsSection.js";
import { HooksSection } from "./agent/HooksSection.js";
import { AboutSection } from "./about/AboutSection.js";

const TokenStatsSection = lazy(() =>
  import("./stats/TokenStatsSection.js").then((m) => ({ default: m.TokenStatsSection })),
);
const ToolStatsSection = lazy(() =>
  import("./stats/ToolStatsSection.js").then((m) => ({ default: m.ToolStatsSection })),
);

interface SectionDef {
  id: SettingsSectionId;
  category: SettingsCategoryId;
  icon: ComponentType<{ className?: string }>;
}

const SECTIONS: SectionDef[] = [
  // Category 1: Basics
  { id: "general", category: "basics", icon: Settings },
  { id: "appearance", category: "basics", icon: Palette },
  { id: "models", category: "basics", icon: Cpu },
  { id: "archived", category: "basics", icon: Archive },
  { id: "browser", category: "basics", icon: Globe },
  { id: "computer", category: "basics", icon: Monitor },
  { id: "remote", category: "basics", icon: Server },
  { id: "mobile", category: "basics", icon: Smartphone },
  { id: "shortcuts", category: "basics", icon: Keyboard },
  // Category 2: Agent Capabilities
  { id: "personalization", category: "agent", icon: Sparkles },
  { id: "behavior", category: "agent", icon: Sliders },
  { id: "memory", category: "agent", icon: Brain },
  { id: "subagents", category: "agent", icon: Bot },
  { id: "plugins", category: "agent", icon: Package },
  { id: "mcp", category: "agent", icon: Plug },
  { id: "skills", category: "agent", icon: Wand2 },
  { id: "commands", category: "agent", icon: Slash },
  { id: "hooks", category: "agent", icon: Webhook },
  // Category 3: Data & Stats
  { id: "usage", category: "stats", icon: BarChart3 },
  { id: "toolsUsage", category: "stats", icon: Wrench },
  // Category 4: About
  { id: "about", category: "about", icon: Info },
];

export function SettingsPage() {
  const msg = useAppStore((s) => s.messages);
  const activeSection = useAppStore((s) => s.settingsSection);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const openSettings = useAppStore((s) => s.openSettings);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const hasAnyUpdate = Boolean(updateStatus?.app.hasUpdate || updateStatus?.piCli.hasUpdate);

  const [search, setSearch] = useState("");
  const navContainerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasMeasuredRef = useRef(false);
  const [activeIndicator, setActiveIndicator] = useState<{ top: number; height: number } | null>(null);
  const [animateNav, setAnimateNav] = useState(false);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) =>
        s.id.includes(q) ||
        msg.settings.sections[s.id].toLowerCase().includes(q) ||
        msg.settings.categories[s.category].toLowerCase().includes(q),
    );
  }, [search, msg]);

  useLayoutEffect(() => {
    const container = navContainerRef.current;
    const activeBtn = itemRefs.current[activeSection];
    if (!container || !activeBtn) {
      setActiveIndicator(null);
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    setActiveIndicator({
      top: btnRect.top - containerRect.top,
      height: btnRect.height,
    });
    if (hasMeasuredRef.current) {
      setAnimateNav(true);
    } else {
      hasMeasuredRef.current = true;
    }
  }, [activeSection, filteredSections]);

  const currentDef = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0]!;

  const renderBody = () => {
    switch (activeSection) {
      case "general":
        return <GeneralSection />;
      case "mobile":
        return <MobileSection />;
      case "archived":
        return <ArchivedSection />;
      case "appearance":
        return <AppearanceSection />;
      case "models":
        return <ModelsSection />;
      case "browser":
        return <BrowserControlSection />;
      case "computer":
        return <ComputerControlSection />;
      case "remote":
        return <RemoteDevicesSection />;
      case "shortcuts":
        return <ShortcutsSection />;
      case "personalization":
        return <PersonalizationSection />;
      case "behavior":
        return <BehaviorToolsSection />;
      case "memory":
        return <MemorySection />;
      case "subagents":
        return <SubagentsSection />;
      case "plugins":
        return <PluginsSection />;
      case "mcp":
        return <McpSection />;
      case "skills":
        return <SkillsSection />;
      case "commands":
        return <CommandsSection />;
      case "hooks":
        return <HooksSection />;
      case "usage":
        return (
          <Suspense fallback={<div className="py-12 text-center text-[13px] opacity-60">{msg.common.loading}</div>}>
            <TokenStatsSection />
          </Suspense>
        );
      case "toolsUsage":
        return (
          <Suspense fallback={<div className="py-12 text-center text-[13px] opacity-60">{msg.common.loading}</div>}>
            <ToolStatsSection />
          </Suspense>
        );
      case "about":
        return <AboutSection />;
    }
  };

  const categories: SettingsCategoryId[] = ["basics", "agent", "stats", "about"];

  return (
    <div className="macos-floating-panel flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="hairline-b flex h-11 shrink-0 items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-2 text-[13px]">
          <button
            type="button"
            onClick={closeSettings}
            className="macos-pill-btn flex items-center gap-1.5 px-2.5 py-1 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{msg.settings.backToChat}</span>
          </button>
          <span style={{ color: "var(--text-caption)" }}>/</span>
          <span style={{ color: "var(--text-secondary)" }}>
            {msg.settings.categories[currentDef.category]}
          </span>
          <span style={{ color: "var(--text-caption)" }}>/</span>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {msg.settings.sections[activeSection]}
          </span>
        </div>
      </header>

      {/* Body Split */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Settings Nav */}
        <nav
          className="hairline-r flex w-64 shrink-0 flex-col overflow-y-auto p-3"
          style={{ background: "var(--bg-sidebar)" }}
        >
          <div
            className="mb-3 flex items-center gap-2 rounded-xl px-3 py-1.5"
            style={{ background: "var(--bg-input)", border: "1px solid var(--border-1)" }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={msg.settings.searchPlaceholder}
              className="w-full bg-transparent text-[12px] outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <div ref={navContainerRef} className="relative">
            {activeIndicator && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 left-0 rounded-[10px]"
                style={{
                  top: 0,
                  height: activeIndicator.height,
                  transform: `translate3d(0, ${activeIndicator.top}px, 0)`,
                  transitionProperty: animateNav ? "transform, opacity" : "none",
                  transitionDuration: "var(--dur-control, 190ms)",
                  transitionTimingFunction: "var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))",
                  background: "var(--accent-tint)",
                }}
              />
            )}
            {categories.map((cat) => {
              const catItems = filteredSections.filter((s) => s.category === cat);
              if (catItems.length === 0) return null;
              return (
                <div key={cat} className="relative z-10 mb-3">
                  <div
                    className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {msg.settings.categories[cat]}
                  </div>
                  <div className="space-y-0.5">
                    {catItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          ref={(el) => {
                            itemRefs.current[item.id] = el;
                          }}
                          type="button"
                          onClick={() => openSettings(item.id)}
                          className="pic-pressable flex h-8 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] hover:bg-[var(--hover-bg)]"
                          style={{
                            color: active ? "var(--accent)" : "var(--text-secondary)",
                            fontWeight: active ? 600 : 400,
                          }}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{msg.settings.sections[item.id]}</span>
                          {hasAnyUpdate && item.id === "about" && (
                            <span
                              className="ml-auto h-2 w-2 shrink-0 rounded-full"
                              style={{ background: "var(--accent)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </nav>

        {/* Right Section Content */}
        <main className="pic-scroll-stable flex-1 overflow-y-auto p-6">
          <div key={activeSection} className="pic-view-enter mx-auto max-w-4xl">
            {renderBody()}
          </div>
        </main>
      </div>
    </div>
  );
}
