import fs from "node:fs";
import path from "node:path";
import type { MarketplaceMcpServer, MarketplaceSkill, SkillEntry } from "@pic/protocol";

export const CURATED_MCP_SERVERS: MarketplaceMcpServer[] = [
  {
    id: "context7",
    name: "Context7",
    description: "Up-to-date documentation and code examples for libraries and frameworks.",
    category: "docs",
    transport: "http",
    url: "https://mcp.context7.com/mcp",
    homepage: "https://context7.com",
    isOfficial: true,
    inputs: [
      {
        name: "CONTEXT7_API_KEY",
        label: "Context7 API Key (Optional)",
        kind: "header",
        secret: true,
        required: false,
        placeholder: "ctx7sk-...",
      },
    ],
  },
  {
    id: "playwright",
    name: "Playwright",
    description: "Browser automation, DOM inspection, screenshots, and end-to-end web testing.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
    homepage: "https://github.com/microsoft/playwright-mcp",
    isOfficial: true,
  },
  {
    id: "chrome-devtools",
    name: "Chrome DevTools",
    description: "Inspect live Chrome tabs, network requests, console logs, and performance traces.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "chrome-devtools-mcp@latest"],
    homepage: "https://github.com/ChromeDevTools/chrome-devtools-mcp",
    isOfficial: true,
  },
  {
    id: "github",
    name: "GitHub",
    description: "Interact with repositories, pull requests, issues, code search, and actions.",
    category: "dev",
    transport: "http",
    url: "https://api.githubcopilot.com/mcp/",
    homepage: "https://github.com/github/github-mcp-server",
    isOfficial: true,
    inputs: [
      {
        name: "Authorization",
        label: "GitHub Personal Access Token",
        kind: "header",
        secret: true,
        required: true,
        placeholder: "Bearer ghp_...",
      },
    ],
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    description: "Ask questions and browse architecture wikis for public GitHub repositories.",
    category: "docs",
    transport: "http",
    url: "https://mcp.deepwiki.com/mcp",
    homepage: "https://deepwiki.com",
    isOfficial: true,
  },
  {
    id: "exa",
    name: "Exa Search",
    description: "Semantic web search, code context retrieval, and webpage extraction.",
    category: "search",
    transport: "http",
    url: "https://mcp.exa.ai/mcp",
    homepage: "https://exa.ai",
    isOfficial: true,
  },
  {
    id: "filesystem",
    name: "Filesystem",
    description: "Scoped file operations outside or across allowed local directories.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem"],
    isOfficial: true,
    inputs: [
      {
        name: "rootPath",
        label: "Allowed Directory Path",
        kind: "arg",
        required: true,
        defaultValue: ".",
        placeholder: "D:\\Projects",
      },
    ],
  },
  {
    id: "fetch",
    name: "Fetch",
    description: "Fetch web pages and convert HTML content into clean markdown for the agent.",
    category: "search",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-fetch"],
    isOfficial: true,
  },
  {
    id: "memory",
    name: "Memory Graph",
    description: "Persistent knowledge graph memory shared across sessions.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
    isOfficial: true,
  },
  {
    id: "sequential-thinking",
    name: "Sequential Thinking",
    description: "Structured step-by-step reasoning scratchpad for complex problem solving.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    isOfficial: true,
  },
  {
    id: "git",
    name: "Git",
    description: "Inspect Git repositories, commit history, branches, diffs, and logs.",
    category: "dev",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-git"],
    isOfficial: true,
  },
  {
    id: "time",
    name: "Time & Timezone",
    description: "Current time lookup and accurate timezone conversions.",
    category: "productivity",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-time"],
    isOfficial: true,
  },
  {
    id: "sentry",
    name: "Sentry",
    description: "Inspect application errors, stack traces, issues, and release health.",
    category: "dev",
    transport: "http",
    url: "https://mcp.sentry.dev/mcp",
    isOfficial: true,
  },
  {
    id: "linear",
    name: "Linear",
    description: "Read and manage Linear issues, projects, cycles, and comments.",
    category: "productivity",
    transport: "http",
    url: "https://mcp.linear.app/mcp",
    isOfficial: true,
  },
  {
    id: "notion",
    name: "Notion",
    description: "Search, read, create, and update Notion workspaces, databases, and pages.",
    category: "productivity",
    transport: "http",
    url: "https://mcp.notion.com/mcp",
    isOfficial: true,
  },
  {
    id: "supabase",
    name: "Supabase",
    description: "Manage Supabase databases, SQL queries, migrations, edge functions, and logs.",
    category: "database",
    transport: "http",
    url: "https://mcp.supabase.com/mcp",
    isOfficial: true,
  },
  {
    id: "neon",
    name: "Neon Postgres",
    description: "Branchable serverless Postgres management, SQL execution, and schema inspection.",
    category: "database",
    transport: "http",
    url: "https://mcp.neon.tech/mcp",
    isOfficial: true,
  },
  {
    id: "sqlite",
    name: "SQLite",
    description: "Query and inspect local SQLite database files.",
    category: "database",
    transport: "stdio",
    command: "npx",
    args: ["-y", "mcp-sqlite"],
    inputs: [
      {
        name: "dbPath",
        label: "SQLite Database File Path",
        kind: "arg",
        required: true,
        defaultValue: "./data.db",
        placeholder: "./app.db",
      },
    ],
  },
  {
    id: "stripe",
    name: "Stripe",
    description: "Look up Stripe customers, invoices, subscriptions, products, and docs.",
    category: "database",
    transport: "http",
    url: "https://mcp.stripe.com",
    isOfficial: true,
  },
  {
    id: "vercel",
    name: "Vercel",
    description: "Inspect deployments, build logs, projects, and domains on Vercel.",
    category: "dev",
    transport: "http",
    url: "https://mcp.vercel.com",
    isOfficial: true,
  },
  {
    id: "cloudflare-docs",
    name: "Cloudflare Docs",
    description: "Official documentation search across Workers, Pages, R2, D1, and KV.",
    category: "docs",
    transport: "http",
    url: "https://docs.mcp.cloudflare.com/mcp",
    isOfficial: true,
  },
  {
    id: "brave-search",
    name: "Brave Search",
    description: "Privacy-focused web and local search powered by the Brave Search API.",
    category: "search",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-brave-search"],
    inputs: [
      {
        name: "BRAVE_API_KEY",
        label: "Brave Search API Key",
        kind: "env",
        secret: true,
        required: true,
        placeholder: "BSA...",
      },
    ],
  },
  {
    id: "firecrawl",
    name: "Firecrawl",
    description: "Crawl websites, extract structured JSON, and scrape JavaScript-rendered pages.",
    category: "search",
    transport: "stdio",
    command: "npx",
    args: ["-y", "firecrawl-mcp"],
    inputs: [
      {
        name: "FIRECRAWL_API_KEY",
        label: "Firecrawl API Key",
        kind: "env",
        secret: true,
        required: true,
        placeholder: "fc-...",
      },
    ],
  },
  {
    id: "tavily",
    name: "Tavily Search",
    description: "AI-optimized real-time web search and deep page content extraction.",
    category: "search",
    transport: "stdio",
    command: "npx",
    args: ["-y", "tavily-mcp@latest"],
    inputs: [
      {
        name: "TAVILY_API_KEY",
        label: "Tavily API Key",
        kind: "env",
        secret: true,
        required: true,
        placeholder: "tvly-...",
      },
    ],
  },
];

