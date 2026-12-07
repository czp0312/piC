# piC

Dedicated, themeable GUI desktop & web client for the **pi** coding agent CLI (`@earendil-works/pi-coding-agent`).

Repository: [https://github.com/czp0312/piC](https://github.com/czp0312/piC)

## Features

- **Pi-Only Local Daemon (`@pic/daemon`)**: Runs `pi --mode rpc` over strict LF-only JSONL framing, reads/writes `~/.pi/agent/*` and project `.pi/*` configs safely without touching unrelated fields, and streams live thinking, tool executions, and `extension_ui_request` dialogs over a multiplexed WebSocket (`/ws`).
- **Claude Editorial Theme + 5-Seed OKLCH Theme Engine**: Defaults to a light/dark Claude aesthetic (`#d97757` terracotta accent, `0.5px` hairlines, editorial serif prose, `14px` inline composer with `40px` fade band, `8px` collapsible ProcessColumn), plus built-in themes and a live 5-seed OKLCH custom theme editor.
- **ZCode-Style Unified Sidebar (Local + WSL + SSH + Docker)**: Add local folders, auto-discovered WSL distributions, `~/.ssh/config` hosts, or Docker containers directly into the sidebar project tree; browse remote directories, view Git diffs, inspect files, and open WSL/SSH/Docker terminals seamlessly.
- **Complete 4-Category Settings Suite**:
  1. **Basics**: General, Appearance & Themes, Models & Subscriptions (`pi auth` + `models.json`), Browser Control (Playwright/CDP MCP), Computer Control, Remote Devices (SSH/WSL/Docker), Keyboard Shortcuts (`keybindings.json`), and Mobile Connection Pairing.
  2. **Agent Capabilities**: Personalization (`AGENTS.md`/`SYSTEM.md`/`APPEND_SYSTEM.md`), Behavior & Tools (`defaultTools`, compaction, project trust), Memory, Subagents, Plugins & **pi.dev/packages Marketplace** (category filter + downloads/recent/A-Z sort + 1-click install), MCP Servers, Skills (`SKILL.md`), Slash Commands (`prompts/*.md`), and Hooks (compiled into `pic-managed-hooks.ts`).
  3. **Data & Stats**: Token usage, cache hit rate, estimated cost, daily heatmap, Recharts trends/model breakdown, and tool-call execution metrics.
  4. **About**: Diagnostics, GitHub repository, documentation, and community links.
- **Bilingual i18n (`zh-CN` / `en-US`)**: Auto-detects OS locale on first launch with instant switching.
- **Mobile-Ready Protocol (`@pic/protocol` + `@pic/client`)**: Pre-wired Curve25519 + ChaCha20-Poly1305 (`SecureChannel`), persistent daemon `serverId`, pairing password/token auth, and QR `pic://connect#offer=...` offer generation for future mobile clients.

## Prerequisites

- **Node.js** >= 22.16.0
- **pnpm** >= 10
- **Pi CLI**:
  ```bash
  npm install -g @earendil-works/pi-coding-agent
  ```

## Development & Build

```bash
# Install workspace dependencies
pnpm install

# Build all packages (@pic/protocol -> @pic/client -> @pic/daemon -> @pic/web -> @pic/desktop)
pnpm build

# Run daemon + Vite web UI concurrently (http://127.0.0.1:5173)
pnpm dev

# Run Electron desktop app in dev mode
pnpm dev:desktop

# Quality checks & tests
pnpm typecheck
pnpm lint
pnpm test
```

## Architecture

```text
packages/protocol   Shared Zod v4 wire schemas, Pi types, settings & mobile pairing offers
packages/client     Transport-agnostic PicClient + X25519/ChaCha20-Poly1305 SecureChannel
packages/daemon     Local Node daemon (Pi RPC runtime, configs, stats, marketplace, SSH/WSL/Docker, WS)
packages/web        React 19 + Tailwind CSS v4 frontend (Claude theme, chat, side panes, settings)
packages/desktop    Electron wrapper managing daemon lifecycle and native OS dialogs
```
