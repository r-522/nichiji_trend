# 20260706 日次トレンド調査 — In-Page GUI Agent / DOM Dehydration (TypeScript)

**調査日 (JST): 2026年7月6日**

## 1. 本日のトレンド技術

**In-Page GUI Agent（ページ内 GUI エージェント）× DOM Dehydration（DOM 脱水）**
— スクリーンショットを一切使わず、**ライブ DOM をテキストとして読み**、そのままページ内の
JavaScript として動作して「本物のユーザーと同じように」Web UI を自然言語で操作するエージェント方式。

火付け役は **Alibaba がオープンソース公開した [`alibaba/page-agent`](https://github.com/alibaba/page-agent)**。
2026年7月2日に MarkTechPost が「JavaScript In-Page GUI Agent That Controls Web Interfaces With Natural
Language Through the DOM」として取り上げ、直近数日で GitHub Trending を席巻。MIT ライセンス・TypeScript
ファーストで、7月5日時点でも各テックメディアが解説記事を連発している、**まさに過去24〜72時間のバズ**である。

### 何が新しいのか（従来手法との対比）

| | Playwright / Puppeteer / Selenium / browser-use | **Page Agent 方式** |
| :-- | :-- | :-- |
| 動作場所 | ブラウザの**外**の別プロセスから駆動 | **ページ内**の素の JavaScript として動作 |
| ページ認識 | スクリーンショット or CDP | **DOM をテキスト化して読む** |
| 必要なモデル | マルチモーダル（画像が見える）モデル | **テキストのみ**の LLM で可（GPT / Claude / Qwen / Llama / ローカル Ollama も可） |
| コスト/速度 | 画像トークンが重い | 構造化テキストのみで軽量・安価 |

### コア技術：DOM Dehydration → FlatDomTree

1. **DOM Dehydration（DOM 脱水）**: 指示が来ると DOM を走査し、ボタン・リンク・入力欄など
   **操作可能な要素だけ**を抽出。各要素に **index（整数）＋ role ＋ label** を付与する。
2. **FlatDomTree**: 冗長なマークアップを削ぎ落とした「今大事なものだけ」の**コンパクトな
   HTML ライクのテキストマップ**に変換。モデルはこのテキストを読む（ピクセルではない）。
3. **ReAct ループ（Observe → Think → Act）**:
   - **Observe**: `PageController` が現在のページ状態を FlatDomTree として抽出。
   - **Think**: 状態＋履歴を LLM に渡し、次の1アクションを決定。
   - **Act**: `PageController` が DOM 操作（click / type / scroll など）を実行。
4. **index が契約**: モデルは `click #3` と返すだけでよく、`PageController` が index から
   ライブ要素を一意に解決する。CSS セレクタも座標も不要で、UI が変わっても再 Observe で追従できる。

## 2. バズっている背景・理由

1. **「Agentic AI（自律実行エージェント）」トレンドの本流化**:
   2026年の最大トレンドはエージェント。IBM / Microsoft / MIT Tech Review いずれも
   「計画し・複数ステップを実行し・ツールを協調させる」エージェントを2026年の中心に据えている。
   その最終出口が「**実際に GUI を操作する**」ことであり、Page Agent 方式はその最短実装として刺さった。
2. **マルチモーダル computer-use のコスト問題への現実解**:
   画面を画像で「見る」方式は高コスト・低速。DOM をテキストで読む方式なら**テキスト専用の安いモデル**でも
   精密に動くため、「小さいローカルモデルでも GUI エージェントが作れる」点が開発者の心を掴んだ。
3. **オープンウェイト小型モデルの追い風**:
   同時期に **Z.ai の GLM-5.2**（MIT、744B MoE、1M コンテキスト、コーディングで GPT-5.5 超え）が
   話題化。「安価・高性能なテキストモデル」が出揃ったことで、テキスト DOM を読むエージェント方式の
   経済合理性が一段と高まった。
4. **“ページに住むコパイロット” というプロダクト像の分かりやすさ**:
   外部ドライバではなく **自分の Web アプリに数行で埋め込める** In-Page 型は、SaaS の
   組み込みサポート/オンボーディング・エージェントとして即戦力で、記事・SNS での実演が伸びやすい。
5. **昨日までの履歴との接続**:
   本リポジトリでは 20260527 に MCP（ツール接続層の標準化）、20260530 に並列サブエージェント
   （オーケストレーション）を扱った。本日の In-Page GUI Agent は、その**エージェントが最終的に
   触る「UI 操作レイヤー」**に相当し、一連のエージェント・スタックを補完する。

## 3. 本日の成果物（アプリ）

**外部ランタイム依存ゼロ**の TypeScript 実装 **`flatdom-pageagent`** を開発した。
Page Agent のコア概念（DOM Dehydration / FlatDomTree / Observe→Think→Act ループ）を、
ブラウザや LLM API なしで**完全にオフラインかつ決定論的に動く**形で再現している。
詳細は [`flatdom-pageagent/README.md`](./flatdom-pageagent/README.md) を参照。

- **仮想 DOM (`dom.ts`)**: ブラウザ DOM のプロパティ（`value`/`checked`/`disabled`/`hidden` 等）を
  模した最小実装。これにより dehydration ロジックが実ブラウザ向けとほぼ同一に書ける。
- **DOM Dehydration (`dehydrate.ts`)**: 操作可能要素に index/role/label を付与し、
  `FlatDomTree` と**コンパクトなテキストマップ**（`[0] textbox "Username" (empty)` 形式）を生成。
- **PageController (`controller.ts`)**: `observe()`（脱水）と `act()`（DOM 変更）に責務を分離。
  **毎アクション前に再脱水**するため index は常に最新観測と一致する。
- **Planner (`planner.ts`)**: `Planner` インターフェース＋オフラインの `RuleBasedPlanner`
  （小さな自然言語文法をパースし、観測駆動でゴールを1つずつ充足）＋実運用向け `LLMPlanner`
  アダプタ（プロンプト生成 `buildPrompt` ＋堅牢な JSON 抽出 `parseDecision`）。
- **PageAgent (`agent.ts`)**: ReAct ループ本体。`maxSteps` による暴走ガード付き。同期
  (`RuleBasedPlanner`) と非同期 (`LLMPlanner`) の両プランナを同一ループで扱う。
- **サンプルページ (`samples.ts`)**: login / todo / settings の3種。ボタンに実挙動を配線してあり、
  エージェントの操作結果が `status` に反映され次の観測に現れる。
- **CLI (`cli.ts`)**: `demo` / `pages` / `tree <page>` / `run <page> "<task>"`。
- **テスト**: `node:test` による 15 テスト（脱水・indexing・非表示要素の除外・NL 文法パーサ・
  3サンプルの end-to-end・観測駆動の冪等 fill・エラー処理・maxSteps・LLM 応答の JSON 抽出）が全グリーン。

実行例（login）:
```
[0] textbox "Username" (empty)  →  type "alice"
[1] textbox "Password" (empty)  →  type "wonderland"
[2] checkbox "Remember me"      →  check
[3] button "Sign in"            →  click  →  status: signed in as alice (remembered)
```

### 使用言語の選定について

直近の使用言語は **Rust (20260530)**、その前が **Go (20260528)** / **Python (20260527)**。
重複禁止ルールに従い、本日はいずれとも異なる **TypeScript** を採用した。
`alibaba/page-agent` 本家が **TypeScript ファースト**であり、In-Page GUI Agent は
そもそも**ブラウザ上の JavaScript として動く**技術であるため、トレンドを最も忠実に再現できる
言語選択でもある（`@types/node` と `typescript` の dev 依存のみ、**実行時依存ゼロ**）。

## 4. 参照した情報ソース（SNS / 技術記事 / メディア）

- [Meet Alibaba's Page Agent: A JavaScript In-Page GUI Agent That Controls Web Interfaces With Natural Language Through the DOM (MarkTechPost, 2026-07-02)](https://www.marktechpost.com/2026/07/02/meet-alibabas-page-agent-a-javascript-in-page-gui-agent-that-controls-web-interfaces-with-natural-language-through-the-dom/)
- [alibaba/page-agent — JavaScript in-page GUI agent (GitHub)](https://github.com/alibaba/page-agent)
- [PageAgent — The GUI Agent Living in Your Webpage (公式ドキュメント)](https://alibaba.github.io/page-agent/)
- [Alibaba PageAgent: The In-Page JavaScript GUI Agent That Controls Any Web App With Natural Language (CoddyKit Blog)](https://www.coddykit.com/pages/blog-detail?id=512894&slug=alibaba-pageagent-the-in-page-javascript-gui-agent-that-controls-any-web-app-wit)
- [Alibaba's Page-Agent: The AI Copilot That Lives Inside Your Web App (Medium — Vikas Sah)](https://engineeratheart.medium.com/alibabas-page-agent-the-ai-copilot-that-lives-inside-your-web-app-9f680c9c7216)
- [What is PageAgent (DeepWiki — alibaba/page-agent)](https://deepwiki.com/alibaba/page-agent/1.1-what-is-pageagent)
- [How to Build an AI Support Agent with Alibaba Page Agent (Webfuse)](https://www.webfuse.com/blog/how-to-build-an-ai-support-agent-with-alibaba-page-agent)
- [GitHub Trending Today (2026) — Live Trending Repos (OrangeBot.AI)](https://orangebot.ai/github-trending-today)
- [Z.ai's open-weights GLM-5.2 beats GPT-5.5 on multiple long-horizon coding benchmarks for 1/6th the cost (VentureBeat)](https://venturebeat.com/technology/z-ais-open-weights-glm-5-2-beats-gpt-5-5-on-multiple-long-horizon-coding-benchmarks-for-1-6th-the-cost)
- [Z.ai GLM-5.2 Brings Open-Weight Pressure to Anthropic Mythos Territory (TechMyMoney, 2026-07-05)](https://techmymoney.com/2026/07/05/zai-glm-52-open-weight-ai-security-coding/)
- [The trends that will shape AI and tech in 2026 (IBM)](https://www.ibm.com/think/news/ai-tech-trends-predictions-2026)
- [2026 — 10 Things That Matter in AI Right Now (MIT Technology Review)](https://www.technologyreview.com/2026/04/21/1135643/10-ai-artificial-intelligence-trends-technologies-research-2026/)
- [What's next in AI: 7 trends to watch in 2026 (Microsoft Source)](https://news.microsoft.com/source/features/ai/whats-next-in-ai-7-trends-to-watch-in-2026/)
- [Best Trending GitHub Repositories for AI Developers to Star in 2026 (Firecrawl)](https://www.firecrawl.dev/blog/best-github-repos)
