# 20260701 トレンド調査レポート — Agent Skills / `SKILL.md` オープン標準

> 調査基準時刻: **2026-07-01 03:03 JST**（過去24時間のIT/AI/テックトレンドを対象）
> 対象テーマ: **Agent Skills（エージェント・スキル） / `SKILL.md` オープン標準とプログレッシブ・ディスクロージャー**

---

## 1. 採用トレンド技術の概要

**Agent Skills** は、AI エージェントに「専門知識」と「再現可能な手順（procedure）」を
後付けで与えるための軽量・オープンなフォーマットである。本体は驚くほどシンプルで、
**1 つのフォルダ + その中の `SKILL.md` ファイル**で 1 スキルが成立する。

`SKILL.md` の構造:

| 部位 | 内容 |
| :--- | :--- |
| YAML フロントマター | `name`・`description`（必須）、`version`・`license`・`allowed-tools` 等のメタdata |
| Markdown 本文 | エージェントへの具体的な手順書（instructions） |
| 同梱ファイル/スクリプト | 必要時にだけ読み込み・実行する参照リソース（`scripts/`, `reference/` 等） |

### 中核概念: プログレッシブ・ディスクロージャー（3 段階ロード）

スキルは「必要になるまで context に載せない」3 段階で読み込まれる。これにより
**多数のスキルを常備しつつ、コンテキスト消費を最小化**できるのが最大の発明点。

1. **Discovery（発見）**: 起動時、各スキルの `name` と `description` **だけ**を読む。
2. **Activation（活性化）**: タスクが description にマッチした時、`SKILL.md` 本文全体を読む。
3. **Execution（実行）**: 指示に従い、必要なら同梱コード/参照ファイルをその時だけ読み込む・実行する。

## 2. なぜ今バズっているのか（背景）

- **オープン標準化**: Anthropic が 2025-10 に Agent Skills を発表、2025-12-18 に
  `agentskills.io` で**オープン標準**として spec を公開。ベンダーロックインのない
  「フォルダ + Markdown」形式が、各社エージェントへ一気に波及した。
- **エコシステムの爆発的成長**: 2025-12 時点で数千だったスキルが、2026-01 に数万、
  2026-03 中旬には **40 万超**。2026-06 時点で 3 つのマーケットプレイスが
  約 50 万スキルを数百万人の開発者へ配信。
- **クロスプラットフォーム採用**: `agentskills.io` の公式ショーケースに約 40 製品が掲載
  （OpenAI Codex / GitHub Copilot / Cursor / Gemini CLI / VS Code など）。
- **直近 24h の関連トピック**: BUILD 2026 で Microsoft Agent Framework が
  `AgentSkillsProvider`（ファイルシステムからのスキル探索・実行）を発表。
  MCP ロードマップでも「個別ツールではなく合成可能な *skill*（複数ツールの workflow）を
  advertise する」高レベル抽象が議論されている。**「MCP=接続 / Skills=手順」**という
  役割分担が定説になりつつある。

## 3. 本日の成果物

`SKILL.md` オープン標準を **TypeScript / Node.js** でゼロ依存実装した
プログレッシブ・ディスクロージャー・ランタイム & CLI **`skillforge`** を開発した。

- `SKILL.md`（YAML フロントマター + Markdown 本文）のパーサ
- スキルディレクトリのスキャン & レジストリ
- 3 段階ロードエンジン（Discovery / Activation / Execution）
- タスク説明文 → スキルのマッチング・スコアリング（activation 閾値判定）
- spec バリデータ
- 同梱スクリプトの安全な実行（execution 層）
- 動作する CLI（`list` / `search` / `show` / `run` / `validate`）
- バンドル済みサンプルスキル 3 種 + `node:test` による単体テスト

> 言語選定理由: 履歴の直近（20260530）が **Rust** のため重複回避。さらに過去の
> Python / Go とも重複しない **TypeScript** を採用。MCP/Skills エコシステムの
> 公式 SDK ダウンロードの中心が TypeScript（月間 9,700 万 DL 規模）である点とも合致する。

## 4. 参照した情報ソース（SNS / 記事 / 一次情報）

- agentskills.io（オープン標準ショーケース） — https://agentskills.io/home
- "Agent Skills: Progressive Disclosure as a System Design Pattern" (SwirlAI) — https://www.newsletter.swirlai.com/p/agent-skills-progressive-disclosure
- "Agent Skills Explained: How SKILL.md Files Work and Why They're Everywhere" (Firecrawl) — https://www.firecrawl.dev/blog/agent-skills
- "SKILL.md: The Open Standard for AI Agent Skills" (Agensi) — https://www.agensi.io/learn/agent-skills-open-standard
- "The Agent Skills Ecosystem in 2026" (Agentman) — https://agentman.ai/blog/agent-skills-ecosystem-report-2026
- "Agent Skills for LLMs: Architecture, Acquisition, Security..." (arXiv) — https://arxiv.org/html/2602.12430v3
- anthropics/skills — mcp-builder (Node MCP server reference) — https://github.com/anthropics/skills/blob/main/skills/mcp-builder/reference/node_mcp_server.md
- Microsoft Agent Framework at BUILD 2026（AgentSkillsProvider 等） — https://devblogs.microsoft.com/agent-framework/microsoft-agent-framework-at-build-2026-announce/
- Agent Skills | Microsoft Learn — https://learn.microsoft.com/en-us/agent-framework/agents/skills
- "The future of MCP: 2026 roadmap"（合成可能 skill の議論） — https://toloka.ai/blog/the-future-of-mcp-enterprise-adoption/
- MCP TypeScript SDK（公式） — https://github.com/modelcontextprotocol/typescript-sdk
- "AI dev tool power rankings [June 2026]" (LogRocket) — https://blog.logrocket.com/ai-dev-tool-power-rankings/

> ※ 本レポートは Web 検索結果の要約に基づく。閲覧日 2026-07-01 JST。