export const CURATED_SKILLS: MarketplaceSkill[] = [
  {
    id: "vercel-labs/skills/find-skills",
    skillId: "find-skills",
    name: "find-skills",
    source: "vercel-labs/skills",
    description: "Discover, search, and recommend agent skills when looking for specialized workflows.",
    category: "productivity",
    installs: 880000,
    isOfficial: true,
    repoUrl: "https://github.com/vercel-labs/skills",
  },
  {
    id: "vercel-labs/agent-skills/vercel-react-best-practices",
    skillId: "vercel-react-best-practices",
    name: "vercel-react-best-practices",
    source: "vercel-labs/agent-skills",
    description: "React & Next.js performance, bundle size, and rendering optimization rules.",
    category: "dev",
    installs: 235000,
    isOfficial: true,
    repoUrl: "https://github.com/vercel-labs/agent-skills",
  },
  {
    id: "vercel-labs/agent-skills/web-design-guidelines",
    skillId: "web-design-guidelines",
    name: "web-design-guidelines",
    source: "vercel-labs/agent-skills",
    description: "UI accessibility, typography, responsive layout, and UX polish audit guidelines.",
    category: "design",
    installs: 174000,
    isOfficial: true,
    repoUrl: "https://github.com/vercel-labs/agent-skills",
  },
  {
    id: "anthropics/skills/frontend-design",
    skillId: "frontend-design",
    name: "frontend-design",
    source: "anthropics/skills",
    description: "Build distinctive, high-craft web interfaces without generic template aesthetics.",
    category: "design",
    installs: 221000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/skill-creator",
    skillId: "skill-creator",
    name: "skill-creator",
    source: "anthropics/skills",
    description: "Interactive guide and structure validator for authoring high-quality Agent Skills.",
    category: "productivity",
    installs: 120000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/mcp-builder",
    skillId: "mcp-builder",
    name: "mcp-builder",
    source: "anthropics/skills",
    description: "Design, implement, and test clean Model Context Protocol servers in TypeScript/Python.",
    category: "dev",
    installs: 84000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/webapp-testing",
    skillId: "webapp-testing",
    name: "webapp-testing",
    source: "anthropics/skills",
    description: "Verify local web apps end-to-end using Playwright automation and screenshots.",
    category: "dev",
    installs: 69000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/pdf",
    skillId: "pdf",
    name: "pdf",
    source: "anthropics/skills",
    description: "Read, extract tables/images, merge, split, annotate, and generate PDF files.",
    category: "docs",
    installs: 95000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/docx",
    skillId: "docx",
    name: "docx",
    source: "anthropics/skills",
    description: "Create, inspect, and cleanly edit formatted Word (.docx) documents.",
    category: "docs",
    installs: 91000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/xlsx",
    skillId: "xlsx",
    name: "xlsx",
    source: "anthropics/skills",
    description: "Read, analyze, and generate styled Excel spreadsheets with formulas and charts.",
    category: "docs",
    installs: 88000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/pptx",
    skillId: "pptx",
    name: "pptx",
    source: "anthropics/skills",
    description: "Build structured presentation slide decks and speaker notes in PowerPoint format.",
    category: "docs",
    installs: 76000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/canvas-design",
    skillId: "canvas-design",
    name: "canvas-design",
    source: "anthropics/skills",
    description: "Compose visual posters, diagrams, and print/editorial artwork on canvas.",
    category: "design",
    installs: 42000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "obra/superpowers/systematic-debugging",
    skillId: "systematic-debugging",
    name: "systematic-debugging",
    source: "obra/superpowers",
    description: "Root-cause debugging workflow: reproduce first, trace invariants, then fix.",
    category: "dev",
    installs: 112000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/test-driven-development",
    skillId: "test-driven-development",
    name: "test-driven-development",
    source: "obra/superpowers",
    description: "Red-Green-Refactor discipline with minimal failing tests before implementation.",
    category: "dev",
    installs: 98000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/writing-plans",
    skillId: "writing-plans",
    name: "writing-plans",
    source: "obra/superpowers",
    description: "Turn feature specs into bite-sized verifiable engineering plans.",
    category: "productivity",
    installs: 105000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/brainstorming",
    skillId: "brainstorming",
    name: "brainstorming",
    source: "obra/superpowers",
    description: "Explore requirements, tradeoffs, and architecture choices before coding.",
    category: "productivity",
    installs: 142000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/verification-before-completion",
    skillId: "verification-before-completion",
    name: "verification-before-completion",
    source: "obra/superpowers",
    description: "Require fresh test/build output before declaring any task finished.",
    category: "dev",
    installs: 89000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/requesting-code-review",
    skillId: "requesting-code-review",
    name: "requesting-code-review",
    source: "obra/superpowers",
    description: "Perform thorough self-review against plan, security, and edge cases.",
    category: "dev",
    installs: 74000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "supabase/agent-skills/supabase-postgres-best-practices",
    skillId: "supabase-postgres-best-practices",
    name: "supabase-postgres-best-practices",
    source: "supabase/agent-skills",
    description: "Postgres schema design, indexing, RLS policies, and query tuning guidance.",
    category: "dev",
    installs: 67000,
    isOfficial: true,
    repoUrl: "https://github.com/supabase/agent-skills",
  },
  {
    id: "cloudflare/skills/cloudflare",
    skillId: "cloudflare",
    name: "cloudflare",
    source: "cloudflare/skills",
    description: "Build on Cloudflare Workers, Durable Objects, D1, R2, and Queues.",
    category: "dev",
    installs: 54000,
    isOfficial: true,
    repoUrl: "https://github.com/cloudflare/skills",
  },
  {
    id: "prisma/skills/prisma-cli",
    skillId: "prisma-cli",
    name: "prisma-cli",
    source: "prisma/skills",
    description: "Safe Prisma schema migrations, client generation, and database workflows.",
    category: "dev",
    installs: 45000,
    isOfficial: true,
    repoUrl: "https://github.com/prisma/skills",
  },
  {
    id: "remotion-dev/skills/remotion-best-practices",
    skillId: "remotion-best-practices",
    name: "remotion-best-practices",
    source: "remotion-dev/skills",
    description: "Authoring programmatic videos, animations, and compositions in Remotion.",
    category: "design",
    installs: 58000,
    isOfficial: true,
    repoUrl: "https://github.com/remotion-dev/skills",
  },
  {
    id: "anthropics/skills/doc-coauthoring",
    skillId: "doc-coauthoring",
    name: "doc-coauthoring",
    source: "anthropics/skills",
    description: "Structured collaborative workflow for technical specs, proposals, and RFCs.",
    category: "docs",
    installs: 62000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "obra/superpowers/dispatching-parallel-agents",
    skillId: "dispatching-parallel-agents",
    name: "dispatching-parallel-agents",
    source: "obra/superpowers",
    description: "Coordinate independent parallel investigations and implementation subagents cleanly.",
    category: "productivity",
    installs: 71000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
];

export async function searchMcpMarketplace(options?: {
  query?: string;
  category?: string;
  installedNames?: string[];
}): Promise<{ servers: MarketplaceMcpServer[]; source: string }> {
  const installedSet = new Set((options?.installedNames ?? []).map((n) => n.toLowerCase()));
  const q = (options?.query ?? "").trim().toLowerCase();
  const cat = options?.category ?? "all";

  let pool: MarketplaceMcpServer[] = CURATED_MCP_SERVERS.map((s) => ({
    ...s,
    installed: installedSet.has(s.id.toLowerCase()) || installedSet.has(s.name.toLowerCase()),
  }));

  let source = "curated";

  if (q.length >= 2) {
    try {
      const res = await fetch(
        `https://registry.modelcontextprotocol.io/v0/servers?search=${encodeURIComponent(q)}&limit=12`,
        { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          servers?: Array<{
            server?: {
              name?: string;
              description?: string;
              remotes?: Array<{ type?: string; url?: string }>;
              packages?: Array<{ registryType?: string; identifier?: string }>;
              repository?: { url?: string };
            };
          }>;
        };
        const seenIds = new Set(pool.map((p) => p.id.toLowerCase()));
        for (const row of json.servers ?? []) {
          const srv = row.server;
          if (!srv?.name) continue;
          const shortId = srv.name.split("/").pop() || srv.name;
          if (seenIds.has(shortId.toLowerCase())) continue;
          const remoteHttp = srv.remotes?.find((r) => r.url);
          const npmPkg = srv.packages?.find((p) => p.registryType === "npm" && p.identifier);
          if (!remoteHttp && !npmPkg) continue;
          seenIds.add(shortId.toLowerCase());
          pool.push({
            id: shortId,
            name: srv.name,
            description: srv.description || "MCP Registry server",
            category: "dev",
            transport: remoteHttp ? "http" : "stdio",
            ...(remoteHttp?.url
              ? { url: remoteHttp.url }
              : { command: "npx", args: ["-y", npmPkg!.identifier!] }),
            homepage: srv.repository?.url,
            isOfficial: false,
            installed:
              installedSet.has(shortId.toLowerCase()) ||
              installedSet.has(srv.name.toLowerCase()),
          });
        }
        source = "registry+curated";
      }
    } catch {
      // Offline / registry unavailable: return curated catalog cleanly
    }
  }

  if (cat && cat !== "all") {
    pool = pool.filter((s) => s.category === cat);
  }
  if (q) {
    pool = pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q),
    );
  }

  return { servers: pool, source };
}

