# 20260707 トレンド調査レポート — MCP セキュリティ と CJS 深刻度フレームワーク

> 対象期間: 2026-07-06 〜 2026-07-07（JST, 過去24時間）
> 調査日時: 2026-07-07（JST）

## 1. 本日採用したトレンド技術

**「MCP（Model Context Protocol）サーバのセキュリティ」** と、それを評価するために
2026-07-02 に発表されたばかりの **「CJS（Cyber Jailbreak Severity）フレームワーク」** を
組み合わせたテーマを採用した。

- **技術要素**: MCP サーバ・マニフェスト（`tools/list` で配布されるツールメタデータ・
  トランスポート・認証設定）の**静的セキュリティ解析**、および CJS に着想を得た
  深刻度スコアリング（4軸 × 指数スケール, CJS-0〜CJS-4）。
- **開発言語**: **TypeScript**（Node.js CLI, 依存ゼロのランタイム）
  - 履歴の直近言語（20260530 = **Rust**）と重複しないことを確認。
  - 過去の使用言語（Python / Go / Rust）とも重複しない新規言語。

## 2. トレンドの概要と要点

### 2-1. MCP はデファクト標準になり、同時に「攻撃対象領域」になった
MCP は 2024年11月に Anthropic が公開したオープン標準で、2025年12月には Linux Foundation 傘下の
**Agentic AI Foundation (AAIF)** に寄贈され、OpenAI・AWS・Google・Microsoft・Cloudflare・Bloomberg
などが参画する**業界横断の標準**となった。エージェントがツール／データへ接続する共通レイヤとして
普及した一方で、そのメタデータ経由の攻撃面が一気に注目を集めている。

### 2-2. 2026年前半に MCP 脆弱性が爆発的に増加
- **60日間で 30件超の CVE** が MCP サーバ関連で登録され、うち **約43%がコマンドインジェクション**系。
- 代表例:
  - **CVE-2025-6514**（`mcp-remote`）: CVSS 9.6、OS コマンドインジェクション。
  - **CVE-2025-54135 "CurXecute"**（Cursor）: MCP 自動起動時のプロンプトインジェクション経由 RCE。
  - **CVE-2026-33032 "MCPwn"**（nginx-ui MCP）: CVSS 9.8、認証バイパス、実際に悪用され 2026-03-15 に修正。
- 独立監査では **約82%がパストラバーサルに脆弱**、**38〜41%が認証を欠く**という数字も。
- 命名された攻撃クラス: **tool poisoning（ツール汚染）**, **rug pull（ラグプル）**,
  **tool shadowing（ツール・シャドウイング）**, **cross-server attack**,
  **confused deputy / token passthrough**, **toxic agent flow（プロンプトインジェクションによる情報流出）**。
- 実インシデント: Asana のクロステナント・データ漏えい、Smithery のパストラバーサル露出など。

### 2-3. CJS（Cyber Jailbreak Severity）フレームワーク — 2026-07-02 発表
- Anthropic が Amazon・Microsoft・Google と共同で公開した、AI ジェイルブレイクの深刻度を
  評価する**業界共通の5段階スケール（CJS-0 Informational 〜 CJS-4 Critical）**。
- **4つの軸**を**指数スケール**で採点する:
  1. capability gain（能力の増分）
  2. breadth（影響範囲）
  3. ease of weaponization（武器化の容易さ）
  4. discoverability（発見の容易さ）
- 背景: 2026-06-12〜07-01 に米商務省の輸出管理措置で Claude Fable 5 / Mythos 5 が
  一時的に全世界で停止（Amazon の研究者が脆弱性フラグ／エクスプロイト実証コード生成を引き出す
  ジェイルブレイクを発見）したことを受け、深刻度に応じた比例的対応の共通言語として策定された。
- 2026-08-01 を目標に**5つの主要 AI ラボがこのスコアリング尺度を採用**する動き。

