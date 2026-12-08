import fs from "node:fs";
import path from "node:path";
import type {
  ChatMessage,
  ContentBlock,
  PiSessionStats,
  SessionSummary,
  SessionTreeNode,
  ThinkingLevel,
} from "@pic/protocol";

export interface RawSessionEntry {
  type: string;
  id?: string;
  parentId?: string | null;
  timestamp?: string;
  cwd?: string;
  name?: string;
  provider?: string;
  modelId?: string;
  thinkingLevel?: ThinkingLevel;
  summary?: string;
  firstKeptEntryId?: string;
  targetId?: string;
  replacement?: unknown;
  label?: string;
  usage?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    totalTokens?: number;
    cost?: { total?: number };
  };
  message?: {
    role: string;
    content?: string | ContentBlock[];
    timestamp?: number;
    provider?: string;
    model?: string;
    thinkingLevel?: ThinkingLevel;
    usage?: {
      input?: number;
      output?: number;
      cacheRead?: number;
      cacheWrite?: number;
      totalTokens?: number;
      cost?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number; total?: number };
    };
    stopReason?: string;
    toolCallId?: string;
    toolName?: string;
    isError?: boolean;
    durationMs?: number;
  };
  [key: string]: unknown;
}

export interface ParsedTranscript {
  sessionId: string;
  filePath: string;
  cwd: string;
  createdAt: string;
  updatedAt: string;
  name?: string;
  model?: { provider: string; modelId: string };
  thinkingLevel?: ThinkingLevel;
  messages: ChatMessage[];
  tree: SessionTreeNode[];
  leafId: string | null;
  stats: PiSessionStats;
}

export function extractTextFromContent(content: string | ContentBlock[] | undefined): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
}

function collectJsonlFiles(rootDir: string): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: string[] = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        results.push(full);
      }
    }
  }
  return results;
}

function parseJsonlEntries(filePath: string): RawSessionEntry[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\n/);
  const entries: RawSessionEntry[] = [];
  for (const line of lines) {
    const trimmed = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed) as RawSessionEntry);
    } catch {
      // Skip corrupted partial tail line
    }
  }
  return entries;
}

export function parseSessionSummary(filePath: string): SessionSummary | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return null;
  }

  const entries = parseJsonlEntries(filePath);
  if (entries.length === 0) return null;

  const header = entries[0]?.type === "session" ? entries[0] : undefined;
  const sessionId =
    (typeof header?.id === "string" && header.id) ||
    path.basename(filePath, ".jsonl").split("_").pop() ||
    path.basename(filePath, ".jsonl");
  const cwd = (typeof header?.cwd === "string" && header.cwd) || "";
  const parentSession =
    typeof header?.parentSession === "string" && header.parentSession
      ? header.parentSession
      : undefined;
  const createdAt =
    (typeof header?.timestamp === "string" && header.timestamp) || stat.birthtime.toISOString();

  let name: string | undefined;
  let firstPrompt: string | undefined;
  let messageCount = 0;
  let totalTokens = 0;
  let cost = 0;

  for (const entry of entries) {
    if (entry.type === "session_info") {
      name = typeof entry.name === "string" && entry.name ? entry.name : undefined;
    } else if (entry.type === "usage" && entry.usage) {
      totalTokens += entry.usage.totalTokens ?? 0;
      cost += entry.usage.cost?.total ?? 0;
    } else if ((entry.type === "compaction" || entry.type === "branch_summary") && entry.usage) {
      totalTokens += entry.usage.totalTokens ?? 0;
      cost += entry.usage.cost?.total ?? 0;
    } else if (entry.type === "message" && entry.message) {
      const role = entry.message.role;
      if (role === "system") continue;
      messageCount += 1;
      if (role === "user" && !firstPrompt) {
        const text = extractTextFromContent(entry.message.content).trim();
        if (text) firstPrompt = text.slice(0, 140);
      }
      if (entry.message.usage) {
        totalTokens += entry.message.usage.totalTokens ?? 0;
        cost += entry.message.usage.cost?.total ?? 0;
      }
    }
  }

  return {
    id: sessionId,
    filePath,
    cwd,
    name,
    firstPrompt,
    createdAt,
    updatedAt: stat.mtime.toISOString(),
    messageCount,
    totalTokens,
    cost,
    isRunning: false,
    archived: false,
    isScratchpad: false,
    ...(parentSession ? { parentSession } : {}),
  };
}

