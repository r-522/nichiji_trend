# 20260620 日次トレンド調査 — コンテキストエンジニアリング / Progressive Disclosure (TypeScript)

**調査日 (JST): 2026年6月20日**

## 1. 本日のトレンド技術

**コンテキストエンジニアリング (Context Engineering) における
「Progressive Disclosure（段階的開示）」パターン** — AI エージェントに
ナレッジ全体をプロンプトへ丸ごと投入するのではなく、

1. **常駐メタデータ（Level 0）**: 各スキルの `name: description` の1行だけを常に保持し、
2. **本体（Level 1）**: クエリに**マッチしたスキルだけ**その詳細手順を開示し、
3. **リソース（Level 2）**: そのスキルが参照する重いファイル（スクリプト・表など）を**要求された時だけ**取得する、

という三段階でコンテキストを「必要な分だけ」渡す設計パターンが、
2026年6月のテック・タイムラインで急速に標準語彙化している。

直近24〜72時間で繰り返し言及されている関連トピック：

- **`AGENTS.md` 標準の定着**: 「あらゆるエンジニア・あらゆるエージェント・あらゆる PR で
  コンテキストを共有する」ための**プロジェクト常駐コンテキスト・ファイル**として `AGENTS.md` が
  事実上の標準に。短く保つこと（常時課金されるため）が 2026 のプレイブックとして語られている。
- **「MCP + Skills」の組み合わせ**: 「**MCP だけでは不十分**」という知見が広まり、
  *スキルで MCP ツールを“いつ・どう使うか”ステアリングしないと、エージェントは
  ツールを無視して古い学習データに頼ってしまう* という実測が共有された。
  解決策として **Progressive Disclosure**（「複製するな、必要な断片だけ fetch せよ」）が推奨されている。
- **MCP エコシステムの急成長**: Bloomberry による 1,400 MCP サーバ分析で、
  2025年8月→2026年2月の半年で **+232%** の増加。Zuplo の "State of MCP" レポートでも
  MCP の最大価値は「**AI により良いコンテキストを供給すること**」と報告された。
- **"prompt engineering" → "context engineering" への語彙シフト**: エージェント構築の中核分野が
  「プロンプト工学」から「コンテキスト工学」へ移ったという論調が、6月の Hacker News /
  各種テックブログで支配的になっている。HN のトレンドも「派手なデモより、信頼・セキュリティ・
  制御されたワークフロー」へ資金が動いていると指摘。

### 要点

- **Progressive Disclosure の本質**:
  - コンテキストウィンドウは有限かつ**毎ターン課金**される希少資源であり、
    「全部入れる」naïve 戦略はトークン浪費 + ノイズによる精度低下を招く。
  - メタデータ（軽量・常駐）→ 本体（条件付き）→ リソース（オンデマンド）の
    三段で、**実際に必要なスキルにだけ**詳細を開示する。
- **`AGENTS.md` + Agent Skills**:
  - `AGENTS.md` = プロジェクト全体の always-on コンテキスト（短く）。
  - 各 `skills/<id>/SKILL.md` = frontmatter（`name`/`description`/`keywords`/`resources`）+ 本体。
  - `keywords`（トリガー）が**ルーターにスキルを発火させる鍵**であり、
    description/keywords が欠けると「ルーターから不可視」になりエージェントが古い知識に退行する。
- **ローカルファースト / ゼロ依存志向**: MCP サーバ／スキル群を**外部 API なし・サーバなし**で
  扱えるツールが GitHub Trending で支持を集めている（TencentDB Agent Memory の
  "fully local long-term memory" など）。

## 2. バズっている背景・理由

1. **「MCP だけでは足りない」問題の顕在化**:
   2025年に爆発的に増えた MCP サーバ（半年で +232%）だが、ツールを“接続”しただけでは
   エージェントが使ってくれない。**スキルでステアリングする**必要があるという実証が
   共有され、「MCP + Skills + Progressive Disclosure」が今週の中心話題になった。
2. **コンテキストウィンドウ経済学**:
   モデルが長コンテキスト化しても、**毎ターン全部を課金**するのは非効率で精度も落ちる。
   「入れられる」と「入れるべき」は別問題、という認識が広がり、段階的開示が現実解として注目。
3. **`AGENTS.md` の標準化**:
   リポジトリにコミットする単一のコンテキスト・ファイルとして `AGENTS.md` が定着し、
   「人間にもエージェントにも効く共有コンテキスト」のハブになった。
4. **trust / security / 制御されたワークフローへの資金シフト**:
   2026年6月の Hacker News トレンドは「派手な AI デモ」から「信頼・セキュリティ・
   制御されたワークフロー」へ重心が移ったと報告。コンテキストを**最小限に絞って渡す**
   Progressive Disclosure は、この“制御”志向と完全に合致する。
