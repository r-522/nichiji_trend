# 20260629 日次トレンド調査 — コード・アズ・アクション (CodeAct) エージェント (TypeScript)

**調査日 (JST): 2026年6月29日**

## 1. 本日のトレンド技術

**コード・アズ・アクション (Code-as-Action / CodeAct) エージェント** —
LLM エージェントの「行動 (action)」を、固定された **JSON のツール呼び出しスキーマ**ではなく、
**その場で生成・実行されるコード**として表現する設計パターン。エージェントは毎ターン短いコード
スニペットを書き、それを永続的なサンドボックス内で実行し、その出力 (stdout / 戻り値) を次の観測
(observation) としてループを回す。`final_answer(...)` を呼ぶまで「思考 → コード → 実行 → 観測」を
繰り返す。

2026年6月の開発者コミュニティでは、エージェント・ランタイムの設計思想が
**「JSON ツール呼び出し」から「コードを書いて実行する」方向へ**明確にシフトしている、という論調が
SNS・技術ブログ・Hacker News で繰り返し取り上げられた。直近で具体的に話題になった事象：

- **Hugging Face `smolagents`**: 「コードで考えるエージェント (agents that think in code)」を掲げる
  ミニマルなライブラリ。中核の `CodeAgent` は行動を **Python コードのスニペット**として書き出し、
  従来の `ToolCallingAgent`（JSON ツール呼び出し）と対比される。ルーティングのコア・ロジックを
  約 1,000 行に圧縮し、ツールを複雑な JSON スキーマへ翻訳させる代わりに、モデルに**生の Python を
  サンドボックスで実行させる**「コードファースト／最小抽象」ランタイムの象徴として引用が急増。
- **CodeAct (Executable Code Actions)**: 「行動をコードとして実行する」アプローチが、従来の
  JSON ベースの行動提案に比べ**タスク成功率を最大 ~20% 改善**したという結果がたびたび参照される。
  ループ・条件分岐・中間変数を 1 アクションで表現できる**表現力**と、必要なアクション数の削減が要点。
- **「コードファースト／最小抽象ランタイム」への潮流 (2026年6月)**: 開発者フレームワークが
  スキーマ拘束された JSON ツール呼び出しから離れ、**コードを実行できる最小抽象のランタイム**へ
  舵を切っているという観測。OpenCode をはじめとする OSS コーディング・エージェントの隆盛
  （160K+ stars 規模）とも文脈を共有する。
- **セキュリティ上の論点**: `smolagents` の `LocalPythonExecutor` は「ベストエフォートの緩和策で
  あってセキュリティ境界ではない」と明記され、信頼できないコードの実行には E2B / Docker / Modal 等の
  本物のサンドボックスが推奨される、という注意喚起 (NCC Group 等) も同時に拡散した。

要するに 2026 年6月後半のテック・タイムラインは、

1. **「エージェントの行動 = コード」** という前提が主流化し、
2. その実装で**サンドボックスによる安全な実行**が必須論点になっている、

という二点が交わるタイミングである。

### 要点

- **何が新しいのか**: 行動空間が「スキーマ (JSON)」から「言語 (コード)」へ。1 アクションで
  複数ツール呼び出し・ループ・計算・中間変数を表現でき、ホスト側のオーケストレーションが薄くなる。
- **なぜ効くのか**: 表現力の向上に加え、必要アクション数が減り成功率が上がる（CodeAct で ~20%）。
  インタープリタの**状態が永続**するため、ステップ間で変数を持ち回せる（本実装の `memory` に相当）。
- **何に注意すべきか**: 生成コードの実行は攻撃面が広い。スコープを deny-by-default に絞り、
  本番では別プロセス／ワーカー／コンテナ等の**本物の分離**を使う必要がある。

## 2. バズっている背景・理由

- **エージェントが「実行する」段階へ**: 2026 年は「自律エージェントがデモではなくインフラになった年」と
  総括され、行動の表現方法そのものが設計上の主戦場になった。コードを行動とする方式は、ツール合成や
  反復処理を 1 ステップで書けるため、複雑なタスクで明確に有利になる。
- **最小抽象・コードファーストへの揺り戻し**: 重厚な JSON スキーマやオーケストレーション層に対する
  反動として、「モデルにコードを書かせ、それを安全に走らせるだけ」という薄いランタイムが好まれ始めた。
  `smolagents` のコア約 1,000 行という数字が、この潮流の分かりやすい旗印になった。
