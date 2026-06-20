# 20260621 トレンド調査レポート — Agent2Agent (A2A) Protocol

- **調査日 (JST)**: 2026-06-21
- **対象期間**: 過去24時間前後のIT/AI/テック系トレンド
- **本日採用するトレンド技術**: **Agent2Agent (A2A) Protocol**（エージェント間相互運用プロトコル）
- **採用プログラミング言語**: **TypeScript / Node.js**
  - 直近エントリ（20260530）の使用言語 **Rust** と重複しないことを確認済み。
  - これまでの履歴（Python / Go / Rust）とも重複しない新規言語。

---

## 1. トレンドの概要

2026年のAI開発における最大のテーマは **「エージェントの実用化（Agentic AI）」** であり、
その中でも「**異なるベンダー・異なるフレームワークで作られたAIエージェント同士をどう相互接続するか**」
という *相互運用性（interoperability）* が最大の論点になっている。

- **MCP (Model Context Protocol)** … エージェント ↔ ツール / データソース の縦方向の接続を標準化（過去エントリ 20260527 で実装済み）。
- **A2A (Agent2Agent) Protocol** … エージェント ↔ エージェント の横方向の接続を標準化。**今回のテーマ**。

A2A は **Google Cloud が 2025年4月に発表**し、**2025年6月に Linux Foundation 配下のオープンガバナンス**へ移管された。
2026年には **150以上の組織** が参加する事実上の標準となり、**A2A v1.0 が安定版**としてリリースされている。
「Agentic Web（エージェントのためのWeb）」を実現する基盤プロトコルとして、この24時間でも各種テック系メディアや
SNS で大きく取り上げられている。

## 2. A2A の技術的ポイント

A2A は、既存の Web 標準（HTTP / JSON-RPC 2.0 / Server-Sent Events）の上に構築された軽量プロトコルである。

### 2.1 Agent Card（エージェントの自己紹介メタデータ）
- 各エージェントは `/.well-known/agent-card.json` で **Agent Card** を公開する。
- `name` / `description` / `url` / `version` / `capabilities`（streaming など）/ `skills`（提供スキル一覧）を含む。
- **v1.0 の目玉機能 = Signed Agent Card**: Agent Card に暗号署名を付与し、ドメイン所有者が発行した正規のカードであることを検証できる。

### 2.2 JSON-RPC 2.0 メソッド
全リクエスト/レスポンスは JSON-RPC 2.0 形式。主要メソッド:
- `message/send` … メッセージを送信（ブロッキング、結果は `Message` または `Task`）
- `message/stream` … SSE でタスクの進捗イベントを逐次受信
- `tasks/get` … タスクの状態取得
- `tasks/cancel` … タスクのキャンセル
- （他にプッシュ通知設定系メソッドなど、計11メソッドが規定）

### 2.3 データモデル
- **Message**: `role`（user/agent）, `parts`（`TextPart` / `FilePart` / `DataPart`）, `messageId`
- **Task**: `id`, `contextId`, `status`（`TaskStatus`）, `history`, `artifacts`
- **TaskState** enum: `submitted` / `working` / `input-required` / `completed` / `canceled` / `failed` / `rejected` / `auth-required` / `unknown`
- 長時間タスク・Human-in-the-loop（`input-required`）をプロトコルレベルでサポート。

## 3. バズっている背景・理由

1. **マルチエージェント時代の到来**: 単体のチャットボットから、複数の専門エージェントが協調する構成へ移行。ベンダーをまたいだ協調には共通プロトコルが必須。
2. **MCP との補完関係**: 「ツール接続 = MCP」「エージェント間接続 = A2A」という棲み分けが業界コンセンサスになり、両者を組み合わせるアーキテクチャが標準化しつつある。
3. **オープンガバナンス**: Linux Foundation 移管により特定ベンダー依存が解消され、OpenAI / Google DeepMind / Microsoft / AWS など主要プレイヤーが揃って支持。
4. **既存Web標準ベース**: HTTP / JSON-RPC / SSE という枯れた技術の上に成り立つため、導入障壁が低く採用が急拡大。
5. **2026年は「収益化フェーズ」**: 派手なデモより「信頼できる・相互運用できる本番システム」が求められる潮流（Hacker News のセンチメントでも顕著）と合致。

## 4. 参照した情報ソース（複数）

- AI Agent Protocols 2026: Complete Guide — https://www.ruh.ai/blogs/ai-agent-protocols-2026-complete-guide
- A2A Protocol: The Definitive Agent-to-Agent Guide (Tyk) — https://tyk.io/learning-center/a2a-protocol-architecture-and-technical-specification/
- Agent2Agent Protocol 公式仕様 (latest) — https://a2a-protocol.org/latest/specification/
- A2A 公式仕様 v0.3.0 — https://a2a-protocol.org/v0.3.0/specification/
- a2aproject/A2A 仕様 (GitHub) — https://github.com/a2aproject/A2A/blob/main/docs/specification.md
- A2A Protocol Explained: 150+ Organizations in One Year (Stellagent) — https://stellagent.ai/insights/a2a-protocol-google-agent-to-agent
- Memory in AI: MCP, A2A & Agent Context Protocols (Orca Security) — https://orca.security/resources/blog/bringing-memory-to-ai-mcp-a2a-agent-context-protocols/
- Top 13 Agentic AI Trends to Watch in 2026 (Firecrawl) — https://www.firecrawl.dev/blog/agentic-ai-trends
- AI dev tool power rankings [June 2026] (LogRocket) — https://blog.logrocket.com/ai-dev-tool-power-rankings/
- Hacker News Trends June 2026 — https://blog.mean.ceo/hacker-news-trends-june-2026/

---

## 5. 本日の成果物

| 項目 | 内容 |
| :--- | :--- |
| アプリ名 | `a2a-agent-mesh` |
| 言語 | TypeScript / Node.js（外部依存ゼロ・標準ライブラリのみ） |
| 技術要素 | Agent2Agent (A2A) Protocol / JSON-RPC 2.0 over HTTP + SSE / Agent Card discovery |
| 構成 | A2Aサーバフレームワーク + A2Aクライアント + 複数エージェント + エージェント間委譲デモ |

詳細は `a2a-agent-mesh/README.md` を参照。
</content>
</invoke>