5. **MCP との連続性**:
   本リポジトリ初日 (20260527) に作成した MCP がツール接続層を標準化したのに対し、
   本日のテーマは「その上でコンテキストを**いつ・どれだけ**渡すか」という上位レイヤーであり、
   一連のエージェント・トレンドの自然な続きになっている。

## 3. 本日の成果物 (アプリ)

**Node.js 標準ライブラリのみ**（実行時依存ゼロ）で書かれた、ローカルファーストな
**Progressive Disclosure コンテキストエンジン `context-prism`** を TypeScript で開発した。
詳細は `context-prism/README.md` を参照。

- `AGENTS.md` と `skills/*/SKILL.md` を走査してスキル・レジストリを構築する **loader**
- 依存ゼロの **frontmatter パーサ**（スカラ + inline/block の文字列リストに対応）
- 埋め込み・ネットワーク不要の透明な **router**（`keywords` 重み 3 / `description` 重み 1 でスコア）
- 三段階開示を組み立て、**naïve 全投入比のトークン削減率を実測**する **discloser**
- 構造リンタ（`description`/`keywords` 欠落・存在しない resource 等を検出、エラー時 exit 1）
- CLI: `list` / `route` / `context --level 0|1|2` / `bench` / `lint` / `init`
- 同梱サンプル workspace（pdf-extract / sql-tuning / release-notes）で、
  クエリ "postgres query slow, add an index" に対し **Level 0 で −78.4% / Level 2 でも −55%** の
  トークン削減を実測（naïve 全投入 1,144 tokens がベースライン）
- `node:test` による単体・統合テスト **13 本がすべてグリーン**、`tsc` 厳格モード(`strict` +
  `noUncheckedIndexedAccess`)でビルド通過

### 使用言語の選定について

開発履歴の直近は **Rust (20260530)**、その前が **Go (20260528)** / **Python (20260527)**。
重複禁止ルールに従い、本日は**いずれとも異なる TypeScript (Node.js)** を採用した。
コンテキストエンジニアリングのエコシステム（`AGENTS.md` / Agent Skills / MCP クライアント）は
JS/TS 圏が中心であり、frontmatter 解析・CLI・ファイル走査を**外部依存ゼロ**で完結できる
TypeScript は、本日のトレンド技術を忠実に実装する上で技術的にも最適な選択。

## 4. 参照した情報ソース (SNS / 技術記事 / メディア)

- [AGENTS.md Complete Guide for Engineering Teams (2026) (BuildBetter)](https://blog.buildbetter.ai/agents-md-complete-guide-for-engineering-teams-in-2026/)
- [Closing the Context Gap: Why MCP + Skills Works (Agentic AI Foundation)](https://aaif.io/blog/closing-the-context-gap-why-mcp-skills-works/)
- [The role of MCP in context engineering (InfoWorld)](https://www.infoworld.com/article/4175336/the-role-of-mcp-in-context-engineering.html)
- [Context Engineering & Model Context Protocol: Conversational AI in 2026 (indigo.ai)](https://indigo.ai/en/blog/context-engineering/)
- [The AI Agents Stack — 2026 Edition (O'Reilly Radar)](https://www.oreilly.com/radar/the-ai-agents-stack-2026-edition/)
- [My Predictions for MCP and AI-Assisted Coding in 2026 (DEV Community)](https://dev.to/blackgirlbytes/my-predictions-for-mcp-and-ai-assisted-coding-in-2026-16bm)
- [Open Source Toolkit for Building AI Agents in 2026 (DEV Community)](https://dev.to/anmolbaranwal/open-source-toolkit-for-building-ai-agents-in-2026-55h1)
- [Hacker News Trends | June 2026 (Startup Edition)](https://blog.mean.ceo/hacker-news-trends-june-2026/)
- [Top 13 Agentic AI Trends to Watch in 2026 (Firecrawl)](https://www.firecrawl.dev/blog/agentic-ai-trends)
- [What's Next in AI: Five Trends to Watch in 2026 (ByteByteGo)](https://blog.bytebytego.com/p/whats-next-in-ai-five-trends-to-watch)
- [Best Trending GitHub Repositories for AI Developers in 2026 (Firecrawl)](https://www.firecrawl.dev/blog/best-github-repos)
- [The trends that will shape AI and tech in 2026 (IBM)](https://www.ibm.com/think/news/ai-tech-trends-predictions-2026)
- [Ask HN: What developer tool do you wish existed in 2026? (Hacker News)](https://news.ycombinator.com/item?id=46345827)
