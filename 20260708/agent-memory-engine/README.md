# agent-memory-engine

A **dependency-free, local-first memory layer for LLM agents**, written in TypeScript.
It implements the three ideas that define the 2026 agent-memory landscape
(MemOS, Zep, MemSearch, EverOS, MemSync):

1. **Hybrid retrieval** — dense vectors **+** BM25 keyword search **+** entity
   overlap, fused with **Reciprocal Rank Fusion (RRF)**.
2. **Temporal invalidation** — stale facts are removed from retrieval but kept
   in an append-only history (audit trail), instead of being hard-deleted.
3. **Causal conflict resolution** — concurrent writes from different replicas
   are detected with a **vector clock** and settled **last-write-wins** on the
   write's origin time, tie-broken deterministically so every replica
   converges on the same value.

Zero runtime dependencies. No API keys, no model download, no network — it runs
fully offline on Node.js ≥ 22.6 using native TypeScript execution.

## Why these three?

Modern agents fail in three characteristic ways when they "remember" things:

| Failure | This engine's answer |
| :-- | :-- |
| Semantic search misses exact identifiers / error codes | BM25 keyword signal |
| Keyword search misses paraphrases | dense-vector signal |
| Both under-weight the *entities* a query is really about | entity-overlap signal |
| Old facts keep resurfacing after they change | temporal invalidation |
| Two agents/replicas edit the same fact and clobber each other | vector-clock LWW |

## Run it

Node ≥ 22.18 executes `.ts` directly. On 22.6–22.17 add `--experimental-strip-types`.

```bash
# full guided walkthrough of all three capabilities
npm run demo
# or: node src/cli.ts demo

# ad-hoc query against the seeded memories
npm run query -- "what platform does Ken deploy to?"
# or: node src/cli.ts query "..."

# tests (11 cases)
npm test
```

## Library usage

```ts
import { MemoryEngine } from "./src/index.ts";

const mem = new MemoryEngine();

// write memories (auto-extracts entities; tags are merged in)
mem.write("user.stack", "Ken builds AI agents in TypeScript on Cloudflare Workers.", {
  node: "agent-A",
  tags: ["profile"],
});

// hybrid retrieval — returns records ranked by fused RRF score,
// with a per-signal breakdown (which of vector/bm25/entity fired, and at what rank)
const hits = mem.retrieve("what platform does the user deploy to?", { topK: 3 });
console.log(hits[0].record.content, hits[0].signals);

// temporal invalidation — the fact leaves retrieval but stays in mem.history
mem.invalidate("user.stack", "user changed platforms");

// causal conflict resolution — two replicas branch from the same observed clock
const base = mem.get("user.stack")?.clock;
mem.write("user.stack", "...edit from replica B...", { node: "B", observed: base, originTime: 50 });
mem.write("user.stack", "...edit from replica C...", { node: "C", observed: base, originTime: 40 });
// newest origin time wins; the loser is recorded in mem.history
```

## Architecture

```
src/
  embed.ts        deterministic local text embedding + cosine (dense signal)
  bm25.ts         incremental Okapi BM25 index (sparse keyword signal)
  entity.ts       entity/keyword extraction + Jaccard overlap (entity signal)
  fusion.ts       Reciprocal Rank Fusion of the three signals
  vectorclock.ts  vector clocks: increment / merge / compare (causal ordering)
  store.ts        MemoryEngine — write / invalidate / retrieve, ties it together
  index.ts        public API
  cli.ts          demo + query CLI
test/
  engine.test.ts  11 unit + integration tests (node:test)
```

### Retrieval pipeline

```
query ─┬─▶ embed()            ─▶ cosine vs each memory ─▶ vector ranking ─┐
       ├─▶ BM25Index.scoreAll ─▶ keyword scores        ─▶ bm25 ranking  ─┼─▶ RRF ─▶ top-K
       └─▶ extractEntities     ─▶ Jaccard overlap       ─▶ entity ranking ┘
```

### Write / conflict pipeline

```
write(key, content, {node, observed?, originTime?})
  no existing version           → created
  observed ⊒ current clock      → updated        (causal fast-forward)
  observed concurrent/behind    → conflict, resolve last-write-wins:
      origin time higher        → won-conflict   (incumbent archived to history)
      origin time lower          → lost-conflict  (challenger archived to history)
      equal origin time          → higher author id wins (deterministic tie-break)
```

## Notes & limitations

- The embedding in `embed.ts` is a **deterministic hashing embedding** (hashed
  word tokens + character trigrams). It keeps the engine self-contained and
  reproducible; it approximates but does not replace a trained sentence
  embedding. Swap `embed()` for a real model (or a `sqlite-vec` / Milvus index)
  without touching the rest of the pipeline — the fusion layer only needs a
  score map per signal.
- Storage is in-memory. `history` is the durable audit log you would persist.
- This is a compact reference implementation of the pattern, not a production
  memory service.

## License

MIT
