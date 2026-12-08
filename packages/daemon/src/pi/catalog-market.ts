import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_MCP_MARKET_SOURCES,
  DEFAULT_SKILL_MARKET_SOURCES,
  type MarketIndexSource,
  type MarketplaceMcpInput,
  type MarketplaceMcpServer,
  type MarketplaceSkill,
  type SkillEntry,
} from "@pic/protocol";

const CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheBucket<T> {
  expiresAt: number;
  data: T;
}

const sourceCache = new Map<string, CacheBucket<unknown>>();

function getCached<T>(key: string, forceRefresh?: boolean): T | undefined {
  if (forceRefresh) return undefined;
  const hit = sourceCache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    sourceCache.delete(key);
    return undefined;
  }
  return hit.data as T;
}

function setCached<T>(key: string, data: T): void {
  sourceCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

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
    publisher: "Upstash",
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
    publisher: "Microsoft",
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
    publisher: "Google",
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
    publisher: "GitHub",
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
    publisher: "Cognition",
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
    publisher: "Exa",
  },
  {
    id: "filesystem",
    name: "Filesystem",
    description: "Scoped file operations outside or across allowed local directories.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem",
    isOfficial: true,
    publisher: "Model Context Protocol",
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
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/fetch",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "memory",
    name: "Memory Graph",
    description: "Persistent knowledge graph memory shared across sessions.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/memory",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "sequential-thinking",
    name: "Sequential Thinking",
    description: "Structured step-by-step reasoning scratchpad for complex problem solving.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/sequentialthinking",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "git",
    name: "Git",
    description: "Inspect Git repositories, commit history, branches, diffs, and logs.",
    category: "dev",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-git"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/git",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "time",
    name: "Time & Timezone",
    description: "Current time lookup and accurate timezone conversions.",
    category: "productivity",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-time"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/time",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "everything",
    name: "Everything (Reference)",
    description: "Official MCP reference server demonstrating prompts, resources, and tools.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-everything"],
    homepage: "https://github.com/modelcontextprotocol/servers/tree/main/src/everything",
    isOfficial: true,
    publisher: "Model Context Protocol",
  },
  {
    id: "puppeteer",
    name: "Puppeteer",
    description: "Headless Chromium automation, page navigation, and screenshot capture.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-puppeteer"],
    homepage: "https://github.com/modelcontextprotocol/servers-archived/tree/main/src/puppeteer",
    publisher: "Model Context Protocol",
  },
  {
    id: "sentry",
    name: "Sentry",
    description: "Inspect application errors, stack traces, issues, and release health.",
    category: "dev",
    transport: "http",
    url: "https://mcp.sentry.dev/mcp",
    homepage: "https://docs.sentry.io/product/sentry-mcp/",
    isOfficial: true,
    publisher: "Sentry",
  },
  {
    id: "linear",
    name: "Linear",
    description: "Read and manage Linear issues, projects, cycles, and comments.",
    category: "productivity",
    transport: "http",
    url: "https://mcp.linear.app/mcp",
    homepage: "https://linear.app/docs/mcp",
    isOfficial: true,
    publisher: "Linear",
  },
  {
    id: "notion",
    name: "Notion",
    description: "Search, read, create, and update Notion workspaces, databases, and pages.",
    category: "productivity",
    transport: "http",
    url: "https://mcp.notion.com/mcp",
    homepage: "https://developers.notion.com/docs/mcp",
    isOfficial: true,
    publisher: "Notion",
  },
  {
    id: "atlassian",
    name: "Atlassian",
    description: "Search and manage Jira issues, Confluence pages, and team docs.",
    category: "productivity",
    transport: "http",
    url: "https://mcp.atlassian.com/v1/mcp",
    homepage: "https://www.atlassian.com/platform/remote-mcp-server",
    isOfficial: true,
    publisher: "Atlassian",
  },
  {
    id: "figma",
    name: "Figma",
    description: "Extract design tokens, frames, components, and Dev Mode specs from Figma.",
    category: "dev",
    transport: "http",
    url: "https://mcp.figma.com/mcp",
    homepage: "https://help.figma.com/hc/en-us/articles/32132100833559",
    isOfficial: true,
    publisher: "Figma",
  },
  {
    id: "supabase",
    name: "Supabase",
    description: "Manage Supabase databases, SQL queries, migrations, edge functions, and logs.",
    category: "database",
    transport: "http",
    url: "https://mcp.supabase.com/mcp",
    homepage: "https://supabase.com/docs/guides/getting-started/mcp",
    isOfficial: true,
    publisher: "Supabase",
  },
  {
    id: "neon",
    name: "Neon Postgres",
    description: "Branchable serverless Postgres management, SQL execution, and schema inspection.",
    category: "database",
    transport: "http",
    url: "https://mcp.neon.tech/mcp",
    homepage: "https://neon.com/docs/ai/neon-mcp-server",
    isOfficial: true,
    publisher: "Neon",
  },
  {
    id: "postgres",
    name: "PostgreSQL",
    description: "Read-only schema inspection and SQL query execution against Postgres databases.",
    category: "database",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres"],
    isOfficial: true,
    publisher: "Model Context Protocol",
    inputs: [
      {
        name: "connectionString",
        label: "Postgres Connection URI",
        kind: "arg",
        required: true,
        placeholder: "postgresql://user:pass@localhost:5432/dbname",
      },
    ],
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
    id: "redis",
    name: "Redis",
    description: "Manage keys, hashes, streams, and vector search on Redis instances.",
    category: "database",
    transport: "stdio",
    command: "uvx",
    args: ["redis-mcp-server"],
    homepage: "https://github.com/redis/mcp-redis",
    isOfficial: true,
    publisher: "Redis",
    inputs: [
      {
        name: "REDIS_URL",
        label: "Redis URL",
        kind: "env",
        secret: true,
        required: false,
        defaultValue: "redis://localhost:6379",
        placeholder: "redis://localhost:6379",
      },
    ],
  },
  {
    id: "mongodb",
    name: "MongoDB",
    description: "Inspect collections, run aggregations, and manage MongoDB clusters.",
    category: "database",
    transport: "stdio",
    command: "npx",
    args: ["-y", "mongodb-mcp-server"],
    homepage: "https://github.com/mongodb-js/mongodb-mcp-server",
    isOfficial: true,
    publisher: "MongoDB",
    inputs: [
      {
        name: "MDB_MCP_CONNECTION_STRING",
        label: "MongoDB Connection String",
        kind: "env",
        secret: true,
        required: false,
        placeholder: "mongodb://localhost:27017",
      },
    ],
  },
  {
    id: "qdrant",
    name: "Qdrant Vector",
    description: "Store and retrieve semantic embeddings using Qdrant vector collections.",
    category: "database",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-qdrant"],
    homepage: "https://github.com/qdrant/mcp-server-qdrant",
    isOfficial: true,
    publisher: "Qdrant",
    inputs: [
      {
        name: "QDRANT_URL",
        label: "Qdrant URL",
        kind: "env",
        required: false,
        defaultValue: "http://localhost:6333",
        placeholder: "http://localhost:6333",
      },
    ],
  },
  {
    id: "prisma",
    name: "Prisma",
    description: "Inspect Prisma Postgres instances, schemas, and run migrations.",
    category: "database",
    transport: "stdio",
    command: "npx",
    args: ["-y", "prisma", "mcp"],
    homepage: "https://www.prisma.io/docs/orm/more/ai-tools/mcp-server",
    isOfficial: true,
    publisher: "Prisma",
  },
  {
    id: "stripe",
    name: "Stripe",
    description: "Look up Stripe customers, invoices, subscriptions, products, and docs.",
    category: "database",
    transport: "http",
    url: "https://mcp.stripe.com",
    homepage: "https://docs.stripe.com/mcp",
    isOfficial: true,
    publisher: "Stripe",
  },
  {
    id: "vercel",
    name: "Vercel",
    description: "Inspect deployments, build logs, projects, and domains on Vercel.",
    category: "dev",
    transport: "http",
    url: "https://mcp.vercel.com",
    homepage: "https://vercel.com/docs/mcp/vercel-mcp",
    isOfficial: true,
    publisher: "Vercel",
  },
  {
    id: "cloudflare-docs",
    name: "Cloudflare Docs",
    description: "Official documentation search across Workers, Pages, R2, D1, and KV.",
    category: "docs",
    transport: "http",
    url: "https://docs.mcp.cloudflare.com/mcp",
    homepage: "https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/",
    isOfficial: true,
    publisher: "Cloudflare",
  },
  {
    id: "microsoft-learn",
    name: "Microsoft Learn",
    description: "Search Microsoft Learn documentation, Azure guides, and .NET references.",
    category: "docs",
    transport: "http",
    url: "https://learn.microsoft.com/api/mcp",
    homepage: "https://learn.microsoft.com",
    isOfficial: true,
    publisher: "Microsoft",
  },
  {
    id: "aws-docs",
    name: "AWS Documentation",
    description: "Search official AWS service docs, API references, and architecture best practices.",
    category: "docs",
    transport: "stdio",
    command: "uvx",
    args: ["awslabs.aws-documentation-mcp-server@latest"],
    homepage: "https://github.com/awslabs/mcp",
    isOfficial: true,
    publisher: "AWS",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    description: "Search models, datasets, Spaces, and papers on the Hugging Face Hub.",
    category: "search",
    transport: "http",
    url: "https://huggingface.co/mcp",
    homepage: "https://huggingface.co/settings/mcp",
    isOfficial: true,
    publisher: "Hugging Face",
  },
  {
    id: "coderabbit",
    name: "CodeRabbit",
    description: "Automated pull request reviews, summaries, and triage insights.",
    category: "dev",
    transport: "http",
    url: "https://mcp.coderabbit.ai/",
    homepage: "https://docs.coderabbit.ai",
    isOfficial: true,
    publisher: "CodeRabbit",
  },
  {
    id: "anysearch",
    name: "AnySearch",
    description: "Real-time web, research paper, code, and security search returning clean markdown.",
    category: "search",
    transport: "http",
    url: "https://api.anysearch.com/mcp",
    homepage: "https://github.com/anysearch-ai/anysearch-mcp-server",
    publisher: "AnySearch",
    inputs: [
      {
        name: "Authorization",
        label: "API Key (Optional)",
        kind: "header",
        secret: true,
        required: false,
        placeholder: "Bearer as_sk_...",
      },
    ],
  },
  {
    id: "brave-search",
    name: "Brave Search",
    description: "Privacy-focused web and local search powered by the Brave Search API.",
    category: "search",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@brave/brave-search-mcp-server"],
    homepage: "https://github.com/brave/brave-search-mcp-server",
    isOfficial: true,
    publisher: "Brave",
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
    homepage: "https://github.com/firecrawl/firecrawl-mcp-server",
    isOfficial: true,
    publisher: "Firecrawl",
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
    homepage: "https://github.com/tavily-ai/tavily-mcp",
    isOfficial: true,
    publisher: "Tavily",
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
  {
    id: "perplexity",
    name: "Perplexity Sonar",
    description: "Grounded real-time web Q&A and citations powered by Perplexity Sonar API.",
    category: "search",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@perplexity-ai/mcp-server"],
    homepage: "https://github.com/perplexityai/modelcontextprotocol",
    isOfficial: true,
    publisher: "Perplexity",
    inputs: [
      {
        name: "PERPLEXITY_API_KEY",
        label: "Perplexity API Key",
        kind: "env",
        secret: true,
        required: true,
        placeholder: "pplx-...",
      },
    ],
  },
  {
    id: "slack",
    name: "Slack",
    description: "Search channels, read threads, post updates, and react in Slack workspaces.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-slack"],
    publisher: "Model Context Protocol",
    inputs: [
      {
        name: "SLACK_BOT_TOKEN",
        label: "Slack Bot Token",
        kind: "env",
        secret: true,
        required: true,
        placeholder: "xoxb-...",
      },
      {
        name: "SLACK_TEAM_ID",
        label: "Slack Team ID",
        kind: "env",
        required: true,
        placeholder: "T01234567",
      },
    ],
  },
  {
    id: "docker",
    name: "Docker",
    description: "Manage containers, images, volumes, compose stacks, and inspect logs.",
    category: "dev",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-docker"],
    homepage: "https://github.com/ckreiling/mcp-server-docker",
    publisher: "Docker Community",
  },
  {
    id: "kubernetes",
    name: "Kubernetes",
    description: "Inspect pods, logs, deployments, services, and events across clusters.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "kubernetes-mcp-server@latest"],
    homepage: "https://github.com/containers/kubernetes-mcp-server",
    publisher: "Containers",
  },
  {
    id: "obsidian",
    name: "Obsidian Vault",
    description: "Read, search, and create linked markdown notes inside an Obsidian vault.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "mcp-obsidian"],
    inputs: [
      {
        name: "vaultPath",
        label: "Obsidian Vault Directory",
        kind: "arg",
        required: true,
        placeholder: "D:\\Notes\\Obsidian",
      },
    ],
  },
  {
    id: "datadog",
    name: "Datadog",
    description: "Query Datadog metrics, traces, logs, and monitors during incident triage.",
    category: "dev",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@winor30/mcp-server-datadog"],
    publisher: "Community",
    inputs: [
      {
        name: "DATADOG_API_KEY",
        label: "Datadog API Key",
        kind: "env",
        secret: true,
        required: true,
      },
      {
        name: "DATADOG_APP_KEY",
        label: "Datadog App Key",
        kind: "env",
        secret: true,
        required: true,
      },
    ],
  },
  {
    id: "everme-memory",
    name: "EverMe Memory",
    description: "Cross-device persistent semantic memory for coding preferences and decisions.",
    category: "productivity",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@everme/memory-mcp"],
    homepage: "https://github.com/EverMind-AI/EverMe",
    publisher: "EverMind",
  },
  {
    id: "arxiv",
    name: "arXiv Papers",
    description: "Search arXiv papers, fetch abstracts, and inspect full LaTeX/PDF research texts.",
    category: "docs",
    transport: "stdio",
    command: "uvx",
    args: ["arxiv-mcp-server"],
    homepage: "https://github.com/blazickjp/arxiv-mcp-server",
    publisher: "Community",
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
    id: "vercel-labs/agent-skills/vercel-composition-patterns",
    skillId: "vercel-composition-patterns",
    name: "vercel-composition-patterns",
    source: "vercel-labs/agent-skills",
    description: "Compound React component API design avoiding boolean prop proliferation.",
    category: "dev",
    installs: 52000,
    isOfficial: true,
    repoUrl: "https://github.com/vercel-labs/agent-skills",
  },
  {
    id: "obra/superpowers/executing-plans",
    skillId: "executing-plans",
    name: "executing-plans",
    source: "obra/superpowers",
    description: "Step-by-step plan execution with checkpoint reviews and rollback safety.",
    category: "productivity",
    installs: 49000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "obra/superpowers/subagent-driven-development",
    skillId: "subagent-driven-development",
    name: "subagent-driven-development",
    source: "obra/superpowers",
    description: "Delegate scoped implementation slices to subagents with spec & quality reviews.",
    category: "productivity",
    installs: 48000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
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
    id: "better-auth/skills/better-auth-best-practices",
    skillId: "better-auth-best-practices",
    name: "better-auth-best-practices",
    source: "better-auth/skills",
    description: "Authentication, session security, OAuth, and organization setup with Better Auth.",
    category: "dev",
    installs: 41000,
    isOfficial: true,
    repoUrl: "https://github.com/better-auth/skills",
  },
  {
    id: "stripe/agent-toolkit/stripe-best-practices",
    skillId: "stripe-best-practices",
    name: "stripe-best-practices",
    source: "stripe/agent-toolkit",
    description: "Reliable Checkout, webhooks, idempotency keys, and billing integration patterns.",
    category: "dev",
    installs: 39000,
    isOfficial: true,
    repoUrl: "https://github.com/stripe/agent-toolkit",
  },
  {
    id: "expo/skills/building-native-ui",
    skillId: "building-native-ui",
    name: "building-native-ui",
    source: "expo/skills",
    description: "Fluid React Native and Expo Router navigation, animations, and platform conventions.",
    category: "design",
    installs: 37000,
    isOfficial: true,
    repoUrl: "https://github.com/expo/skills",
  },
  {
    id: "obra/superpowers/using-git-worktrees",
    skillId: "using-git-worktrees",
    name: "using-git-worktrees",
    source: "obra/superpowers",
    description: "Isolate parallel feature branches cleanly using git worktrees.",
    category: "dev",
    installs: 36000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "anthropics/skills/algorithmic-art",
    skillId: "algorithmic-art",
    name: "algorithmic-art",
    source: "anthropics/skills",
    description: "Generative art and interactive creative coding using p5.js and seeded shaders.",
    category: "design",
    installs: 34000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/theme-factory",
    skillId: "theme-factory",
    name: "theme-factory",
    source: "anthropics/skills",
    description: "Apply cohesive typography, color palettes, and editorial styling to slide decks and docs.",
    category: "design",
    installs: 32000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "anthropics/skills/internal-comms",
    skillId: "internal-comms",
    name: "internal-comms",
    source: "anthropics/skills",
    description: "Draft crisp status updates, incident postmortems, and engineering newsletters.",
    category: "docs",
    installs: 31000,
    isOfficial: true,
    repoUrl: "https://github.com/anthropics/skills",
  },
  {
    id: "vercel-labs/agent-skills/react-native-skills",
    skillId: "react-native-skills",
    name: "react-native-skills",
    source: "vercel-labs/agent-skills",
    description: "List virtualization, native animations, and mobile performance guidelines.",
    category: "dev",
    installs: 29000,
    isOfficial: true,
    repoUrl: "https://github.com/vercel-labs/agent-skills",
  },
  {
    id: "obra/superpowers/receiving-code-review",
    skillId: "receiving-code-review",
    name: "receiving-code-review",
    source: "obra/superpowers",
    description: "Verify review feedback critically against codebase invariants before applying changes.",
    category: "productivity",
    installs: 28000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "huggingface/skills/hf-cli",
    skillId: "hf-cli",
    name: "hf-cli",
    source: "huggingface/skills",
    description: "Download models, push datasets, and manage repositories on Hugging Face Hub.",
    category: "dev",
    installs: 27000,
    isOfficial: true,
    repoUrl: "https://github.com/huggingface/skills",
  },
  {
    id: "obra/superpowers/finishing-a-development-branch",
    skillId: "finishing-a-development-branch",
    name: "finishing-a-development-branch",
    source: "obra/superpowers",
    description: "Clean commit hygiene, verification checklist, and PR/merge readiness gate.",
    category: "productivity",
    installs: 26000,
    isOfficial: false,
    repoUrl: "https://github.com/obra/superpowers",
  },
  {
    id: "trailofbits/skills/static-analysis",
    skillId: "static-analysis",
    name: "static-analysis",
    source: "trailofbits/skills",
    description: "Run Semgrep, CodeQL, and SARIF static security auditing across repositories.",
    category: "dev",
    installs: 24000,
    isOfficial: false,
    repoUrl: "https://github.com/trailofbits/skills",
  },
  {
    id: "trailofbits/skills/differential-review",
    skillId: "differential-review",
    name: "differential-review",
    source: "trailofbits/skills",
    description: "Security-focused git diff auditing for regressions and blast-radius analysis.",
    category: "dev",
    installs: 22000,
    isOfficial: false,
    repoUrl: "https://github.com/trailofbits/skills",
  },
];

