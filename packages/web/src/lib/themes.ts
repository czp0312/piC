import type { AppSettings, ThemeMode, ThemeScheme } from "@pic/protocol";

export const BUILTIN_THEMES: ThemeScheme[] = [
  {
    id: "claude",
    name: "Pi Claude (Default)",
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
