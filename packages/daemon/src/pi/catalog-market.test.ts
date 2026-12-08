import { describe, expect, it } from "vitest";
import {
  DEFAULT_MCP_MARKET_SOURCES,
  DEFAULT_SKILL_MARKET_SOURCES,
} from "@pic/protocol";
import {
  CURATED_MCP_SERVERS,
  CURATED_SKILLS,
  parseCustomMcpJson,
  parseCustomSkillsJson,
  parseSkillsShHtml,
  searchMcpMarketplace,
  searchSkillMarketplace,
} from "./catalog-market.js";

describe("catalog-market parsers & defaults", () => {
  it("provides popular default skill & mcp index sources and expanded curated catalogs", () => {
    expect(DEFAULT_SKILL_MARKET_SOURCES.length).toBeGreaterThanOrEqual(4);
    expect(DEFAULT_MCP_MARKET_SOURCES.length).toBeGreaterThanOrEqual(3);
    expect(CURATED_SKILLS.length).toBeGreaterThanOrEqual(35);
    expect(CURATED_MCP_SERVERS.length).toBeGreaterThanOrEqual(40);
  });

  it("parses escaped Next.js RSC initialSkills JSON from skills.sh HTML", () => {
    const html = `<script>self.__next_f.push([1,"something initialSkills\\":[{\\"source\\":\\"vercel-labs/skills\\",\\"skillId\\":\\"find-skills\\",\\"name\\":\\"find-skills\\",\\"installs\\":880000},{\\"source\\":\\"bad_repo\\",\\"skillId\\":\\"skip\\"}] trailing\\""])</script>`;
    const parsed = parseSkillsShHtml(html);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      source: "vercel-labs/skills",
      skillId: "find-skills",
      name: "find-skills",
      installs: 880000,
    });
  });

  it("parses custom skill JSON arrays and wrapper objects", () => {
    const res = parseCustomSkillsJson(
      {
        skills: [
          {
            source: "https://github.com/acme/agent-skills",
            skillId: "security-audit",
            description: "Audit repos",
            installs: 1200,
          },
        ],
      },
      "Custom Team Index",
    );
    expect(res).toHaveLength(1);
    expect(res[0]!.source).toBe("acme/agent-skills");
    expect(res[0]!.indexSource).toBe("Custom Team Index");
  });

  it("parses multiple custom MCP JSON index schemas (registry, mcpServers, flat)", () => {
    const fromMcpServers = parseCustomMcpJson(
      {
        mcpServers: {
          localfs: { command: "npx", args: ["-y", "fs-mcp"] },
          remoteDocs: { url: "https://docs.example.com/mcp" },
        },
      },
      "Team JSON",
    );
    expect(fromMcpServers).toHaveLength(2);
    expect(fromMcpServers[0]!.transport).toBe("stdio");
    expect(fromMcpServers[1]!.transport).toBe("http");

    const fromRegistry = parseCustomMcpJson(
      {
        servers: [
          {
            server: {
              name: "io.github.upstash/context7-mcp",
              description: "Docs lookup",
              remotes: [{ type: "streamable-http", url: "https://mcp.context7.com/mcp" }],
            },
            _meta: { "io.modelcontextprotocol.registry/official": { status: "active" } },
          },
        ],
      },
      "Official Registry",
    );
    expect(fromRegistry).toHaveLength(1);
    expect(fromRegistry[0]!.id).toBe("context7");
    expect(fromRegistry[0]!.url).toBe("https://mcp.context7.com/mcp");
  });

  it("searches curated skill and MCP marketplaces offline with sorting and categories", async () => {
    const skillRes = await searchSkillMarketplace({
      query: "design",
      sort: "name",
      sources: DEFAULT_SKILL_MARKET_SOURCES.filter((s) => s.type === "curated"),
      installedNames: ["frontend-design"],
    });
    expect(skillRes.skills.length).toBeGreaterThan(0);
    expect(skillRes.skills.find((s) => s.skillId === "frontend-design")?.installed).toBe(true);

    const mcpRes = await searchMcpMarketplace({
      category: "database",
      sort: "name",
      sources: DEFAULT_MCP_MARKET_SOURCES.filter((s) => s.type === "curated"),
      installedNames: ["supabase"],
    });
    expect(mcpRes.servers.length).toBeGreaterThanOrEqual(5);
    expect(mcpRes.servers.find((s) => s.id === "supabase")?.installed).toBe(true);
  });
});