function inferSkillCategory(id: string, desc = ""): MarketplaceSkill["category"] {
  const hay = `${id} ${desc}`.toLowerCase();
  if (/(design|ui|ux|css|tailwind|figma|canvas|art|theme|video|remotion)/.test(hay)) {
    return "design";
  }
  if (/(pdf|docx|xlsx|pptx|doc|write|rfc|markdown|readme|spec|report|comms)/.test(hay)) {
    return "docs";
  }
  if (/(plan|brainstorm|review|workflow|parallel|search|find|manage|habit|memory)/.test(hay)) {
    return "productivity";
  }
  return "dev";
}

function inferMcpCategory(name: string, desc = ""): MarketplaceMcpServer["category"] {
  const hay = `${name} ${desc}`.toLowerCase();
  if (/(search|exa|brave|tavily|firecrawl|fetch|perplexity|crawl|scrape|rag)/.test(hay)) {
    return "search";
  }
  if (/(postgres|sqlite|mysql|mongo|redis|neon|supabase|sql|qdrant|prisma|db|database)/.test(hay)) {
    return "database";
  }
  if (/(doc|wiki|learn|context7|arxiv|paper|manual|reference)/.test(hay)) {
    return "docs";
  }
  if (/(notion|linear|slack|discord|obsidian|calendar|memory|time|thinking|atlassian|jira)/.test(hay)) {
    return "productivity";
  }
  return "dev";
}

