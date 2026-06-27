# 20260628 トレンド調査レポート — Agentic Plan Caching（エージェント・プラン・キャッシング）

- 調査日 (JST): **2026-06-28**
- 採用トレンド技術: **Agentic Plan Caching (APC) / LLMエージェント向けセマンティック・プランキャッシュ**
- 使用プログラミング言語: **TypeScript**（前日 20260530 の Rust と重複しないよう選定）
- 成果物アプリ: [`agentic-plan-cache/`](./agentic-plan-cache/)

---

## 1. 調査したトレンド技術の概要と要点

### 1-1. 背景にある大きな潮流
2026年のIT/AI業界は「チャットに答えるAI」から「裏側で自律的にタスクを進める **エージェンティックAI（Agentic AI）**」へと
完全に軸足を移しつつある。複数のメディア・調査会社が2026年を「エージェントがメインストリーム化した年」と位置づけている。

エージェントが実用フェーズに入ったことで、新たに深刻化したのが **推論コストとレイテンシ** の問題である。
エージェントは1つのユーザー要求に対して「計画（planning）→ ツール呼び出し → 再計画 → …」と
何度もLLMを呼び出すため、チャットボットに比べてトークン消費・課金・遅延が桁違いに大きい。
2026年のAIコンピュートの約2/3が推論用途になるという予測もあり、
**「いかにLLM呼び出しを減らすか」** が現場の最重要テーマになっている。

### 1-2. Agentic Plan Caching (APC) とは
この課題に対し、2026年に大きく注目されているのが **Agentic Plan Caching (APC)** という手法である
（論文: *Agentic Plan Caching: Test-Time Memory for Fast and Cost-Efficient LLM Agents*, arXiv:2506.14852, NeurIPS 2025 ポスター）。

従来のキャッシュ手法には2つあった:

| 種類 | 仕組み | エージェントでの弱点 |
| :-- | :-- | :-- |
| Context Caching | プロンプト前方一致でKVキャッシュ再利用 | 完全一致が前提で再利用率が低い |
| Semantic Caching | 質問と回答を埋め込みベクトルの類似度で照合し、**最終回答そのもの**を返す | 出力が外部データ・環境に依存するエージェントでは、古い/誤った回答を返してしまう |

APC のアイデアは「**最終回答**をキャッシュするのではなく、**計画テンプレート（plan template）**をキャッシュする」点にある。

**コアな仕組み（本アプリで実装した4ステップ）:**
1. **抽出 (Extract)**: 完了したエージェント実行から、具体値を除いた「構造化プランテンプレート」を抽出する
   （例: 「東京の天気を調べて要約」→「`{city}` の天気を調べて要約」のようにスロット化）。
2. **格納 (Store)**: テンプレートを **キーワード** と軽量な意味ベクトルとともにキャッシュへ保存する。
3. **照合 (Match)**: 新しい要求が来たら、**キーワード抽出 + 意味的類似度**のハイブリッドで類似テンプレートを検索する
   （APC論文の特徴は、純粋な埋め込み照合ではなく **キーワード抽出による照合** を重視する点）。
4. **適応・再利用 (Adapt & Reuse)**: ヒットしたテンプレートのスロットを今回のタスク文脈で埋め、
   **軽量モデル**で微調整して実行可能プランにする。高コストな「ゼロからの計画立案」をスキップできる。

### 1-3. 効果（論文報告値）
複数の実世界エージェントアプリでの評価で、性能を維持したまま
- **コストを平均 50.31% 削減**
- **レイテンシを平均 27.28% 削減**

を達成したと報告されている。

---

## 2. なぜ今バズっているのか（背景・理由）

- **エージェントの本番投入が一気に進んだ**: 2026年はAIエージェントがメインストリーム化し、
  「動くこと」より「**安く・速く動かすこと**」が現場の課題に変わった。
- **推論コストの爆発**: マルチステップのプランニングが課金・遅延を押し上げ、
  FinOps/AIコスト最適化の文脈で「LLM呼び出し削減」が経営課題化している。
- **セマンティックキャッシュの限界露呈**: チャットボット向けに作られた従来のセマンティックキャッシュが
  エージェントでは「正しくない回答を返す」事故を起こすため、**プラン単位のキャッシュ**という新しい設計が求められた。
- **学会・実務の両輪で加速**: NeurIPS 2025 ポスター採択に加え、Bifrost等のゲートウェイや
  GPTCache / Redis Vector Cache などの実務ツールが2026年に出そろい、
  「セマンティックキャッシング」自体がプロダクション必須技術として定着しつつある。

---

## 3. 参照した各種SNS・記事・情報ソース

- Agentic Plan Caching 論文 (arXiv): https://arxiv.org/abs/2506.14852
- Agentic Plan Caching (HTML版): https://arxiv.org/html/2506.14852v2
- OpenReview: Agentic Plan Caching: https://openreview.net/forum?id=n4V3MSqK77
- NeurIPS 2025 Poster: https://neurips.cc/virtual/2025/poster/116166
- Top Semantic Caching Solutions for AI Applications in 2026 (Maxim): https://www.getmaxim.ai/articles/top-semantic-caching-solutions-for-ai-applications-in-2026/
- Semantic Caching: Boost LLM Speed & Reduce Costs (TrueFoundry): https://www.truefoundry.com/blog/semantic-caching
- Semantic Caching for LLM Inference (Spheron): https://www.spheron.network/blog/semantic-cache-llm-inference-gpu-cloud/
- ICLR 2026 Workshop: MemAgents — Memory for LLM-Based Agentic Systems: https://openreview.net/pdf?id=U51WxL382H
- AI dev tool power rankings [June 2026] (LogRocket): https://blog.logrocket.com/ai-dev-tool-power-rankings/
- What's Next in AI: Five Trends to Watch in 2026 (ByteByteGo): https://blog.bytebytego.com/p/whats-next-in-ai-five-trends-to-watch
- 2026年ITトレンド5選（エージェンティックAIほか）三菱電機: https://www.mind.co.jp/column/064.html
- 2026年のAIトレンド10選（SotaTek）: https://www.sotatek.com/jp/blogs/ai-trends-2026/

---

## 4. 成果物アプリ概要

`agentic-plan-cache/` に、APC のコア機構を **TypeScript（依存ライブラリ0・完全オフライン動作）** で実装した。

- プランテンプレートの抽出・スロット化
- キーワード抽出 + 局所ハッシュ埋め込みによるハイブリッド照合
- テンプレート適応（スロット穴埋め）と再利用
- キャッシュのヒット/ミス・ワークフローと、削減できたコスト・レイテンシのメトリクス集計
- 実LLMを差し替え可能な `Planner` インターフェース（既定はオフラインのモックプランナー）

詳細・実行方法はアプリ同梱の [`agentic-plan-cache/README.md`](./agentic-plan-cache/README.md) を参照。