export function scanSessions(
  agentDir: string,
  options?: { sessionsDir?: string; limit?: number },
): SessionSummary[] {
  const root = options?.sessionsDir || path.join(agentDir, "sessions");
  const files = collectJsonlFiles(root);
  const summaries: SessionSummary[] = [];
  for (const file of files) {
    const s = parseSessionSummary(file);
    if (s) summaries.push(s);
  }
  summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (options?.limit && options.limit > 0) {
    return summaries.slice(0, options.limit);
  }
  return summaries;
}

export function parseSessionTranscript(filePath: string): ParsedTranscript {
  const entries = parseJsonlEntries(filePath);
  const stat = fs.statSync(filePath);
  const header = entries[0]?.type === "session" ? entries[0] : undefined;
  const sessionId =
    (typeof header?.id === "string" && header.id) || path.basename(filePath, ".jsonl");
  const cwd = (typeof header?.cwd === "string" && header.cwd) || "";
  const createdAt =
    (typeof header?.timestamp === "string" && header.timestamp) || stat.birthtime.toISOString();

  let name: string | undefined;
  let model: { provider: string; modelId: string } | undefined;
  let thinkingLevel: ThinkingLevel | undefined;
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;
  let totalCacheWrite = 0;
  let totalCost = 0;
  let userMessages = 0;
  let assistantMessages = 0;
  let toolCalls = 0;
  let toolResults = 0;

  // Build tree + determine active branch leaf (last tree entry in file)
  const treeEntries = entries.filter((e) => e.type !== "session" && typeof e.id === "string");
  const leafId = treeEntries.length > 0 ? treeEntries[treeEntries.length - 1]!.id ?? null : null;

  const byId = new Map<string, RawSessionEntry>();
  const labels = new Map<string, { label?: string; timestamp: string }>();
  const childrenMap = new Map<string, string[]>();
  const roots: string[] = [];

  for (const entry of treeEntries) {
    const id = entry.id!;
    byId.set(id, entry);
    if (entry.type === "label" && typeof entry.targetId === "string") {
      labels.set(entry.targetId, {
        label: typeof entry.label === "string" ? entry.label : undefined,
        timestamp: entry.timestamp ?? "",
      });
    }
    const parentId = entry.parentId ?? null;
    if (parentId && byId.has(parentId)) {
      const list = childrenMap.get(parentId) ?? [];
      list.push(id);
      childrenMap.set(parentId, list);
    } else {
      roots.push(id);
    }
  }

  const normalizeUsage = (
    u: NonNullable<RawSessionEntry["message"]>["usage"] | undefined,
  ): ChatMessage["usage"] => {
    if (!u) return undefined;
    return {
      input: u.input ?? 0,
      output: u.output ?? 0,
      cacheRead: u.cacheRead ?? 0,
      cacheWrite: u.cacheWrite ?? 0,
      totalTokens: u.totalTokens,
      cost: u.cost
        ? {
            input: u.cost.input ?? 0,
            output: u.cost.output ?? 0,
            cacheRead: u.cost.cacheRead ?? 0,
            cacheWrite: u.cost.cacheWrite ?? 0,
            total: u.cost.total ?? 0,
          }
        : undefined,
    };
  };

  const buildNode = (id: string): SessionTreeNode => {
    const entry = byId.get(id)!;
    const lbl = labels.get(id);
    const childIds = childrenMap.get(id) ?? [];
    const normalizedMessage: ChatMessage | undefined = entry.message
      ? {
          id,
          role: (entry.message.role as ChatMessage["role"]) || "assistant",
          timestamp: entry.message.timestamp ?? (Date.parse(entry.timestamp ?? "") || 0),
          content: entry.message.content ?? "",
          provider: entry.message.provider,
          model: entry.message.model,
          thinkingLevel: entry.message.thinkingLevel,
          usage: normalizeUsage(entry.message.usage),
          stopReason: entry.message.stopReason,
          toolCallId: entry.message.toolCallId,
          toolName: entry.message.toolName,
          isError: entry.message.isError,
          durationMs: entry.message.durationMs,
        }
      : undefined;
    return {
      entry: {
        ...entry,
        type: entry.type,
        id,
        parentId: entry.parentId ?? null,
        timestamp: entry.timestamp ?? "",
        message: normalizedMessage,
      },
      children: childIds.map(buildNode),
      ...(lbl?.label ? { label: lbl.label, labelTimestamp: lbl.timestamp } : {}),
    };
  };

  // Walk active path from leafId -> root
  const activePath: RawSessionEntry[] = [];
  let cursor = leafId;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const node = byId.get(cursor);
    if (!node) break;
    activePath.push(node);
    cursor = node.parentId ?? null;
  }
  activePath.reverse();

  // Apply latest context_edit replacements on active path
  const contextEdits = new Map<string, unknown>();
  for (const entry of activePath) {
    if (entry.type === "context_edit" && typeof entry.targetId === "string") {
      contextEdits.set(entry.targetId, entry.replacement);
    }
  }

  const messages: ChatMessage[] = [];
  for (const entry of activePath) {
    if (entry.type === "session_info") {
      name = typeof entry.name === "string" && entry.name ? entry.name : undefined;
    } else if (entry.type === "model_change" && entry.provider && entry.modelId) {
      model = { provider: entry.provider, modelId: entry.modelId };
    } else if (entry.type === "thinking_level_change" && entry.thinkingLevel) {
      thinkingLevel = entry.thinkingLevel;
    } else if ((entry.type === "usage" || entry.type === "compaction" || entry.type === "branch_summary") && entry.usage) {
      totalInput += entry.usage.input ?? 0;
      totalOutput += entry.usage.output ?? 0;
      totalCacheRead += entry.usage.cacheRead ?? 0;
      totalCacheWrite += entry.usage.cacheWrite ?? 0;
      totalCost += entry.usage.cost?.total ?? 0;
    }

    if (entry.type === "compaction" && typeof entry.summary === "string") {
      messages.push({
        id: entry.id ?? `cmp-${messages.length}`,
        role: "compactionSummary",
        timestamp: Date.parse(entry.timestamp ?? "") || Date.now(),
        content: entry.summary,
        summary: entry.summary,
      });
      continue;
    }

    if (entry.type === "message" && entry.message) {
      const m = entry.message;
      if (m.role === "system") continue;
      if (m.provider && m.model) {
        model = { provider: m.provider, modelId: m.model };
      }
      if (m.thinkingLevel) {
        thinkingLevel = m.thinkingLevel;
      }

      if (m.usage) {
        totalInput += m.usage.input ?? 0;
        totalOutput += m.usage.output ?? 0;
        totalCacheRead += m.usage.cacheRead ?? 0;
        totalCacheWrite += m.usage.cacheWrite ?? 0;
        totalCost += m.usage.cost?.total ?? 0;
      }

      if (m.role === "user") userMessages += 1;
      if (m.role === "assistant") {
        assistantMessages += 1;
        if (Array.isArray(m.content)) {
          toolCalls += m.content.filter((b) => b.type === "toolCall").length;
        }
      }
      if (m.role === "toolResult") toolResults += 1;

      const editVal = entry.id ? contextEdits.get(entry.id) : undefined;
      if (editVal === null) continue;

      messages.push({
        id: entry.id ?? `msg-${messages.length}`,
        role: (m.role as ChatMessage["role"]) || "assistant",
        timestamp: m.timestamp ?? (Date.parse(entry.timestamp ?? "") || Date.now()),
        content: m.content ?? "",
        provider: m.provider,
        model: m.model,
        thinkingLevel: m.thinkingLevel,
        usage: normalizeUsage(m.usage),
        stopReason: m.stopReason,
        toolCallId: m.toolCallId,
        toolName: m.toolName,
        isError: m.isError,
        durationMs: m.durationMs,
      });
    }
  }

  const totalTokens = totalInput + totalOutput + totalCacheRead + totalCacheWrite;
  return {
    sessionId,
    filePath,
    cwd,
    createdAt,
    updatedAt: stat.mtime.toISOString(),
    name,
    model,
    thinkingLevel,
    messages,
    tree: roots.map(buildNode),
    leafId,
    stats: {
      sessionFile: filePath,
      sessionId,
      userMessages,
      assistantMessages,
      toolCalls,
      toolResults,
      totalMessages: messages.length,
      tokens: {
        input: totalInput,
        output: totalOutput,
        cacheRead: totalCacheRead,
        cacheWrite: totalCacheWrite,
        total: totalTokens,
      },
      cost: totalCost,
    },
  };
}
