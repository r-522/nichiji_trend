# context-forge

An **offline, dependency-free Agentic-RAG & Context-Engineering engine** written in
**TypeScript**. It demonstrates the retrieval stack that became the 2026 baseline:
hybrid retrieval, an iterative *plan → retrieve → critique → refine* agent loop, and
token-budget context packing — all runnable with **only Node.js** (no `npm install`,
no API keys, no network).

> Trend context for 2026-06-22 (JST): *"Agentic RAG is the new baseline; context
> engineering shifts from component hacks to full system design."* See
> [`../readme.md`](../readme.md) for the trend research and sources.

## Why it exists

Naive RAG = *retrieve once → stuff everything into the prompt → generate*. That
overflows the context window, invites **context rot**, and still misses evidence.
`context-forge` implements the modern alternative as a small, readable codebase you
can actually run and step through.

## Architecture

```
              ┌──────────────────────── AgenticRag.run() ───────────────────────┐
  query  ──▶  │  plan ─▶ hybrid retrieve ─▶ critique (coverage?) ─┐             │
              │    ▲                                               │ gaps remain │
              │    └───────────────── refine sub-queries ◀─────────┘             │
              │                         │ coverage met / no gaps                 │
              │                         ▼                                        │
              │           pack into token budget (knapsack + dedup)              │
              └─────────────────────────┬────────────────────────────────────────┘
                                        ▼
                       engineered context + grounded answer
```

| Module | Responsibility |
| :--- | :--- |
| `src/tokenizer.ts` | Token estimation + term extraction (stopword filtering) |
| `src/embedding.ts` | Deterministic dense vectors via the hashing trick + cosine |
| `src/bm25.ts` | Okapi BM25 sparse lexical index |
| `src/retriever.ts` | **Hybrid** dense+sparse retrieval fused with Reciprocal Rank Fusion |
| `src/chunker.ts` | Sentence-aware chunking with overlap |
| `src/contextBudget.ts` | Token-budget knapsack packer + near-duplicate dedup |
| `src/agent.ts` | Agentic loop: planner, critic (coverage), refiner, synthesizer |
| `src/knowledgeBase.ts` | Small self-referential corpus about these very trends |
| `src/index.ts` | CLI that prints a transparent trace of the whole run |

## Run it

Requires **Node.js ≥ 22.6** (uses native `--experimental-strip-types` to run
TypeScript directly — no build step, no dependencies).

```bash
# Run the built-in demo queries
npm start

# Ask your own question
node --experimental-strip-types src/index.ts "How does agentic RAG reduce hallucination?"

# Run the test suite (Node's built-in runner)
npm test
```

## What to look for in the output

- **Iterations** — the agent only loops again when the critic reports uncovered
  query terms (residual *gaps*); it stops early once coverage clears the target.
- **`via dense+bm25`** — which retriever(s) surfaced each chunk, for explainability.
- **Budget line** — `used/available tokens` and how many chunks were *dropped*,
  making the context-engineering decision fully auditable.

## Design notes / honest limitations

- The embeddings are a **hashing trick**, not a neural model — chosen so the demo is
  100% offline and reproducible. The hybrid/RRF/budgeting plumbing is identical to a
  production stack; swap `embed()` for an on-device SLM embedder to go real.
- There is **no LLM** in the loop, so the "answer" is an *extractive* synthesis of the
  highest-value grounded sentences. The point of the project is the **context** that
  would be handed to a model, and proving it is correct and well-grounded.

## License

MIT
