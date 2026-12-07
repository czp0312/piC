import { describe, expect, it } from "vitest";
import { parsePiDevPackagesHtml } from "./marketplace.js";

describe("marketplace HTML parser", () => {
  it("parses package cards from pi.dev/packages HTML accurately", () => {
    const sampleHtml = `
      <article class="surface-panel content-card" data-package-card="true"
        data-package-name="pi-mcp-adapter"
        data-package-types="extension skill"
        data-package-downloads="12500"
        data-package-date="1796553305316">
        <div class="packages-card-body">
          <p class="packages-desc">Connect &amp; manage MCP servers cleanly.</p>
          <div class="packages-meta"><span>nicobailon</span><span>12.5k/mo</span><span>2d ago</span></div>
          <div class="packages-links">
            <a href="https://www.npmjs.com/package/pi-mcp-adapter">npm</a>
            <a href="https://github.com/nicobailon/pi-mcp-adapter">GitHub</a>
          </div>
        </div>
      </article>
    `;

    const parsed = parsePiDevPackagesHtml(sampleHtml);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      name: "pi-mcp-adapter",
      description: "Connect & manage MCP servers cleanly.",
      author: "nicobailon",
      downloads: 12500,
      downloadsLabel: "12.5k/mo",
      dateLabel: "2d ago",
      publishedAt: 1796553305316,
      types: ["extension", "skill"],
      npmUrl: "https://www.npmjs.com/package/pi-mcp-adapter",
      repoUrl: "https://github.com/nicobailon/pi-mcp-adapter",
      piDevUrl: "https://pi.dev/packages/pi-mcp-adapter",
    });
  });
});