- **セキュリティ議論の同時進行**: コード実行はサンドボックス・エスケープのリスクを伴うため、
  「どう安全に実行するか」が並行して大きな話題になり、トレンドの可視性をさらに高めた。

## 3. 本日の成果物

| 項目 | 内容 |
| :--- | :--- |
| アプリ名 | `codeact-agent` |
| 使用言語 | **TypeScript**（前日 20260530 の Rust と重複なし） |
| 採用トレンド技術 | コード・アズ・アクション (CodeAct) / コードファースト・エージェント・ランタイム |
| 実体 | `node:vm` による永続サンドボックスで、LLM が書いた JavaScript を行動として実行する最小ランタイム。`webSearch` 等のツールをグローバル関数として注入し、`memory` でステップ間状態を永続化、`final_answer(...)` で停止。 |

`codeact-agent/` の要点：

- **思考 → コード → 実行 → 観測**のループを `src/agent.ts` に実装。LLM 出力からコードブロックを抽出し、
  サンドボックスで実行、出力を観測として返す。
- **サンドボックス** (`src/sandbox.ts`): deny-by-default のスコープ（`require` / `process` /
  `globalThis` / `fetch` は不在）、出力キャプチャ、永続 `memory`、`final_answer` シグナル、
  同期 timeout。`node:vm` が完全なセキュリティ境界ではない旨も明記。
- **LLM バックエンド** (`src/llm.ts`): API キー不要で動く決定論的な `MockCodeActLLM`（スクリプト化された
  3 ステップ計画）と、OpenAI 互換エンドポイントを叩く `HttpLLM`。環境変数 `LLM_API_KEY` の有無で自動切替。
- **オフライン実行可能**: `node src/index.ts` でネットワーク・APIキーなしにループ全体を再現。
- **テスト**: `node --test` でサンドボックス／エージェントの単体テスト 10 件が green。

## 4. 言語選定の根拠（重複回避）

`/CLAUDE.md` の開発履歴より、直近（前日エントリ）の 20260530 は **Rust**。
本ルール「前日の使用言語と被らないこと」に従い、本日は **TypeScript** を採用した
（過去の使用言語: Python / Go / Rust と重複なし）。CodeAct のリファレンス実装は Python 系
（smolagents）が中心だが、本実装はあえて TypeScript + `node:vm` で「コードを行動とする」中核機構を
再構築し、言語非依存のパターンであることを示した。

## 5. 参照した情報ソース (URL)

- Hugging Face smolagents（GitHub）: https://github.com/huggingface/smolagents
- Introducing smolagents: simple agents that write actions in code（Hugging Face Blog）: https://huggingface.co/blog/smolagents
- Building Agents That Use Code（Hugging Face Agents Course）: https://huggingface.co/learn/agents-course/unit2/smolagents/code_agents
- Code Agents: The Swiss Army Knife of SmolAgents（Cohorte Engineering Blog）: https://cohorte.co/blog/code-agents-the-swiss-army-knife-of-smolagents
- CodeAgent: The Evolution Beyond Tool-Calling（Medium / Barun Saha）: https://medium.com/@barunsaha/codeagent-the-evolution-beyond-tool-calling-7792781e19f4
- Transforming LLM Agents with Executable Code Actions（Medium / Stalin）: https://medium.com/@stalin.t/transforming-llm-agents-with-executable-code-actions-boosting-efficiency-and-capability-6a1824496377
- Autonomous AI Agents: A hidden Risk in Insecure smolagents "CodeAgent" Usage（NCC Group）: https://www.nccgroup.com/research/autonomous-ai-agents-a-hidden-risk-in-insecure-smolagents-codeagent-usage/
- Open-Source AI June 2026: New Models, Agents & Papers（devFlokers）: https://www.devflokers.com/blog/open-source-ai-roundup-june-2026
- AI dev tool power rankings & comparison [June 2026]（LogRocket Blog）: https://blog.logrocket.com/ai-dev-tool-power-rankings/
- The Complete Guide to Agentic Coding Tools in 2026: https://datalakehousehub.com/blog/agentic-coding-tools/
- awesome-ai-agents-2026（GitHub）: https://github.com/Zijian-Ni/awesome-ai-agents-2026

> 注: 上記 URL は調査時点 (2026-06-29 JST) に Web 検索経由で参照したトレンド・ソース群。
> 一部は集約・解説記事であり、一次情報（論文・公式リポジトリ）と併せて確認すること。
