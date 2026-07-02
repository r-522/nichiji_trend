# 20260703 日次トレンド調査 — Agent2Agent (A2A) プロトコル / エージェント相互運用 (TypeScript)

**調査日 (JST): 2026年7月3日**

## 1. 本日のトレンド技術

**Agent2Agent (A2A) プロトコル** — 異なるベンダー・異なるフレームワークで作られた
自律 AI エージェント同士が、**相互に発見 (discover)** し、**タスクを委譲 (delegate)** し合うための
オープンな標準通信プロトコル。各エージェントは自分の能力を記述した **Agent Card** を
`/.well-known/agent-card.json` という well-known URL で公開し、**JSON-RPC 2.0** 上の
`message/send` / `message/stream` / `tasks/get` / `tasks/cancel` メソッドと、
**Task** ライフサイクル（`submitted → working → completed / canceled / failed`）で協調する。

2025年4月に Google が発表し、その後 Linux Foundation 傘下のオープンプロジェクトへ移管。
2026年に入って **v0.3 系** がリリースされ、**gRPC トランスポート対応・Agent Card 署名
（security card signing）・Python SDK 拡張**が追加された。**150社以上**（主要ハイパースケーラーと
テックベンダー）が支援組織として名を連ね、直近では以下のように「エージェント相互運用プロトコル」が
テック・タイムラインの中心話題になっている。

- **エージェント・プロトコル戦国時代**: 2026年前半、エージェント間・エージェント-UI 間の通信を標準化する
  5つのプロトコル群 — **A2A (Agent-to-Agent) / MCP (Model Context Protocol) / ACP / ANP /
  AG-UI (Agent-User Interaction)** — が並び立ち、「どれをどう組み合わせるか」を論じる記事・比較表が
  Google Developers Blog、IBM Think、Oracle Developers 等から相次いで公開された。
- **MCP との補完関係の明確化**: MCP が「エージェント ↔ ツール／データ」を繋ぐ縦方向の標準であるのに対し、
  A2A は「エージェント ↔ エージェント」を繋ぐ横方向の標準、という役割分担が定着。
  2026年前半のマルチエージェント設計は「MCP でツールを、A2A で仲間エージェントを」呼ぶ構図が定番化した。
- **エージェントがメインストリーム化した年**: 2026年は「AI エージェントがツールからチームメンバーへ」
  移行した年と各所で総括され（awesome-ai-agents-2026 等の GitHub リストが急伸）、
  その相互運用の土台として A2A の Agent Card / Task モデルが繰り返し参照されている。
- **v0.3 の実務投入**: A2A v0.3 の gRPC 対応と Agent Card 署名により、
  「本番マルチエージェント・システムで身元検証済みのエージェントを安全に呼ぶ」ユースケースが具体化。
  Oracle が LangChain × A2A でスケーラブルなマルチエージェント RAG を構築する記事を公開するなど、
  エンタープライズ採用事例が可視化されてきた。

### 要点

- **Agent Card**: `name` / `description` / `url` / `version` / `protocolVersion` /
  `capabilities`（streaming, pushNotifications, …）/ `skills[]` を含む自己記述 JSON。
  well-known URL `/.well-known/agent-card.json` で配信される「エージェントの名刺」。
- **JSON-RPC 2.0** で `message/send`（ブロッキング）、`message/stream`（SSE ストリーミング）、
  `tasks/get`、`tasks/cancel` を提供。
- **Task** は `id` / `contextId` / `status`（`state` + `timestamp` + `message`）/ `history[]` /
  `artifacts[]` を持ち、`submitted → working → completed/failed/canceled` と遷移する。
- **Message / Part / Artifact**: メッセージは `TextPart` / `FilePart` / `DataPart` の
  Part 配列で構成され、成果物は Artifact として返る。
- ストリーミングでは `status-update`（`final` フラグ付き）と `artifact-update` イベントが SSE で流れる。

## 2. バズっている背景・理由