function cleanMcpShortName(fullName: string): string {
  const tail = (fullName.split("/").pop() || fullName).toLowerCase();
  let clean = tail;
  for (const p of ["mcp-server-", "server-", "mcp-"]) {
    if (clean.startsWith(p)) {
      clean = clean.slice(p.length);
    }
  }
  for (const s of ["-mcp-server", "-mcp", "-server", "_mcp", ".mcp"]) {
    if (clean.endsWith(s)) {
      clean = clean.slice(0, clean.length - s.length);
    }
  }
  return clean || tail;
}

function extractBalancedJsonArray(input: string, startOffset: number): string | null {
  const bracketIdx = input.indexOf("[", startOffset);
  if (bracketIdx < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = bracketIdx; i < input.length; i += 1) {
    const ch = input[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "[") {
      depth += 1;
    } else if (ch === "]") {
      depth -= 1;
      if (depth === 0) {
        return input.slice(bracketIdx, i + 1);
      }
    }
  }
  return null;
}

/**
 * Parse initialSkills JSON embedded inside skills.sh HTML (both escaped Next.js RSC and plain JSON).
 */
export function parseSkillsShHtml(html: string): Array<{
  source: string;
  skillId: string;
  name: string;
  installs: number;
  isOfficial?: boolean;
}> {
  const escapedKey = 'initialSkills\\":';
  const plainKey = '"initialSkills":';
  const escIdx = html.indexOf(escapedKey);
  const plainIdx = html.indexOf(plainKey);

  let rawSlice = "";
  let isEscaped = false;
  if (escIdx >= 0) {
    isEscaped = true;
    rawSlice = html.slice(escIdx + escapedKey.length, escIdx + escapedKey.length + 1_200_000);
    rawSlice = rawSlice.replace(/\\\\/g, "\\").replace(/\\"/g, '"');
  } else if (plainIdx >= 0) {
    rawSlice = html.slice(plainIdx + plainKey.length, plainIdx + plainKey.length + 1_200_000);
  } else {
    return [];
  }

  const arrayText = extractBalancedJsonArray(rawSlice, 0);
  if (!arrayText) return [];

  try {
    const parsed = JSON.parse(arrayText) as Array<{
      source?: unknown;
      skillId?: unknown;
      name?: unknown;
      installs?: unknown;
      isOfficial?: unknown;
    }>;
    if (!Array.isArray(parsed)) return [];
    const repoRe = /^[\w.-]+\/[\w.-]+$/;
    const out: Array<{
      source: string;
      skillId: string;
      name: string;
      installs: number;
      isOfficial?: boolean;
    }> = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const src = typeof item.source === "string" ? item.source.trim() : "";
      const sid = typeof item.skillId === "string" ? item.skillId.trim() : "";
      const nm = typeof item.name === "string" ? item.name.trim() : sid;
      if (!repoRe.test(src) || !sid) continue;
      out.push({
        source: src,
        skillId: sid,
        name: nm || sid,
        installs: typeof item.installs === "number" && Number.isFinite(item.installs) ? item.installs : 0,
        ...(typeof item.isOfficial === "boolean" ? { isOfficial: item.isOfficial } : {}),
      });
    }
    return out;
  } catch {
    if (isEscaped) {
      return [];
    }
    return [];
  }
}

