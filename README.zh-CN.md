<div align="center">

# piC

**专为 pi 编程智能体打造的桌面 & Web 图形客户端。**

[![Release](https://img.shields.io/github/v/release/czp0312/piC?sort=semver&display_name=tag)](https://github.com/czp0312/piC/releases)
[![Release build](https://github.com/czp0312/piC/actions/workflows/release.yml/badge.svg)](https://github.com/czp0312/piC/actions/workflows/release.yml)
[![Downloads](https://img.shields.io/github/downloads/czp0312/piC/total)](https://github.com/czp0312/piC/releases)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.16-339933?logo=node.js&logoColor=white)](https://nodejs.org)

[English](README.md) · 简体中文 · [日本語](README.ja.md)

</div>

piC 是一个本地优先的 [`pi`](https://github.com/earendil-works/pi) 客户端。它不重新实现智能体循环：Electron 启动本地守护进程，守护进程运行真实的 `pi --mode rpc` 进程，React 界面负责渲染流式思考、工具调用、Diff 与扩展对话框。终端里的能力全部保留，piC 只是为它补上完整的工作台——本地 / WSL / SSH / Docker 项目、支持分叉的流式对话、长期在线的 Bot、自动化、深度 Agent 配置、用量统计、主题与双语界面。

> piC 是独立的社区客户端，与 pi 维护者无从属关系。`pi` CLI 是需要你自行安装并登录的独立依赖。

## 功能亮点

### 工作区

- **一个侧栏管理所有环境**——本地文件夹、自动发现的 WSL 发行版、`~/.ssh/config` 主机与 Docker 容器。
- **为实际工作准备的侧边面板**——文件浏览、Git 状态与 Diff、会话上下文、集成远程终端。
- **会话管理**——归档、搜索、恢复对话，并支持按项目独立的设置。

### 对话工作台

- 流式思考、可折叠的工具执行时间线与实时上下文 / Token 计量。
- Markdown 与语法高亮、文件附件、逐条消息操作。
- **对话分叉**——在任意助手回复之后开启新分支，或回退某条用户消息重新提问，同时保留原对话完整。
- 原生渲染 Pi 的 `extension_ui_request` 扩展对话框。

### Bot

- 长期在线的个人或专职助手：固定人设、持久记忆、私有技能与定时任务。
- Bot 既可在「快速对话」中常驻，也可绑定任意项目，并各自保留对话记录。
- Cron 风格的定时任务让 Bot 可以无人值守地运行。

### Agent 配置

设置中心覆盖四大类：

1. **基础能力**——常规、外观与主题、模型与订阅、浏览器控制（Playwright/CDP MCP）、电脑控制、远程设备、键盘快捷键与手机配对。
2. **Agent 能力**——个性化（`AGENTS.md` / `SYSTEM.md` / `APPEND_SYSTEM.md`）、工具与行为、记忆、子智能体、插件与 [pi.dev 插件市场](https://pi.dev/packages)、MCP 服务器、技能、斜杠命令与钩子。
3. **数据与统计**——Token 用量、缓存命中率、费用估算、每日热力图、趋势图表与工具调用指标。
4. **关于**——诊断信息、仓库、文档与社区链接。

### 主题与语言

- 默认 Claude 编辑风（明 / 暗），内置多套主题，并提供实时 5 种子色 OKLCH 主题编辑器与字体设置。
- 简体中文与英文界面，首次启动自动跟随系统语言。

### 移动端基础

- 协议层已内置 Curve25519 + ChaCha20-Poly1305 `SecureChannel`、持久化守护进程身份、密码 / Token 配对与二维码连接邀请。移动客户端仍在规划中，尚未发布。

## 软件架构

piC 将产品拆分为无界面的本地守护进程与轻量客户端，让 Web 界面、Electron 应用与未来的移动端共享同一套协议和状态模型。

```mermaid
flowchart TB
  subgraph UI["UI 客户端"]
    Web["@pic/web<br/>React 19 + Tailwind v4"]
    Desktop["@pic/desktop<br/>Electron 44"]
    Mobile["移动客户端<br/>（规划中）"]
  end

  subgraph Shared["共享包"]
    Client["@pic/client<br/>PicClient + SecureChannel"]
    Protocol["@pic/protocol<br/>Zod v4 通信协议"]
  end

  Daemon["@pic/daemon<br/>Node 22 · HTTP + /ws"]
  Pi["pi CLI<br/>pi --mode rpc"]
  State["~/.pic<br/>设置 · Bot · 定时任务"]
  PiState["~/.pi/agent · 项目 .pi<br/>模型 · 会话 · 资源"]
  Remote["WSL · SSH · Docker<br/>文件 · Git · 终端"]

  Web --> Client
  Desktop --> Client
  Mobile -.-> Client
  Desktop -->|启动并托管| Daemon
  Web -->|由守护进程提供| Daemon
  Client -->|WebSocket 类型化 RPC| Daemon
  Protocol -.-> Client
  Protocol -.-> Daemon
  Daemon -->|JSONL RPC| Pi
  Daemon --> State
  Pi --> PiState
  Daemon --> Remote
```

**一条消息的流转过程**

1. Electron 寻找空闲端口，并以 `ELECTRON_RUN_AS_NODE=1` 启动随包内置的守护进程（`resources/daemon-dist/index.js`）；纯浏览器开发时则由 `pnpm dev` 启动守护进程与 Vite。
2. 守护进程通过 HTTP 提供构建好的 Web 界面，在 `/ws` 暴露多路复用 WebSocket，并管理 `~/.pic` 下的 piC 状态。
3. 界面通过 `@pic/client` 通信，请求与事件均由 `@pic/protocol` 的 Zod Schema 校验。
4. 每个会话由守护进程拉起 `pi --mode rpc`，以严格 LF 分隔的 JSONL 交换提示词、流式思考、工具调用、扩展对话框以及会话与模型指令。
5. `pi` 进程自行读写 `~/.pi/agent` 下的配置与会话文件，piC 只修改自己负责的字段。

### 包结构

| 包              | 职责                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------- |
| `@pic/protocol` | Zod v4 通信 Schema、共享 Pi 类型、设置模型、配对邀请                                        |
| `@pic/client`   | `PicClient` 传输层与 X25519 / ChaCha20-Poly1305 安全通道                                    |
| `@pic/daemon`   | 本地 Node 22 服务：Pi RPC 运行时、配置、会话、插件市场、统计、终端、远程设备、定时任务、Bot |
| `@pic/web`      | React 19 + Tailwind CSS v4 + Zustand 界面                                                   |
| `@pic/desktop`  | Electron 44 外壳：窗口装饰、守护进程生命周期、原生对话框                                    |

## 软件目录树

```text
piC/
├── packages/
│   ├── protocol/
│   │   └── src/                  # Zod Schema、Pi 类型、设置、配对邀请
│   ├── client/
│   │   └── src/                  # PicClient、传输层、SecureChannel
│   ├── daemon/
│   │   └── src/
│   │       ├── pi/               # CLI 定位、JSONL RPC、会话、配置、插件市场
│   │       ├── server/           # HTTP + 多路复用 WebSocket 路由
│   │       └── services/         # Bot、定时任务、统计、终端、工作区、远程设备
│   ├── web/
│   │   ├── src/
│   │   │   ├── components/       # 对话、侧栏、侧边面板、设置、Bot、自动化、通用组件
│   │   │   ├── stores/           # Zustand 应用状态
│   │   │   ├── i18n/             # en-US / zh-CN 文案
│   │   │   └── lib/              # 守护进程客户端、主题、格式化
│   │   └── vite.config.ts
│   └── desktop/
│       ├── src/main.ts           # Electron 主进程与守护进程生命周期
│       └── electron-builder.yml  # NSIS / zip / dmg / AppImage 打包目标
├── scripts/                      # 守护进程打包、发布版本同步
├── .github/workflows/release.yml # CI 发布流水线
├── package.json                  # 工作区脚本
└── pnpm-workspace.yaml
```

## 快速开始

### 环境要求

- **Node.js** >= 22.16.0（仅从源码构建时需要；安装包已内置运行时）
- **pnpm** >= 10
- **pi CLI**，已安装并完成登录：

  ```bash
  npm install -g @earendil-works/pi-coding-agent
  pi auth login <provider>
  ```

### 安装发布版（推荐）

Windows x64 安装包发布在 [Releases](https://github.com/czp0312/piC/releases) 页面：

- `piC-<version>-setup-x64.exe`——NSIS 安装程序（当前用户安装、可选目录、创建桌面快捷方式）
- `piC-<version>-win-x64.zip`——免安装便携版

构建产物未签名，首次启动时 Windows SmartScreen 可能提示风险。macOS（`dmg`）与 Linux（`AppImage`）目标已在 `packages/desktop/electron-builder.yml` 中配置，可在 CI 覆盖之前本地构建。

### 从源码运行

```bash
pnpm install

pnpm dev            # 守护进程 + Web 界面：http://127.0.0.1:5173
pnpm dev:desktop    # Electron 外壳 + 热更新界面

pnpm build          # 构建全部包并打包守护进程
pnpm release:win    # 本地生成 Windows 安装包到 packages/desktop/release
```

质量检查：`pnpm typecheck`、`pnpm lint`、`pnpm test`。

## 配置项

| 环境变量                | 默认值               | 说明                                    |
| ----------------------- | -------------------- | --------------------------------------- |
| `PIC_DATA_DIR`          | `~/.pic`             | 守护进程状态：设置、Bot、定时任务、归档 |
| `PIC_HOST` / `PIC_PORT` | `127.0.0.1` / `6789` | HTTP 与 WebSocket 监听地址              |
| `PIC_STATIC_WEB_DIR`    | 自动检测             | 由守护进程提供的 Web 构建产物目录       |
| `PIC_DEV_URL`           | —                    | 桌面端改为加载此 URL，而非内置界面      |
| `PI_CODING_AGENT_DIR`   | `~/.pi/agent`        | pi 配置与会话根目录                     |

项目级的 pi 配置位于各项目的 `.pi/` 目录。

## 发布流水线

`.github/workflows/release.yml` 在推送 `v*` 标签时触发，也可在 **Actions → Release → Run workflow** 手动运行：

1. 以冻结锁文件安装依赖，执行类型检查、Lint 与单元测试；
2. 将所有 `package.json` 版本同步为标签版本；
3. 构建全部包，并把守护进程打包成单文件；
4. 使用 electron-builder 生成 Windows NSIS 安装包与便携 zip；
5. 上传构建产物，并发布带自动生成说明的 GitHub Release。

```bash
git tag v0.2.0
git push origin v0.2.0
```

后续如需签名 Windows 构建，在仓库 Secrets 中添加 `CSC_LINK` 与 `CSC_KEY_PASSWORD`。

## 参考与致谢

piC 参考并受益于以下项目：

- [`pi`](https://github.com/earendil-works/pi)——piC 所围绕的智能体运行时。
- [Paseo](https://github.com/getpaseo/paseo)——守护进程 / 客户端拆分、协议驱动设计与远程配对模型。
- [PI-Desktop](https://github.com/vastsa/PI-Desktop)——桌面打包与 Pi 客户端交互体验。
- [dsh-claude-style](https://github.com/Nwflower/dsh-claude-style)——Claude 编辑风主题语言。
- [OpenAI Codex](https://github.com/openai/codex)——智能体交互与授权体验参考。
- [Magpie](https://github.com/yetone/magpie)——产品与工作流灵感。
- ZCode——信息架构与设置分类参考。
- [pi.dev/packages](https://pi.dev/packages)——插件市场索引。

## 友情链接

- [linux.do](https://linux.do/)——开放、友好的技术社区。

## 免责声明

piC 是独立的社区客户端，`pi` 及其商标归各自所有者所有。智能体运行可能修改文件并执行命令，请在指向重要仓库前确认权限模式。
