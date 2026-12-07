import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";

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
      setFilePath("Select a local project in the sidebar first.");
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
        description="Customize Pi instructions loaded globally (~/.pi/agent/) or per project (.pi/)."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as "user" | "project")}
              className="rounded-lg px-2.5 py-1 text-[12px] outline-none"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-2)",
                color: "var(--text-primary)",
              }}
            >
              <option value="user">{msg.common.userScope}</option>
              <option value="project">{msg.common.projectScope}</option>
            </select>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="flex items-center gap-1 rounded-lg px-3 py-1 text-[12px] font-medium"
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
              className="rounded-lg px-3 py-1 font-mono text-[12px]"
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
          placeholder={`Write ${kind} Markdown instructions for Pi...`}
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
