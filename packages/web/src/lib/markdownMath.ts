/**
 * Normalizes LaTeX math delimiters (`\(...\)` and `\[...\]`) into `$` / `$$`
 * syntax understood by `remark-math`, while leaving fenced code blocks and
 * inline backtick code spans untouched.
 */
function normalizeOutsideInlineCode(segment: string): string {
  // Split around inline code spans (`...`, ``...``, etc.) so code examples stay verbatim.
  const parts: string[] = [];
  let i = 0;
  let plainStart = 0;

  while (i < segment.length) {
    if (segment[i] === "`") {
      let tickEnd = i;
      while (tickEnd < segment.length && segment[tickEnd] === "`") tickEnd += 1;
      const ticks = segment.slice(i, tickEnd);
      const closeIdx = segment.indexOf(ticks, tickEnd);
      if (closeIdx !== -1) {
        if (i > plainStart) {
          parts.push(convertLatexDelimiters(segment.slice(plainStart, i)));
        }
        parts.push(segment.slice(i, closeIdx + ticks.length));
        i = closeIdx + ticks.length;
        plainStart = i;
        continue;
      }
    }
    i += 1;
  }

  if (plainStart < segment.length) {
    parts.push(convertLatexDelimiters(segment.slice(plainStart)));
  }

  return parts.join("");
}

function convertLatexDelimiters(text: string): string {
  // Convert display math \[ ... \] (single-line or multi-line) into block $$ ... $$
  const withDisplay = text.replace(
    /(^|[^\\])\\\[([\s\S]+?)\\\]/g,
    (_match, prefix: string, expr: string) => {
      const trimmed = expr.trim();
      if (!trimmed) return _match;
      return `${prefix}\n$$\n${trimmed}\n$$\n`;
    },
  );

  // Convert inline math \( ... \) into $ ... $
  return withDisplay.replace(
    /(^|[^\\])\\\((.+?)\\\)/g,
    (_match, prefix: string, expr: string) => {
      const trimmed = expr.trim();
      if (!trimmed) return _match;
      return `${prefix}$${trimmed}$`;
    },
  );
}

export function normalizeMathDelimiters(markdown: string): string {
  if (!markdown || (!markdown.includes("\\(") && !markdown.includes("\\["))) {
    return markdown;
  }

  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let plainBuffer: string[] = [];
  let activeFence: { char: string; length: number } | null = null;

  const flushPlain = () => {
    if (plainBuffer.length === 0) return;
    out.push(normalizeOutsideInlineCode(plainBuffer.join("\n")));
    plainBuffer = [];
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (!activeFence) {
      if (fenceMatch) {
        flushPlain();
        const marker = fenceMatch[1]!;
        activeFence = { char: marker[0]!, length: marker.length };
        out.push(line);
      } else {
        plainBuffer.push(line);
      }
    } else {
      out.push(line);
      const closeRe = new RegExp(`^\\s*${activeFence.char}{${activeFence.length},}\\s*$`);
      if (closeRe.test(line)) {
        activeFence = null;
      }
    }
  }

  flushPlain();
  return out.join("\n");
}
