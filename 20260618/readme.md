# 20260618 トレンド調査レポート — Agent2Agent (A2A) プロトコル

**調査日 (JST):** 2026年6月18日
**対象期間:** 過去24時間前後のIT/AI/テック系トレンド
**本日採用した技術要素:** Agent2Agent (A2A) Protocol — エージェント間相互運用プロトコル
**使用プログラミング言語:** TypeScript（前日 20260530 の Rust と重複しないよう選定）

---

## 1. 調査したトレンド技術の概要と要点

### Agent2Agent (A2A) とは

**A2A（Agent2Agent）** は、**異なるフレームワーク・言語・ベンダーによって構築された自律型AIエージェント同士が、相互に発見し協調作業を行うためのオープンな相互運用プロトコル**である。2025年に提唱され、2026年にかけて Linux Foundation / 標準化団体を巻き込んで急速に普及が進んでいる。

技術的な要点は「**枯れたWeb標準の再利用**」にある:

| レイヤ | 採用技術 |
| :--- | :--- |
| トランスポート | HTTP(S) |
| メッセージ封筒 | **JSON-RPC 2.0** |
| ストリーミング | Server-Sent Events (SSE) |
| エージェント発見 | `/.well-known/agent.json`（RFC 8615 well-known URI） |

#### 主要コンセプト

- **Agent Card（エージェントカード）**: エージェントの「名刺」。`/.well-known/agent.json` で公開される JSON で、名前・URL・バージョン・`capabilities`（streaming 等）・`skills`（タグ付き能力一覧）を宣言する。クライアントや他エージェントはこれを取得して「何ができるエージェントか」を発見する。
- **JSON-RPC メソッド**: `message/send`（同期送信）, `message/stream`（SSEストリーミング）, `tasks/get`（タスク取得）, `tasks/cancel`（キャンセル）など。
- **Task ライフサイクル**: `submitted → working → input-required → completed / failed / canceled / rejected` という状態遷移を持つ非同期ジョブ単位。長時間タスクや human-in-the-loop を前提に "Async First" で設計されている。
- **Message / Part**: やり取りされる内容。`text` / `data` / `file` などの Part を持つ。
- **Artifact**: タスクの成果物。

### MCP との違い（重要）

本リポジトリでは過去に **MCP（Model Context Protocol, 20260527）** を扱ったが、両者は補完関係にある:

- **MCP** = エージェント ↔ **ツール/データ** の接続（"垂直" 統合）
- **A2A** = エージェント ↔ **エージェント** の協調（"水平" 統合）

2026年は「MCPがツール接続を解決した」次のフェーズとして、**エージェント同士をどう連携させるか**が焦点になっており、A2A がその中心的存在として注目を集めている。

---

## 2. バズっている背景・理由

1. **「エージェンティックAI元年」からの自然な進化**: 2025〜2026年は自律型AIエージェントが実用化フェーズに入り、複数の専門エージェントを束ねる「マルチエージェント」構成が主流化。単一ベンダー内に閉じない**相互運用の標準**が切実に求められるようになった。
2. **ベンダーロックインの回避**: 異なるフレームワーク（LangChain系、Google ADK、各社独自ランタイム等）で作られたエージェントを共通言語で繋げられるため、エンタープライズ採用が加速。
3. **標準化の追い風**: Ecma International による NLIP（Natural Language Interaction Protocol, 2025年12月公開）など、エージェント通信の公式標準化の動きと並走し、A2A への注目度が一段と上昇。
4. **学習コストの低さ**: HTTP + JSON-RPC 2.0 + SSE という既存技術の組み合わせのため、Webエンジニアが既存知識で実装に入れる点が開発者コミュニティで評価され、SNS/技術記事で話題化している。
5. **直近の開発者ツール動向との連動**: 2026年6月の開発者ツールランキングでも AI エージェント・フレームワーク（LangChain、Dify、各種エージェントランタイム）が上位を占め、それらを繋ぐプロトコル層としての A2A の重要性が語られている。

---

## 3. 参照した情報ソース（各種SNS・記事・公式）

- LogRocket — AI dev tool power rankings & comparison [June 2026]
  https://blog.logrocket.com/ai-dev-tool-power-rankings/
- Agent2Agent (A2A) Protocol 公式仕様
  https://a2a-protocol.org/latest/specification/
- Agent2Agent — Wikipedia
  https://en.wikipedia.org/wiki/Agent2Agent
- AgentCard — Agent2Agent Protocol Community Docs
  https://agent2agent.info/docs/concepts/agentcard/
- Google Codelabs — Getting Started with Agent2Agent (A2A) Protocol
  https://codelabs.developers.google.com/intro-a2a-purchasing-concierge
- Apono — What is Agent2Agent (A2A) Protocol and How to Adopt it?
  https://www.apono.io/blog/what-is-agent2agent-a2a-protocol-and-how-to-adopt-it/
- Galileo — Google's Agent2Agent Protocol Explained
  https://galileo.ai/blog/google-agent2agent-a2a-protocol-guide
- 三菱電機デジタルイノベーション — 2026年ITトレンド5選（エージェンティックAI 等）
  https://www.mind.co.jp/column/064.html
- Qiita — 【2026年版】エンジニアが押さえるべき技術トレンド10選
  https://qiita.com/kotaro_ai_lab/items/a5c954b8c9955fe1e113
- GitHub — awesome-ai-agents-2026
  https://github.com/caramaschiHG/awesome-ai-agents-2026

---

## 4. 本日の成果物

| 種別 | パス |
| :--- | :--- |
| 調査ドキュメント | `20260618/readme.md`（本ファイル） |
| アプリケーション | `20260618/a2a-mesh/` |

### アプリ概要: `a2a-mesh`

TypeScript（外部ランタイム依存ゼロ、Node 標準モジュールのみ）による **A2A プロトコルのリファレンス実装**。
専門エージェント（計算 / テキスト統計 / テキスト変換）と、それらを Agent Card で発見しスキルタグでルーティングする **オーケストレーターエージェント** から成る「エージェントメッシュ」を構築し、すべての連携を HTTP + JSON-RPC 2.0 上で実際に動作させる。

- `/.well-known/agent.json` によるエージェント発見
- `message/send` / `message/stream`(SSE) / `tasks/get` / `tasks/cancel`
- Task ライフサイクル・Artifact・Message/Part モデル
- スキルタグによる動的ルーティング（算術→計算エージェント、それ以外→ファンアウト集約）

**検証済み:** `npm test`（統合テスト8件 全パス）、`npm run demo`（エンドツーエンド動作確認済み）。

---

## 5. 言語選定の根拠（重複回避）

CLAUDE.md の直近履歴は以下の通り:

| 日付 | 言語 |
| :--- | :--- |
| 20260527 | Python |
| 20260528 | Go |
| 20260530 | **Rust（前日＝直近）** |

ルールにより「前日の使用言語と重複してはならない」。直近は **Rust** のため、本日は **TypeScript** を選定し重複を回避した。
（過去全体（Python / Go / Rust）とも重複しない、Webエンジニア親和性の高い言語であり、A2A の HTTP+JSON-RPC という性質とも適合する。）