export function normalizeGithubRepo(input: string): string {
  return input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/(tree|blob)\/.*$/i, "")
    .replace(/^\/+|\/+$/g, "");
}

export function parseCustomSkillsJson(
  raw: unknown,
  sourceName: string,
  fallbackRepoUrl = "",
): MarketplaceSkill[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? ((raw as { skills?: unknown[]; items?: unknown[] }).skills ??
        (raw as { skills?: unknown[]; items?: unknown[] }).items ??
        [])
      : [];
  if (!Array.isArray(list)) return [];

  const out: MarketplaceSkill[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const rawId = typeof item.id === "string" ? item.id.trim() : "";
    const skillId =
      typeof item.skillId === "string" && item.skillId.trim()
        ? item.skillId.trim()
        : typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : rawId.split("/").pop() || "";
    const repoSource =
      typeof item.source === "string" && item.source.trim()
        ? normalizeGithubRepo(item.source)
        : typeof item.repo === "string" && item.repo.trim()
          ? normalizeGithubRepo(item.repo)
          : fallbackRepoUrl
            ? normalizeGithubRepo(fallbackRepoUrl)
            : "";
    if (!skillId || !repoSource) continue;
    const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : skillId;
    const description =
      typeof item.description === "string" && item.description.trim()
        ? item.description.trim()
        : `Skill from ${repoSource}`;
    const cat =
      item.category === "dev" ||
      item.category === "docs" ||
      item.category === "design" ||
      item.category === "productivity"
        ? item.category
        : inferSkillCategory(skillId, description);

    out.push({
      id: rawId || `${repoSource}/${skillId}`,
      skillId,
      name,
      source: repoSource,
      description,
      category: cat,
      installs: typeof item.installs === "number" && Number.isFinite(item.installs) ? item.installs : 0,
      isOfficial: Boolean(item.isOfficial),
      repoUrl:
        typeof item.repoUrl === "string" && item.repoUrl.trim()
          ? item.repoUrl.trim()
          : `https://github.com/${repoSource}`,
      ...(typeof item.skillPath === "string" && item.skillPath.trim()
        ? { skillPath: item.skillPath.trim() }
        : {}),
      indexSource: sourceName,
    });
  }
  return out;
}

