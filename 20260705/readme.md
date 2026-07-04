# 20260705 トレンド調査レポート — GEO (Generative Engine Optimization) と `llms.txt`

- **調査日時 (JST)**: 2026-07-05
- **対象期間**: 過去24時間前後にSNS・テック記事アプリでバズっているIT/AI技術要素
- **本日の採用技術**: **Generative Engine Optimization (GEO) / `llms.txt` 標準**
- **使用プログラミング言語**: **TypeScript (Node.js)**
  - 前日（直近エントリ 20260530）の使用言語は **Rust**。本日はRustおよびPython/Goとも重複しないTypeScriptを選定。

---

## 1. 調査したトレンド技術の概要と要点

### GEO（生成エンジン最適化）とは
**GEO (Generative Engine Optimization)** は、ChatGPT Search・Perplexity・Gemini・Google AI Overviews といった
**AI回答エンジンに自社コンテンツを「引用（cite）」させる**ためにコンテンツを構造化・最適化する実践。
検索結果の青いリンクをクリックさせる従来のSEOに対し、GEOは「AIが生成する回答の中に、出典として登場すること」を目的とする。
2026年に入り「AIO（AI検索最適化）」というキーワードのプレスリリース件数が前年同期比 **6.94倍** に急伸するなど、
マーケティング・開発の双方で最重要トピックの一つになっている。

### `llms.txt` 標準
`llms.txt` は、サイトルート（`/llms.txt`）に置く **プレーンテキスト/Markdown ファイル**で、
LLMに対して「そのサイトの重要コンテンツへの、AIフレンドリーな目次」を提供する提案仕様（llmstxt.org）。

**仕様のフォーマット要点:**
1. 先頭に **H1（`# プロジェクト名`）** — 唯一の必須要素。
2. その直後に **blockquote（`> 要約`）** による短い概要（推奨）。
3. 任意の説明パラグラフ。
4. 0個以上の **H2 セクション**。各セクションは `- [name](url): 補足` 形式の**リンクリスト**。
5. 拡張版 **`/llms-full.txt`** は、各ページの本文を1ファイルに**インライン展開**し、LLMが1リクエストで全体を取得できるようにする。

### GEO の「引用されやすさ」を左右する研究知見（2026年）
Princeton の GEO 研究および各種2026年調査で、以下の施策がAI引用率を有意に押し上げると報告されている。
これらを本日のアプリのスコアリング・エンジンに直接反映した。

| 施策 | 効果（AI引用率の上昇） |
| :--- | :--- |
| 直接引用（Quotations） | 約 **+41%**（単一施策で最大） |
| 統計・具体的な数値（Statistics） | 約 **+32%** |
| インライン出典・外部リンク（Inline citations） | 約 **+30%** |
| 定義先出し / 結論ファースト（Definition-first） | 約 **2.1×** |
| 構造化（見出し・箇条書き・FAQ） | 約 **+17.3%**（6エンジン横断） |
| 鮮度・明示的な更新日 | 約 **4.3×**（引用の約85%は2年以内の新しさ） |
| 構造化データ（JSON-LD / schema、HTML） | LLM可視性 約 **+67%** |

---

## 2. バズっている背景・理由

- **AI回答エンジンがWebの新しい入口に**: ユーザーがGoogleの10本の青リンクではなく、AIが生成する要約回答を起点に情報接触するようになり、
  「AIに引用される／されない」がトラフィックとブランド露出を直接左右するようになった。
- **エージェント時代の到来**: 2026年は「エージェントがメインストリームになった年」と言われ、AIエージェント/RAGがサイトを機械的に読む。
  `llms.txt` は、乱雑なHTMLではなくクリーンなMarkdown索引をエージェントへ提供する“機械可読の入口”として注目された。
