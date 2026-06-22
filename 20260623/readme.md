# 20260623 トレンド調査レポート — Context Engineering / Agent Skills（コンテキスト工学）

> 調査基準時刻: 2026-06-23（JST, UTC+9） / 対象: 過去24時間にSNS・テック系記事でバズっている IT/AI トレンド技術要素

## 1. 本日採用するトレンド技術

**Context Engineering（コンテキスト工学）/ Agent Skills** — LLM の「コンテキストウィンドウ＝注意（attention）予算」を、
システムプロンプト・ツール定義・会話履歴・検索ドキュメントといった**異なる種類の情報源を横断して最適にキュレーションする**設計分野。
Prompt Engineering（プロンプトの文面づくり）の次に来る上位概念として 2026 年に一気に主流化した。

## 2. 技術概要と要点

- **定義**: Anthropic はコンテキスト工学を「推論時に LLM のコンテキストへ載せるトークン群（情報）の最適な集合を、
  キュレーションし維持し続けるための戦略の集合」と定義する。プロンプト工学が「指示文の作り込み」に閉じるのに対し、
  コンテキスト工学は **system prompt / tool definitions / retrieved documents / message history / tool outputs** という
  あらゆる入力を、限られた *attention budget*（注意予算）の中でどう配分するかという**全体最適**を扱う。
- **核心課題 1: Attention Scarcity（注意の希少性）**: 2026 年にはミリオントークン級のコンテキストが当たり前になったが、
  Transformer は全トークンが全トークンを「考慮」するため、4K では優秀でも 400K では破綻しやすい。
  ウィンドウが広い＝賢い、ではない。
- **核心課題 2: Lost-in-the-Middle（中間情報の喪失）**: 長い文脈では、**先頭と末尾**に置いた情報は想起されやすく、
  **中間**に埋もれた情報は無視されやすい。よって重要情報は端（edge）に寄せる並べ替えが効く。
- **主要戦略**:
  1. **Prioritization / Budgeting**: 各コンテキスト要素に優先度を付け、トークン予算内で「優先度密度（priority/token）」の高い順に採用。
  2. **Pinning**: system prompt・恒久指示など必ず残す要素を固定。
  3. **Deduplication / Compaction**: 重複チャンクの除去、ドロップした履歴の要約プレースホルダ化。
  4. **Lost-in-the-middle 緩和**: 採用要素のうち重要度の高いものを文脈の先頭・末尾へ、低いものを中央へ再配置。
  5. **Observability**: 予算消費率・採用/除外件数・種別内訳をレポートして可観測にする。
- **Agent Skills**: 上記戦略を「スキル」としてモジュール化し、エージェントが自分の注意予算を自己管理できるようにする枠組み。

## 3. バズっている背景・理由

- **Gartner が 2026 年の "breakout AI capability"（突出した AI 能力）として Context Engineering を選出**し、業界用語として定着。
- Anthropic の公式エンジニアリング記事 *Effective context engineering for AI agents* が広く参照され、用語の標準的定義として共有された。
- GitHub の **`Agent-Skills-for-Context-Engineering`** リポジトリが公開後 **1週間で 2.3k スター**を獲得し、SNS で拡散。
- Claude Code / Codex / Cursor などコーディングエージェントの DX 中核が「いかに文脈を組み立てるか」へ移行し、
  `AGENTS.md` / `llms.txt` といったコンテキスト供給標準（Shopify が 2026年5月に全ストアで配信開始）と地続きで語られている。
- ミリオントークン時代に「ただ全部詰め込む」ことの限界が共有され、**選別・圧縮・配置**の工学が現場の関心事になった。

## 4. 本日の成果物

| 項目 | 内容 |
| :--- | :--- |
| アプリ名 | `context-budget-compiler` |
| 言語 | TypeScript（Node.js v22） |
| 概要 | 雑多なコンテキスト要素（system/tool/history/document/instruction）を入力し、指定トークン予算内で**最適なコンテキストウィンドウへ「コンパイル」**する CLI + ライブラリ。pinning・優先度密度ナップサック・重複除去・lost-in-the-middle 緩和の再配置・予算レポートを実装。 |
| 言語選定理由 | 直近履歴（20260530）の Rust と重複させない制約。既存の Python / Go / Rust いずれとも異なる TypeScript を採用。 |

## 5. 参照ソース（SNS・記事）

- Anthropic Engineering — Effective context engineering for AI agents: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- GitHub — Agent-Skills-for-Context-Engineering（1週間で2.3kスター）: https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering
- LogRocket — Context engineering for IDEs: Agents.md & agent skills: https://blog.logrocket.com/context-engineering-for-ides-agents-md-agent-skills/
- Martin Fowler — Context Engineering for Coding Agents: https://martinfowler.com/articles/exploring-gen-ai/context-engineering-coding-agents.html
- Taskade — Context Engineering: Complete 2026 Field Guide: https://www.taskade.com/blog/context-engineering
- YUV.AI — Agent Skills: Context Engineering Framework for AI Agents: https://yuv.ai/blog/agent-skills-for-context-engineering
- VoltAgent — awesome-ai-agent-papers（2026 エージェント研究まとめ）: https://github.com/VoltAgent/awesome-ai-agent-papers
- aeo.press — The State of llms.txt in 2026: https://www.aeo.press/ai/the-state-of-llms-txt-in-2026
- LogRocket — AI dev tool power rankings [June 2026]: https://blog.logrocket.com/ai-dev-tool-power-rankings/
- llm-stats — LLM News Today (June 2026): https://llm-stats.com/ai-news
