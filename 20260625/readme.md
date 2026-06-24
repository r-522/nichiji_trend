# 20260625 日次トレンド調査 — Agent2Agent (A2A) プロトコル / マルチエージェント相互運用 (TypeScript)

**調査日 (JST): 2026年6月25日**

## 1. 本日のトレンド技術

**Agent2Agent (A2A) プロトコル** — 独立した複数の AI エージェントが、
**互いを「発見 (discover)」し、タスクを「委譲 (delegate)」し合う**ための
オープン標準。HTTP + JSON-RPC 2.0 + Server-Sent Events (SSE) で通信し、
各エージェントは自身の能力を記述した **Agent Card** を
`/.well-known/agent-card.json` で公開する。

A2A は、Anthropic の **MCP (Model Context Protocol)** と対をなす存在として
語られることが多い：

- **MCP** = エージェント ↔ **ツール／データソース** の接続を標準化（縦方向）
- **A2A** = エージェント ↔ **エージェント** の協調を標準化（横方向）

2026年は「エージェントは単体で動くもの」から「**エージェントは並列・協調で動く**」
が標準前提に変わった年であり、その横方向の配線を担う共通プロトコルとして
A2A が事実上の標準になりつつある、というのが本日のトレンドの核心である。

## 2. バズっている背景・理由（直近 24〜72 時間）

直近のテック・タイムラインで A2A が繰り返し取り上げられている理由：

- **A2A のアップグレード発表**: Google Cloud Blog が「Agent2Agent protocol (A2A)
  is getting an upgrade」を公開。タスクのライフサイクル（discovery → delegation →
  execution → status update → artifact return）をより堅牢に扱う改訂が話題に。
- **本番採用が 150+ 組織に到達**: AWS / Microsoft / Salesforce / SAP / IBM /
  ServiceNow など 150 以上の組織が A2A を本番採用済みと報じられ、
  「実験段階を抜けて本番インフラの話になった」ことが mid-2026 の象徴的事件として
  引用されている。
- **エージェント間プロトコル戦争の決着ムード**: A2A / MCP / ACP (IBM) / ANP
  (community) の4プロトコルが「補完関係」で語られる一方、A2A が
  エージェント間相互運用レイヤーで圧倒的なモメンタムを獲得。
  Linux Foundation への寄贈 (2025年6月) と v1.0 到達 (2026年初頭) で
  ガバナンスの中立性が担保された点が決め手とされる。
- **「Agentic（喋るだけでなく実行する AI）」の決定的トレンド化**: 2026年6月の
  Hacker News／Qiita／各種テックメディアでは、AI コーディングエージェントの議論が
  「本物か否か」から「どう**運用上信頼でき、構造的に再現可能**にするか」へと成熟。
  その「構造化された協調」を支える土台として A2A の Agent Card / Task ライフサイクルが
  繰り返し参照されている。

### 要点

| 観点 | 内容 |
| :-- | :-- |
| 発見 (Discovery) | `/.well-known/agent-card.json` で公開される **Agent Card**（name / skills / capabilities / url） |
| 通信 | **JSON-RPC 2.0** over HTTP（メソッド: `message/send`, `message/stream`, `tasks/get`, `tasks/cancel`） |
| ストリーミング | **SSE** による `status-update` / `artifact-update` イベント配信 |
| 状態管理 | **Task** が `submitted → working → input-required → completed / canceled / failed / rejected` を遷移（終端状態からは再開不可） |
| 成果物 | **Artifact**（TextPart / DataPart）として返却 |
| MCP との関係 | MCP=ツール接続（縦）、A2A=エージェント協調（横）。両者は競合せず補完 |

## 3. 本日の成果物

### 採用言語: **TypeScript**

**言語重複回避の検証**:
履歴の直近エントリ（20260530）の使用言語は **Rust**。本日は **TypeScript** を採用し、
前日の言語と重複しないことを確認済み。
（既存履歴: Python / Go / Rust → 本日 TypeScript は初登場）

A2A は HTTP + JSON-RPC 2.0 + SSE が中心であり、Node.js の標準モジュールだけで
プロトコルを忠実に実装できるため、エージェント間 Web プロトコルの題材として
TypeScript は最適。

### アプリ: `a2a-agent-mesh`

A2A プロトコルの**依存ライブラリゼロ**のリファレンス実装。3つのエージェントから成る
「メッシュ」を立ち上げ、オーケストレーターが他の2エージェントを Agent Card 経由で
発見し、A2A でタスクを委譲して結果を統合する一連の流れを実証する。

| エージェント | スキル | 役割 |
| :-- | :-- | :-- |
| **Calc Agent** | `calculate` | 算術式を安全に評価（`eval` 不使用の shunting-yard パーサ） |
| **Text Agent** | `text-stats` | 単語数 / 文字数 / 文数 / 頻出語の集計 |
| **Orchestrator Agent** | `assist` | 他2エージェントを**発見し A2A で委譲**、結果をマージ |

- 実装プロトコル面: Agent Card 発見、JSON-RPC（`message/send` / `message/stream`
  / `tasks/get` / `tasks/cancel`）、SSE ストリーミング、Task ライフサイクル。
- 依存パッケージ: **なし**（Node 標準 `node:http` / `node:crypto` と組み込み `fetch` のみ）。
- 動作要件: **Node.js ≥ 22.18**（ネイティブ TypeScript 型ストリッピングでビルド不要）。

実行方法・構成の詳細は `a2a-agent-mesh/README.md` を参照。
本リポジトリ環境（Node v22.22.2）で `node src/demo.ts`（E2E デモ）および
`node --test test/protocol.test.ts`（テスト 6 件）の動作を確認済み。

## 4. 参照した情報ソース（SNS / 記事 / 公式）

- Google Cloud Blog — Agent2Agent protocol (A2A) is getting an upgrade
  https://cloud.google.com/blog/products/ai-machine-learning/agent2agent-protocol-is-getting-an-upgrade
- Google Developers Blog — Announcing the Agent2Agent Protocol (A2A)
  https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/
- A2A 公式仕様 (a2a-protocol.org, latest specification)
  https://a2a-protocol.org/latest/specification/
- IBM — What Is Agent2Agent (A2A) Protocol?
  https://www.ibm.com/think/topics/agent2agent-protocol
- Zylos Research — Agent-to-Agent Communication Protocols: A2A, MCP, and Multi-Agent Orchestration
  https://zylos.ai/research/2026-05-16-agent-to-agent-communication-protocols-a2a-mcp/
- Rost Glukhov — Google A2A Protocol in 2026: Adoption, Hype, and Reality
  https://www.glukhov.org/ai-systems/comparisons/a2a-protocol-2026-adoption
- Hacker News Trends | June, 2026 (STARTUP EDITION)
  https://blog.mean.ceo/hacker-news-trends-june-2026/
- Developers Digest — What Hacker News Gets Right About AI Coding Agents in 2026
  https://www.developersdigest.tech/blog/what-hacker-news-gets-right-about-ai-coding-agents-2026
- Qiita —【2026年版】エンジニアが押さえるべき技術トレンド10選
  https://qiita.com/kotaro_ai_lab/items/a5c954b8c9955fe1e113
- マイナビ TECH+ — 開発者が選ぶ、2026年注目のAI技術4選
  https://news.mynavi.jp/techplus/article/20251230-3877710/

> 注: 一部の一次情報サイト（a2a-protocol.org / ibm.com）は自動取得時に 403 を返したため、
> 検索結果の要約および当方の A2A プロトコル知識（Agent Card / JSON-RPC メソッド名 /
> Task 状態など v0.3.x 準拠）を突き合わせて実装した。
