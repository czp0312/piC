import { useState } from "react";
import { Check, Download, EyeOff, Plus, Trash2, Upload, X } from "lucide-react";
import type { ContextIndicatorStyle, ThemeMode, ThemeScheme } from "@pic/protocol";
import { BUILTIN_THEMES, CODE_FONT_PRESETS, UI_FONT_PRESETS } from "../../../lib/themes.js";
import { useAppStore } from "../../../stores/appStore.js";
import { ContextMeterGraphic } from "../../chat/ContextMeter.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

function ThemeEditorModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: ThemeScheme;
  onClose: () => void;
  onSave: (scheme: ThemeScheme) => void;
}) {
  const msg = useAppStore((s) => s.messages);
  const [name, setName] = useState(initial?.name ?? "My Custom Theme");
  const [accent, setAccent] = useState(initial?.accent ?? "#d97757");
  const [canvasLight, setCanvasLight] = useState(initial?.canvasLight ?? "#ffffff");
  const [canvasDark, setCanvasDark] = useState(initial?.canvasDark ?? "#191919");
  const [textLight, setTextLight] = useState(initial?.textLight ?? "#161616");
  const [textDark, setTextDark] = useState(initial?.textDark ?? "#fdfdfd");
  const [codeLight, setCodeLight] = useState(initial?.codeLight ?? "#fafafa");
  const [codeDark, setCodeDark] = useState(initial?.codeDark ?? "#212121");
  const [edges, setEdges] = useState<"highlight" | "surface">(initial?.edges ?? "highlight");

  const handleSave = () => {
    onSave({
      id: initial?.id && !initial.builtin ? initial.id : `custom-${Date.now().toString(36)}`,
      name: name.trim() || "Custom Theme",
      builtin: false,
      accent,
      canvasLight,
      canvasDark,
      textLight,
      textDark,
      codeLight,
      codeDark,
      edges,
    });
  };

  return (
    <div
      className="pic-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        className="pic-modal-enter w-full max-w-2xl overflow-hidden rounded-2xl"
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-2)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: "0.5px solid var(--border-1)" }}
        >
          <h3 className="text-[15px] font-semibold">{msg.settings.appearance.themeEditorTitle}</h3>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--hover-bg)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg px-3 py-2 text-[14px] font-medium outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          />

          {/* Live Light & Dark Specimen Cards */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: msg.settings.appearance.previewLight, bg: canvasLight, fg: textLight, code: codeLight },
              { label: msg.settings.appearance.previewDark, bg: canvasDark, fg: textDark, code: codeDark },
            ].map((sp) => (
              <div
                key={sp.label}
                className="rounded-xl p-3.5"
                style={{
                  background: sp.bg,
                  color: sp.fg,
                  border: "1px solid rgba(128,128,128,0.25)",
                }}
              >
                <div className="flex items-center justify-between text-[12px] font-semibold">
                  <span>{sp.label}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] text-white"
                    style={{ background: accent }}
                  >
                    {msg.settings.appearance.previewAccent}
                  </span>
                </div>
                <p className="mt-2 text-[12px] opacity-85" style={{ fontFamily: "var(--font-prose)" }}>
                  {msg.settings.appearance.previewProse}
                </p>
                <pre
                  className="mt-2 rounded-lg p-2 font-mono text-[11px]"
                  style={{ background: sp.code }}
                >
                  {`const pi = "ready";`}
                </pre>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: msg.settings.appearance.accentSeed, val: accent, set: setAccent },
              { label: msg.settings.appearance.canvasLight, val: canvasLight, set: setCanvasLight },
              { label: msg.settings.appearance.canvasDark, val: canvasDark, set: setCanvasDark },
              { label: msg.settings.appearance.textLight, val: textLight, set: setTextLight },
              { label: msg.settings.appearance.textDark, val: textDark, set: setTextDark },
              { label: msg.settings.appearance.codeLight, val: codeLight, set: setCodeLight },
              { label: msg.settings.appearance.codeDark, val: codeDark, set: setCodeDark },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center justify-between rounded-xl px-2.5 py-2 text-[12px]"
                style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
              >
                <span className="truncate">{item.label}</span>
                <input
                  type="color"
                  value={item.val}
                  onChange={(e) => item.set(e.target.value)}
                  className="h-6 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            ))}

            <div
              className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <span className="truncate">{msg.settings.appearance.edgeStyle}</span>
              <SelectDropdown<"highlight" | "surface">
                value={edges}
                onChange={setEdges}
                size="sm"
                align="right"
                className="w-24"
                options={[
                  { value: "highlight", label: msg.settings.appearance.edgeHighlight },
                  { value: "surface", label: msg.settings.appearance.edgeSurface },
                ]}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3.5 py-1.5 text-[13px]"
              style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
            >
              {msg.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg px-4 py-1.5 text-[13px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              {msg.settings.appearance.saveTheme}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppearanceSection() {
  const msg = useAppStore((s) => s.messages);
  const appSettings = useAppStore((s) => s.appSettings);
  const updateAppSettings = useAppStore((s) => s.updateAppSettings);
  const pushToast = useAppStore((s) => s.pushToast);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState<ThemeScheme | undefined>(undefined);

  const allThemes = [...BUILTIN_THEMES, ...appSettings.customThemes];
  const isCustomUiFont =
    Boolean(appSettings.uiFontFamily) &&
    appSettings.uiFontFamily !== "system" &&
    !UI_FONT_PRESETS.some((p) => p.id === appSettings.uiFontFamily);
  const isCustomCodeFont =
    Boolean(appSettings.codeFontFamily) &&
    appSettings.codeFontFamily !== "system" &&
    !CODE_FONT_PRESETS.some((p) => p.id === appSettings.codeFontFamily);

  const uiPresetLabel = (id: string): string => {
    const p = msg.settings.appearance.fontPresets;
    switch (id) {
      case "inter":
        return p.inter;
      case "pingfang":
        return p.pingfang;
      case "noto-sans-sc":
        return p.notoSansSc;
      case "microsoft-yahei":
        return p.microsoftYahei;
      case "harmony-sans":
        return p.harmonySans;
      case "serif-prose":
        return p.serifProse;
      default:
        return p.system;
    }
  };

  const codePresetLabel = (id: string): string => {
    const p = msg.settings.appearance.fontPresets;
    switch (id) {
      case "jetbrains-mono":
        return p.jetbrainsMono;
      case "fira-code":
        return p.firaCode;
      case "cascadia-code":
        return p.cascadiaCode;
      case "maple-mono":
        return p.mapleMono;
      case "sf-mono":
        return p.sfMono;
      case "consolas":
        return p.consolas;
      default:
        return p.system;
    }
  };

  function handleImportTheme() {
    const json = window.prompt(msg.settings.appearance.importPrompt);
    if (!json) return;
    try {
      const parsed = JSON.parse(json) as ThemeScheme;
      if (!parsed.accent || !parsed.canvasLight || !parsed.canvasDark) {
        throw new Error(msg.settings.appearance.invalidJson);
      }
      const nextTheme: ThemeScheme = {
        ...parsed,
        id: `custom-${Date.now().toString(36)}`,
        builtin: false,
      };
      void updateAppSettings({
        customThemes: [...appSettings.customThemes, nextTheme],
        themeId: nextTheme.id,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : msg.settings.appearance.invalidJson, "error");
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.appearance}>
        <SettingsRow label={msg.settings.appearance.mode}>
          <SegmentedControl<ThemeMode>
            value={appSettings.themeMode}
            onChange={(mode) => void updateAppSettings({ themeMode: mode })}
            options={[
              { value: "system", label: msg.settings.appearance.modeSystem },
              { value: "light", label: msg.settings.appearance.modeLight },
              { value: "dark", label: msg.settings.appearance.modeDark },
            ]}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.homeLayout}>
          <SelectDropdown<"studio" | "classic">
            value={appSettings.homeLayout}
            onChange={(v) => void updateAppSettings({ homeLayout: v })}
            align="right"
            className="w-40"
            options={[
              { value: "studio", label: msg.settings.appearance.layoutStudio },
              { value: "classic", label: msg.settings.appearance.layoutClassic },
            ]}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.motion}>
          <SelectDropdown<"full" | "reduced">
            value={appSettings.motion}
            onChange={(v) => void updateAppSettings({ motion: v })}
            align="right"
            className="w-40"
            options={[
              { value: "full", label: msg.settings.appearance.motionFull },
              { value: "reduced", label: msg.settings.appearance.motionReduced },
            ]}
          />
        </SettingsRow>

        <SettingsRow
          label={msg.settings.appearance.uiFont}
          description={msg.settings.appearance.uiFontDesc}
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isCustomUiFont && (
              <input
                value={appSettings.uiFontFamily === "__custom__" ? "" : appSettings.uiFontFamily}
                onChange={(e) =>
                  void updateAppSettings({ uiFontFamily: e.target.value || "__custom__" })
                }
                placeholder={msg.settings.appearance.fontCustomPlaceholder}
                className="w-48 rounded-xl px-2.5 py-1.5 text-[12px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            )}
            <SelectDropdown<string>
              value={isCustomUiFont ? "__custom__" : (appSettings.uiFontFamily || "system")}
              onChange={(v) =>
                void updateAppSettings({ uiFontFamily: v === "__custom__" ? "__custom__" : v })
              }
              align="right"
              className="w-48"
              options={[
                ...UI_FONT_PRESETS.map((p) => ({ value: p.id, label: uiPresetLabel(p.id) })),
                { value: "__custom__", label: msg.settings.appearance.fontCustom },
              ]}
            />
          </div>
        </SettingsRow>

        <SettingsRow
          label={msg.settings.appearance.codeFont}
          description={msg.settings.appearance.codeFontDesc}
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isCustomCodeFont && (
              <input
                value={appSettings.codeFontFamily === "__custom__" ? "" : appSettings.codeFontFamily}
                onChange={(e) =>
                  void updateAppSettings({ codeFontFamily: e.target.value || "__custom__" })
                }
                placeholder={msg.settings.appearance.fontCustomPlaceholder}
                className="w-48 rounded-xl px-2.5 py-1.5 font-mono text-[12px] outline-none"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-2)",
                  color: "var(--text-primary)",
                }}
              />
            )}
            <SelectDropdown<string>
              value={isCustomCodeFont ? "__custom__" : (appSettings.codeFontFamily || "system")}
              onChange={(v) =>
                void updateAppSettings({ codeFontFamily: v === "__custom__" ? "__custom__" : v })
              }
              align="right"
              className="w-48"
              options={[
                ...CODE_FONT_PRESETS.map((p) => ({ value: p.id, label: codePresetLabel(p.id) })),
                { value: "__custom__", label: msg.settings.appearance.fontCustom },
              ]}
            />
          </div>
        </SettingsRow>

        <div
          className="my-1.5 rounded-xl px-3.5 py-2.5 text-[12px]"
          style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
        >
          <div className="mb-1 text-[10.5px] font-medium" style={{ color: "var(--text-tertiary)" }}>
            {msg.settings.appearance.fontPreview}
          </div>
          <div style={{ fontFamily: "var(--font-sans)", color: "var(--text-primary)" }}>
            {msg.settings.appearance.fontPreviewUi}
          </div>
          <div
            className="mt-1 truncate"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "var(--code-font-size)",
              color: "var(--text-secondary)",
            }}
          >
            {msg.settings.appearance.fontPreviewCode}
          </div>
        </div>

        <SettingsRow label={`${msg.settings.appearance.fontScale} (${Math.round(appSettings.fontScale * 100)}%)`}>
          <input
            type="range"
            min="0.85"
            max="1.25"
            step="0.05"
            value={appSettings.fontScale}
            onChange={(e) => void updateAppSettings({ fontScale: Number(e.target.value) })}
          />
        </SettingsRow>

        <SettingsRow label={`${msg.settings.appearance.codeFontSize} (${appSettings.codeFontSize}px)`}>
          <input
            type="range"
            min="11"
            max="18"
            step="1"
            value={appSettings.codeFontSize}
            onChange={(e) => void updateAppSettings({ codeFontSize: Number(e.target.value) })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.lineNumbers}>
          <ToggleSwitch
            checked={appSettings.showLineNumbers}
            onChange={(v) => void updateAppSettings({ showLineNumbers: v })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.wrapLines}>
          <ToggleSwitch
            checked={appSettings.wrapCodeLines}
            onChange={(v) => void updateAppSettings({ wrapCodeLines: v })}
          />
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.contextMode}>
          <SegmentedControl<"remaining" | "used">
            value={appSettings.contextIndicatorMode ?? "remaining"}
            onChange={(mode) => void updateAppSettings({ contextIndicatorMode: mode })}
            options={[
              { value: "remaining", label: msg.settings.appearance.contextModeRemaining },
              { value: "used", label: msg.settings.appearance.contextModeUsed },
            ]}
          />
        </SettingsRow>

        <div className="pt-3" style={{ borderTop: "0.5px solid var(--divider)" }}>
          <div className="mb-2.5 text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
            {msg.settings.appearance.contextStyle}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(["ring", "pie", "bar", "pill", "hidden"] as ContextIndicatorStyle[]).map((styleId) => {
              const selected = (appSettings.contextIndicatorStyle ?? "ring") === styleId;
              const styleLabel = msg.settings.appearance.contextStyles[styleId];
              return (
                <button
                  key={styleId}
                  type="button"
                  onClick={() => void updateAppSettings({ contextIndicatorStyle: styleId })}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[11.5px] transition-all hover:bg-[var(--hover-bg)]"
                  style={{
                    background: selected ? "var(--accent-tint)" : "var(--bg-surface-2)",
                    border: `1.5px solid ${selected ? "var(--accent)" : "var(--border-1)"}`,
                    color: selected ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  <div className="flex h-6 items-center justify-center">
                    {styleId === "hidden" ? (
                      <EyeOff className="h-3.5 w-3.5 opacity-60" />
                    ) : (
                      <ContextMeterGraphic
                        usedPercent={36}
                        styleVariant={styleId}
                        mode={appSettings.contextIndicatorMode ?? "remaining"}
                      />
                    )}
                  </div>
                  <span className="font-medium">{styleLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </SettingsCard>

      {/* Theme Cards */}
      <SettingsCard
        title={msg.settings.appearance.themesTitle}
        actions={
          <>
            <button
              type="button"
              onClick={handleImportTheme}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{msg.settings.appearance.importTheme}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTheme(undefined);
                setEditorOpen(true);
              }}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.settings.appearance.createTheme}</span>
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {allThemes.map((theme) => {
            const active = appSettings.themeId === theme.id;
            const builtinMap = msg.settings.appearance.builtinThemes as Record<string, string>;
            const displayName = builtinMap[theme.id] ?? theme.name;
            return (
              <div
                key={theme.id}
                onClick={() => void updateAppSettings({ themeId: theme.id })}
                className="cursor-pointer rounded-xl p-3 transition-all"
                style={{
                  background: "var(--bg-surface-2)",
                  border: `1.5px solid ${active ? "var(--accent)" : "var(--border-1)"}`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold">{displayName}</span>
                  {active && <Check className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />}
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {[theme.accent, theme.canvasLight, theme.canvasDark, theme.textLight, theme.textDark].map(
                    (c, idx) => (
                      <span
                        key={idx}
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ background: c }}
                      />
                    ),
                  )}
                </div>
                <div className="mt-2.5 flex items-center justify-end gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
                      pushToast(msg.common.copied, "info");
                    }}
                    className="flex items-center gap-1 opacity-75 hover:opacity-100"
                  >
                    <Download className="h-3 w-3" />
                    <span>{msg.settings.appearance.exportTheme}</span>
                  </button>
                  {!theme.builtin && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTheme(theme);
                          setEditorOpen(true);
                        }}
                        className="opacity-75 hover:opacity-100"
                      >
                        {msg.common.edit}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = appSettings.customThemes.filter((t) => t.id !== theme.id);
                          void updateAppSettings({
                            customThemes: next,
                            themeId: active ? "claude" : appSettings.themeId,
                          });
                        }}
                        className="opacity-75 hover:opacity-100"
                        style={{ color: "var(--status-error)" }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SettingsCard>

      {editorOpen && (
        <ThemeEditorModal
          initial={editingTheme}
          onClose={() => setEditorOpen(false)}
          onSave={(scheme) => {
            const exists = appSettings.customThemes.some((t) => t.id === scheme.id);
            const next = exists
              ? appSettings.customThemes.map((t) => (t.id === scheme.id ? scheme : t))
              : [...appSettings.customThemes, scheme];
            void updateAppSettings({ customThemes: next, themeId: scheme.id });
            setEditorOpen(false);
          }}
        />
      )}
    </div>
  );
}
