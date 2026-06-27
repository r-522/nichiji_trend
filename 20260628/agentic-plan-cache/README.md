# agentic-plan-cache

A zero-dependency **TypeScript** implementation of **Agentic Plan Caching (APC)** —
test-time memory that makes LLM agents faster and cheaper by **caching plan
templates instead of final answers**.

> Trend of the day (JST 2026-06-28): with AI agents going mainstream in 2026,
> the bottleneck shifted from "can it work" to "can it run cheaply and fast".
> APC (arXiv:2506.14852, NeurIPS 2025) reports **~50% cost** and **~27% latency**
> reductions by reusing structured plan templates across semantically similar
> tasks. See [`../readme.md`](../readme.md) for the full trend write-up.

## The idea in one picture

```
            ┌─────────────── new task ───────────────┐
            │ "weather in Osaka and summarize it"     │
            └────────────────────┬────────────────────┘
                                 ▼
                    ┌─────────────────────────┐
                    │  PlanCache.match()       │   keyword (Jaccard)
                    │  hybrid similarity score │ + semantic (cosine)
                    └───────────┬──────────────┘
                  hit ╱          ╲ miss
                     ▼            ▼
        ┌───────────────────┐   ┌──────────────────────────┐
        │ adaptTemplate()   │   │ Planner.plan()  (EXPENSIVE)│
        │ bind {slot0}=osaka│   │ → steps + entities         │
        │ ~150 tok, ~110ms  │   │ → store template for reuse │
        └───────────────────┘   └──────────────────────────┘
```

Instead of caching the **answer** (which is unsafe for agents whose output
depends on live data), APC caches the **plan skeleton**:

```
task   : "weather in {slot0} and summarize it"      ← template (slots, not values)
steps  : web_search "weather forecast {slot0} ..."
         summarize  "concise weather briefing for {slot0}"
```

A new same-intent task is matched by keywords + semantics, its variable parts
are inferred (`{slot0}=osaka`), and the template is filled in by a cheap
"lightweight model" step — skipping the costly planner entirely.

## How it maps to the APC paper

| APC step | Where it lives |
| :-- | :-- |
| **Extract** structured plan templates | `src/template.ts` → `extractTemplate()` |
| **Store** with keywords | `src/cache.ts` → `PlanCache.store()` |
| **Match** by keyword extraction (+ semantic) | `src/keywords.ts`, `src/embedding.ts`, `PlanCache.match()` |
| **Adapt** template with a lightweight model | `src/template.ts` → `adaptTemplate()` |
| **Reuse** to cut cost/latency | `src/agent.ts` → `CachedAgent` + metrics |

The semantic signal uses a local, deterministic feature-hashing embedding so the
whole project runs **offline with no API keys**. Swap in a real embedding model
and a real `Planner` (e.g. Claude) for production.

## Run it

```bash
cd 20260628/agentic-plan-cache
npm install      # only dev deps: typescript + @types/node
npm run demo     # build + run the end-to-end demo
npm test         # build + run the unit tests (node:test)
```

### Example demo output (abridged)

```
[MISS] What is the weather in Tokyo and summarize it      cost=1470 tok  latency=935 ms
[HIT ] What is the weather in Osaka and summarize it      cost= 150 tok  latency=110 ms  via tpl-0 (score 0.78)
[HIT ] Get the stock price of Nvidia and summarize        cost= 150 tok  latency=110 ms  via tpl-1 (score 0.83)
...
  hit rate : 50.0%
  cost     : 9540 / 17544 tok  → saved 45.6%
  latency  : 6180 / 11172 ms   → saved 44.7%
```

Exact figures track the workload's hit rate; the paper's ~50%/27% are averages
over real agent benchmarks.

## Plugging in a real LLM planner

```ts
import { CachedAgent, PlanCache, Planner, PlannerResult } from "agentic-plan-cache";

class ClaudePlanner implements Planner {
  async plan(task: string): Promise<PlannerResult> {
    // call your model, return { steps, entities, costTokens, latencyMs }
  }
  estimate(task: string) {
    return { costTokens: 1200, latencyMs: 800 }; // rough baseline for accounting
  }
}

const agent = new CachedAgent(new ClaudePlanner(), new PlanCache());
const r = await agent.run("What is the weather in Osaka and summarize it");
console.log(r.cacheHit, r.plan, agent.metrics());
```

## Project layout

```
src/
  types.ts       shared data shapes
  keywords.ts    tokenisation, stop-words, keyword extraction, Jaccard
  embedding.ts   local feature-hashing embedding + cosine similarity
  template.ts    template extraction, slot binding, adaptation  (APC core)
  cache.ts       PlanCache: hybrid matcher, store, LRU eviction
  planner.ts     Planner interface + offline MockPlanner
  agent.ts       CachedAgent: wiring + cost/latency metrics
examples/demo.ts end-to-end demonstration
test/            node:test unit tests
```

## Design notes

- **Keyword-first matching.** Per the APC paper, keyword overlap (Jaccard) is the
  primary signal (weight 0.6 by default); the semantic embedding breaks ties and
  adds fuzziness. Tune via `new PlanCache({ threshold, keywordWeight })`.
- **Structural guard.** A candidate is only a *hit* if its template can actually
  bind its slots to the new task (`inferBindings`). This prevents returning a
  plan whose shape doesn't fit — the failure mode that makes naive semantic
  caching unsafe for agents.
- **Conservative by design.** Intents that share very few keywords (e.g. a thin
  "restaurants" intent) are treated as misses rather than risking a wrong reuse —
  trading some hit rate for correctness.

## License

MIT
