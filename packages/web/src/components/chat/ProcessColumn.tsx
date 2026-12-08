import { memo, useMemo, useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  FileEdit,
  Loader2,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";

export interface ProcessStep {
  id: string;
  kind: "thinking" | "tool";
  title: string;
  subtitle?: string;
  status: "running" | "done" | "error";
  durationMs?: number;
  argsText?: string;
  outputText?: string;
  editDiff?: {
    oldText: string;
    newText: string;
  };
}

const OUTPUT_PREVIEW_LIMIT = 6000;

function EditDiffPreview({ oldText, newText }: { oldText: string; newText: string }) {
  const removed = useMemo(() => oldText.split("\n").slice(0, 30), [oldText]);
  const added = useMemo(() => newText.split("\n").slice(0, 30), [newText]);

  return (
    <div
      className="max-h-60 overflow-auto rounded-lg font-mono text-[11px]"
      style={{
        background: "var(--bg-code)",
        border: "0.5px solid var(--border-1)",
      }}
    >
      {removed.map((line, i) => (
        <div
          key={`del-${i}`}
          className="px-2.5 py-0.5 whitespace-pre-wrap break-all"
          style={{
            background: "rgba(217, 83, 79, 0.11)",
            color: "var(--status-error)",
          }}
        >
          - {line}
        </div>
      ))}
      {added.map((line, i) => (
        <div
          key={`add-${i}`}
          className="px-2.5 py-0.5 whitespace-pre-wrap break-all"
          style={{
            background: "rgba(46, 158, 104, 0.11)",
            color: "var(--status-online)",
          }}
        >
          + {line}
        </div>
      ))}
    </div>
  );
}

export const ProcessColumn = memo(function ProcessColumn({
  steps,
  summaryLabel,
}: {
  steps: ProcessStep[];
  summaryLabel: string;
}) {
  const [columnOpen, setColumnOpen] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [fullOutputs, setFullOutputs] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (steps.length === 0) return null;

  const hasRunning = steps.some((s) => s.status === "running");

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  return (
    <div className="my-2">
      <button
        type="button"
        onClick={() => setColumnOpen((v) => !v)}
        className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium transition-opacity hover:opacity-100"
        style={{ color: "var(--text-secondary)", opacity: 0.85 }}
      >
        <ChevronRight
          className={`h-3.5 w-3.5 transition-transform duration-150 ${columnOpen ? "rotate-90" : ""}`}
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
            const outputTruncated =
              Boolean(step.outputText) &&
              step.outputText!.length > OUTPUT_PREVIEW_LIMIT &&
              !fullOutputs[step.id];
            const displayedOutput = outputTruncated
              ? `${step.outputText!.slice(0, OUTPUT_PREVIEW_LIMIT)}\n... (${step.outputText!.length - OUTPUT_PREVIEW_LIMIT} chars omitted)`
              : step.outputText;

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
                  className="flex min-h-[36px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-[var(--hover-bg)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {step.status === "running" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
                    ) : step.status === "error" ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--status-error)" }} />
                    ) : step.kind === "thinking" ? (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-tertiary)" }} />
                    ) : step.title.startsWith("Bot · ") || step.title === "delegate_to_bot" ? (
                      <Bot className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    ) : step.title === "bash" || step.title === "powershell" ? (
                      <Terminal className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
                    ) : step.editDiff ? (
                      <FileEdit className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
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
                      className={`h-3 w-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
                      style={{ color: "var(--text-tertiary)" }}
                    />
                  </span>
                </button>

                {open && (step.editDiff || step.argsText || step.outputText) && (
                  <div
                    className="space-y-2 px-3 pt-1 pb-2.5 text-[12px]"
                    style={{ background: "var(--bg-surface-2)" }}
                  >
                    {step.editDiff ? (
                      <EditDiffPreview oldText={step.editDiff.oldText} newText={step.editDiff.newText} />
                    ) : (
                      step.argsText && (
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
                      )
                    )}
                    {displayedOutput && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => copyText(step.id, step.outputText!)}
                          title="Copy output"
                          className="macos-pill-btn absolute top-1.5 right-1.5 z-10 flex h-6 w-6 items-center justify-center opacity-75 hover:bg-[var(--hover-bg)] hover:opacity-100"
                          style={{
                            background: "var(--bg-overlay)",
                            border: "0.5px solid var(--border-1)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {copiedId === step.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <pre
                          className="max-h-60 overflow-auto rounded-md p-2 pr-8 font-mono text-[11px] whitespace-pre-wrap break-words"
                          style={{
                            background: "var(--bg-code)",
                            border: "0.5px solid var(--border-1)",
                            color: step.status === "error" ? "var(--status-error)" : "var(--text-primary)",
                          }}
                        >
                          {displayedOutput}
                        </pre>
                        {outputTruncated && (
                          <button
                            type="button"
                            onClick={() =>
                              setFullOutputs((prev) => ({ ...prev, [step.id]: true }))
                            }
                            className="mt-1 text-[11px] font-medium hover:underline"
                            style={{ color: "var(--accent)" }}
                          >
                            +{step.outputText!.length - OUTPUT_PREVIEW_LIMIT} chars
                          </button>
                        )}
                      </div>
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
});

export function ToolIconBadge() {
  return <Wrench className="h-3.5 w-3.5" />;
}
