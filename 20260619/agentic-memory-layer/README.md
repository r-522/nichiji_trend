# agentic-memory-layer

A small, **dependency-free, fully offline** implementation of an **AI agent memory
layer** — the 2026 "context engineering" pattern where memory is treated as a
first-class architectural component separate from the model's context window.

> Trend date (JST): **2026-06-19** · Language: **TypeScript (Node.js)**
> Trend topic: **Agentic Memory / Context Engineering**

## Why this exists

In 2026 the bottleneck for AI agents shifted from *model capability* to
*context quality*. The emerging discipline of **context engineering** treats the
information you feed a model as a system with its own lifecycle:

```
Extract  ->  Store  ->  Consolidate  ->  Retrieve  ->  Inject
  |           |            |               |             |
 mine facts  vector     UPDATE vs ADD   hybrid search  compact
 from turns  index      (dedup memory)  (sem+kw+ent)   memory block
```

This repo implements that whole loop in plain TypeScript with **no network calls,
no API keys, and no third-party runtime dependencies**, so it runs anywhere.

## Quick start

```bash
cd agentic-memory-layer

# Run the demo (downloads tsx on first run if not cached)
npx tsx src/demo.ts          # or: npm run demo

# Run the test suite
npx tsx --test test/*.test.ts   # or: npm test

# Optional: typecheck / build to dist/
npx tsc -p tsconfig.json --noEmit
```

## API at a glance

```ts
import { MemoryLayer } from "./src/index.js";

const memory = new MemoryLayer();
const scope = { userId: "u_hiro", agentId: "assistant" };

// 1. EXTRACT + STORE + CONSOLIDATE from a conversation
memory.add(
  [
    { role: "user", content: "My name is Hiro and I prefer TypeScript over Python." },
    { role: "user", content: "I love filter coffee." },
  ],
  scope,
);

// 2. RETRIEVE the most relevant memories for a new turn (hybrid scoring)
const hits = memory.search("what language does the user like?", scope);

// 3. INJECT a compact memory block into the next model prompt
const contextBlock = memory.buildContext("user preferences", scope);
```

## How each stage works

| Stage | File | What it does |
| :--- | :--- | :--- |
| **Embed** | `src/embedding.ts` | Deterministic hashed bag-of-words vectors (FNV-1a) + cosine similarity. Stands in for a hosted embedding model so the app stays offline. |
| **Extract** | `src/extractor.ts` | Heuristic fact mining from user turns: splits clauses, classifies `identity` / `preference` / `fact` / `event`, pulls entities. |
| **Store** | `src/store.ts` | In-memory vector store with `user / session / agent` scope filtering (stands in for pgvector/Qdrant). |
| **Consolidate** | `src/memory.ts` | On `add`, compares each candidate to existing memories: very similar → **SKIP** (reinforce), same-topic → **UPDATE**, otherwise → **ADD**. Prevents memory bloat. |
| **Retrieve** | `src/memory.ts` | Hybrid re-ranking that blends semantic similarity, keyword (Jaccard) overlap, and entity overlap. |

## Consolidation thresholds

`MemoryLayer` accepts options to tune behaviour:

```ts
new MemoryLayer({
  consolidateThreshold: 0.82, // >= this similarity → UPDATE existing memory
  duplicateThreshold: 0.985,  // >= this similarity → SKIP (just reinforce)
  topK: 5,
  weights: { semantic: 0.6, keyword: 0.25, entity: 0.15 },
});
```

This keeps token usage low and retrieval precise — surfacing only the most
relevant facts, which is exactly the goal of context engineering.

## Project layout

```
agentic-memory-layer/
├── src/
│   ├── types.ts        # shared types
│   ├── embedding.ts    # offline embeddings + cosine
│   ├── extractor.ts    # conversation -> candidate memories
│   ├── store.ts        # scoped in-memory vector store
│   ├── memory.ts       # MemoryLayer orchestrator (the core)
│   ├── index.ts        # public exports
│   └── demo.ts         # runnable end-to-end demo
├── test/
│   └── memory.test.ts  # node:test suite
├── package.json
├── tsconfig.json
└── README.md
```

## Notes & limitations

- The hashed embedding is intentionally simple. It captures lexical/semantic
  overlap well enough to demonstrate consolidation and retrieval, but it is not a
  substitute for a real embedding model in production — swap `src/embedding.ts`
  for a hosted embedder and `src/store.ts` for a real vector DB to productionize.
- Everything is in-memory; persistence is out of scope for this demo.

## License

MIT
