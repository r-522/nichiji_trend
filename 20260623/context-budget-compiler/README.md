# context-budget-compiler

> **Trend (2026-06-23, JST):** *Context Engineering / Agent Skills* — managing the LLM
> context window as a scarce **attention budget**, and fighting the
> **lost-in-the-middle** failure mode. This project turns that discipline into a small,
> dependency-free TypeScript tool.

Real agents don't fail because the model is dumb — they fail because the wrong tokens are
in the window. `context-budget-compiler` takes a pile of raw context items (system prompt,
tool definitions, conversation history, retrieved documents) and **compiles** them into an
ordered context window that fits a token budget, applying the core context-engineering moves:

1. **Pin** what must always survive (system prompt, standing instructions).
2. **Deduplicate** redundant retrieved chunks.
3. **Pack by priority density** (priority per token) — a greedy 0/1-knapsack approximation.
4. **Compact** — emit a placeholder noting what was elided (and reserve room for it, so the
   window *never overflows* its own budget).
5. **Place** to beat lost-in-the-middle — highest-value items at the **edges**, filler in the
   middle.
6. **Report** — full budget accounting and a per-item audit trail.

## Why this is the trend

Models now ship million-token windows, but Transformers still pay quadratic attention across
every token, so wider ≠ smarter — *attention is scarce*. Anthropic frames context engineering
as "curating and maintaining the optimal set of tokens during inference," Gartner tagged it the
breakout AI capability of 2026, and the `Agent-Skills-for-Context-Engineering` repo drew 2.3k
stars in a week. See [`../readme.md`](../readme.md) for the full trend write-up and sources.

## Requirements

- **Node.js ≥ 22** (uses native TypeScript execution via type stripping — no build step needed
  to run).
- `npm install` (dev only) pulls `typescript` + `@types/node` for `tsc` builds and editor types.

## Install / run

```bash
npm install          # dev dependencies only; the library itself has zero runtime deps
npm test             # runs the node:test suite directly against the TypeScript sources
npm run demo         # compiles examples/sample-context.json under a tight budget
npm run build        # emits dist/*.js + .d.ts via tsc (rewrites .ts imports to .js)
```

## CLI

```bash
# Run from source (Node 22 strips types on the fly):
node --experimental-strip-types src/cli.ts examples/sample-context.json --budget 220 --reserve 40

# Or after `npm run build`:
node dist/cli.js examples/sample-context.json --budget 220 --reserve 40 --json
```

Flags:

| Flag | Meaning |
| :--- | :--- |
| `--budget N` | Token budget for the window (required, or set in the input file). |
| `--reserve N` | Tokens to hold back for the model's response. |
| `--no-dedup` | Keep duplicate documents. |
| `--no-mitigate` | Skip lost-in-the-middle reordering. |
| `--json` | Emit the full `CompiledContext` as JSON instead of a report. |

### Input format

An array of items, or `{ "items": [...], "options": {...} }`:

```json
{
  "options": { "budget": 220, "reserveForResponse": 40 },
  "items": [
    { "id": "sys",  "kind": "system",   "content": "You are a code reviewer..." },
    { "id": "spec", "kind": "document", "content": "Design spec...", "priority": 9 }
  ]
}
```

`kind` is one of `system | instruction | tool | history | document`.
`system` and `instruction` are **pinned by default** (set `"pinned": false` to opt out).

## Library API

```ts
import { compileContext, formatReport, type ContextItem } from "context-budget-compiler";

const items: ContextItem[] = [
  { id: "sys", kind: "system", content: "You are a senior engineer." },
  { id: "doc", kind: "document", content: "Relevant fact...", priority: 8 },
];

const result = compileContext(items, { budget: 8000, reserveForResponse: 1000 });

console.log(formatReport(result));      // human-readable budget report
sendToModel(result.included);           // the packed, ordered window
result.outcomes;                        // why each item was kept / dropped
result.report.utilization;              // 0..1 budget utilization
```

## How placement works (lost-in-the-middle)

`arrangeForEdges` sorts surviving items by priority descending, then deals them alternately to
the **front** and **back** of the window — top item to the very start, second to the very end,
and so on — producing a "valley" of importance: strong at both rims, weak in the trough. That
matches how current frontier models actually attend to long contexts.

## Project layout

```
context-budget-compiler/
├── src/
│   ├── types.ts        # domain types (ContextItem, CompileOptions, reports)
│   ├── tokenizer.ts    # heuristic token estimation + dedup normalization
│   ├── strategies.ts   # edge placement + compaction placeholder
│   ├── budget.ts       # the compiler: pin → dedup → pack → compact → place
│   ├── report.ts       # terminal-friendly rendering
│   ├── cli.ts          # ctx-compile CLI
│   └── index.ts        # public API
├── test/budget.test.ts # node:test suite (9 tests, no network)
├── examples/sample-context.json
├── package.json
└── tsconfig.json
```

## License

MIT