interface RegistryServerRow {
  server?: {
    name?: string;
    title?: string;
    description?: string;
    websiteUrl?: string;
    remotes?: Array<{
      type?: string;
      url?: string;
      headers?: Array<{
        name?: string;
        description?: string;
        value?: string;
        isRequired?: boolean;
        isSecret?: boolean;
      }>;
    }>;
    packages?: Array<{
      registryType?: string;
      identifier?: string;
      transport?: { type?: string };
      environmentVariables?: Array<{
        name?: string;
        description?: string;
        isRequired?: boolean;
        isSecret?: boolean;
      }>;
    }>;
    repository?: { url?: string };
  };
  _meta?: Record<string, { status?: string }>;
}

function registryRowToMcpServer(
  row: RegistryServerRow,
  sourceName: string,
): MarketplaceMcpServer | null {
  const metaMap = (row as Record<string, Record<string, { status?: string }> | undefined>)["_meta"];
  const st = metaMap?.["io.modelcontextprotocol.registry/official"]?.status;
  if (st && st !== "active") return null;
  const srv = row.server;
  if (!srv?.name) return null;

  // Skip auto-generated wrapper mirrors when official direct exists later/earlier
  const shortId = cleanMcpShortName(srv.name);
  const title = srv.title?.trim() || shortId;
  const desc = srv.description?.trim() || `MCP Registry server (${srv.name})`;
  const homepage = srv.websiteUrl?.trim() || srv.repository?.url?.trim();
  const repoOwner =
    srv.repository?.url?.match(/github\.com\/([^/]+)/i)?.[1] ||
    (srv.name.startsWith("io.github.") ? srv.name.slice("io.github.".length).split("/")[0] : undefined);

  const remote = srv.remotes?.find(
    (r) => r.url && /^https?:\/\//i.test(r.url) && !r.url.includes("{"),
  );
  if (remote?.url) {
    const inputs: MarketplaceMcpInput[] = [];
    for (const h of remote.headers ?? []) {
      if (!h.name) continue;
      if (h.isRequired || h.isSecret) {
        inputs.push({
          name: h.name,
          label: h.name,
          description: h.description,
          kind: "header",
          secret: Boolean(h.isSecret),
          required: Boolean(h.isRequired),
        });
      }
    }
    return {
      id: shortId,
      name: title,
      description: desc,
      category: inferMcpCategory(`${shortId} ${title}`, desc),
      transport: "http",
      url: remote.url,
      homepage,
      publisher: repoOwner,
      isOfficial: !srv.name.startsWith("ai.smithery/"),
      indexSource: sourceName,
      ...(inputs.length > 0 ? { inputs } : {}),
    };
  }

  const pkg = srv.packages?.find(
    (p) =>
      p.identifier &&
      (p.registryType === "npm" || p.registryType === "pypi") &&
      (!p.transport?.type || p.transport.type === "stdio"),
  );
  if (pkg?.identifier) {
    const inputs: MarketplaceMcpInput[] = [];
    for (const env of pkg.environmentVariables ?? []) {
      if (!env.name) continue;
      if (env.isRequired || env.isSecret) {
        inputs.push({
          name: env.name,
          label: env.name,
          description: env.description,
          kind: "env",
          secret: Boolean(env.isSecret),
          required: Boolean(env.isRequired),
        });
      }
    }
    return {
      id: shortId,
      name: title,
      description: desc,
      category: inferMcpCategory(`${shortId} ${title}`, desc),
      transport: "stdio",
      command: pkg.registryType === "npm" ? "npx" : "uvx",
      args: pkg.registryType === "npm" ? ["-y", pkg.identifier] : [pkg.identifier],
      homepage,
      publisher: repoOwner,
      isOfficial: false,
      indexSource: sourceName,
      ...(inputs.length > 0 ? { inputs } : {}),
    };
  }

  return null;
}

export function parseCustomMcpJson(raw: unknown, sourceName: string): MarketplaceMcpServer[] {
  if (!raw || typeof raw !== "object") return [];

  // Format 1: Standard MCP config map { mcpServers: { [name]: { command, args, url, env, headers } } }
  const asObj = raw as Record<string, unknown>;
  if (asObj.mcpServers && typeof asObj.mcpServers === "object" && !Array.isArray(asObj.mcpServers)) {
    const entries = Object.entries(asObj.mcpServers as Record<string, Record<string, unknown>>);
    const out: MarketplaceMcpServer[] = [];
    for (const [id, cfg] of entries) {
      if (!cfg || typeof cfg !== "object") continue;
      const url = typeof cfg.url === "string" ? cfg.url.trim() : "";
      const command = typeof cfg.command === "string" ? cfg.command.trim() : "";
      if (!url && !command) continue;
      const desc =
        typeof cfg.description === "string" && cfg.description.trim()
          ? cfg.description.trim()
          : `${url ? "Remote HTTP" : "Local stdio"} MCP server`;
      out.push({
        id,
        name: typeof cfg.name === "string" && cfg.name.trim() ? cfg.name.trim() : id,
        description: desc,
        category: inferMcpCategory(id, desc),
        transport: url ? "http" : "stdio",
        ...(url ? { url } : { command }),
        ...(Array.isArray(cfg.args) ? { args: cfg.args.map(String) } : {}),
        ...(cfg.env && typeof cfg.env === "object"
          ? { env: cfg.env as Record<string, string> }
          : {}),
        ...(cfg.headers && typeof cfg.headers === "object"
          ? { headers: cfg.headers as Record<string, string> }
          : {}),
        indexSource: sourceName,
      });
    }
    return out;
  }

  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(asObj.servers)
      ? asObj.servers
      : Array.isArray(asObj.items)
        ? asObj.items
        : [];
  if (!Array.isArray(list)) return [];

  const out: MarketplaceMcpServer[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (rec.server && typeof rec.server === "object") {
      const converted = registryRowToMcpServer(rec as RegistryServerRow, sourceName);
      if (converted) out.push(converted);
      continue;
    }
    const id = typeof rec.id === "string" ? rec.id.trim() : typeof rec.name === "string" ? rec.name.trim() : "";
    const name = typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : id;
    const url = typeof rec.url === "string" ? rec.url.trim() : "";
    const command = typeof rec.command === "string" ? rec.command.trim() : "";
    if (!id || (!url && !command)) continue;
    const desc =
      typeof rec.description === "string" && rec.description.trim()
        ? rec.description.trim()
        : `MCP server (${name})`;
    const cat =
      rec.category === "dev" ||
      rec.category === "search" ||
      rec.category === "docs" ||
      rec.category === "database" ||
      rec.category === "productivity"
        ? rec.category
        : inferMcpCategory(`${id} ${name}`, desc);
    out.push({
      id,
      name,
      description: desc,
      category: cat,
      transport: url ? "http" : "stdio",
      ...(url ? { url } : { command }),
      ...(Array.isArray(rec.args) ? { args: rec.args.map(String) } : {}),
      ...(typeof rec.homepage === "string" ? { homepage: rec.homepage } : {}),
      ...(typeof rec.publisher === "string" ? { publisher: rec.publisher } : {}),
      isOfficial: Boolean(rec.isOfficial),
      indexSource: sourceName,
    });
  }
  return out;
}

