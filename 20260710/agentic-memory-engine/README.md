# agentic-memory-engine

A small, **fully-offline, dependency-free** memory engine for AI agents, written
in **TypeScript**. It implements the core ideas behind the July 2026 "agent
memory" wave — a **tiered store**, **hybrid retrieval**, and a sleep-inspired
**consolidation cycle** — with zero external services and zero runtime
dependencies, so the whole thing runs and is testable on a laptop.

> Context is the new bottleneck. Models take 1M+ tokens, but answer quality
> degrades once the *relevant* context exceeds ~50K tokens. The job of a memory
> engine is not to store everything — it is to hand the model the **few right
> things**, and to let long-term knowledge *grow* rather than accumulate.

## What it does

| Capability | How |
| :--- | :--- |
| **Tiered memory** | `working → episodic → semantic`, mirroring the hierarchical stores in Oracle AI Agent Memory and Huawei's openJiuwen *AutoGenetic Memory*. |
| **Hybrid retrieval** | BM25 lexical index (nails exact literals: ticket ids, error codes, API names) **fused** with a local vector embedding (semantic overlap) via **Reciprocal Rank Fusion**. |
| **Local embeddings** | Deterministic hashed bag-of-words + char-trigram vectors, L2-normalised. No API calls, reproducible everywhere. |
| **Context budgeting** | Recall is quality-first: items are added by fused rank until a **token budget** is exhausted, then assembled into a ready-to-inject context block. |
| **Consolidation ("dreaming")** | A periodic cycle ages working memories, **promotes** frequently-recalled / high-salience episodic memories into durable semantic knowledge, **decays** importance, and **forgets** faint dormant items. |

Everything is driven by an internal **logical clock** (a tick counter), so
behaviour is deterministic — no wall-clock, no flakiness.

## Quick start

```bash
npm install     # only dev deps: typescript + @types/node
npm run build   # tsc -> dist/
npm test        # node:test suite (9 tests)
npm run demo    # end-to-end walkthrough
```

Requires Node.js ≥ 20.

## API in 30 seconds

```ts
import { MemoryEngine } from './src/index.js';

const mem = new MemoryEngine({
  autoConsolidateEvery: 50,            // run a dreaming cycle every 50 writes
  consolidation: { promoteAccessCount: 3 },
});

// Store observations (default tier: "working").
mem.remember('Production DB is Postgres 16 in us-east-1', { importance: 0.8 });
mem.remember('Open incident INC-3391: checkout p99 spiked to 4s', { importance: 0.95 });

// Hybrid recall, budgeted to fit a context window.
const res = mem.recall('why is checkout slow in production?', { tokenBudget: 60 });
console.log(res.context);      // <- inject this into your prompt
console.log(res.usedTokens);   // <= 60

// Exact literal lookup — the BM25 half handles this precisely.
mem.recall('status of INC-3391');

// Distil long-term knowledge on demand.
const report = mem.consolidate();
console.log(report.promotedToSemantic, report.forgotten);
```

## How retrieval works

1. **Lexical rank** — BM25 over the tokenised store.
2. **Semantic rank** — cosine similarity between the query embedding and each
   item's embedding.
3. **Fusion** — Reciprocal Rank Fusion: `score = Σ 1 / (60 + rank_i)`, nudged by
   a small importance prior. RRF fuses on *rank*, sidestepping the fact that
   BM25 scores and cosine similarities live on incomparable scales.
4. **Budgeting** — walk the fused ranking, greedily admitting items whose token
   cost fits the remaining budget; the rest are reported as `dropped`.

## Layout

```
src/
  types.ts          shared types (MemoryItem, tiers, results)
  tokenize.ts       tokeniser + token estimator
  embedding.ts      local deterministic embedder + cosine
  bm25.ts           incremental BM25 lexical index
  retriever.ts      hybrid RRF ranking + context budgeting
  consolidation.ts  the "dreaming" cycle (promote / decay / forget)
  engine.ts         MemoryEngine facade (logical clock)
  index.ts          public exports
demo/demo.ts        runnable end-to-end walkthrough
test/engine.test.ts node:test suite
```

## Scope & honest limits

This is a **reference implementation** built to demonstrate the trend clearly,
not a production datastore. In particular: the embedder is a hashed lexical
proxy (not a learned model), the store is in-memory only (no persistence), and
retrieval is linear over the item set. Swapping in a real embedding model and a
vector index would preserve the same engine API.

## License

MIT
