# 20260622 トレンド調査 — Agentic RAG / Context Engineering

> 日付 (JST): **2026-06-22**
> 採用トレンド技術: **Agentic RAG（エージェント型RAG）と Context Engineering（コンテキストエンジニアリング）**
> 使用言語: **TypeScript**（前日 20260530 の Rust と重複しないよう選定）
> 成果物アプリ: [`context-forge`](./context-forge/)

---

## 1. トレンド技術の概要と要点

過去24時間のテック系SNS・記事アプリで継続的にバズっているのが、**「Agentic RAG が
2026年のベースラインになった」「RAG の最適化は “部品のハック” から “システム全体の
設計（＝Context Engineering）” へ移行した」** という潮流である。

### Agentic RAG（エージェント型 RAG）
従来の素朴な RAG（*retrieve → generate* の一発検索）に対し、エージェント型 RAG は次を行う:

- **Plan（計画）**: 複雑な質問をサブクエリへ分解する
- **Iterative Retrieve（反復検索）**: サブクエリごとに証拠を集める
- **Critique（自己批評）**: 取得結果が質問を十分カバーしたかを評価する
- **Refine（精緻化）**: 不足（gap）が残れば検索条件を作り直して再検索する

この「カバレッジが満たされるまで検索を続ける」ループにより、**ハルシネーションを抑制**できる。

### Context Engineering（コンテキストエンジニアリング）
モデルのコンテキストウィンドウへ「正しい情報だけ」を、指示・知識・メモリ・ツール定義・
過去出力として**構造化して詰める**規律。重要ポイント:

- コンテキストウィンドウを**有限のトークン予算**として扱う（knapsack 的に最適化）
- 詰め込みすぎは **context rot（精度劣化）** とコスト増を招くため、低価値チャンクは捨てる
- 議論の焦点が「リランカーのチューニング」等の部品最適化から、**エンドツーエンドの
  システム設計**へ移った

### Hybrid Retrieval（ハイブリッド検索）
- **Dense（ベクトル）検索** … 意味的類似性を捉える
- **Sparse（BM25 など語彙）検索** … 固有名詞・略語・コード記号など厳密一致を捉える
- 2026年はハイブリッド検索の採用意向が約3倍に増加し、単体ベクトルDBはシェアを落とした
- 2つのランキングはスケールを揃えずに統合できる **RRF（Reciprocal Rank Fusion）** が定番化

### 関連トレンド: SLM × エッジ
「2026年は SLM（小規模言語モデル）の年」とも言われ、**オンデバイス／エッジ推論**が台頭。
本アプリの埋め込み生成部は、将来この **オンデバイス SLM 埋め込み**へ差し替え可能な設計とした。

---

## 2. バズっている背景・理由

1. **エージェント本格普及の年**: 2026年は AI が「ツール」から「同僚（自律エージェント）」へ
   移行する年とされ、エージェントが自律的に検索・推論・実行するワークフローが主役化。
   その中核データ供給機構として Agentic RAG が再注目された。
2. **長コンテキスト＝万能ではない**という認識の浸透: コンテキストを単に長くすると
   *context rot* で精度が落ちコストも増えるため、「何を入れ／何を捨てるか」を設計する
   Context Engineering が新たな職能・調達対象に。Q1 2026 では検索最適化への投資が
   評価（eval）への投資を初めて上回った。
3. **ハイブリッド検索の主流化**: 「単体ベクトルDBで十分」という前提が崩れ、BM25 +
   ベクトル + RRF の組み合わせが実務デフォルトに。
4. **エッジ／SLM ブーム**との合流: プライバシー・低遅延・コスト要求から、検索・埋め込みを
   オンデバイス化する動きが Agentic RAG の文脈で語られている。

---

## 3. 参照した各種SNS・記事アプリのURL

- StartupHub.ai — *Agentic RAG is the New Baseline: Context Engineering Shifts from Component Hacks to Full System Design*
  https://www.startuphub.ai/ai-news/ai-video/2026/agentic-rag-is-the-new-baseline-context-engineering-shifts-from-component-hacks-to-full-system-design/
- VentureBeat — *Context architecture is replacing RAG as agentic AI pushes enterprise retrieval to its limits*
  https://venturebeat.com/data/context-architecture-is-replacing-rag-as-agentic-ai-pushes-enterprise-retrieval-to-its-limits
- VentureBeat — *The RAG era is ending for agentic AI — a new compilation-stage knowledge layer is what comes next*
  https://venturebeat.com/data/the-rag-era-is-ending-for-agentic-ai-a-new-compilation-stage-knowledge-layer-is-what-comes-next
- Data Nucleus — *Agentic RAG in 2026: The UK/EU enterprise guide to grounded GenAI*
  https://datanucleus.dev/rag-and-agentic-ai/agentic-rag-enterprise-guide-2026
- Medium (Vinod Rane) — *Next-Generation Agentic RAG with LangGraph (2026 Edition)*
  https://medium.com/@vinodkrane/next-generation-agentic-rag-with-langgraph-2026-edition-d1c4c068d2b8
- Squirro — *RAG in 2026: Bridging Knowledge and Generative AI*
  https://squirro.com/squirro-blog/state-of-rag-genai
- Techment — *10 RAG Architectures in 2026: Enterprise Use Cases & Strategy*
  https://www.techment.com/blogs/rag-architectures-enterprise-use-cases-2026/
- LogRocket Blog — *AI dev tool power rankings & comparison [June 2026]*
  https://blog.logrocket.com/ai-dev-tool-power-rankings/
- BentoML — *The Best Open-Source Small Language Models (SLMs) in 2026*
  https://www.bentoml.com/blog/the-best-open-source-small-language-models
- Zylos Research — *Small Language Models and Edge AI: The 2026 Shift to Local Intelligence*
  https://zylos.ai/research/2026-02-07-small-language-models-edge-ai
- IBM Think — *The trends that will shape AI and tech in 2026*
  https://www.ibm.com/think/news/ai-tech-trends-predictions-2026

---

## 4. 言語選定の根拠（重複回避）

| 過去日付 | 使用言語 |
| :--- | :--- |
| 20260527 | Python |
| 20260528 | Go |
| 20260530 | Rust ← 直近（前日相当） |
| **20260622** | **TypeScript ← 本日（Rust と重複せず）** |

直近エントリ（20260530）の **Rust** を避け、Agentic RAG / Context Engineering の
パイプラインを依存ゼロで表現するのに適した **TypeScript** を選定した。
