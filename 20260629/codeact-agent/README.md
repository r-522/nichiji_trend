# codeact-agent

A minimal **code-as-action (CodeAct)** agent runtime in **TypeScript**.

The agent's action space is *executable JavaScript*, not a JSON tool-call schema.
On each turn the model writes a small code snippet; the snippet runs in a
persistent sandbox where the tools are exposed as ordinary functions; the output
becomes the next observation. The loop repeats until the model calls
`final_answer(...)`.

This mirrors the design popularised by Hugging Face **smolagents** and the
**CodeAct** paper — the agent-runtime shift that was trending across the dev
community in June 2026. Writing code instead of filling JSON schemas is more
expressive (loops, composition, intermediate variables in one action) and has
been reported to lift task success by roughly 20% over JSON tool-calling.

> See [`../readme.md`](../readme.md) for the trend research and sources.

## Why code-as-action?

| | JSON tool-calling | Code-as-action (this repo) |
| :-- | :-- | :-- |
| One action can… | call **one** tool with fixed fields | call many tools, loop, filter, compute |
| Composition | the orchestrator stitches calls | the model expresses it in code |
| State between steps | must be threaded back in by the host | lives in the persistent interpreter (`memory`) |
| Expressiveness | bounded by the schema | bounded by the language |

## The loop

```
            ┌──────────────────────────────────────────────┐
 task ─▶ LLM │ thought + ```js … ``` │ ─▶ extract code ─▶ sandbox.execute
            └──────────────────────────────────────────────┘        │
                  ▲                                                   │
                  │            observation (logs / error)            ▼
                  └───────────────────────────────────────────  console output
                                                                + persistent `memory`
   … until final_answer(value)
```

## Run it

Requires **Node ≥ 22.18** (runs the TypeScript directly via type-stripping — no
build step needed).

```bash
# Offline scripted demo — no API key required:
node src/index.ts

# Drive a real model (any OpenAI-compatible endpoint):
LLM_API_KEY=sk-... LLM_MODEL=gpt-4o-mini node src/index.ts "your task here"

npm test          # unit tests (node:test)
npm run typecheck # tsc --noEmit  (needs: npm install)
npm run build     # emit JS to dist/
```

The offline demo uses `MockCodeActLLM`, a scripted backend that returns a fixed
3-step plan so the full loop is reproducible without network access. Set
`LLM_API_KEY` (and optionally `LLM_BASE_URL`, `LLM_MODEL`) to switch to a live
model automatically.

## Layout

```
src/
  types.ts     shared interfaces (LLM, ToolSpec, AgentStep, …)
  sandbox.ts   node:vm execution context: tool injection, captured output,
               persistent `memory`, final_answer signal, sync timeout
  tools.ts     the offline toolset (webSearch / getRepo / listTopics)
  llm.ts       MockCodeActLLM (scripted) + HttpLLM (OpenAI-compatible)
  agent.ts     buildSystemPrompt + the think→code→execute→observe loop
  index.ts     CLI entry point
examples/      embedding the agent programmatically
test/          node:test unit tests for the sandbox and the agent
```

## Writing your own tools

A tool is just a named function plus prompt metadata:

```ts
const tool: ToolSpec = {
  name: "getRepo",
  signature: "getRepo(name: string): RepoRecord | null",
  description: "Fetch the full record for one repository.",
  fn: (name) => db.lookup(String(name)),
};
```

Anything you list in the toolset becomes a global the model can call from its
code. Tools may be `async` — actions run inside an async context and may `await`.

## Security

`node:vm` is a **scoping** layer, not a hardened security boundary: the context
shares the host realm and a determined payload can escape it (the same caveat
smolagents documents for its `LocalPythonExecutor`). The sandbox here is
deny-by-default — `require`, `process`, `globalThis`, `module` and `fetch` are
**not** in scope — and applies a synchronous `timeout`, but that timeout cannot
interrupt async work. **For untrusted code, run actions in a real isolate**
(separate process / worker thread / container, or a hosted sandbox such as E2B).

## License

MIT
