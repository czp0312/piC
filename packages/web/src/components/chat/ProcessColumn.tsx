import { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, Loader2, Sparkles, Terminal, Wrench } from "lucide-react";

export interface ProcessStep {
  id: string;
  kind: "thinking" | "tool";
  title: string;
  subtitle?: string;
  status: "running" | "done" | "error";
  durationMs?: number;
  argsText?: string;
  outputText?: string;
}

export function ProcessColumn({
  steps,
  summaryLabel,
}: {
  steps: ProcessStep[];
  summaryLabel: string;
}) {
  const [columnOpen, setColumnOpen] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  if (steps.length === 0) return null;

  const hasRunning = steps.some((s) => s.status === "running");

  return (
    <div className="my-2">
      <button
        type="button"
        onClick={() => setColumnOpen((v) => !v)}
        className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium transition-opacity hover:opacity-100"
        style={{ color: "var(--text-secondary)", opacity: 0.85 }}
      >
        <ChevronRight
          className={`h-3.5 w-3.5 transition-transform ${columnOpen ? "rotate-90" : ""}`}
        />
        <span>{summaryLabel}</span>
        {hasRunning && <Loader2 className="h-3 w-3 animate-spin" style={{ color: "var(--accent)" }} />}
      </button>

      {columnOpen && (
        <div
          className="overflow-hidden rounded-[14px]"
          style={{
            background: "var(--bg-surface-1)",
            border: "1px solid var(--border-1)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {steps.map((step, idx) => {
            const open = expandedRows[step.id] ?? step.status === "error";
            return (
              <div
                key={step.id}
                style={{
                  borderTop: idx > 0 ? "0.5px solid var(--divider)" : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedRows((prev) => ({ ...prev, [step.id]: !open }))
                  }
                  className="flex min-h-[36px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {step.status === "running" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
                    ) : step.status === "error" ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--status-error)" }} />
                    ) : step.kind === "thinking" ? (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                    ) : step.title === "bash" || step.title === "powershell" ? (
                      <Terminal className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--status-online)" }} />
                    )}
                    <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                      {step.title}
                    </span>
                    {step.subtitle && (
                      <span className="truncate font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {step.subtitle}
                      </span>
                    )}
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    {typeof step.durationMs === "number" && (
                      <span className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-caption)" }}>
                        {step.durationMs < 1000
                          ? `${step.durationMs}ms`
                          : `${(step.durationMs / 1000).toFixed(1)}s`}
                      </span>
                    )}
                    <ChevronRight
                      className={`h-3 w-3 transition-transform ${open ? "rotate-90" : ""}`}
                      style={{ color: "var(--text-tertiary)" }}
                    />
                  </span>
                </button>

                {open && (step.argsText || step.outputText) && (
                  <div
                    className="space-y-2 px-3 pb-2.5 pt-1 text-[12px]"
                    style={{ background: "var(--bg-surface-2)" }}
                  >
                    {step.argsText && (
                      <pre
                        className="max-h-40 overflow-auto rounded-md p-2 font-mono text-[11px] whitespace-pre-wrap break-words"
                        style={{
                          background: "var(--bg-code)",
                          border: "0.5px solid var(--border-1)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {step.argsText}
                      </pre>
                    )}
                    {step.outputText && (
                      <pre
                        className="max-h-60 overflow-auto rounded-md p-2 font-mono text-[11px] whitespace-pre-wrap break-words"
                        style={{
                          background: "var(--bg-code)",
                          border: "0.5px solid var(--border-1)",
                          color: step.status === "error" ? "var(--status-error)" : "var(--text-primary)",
                        }}
                      >
                        {step.outputText}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ToolIconBadge() {
  return <Wrench className="h-3.5 w-3.5" />;
}
