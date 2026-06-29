# tokengov

An **LLM token-cost governance gateway** — a practical answer to 2026's
*"tokenmaxxing"* crisis, where internal leaderboards rewarded burning tokens and
companies (Meta, Uber, Amazon, Salesforce) blew through their AI budgets.

`tokengov` does the three things the post-tokenmaxxing playbook says matter:

1. **Complexity-based model routing** — default routine work to a cheap tier,
   escalate to frontier reasoning *only when needed*. (Reported: ~85% cost cut,
   ~95% quality retained.)
2. **Hard per-principal budgets** — a runaway agent can't torch a team's month.
3. **Cost-per-accepted-task accounting** — the metric that actually matters
   (dollars per merged PR / shipped feature), not raw token volume.

Zero runtime dependencies. Runs directly on Node 22.6+ via native TypeScript
type-stripping — no build step, no network access.

## Quickstart

```bash
# Run the built-in demo
node --experimental-strip-types src/cli.ts
# …or: npm start

# Run a workload file
node --experimental-strip-types src/cli.ts examples/workload.json
# …or: npm run demo

# Run the test suite (Node built-in runner, 16 tests)
node --experimental-strip-types --test tests/tokengov.test.ts
# …or: npm test

# Optional: full type-check (needs `npm i` for the TypeScript dev dep)
npm run typecheck
```

## How routing works

Each request is scored for difficulty from cheap, transparent signals:

| Signal | Effect |
| :--- | :--- |
| Prompt length | longer ⇒ harder (saturates ~2k tokens) |
| Hard-task keywords (`refactor`, `prove`, `architecture`, `concurrency`, …) | +0.40 |
| Easy-task keywords (`list`, `format`, `translate`, `summarize`, …) | −0.20 |
| `requiresTools` | +0.15 |
| `difficultyHint` (caller-supplied 0–1) | blended in |

The score maps to the cheapest tier expected to clear the quality bar:

| Difficulty | Tier | Model | $/1M in | $/1M out |
| :--- | :--- | :--- | ---: | ---: |
| `< 0.30` | nano | nano-1 | 0.04 | 0.20 |
| `< 0.60` | small | small-1 | 0.80 | 4.00 |
| `< 0.85` | medium | medium-1 | 3.00 | 15.00 |
| `≥ 0.85` | frontier | frontier-1 | 36.00 | 180.00 |

Output is priced at 5× input throughout — mirroring 2026 frontier pricing, where
the cheapest-to-priciest spread is roughly 4,500×.

If the routed model's output quality lands below `qualityTarget`, the governor
escalates one tier and retries — but only while the budget allows. The budget is
a **hard ceiling**: a call that would exceed a principal's monthly limit is
blocked outright (warning fires above 90% utilization).

## Library use

```ts
import { Governor, BudgetGuard } from "./src/index.ts";

const budget = new BudgetGuard();
budget.register("platform-team", 20); // $20/month
const gov = new Governor({ budget, qualityTarget: 0.8 });

const res = await gov.submit({
  taskId: "PR-482",
  principal: "platform-team",
  prompt: "Translate the onboarding email to Japanese.",
});
console.log(res.finalTier, res.costUsd); // -> nano  0.00001

// later, when the PR merges (or doesn't):
gov.recordOutcome("platform-team", "PR-482", true);
```

Swap the offline `MockProvider` for a real client (Anthropic, OpenAI, a local
GLM-5.2 server, …) by implementing the `LlmProvider` interface.

## Project layout

```
src/
  pricing.ts     model catalog + token-cost arithmetic
  tokenizer.ts   dependency-free token estimator
  router.ts      complexity scoring -> tier selection
  budget.ts      per-principal ledger + hard budget enforcement
  provider.ts    LlmProvider interface + deterministic offline mock
  governor.ts    routing + escalation + accounting (main entry point)
  report.ts      vanity token leaderboard vs. cost-per-accepted-task scoreboard
  cli.ts         workload runner
  index.ts       library exports
tests/           node:test suite (16 tests)
examples/        sample workload JSON
```

## License

MIT
