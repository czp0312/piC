import { memo, useMemo, useState } from "react";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import hljs from "highlight.js";
import { Check, Copy } from "lucide-react";
import { normalizeMathDelimiters } from "../../lib/markdownMath.js";
import { useAppStore } from "../../stores/appStore.js";

const CodeBlock = memo(function CodeBlock({ language, code }: { language?: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const showLineNumbers = useAppStore((s) => s.appSettings.showLineNumbers);
  const wrapLines = useAppStore((s) => s.appSettings.wrapCodeLines);

  const highlighted = useMemo(() => {
    try {
      if (language && hljs.getLanguage(language)) {
        return hljs.highlight(code, { language }).value;
      }
      return hljs.highlightAuto(code).value;
    } catch {
      return "";
    }
  }, [code, language]);

  const lines = useMemo(() => code.replace(/\n$/, "").split("\n"), [code]);

  function handleCopy() {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div
      className="my-3 overflow-hidden rounded-[14px]"
      style={{
        background: "var(--bg-code)",
        border: "1px solid var(--border-1)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        className="flex items-center justify-between px-3.5 py-2 text-[11px]"
        style={{
          background: "var(--bg-surface-2)",
          borderBottom: "0.5px solid var(--border-1)",
          color: "var(--text-secondary)",
        }}
      >
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-2 w-2 rounded-full opacity-80" style={{ background: "var(--pi-coral)" }} />
            <span className="h-2 w-2 rounded-full opacity-80" style={{ background: "var(--pi-gold)" }} />
            <span className="h-2 w-2 rounded-full opacity-80" style={{ background: "var(--pi-blue)" }} />
          </span>
          <span className="font-mono uppercase tracking-wider">{language || "code"}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="macos-pill-btn flex items-center gap-1 px-2 py-0.5 hover:bg-[var(--hover-bg)]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="max-h-[540px] overflow-auto p-3">
        {showLineNumbers ? (
          <div className="flex font-mono tabular-nums" style={{ fontSize: "var(--code-font-size)" }}>
            <div
              className="mr-3 select-none text-right"
              style={{ color: "var(--text-caption)", lineHeight: "1.55" }}
            >
              {lines.map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <pre
              className={`m-0 flex-1 ${wrapLines ? "whitespace-pre-wrap break-all" : "whitespace-pre"}`}
              style={{ lineHeight: "1.55" }}
            >
              {highlighted ? (
                <code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} />
              ) : (
                <code>{code}</code>
              )}
            </pre>
          </div>
        ) : (
          <pre
            className={`m-0 font-mono ${wrapLines ? "whitespace-pre-wrap break-all" : "whitespace-pre"}`}
            style={{ fontSize: "var(--code-font-size)", lineHeight: "1.55" }}
          >
            {highlighted ? (
              <code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} />
            ) : (
              <code>{code}</code>
            )}
          </pre>
        )}
      </div>
    </div>
  );
});

export const MarkdownBlock = memo(function MarkdownBlock({ content }: { content: string }) {
  const normalizedContent = useMemo(() => normalizeMathDelimiters(content), [content]);

  return (
    <div className="claude-prose min-w-0 break-words">
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...rest }) {
            const match = /language-(\S+)/.exec(className || "");
            const raw = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || raw.includes("\n");
            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={raw} />;
            }
            return (
              <code className={className} {...rest}>
                {children}
              </code>
            );
          },
        }}
      >
        {normalizedContent}
      </Markdown>
    </div>
  );
});
