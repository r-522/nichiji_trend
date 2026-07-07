# トレンド調査レポート — 2026-07-08 (JST)

## 本日のテーマ：AIエージェントの「メモリ層 (Agent Memory)」とハイブリッド検索

### 1. 概要

2026年、LLMエージェント開発における最大の技術的関心事のひとつが **「エージェントメモリ (Agent Memory)」** である。
「モデルをどう選ぶか」から「学習済みモデルをどう賢く使うか」へ技術的焦点が移り、
その中核として **セッション・デバイス・タスクをまたいで一貫して記憶し続ける仕組み** が第一級のアーキテクチャ要素になった。

過去24時間〜数週間のSNS・技術記事・GitHubトレンドで特に繰り返し言及されている要素は次の3点である。

1. **ハイブリッド検索 (Hybrid Retrieval)**
   - ベクトル（意味）検索・**BM25**（キーワード）検索・エンティティ/スカラー一致を組み合わせ、
     **Reciprocal Rank Fusion (RRF, k=60 が定番)** でランキングを融合する。
   - 「意味は近いが単語が違う」ケースはベクトルが、「識別子・エラーコード・固有名詞」はBM25が、
     「そのクエリが本当に指している対象」はエンティティ一致が拾う、という相補構成。

2. **時間的無効化 (Temporal Invalidation)**
   - 古くなった事実を物理削除せず「無効 (stale)」としてマークし、検索対象から外す。
     履歴は監査ログとして残す（Zep の temporal invalidation など）。

3. **因果的な競合解決 (Causal Conflict Resolution)**
   - 複数エージェント/レプリカが同じ記憶を同時更新した際、**ベクトルクロック (Vector Clock)** で
     因果関係を判定し、**Last-Write-Wins** で決定的に収束させる（MemSync 系）。

### 2. なぜ今バズっているのか（背景）

- **エージェント・フレームワークの集中リリース**：2026年Q2（4〜7月）はエージェント基盤の出荷が
  過去最多の四半期となり、Microsoft Agent Framework 1.0（Semantic Kernel + AutoGen の統合後継、
  ネイティブ MCP / A2A 対応）、Anthropic Claude Agent SDK の階層型サブエージェント、
  CrewAI 1.14.x のプラガブルなメモリ/ナレッジ/RAG バックエンドなどが相次いで登場した。
- **メモリ専用OSS/ベンチの台頭**：`MemOS`（クロスタスクのスキル再利用、35.24% のトークン削減を主張）、
  Milvus チームの `MemSearch`（Claude Code 用プラグイン同梱の BM25 + ベクトルのハイブリッドメモリ）、
  `EverOS`（Markdown ファースト、BM25 + ベクトル + スカラーフィルタ、事例を再利用可能スキルに蒸留）、
  `vstash`（SQLite + hybrid、`palinode` / `agentmem` など類似プロジェクト群）が続々公開。
  「メモリは独自のベンチマーク・研究文献・エコシステムを持つ第一級要素になった」という論調。
- **プロトコル標準化の動き**：MCP `2026-07-28` 仕様 RC がトランスポート層をステートレス化する方向で改訂中。
  メモリ層をエージェント横断で共有・同期する需要が高まっている。
- **ローカルファースト志向**：高価な API 依存から、オフラインでも動くローカル/ハイブリッド構成への回帰。
  「memory as a first-class architectural component」という言い回しが各所で使われている。

### 3. 本日の成果物

上記トレンドを **1つの自己完結したリファレンス実装** に落とし込んだ、
依存パッケージゼロ・オフライン動作のエージェントメモリエンジンを開発した。

- **アプリ名**: `agent-memory-engine`
- **使用言語**: **TypeScript**（Node.js v22 のネイティブ型ストリッピングで直接実行）
  - ※ 前日（2026-05-30）の使用言語は **Rust**。本日は重複回避のため Rust 以外＝ TypeScript を選定。
    過去に使用済みの Python / Go とも重複しない。
- **実装したトレンド技術要素**:
  - ハイブリッド検索：`embed.ts`（決定論的ローカル埋め込み + cosine）/ `bm25.ts`（Okapi BM25）/
    `entity.ts`（エンティティ抽出 + Jaccard）を `fusion.ts`（RRF）で融合
  - 時間的無効化：`store.ts` の `invalidate()` と append-only な `history`
  - ベクトルクロックによる競合解決：`vectorclock.ts`（increment / merge / compare）＋
    `store.ts` の Last-Write-Wins（origin time 順・author id で決定的にタイブレーク）
- **動作確認**:
  - `npm run demo` … 3機能の一連のウォークスルー（実行確認済み）
  - `npm test` … `node:test` による 11 ケース（**全 11 件 pass** を確認済み）

ディレクトリ構成の詳細と使い方は [`agent-memory-engine/README.md`](./agent-memory-engine/README.md) を参照。

### 4. 参照した情報ソース（SNS・記事・リポジトリ）

- 7 Open-Source AI Projects Developers Need [June 2026] — https://www.kunalganglani.com/blog/open-source-ai-projects-developers-2026
- OSSInsight: Trending AI Repositories on GitHub (Real-Time Rankings 2026) — https://ossinsight.io/trending/ai
- AI Agent Memory 2026: Progress Benchmark Report (mem0) — https://mem0.ai/blog/state-of-ai-agent-memory-2026
- The 6 Best AI Agent Memory Frameworks You Should Try in 2026 (MachineLearningMastery) — https://machinelearningmastery.com/the-6-best-ai-agent-memory-frameworks-you-should-try-in-2026/
- The 10 Best AI Memory Layers for Agents in 2026 (DEV) — https://dev.to/jonathanfarrow/the-10-best-ai-memory-layers-for-agents-in-2026-448e
- Meet EverOS: Markdown-First Agent Memory Runtime with Hybrid BM25 + Vector Retrieval (MarkTechPost) — https://www.marktechpost.com/2026/06/29/meet-everos-an-open-source-markdown-first-agent-memory-runtime-with-hybrid-bm25-vector-retrieval-and-self-evolving-skills/
- MemTensor/MemOS: Self-evolving memory OS for LLM & AI Agents (GitHub) — https://github.com/MemTensor/MemOS
- What Is MemSearch? The Hybrid AI Memory Library for Claude Code Agents (MindStudio) — https://www.mindstudio.ai/blog/what-is-memsearch-hybrid-ai-memory-library-claude-code
- vstash: Local-First Hybrid Retrieval with Adaptive Fusion for LLM Agents (arXiv) — https://arxiv.org/pdf/2604.15484
- Best AI Agent Memory Systems in 2026: 8 Frameworks Compared (Vectorize) — https://vectorize.io/articles/best-ai-agent-memory-systems
- 【2026年版】エンジニアが押さえるべき技術トレンド10選 (Qiita) — https://qiita.com/kotaro_ai_lab/items/a5c954b8c9955fe1e113
- 開発者が選ぶ、2026年注目のAI技術4選 (TECH+) — https://news.mynavi.jp/techplus/article/20251230-3877710/

> 注: 記事内の統計値・バージョン番号等は各ソースの主張に基づく。技術要素の選定と実装方針の根拠として引用した。
