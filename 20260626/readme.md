# 20260626 トレンド調査ドキュメント — A2A（Agent2Agent）プロトコル

> 調査基準時刻: **2026-06-26（JST）** / 過去24時間のIT・AI・テック系トレンドを調査

## 1. 本日のテーマ

**A2A（Agent2Agent）プロトコル** — 異なるベンダー・フレームワークで作られた自律 AI エージェント同士が、
互いを **発見（discover）** し、**タスクを委譲（delegate）** し、**協調（coordinate）** するためのオープン標準。

- 採用技術要素: **A2A Protocol（JSON-RPC 2.0 over HTTP / SSE, Agent Card, Task ライフサイクル）**
- 使用プログラミング言語: **TypeScript（Node.js, 外部ランタイム依存ゼロ）**

## 2. トレンドの概要と要点

2025〜2026 年にかけて「AI エージェントの実用化・大衆化」が最大トレンドとなり、
ツール接続層の **MCP（Model Context Protocol）** と並んで、エージェント間の協調層を担う
**A2A** が急速に標準としての地位を固めつつある。

### A2A の3つの基本要素

| 要素 | 役割 | 概要 |
| :--- | :--- | :--- |
| **Agent Card** | 発見 / Discovery | 各エージェントが「自分は何ができるか」を機械可読で公開するメタデータ。<br>`/.well-known/agent-card.json` で配信。能力（capabilities）、入出力モダリティ、スキル、認証要件を含む。 |
| **Task** | 作業単位 | 明確なライフサイクルを持つ作業単位。`submitted → working → input-required → completed / canceled / failed / rejected` と状態遷移し、テキスト・ファイル・構造化データを payload として運ぶ。 |
| **Transport** | 伝送 | HTTP + **JSON-RPC 2.0**。ストリーミングは **SSE（Server-Sent Events）**、非同期完了通知は Webhook（push notification）で配信。 |

### 主要な JSON-RPC メソッド（v0.3 系）

- `message/send` — メッセージ送信（タスク生成・継続、同期）
- `message/stream` — メッセージ送信＋SSE ストリーミング
- `tasks/get` — タスク状態の取得（ポーリング）
- `tasks/cancel` — タスクのキャンセル
- `tasks/resubscribe` — 既存タスクのストリーム再購読
- `tasks/pushNotificationConfig/set` / `get` — Webhook 通知設定

## 3. なぜ今バズっているのか（背景・理由）

1. **エージェントの「協調層」標準化が論点に**: 2026 年の開発現場では、単一エージェントから
   **マルチエージェント協調**へと焦点が移行。「MCP がツール層を制し、A2A が協調層を制す」という整理が定着。
2. **ガバナンスの確立**: A2A は 2025 年に **Linux Foundation** 配下へ移管され、MCP・A2A・関連プロトコルの
   ガバナンスが一つ屋根の下に集約。ベンダー横断（150+ 組織が参画）の中立標準として信頼性が向上。
3. **MCP 2026-07-28 リリース候補との連動**: MCP がプロトコル層で **ステートレス化**（`Mcp-Method` /
   `Mcp-Name` ヘッダでボディ非参照ルーティング）へ向かい、「エージェント基盤を通常の Web サービスのように
   スケール／デバッグする」流れが加速。A2A も同じ「 HTTP ネイティブ・相互運用」志向で語られ、合わせて注目を集めている。
4. **収益化フェーズ移行**: 2026 年は実験から ROI 重視の運用フェーズへ。異種ベンダー間で
   エージェントを安全に組み合わせる相互運用標準の需要が一気に高まった。

## 4. 本日の成果物（アプリ）

`a2a-agent-mesh/` — TypeScript 製の **A2A プロトコル参照実装＆マルチエージェント協調デモ**。

- 外部依存ゼロの A2A サーバ／クライアントライブラリ（`node:http` / `node:crypto` のみ）
- Agent Card 配信、JSON-RPC 2.0 ルーティング、Task ライフサイクル管理、SSE ストリーミングを実装
- 複数の専門エージェント（要約・翻訳もどき・キーワード抽出）を別ポートで起動し、
  **オーケストレーターが Agent Card を発見 → タスクをパイプライン委譲**する E2E デモを同梱

詳細・起動方法は `a2a-agent-mesh/README.md` を参照。

## 5. 参照した情報ソース（URL）

- [AI Agent Protocol Stack: MCP, A2A & What Comes Next — TURION.AI](https://turion.ai/blog/ai-agent-protocol-stack-2026/)
- [Agent2Agent (A2A) Protocol Official Specification v0.3.0](https://a2a-protocol.org/v0.3.0/specification/)
- [a2aproject/A2A — GitHub](https://github.com/a2aproject/A2A)
- [A2A Protocol: The Definitive Agent-to-Agent Guide — Tyk](https://tyk.io/learning-center/a2a-protocol-architecture-and-technical-specification/)
- [Google A2A Protocol: How Agent-to-Agent Coordination Works — Atlan](https://atlan.com/know/google-a2a-protocol/)
- [A2A Protocol Explained: Grew to 150+ Organizations in One Year — Stellagent](https://stellagent.ai/insights/a2a-protocol-google-agent-to-agent)
- [Agent Interoperability Protocols 2026: MCP, A2A, ACP — Zylos Research](https://zylos.ai/research/2026-03-26-agent-interoperability-protocols-mcp-a2a-acp-convergence/)
- [MCP Is Growing Up — Agentic AI Foundation](https://aaif.io/blog/mcp-is-growing-up/)
- [Everything your team needs to know about MCP in 2026 — WorkOS](https://workos.com/blog/everything-your-team-needs-to-know-about-mcp-in-2026)
- [AI dev tool power rankings [June 2026] — LogRocket](https://blog.logrocket.com/ai-dev-tool-power-rankings/)
- [2026年ITトレンド5選（エージェンティックAI 他）— 三菱電機DI](https://www.mind.co.jp/column/064.html)

---

### 言語重複回避の検証

| 直近履歴 | 言語 |
| :--- | :--- |
| 20260527 | Python |
| 20260528 | Go |
| 20260530 | **Rust（前日・直近）** |
| **20260626（本日）** | **TypeScript** ✅ Rust と重複なし／過去履歴とも未重複 |
