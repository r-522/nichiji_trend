# 20260616 トレンド調査レポート — DNS-AID / AID（Agent Identity & Discovery）

> 日次トレンドアプリ開発タスク 調査ドキュメント
> 取得日時: **2026-06-16（JST）** / 対象: 過去24時間のIT/AI/テック系トレンド

---

## 1. 本日採用するトレンド技術

**DNS-AID（Agent Identity & Discovery, AID）— DNSを使ったAIエージェントの発見・検証の標準**

AIエージェント同士が「相手をどう見つけ、どう本物だと確認するか」という相互運用性の根本課題に対し、
**既存のDNSインフラ（TXT / SVCB / TLSA レコード）の上の命名規約だけ**で解決する、という非常に軽量なアプローチが
2026年6月にかけて一気にバズった。新しいサーバも新しいプロトコルも要らず、各組織が自ドメイン配下に
レコードを公開するだけで、中央レジストリ・ベンダーロックイン・単一障害点なしにエージェントを公開できる。

- **2026-06-03**: Infoblox が DNS-AID ベースの初の本番システムを出荷。
- **Linux Foundation（Agentic AI Foundation）** の下でオープン標準として始動。
- **IETF ドラフト**として標準化が進行中（`draft-mozleywilliams-dnsop-dnsaid`, `draft-nemethi-aid-agent-identity-discovery`）。
- MCP / A2A が「見つけた後の会話」を担うのに対し、AID は「**見つける前のディスカバリ層**」を担う、という住み分け。

## 2. 技術の要点（仕様の概要）

AID v1 のコアはとてもシンプルで、**1本の DNS TXT レコード**にエージェントのメタdata を入れるだけ。

| 項目 | 内容 |
| :--- | :--- |
| レコード位置（ベース） | `_agent.<domain>` |
| プロトコル別（任意） | `_agent._<proto>.<domain>`（例: `_agent._mcp.example.com`） |
| 値の形式 | `key=value` をセミコロン `;` 区切りで1本の文字列に連結 |
| バージョン | `v=aid1`（必須） |
| エンドポイント | `u=`（uri / 絶対URL, 必須） |
| プロトコル | `p=`（proto トークン: `mcp`, `a2a`, `openapi`, `grpc`, ... 必須） |
| 認証 | `a=`（auth トークン: `none`, `pat`, `apikey`, `oauth2_code`, `mtls`, ...） |
| 説明 | `s=`（desc / 人間可読の短い説明） |
| ドキュメント | `d=`（docs / 能力記述書やAPI仕様のURL） |
| 失効 | `e=`（expires / ISO 8601） |
| 鍵ID | `k=`（kid / 署名検証用の公開鍵識別子, PKA） |
| エージェントID | `i=`（id / 安定した識別子） |

レコード例:

```
_agent.example.com.        300 IN TXT "v=aid1;u=https://api.example.com/mcp;p=mcp;a=pat;s=Example MCP Assistant"
_agent._mcp.example.com.   300 IN TXT "v=aid1;u=https://api.example.com/mcp;p=mcp"
```

**ディスカバリの流れ**

1. 目的の `proto` が分かっていれば、まず `_agent._<proto>.<domain>` を TXT クエリ。
2. 無ければベースの `_agent.<domain>` にフォールバック。
3. レコードを parse → 検証（`v=aid1` / 必須キー / トークン妥当性）。
4. 取得した `u`（エンドポイント）と `p`（プロトコル）を使い、以降は **MCP / A2A** 等が会話を引き継ぐ。
5. 真正性は **DNSSEC**（RFC 4033）で end-to-end に検証。TXT には**秘密情報を入れてはならない**。

**セキュリティ上の勘所**

- TXT は公開情報。APIキー等の秘密を絶対に置かない。
- リモート proto では `https` を強制（盗聴・改ざん耐性）。
- DNSSEC 未署名ゾーンでは「なりすまし」が可能なため、検証フラグを利用側へ明示する。
- レコード署名（PKA: `k=` の公開鍵）で、DNS 改ざんに加えてレコード単位の真正性も担保できる。

## 3. バズっている背景・理由

- **エージェント相互運用の「最後のピース」**: 2025〜2026 は MCP / A2A など「エージェントの会話プロトコル」が普及したが、
  そもそも相手をどう発見・検証するかは hardcode URL や独自レジストリ頼みだった。AID はそこを **DNS という枯れた分散基盤**で埋める。
- **ゼロ新規インフラ**: SVCB(RFC 9460) / TXT / TLSA / DNSSEC という既存標準の組み合わせだけ。導入コストが極端に低い。
- **権威の後ろ盾**: Linux Foundation での標準化 + IETF ドラフト + Infoblox の本番採用（6/3）で、一気に「本命」感が出た。
- **`.agent` TLD 構想**などエージェント向けネーミングの議論とも接続し、SNS/記事で話題化。

## 4. 本日の成果物

- 言語: **TypeScript（Node.js, 外部依存ゼロ）**
  - 履歴の直近言語（20260530=Rust）と重複しないよう選定。過去使用の Python / Go / Rust いずれとも非重複。
- アプリ: `aid-dns-toolkit/` — AID レコードの **生成 / 解析 / 検証(doctor) / DNSディスカバリ** を行う CLI + ライブラリ。
  - Node のネイティブ TypeScript 実行（型ストリップ）で**ビルド不要で即動作**、テストは `node --test`。
  - ネットワーク無しでも動くよう、ローカル zone(JSON) を差し替えられる **pluggable リゾルバ**を実装。

## 5. 参照した情報ソース（URL）

- DNS-AID 公式サイト: https://dns-aid.org/
- AID 仕様 (agentcommunity): https://aid.agentcommunity.org/docs/specification
- AID プロジェクト (GitHub): https://github.com/agentcommunity/agent-identity-discovery
- IETF Draft「DNS for AI Discovery」: https://datatracker.ietf.org/doc/draft-mozleywilliams-dnsop-dnsaid/
- IETF Draft「Agent Identity and Discovery (AID)」: https://datatracker.ietf.org/doc/draft-nemethi-aid-agent-identity-discovery/
- Help Net Security（解説記事, 2026-06-01）: https://www.helpnetsecurity.com/2026/06/01/dns-aid-ai-agent-discovery-dns/
- Tech Times（Linux Foundation 始動 / Infoblox 本番化, 2026-06）: https://www.techtimes.com/articles/317904/20260606/ai-agent-discovery-gets-open-dns-standard-dns-aid-launches-under-linux-foundation.htm
- Simon Painter「DNS AID: decentralized AI agent discovery via DNS」: https://www.simonpainter.com/dns-aid-agent-discovery/
- A2A / 相互運用の文脈（Linux Foundation press）: https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year
- npm: `@agentcommunity/aid-doctor`: https://www.npmjs.com/package/@agentcommunity/aid-doctor

> 注: 一部のソースは取得時に 403 のため、検索結果スニペットと公開ドラフト情報から仕様を再構成している。
> 本アプリは AID v1 のコア（命名規約・TXTフォーマット・ディスカバリ手順）を教育/検証目的で実装したものであり、
> 公式実装そのものではない。