- **「AIO」プレスリリースの急伸**: 国内テックメディアの集計でAI検索最適化関連の発信が前年同期比6.94倍に増加し、企業の関心の高まりを裏付けた。
- **効果の定量化が進んだ**: Princeton等の査読研究で「統計 +32%」「引用 +41%」など施策別の効果が数値化され、
  “なんとなくのSEO”から“計測できるGEO”へと移行。開発者・ライターが具体的に手を動かせる段階に入った。
- **賛否両論が議論を加速**: Googleが公式に「`llms.txt` は必須ではない」と表明した一方、Perplexity/ChatGPT Search での被引用には有効との実務報告が続き、
  是非を巡る議論そのものがSNSでバズを生んだ。

---

## 3. 本日開発したアプリケーション

**`geo-forge`** — `llms.txt` 仕様と GEO スコアリングのための **依存ゼロ（zero-dependency）TypeScript CLI**。

3つのサブコマンドを提供する:

- **`generate`**: コンテンツディレクトリ（`.md`/`.mdx`/`.html`）を走査し、仕様準拠の `llms.txt`（および `--full` で `llms-full.txt`）を生成。
- **`validate`**: 既存の `llms.txt` を仕様（必須H1・推奨blockquote・H2リンクリスト）に照らして検証し、エラー/警告を報告。
- **`score`**: 任意のページを上記の研究知見（統計/引用/定義先出し/鮮度/構造/JSON-LD等）で採点し、0–100スコア・グレード・改善提案を出力。

実装の詳細・使い方は [`geo-forge/README.md`](./geo-forge/README.md) を参照。ビルド後、`npm test` の全7ケースが通過することを確認済み。

---

## 4. 参照した各種SNS・記事アプリのURL

### GEO / AI検索最適化
- Search Engine Land — Mastering generative engine optimization in 2026: <https://searchengineland.com/mastering-generative-engine-optimization-in-2026-full-guide-469142>
- Machine Relations Research — How Content Structure Affects AI Citation Rates (GEO-SFE, 2026): <https://machinerelations.ai/research/content-structure-ai-citation-rates-2026>
- Averi AI — The Definitive Guide to GEO: Get Cited by AI in 2026: <https://www.averi.ai/learn/the-definitive-guide-to-geo-get-cited-by-ai-in-2026>
- Arfadia — AI Search & GEO Statistics 2026 (Sourced): <https://blog.arfadia.com/ai-search-geo-statistics-2026-sourced-updated/>
- ITmedia キーマンズネット — プレスリリースから見る2026年前半のAIトレンド（「AIO」6.94倍）: <https://kn.itmedia.co.jp/kn/articles/2606/29/news042.html>

### llms.txt 仕様
- llms-txt 公式（The /llms.txt file）: <https://llmstxt.org/>
- Towards Data Science — LLMs.txt Explained: <https://towardsdatascience.com/llms-txt-414d5121bcb3/>
- DEV Community — What is llms.txt? How it works and examples: <https://dev.to/tiffany-mintlify/what-is-llmstxt-how-it-works-and-examples-p0p>
- ContextlyAI — The Complete Guide to llms.txt: <https://contextlyai.com/blog/complete-guide-to-llms-txt>

### AI開発トレンド全般（2026）
- ByteByteGo — What's Next in AI: Five Trends to Watch in 2026: <https://blog.bytebytego.com/p/whats-next-in-ai-five-trends-to-watch>
- IBM Think — The trends that will shape AI and tech in 2026: <https://www.ibm.com/think/news/ai-tech-trends-predictions-2026>
- awesome-ai-agents-2026 (GitHub): <https://github.com/Zijian-Ni/awesome-ai-agents-2026>

> 注記: 上記の効果パーセンテージ（+41%/+32% など）は各記事が引用する2026年時点の研究・調査に基づく報告値であり、
> エンジンやクエリにより変動しうる。`geo-forge` のスコアはランキングの保証ではなく、これらの知見を実行可能なチェックリスト化した「執筆支援」である。
