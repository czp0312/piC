<div align="center">

# piC

**A dedicated desktop & web GUI for the pi coding agent.**

[![Release](https://img.shields.io/github/v/release/czp0312/piC?sort=semver&display_name=tag)](https://github.com/czp0312/piC/releases)
[![Release build](https://github.com/czp0312/piC/actions/workflows/release.yml/badge.svg)](https://github.com/czp0312/piC/actions/workflows/release.yml)
[![Downloads](https://img.shields.io/github/downloads/czp0312/piC/total)](https://github.com/czp0312/piC/releases)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.16-339933?logo=node.js&logoColor=white)](https://nodejs.org)

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

</div>

piC is a local-first client for [`pi`](https://github.com/earendil-works/pi), the terminal coding agent. It does not reimplement the agent loop: the Electron app starts a local daemon, the daemon runs a real `pi --mode rpc` process, and the React UI renders the streamed thinking, tool calls, diffs and extension dialogs. Everything you can do in the terminal keeps working — piC just gives it a proper workspace: projects across local/WSL/SSH/Docker, a streaming chat workbench with branching, long-lived Bots, automation, deep agent configuration, usage statistics, themes and a bilingual interface.

> piC is an independent community client. It is not affiliated with the pi maintainers. The `pi` CLI is a separate dependency you install and authenticate yourself.

## Highlights

### Workspace

- **One sidebar for every environment** — local folders, auto-discovered WSL distributions, `~/.ssh/config` hosts and Docker containers.
- **A side pane built for real work** — file browser, Git status and diff, session context and integrated remote terminals.
- **Session management** — archive, search and resume conversations, with project-scoped settings.

### Chat workbench

- Streaming thinking, a collapsible tool-execution timeline and a live context/token meter.
- Markdown with syntax highlighting, file attachments and per-message actions.
- **Branching** — fork a new conversation after any assistant reply, or rewind a user message and re-ask while keeping the original conversation intact.
- Native rendering of Pi `extension_ui_request` dialogs.

### Bots

- Long-lived personal or specialist assistants with a fixed persona, persistent memory, private skills and scheduled tasks.
- Bots can live in quick chat or attach to any project, and each keeps its own conversation history.
- Cron-style schedules let Bots run unattended.

### Agent configuration

The settings suite covers four areas:

1. **Basics** — general, appearance and themes, models & subscriptions, browser control (Playwright/CDP MCP), computer control, remote devices, keyboard shortcuts and mobile pairing.
2. **Agent** — personalization (`AGENTS.md` / `SYSTEM.md` / `APPEND_SYSTEM.md`), tools and behavior, memory, subagents, plugins with the [pi.dev marketplace](https://pi.dev/packages), MCP servers, skills, slash commands and hooks.
3. **Data** — token usage, cache hit rate, estimated cost, daily heatmap, trend charts and tool-call metrics.
4. **About** — diagnostics, repository, documentation and community links.

### Themes & languages

- Claude-inspired editorial default (light/dark), additional built-in themes and a live 5-seed OKLCH theme editor; customizable fonts.
- English and Simplified Chinese, with OS-locale detection on first launch.

### Mobile-ready foundation

- The protocol already ships a Curve25519 + ChaCha20-Poly1305 `SecureChannel`, persistent daemon identity, password/token pairing and QR offers. Mobile clients are planned, not released.

## Architecture

piC splits the product into a headless local daemon and thin clients, so the web UI, the Electron app and future mobile apps share one protocol and one state model.

```mermaid
flowchart TB
  subgraph UI["UI clients"]
    Web["@pic/web<br/>React 19 + Tailwind v4"]
    Desktop["@pic/desktop<br/>Electron 44"]
    Mobile["Mobile client<br/>(planned)"]
  end

  subgraph Shared["Shared packages"]
    Client["@pic/client<br/>PicClient + SecureChannel"]
    Protocol["@pic/protocol<br/>Zod v4 wire schemas"]
  end

  Daemon["@pic/daemon<br/>Node 22 · HTTP + /ws"]
  Pi["pi CLI<br/>pi --mode rpc"]
  State["~/.pic<br/>settings · bots · schedules"]
  PiState["~/.pi/agent · project .pi<br/>models · sessions · resources"]
  Remote["WSL · SSH · Docker<br/>files · git · terminals"]

  Web --> Client
  Desktop --> Client
  Mobile -.-> Client
  Desktop -->|spawns & supervises| Daemon
  Web -->|served by| Daemon
  Client -->|typed RPC over WebSocket| Daemon
  Protocol -.-> Client
  Protocol -.-> Daemon
  Daemon -->|JSONL RPC| Pi
  Daemon --> State
  Pi --> PiState
  Daemon --> Remote
```

**How a message flows**

1. Electron finds a free port and spawns the bundled daemon (`resources/daemon-dist/index.js`) with `ELECTRON_RUN_AS_NODE=1`. In browser-only development, `pnpm dev` runs the daemon and Vite instead.
2. The daemon serves the built web UI over HTTP, exposes a multiplexed WebSocket at `/ws`, and owns piC state under `~/.pic`.
3. The UI talks through `@pic/client`; requests and events are validated by `@pic/protocol` Zod schemas.
4. For each session the daemon launches `pi --mode rpc` and exchanges strict LF-delimited JSONL: prompts, streaming thinking, tool calls, extension dialogs, session and model commands.
5. The `pi` process reads and writes its own `~/.pi/agent` configuration and session files; piC only touches the fields it owns.

### Packages

| Package         | Responsibility                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `@pic/protocol` | Zod v4 wire schemas, shared Pi types, settings, pairing offers                                                           |
| `@pic/client`   | `PicClient` transport and X25519 / ChaCha20-Poly1305 secure channel                                                      |
| `@pic/daemon`   | Local Node 22 service: Pi RPC runtime, configs, sessions, marketplace, stats, terminals, remote devices, scheduler, Bots |
| `@pic/web`      | React 19 + Tailwind CSS v4 + Zustand UI                                                                                  |
| `@pic/desktop`  | Electron 44 shell: window chrome, daemon lifecycle, native dialogs                                                       |

## Directory layout

```text
piC/
├── packages/
│   ├── protocol/
│   │   └── src/                  # Zod schemas, Pi types, settings, pairing offers
│   ├── client/
│   │   └── src/                  # PicClient, transports, SecureChannel
│   ├── daemon/
│   │   └── src/
│   │       ├── pi/               # CLI locator, JSONL RPC, sessions, configs, marketplace
│   │       ├── server/           # HTTP + multiplexed WebSocket router
│   │       └── services/         # bots, scheduler, stats, terminal, workspace, remote devices
│   ├── web/
│   │   ├── src/
│   │   │   ├── components/       # chat, sidebar, sidepane, settings, bots, automation, common
│   │   │   ├── stores/           # Zustand app store
│   │   │   ├── i18n/             # en-US / zh-CN dictionaries
│   │   │   └── lib/              # daemon client, themes, formatting
│   │   └── vite.config.ts
│   └── desktop/
│       ├── src/main.ts           # Electron main process and daemon lifecycle
│       └── electron-builder.yml  # NSIS / zip / dmg / AppImage targets
├── scripts/                      # daemon bundler, release version sync
├── .github/workflows/release.yml # CI release pipeline
├── package.json                  # workspace scripts
└── pnpm-workspace.yaml
```

## Getting started

### Prerequisites

- **Node.js** >= 22.16.0 (only needed to build from source; the packaged app embeds its runtime)
- **pnpm** >= 10
- **pi CLI**, installed and authenticated:

  ```bash
  npm install -g @earendil-works/pi-coding-agent
  pi auth login <provider>
  ```

### Install a release (recommended)

Windows x64 builds are published on the [Releases](https://github.com/czp0312/piC/releases) page:

- `piC-<version>-setup-x64.exe` — NSIS installer (per-user, selectable install directory, desktop shortcut)
- `piC-<version>-win-x64.zip` — portable build

The builds are unsigned, so Windows SmartScreen may warn on first launch. macOS (`dmg`) and Linux (`AppImage`) targets are configured in `packages/desktop/electron-builder.yml` and can be built locally until CI covers them.

### Run from source

```bash
pnpm install

pnpm dev            # daemon + web UI at http://127.0.0.1:5173
pnpm dev:desktop    # Electron shell with hot-reloaded UI

pnpm build          # compile all packages and bundle the daemon
pnpm release:win    # local Windows installer into packages/desktop/release
```

Quality gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`.

## Configuration

| Variable                | Default              | Purpose                                           |
| ----------------------- | -------------------- | ------------------------------------------------- |
| `PIC_DATA_DIR`          | `~/.pic`             | daemon state: settings, Bots, schedules, archives |
| `PIC_HOST` / `PIC_PORT` | `127.0.0.1` / `6789` | HTTP + WebSocket bind address                     |
| `PIC_STATIC_WEB_DIR`    | auto-detected        | built web assets served by the daemon             |
| `PIC_DEV_URL`           | —                    | desktop loads this URL instead of the bundled UI  |
| `PI_CODING_AGENT_DIR`   | `~/.pi/agent`        | pi configuration and session root                 |

Project-scoped pi configuration lives in each project's `.pi/` directory.

## Release pipeline

`.github/workflows/release.yml` runs on `v*` tags and can be triggered manually from **Actions → Release → Run workflow**:

1. install with a frozen lockfile, typecheck, lint and test;
2. sync every `package.json` to the tag version;
3. build all packages and bundle the daemon into a single file;
4. package the Windows NSIS installer and portable zip with electron-builder;
5. upload artifacts and publish a GitHub Release with generated notes.

```bash
git tag v0.2.0
git push origin v0.2.0
```

To sign Windows builds later, add `CSC_LINK` and `CSC_KEY_PASSWORD` as repository secrets.

## References & acknowledgements

piC learns from and builds on these projects:

- [`pi`](https://github.com/earendil-works/pi) — the agent runtime piC is built around.
- [Paseo](https://github.com/getpaseo/paseo) — daemon/client split, protocol-driven design and remote pairing model.
- [PI-Desktop](https://github.com/vastsa/PI-Desktop) — desktop packaging and Pi client ergonomics.
- [dsh-claude-style](https://github.com/Nwflower/dsh-claude-style) — Claude-inspired editorial theme language.
- [OpenAI Codex](https://github.com/openai/codex) — agent interaction and approval UX references.
- [Magpie](https://github.com/yetone/magpie) — product and workflow inspiration.
- ZCode — information architecture and settings taxonomy reference.
- [pi.dev/packages](https://pi.dev/packages) — plugin marketplace index.

## Friendly links

- [linux.do](https://linux.do/) — an open and friendly technology community.

## Disclaimer

piC is an independent, community-maintained client. `pi` and its trademarks belong to their respective owners. Agent runs can modify files and execute commands, so review permission modes before pointing piC at important repositories.
