# 20260710 日次トレンド調査 — AIエージェント・メモリ / コンテキストエンジニアリング (TypeScript)

**調査日 (JST): 2026年7月10日**

## 1. 本日のトレンド技術

**AIエージェント・メモリ (Agent Memory) × コンテキストエンジニアリング (Context Engineering)**

「プロンプトエンジニアリング」から **「コンテキストエンジニアリング」** への主役交代が2026年を通じて
決定的になり、その中核インフラとして **AIエージェント・メモリ** が
「本番運用のエンジニアリング分野 (production engineering discipline)」として確立した。

エージェントに *都度* 全知識を渡すのではなく、**階層化されたメモリストア**から
**ハイブリッド検索**で「今この瞬間に本当に必要な数件」だけを選び出し、
限られたコンテキストウィンドウに詰める——これが2026年の設計思想である。

### 要点

- **コンテキストは「量」より「質」**: モデルは 1M トークン超を受け付けるが、
  *関連する*コンテキストが約 50K トークンを超えると回答品質が劣化する
  （"lost in the middle" 問題）。ゆえにメモリエンジンの仕事は「全部覚える」ことではなく
  「**正しい数件を渡す**」こと。
- **階層メモリ (Hierarchical / Tiered Memory)**: `working`（作業記憶）→ `episodic`（エピソード記憶）→
  `semantic`（意味記憶）のように、揮発性の高い層から永続的な層へと記憶を段階管理する。
- **ハイブリッド検索 (Hybrid Retrieval)**: ベクトル検索（意味的類似）と全文/BM25検索（`TICKET-4821`
  のようなIDや型名の完全一致）を組み合わせ、両者の弱点を補完する。
- **記憶の統合サイクル ("dreaming" / consolidation)**: 睡眠時の記憶固定化に着想を得た
  非同期サイクルで、よく使われた記憶を長期層へ昇格し、使われない記憶を減衰・忘却させる。
  記憶が単に *蓄積* されるのではなく *成長* する。

## 2. バズっている背景・理由（直近24〜72時間の動き）

過去24時間前後で、この分野の主要プレイヤーから立て続けにリリース・レポートが出たことが火種となった：

- **Oracle AI Agent Memory アップデート（2026年7月7日）**: エンタープライズAIエージェント向けに
  **ハイブリッド検索**（ベクトル埋め込み + Oracle Text 全文検索）、カスタム抽出、コンテキストカード、
  ライフサイクル制御を追加。低レイテンシのメモリワークフローと、
  「何を保存・取得・更新し、コンテキストに再注入するか」の制御を強化。
- **Huawei openJiuwen "AutoGenetic Memory"（2026年7月1日公開）**: 「自己進化するメモリエンジン」を掲げ、
  **4層の階層ストア**、**睡眠段階に着想を得た非同期統合サイクル**、
  関係性を扱う**ナレッジグラフ**、マルチエージェント向けの**スウォームメモリ層**を特徴とする
  （※中国の国家情報法に関するデータリスク指摘もあり、採用は慎重に）。
- **"State of AI Agent Memory 2026"（mem0.ai）ベンチマークレポート**: エージェントメモリが
  21フレームワーク・20ベクトルストア・3つのホスティングモデル（マネージドクラウド／セルフホスト／
  ローカルMCP）へと拡大したことを提示し、分野の成熟を裏付け。
- **コンテキストエンジニアリング論の定着**: Tobi Lütke（Shopify CEO）が提唱し
  Andrej Karpathy が広めた「context engineering」という語が、2026年には
  「エージェント開発の中心スキル」として一般化。「プロンプト」ではなく
  「コンテキストウィンドウに入る全て（指示・データ・履歴・ツール・記憶）の設計」が問われるように。

## 3. 使用言語の選定

- 前日（直近エントリ 20260530）の使用言語は **Rust**。ルールにより **Rust を回避**。
- 本日は **TypeScript** を選定。理由：
  - エージェント／LLMツーリング（LangChain.js, MCP, n8n 等）は TypeScript/Node エコシステムが厚く、
    メモリエンジンの実装先として実際的。
  - 過去履歴（Python / Go / Rust）とも重複せず、言語の多様性が保たれる。
  - Node.js 標準の型ストリップ・テストランナー（`node:test`）だけで、
    ランタイム依存ゼロの検証可能な成果物を作れる。

## 4. 成果物

`./agentic-memory-engine/` — TypeScript 製のオフライン・エージェントメモリエンジン。
本トレンドの中核要素（階層ストア・ハイブリッド検索・統合サイクル・コンテキスト予算管理）を
外部サービス／外部依存なしで実装し、`node:test` による9件のテストと
エンドツーエンドのデモで動作を実証している。

- 階層メモリ: `working → episodic → semantic`
- ハイブリッド検索: **BM25**（字句一致） + **ローカルベクトル埋め込み**（意味類似）を
  **Reciprocal Rank Fusion (RRF)** で融合
- コンテキスト予算管理: トークン予算内に収まるよう上位から貪欲に選択し、注入用コンテキストを組み立て
- 統合（"dreaming"）サイクル: 昇格 / 重要度減衰 / 忘却

ビルドと実行:

```bash
cd agentic-memory-engine
npm install && npm run build
npm test        # 9 tests, all green
npm run demo    # エンドツーエンドの実演
```

## 5. 参照ソース（各種SNS・記事アプリ・技術ブログ）

- LogRocket — *AI dev tool power rankings & comparison [July 2026]*
  https://blog.logrocket.com/ai-dev-tool-power-rankings/
- mem0.ai — *State of AI Agent Memory 2026 (Benchmark Report)*
  https://mem0.ai/blog/state-of-ai-agent-memory-2026
- mem0.ai — *Context Engineering AI: How To Build Smarter LLM Agents In 2026*
  https://mem0.ai/blog/context-engineering-ai-agents-guide
- Oracle Developers Blog — *What's New in Oracle AI Agent Memory: Custom Extraction, Hybrid Search, and More Control*
  https://blogs.oracle.com/developers/whats-new-in-oracle-ai-agent-memory-custom-extraction-hybrid-search-and-more-control
- Oracle — *AI Agent Memory (product page)*
  https://www.oracle.com/database/ai-agent-memory/
- TechTimes — *AI Agent Memory Learns Across Sessions: Huawei Framework Ships With China Data Risk*（Huawei openJiuwen AutoGenetic Memory, 2026-07-02 報）
  https://www.techtimes.com/articles/319523/20260702/ai-agent-memory-learns-across-sessions-huawei-framework-ships-china-data-risk.htm
- MachineLearningMastery — *Context vs. Memory Engineering in Agentic AI Systems*
  https://machinelearningmastery.com/context-vs-memory-engineering-in-agentic-ai-systems/
- MachineLearningMastery — *The 6 Best AI Agent Memory Frameworks You Should Try in 2026*
  https://machinelearningmastery.com/the-6-best-ai-agent-memory-frameworks-you-should-try-in-2026/
- ivern.ai — *AI Agent Context Engineering: Complete Guide to Context Window Optimization (2026)*
  https://ivern.ai/blog/ai-agent-context-engineering-complete-guide-2026

> ※ 調査は 2026-07-10 (JST) 時点。トレンドの中心は「エージェントに正しいコンテキストを与える」ための
> メモリ基盤であり、直近24〜72時間では Oracle / Huawei / mem0 の相次ぐリリースがそれを加速させている。
