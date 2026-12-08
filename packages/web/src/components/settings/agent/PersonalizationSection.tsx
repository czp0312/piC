import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SettingsScopeMenu } from "../SettingsScopeMenu.js";
import { useSettingsScope } from "../useSettingsScope.js";

type Kind = "AGENTS.md" | "SYSTEM.md" | "APPEND_SYSTEM.md";

export function PersonalizationSection() {
  const msg = useAppStore((s) => s.messages);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const { scopeKey, scope, projectDir, setScopeKey } = useSettingsScope();

  const [kind, setKind] = useState<Kind>("AGENTS.md");
  const [filePath, setFilePath] = useState("");
  const [content, setContent] = useState("");

  const loadFile = useCallback(async () => {
    if (scope === "project" && !projectDir) {
      setContent("");
      setFilePath(msg.settings.personalization.selectProjectFirst);
      return;
    }
    const res = await rpc<{ filePath: string; exists: boolean; content: string }>(
      "resources.readPersonalization",
      { kind, scope, projectDir },
    ).catch(() => ({ filePath: "", exists: false, content: "" }));
    setFilePath(res.filePath);
    setContent(res.content);
  }, [rpc, kind, scope, projectDir, msg.settings.personalization.selectProjectFirst]);

  useEffect(() => {
    void loadFile();
  }, [loadFile]);

  async function handleSave() {
    await rpc("resources.savePersonalization", {
      kind,
      scope,
      content,
      projectDir,
    });
    pushToast(msg.common.saved, "info");
    await loadFile();
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.personalization}
        description={msg.settings.personalization.desc}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SettingsScopeMenu value={scopeKey} onChange={setScopeKey} size="sm" align="right" />
            <button
              type="button"
              onClick={() => void handleSave()}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <Save className="h-3.5 w-3.5" />
              <span>{msg.common.save}</span>
            </button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(["AGENTS.md", "SYSTEM.md", "APPEND_SYSTEM.md"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className="pic-pressable rounded-xl px-3 py-1 font-mono text-[12px]"
              style={{
                background: kind === k ? "var(--accent-tint)" : "var(--bg-surface-2)",
                color: kind === k ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="mb-2 truncate font-mono text-[11px]" title={filePath} style={{ color: "var(--text-tertiary)" }}>
          {filePath}
        </div>

        <textarea
          rows={14}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={formatMsg(msg.settings.personalization.placeholder, { kind })}
          className="pic-input-shell w-full rounded-xl p-3 font-mono text-[12px]"
          style={{
            background: "var(--bg-input)",
            border: "1px solid var(--border-2)",
            color: "var(--text-primary)",
          }}
        />
      </SettingsCard>
    </div>
  );
}
