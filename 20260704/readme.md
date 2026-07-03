# 20260704 日次トレンド調査 — llms.txt と「Agentic Browsing」監査 (TypeScript)

**調査日 (JST): 2026年7月4日**

## 1. 本日のトレンド技術

**`llms.txt`（AIエージェント向けサイトマップ標準）× Google Lighthouse 13.3 の
「Agentic Browsing（エージェンティック・ブラウジング）」監査カテゴリ**

`llms.txt` は、Web サイトのルート（`https://example.com/llms.txt`）に置く
**Markdown 形式の機械可読サイトマップ**で、Claude / Cursor / GitHub Copilot /
Cline / Windsurf / Aider などの AI コーディングエージェントや、Web を巡回する
自律エージェントが「そのサイトで本当に読むべきページ」を、HTML をスクレイピング
せずに把握できるようにする。Answer.AI の Jeremy Howard が提唱した仕様
（[llmstxt.org](https://llmstxt.org)）で、フォーマットは以下の通り極めてシンプル：

```
# タイトル                      ← 必須の H1（唯一の必須要素）
> 1行サマリ（blockquote）        ← 推奨
自由記述の Markdown ブロック…    ← 任意（見出しは使わない）

## セクション                   ← 0個以上の H2「ファイルリスト」セクション
- [名前](URL): 説明             ← リンク項目

## Optional                    ← 特別セクション：文脈が逼迫したら省略してよいリンク群
- [名前](URL): 説明
```

## 2. なぜ今バズっているのか（背景）

2026年7月第1週、この話題が一気にテック・タイムラインの前面に出た直接のきっかけは
**Google Lighthouse 13.3（2026年5月7日リリース）** で、それまで experimental
だった **「Agentic Browsing」監査カテゴリがデフォルト設定に昇格**したことである。
このカテゴリは「サイトが**人間ではなく自律 AI エージェント**にとってどれだけ
使いやすく作られているか」を測るもので、以下の4領域を検査する：

1. **`llms.txt`** — ドメインルートに機械可読サマリが存在するか
2. **WebMCP** — フォームがアノテーションされ、スキーマに整合しているか
3. **アクセシビリティツリー** — 対話要素にプログラム的な名前・ロールがあるか
4. **レイアウト安定性（CLS）** — エージェントが要素位置に依存できるか

ここに、2026年前半を通じて起きていた複数の潮流が重なった：

- **Google 内部でのガイダンス分裂（2026年5月）**: 5月15日に Google Search が
  「AI Overviews / AI Mode に `llms.txt` は不要」と表明した5日後、5月20日には
  Chrome Lighthouse に「Agentic Browsing」監査が追加されたと報じられ、
  「結局 `llms.txt` は要るのか要らないのか」が SEO / 開発者コミュニティで大論争に。
- **コンテキスト・エンジニアリングの主流化**: 「プロンプトエンジニアリングの次は
  コンテキストエンジニアリング」という認識が定着。長い文脈ほど想起精度が落ちる
  **"context rot"** が実証され、**文脈は有限資源として設計する**という考え方が広がった。
  `llms.txt` の `## Optional` セクション（＝省略可能なリンク群）は、まさにこの
  「文脈予算（context budget）」の発想と直結しており、再評価された。
- **エージェント時代の "GEO"（Generative Engine Optimization）**: 従来の SEO に代わり
  「AI エージェント／チャットボットに正しく引用・巡回されるための最適化」が
  実務トピックとして急上昇。`llms.txt` はその中心的な打ち手として語られている。
- **AI コーディングエージェントの一般化**: 2026年に Claude Code が8か月で
  最も使われる AI コーディングツールに成長するなど、「エージェントが Web / コードベースを
  自分で巡回する」前提が当たり前になり、その入口としての `llms.txt` の実用価値が上がった。

要するに、**「AI エージェントが一級市民として Web を巡回する」**という前提が
2026年に確定し、その可視化・検証手段として **Lighthouse が公式に `llms.txt` を
チェックし始めた** ことで、「自サイトはエージェント対応できているか？」を
測る需要が急に生まれた——これが本日のバズの本質である。

## 3. 本日の成果物

上記トレンドを踏まえ、**`llms.txt` を「作る・検証する・監査する」ための
開発者ツールキット `llmstxt-forge`** を **TypeScript（Node.js）** で実装した。
Lighthouse の Agentic Browsing 監査のうち **`llms.txt` パート**を、CLI から、
あるいはライブラリとして手元で再現できる。

### 主な機能

| コマンド | 役割 |
| :-- | :-- |
| `parse` | `llms.txt` を構造化 AST に解析（タイトル・サマリ・セクション・リンク） |
| `lint` | 仕様準拠を検証し、コード付き診断（`LT001`〜`LT014`）を出力 |
| `generate` | JSON スペックから正準形の `llms.txt` を生成（Markdown フォルダ走査にも対応） |
| `audit` | 実サイトの `/llms.txt` を取得し、Agentic-Browsing 風の合否スコアを算出 |

### 設計上のポイント

- **依存ゼロ**（実行時依存なし。ビルドに TypeScript のみ使用）。Node 標準の
  グローバル `fetch` と `node:test` だけで完結。
- 監査スコアは Lighthouse 流に **`合格数 / 適用対象数`** で算出。`not-applicable`
  は分母から除外し、`warn` は **0.5 合格**として扱う（推奨事項は減点しすぎない）。
- `audit()` は `fetchImpl` を差し替え可能にし、**ネットワークなしで単体テスト可能**。
- テスト **27 件すべてパス**（parser / linter / generator / auditor）。

### ディレクトリ構成

```
20260704/
├── readme.md                     ← 本ドキュメント
└── llmstxt-forge/
    ├── package.json / tsconfig.json / README.md / .gitignore
    ├── src/
    │   ├── types.ts              型定義・診断コード
    │   ├── parser.ts            llms.txt → AST パーサ
    │   ├── linter.ts            構造検証（LT001〜LT014）
    │   ├── generator.ts        スペック / Markdown → llms.txt 生成
    │   ├── auditor.ts          Agentic-Browsing 風の取得＆採点
    │   ├── reporter.ts         ANSI カラーのレポート整形
    │   ├── cli.ts              CLI エントリポイント
    │   └── index.ts            ライブラリ公開 API
    ├── test/                    node:test スイート（27 件）
    └── examples/               llms.txt / bad-llms.txt / site.json
```

## 4. 使用言語の選定理由（重複回避）

`/root/CLAUDE.md` の履歴上、直近（**20260530**）の使用言語は **Rust**。
本日はこれと重複しないよう **TypeScript** を選定した
（過去履歴：Python → Go → Rust → **TypeScript**）。`llms.txt` はフロントエンド／
Web／エージェントのエコシステムに属するテーマであり、Node.js の標準 `fetch` と
`node:test` だけで依存ゼロの CLI が組める TypeScript は本題材と特に相性が良い。

## 5. 参照した情報ソース（SNS・記事アプリ・技術メディア）

- Chrome for Developers — Lighthouse Agentic Browsing scoring:
  https://developer.chrome.com/docs/lighthouse/agentic-browsing/scoring
- Search Engine Land — Google adds llms.txt check to Chrome Lighthouse:
  https://searchengineland.com/google-llms-txt-chrome-lighthouse-478246
- Search Engine Journal — Google's llms.txt guidance depends on which product you ask:
  https://www.searchenginejournal.com/googles-llms-txt-guidance-depends-on-which-product-you-ask/575431/
- DebugBear — Google Lighthouse Has A New Agentic Browsing Category:
  https://www.debugbear.com/blog/lighthouse-agentic-browsing
- Anthropic Engineering — Effective context engineering for AI agents:
  https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- LogRocket — Context engineering for IDEs: Agents.md & agent skills:
  https://blog.logrocket.com/context-engineering-for-ides-agents-md-agent-skills/
- llms.txt 仕様（提唱元 / Answer.AI・Jeremy Howard）:
  https://llmstxt.org
- Firecrawl — Top 13 Agentic AI Trends to Watch in 2026:
  https://www.firecrawl.dev/blog/agentic-ai-trends
- Hacker News front（2026-07-02 前後の開発者トレンド）:
  https://news.ycombinator.com/front
- BuildFastWithAI — AI News Today July 1 2026:
  https://www.buildfastwithai.com/blogs/ai-news-today-july-1-2026

> 注: 一部メディアは自動取得（WebFetch）時に 403 を返したため、検索結果の要約と
> 既知の `llms.txt` 仕様知識をもとに内容を確認・記述した。