export async function searchSkillMarketplace(options?: {
  query?: string;
  category?: string;
  installedNames?: string[];
}): Promise<{ skills: MarketplaceSkill[]; source: string }> {
  const installedSet = new Set((options?.installedNames ?? []).map((n) => n.toLowerCase()));
  const q = (options?.query ?? "").trim().toLowerCase();
  const cat = options?.category ?? "all";

  let pool: MarketplaceSkill[] = CURATED_SKILLS.map((s) => ({
    ...s,
    installed: installedSet.has(s.skillId.toLowerCase()) || installedSet.has(s.name.toLowerCase()),
  }));

  let source = "curated";

  if (q.length >= 2) {
    try {
      const res = await fetch(`https://skills.sh/api/search?q=${encodeURIComponent(q)}`, {
        signal: AbortSignal.timeout(4000),
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          skills?: Array<{
            id?: string;
            skillId?: string;
            name?: string;
            source?: string;
            description?: string;
            installs?: number;
          }>;
        };
        const seenIds = new Set(pool.map((s) => `${s.source}/${s.skillId}`.toLowerCase()));
        for (const item of json.skills ?? []) {
          const skillId = item.skillId || item.name;
          const repoSource = item.source;
          if (!skillId || !repoSource) continue;
          const key = `${repoSource}/${skillId}`.toLowerCase();
          if (seenIds.has(key)) continue;
          seenIds.add(key);
          pool.push({
            id: item.id || `${repoSource}/${skillId}`,
            skillId,
            name: item.name || skillId,
            source: repoSource,
            description: item.description || `Skill from ${repoSource}`,
            category: "dev",
            installs: item.installs ?? 0,
            isOfficial: false,
            repoUrl: `https://github.com/${repoSource}`,
            installed:
              installedSet.has(skillId.toLowerCase()) ||
              installedSet.has((item.name || "").toLowerCase()),
          });
        }
        source = "skills.sh+curated";
      }
    } catch {
      // Offline / registry unavailable: return curated catalog cleanly
    }
  }

  if (cat && cat !== "all") {
    pool = pool.filter((s) => s.category === cat);
  }
  if (q) {
    pool = pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.skillId.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q),
    );
  }

  pool = pool.toSorted((a, b) => (b.installs ?? 0) - (a.installs ?? 0));
  return { skills: pool, source };
}

