import type { AppSettings, ThemeMode, ThemeScheme } from "@pic/protocol";

export interface FontPreset {
  id: string;
  stack: string;
  proseStack?: string;
}

export const UI_FONT_PRESETS: FontPreset[] = [
  { id: "system", stack: "" },
  {
    id: "inter",
    stack:
      '"Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif',
    proseStack:
      '"Newsreader", "Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", serif',
  },
  {
    id: "pingfang",
    stack:
      '"PingFang SC", "Hiragino Sans GB", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    proseStack: '"PingFang SC", "Songti SC", "Noto Serif SC", Georgia, serif',
  },
  {
    id: "noto-sans-sc",
    stack: '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    proseStack: '"Noto Serif SC", "Source Han Serif SC", "Noto Sans SC", Georgia, serif',
  },
  {
    id: "microsoft-yahei",
    stack: '"Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", sans-serif',
    proseStack: '"Microsoft YaHei UI", "Microsoft YaHei", Georgia, serif',
  },
  {
    id: "harmony-sans",
    stack: '"HarmonyOS Sans SC", "HarmonyOS Sans", "PingFang SC", "Microsoft YaHei", sans-serif',
    proseStack: '"HarmonyOS Sans SC", "HarmonyOS Sans", Georgia, serif',
  },
  {
    id: "serif-prose",
    stack: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    proseStack: '"Newsreader", "Noto Serif SC", "Source Han Serif SC", Georgia, serif',
  },
];

export const CODE_FONT_PRESETS: FontPreset[] = [
  { id: "system", stack: "" },
  { id: "jetbrains-mono", stack: '"JetBrains Mono", "Fira Code", Consolas, monospace' },
  { id: "fira-code", stack: '"Fira Code", "JetBrains Mono", Consolas, monospace' },
  { id: "cascadia-code", stack: '"Cascadia Code", "Cascadia Mono", Consolas, monospace' },
  { id: "maple-mono", stack: '"Maple Mono NF", "Maple Mono", "JetBrains Mono", monospace' },
  { id: "sf-mono", stack: '"SF Mono", Menlo, Monaco, Consolas, monospace' },
  { id: "consolas", stack: 'Consolas, "Courier New", monospace' },
];

const DEFAULT_UI_FALLBACK =
  '"Inter", "Noto Sans SC", "Source Han Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const DEFAULT_PROSE_FALLBACK =
  '"Newsreader", "Georgia", "Noto Serif", "Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", serif';
const DEFAULT_MONO_FALLBACK =
  '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, "Liberation Mono", Menlo, monospace';

