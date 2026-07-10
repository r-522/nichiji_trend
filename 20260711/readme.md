# 20260711 日次トレンド調査 — ローカルファースト / CRDT 同期エンジン (TypeScript)

**調査日 (JST): 2026年7月11日**

## 1. 本日のトレンド技術

**ローカルファースト・アーキテクチャ（Local-First）と CRDT ベースの同期エンジン（Sync Engine）**

「まずローカル（端末上）で即座に動き、ネットワークがあれば裏側で自動的に同期・衝突解決する」
という設計思想。その中核を担うのが **CRDT（Conflict-free Replicated Data Type / 衝突なしに
複製できるデータ型）** と、それを配送する **Sync Engine** である。

2026年前半、この分野は「**The Year of the Sync Engine（同期エンジンの年）**」と呼ばれるほど
テック・コミュニティで急速にバズっており、直近でも以下の動きが集中している：

- **ElectricSQL の再定義**: 従来の「DB ラッパー」から、Postgres の変更をレプリケーション
  ストリームでクライアントに押し出す「**Durable Sync レイヤー**」へと路線変更。単一 Postgres
  インスタンスで **100万同時クライアント**規模を掲げ、"agents on sync" として再ブランディング。
- **Loro（Rust製 CRDT エンジン）**: 従来 CRDT の弱点だった「メモリ肥大・マージ遅延」を解決し、
  大規模ドキュメント・長時間編集でも高速にマージ／差分計算できると話題に。
- **Yjs**: コラボ editor を支える CRDT ライブラリとして **週間 90万+ npm ダウンロード**を維持し、
  事実上の業界標準として引用され続けている。
- **FOSDEM 2026 に Local-First 専用トラック**が設けられ、Sync Engine / CRDT が
  カンファレンス級の主要テーマに昇格。
- **Show HN 系の新規プロジェクト**（例: オフラインファースト sync engine "SyncKit" 等）が
  Hacker News で連日取り上げられ、TypeScript / WASM 実装が乱立。
- **Linear の技術選定**（オフラインファースト sync engine、OT/CRDT・衝突解決・部分同期・
  楽観的更新）が、プラットフォーム系エンジニア採用の中心的トピックとして繰り返し語られている。

### 要点

- **CRDT の3系統**（本アプリでも実装）:
  - **LWW（Last-Write-Wins）レジスタ**: キーごとに「最後の書き込み」を採用。勝者は
    **HLC（ハイブリッド論理クロック）**の全順序で決定的に決まる。
  - **OR-Set（Observed-Remove Set）**: 追加・削除を並行実行しても、**add-wins（追加優先）**で
    一意タグにより衝突を解消する集合。
  - **PN-Counter**: 増加・減少カウンタ。並行更新でも**更新のロスト（lost update）が起きない**。
- **同期を支える2つの部品**:
  - **HLC (Hybrid Logical Clock)**: 物理時刻に追随しつつ**逆行しない**タイムスタンプ。
    端末間の時計ズレがあっても因果関係（happens-before）を壊さない。
  - **Version Vector**: 各レプリカから「連続してどこまで受信済みか」を表すフロンティア。
    これを相手に渡すことで**必要な差分（delta）だけ**を交換する anti-entropy が成立する。
- **設計の勘所**: 「各オペレーションを**因果順で、ちょうど1回だけ**適用する」ことを保証すれば、
  マージ関数は単純な畳み込み（fold）で済み、**非冪等なカウンタも安全**になる。

## 2. バズっている背景・理由

1. **クラウド往復レイテンシへの反動**: 「操作するたびにサーバ応答を待つ」UX への不満が限界に達し、
   Figma / Linear / Notion 的な「即座に効く」ローカルファースト体験が新しい標準として求められている。
2. **CRDT の性能問題が“解決フェーズ”に入った**: Loro のような実装が登場し、
   「CRDT は理論は良いが重い」という長年の批判が覆された。学術論文から**実戦投入可能なライブラリ**へ。
3. **ブラウザ基盤の成熟**: OPFS（Origin Private File System）のクロスブラウザ対応など、
   クライアント側に本格的な永続ストレージ／同期基盤を置く土台が整った。
