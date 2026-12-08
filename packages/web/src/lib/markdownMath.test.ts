import fs from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { describe, expect, it } from "vitest";
import { normalizeMathDelimiters } from "./markdownMath.js";

function renderMarkdownWithMath(content: string): string {
  return renderToStaticMarkup(
    createElement(
      Markdown,
      {
        remarkPlugins: [remarkGfm, remarkMath],
        rehypePlugins: [[rehypeKatex, { strict: false, throwOnError: false }]],
      },
      normalizeMathDelimiters(content),
    ),
  );
}

describe("markdown math rendering", () => {
  it("normalizes \\(...\\) and \\[...\\] while preserving code blocks and inline code", () => {
    const src = [
      "Inline \\(a^2 + b^2 = c^2\\) and code `\\(not math\\)`.",
      "",
      "\\[",
      "\\int_0^1 x^2\\,dx = \\frac{1}{3}",
      "\\]",
      "",
      "```tex",
      "\\[keep verbatim\\]",
      "\\(also verbatim\\)",
      "```",
    ].join("\n");

    const normalized = normalizeMathDelimiters(src);
    expect(normalized).toContain("$a^2 + b^2 = c^2$");
    expect(normalized).toContain("`\\(not math\\)`");
    expect(normalized).toContain("$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$");
    expect(normalized).toContain("\\[keep verbatim\\]");
    expect(normalized).toContain("\\(also verbatim\\)");
  });

  it("renders inline $, inline $$, display $$, and LaTeX \\(\\) / \\[\\] into KaTeX HTML", () => {
    const sample = [
      "1. **指数函数** $$e^{x}=1+\\frac{1}{1!}x+\\frac{1}{2!}x^{2}+\\frac{1}{3!}x^{3}+o\\left(x^{3}\\right)$$",
      "",
      "注：第二式中 $-\\frac{1}{2}x^2$、$+\\frac{1}{3}x^3$ 的系数是 $\\frac{(-1)^{n-1}}{n}$（非阶乘）。",
      "",
      "另外支持 \\(\\sin^2 x + \\cos^2 x = 1\\) 和块级公式：",
      "",
      "\\[",
      "\\sum_{k=0}^{\\infty} \\frac{x^k}{k!} = e^x",
      "\\]",
    ].join("\n");

    const html = renderMarkdownWithMath(sample);
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    // Raw LaTeX source commands should not leak unparsed outside KaTeX MathML annotations
    expect(html).not.toContain("$$e^{x}");
    expect(html).not.toContain("$-\\frac{1}{2}x^2$");

    // Ensure bundled katex CSS matches rehype-katex emitted sizing classes (prevents 0.16 vs 0.19 mismatch)
    const req = createRequire(import.meta.url);
    const katexCss = fs.readFileSync(req.resolve("katex/dist/katex.min.css"), "utf8");
    expect(html).toContain("sizing reset-size6 size3");
    expect(katexCss).toContain(".sizing.reset-size6.size3");
  });
});
