import type { MarketplacePackage, PackageCategory } from "@pic/protocol";
import { listInstalledPackages, normalizePackageId } from "./pi-commands.js";
import type { PiConfigManager } from "./pi-config.js";

const CACHE_TTL_MS = 15 * 60 * 1000;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&middot;/g, "·")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
}

function getAttr(attrs: string, name: string): string {
  const re = new RegExp(`${name}="([^"]*)"`, "i");
  const m = attrs.match(re);
  return m?.[1] ? decodeHtmlEntities(m[1]) : "";
}

export function parsePiDevPackagesHtml(html: string): MarketplacePackage[] {
  const packages: MarketplacePackage[] = [];
  const articleRegex = /<article\b([^>]*data-package-card="true"[^>]*)>([\s\S]*?)<\/article>/gi;
  let match: RegExpExecArray | null;

  while ((match = articleRegex.exec(html)) !== null) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";

    const name = getAttr(attrs, "data-package-name");
    if (!name) continue;

    const typesAttr = getAttr(attrs, "data-package-types");
    const rawTypes = typesAttr
      .split(/[\s,]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t): t is "extension" | "skill" | "theme" | "prompt" | "package" =>
        ["extension", "skill", "theme", "prompt", "package"].includes(t),
      );
    const types: MarketplacePackage["types"] = rawTypes.length > 0 ? rawTypes : ["package"];

    const downloads = Number(getAttr(attrs, "data-package-downloads")) || 0;
    const publishedAt = Number(getAttr(attrs, "data-package-date")) || 0;

    const descMatch = body.match(/<p[^>]*class="[^"]*packages-desc[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
    const description = descMatch?.[1] ? stripTags(descMatch[1]) : "";

    const metaMatch = body.match(/<div[^>]*class="[^"]*packages-meta[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    let author = "";
    let downloadsLabel = "";
    let dateLabel = "";
    if (metaMatch?.[1]) {
      const spans = [...metaMatch[1].matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)].map((s) =>
        stripTags(s[1] ?? ""),
      );
      author = spans[0] ?? "";
      downloadsLabel = spans[1] ?? "";
      dateLabel = spans[2] ?? "";
    }

    const npmMatch = body.match(/href="(https:\/\/www\.npmjs\.com\/package\/[^"]+)"/i);
    const repoMatch = body.match(
      /href="(https:\/\/(?:github\.com|gitlab\.com|codeberg\.org)\/[^"]+)"/i,
    );

    packages.push({
      name,
      description,
      author,
      downloads,
      downloadsLabel: downloadsLabel || undefined,
      publishedAt,
      dateLabel: dateLabel || undefined,
      types,
      npmUrl: npmMatch?.[1] ?? `https://www.npmjs.com/package/${encodeURIComponent(name)}`,
      repoUrl: repoMatch?.[1],
      piDevUrl: `https://pi.dev/packages/${encodeURIComponent(name)}`,
      installed: false,
    });
  }

  return packages;
}

interface NpmSearchResponse {
  objects?: Array<{
    downloads?: { monthly?: number };
    updated?: string;
    package?: {
      name?: string;
      description?: string;
      keywords?: string[];
      publisher?: { username?: string };
      links?: { npm?: string; repository?: string };
    };
  }>;
}

function inferTypesFromKeywords(keywords: string[] = []): MarketplacePackage["types"] {
  const lower = new Set(keywords.map((k) => k.toLowerCase()));
  const types: MarketplacePackage["types"] = [];
  if (lower.has("pi-extension") || lower.has("extension") || lower.has("extensions")) {
    types.push("extension");
  }
  if (lower.has("pi-skill") || lower.has("skill") || lower.has("skills")) {
    types.push("skill");
  }
  if (lower.has("pi-theme") || lower.has("theme") || lower.has("themes")) {
    types.push("theme");
  }
  if (lower.has("pi-prompt") || lower.has("prompt") || lower.has("prompts")) {
    types.push("prompt");
  }
  return types.length > 0 ? types : ["package"];
}

export class MarketplaceService {
  private cached: MarketplacePackage[] = [];
  private fetchedAt = 0;
  private sourceUsed: "pi.dev" | "npm" = "pi.dev";

  constructor(private readonly config: PiConfigManager) {}

  async search(options: {
    query?: string;
    category?: PackageCategory;
    sort?: "downloads" | "recent" | "name";
    forceRefresh?: boolean;
    projectDir?: string;
  }): Promise<{
    packages: MarketplacePackage[];
    total: number;
    source: "pi.dev" | "npm";
    fetchedAt: number;
  }> {
    const now = Date.now();
    if (options.forceRefresh || this.cached.length === 0 || now - this.fetchedAt > CACHE_TTL_MS) {
      await this.refresh();
    }

    const installed = listInstalledPackages(this.config, options.projectDir);
    const installedMap = new Map<string, string>();
    for (const pkg of installed) {
      installedMap.set(normalizePackageId(pkg.name), pkg.source);
    }

    let items = this.cached.map((pkg) => {
      const installSource = installedMap.get(normalizePackageId(pkg.name));
      return {
        ...pkg,
        installed: Boolean(installSource),
        installSource,
      };
    });

    const category = options.category ?? "all";
    if (category !== "all") {
      items = items.filter((p) => p.types.includes(category));
    }

    const q = options.query?.trim().toLowerCase();
    if (q) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.author.toLowerCase().includes(q),
      );
    }

    const sort = options.sort ?? "downloads";
    items.sort((a, b) => {
      if (sort === "recent") return b.publishedAt - a.publishedAt;
      if (sort === "name") return a.name.localeCompare(b.name);
      return b.downloads - a.downloads;
    });

    return {
      packages: items,
      total: items.length,
      source: this.sourceUsed,
      fetchedAt: this.fetchedAt,
    };
  }

  private async refresh(): Promise<void> {
    try {
      const res = await fetch("https://pi.dev/packages", {
        headers: { "User-Agent": "piC-client/0.1.0" },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const html = await res.text();
        const parsed = parsePiDevPackagesHtml(html);
        if (parsed.length > 0) {
          this.cached = parsed;
          this.fetchedAt = Date.now();
          this.sourceUsed = "pi.dev";
          return;
        }
      }
    } catch {
      // Fallback to npm registry search below
    }

    const npmRes = await fetch(
      "https://registry.npmjs.org/-/v1/search?text=keywords:pi-package&size=100",
      {
        headers: { "User-Agent": "piC-client/0.1.0" },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!npmRes.ok) {
      if (this.cached.length > 0) return;
      throw new Error(`Failed to fetch package catalog (HTTP ${npmRes.status})`);
    }
    const data = (await npmRes.json()) as NpmSearchResponse;
    this.cached = (data.objects ?? [])
      .filter((o) => o.package?.name)
      .map((o) => {
        const p = o.package!;
        const name = p.name!;
        const updatedMs = o.updated ? Date.parse(o.updated) || 0 : 0;
        const downloads = o.downloads?.monthly ?? 0;
        return {
          name,
          description: p.description ?? "",
          author: p.publisher?.username ?? "",
          downloads,
          publishedAt: updatedMs,
          types: inferTypesFromKeywords(p.keywords),
          npmUrl: p.links?.npm ?? `https://www.npmjs.com/package/${encodeURIComponent(name)}`,
          repoUrl: p.links?.repository,
          piDevUrl: `https://pi.dev/packages/${encodeURIComponent(name)}`,
          installed: false,
        };
      });
    this.fetchedAt = Date.now();
    this.sourceUsed = "npm";
  }
}