1. **単一エージェントの限界**: 2026年、単体 LLM エージェントでは長尺・複合タスクをこなしきれず、
   「専門エージェントを組み合わせる」マルチエージェント設計が本番前提となった。
   その瞬間に必要になるのが「他社製・他フレームワーク製のエージェントをどう安全に呼ぶか」＝相互運用標準。
2. **プロトコル層の標準化競争**: MCP が「エージェント ↔ ツール」で事実上の標準を取ったのを受け、
   残る「エージェント ↔ エージェント」レイヤーを巡り A2A を軸に標準化議論が過熱している。
3. **オープン＆ベンダー中立**: Google 起点でありながら Linux Foundation 傘下となり、
   150社超が支援。特定ベンダーにロックインされない「共通言語」として採用障壁が低い。
4. **セキュリティの実務要求**: v0.3 の Agent Card 署名など、
   「身元を検証したエージェントだけを呼ぶ」というエンタープライズ要件に応え始めたことで、
   PoC から本番運用へ議論のフェーズが移った。

## 3. 本日の成果物

- 調査ドキュメント: 本 `readme.md`
- アプリ: **`a2a-agent-mesh/`** — A2A プロトコルの**依存ゼロ TypeScript 実装**。
  - Agent Card の well-known URL 配信、JSON-RPC 2.0（`message/send` / `message/stream` /
    `tasks/get` / `tasks/cancel`）、Task ライフサイクル、SSE ストリーミングをフルスクラッチ実装。
  - **オーケストレーター・エージェント**が「A2A サーバー」でありながら同時に「A2A クライアント」として
    2つのリーフ・エージェント（翻訳・テキスト統計）を発見・委譲する、A2A の核心パターンを実演。
  - Node.js のネイティブ TypeScript 実行（`node file.ts`）で**ビルド不要・追加インストール不要**で動作。
    `node src/examples/demo.ts` でエンドツーエンドのデモ、`node --test test/protocol.test.ts` で
    5件の統合テストが通ることを確認済み。

### 使用言語の選定について

- 前日（直近エントリ 20260530）の使用言語は **Rust**。本日は重複を避け **TypeScript (Node.js)** を採用。
- 過去履歴（Python / Go / Rust）とも重複しない言語であり、A2A の JSON-RPC・SSE・well-known URL 配信を
  Web ネイティブに扱える TypeScript は本テーマと親和性が高い。

## 4. 参照した情報ソース（各種 SNS・記事アプリ・技術ブログ）

- Google Developers Blog — "Developer's Guide to AI Agent Protocols":
  https://developers.googleblog.com/developers-guide-to-ai-agent-protocols/
- A2A Protocol 公式サイト: https://a2a-protocol.org/latest/
- A2A Protocol Specification: https://a2a-protocol.org/latest/specification/
- IBM Think — "What Is Agent2Agent (A2A) Protocol?":
  https://www.ibm.com/think/topics/agent2agent-protocol
- IBM Think — "What Are AI Agent Protocols?": https://www.ibm.com/think/topics/ai-agent-protocols
- Oracle Developers — "Build a Scalable Multi Agent RAG system with A2A Protocol and LangChain":
  https://blogs.oracle.com/developers/build-a-scalable-multi-agent-rag-system-with-a2a-protocol-and-langchain
- AG-UI Overview（関連プロトコル）: https://docs.ag-ui.com/introduction
- Zylos Research — "Multi-Agent Communication Protocols 2026":
  https://zylos.ai/research/2026-01-12-multi-agent-communication/
- GitHub — awesome-ai-agents-2026: https://github.com/Zijian-Ni/awesome-ai-agents-2026
- Hacker News front (2026-07-01): https://news.ycombinator.com/front
- ByteByteGo — "What's Next in AI: Five Trends to Watch in 2026":
  https://blog.bytebytego.com/p/whats-next-in-ai-five-trends-to-watch

---

> 次回メモ: 本日（20260703）の使用言語は **TypeScript**。翌日は TypeScript 以外を選定すること。
