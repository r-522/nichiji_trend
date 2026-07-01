# 2026-07-02 (JST) トレンド調査: WebMCP（Web Model Context Protocol）

## 本日採用したトレンド技術

- **技術要素**: WebMCP — `navigator.modelContext` ブラウザAPI（W3C Web Machine Learning CG 提案）
- **使用言語**: JavaScript（ES Modules、依存パッケージゼロ）
- **成果物**: [`webmcp-taskboard`](./webmcp-taskboard/) — WebMCP でAIエージェントに
  操作を公開する「エージェント対応タスクボード」

> 言語重複チェック: 直近履歴は Python(0527) / Go(0528) / Rust(0530)。
> 本日は **JavaScript** を採用し、前日(Rust)と重複しないことを確認済み。

---

## 1. 技術概要

**WebMCP（Web Model Context Protocol）** は、Webページが自身の機能を
**構造化された「ツール」** としてAIエージェントに直接公開するためのブラウザネイティブAPI。
サーバ側のエージェント連携標準である **MCP（Model Context Protocol）** の
「Web／ブラウザ版」に相当し、Google と Microsoft が **W3C** を通じて共同で
オープン標準化を進めている。

従来、ブラウザAIエージェント（Chrome の Auto Browse / Gemini、Perplexity Comet など）は
「画面を読み取り、ボタンをクリックし、フォームに入力する」という**DOMスクレイピング＋擬似操作**で
Webサイトを操作していた。これは壊れやすく、遅く、誤操作のリスクがある。
WebMCP はこのアプローチを逆転させ、**サイト側が「型付き・説明付きのツール」を宣言**し、
エージェントがそれを発見・呼び出す形にする。

### API の全体像

ページ側に公開されるAPIは極めて小さい:

```js
// ツールを1つ登録
navigator.modelContext.registerTool({
  name: "addToCart",
  description: "商品を SKU と数量でカートに追加する。",
  inputSchema: {
    type: "object",
    properties: {
      sku: { type: "string" },
      quantity: { type: "integer", minimum: 1 },
    },
    required: ["sku", "quantity"],
  },
  async execute({ sku, quantity }) {
    // ページの実状態に対して処理を実行
    return { content: [{ type: "text", text: `Added ${quantity} × ${sku}` }] };
  },
});

// ツールセット全体を一括で差し替え（サインイン後に機能追加、など）
navigator.modelContext.provideContext({ tools: [ /* ... */ ] });
```

- **Declarative API**: HTML の form 属性でツールを宣言（コード量最小）。
- **Imperative API**: `registerTool()` / `provideContext()` による動的登録。
- **ライフサイクル**: ページ読込 → ツール登録（受動的な能力宣言）→
  ユーザ指示 → エージェントがブラウザにツール一覧を照会 → ブラウザが
  name / description / inputSchema を返す → エージェントが引数を組み立て呼び出し。
- **実行結果**は MCP 同様 `{ content: [{ type: "text", text }] }` 形式。

### 導入状況

- **Chrome 146** で **Early Preview**（2026年2月）。`chrome://flags` で
  「WebMCP」「model-context」を検索して有効化。
- Google + Microsoft が **W3C** で標準化を推進（全ブラウザ採用を志向）。
- TypeScript SDK（例: `@mcp-b/webmcp-ts-sdk`）などエコシステムが立ち上がり中。

---

## 2. バズっている背景・理由

1. **「エージェンティックWeb」への潮流の中心**:
   2026年上半期は、Google I/O 2026 の Chrome 「agentic web」機能群、
   Chrome Auto Browse（Gemini 3、1月28日）、Microsoft Build 2026 の
   "Agent-first" 宣言など、**ブラウザ＝AIエージェントの実行環境**という
   位置づけが一気に主流化した。WebMCP はその「サイト側の受け口」として注目。

2. **DOMクリック地獄からの脱却**:
   「AIエージェントがボタンをクリックする」時代の終わり、という論調で
   開発者コミュニティ（DEV / Medium / Hacker News）で拡散。信頼性・速度・
   セキュリティのすべてが改善されるとして反響が大きい。

3. **検証（verification）と信頼・セキュリティ重視への揺り戻し**:
   2026年の Hacker News トレンドは「派手なデモより信頼・セキュリティ・
   制御されたワークフロー」に資金と関心が移動。WebMCP は型付きスキーマ検証と
   明示的な能力宣言により、エージェント操作を**監査・制御可能**にする点が評価。

4. **MCP からの自然な連続性**:
   サーバ側 MCP が2025〜2026年で事実上の標準となり、その「Web版」である
   WebMCP は学習コストが低く、既存 MCP エコシステムの知見を流用できる。

---

## 3. 参照した情報ソース（各種SNS・記事アプリ・技術ブログ）

- Chrome for Developers Blog — *WebMCP is available for early preview*:
  https://developer.chrome.com/blog/webmcp-epp
- Chrome for Developers — *Agentic web AI (AI on Chrome)*:
  https://developer.chrome.com/docs/ai/agents
- Chrome for Developers Blog — *15 updates from Google I/O 2026 (agentic web)*:
  https://developer.chrome.com/blog/chrome-at-io26
- W3C Web Machine Learning CG — *WebMCP draft*:
  https://webmachinelearning.github.io/webmcp/
- Zuplo Blog — *WebMCP: How Websites Will Expose Tools to AI Agents*:
  https://zuplo.com/blog/what-is-webmcp
- Webfuse — *WebMCP Cheat Sheet: Complete Guide to the W3C Browser AI Tool API (2026)*:
  https://www.webfuse.com/webmcp-cheat-sheet
- DataCamp — *WebMCP Tutorial: Building Agent-Ready Websites With Chrome's New Standard*:
  https://www.datacamp.com/tutorial/webmcp-tutorial
- DEV Community — *Chrome's WebMCP Early Preview: the end of "AI agents clicking buttons"*:
  https://dev.to/axrisi/chromes-webmcp-early-preview-the-end-of-ai-agents-clicking-buttons-b6e
- Medium (A B Vijay Kumar) — *WebMCP: Agents are learning to browse better*:
  https://abvijaykumar.medium.com/webmcp-web-model-context-protocol-agents-are-learning-to-browse-better-22fcefc981d7
- npm — *@mcp-b/webmcp-ts-sdk*:
  https://www.npmjs.com/package/@mcp-b/webmcp-ts-sdk
- No Hacks — *The Agentic Browser Landscape in 2026*:
  https://nohacks.co/blog/agentic-browser-landscape-2026
- Hacker News front (2026-06-30):
  https://news.ycombinator.com/front

> 注: 上記URLはトレンド調査時点で参照した各種メディア。プロキシ制約により
> 一部は検索スニペット経由で内容を確認している。