async function fetchSkillsShCatalog(
  source: MarketIndexSource,
  query: string,
  forceRefresh?: boolean,
): Promise<MarketplaceSkill[]> {
  const baseUrl = (source.url || "https://www.skills.sh").replace(/\/+$/, "");
  const cacheKey = `skills-sh:${baseUrl}`;
  let baseList = getCached<MarketplaceSkill[]>(cacheKey, forceRefresh);

  if (!baseList) {
    try {
      const [homeRes, trendingRes] = await Promise.allSettled([
        fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(7000) }),
        fetch(`${baseUrl}/trending`, { signal: AbortSignal.timeout(7000) }),
      ]);
      const merged = new Map<string, MarketplaceSkill>();

      const ingestHtml = async (res: PromiseSettledResult<Response>, fallbackRank: number) => {
        if (res.status !== "fulfilled" || !res.value.ok) return;
        const html = await res.value.text();
        const entries = parseSkillsShHtml(html);
        for (let i = 0; i < entries.length; i += 1) {
          const item = entries[i]!;
          const key = `${item.source}/${item.skillId}`.toLowerCase();
          const prev = merged.get(key);
          const installs = item.installs > 0 ? item.installs : prev?.installs ?? Math.max(0, fallbackRank - i);
          merged.set(key, {
            id: `${item.source}/${item.skillId}`,
            skillId: item.skillId,
            name: item.name,
            source: item.source,
            description: prev?.description || `Popular agent skill from ${item.source}`,
            category: inferSkillCategory(item.skillId),
            installs,
            isOfficial: Boolean(item.isOfficial || prev?.isOfficial),
            repoUrl: `https://github.com/${item.source}`,
            indexSource: source.name,
          });
        }
      };

      await ingestHtml(homeRes, 10000);
      await ingestHtml(trendingRes, 2000);

      if (merged.size > 0) {
        baseList = Array.from(merged.values());
        setCached(cacheKey, baseList);
      }
    } catch {
      baseList = undefined;
    }
  }

  const outMap = new Map<string, MarketplaceSkill>();
  for (const s of baseList ?? []) {
    outMap.set(`${s.source}/${s.skillId}`.toLowerCase(), s);
  }

  if (query.length >= 2) {
    try {
      const res = await fetch(
        `${baseUrl}/api/search?q=${encodeURIComponent(query)}&limit=200`,
        { signal: AbortSignal.timeout(5000), headers: { Accept: "application/json" } },
      );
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
        for (const item of json.skills ?? []) {
          const skillId = item.skillId || item.name;
          const repoSource = item.source;
          if (!skillId || !repoSource) continue;
          const key = `${repoSource}/${skillId}`.toLowerCase();
          if (outMap.has(key)) continue;
          outMap.set(key, {
            id: item.id || `${repoSource}/${skillId}`,
            skillId,
            name: item.name || skillId,
            source: repoSource,
            description: item.description || `Skill from ${repoSource}`,
            category: inferSkillCategory(skillId, item.description),
            installs: item.installs ?? 0,
            isOfficial: false,
            repoUrl: `https://github.com/${repoSource}`,
            indexSource: source.name,
          });
        }
      }
    } catch {
      // Ignore search network errors; cached base list still applies
    }
  }

  return Array.from(outMap.values());
}

async function fetchGithubRepoTree(cleanRepo: string): Promise<Array<{ path: string; type: string }>> {
  const res = await fetch(
    `https://api.github.com/repos/${cleanRepo}/git/trees/HEAD?recursive=1`,
    {
      signal: AbortSignal.timeout(7000),
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "piC-Desktop",
      },
    },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { tree?: Array<{ path?: string; type?: string }> };
  return (data.tree ?? [])
    .filter((item): item is { path: string; type: string } => Boolean(item.path && item.type))
    .map((item) => ({ path: item.path, type: item.type }));
}