## 3. なぜ今バズっているのか（背景）
1. **エージェント元年からの反動**: 2026年は「エージェントが主流化した年」とされ、MCP が
   その配管として爆発的に普及。普及したからこそ、セキュリティ欠陥が一気に顕在化した。
2. **CVE ラッシュの可視化**: 「60日で30 CVE」という具体的な数字と CVSS 9.6/9.8 級の事例が
   DevSecOps 系メディアで大きく取り上げられ、"MCP は危ない" という認識が広がった。
3. **標準化の潮流**: CJS の発表（07-02）と、8月1日を狙った AI 安全基準の合意報道（07-03）が重なり、
   「AI/エージェントのリスクをどう定量化するか」がこの数日の中心的話題になっている。

## 4. 本日の成果物（アプリ）
`mcp-guardian/` — MCP サーバ・マニフェストの**静的セキュリティスキャナ**（TypeScript / Node.js CLI）。
- 上記の各攻撃クラス（tool poisoning / path traversal / command injection / missing auth /
  insecure transport / token passthrough / rug pull / tool shadowing / excessive scope）を検出。
- 各検出項目を **CJS 由来の4軸 × 指数スケール**で採点し、CJS-0〜CJS-4 に分類。
- テキスト／JSON レポート出力、`--fail-on` による CI ゲーティング（終了コード）に対応。
- 依存ゼロ・オフライン動作。`npm test`（node:test）で 8 ケースの自動テストが通ることを確認済み。

詳細な使い方は `mcp-guardian/README.md` を参照。

## 5. 参照した情報源（SNS・記事・技術メディア）
- Practical DevSecOps — MCP Security Statistics 2026: <https://www.practical-devsecops.com/mcp-security-statistics-2026-report/>
- Practical DevSecOps — Prevent Prompt Injection & Tool Poisoning 2026: <https://www.practical-devsecops.com/mcp-security-vulnerabilities/>
- agent-wars.com — MCP Security 2026: 30 CVEs in 60 Days: <https://agent-wars.com/news/2026-03-13-mcp-security-2026-30-cves-in-60-days-what-went-wrong>
- PipeLab — The State of MCP Security 2026: <https://pipelab.org/blog/state-of-mcp-security-2026/>
- TrueFoundry — MCP Tool Poisoning (CVE-2025-54136): <https://www.truefoundry.com/blog/blog-mcp-tool-poisoning-gateway-defense>
- arXiv 2603.22489 — MCP Threat Modeling / Tool Poisoning: <https://arxiv.org/abs/2603.22489>
- Let's Data Science — Anthropic proposes cross-industry framework for scoring AI jailbreak severity: <https://letsdatascience.com/news/anthropic-proposes-cross-industry-framework-for-scoring-ai-j-8da00d16>
- Cyberpress — Anthropic Details Claude Fable 5 & AI Jailbreak Severity Framework: <https://cyberpress.org/anthropic-details-claude-fable-5/>
- TechTimes — AI Model Safety Standards Deal Targets August 1 / first jailbreak scoring scale: <https://www.techtimes.com/articles/319658/20260703/ai-model-safety-standards-deal-targets-august-1-five-labs-adopt-first-jailbreak-scoring-scale.htm>
- ChatForest — The MCP Ecosystem in 2026 (Universal Standard): <https://chatforest.com/guides/mcp-ecosystem-2026-state-of-the-standard/>
- The New Stack — MCP roadmap 2026 (production growing pains): <https://thenewstack.io/model-context-protocol-roadmap-2026/>
- buildfastwithai — AI News Today July 3/4/6 2026: <https://www.buildfastwithai.com/blogs/ai-news-today-july-3-2026>

> 注: 一部の統計値（「82%」「38〜41%」「60日で30 CVE」等）は出典により方法論が異なり数値幅がある。
> アプリのスコアリングは公式 CJS ルーブリックそのものではなく、それに**着想を得た近似**である旨をコード内に明記している。
