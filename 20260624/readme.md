# 20260624 トレンド調査ドキュメント

**調査日時 (JST):** 2026-06-24
**対象期間:** 過去24時間前後（2026-06 中旬〜下旬）にSNS/テック記事でバズっている IT/AI トレンド技術

---

## 1. 本日採用したトレンド技術

### 🔥 「MCP vs CLI」— エージェント・ハーネスにおけるツール提供チャネルのトークン効率論争

2026年に入って「**エージェントが本格普及した年（the year agents went mainstream）**」と言われるなか、
直近で急速に注目を集めているのが **AIエージェントにツールをどう与えるか（ツール提供チャネル）** という設計論です。

主な論点は次の2つのチャネルの **コンテキスト・トークン消費量の差**：

1. **MCP（Model Context Protocol）チャネル**
   - JSON-RPC 2.0 ベースで、各ツールの **詳細な JSON Schema 定義をコンテキスト（システムプロンプト）に注入** する。
   - 表現力が高くツールの自己記述性に優れる一方、定義とリクエスト/レスポンスのエンベロープが冗長。
2. **CLI チャネル**
   - ツールを「コマンド + 引数」として提示し、簡潔な man-page 程度の説明のみを与える。
   - 出力も生の stdout で受け取るため、注入トークンが圧倒的に小さい。

直近のテック記事・SNSでは次の数値が繰り返し引用され、議論を呼んでいます：

> **CLI は 1 操作あたり平均 ~200 トークン、等価な MCP 操作は 32,000〜82,000 トークン** に達する場合がある。
> （ツール定義のコンテキスト常駐コストとエンベロープの冗長性が主因）

これにより「**MCP をやめて直接 API / CLI に回帰する**」チームが増えている一方、
Firecrawl の MCP 利用は直近1ヶ月で約35%増加、Google Trends でも MCP 検索が2026年前半で再上昇しており、
**“MCP 万能視” から “チャネルをコストで使い分ける” フェーズへの移行**が起きています。

### 関連トレンド（同時に観測されたバズ）

- **エージェント・ハーネス（agent harness）** という用語の定着：単一エージェントのコンテキスト限界を超えるため、
  複数の専門エージェントを並列協調させる「調整インフラ」を指す。
- **TypeScript 製エージェントフレームワーク Mastra** の台頭（npm 週 30万DL超、GitHub 22k★超）。
  Vercel AI SDK を下地に、workflow / memory / observability を1つに統合。
- **Anthropic Claude Agent SDK** が 2026-06-15 から月次 Agent SDK クレジットの課金対象に。
- Gartner はAIエージェント関連ソフト支出を 2026年に約 **2,065億ドル（前年比+139%）** と予測。

---

## 2. なぜ今バズっているのか（背景）

- 2025→2026 で「会話型AI」から「**自律エージェント（agentic AI）**」へのパラダイムシフトが完了しつつあり、
  ツールをエージェントへ大量に接続する実運用が当たり前になった。
- その結果、**コンテキストウィンドウ＝コスト＆レイテンシ＆精度** という現実に直面。
  ツール定義をすべて常駐させる MCP のオーバーヘッドが無視できなくなった。
- 「便利さ（MCP の自己記述性・相互運用性）」と「トークン効率（CLI の簡潔さ）」の
  **トレードオフを定量化して使い分ける** ことが、エージェント設計の中心テーマに浮上した。

---

## 3. 本日の成果物

このトレードオフを **実際に動かして測れる** 形にしたのが本日のアプリ
**`mcp-cli-token-meter`**（TypeScript / Node.js、依存ゼロ）。

- 同一のツール群（search / read-file / list-dir / http-get / sql）を登録し、
- **MCP チャネル** と **CLI チャネル** の両方でエージェント実行シナリオを走らせ、
- それぞれが消費する **コンテキスト・トークン量を会計（accounting）** して比較レポートを出力する。

詳細は `mcp-cli-token-meter/README.md` を参照。

---

## 4. 参照したSNS / 記事 / 情報ソース

- Firecrawl — Top 13 Agentic AI Trends to Watch in 2026: https://www.firecrawl.dev/blog/agentic-ai-trends
- O'Reilly Radar — The AI Agents Stack (2026 Edition): https://www.oreilly.com/radar/the-ai-agents-stack-2026-edition/
- Morph — AI Agent Frameworks (2026 Update): 8 SDKs Compared + Claude Agent SDK: https://www.morphllm.com/ai-agent-framework
- devFlokers — Daily AI Tech Updates: June 2026 Releases: https://www.devflokers.com/blog/ai-tech-news-model-releases-june-2026
- LogRocket — AI dev tool power rankings & comparison [June 2026]: https://blog.logrocket.com/ai-dev-tool-power-rankings/
- Mastra (TypeScript AI Framework): https://mastra.ai/ ／ GitHub: https://github.com/mastra-ai/mastra
- Particula — Mastra vs LangGraph vs Vercel AI SDK: TypeScript Agents in 2026: https://particula.tech/blog/mastra-vs-langgraph-vs-vercel-ai-sdk-typescript-agents
- awesome-ai-agents-2026 (curated list): https://github.com/Zijian-Ni/awesome-ai-agents-2026
- Gartner — Top Strategic Technology Trends for 2026: https://www.gartner.com/en/articles/top-technology-trends-2026
- ByteByteGo — What's Next in AI: Five Trends to Watch in 2026: https://blog.bytebytego.com/p/whats-next-in-ai-five-trends-to-watch

> ※ 数値（CLI ~200 tokens vs MCP 32k–82k tokens、Firecrawl MCP +35%、Gartner $206.5B 等）は
> 上記ソースで言及された記述に基づく。アプリのトークン推定は教育目的の近似であり、特定モデルの厳密なトークナイザではない。