async function fetchGithubRepoSkills(
  source: MarketIndexSource,
  forceRefresh?: boolean,
): Promise<MarketplaceSkill[]> {
  const cleanRepo = normalizeGithubRepo(source.url);
  if (!cleanRepo.includes("/")) return [];
  const cacheKey = `gh-skills:${cleanRepo}`;
  const cached = getCached<MarketplaceSkill[]>(cacheKey, forceRefresh);
  if (cached) return cached;

  try {
    const tree = await fetchGithubRepoTree(cleanRepo);
    const skillFiles = tree.filter(
      (item) =>
        item.type === "blob" &&
        (item.path === "SKILL.md" || item.path.endsWith("/SKILL.md")),
    );
    const repoBaseName = cleanRepo.split("/")[1] || cleanRepo;
    const isOfficialOrg = /^(anthropics|vercel-labs|supabase|cloudflare|prisma|stripe|expo|huggingface)\//i.test(
      cleanRepo,
    );
    const out: MarketplaceSkill[] = [];
    for (const file of skillFiles) {
      const parts = file.path.split("/");
      const parentDir = parts.length >= 2 ? parts[parts.length - 2]! : repoBaseName;
      const skillId = parentDir;
      out.push({
        id: `${cleanRepo}/${skillId}`,
        skillId,
        name: skillId,
        source: cleanRepo,
        description: `Agent skill in ${cleanRepo} (${file.path})`,
        category: inferSkillCategory(skillId),
        installs: isOfficialOrg ? 5000 : 1000,
        isOfficial: isOfficialOrg,
        repoUrl: `https://github.com/${cleanRepo}`,
        skillPath: file.path,
        indexSource: source.name,
      });
    }
    setCached(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

async function fetchJsonUrlSkills(
  source: MarketIndexSource,
  forceRefresh?: boolean,
): Promise<MarketplaceSkill[]> {
  if (!source.url.trim()) return [];
  const cacheKey = `json-skills:${source.url.trim()}`;
  const cached = getCached<MarketplaceSkill[]>(cacheKey, forceRefresh);
  if (cached) return cached;

  try {
    const res = await fetch(source.url.trim(), {
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = parseCustomSkillsJson(json, source.name);
    setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

async function fetchOfficialMcpRegistry(
  source: MarketIndexSource,
  query: string,
  forceRefresh?: boolean,
): Promise<MarketplaceMcpServer[]> {
  const baseUrl = (source.url || "https://registry.modelcontextprotocol.io/v0/servers").replace(
    /\/+$/,
    "",
  );
  const cacheKey = `mcp-registry:${baseUrl}`;
  let baseList = getCached<MarketplaceMcpServer[]>(cacheKey, forceRefresh);

  if (!baseList) {
    try {
      const collected: MarketplaceMcpServer[] = [];
      let cursor = "";
      for (let page = 0; page < 2; page += 1) {
        const sep = baseUrl.includes("?") ? "&" : "?";
        const url = `${baseUrl}${sep}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
        const res = await fetch(url, {
          signal: AbortSignal.timeout(6000),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) break;
        const json = (await res.json()) as {
          servers?: RegistryServerRow[];
          metadata?: { nextCursor?: string };
        };
        for (const row of json.servers ?? []) {
          const item = registryRowToMcpServer(row, source.name);
          if (item) collected.push(item);
        }
        cursor = json.metadata?.nextCursor || "";
        if (!cursor) break;
      }
      if (collected.length > 0) {
        baseList = collected;
        setCached(cacheKey, baseList);
      }
    } catch {
      baseList = undefined;
    }
  }

  const outMap = new Map<string, MarketplaceMcpServer>();
  for (const s of baseList ?? []) {
    if (!outMap.has(s.id.toLowerCase())) {
      outMap.set(s.id.toLowerCase(), s);
    }
  }

  if (query.length >= 2) {
    try {
      const sep = baseUrl.includes("?") ? "&" : "?";
      const res = await fetch(
        `${baseUrl}${sep}search=${encodeURIComponent(query)}&limit=60`,
        { signal: AbortSignal.timeout(4500), headers: { Accept: "application/json" } },
      );
      if (res.ok) {
        const json = (await res.json()) as { servers?: RegistryServerRow[] };
        for (const row of json.servers ?? []) {
          const item = registryRowToMcpServer(row, source.name);
          if (item && !outMap.has(item.id.toLowerCase())) {
            outMap.set(item.id.toLowerCase(), item);
          }
        }
      }
    } catch {
      // Fall back cleanly to cached catalog
    }
  }

  return Array.from(outMap.values());
}

async function fetchGithubRepoMcpServers(
  source: MarketIndexSource,
  forceRefresh?: boolean,
): Promise<MarketplaceMcpServer[]> {
  const cleanRepo = normalizeGithubRepo(source.url);
  if (!cleanRepo.includes("/")) return [];
  const cacheKey = `gh-mcp:${cleanRepo}`;
  const cached = getCached<MarketplaceMcpServer[]>(cacheKey, forceRefresh);
  if (cached) return cached;

  try {
    const tree = await fetchGithubRepoTree(cleanRepo);
    // 1. Direct index files like mcp.json / servers.json if present
    const indexBlob = tree.find(
      (f) =>
        f.type === "blob" &&
        /(^|\/)(mcp|servers|mcp-servers)\.json$/i.test(f.path),
    );
    if (indexBlob) {
      for (const branch of ["main", "master"]) {
        const res = await fetch(
          `https://raw.githubusercontent.com/${cleanRepo}/${branch}/${indexBlob.path}`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (res.ok) {
          const json = await res.json();
          const parsed = parseCustomMcpJson(json, source.name);
          if (parsed.length > 0) {
            setCached(cacheKey, parsed);
            return parsed;
          }
        }
      }
    }

    // 2. Monorepo server directories (e.g. modelcontextprotocol/servers: src/<dir>/package.json or pyproject.toml)
    const dirManifests = tree.filter(
      (f) =>
        f.type === "blob" &&
        /^src\/[^/]+\/(package\.json|pyproject\.toml)$/i.test(f.path),
    );
    const out: MarketplaceMcpServer[] = [];
    const owner = cleanRepo.split("/")[0] || cleanRepo;
    const isOfficial = /^modelcontextprotocol\//i.test(cleanRepo);
    await Promise.allSettled(
      dirManifests.slice(0, 24).map(async (manifest) => {
        const dirName = manifest.path.split("/")[1] || "";
        if (!dirName) return;
        const isNpm = manifest.path.endsWith("package.json");
        let pkgName = isOfficial
          ? isNpm
            ? `@modelcontextprotocol/server-${dirName}`
            : `mcp-server-${dirName}`
          : dirName;
        let desc = `MCP server ${dirName} from ${cleanRepo}`;

        if (isNpm) {
          try {
            const res = await fetch(
              `https://raw.githubusercontent.com/${cleanRepo}/main/${manifest.path}`,
              { signal: AbortSignal.timeout(4000) },
            );
            if (res.ok) {
              const pkg = (await res.json()) as { name?: string; description?: string };
              if (pkg.name) pkgName = pkg.name;
              if (pkg.description) desc = pkg.description;
            }
          } catch {
            // Keep default package name
          }
        }

        out.push({
          id: cleanMcpShortName(dirName),
          name: dirName.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          description: desc,
          category: inferMcpCategory(dirName, desc),
          transport: "stdio",
          command: isNpm ? "npx" : "uvx",
          args: isNpm ? ["-y", pkgName] : [pkgName],
          homepage: `https://github.com/${cleanRepo}/tree/main/src/${dirName}`,
          publisher: owner,
          isOfficial,
          indexSource: source.name,
        });
      }),
    );

    setCached(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

async function fetchJsonUrlMcpServers(
  source: MarketIndexSource,
  forceRefresh?: boolean,
): Promise<MarketplaceMcpServer[]> {
  if (!source.url.trim()) return [];
  const cacheKey = `json-mcp:${source.url.trim()}`;
  const cached = getCached<MarketplaceMcpServer[]>(cacheKey, forceRefresh);
  if (cached) return cached;

  try {
    const res = await fetch(source.url.trim(), {
      signal: AbortSignal.timeout(7000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = parseCustomMcpJson(json, source.name);
    setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

export async function searchMcpMarketplace(options?: {
  query?: string;
  category?: string;
  sort?: "popular" | "name";
  forceRefresh?: boolean;
  sources?: MarketIndexSource[];
  installedNames?: string[];
}): Promise<{ servers: MarketplaceMcpServer[]; total: number; source: string; activeSources: string[] }> {
  const installedSet = new Set((options?.installedNames ?? []).map((n) => n.toLowerCase()));
  const q = (options?.query ?? "").trim().toLowerCase();
  const cat = options?.category ?? "all";
  const sort = options?.sort ?? "popular";
  const sources = (options?.sources && options.sources.length > 0
    ? options.sources
    : DEFAULT_MCP_MARKET_SOURCES
  ).filter((s) => s.enabled);

  const byId = new Map<string, MarketplaceMcpServer>();
  const contributed: string[] = [];

  const settled = await Promise.allSettled(
    sources.map(async (src) => {
      let items: MarketplaceMcpServer[] = [];
      if (src.type === "curated") {
        items = CURATED_MCP_SERVERS.map((s) => ({ ...s, indexSource: src.name }));
      } else if (src.type === "mcp-registry") {
        items = await fetchOfficialMcpRegistry(src, q, options?.forceRefresh);
      } else if (src.type === "github-repo") {
        items = await fetchGithubRepoMcpServers(src, options?.forceRefresh);
      } else if (src.type === "json-url") {
        items = await fetchJsonUrlMcpServers(src, options?.forceRefresh);
      }
      return { src, items };
    }),
  );

  // Process curated first if enabled so curated rich inputs/descriptions take priority over raw stubs
  const ordered = settled
    .filter(
      (r): r is PromiseFulfilledResult<{ src: MarketIndexSource; items: MarketplaceMcpServer[] }> =>
        r.status === "fulfilled",
    )
    .toSorted((a, b) => (a.value.src.type === "curated" ? -1 : b.value.src.type === "curated" ? 1 : 0));

  for (const { value } of ordered) {
    if (value.items.length > 0 && !contributed.includes(value.src.name)) {
      contributed.push(value.src.name);
    }
    for (const item of value.items) {
      const key = item.id.toLowerCase();
      const installed = installedSet.has(key) || installedSet.has(item.name.toLowerCase());
      const existing = byId.get(key);
      if (!existing) {
        byId.set(key, { ...item, installed });
      } else {
        byId.set(key, {
          ...item,
          ...existing,
          description:
            existing.description.length >= item.description.length
              ? existing.description
              : item.description,
          isOfficial: Boolean(existing.isOfficial || item.isOfficial),
          inputs: existing.inputs?.length ? existing.inputs : item.inputs,
          installed,
        });
      }
    }
  }

  let pool = Array.from(byId.values());
  if (cat && cat !== "all") {
    pool = pool.filter((s) => s.category === cat);
  }
  if (q) {
    pool = pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.publisher ?? "").toLowerCase().includes(q),
    );
  }

  pool =
    sort === "name"
      ? pool.toSorted((a, b) => a.name.localeCompare(b.name))
      : pool.toSorted((a, b) => {
          const oa = a.isOfficial ? 1 : 0;
          const ob = b.isOfficial ? 1 : 0;
          if (oa !== ob) return ob - oa;
          const curatedA = a.indexSource === "piC Curated Top MCP" ? 1 : 0;
          const curatedB = b.indexSource === "piC Curated Top MCP" ? 1 : 0;
          if (curatedA !== curatedB) return curatedB - curatedA;
          return a.name.localeCompare(b.name);
        });

  return {
    servers: pool,
    total: pool.length,
    source: contributed.join(" + ") || "curated",
    activeSources: contributed,
  };
}

export async function searchSkillMarketplace(options?: {
  query?: string;
  category?: string;
  sort?: "popular" | "name";
  forceRefresh?: boolean;
  sources?: MarketIndexSource[];
  installedNames?: string[];
}): Promise<{ skills: MarketplaceSkill[]; total: number; source: string; activeSources: string[] }> {
  const installedSet = new Set((options?.installedNames ?? []).map((n) => n.toLowerCase()));
  const q = (options?.query ?? "").trim().toLowerCase();
  const cat = options?.category ?? "all";
  const sort = options?.sort ?? "popular";
  const sources = (options?.sources && options.sources.length > 0
    ? options.sources
    : DEFAULT_SKILL_MARKET_SOURCES
  ).filter((s) => s.enabled);

  const byKey = new Map<string, MarketplaceSkill>();
  const contributed: string[] = [];

  const settled = await Promise.allSettled(
    sources.map(async (src) => {
      let items: MarketplaceSkill[] = [];
      if (src.type === "curated") {
        items = CURATED_SKILLS.map((s) => ({ ...s, indexSource: src.name }));
      } else if (src.type === "skills-sh") {
        items = await fetchSkillsShCatalog(src, q, options?.forceRefresh);
      } else if (src.type === "github-repo") {
        items = await fetchGithubRepoSkills(src, options?.forceRefresh);
      } else if (src.type === "json-url") {
        items = await fetchJsonUrlSkills(src, options?.forceRefresh);
      }
      return { src, items };
    }),
  );

  const ordered = settled
    .filter(
      (r): r is PromiseFulfilledResult<{ src: MarketIndexSource; items: MarketplaceSkill[] }> =>
        r.status === "fulfilled",
    )
    .toSorted((a, b) => (a.value.src.type === "curated" ? -1 : b.value.src.type === "curated" ? 1 : 0));

  for (const { value } of ordered) {
    if (value.items.length > 0 && !contributed.includes(value.src.name)) {
      contributed.push(value.src.name);
    }
    for (const item of value.items) {
      const key = `${item.source}/${item.skillId}`.toLowerCase();
      const installed =
        installedSet.has(item.skillId.toLowerCase()) || installedSet.has(item.name.toLowerCase());
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { ...item, installed });
      } else {
        byKey.set(key, {
          ...item,
          ...existing,
          installs: Math.max(existing.installs ?? 0, item.installs ?? 0),
          description:
            existing.description && !existing.description.startsWith("Popular agent skill from")
              ? existing.description
              : item.description,
          isOfficial: Boolean(existing.isOfficial || item.isOfficial),
          skillPath: existing.skillPath || item.skillPath,
          installed,
        });
      }
    }
  }

  let pool = Array.from(byKey.values());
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

  pool =
    sort === "name"
      ? pool.toSorted((a, b) => a.name.localeCompare(b.name))
      : pool.toSorted((a, b) => {
          const diff = (b.installs ?? 0) - (a.installs ?? 0);
          if (diff !== 0) return diff;
          return a.name.localeCompare(b.name);
        });

  return {
    skills: pool,
    total: pool.length,
    source: contributed.join(" + ") || "curated",
    activeSources: contributed,
  };
}

export async function installMarketplaceSkill(params: {
  source: string;
  skillId: string;
  skillPath?: string;
  name?: string;
  description?: string;
  scope: "user" | "project";
  agentDir: string;
  projectDir?: string;
}): Promise<SkillEntry> {
  const cleanRepo = normalizeGithubRepo(params.source);
  const cleanSkillId = params.skillId.trim();
  if (!cleanRepo.includes("/") || !cleanSkillId) {
    throw new Error("Invalid skill source or skillId");
  }

  const branches = ["main", "master"];
  const candidateRelPaths = [
    ...(params.skillPath ? [params.skillPath.replace(/^\/+/, "")] : []),
    `skills/${cleanSkillId}/SKILL.md`,
    `${cleanSkillId}/SKILL.md`,
    `.claude/skills/${cleanSkillId}/SKILL.md`,
    `.pi/skills/${cleanSkillId}/SKILL.md`,
    "SKILL.md",
  ];
  const relPaths = Array.from(new Set(candidateRelPaths));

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