function sanitizeCustomFontName(raw: string): string {
  return raw.replace(/[;"'{}<>\\]/g, "").trim();
}

export function resolveFontStack(
  kind: "ui" | "code",
  value: string,
): { sans?: string; prose?: string; mono?: string } {
  const clean = value?.trim() || "system";
  if (clean === "system" || clean === "__custom__") return {};

  if (kind === "ui") {
    const preset = UI_FONT_PRESETS.find((p) => p.id === clean);
    if (preset && preset.stack) {
      return { sans: preset.stack, prose: preset.proseStack || preset.stack };
    }
    const custom = sanitizeCustomFontName(clean);
    if (!custom) return {};
    return {
      sans: `"${custom}", ${DEFAULT_UI_FALLBACK}`,
      prose: `"${custom}", ${DEFAULT_PROSE_FALLBACK}`,
    };
  }

  const preset = CODE_FONT_PRESETS.find((p) => p.id === clean);
  if (preset && preset.stack) {
    return { mono: preset.stack };
  }
  const custom = sanitizeCustomFontName(clean);
  if (!custom) return {};
  return {
    mono: `"${custom}", ${DEFAULT_MONO_FALLBACK}`,
  };
}

export const BUILTIN_THEMES: ThemeScheme[] = [
  {
    id: "claude",
    name: "Warm Paper",
    builtin: true,
    accent: "#e07667",
    canvasLight: "#fcfbfa",
    canvasDark: "#1f1e1c",
    textLight: "#1f1d1b",
    textDark: "#faf8f6",
    codeLight: "#f7f4f1",
    codeDark: "#1b1a18",
    edges: "highlight",
  },
  {
    id: "parchment",
    name: "Parchment",
    builtin: true,
    accent: "#b5673a",
    canvasLight: "#f7f1e3",
    canvasDark: "#1d1a16",
    textLight: "#1c160d",
    textDark: "#fbf6ec",
    codeLight: "#f2ead8",
    codeDark: "#231f1a",
    edges: "highlight",
  },
  {
    id: "dusk",
    name: "Dusk Violet",
    builtin: true,
    accent: "#7f5ee0",
    canvasLight: "#faf8ff",
    canvasDark: "#16141e",
    textLight: "#14121b",
    textDark: "#f9f7ff",
    codeLight: "#f4f1fc",
    codeDark: "#1f1b2b",
    edges: "surface",
  },
  {
    id: "forest",
    name: "Forest Sage",
    builtin: true,
    accent: "#388566",
    canvasLight: "#f7fbf8",
    canvasDark: "#141916",
    textLight: "#101612",
    textDark: "#f4fbf7",
    codeLight: "#eff6f1",
    codeDark: "#1c2420",
    edges: "surface",
  },
  {
    id: "deepseek",
    name: "Cobalt Slate",
    builtin: true,
    accent: "#4d6bfe",
    canvasLight: "#fbfcff",
    canvasDark: "#13161e",
    textLight: "#131418",
    textDark: "#f4f7ff",
    codeLight: "#f4f6fc",
    codeDark: "#1b202b",
    edges: "surface",
  },
];

export function resolveEffectiveMode(mode: ThemeMode): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function applyThemeToDocument(settings: AppSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const effectiveMode = resolveEffectiveMode(settings.themeMode);
  root.dataset.mode = effectiveMode;
  root.style.colorScheme = effectiveMode;
  root.dataset.motion = settings.motion;
  root.style.setProperty("--font-scale", String(settings.fontScale || 1));
  root.style.setProperty("--code-font-size", `${settings.codeFontSize || 13}px`);

  const uiFonts = resolveFontStack("ui", settings.uiFontFamily || "system");
  if (uiFonts.sans) {
    root.style.setProperty("--font-sans", uiFonts.sans);
  } else {
    root.style.removeProperty("--font-sans");
  }
  if (uiFonts.prose) {
    root.style.setProperty("--font-prose", uiFonts.prose);
  } else {
    root.style.removeProperty("--font-prose");
  }

  const codeFonts = resolveFontStack("code", settings.codeFontFamily || "system");
  if (codeFonts.mono) {
    root.style.setProperty("--font-mono", codeFonts.mono);
  } else {
    root.style.removeProperty("--font-mono");
  }

  const custom = settings.customThemes.find((t) => t.id === settings.themeId);
  if (custom) {
    root.dataset.customTheme = "true";
    root.dataset.edges = custom.edges;
    root.dataset.theme = "custom";
    root.style.setProperty("--seed-accent", custom.accent);
    root.style.setProperty("--seed-canvas-light", custom.canvasLight);
    root.style.setProperty("--seed-canvas-dark", custom.canvasDark);
    root.style.setProperty("--seed-text-light", custom.textLight);
    root.style.setProperty("--seed-text-dark", custom.textDark);
    root.style.setProperty("--seed-code-light", custom.codeLight);
    root.style.setProperty("--seed-code-dark", custom.codeDark);
  } else {
    delete root.dataset.customTheme;
    delete root.dataset.edges;
    root.dataset.theme = BUILTIN_THEMES.some((t) => t.id === settings.themeId)
      ? settings.themeId
      : "claude";
  }
}
