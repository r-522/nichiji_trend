# flatdom-pageagent

A **zero-dependency, in-page GUI-agent core** written in **TypeScript**.

It implements — from scratch, with no external runtime dependencies — the
technique behind **[Alibaba Page Agent](https://github.com/alibaba/page-agent)**
(the JavaScript in-page GUI agent that went viral on GitHub Trending in early
July 2026):

> **DOM dehydration** → a compact **FlatDomTree** text map → a **ReAct
> (Observe → Think → Act)** loop that lets a *text-only* LLM drive a web
> interface with natural language, **without screenshots**.

The whole thing runs offline and deterministically (no API keys, no network,
no browser) by shipping a small virtual DOM and a rule-based planner, while
exposing the exact adapter shape you'd use to plug in a real model
(Qwen / GPT / Claude / a local Ollama model).

---

## The idea in one screen

Most computer-use agents screenshot the page and ask a **multi-modal** model to
"see" it. Page Agent's insight is that a web page is *already text* — the DOM —
so you can skip the pixels entirely:

```
                    ┌──────────────── PageAgent (ReAct loop) ────────────────┐
                    │                                                        │
   live DOM ─────►  │  OBSERVE            THINK               ACT            │
 (virtual here)     │  dehydrate()  ──►   Planner.plan()  ──► controller.act │
                    │  → FlatDomTree      → one Action         → mutate DOM   │
                    │                                                        │
                    └────────────────────────▲───────────────────┬─────────┘
                                              └─── observation ────┘
```

**DOM dehydration** scans the DOM, keeps only what matters (interactive
controls + landmarks), and gives every interactive element a stable integer
**index**, plus a **role** and a **label**. Serialized, that becomes the compact
map the model reads:

```
    heading "Welcome back"
[0] textbox "Username" (empty)
[1] textbox "Password" (empty)
[2] checkbox "Remember me" (unchecked)
[3] button "Sign in"
```

The integer `index` is the whole contract: the model replies `click #3` and
`PageController` knows exactly which live element that is — no CSS selectors, no
pixel coordinates, no screenshots.

---

## Quick start

```bash
npm install      # dev-only: typescript + @types/node
npm run build    # tsc -> dist/
npm test         # 15 unit + end-to-end tests

# See the dehydrated page a model would read:
node dist/src/cli.js tree login

# Drive a page with natural language (offline, deterministic):
node dist/src/cli.js run login "log in as alice with password wonderland and check remember me then click Sign in"

# Run every sample end-to-end:
npm run demo
```

### Example run

```
$ node dist/src/cli.js run login "log in as alice with password wonderland and check remember me then click Sign in"

initial page:
        heading "Welcome back"
    [0] textbox "Username" (empty)
    [1] textbox "Password" (empty)
    [2] checkbox "Remember me" (unchecked)
    [3] button "Sign in"

  • step 1: type "alice" into #0        think: Field "Username" should be "alice".
  • step 2: type "wonderland" into #1   think: Field "Password" should be "wonderland".
  • step 3: check #2                    think: Toggle "Remember me" to checked.
  • step 4: click #3                    think: Click "Sign in" to proceed.
  • step 5: finish

result: finished
final page status: signed in as alice (remembered)
```

---

## Architecture

| File | Role in the loop | Responsibility |
| :--- | :--- | :--- |
| `src/dom.ts` | — | Tiny virtual DOM (`VElement`/`VDocument`) mirroring browser DOM props, so the dehydration logic reads like the real thing. |
| `src/dehydrate.ts` | **Observe** | `dehydrate()` → `FlatDomTree` (index + role + label + state); `serialize()` → the compact text map. **The core technique.** |
| `src/actions.ts` | — | The action vocabulary: `click`, `type`, `check`, `select`, `scroll`, `finish`, `fail`. |
| `src/controller.ts` | **Observe / Act** | `PageController`: `observe()` dehydrates; `act()` resolves an index back to a live element and mutates the DOM like a real user. |
| `src/planner.ts` | **Think** | `Planner` interface + offline `RuleBasedPlanner` + real `LLMPlanner` adapter (prompt build + JSON parse). |
| `src/agent.ts` | loop | `PageAgent`: the Observe → Think → Act loop with a `maxSteps` guard. |
| `src/samples.ts` | — | Three realistic pages (login / todo / settings) with real button behaviour. |
| `src/cli.ts` | — | `demo` / `pages` / `tree` / `run` commands. |

### Why the index-based contract is robust

Because `PageController.act()` **re-dehydrates before every action**, indices
always match the most recent observation. If the page changes between turns
(a submit clears a field, a new item appears), the next `observe()` reflects it
and the planner reacts — exactly the property that makes a real agent resilient.

---

## Plugging in a real LLM

The offline demo uses the synchronous `RuleBasedPlanner`. To use a real model,
implement a single text-in/text-out function and hand it to `LLMPlanner`:

```ts
import { PageAgent } from "./agent.js";
import { PageController } from "./controller.js";
import { LLMPlanner } from "./planner.js";

const planner = new LLMPlanner(async (prompt) => {
  // call any text-only model — Qwen, GPT, Claude, local Ollama…
  const res = await myModel.complete(prompt);
  return res; // must contain {"thought":..., "action":{...}}
});

const agent = new PageAgent(controller, planner); // same loop, async plan()
await agent.run("book the 9am slot and confirm");
```

`buildPrompt()` renders the `SYSTEM_PROMPT` + task + history + the FlatDomTree
text, and `parseDecision()` robustly extracts the first JSON action from a noisy
reply (degrading to a `fail` action rather than throwing). `PageAgent` awaits
`plan()`, so sync and async planners share the identical loop.

---

## Testing

```bash
npm test
```

- `test/dehydrate.test.ts` — indexing, role/label inference, hidden-subtree
  pruning, `byIndex` resolution, serialization, disabled flags.
- `test/agent.test.ts` — the NL grammar parser, three end-to-end sample runs,
  idempotent (observation-driven) field filling, graceful error handling,
  the `maxSteps` guard, and robust LLM-reply JSON parsing.

15 tests, all green, no network.

---

## Relationship to Alibaba Page Agent

This is an **independent, educational re-implementation of the core concepts**
(DOM dehydration, FlatDomTree, the perceive/plan/act loop) — not a fork and not
a drop-in replacement. The real project runs against a genuine browser DOM,
ships a production DOM-dehydration pipeline, and includes a UI overlay. Here we
trade the browser for a virtual DOM so the *idea* is fully runnable and testable
in a few hundred lines of dependency-free TypeScript.

MIT licensed.
