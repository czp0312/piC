<div align="center">

# piC

**pi コーディングエージェントのための専用デスクトップ & Web GUI。**

[![Release](https://img.shields.io/github/v/release/czp0312/piC?sort=semver&display_name=tag)](https://github.com/czp0312/piC/releases)
[![Release build](https://github.com/czp0312/piC/actions/workflows/release.yml/badge.svg)](https://github.com/czp0312/piC/actions/workflows/release.yml)
[![Downloads](https://img.shields.io/github/downloads/czp0312/piC/total)](https://github.com/czp0312/piC/releases)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.16-339933?logo=node.js&logoColor=white)](https://nodejs.org)

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

</div>

piC はローカルファーストの [`pi`](https://github.com/earendil-works/pi) クライアントです。エージェントループを再実装することはありません。Electron がローカルデーモンを起動し、デーモンが実際の `pi --mode rpc` プロセスを動かし、React UI がストリーミングされる思考、ツール呼び出し、Diff、拡張ダイアログを描画します。ターミナルでできることはそのままに、ワークスペース（ローカル / WSL / SSH / Docker）、分岐できるストリーミングチャット、常駐 Bot、自動化、詳細な Agent 設定、使用統計、テーマ、2 言語 UI を加えたのが piC です。

> piC は独立したコミュニティ製クライアントであり、pi のメンテナとは無関係です。`pi` CLI は別途インストールし、認証してください。

## ハイライト

### ワークスペース

- **すべての環境を 1 つのサイドバーで**——ローカルフォルダ、自動検出された WSL ディストリビューション、`~/.ssh/config` のホスト、Docker コンテナ。
- **実作業のためのサイドペイン**——ファイルブラウザ、Git ステータスと Diff、セッションコンテキスト、統合リモートターミナル。
- **セッション管理**——アーカイブ、検索、会話の再開。設定はプロジェクト単位で保持されます。

### チャットワークベンチ

- ストリーミング思考、折りたたみ可能なツール実行タイムライン、リアルタイムのコンテキスト / トークン計測。
- Markdown とシンタックスハイライト、ファイル添付、メッセージ単位の操作。
- **会話の分岐**——任意のアシスタント応答の後から新しい会話を分岐させるか、ユーザーメッセージまで巻き戻して元の会話を保ったまま再質問できます。
- Pi の `extension_ui_request` 拡張ダイアログをネイティブに描画。

### Bot

- 固定されたペルソナ、永続メモリ、専用スキル、スケジュールタスクを持つ常駐の個人 / 専門アシスタント。
- Bot はクイックチャットにも任意のプロジェクトにも常駐でき、それぞれが会話履歴を保持します。
- Cron 形式のスケジュールで Bot を無人実行できます。

### Agent 設定

設定スイートは 4 つの領域をカバーします：

1. **基本**——一般、外観とテーマ、モデルとサブスクリプション、ブラウザ制御（Playwright/CDP MCP）、コンピュータ制御、リモートデバイス、キーボードショートカット、モバイルペアリング。
2. **Agent**——パーソナライズ（`AGENTS.md` / `SYSTEM.md` / `APPEND_SYSTEM.md`）、ツールと動作、メモリ、サブエージェント、[pi.dev マーケットプレイス](https://pi.dev/packages) 連携プラグイン、MCP サーバー、スキル、スラッシュコマンド、フック。
3. **データ**——トークン使用量、キャッシュヒット率、推定コスト、日次ヒートマップ、推移チャート、ツール呼び出し指標。
4. **情報**——診断情報、リポジトリ、ドキュメント、コミュニティリンク。

### テーマと言語

- Claude 風のエディトリアルデザイン（ライト / ダーク）を既定に、複数の組み込みテーマとライブ 5 シード OKLCH テーマエディタ、フォント設定を提供。
- 英語と簡体字中国語。初回起動時は OS ロケールを自動検出します。

### モバイル対応の基盤

- プロトコルには Curve25519 + ChaCha20-Poly1305 の `SecureChannel`、永続的なデーモン ID、パスワード / トークンペアリング、QR 招待がすでに実装されています。モバイルクライアントは計画中で、未リリースです。

## アーキテクチャ

piC はヘッドレスなローカルデーモンと軽量クライアントに分割されており、Web UI、Electron アプリ、将来のモバイルアプリが同一のプロトコルと状態モデルを共有します。

```mermaid
flowchart TB
  subgraph UI["UI クライアント"]
    Web["@pic/web<br/>React 19 + Tailwind v4"]
    Desktop["@pic/desktop<br/>Electron 44"]
    Mobile["モバイルクライアント<br/>（計画中）"]
  end

  subgraph Shared["共有パッケージ"]
    Client["@pic/client<br/>PicClient + SecureChannel"]
    Protocol["@pic/protocol<br/>Zod v4 通信スキーマ"]
  end

  Daemon["@pic/daemon<br/>Node 22 · HTTP + /ws"]
  Pi["pi CLI<br/>pi --mode rpc"]
  State["~/.pic<br/>設定 · Bot · スケジュール"]
  PiState["~/.pi/agent · プロジェクト .pi<br/>モデル · セッション · リソース"]
  Remote["WSL · SSH · Docker<br/>ファイル · Git · ターミナル"]

  Web --> Client
  Desktop --> Client
  Mobile -.-> Client
  Desktop -->|起動と監視| Daemon
  Web -->|配信| Daemon
  Client -->|WebSocket 上の型付き RPC| Daemon
  Protocol -.-> Client
  Protocol -.-> Daemon
  Daemon -->|JSONL RPC| Pi
  Daemon --> State
  Pi --> PiState
  Daemon --> Remote
```

**メッセージの流れ**

1. Electron は空きポートを見つけ、同梱デーモン（`resources/daemon-dist/index.js`）を `ELECTRON_RUN_AS_NODE=1` で起動します。ブラウザのみの開発では `pnpm dev` がデーモンと Vite を起動します。
2. デーモンはビルド済み Web UI を HTTP で配信し、`/ws` に多重化 WebSocket を公開し、`~/.pic` 配下の piC 状態を管理します。
3. UI は `@pic/client` を通じて通信し、リクエストとイベントは `@pic/protocol` の Zod スキーマで検証されます。
4. セッションごとにデーモンは `pi --mode rpc` を起動し、厳密に LF 区切りの JSONL でプロンプト、ストリーミング思考、ツール呼び出し、拡張ダイアログ、セッション / モデル命令を交換します。
5. `pi` プロセス自身が `~/.pi/agent` の設定とセッションファイルを読み書きし、piC は自分の管理するフィールドだけを変更します。

### パッケージ構成

| パッケージ      | 役割                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `@pic/protocol` | Zod v4 通信スキーマ、共有 Pi 型、設定、ペアリング招待                                                                                     |
| `@pic/client`   | `PicClient` トランスポートと X25519 / ChaCha20-Poly1305 セキュアチャネル                                                                  |
| `@pic/daemon`   | ローカル Node 22 サービス：Pi RPC ランタイム、設定、セッション、マーケットプレイス、統計、ターミナル、リモートデバイス、スケジューラ、Bot |
| `@pic/web`      | React 19 + Tailwind CSS v4 + Zustand UI                                                                                                   |
| `@pic/desktop`  | Electron 44 シェル：ウィンドウ装飾、デーモンライフサイクル、ネイティブダイアログ                                                          |

## ディレクトリ構成

```text
piC/
├── packages/
│   ├── protocol/
│   │   └── src/                  # Zod スキーマ、Pi 型、設定、ペアリング招待
│   ├── client/
│   │   └── src/                  # PicClient、トランスポート、SecureChannel
│   ├── daemon/
│   │   └── src/
│   │       ├── pi/               # CLI 解決、JSONL RPC、セッション、設定、マーケットプレイス
│   │       ├── server/           # HTTP + 多重化 WebSocket ルーター
│   │       └── services/         # Bot、スケジューラ、統計、ターミナル、ワークスペース、リモートデバイス
│   ├── web/
│   │   ├── src/
│   │   │   ├── components/       # チャット、サイドバー、サイドペイン、設定、Bot、自動化、共通
│   │   │   ├── stores/           # Zustand アプリ状態
│   │   │   ├── i18n/             # en-US / zh-CN 辞書
│   │   │   └── lib/              # デーモンクライアント、テーマ、フォーマット
│   │   └── vite.config.ts
│   └── desktop/
│       ├── src/main.ts           # Electron メインプロセスとデーモンライフサイクル
│       └── electron-builder.yml  # NSIS / zip / dmg / AppImage ターゲット
├── scripts/                      # デーモンバンドル、リリース版同期
├── .github/workflows/release.yml # CI リリースパイプライン
├── package.json                  # ワークスペーススクリプト
└── pnpm-workspace.yaml
```

## はじめかた

### 前提条件

- **Node.js** >= 22.16.0（ソースからのビルド時のみ。パッケージ版はランタイムを内蔵）
- **pnpm** >= 10
- **pi CLI** をインストールし認証済みであること：

  ```bash
  npm install -g @earendil-works/pi-coding-agent
  pi auth login <provider>
  ```

### リリース版のインストール（推奨）

Windows x64 ビルドは [Releases](https://github.com/czp0312/piC/releases) ページで公開されています：

- `piC-<version>-setup-x64.exe`——NSIS インストーラ（ユーザー単位、インストール先選択可、デスクトップショートカット作成）
- `piC-<version>-win-x64.zip`——ポータブル版

ビルドは未署名のため、初回起動時に Windows SmartScreen の警告が表示される場合があります。macOS（`dmg`）と Linux（`AppImage`）のターゲットは `packages/desktop/electron-builder.yml` に設定済みで、CI 対応まではローカルでビルドできます。

### ソースから実行

```bash
pnpm install

pnpm dev            # デーモン + Web UI：http://127.0.0.1:5173
pnpm dev:desktop    # Electron シェル + ホットリロード UI

pnpm build          # 全パッケージをビルドしデーモンをバンドル
pnpm release:win    # Windows インストーラを packages/desktop/release に生成
```

品質チェック：`pnpm typecheck`、`pnpm lint`、`pnpm test`。

## 設定

| 環境変数                | 既定値               | 用途                                              |
| ----------------------- | -------------------- | ------------------------------------------------- |
| `PIC_DATA_DIR`          | `~/.pic`             | デーモン状態：設定、Bot、スケジュール、アーカイブ |
| `PIC_HOST` / `PIC_PORT` | `127.0.0.1` / `6789` | HTTP と WebSocket のバインド先                    |
| `PIC_STATIC_WEB_DIR`    | 自動検出             | デーモンが配信する Web ビルド成果物               |
| `PIC_DEV_URL`           | —                    | デスクトップが同梱 UI の代わりに読み込む URL      |
| `PI_CODING_AGENT_DIR`   | `~/.pi/agent`        | pi の設定とセッションのルート                     |

プロジェクト単位の pi 設定は各プロジェクトの `.pi/` に置かれます。

## リリースパイプライン

`.github/workflows/release.yml` は `v*` タグの push で実行され、**Actions → Release → Run workflow** から手動実行もできます：

1. 固定ロックファイルで依存をインストールし、型チェック、Lint、テストを実行；
2. すべての `package.json` をタグのバージョンに同期；
3. 全パッケージをビルドし、デーモンを単一ファイルにバンドル；
4. electron-builder で Windows NSIS インストーラとポータブル zip を生成；
5. 成果物をアップロードし、自動生成ノート付きの GitHub Release を公開。

```bash
git tag v0.2.0
git push origin v0.2.0
```

将来 Windows ビルドに署名する場合は、リポジトリの Secrets に `CSC_LINK` と `CSC_KEY_PASSWORD` を追加してください。

## 参考・謝辞

piC は以下のプロジェクトから学び、その上に成り立っています：

- [`pi`](https://github.com/earendil-works/pi)——piC が中心に据えるエージェントランタイム。
- [Paseo](https://github.com/getpaseo/paseo)——デーモン / クライアント分割、プロトコル駆動設計、リモートペアリングモデル。
- [PI-Desktop](https://github.com/vastsa/PI-Desktop)——デスクトップパッケージングと Pi クライアントの操作感。
- [dsh-claude-style](https://github.com/Nwflower/dsh-claude-style)——Claude 風エディトリアルテーマの言語。
- [OpenAI Codex](https://github.com/openai/codex)——エージェント操作と承認 UX の参考。
- [Magpie](https://github.com/yetone/magpie)——プロダクトとワークフローの着想。
- ZCode——情報アーキテクチャと設定分類の参考。
- [pi.dev/packages](https://pi.dev/packages)——プラグインマーケットプレイスのインデックス。

## フレンドリーリンク

- [linux.do](https://linux.do/)——オープンでフレンドリーな技術コミュニティ。

## 免責事項

piC は独立したコミュニティ製クライアントです。`pi` およびその商標はそれぞれの所有者に帰属します。エージェントの実行はファイルを変更しコマンドを実行する可能性があるため、重要なリポジトリで使用する前に権限モードを確認してください。