4. **AI エージェント × sync の合流**: ElectricSQL が "agents on sync" を掲げるなど、
   複数エージェント・複数デバイスが**同じ状態を並行に触る**前提が普通になり、衝突解決＝CRDT の
   重要性がさらに増した。
5. **オフライン耐性 = プロダクト要件化**: モバイル／現場アプリで「圏外でも動き、後で同期」が
   ニッチ機能ではなく基本要件になりつつある。

## 3. 本日の成果物

- **アプリ名**: `crdt-sync-engine`
- **言語**: **TypeScript**（※前日 20260530 は Rust。重複回避のため Rust 以外から選定。
  ローカルファースト／CRDT はフロントエンド／Web エコシステムの中心テーマであり TypeScript が最適）
- **内容**: 外部ライブラリ**ゼロ依存**で、ローカルファースト同期エンジンの中核を一から実装：
  - **HLC（ハイブリッド論理クロック）** による全順序タイムスタンプ
  - **操作ベース CRDT（CmRDT）** 3種：LWW-Map / OR-Set(add-wins) / PN-Counter
  - **因果ブロードキャスト**（version vector フロンティア + 順序外オペのバッファリングによる
    「因果順・厳密1回配送」）
  - **Version Vector ベースの delta 同期（anti-entropy）**
  - **分断可能なインメモリ・ネットワーク**と、オフライン編集→再接続→収束を示すデモ
  - **Node 標準テストランナー**による 13 テスト（可換性・冪等性・因果バッファ・収束・add-wins 等）

### 動作確認

```bash
cd crdt-sync-engine
npm install     # 開発依存のみ（typescript, @types/node）
npm test        # 13 tests pass
npm run demo    # オフライン分断 → 収束シナリオを表示
```

デモは、Alice（ラップトップ）と Bob（スマホ）がオフラインで並行編集（同一フィールドの衝突・
add vs remove の並行・カウンタ加算）した後に再接続し、**両者＋後から参加した Carol の端末が
完全に同一状態へ収束する**様子を出力する。

## 4. 参照した情報ソース

- ElectricSQL / James Arthur「同期エンジンとローカルファースト」インタビュー:
  https://www.youtube.com/watch?v=SawRSSN0B3s
- Electric（"Agents on sync" 再ブランディング）: https://electric.ax/
- FOSDEM 2026 Local-First / sync engines / CRDTs トラック:
  https://fosdem.org/2026/schedule/track/local-first/
- Open Local First（Devroom スケジュール）: https://openlocalfirst.org/schedules/
- Smashing Magazine「The Architecture Of Local-First Web Development」(2026/05):
  https://www.smashingmagazine.com/2026/05/architecture-local-first-web-development/
- ElectricSQL vs PowerSync vs Zero: Best Local-First Sync Engine (2026):
  https://trybuildpilot.com/648-electric-sql-vs-powersync-vs-zero-2026
- RxDB「Why Local-First Software Is the Future」:
  https://rxdb.info/articles/local-first-future.html
- Loro / CRDT 解説「Loro Extended, or, Why I get excited about CRDTs」:
  https://halecraft.org/loro-extended-or-why-i-get-excited-about-crdts/
- awesome-local-first（キュレーション）:
  https://github.com/alexanderop/awesome-local-first
- Show HN: SyncKit – Offline-first sync engine (Rust/WASM and TypeScript):
  https://news.ycombinator.com/item?id=46069598
- TypeScript CRDT Toolkits for Offline-First Apps（解説記事）:
  https://medium.com/@2nick2patel2/typescript-crdt-toolkits-for-offline-first-apps-conflict-free-sync-without-tears-df456c7a169b
- Linear Interview Guide 2026（Offline-First Sync Engine）:
  https://www.techinterview.org/companies/linear/

> 注: 調査は JST 2026-07-11 時点。上記 URL は同期エンジン／CRDT／ローカルファーストが
> 直近のテック・タイムラインで集中的に取り上げられていることの根拠として参照した。