export async function installMarketplaceSkill(params: {
  source: string;
  skillId: string;
  name?: string;
  description?: string;
  scope: "user" | "project";
  agentDir: string;
  projectDir?: string;
}): Promise<SkillEntry> {
  const cleanRepo = params.source.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "");
  const cleanSkillId = params.skillId.trim();
  if (!cleanRepo.includes("/") || !cleanSkillId) {
    throw new Error("Invalid skill source or skillId");
  }

  const branches = ["main", "master"];
  const relPaths = [
    `skills/${cleanSkillId}/SKILL.md`,
    `${cleanSkillId}/SKILL.md`,
    `.claude/skills/${cleanSkillId}/SKILL.md`,
    `.pi/skills/${cleanSkillId}/SKILL.md`,
    "SKILL.md",
  ];

  let fetchedContent = "";
  for (const branch of branches) {
    for (const rel of relPaths) {
      const url = `https://raw.githubusercontent.com/${cleanRepo}/${branch}/${rel}`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) continue;
        const text = await res.text();
        if (text.trim() && !/^\s*<!doctype\s+html/i.test(text)) {
          fetchedContent = text;
          break;
        }
      } catch {
        // Try next candidate
      }
    }
    if (fetchedContent) break;
  }

  if (!fetchedContent) {
    throw new Error(`Could not download SKILL.md for ${cleanRepo}/${cleanSkillId}`);
  }

  const safeFolder =
    cleanSkillId.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "skill";
  const targetDir =
    params.scope === "project"
      ? path.join(params.projectDir || process.cwd(), ".pi", "skills", safeFolder)
      : path.join(params.agentDir, "skills", safeFolder);

  fs.mkdirSync(targetDir, { recursive: true });
  const filePath = path.join(targetDir, "SKILL.md");
  fs.writeFileSync(filePath, fetchedContent, "utf8");

  return {
    id: `${params.scope}:${safeFolder}:${filePath}`,
    name: params.name || safeFolder,
    description: params.description || "",
    scope: params.scope,
    filePath,
    dirPath: targetDir,
    disableModelInvocation: false,
    content: fetchedContent,
  };
}
