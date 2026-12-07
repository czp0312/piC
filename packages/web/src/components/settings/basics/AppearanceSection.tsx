import { useState } from "react";
import { Check, Download, Plus, Trash2, Upload, X } from "lucide-react";
import type { ThemeMode, ThemeScheme } from "@pic/protocol";
import { BUILTIN_THEMES } from "../../../lib/themes.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard, SettingsRow, ToggleSwitch } from "../../common/BrandMark.js";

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl"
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
              { label: "Light", bg: canvasLight, fg: textLight, code: codeLight },
              { label: "Dark", bg: canvasDark, fg: textDark, code: codeDark },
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
                  <span>{sp.label} Preview</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] text-white"
                    style={{ background: accent }}
                  >
                    Accent
                  </span>
                </div>
                <p className="mt-2 text-[12px] opacity-85" style={{ fontFamily: "var(--font-prose)" }}>
                  Claude-inspired editorial prose with crisp hierarchy.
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
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[12px]"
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

            <label
              className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <span>{msg.settings.appearance.edgeStyle}</span>
              <select
                value={edges}
                onChange={(e) => setEdges(e.target.value as "highlight" | "surface")}
                className="bg-transparent text-[11px] outline-none"
              >
                <option value="highlight">Highlight</option>
                <option value="surface">Surface</option>
              </select>
            </label>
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

  function handleImportTheme() {
    const json = window.prompt("Paste exported theme JSON:");
    if (!json) return;
    try {
      const parsed = JSON.parse(json) as ThemeScheme;
      if (!parsed.accent || !parsed.canvasLight || !parsed.canvasDark) {
        throw new Error("Invalid theme JSON");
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
      pushToast(err instanceof Error ? err.message : "Invalid JSON", "error");
    }
  }

  return (
    <div className="space-y-4">
      <SettingsCard title={msg.settings.sections.appearance}>
        <SettingsRow label={msg.settings.appearance.mode}>
          <div
            className="inline-flex rounded-lg p-0.5 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
          >
            {(
              [
                { id: "system", label: msg.settings.appearance.modeSystem },
                { id: "light", label: msg.settings.appearance.modeLight },
                { id: "dark", label: msg.settings.appearance.modeDark },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateAppSettings({ themeMode: opt.id as ThemeMode })}
                className="rounded-md px-3 py-1 font-medium"
                style={{
                  background:
                    appSettings.themeMode === opt.id ? "var(--bg-overlay)" : "transparent",
                  color:
                    appSettings.themeMode === opt.id
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.homeLayout}>
          <select
            value={appSettings.homeLayout}
            onChange={(e) =>
              void updateAppSettings({ homeLayout: e.target.value as "studio" | "classic" })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="studio">Studio</option>
            <option value="classic">Classic Editorial</option>
          </select>
        </SettingsRow>

        <SettingsRow label={msg.settings.appearance.motion}>
          <select
            value={appSettings.motion}
            onChange={(e) =>
              void updateAppSettings({ motion: e.target.value as "full" | "reduced" })
            }
            className="rounded-lg px-3 py-1.5 text-[13px] outline-none"
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-2)",
              color: "var(--text-primary)",
            }}
          >
            <option value="full">{msg.settings.appearance.motionFull}</option>
            <option value="reduced">{msg.settings.appearance.motionReduced}</option>
          </select>
        </SettingsRow>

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
                  <span className="truncate text-[13px] font-semibold">{theme.name}</span>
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
