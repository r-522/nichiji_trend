# トレンド調査ドキュメント — 2026年7月9日（JST）

## 本日のテーマ: A2A（Agent2Agent）プロトコル

**採用言語: TypeScript** ／ **アプリ名: `a2a-agent-mesh`**

---

## 1. 調査したトレンド技術の概要と要点

### A2A（Agent2Agent）プロトコルとは

**A2A** は、異なるフレームワーク・言語・ベンダースタックで構築された
**独立したAIエージェント同士が相互に通信・協調（タスク委譲）するためのオープン標準**。

- 2025年4月に Google が発表し、その後 **Linux Foundation** の管理下に移管。
- **2026年4月に v1.0 stable** に到達。署名付き Agent Card、決済用の
  **AP2（Agent Payments Protocol）**、Microsoft Copilot Studio / Azure AI Foundry /
  Amazon Bedrock AgentCore での GA サポートが追加された。
- 2026年時点で **150社以上の本番導入・22,000+ GitHub Stars**、公式SDKは
  **Python / JavaScript(TypeScript) / Java / Go / .NET** の5言語で提供。

### コア概念（本アプリで実装した要素）

| 概念 | 説明 |
| :--- | :--- |
| **Agent Card** | `/.well-known/agent-card.json` で公開されるエージェントのメタデータ（名前・エンドポイント・能力・スキル・認証要件） |
| **JSON-RPC 2.0 transport** | 全リクエスト/レスポンスの搬送形式。`message/send`, `tasks/get`, `tasks/cancel` などのメソッド |
| **Task** | 状態を持つ作業単位。`submitted → working → completed / failed / canceled` のライフサイクル |
| **Message / Part** | 会話メッセージと、その最小構成単位（`TextPart` / `FilePart` / `DataPart`） |
| **Artifact** | タスクの成果物。1つ以上の Part から構成される |

### MCP との関係（補完的な標準）

- **MCP（Model Context Protocol）**: エージェントが**外部ツール/データ**を発見・呼び出すための標準（＝縦方向の接続）。
- **A2A**: **エージェント同士**が直接通信し、能力を委譲し合うための標準（＝横方向の接続）。
- 両者は競合ではなく **相補的**。本リポジトリの初日（`20260527`）で扱った MCP と対を成すテーマ。

---

## 2. バズっている背景・理由

1. **「2026年はエージェントがメインストリーム化した年」** と広く言われ、単体エージェントから
   **マルチエージェント協調**へと関心が移行している。
2. **v1.0 stable（2026年4月）** と Linux Foundation ガバナンスにより、
   「実験的プロトコル」から **エンタープライズ本番標準** へと格上げされた。
3. Google / Microsoft / AWS / Pydantic など **主要ベンダーが一斉に一次サポート** を表明。
   REST API のように「エージェント間通信が標準化・信頼できるものになる未来」への期待。
4. AI業界の主戦場が **「モデルを作る競争」から「どう実装・連携させるか」** へシフトしており、
   相互運用（interoperability）を担う A2A の重要性が急上昇。
5. 学術面でも AI エージェントプロトコル（MCP / A2A / Agora / ANP）の
   **セキュリティ脅威モデリングや意味論の比較** の論文が相次いで公開されている。

---

## 3. 使用言語の選定理由（重複回避）

`/root/CLAUDE.md`（本リポジトリの `CLAUDE.md`）の開発履歴より：

| 日付 | 言語 |
| :--- | :--- |
| 20260527 | Python |
| 20260528 | Go |
| 20260530 | **Rust（直近）** |

- 直近（前日エントリ）の使用言語は **Rust**。ルールに従い **Rust を回避**。
- A2A の公式SDK提供言語のひとつであり、過去履歴に未登場の **TypeScript** を採用。
- Node.js v22 の**ネイティブ TypeScript 型ストリップ**機能により、
  ランタイム依存パッケージ **ゼロ**でそのまま `node --experimental-strip-types` で動作。

---

## 4. 参照した情報ソース（各種SNS・記事アプリ・技術メディア）

- A2A Protocol 公式サイト: https://a2a-protocol.org/latest/
- A2A 仕様書（GitHub / a2aproject）: https://github.com/a2aproject/A2A/blob/main/docs/specification.md
- Google A2A Protocol in 2026: Adoption, Hype, and Reality（Glukhov blog）: https://www.glukhov.org/ai-systems/comparisons/a2a-protocol-2026-adoption
- What Is Agent2Agent (A2A) Protocol?（IBM Think）: https://www.ibm.com/think/topics/agent2agent-protocol
- Google's Agent2Agent Protocol Explained（Galileo）: https://galileo.ai/blog/google-agent2agent-a2a-protocol-guide
- Announcing the Agent2Agent Protocol（Google Developers Blog）: https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/
- Security Threat Modeling for Emerging AI-Agent Protocols: MCP, A2A, Agora, ANP（arXiv）: https://arxiv.org/pdf/2602.11327
- Beyond Message Passing: A Semantic View of Agent Communication Protocols（arXiv）: https://arxiv.org/pdf/2604.02369
- AG-UI protocol（比較検討した関連トレンド / GitHub）: https://github.com/ag-ui-protocol/ag-ui
- What's next in AI: 7 trends to watch in 2026（Microsoft Source）: https://news.microsoft.com/source/features/ai/whats-next-in-ai-7-trends-to-watch-in-2026/
- AI News Today July 2026（buildfastwithai）: https://www.buildfastwithai.com/blogs/ai-news-today-july-3-2026
- 【AIがまとめる】2026年7月・AIニュース総まとめ（note）: https://note.com/hiro924164/n/nfbefad370691
- AIニュース速報（2026年7月2〜3日, note）: https://note.com/t_kawa_awak/n/ndb90adb8349d

> ※ 調査は JST 2026-07-09 時点、過去24時間前後で話題（バズ）となっていた
> AI/テック系トピックを対象に実施。
