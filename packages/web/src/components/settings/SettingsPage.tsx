import { ArrowLeft } from "lucide-react";
import { useAppStore } from "../../stores/appStore.js";

export function SettingsPage() {
  const msg = useAppStore((s) => s.messages);
  const closeSettings = useAppStore((s) => s.closeSettings);

  return (
    <div className="flex flex-1 flex-col overflow-hidden" style={{ background: "var(--bg-canvas)" }}>
      <header className="hairline-b flex h-10 shrink-0 items-center justify-between px-4">
        <span className="text-[13px] font-semibold">{msg.settings.title}</span>
        <button
          type="button"
          onClick={closeSettings}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] hover:bg-[var(--hover-bg)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{msg.settings.backToChat}</span>
        </button>
      </header>
      <div className="flex flex-1 items-center justify-center p-6 text-[13px]" style={{ color: "var(--text-secondary)" }}>
        {msg.common.loading}
      </div>
    </div>
  );
}
