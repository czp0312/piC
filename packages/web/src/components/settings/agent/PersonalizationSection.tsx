import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SelectDropdown } from "../../common/SelectDropdown.js";

type Kind = "AGENTS.md" | "SYSTEM.md" | "APPEND_SYSTEM.md";

export function PersonalizationSection() {
  const msg = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const rpc = useAppStore((s) => s.rpc);
  const pushToast = useAppStore((s) => s.pushToast);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);

  const [scope, setScope] = useState<"user" | "project">("user");
  const [kind, setKind] = useState<Kind>("AGENTS.md");
  const [filePath, setFilePath] = useState("");
  const [content, setContent] = useState("");

  async function loadFile() {
    if (scope === "project" && !activeWs) {
      setContent("");
      setFilePath(msg.settings.personalization.selectProjectFirst);
      return;
    }
    const res = await rpc<{ filePath: string; exists: boolean; content: string }>(
      "resources.readPersonalization",
      { kind, scope, projectDir: scope === "project" ? activeWs?.path : undefined },
    ).catch(() => ({ filePath: "", exists: false, content: "" }));
    setFilePath(res.filePath);
    setContent(res.content);
  }

  useEffect(() => {
    void loadFile();
  }, [scope, kind, activeWs?.id]);

  async function handleSave() {
    await rpc("resources.savePersonalization", {
      kind,
      scope,
      content,
      projectDir: scope === "project" ? activeWs?.path : undefined,
    });
    pushToast(msg.common.saved, "info");
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.personalization}
        description={msg.settings.personalization.desc}
        actions={
          <div className="flex items-center gap-2">
            <SelectDropdown<"user" | "project">
              value={scope}
              onChange={setScope}
              size="sm"
              align="right"
              className="w-40"
              options={[
                { value: "user", label: msg.common.userScope },
                { value: "project", label: msg.common.projectScope },
              ]}
            />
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
              className="rounded-xl px-3 py-1 font-mono text-[12px]"
              style={{
                background: kind === k ? "var(--accent-tint)" : "var(--bg-surface-2)",
                color: kind === k ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="mb-2 font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
          {filePath}
        </div>

        <textarea
          rows={14}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={formatMsg(msg.settings.personalization.placeholder, { kind })}
          className="w-full rounded-xl p-3 font-mono text-[12px] outline-none"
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
