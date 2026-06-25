# a2a-agent-mesh

A **dependency-free TypeScript reference implementation of the A2A (Agent2Agent) protocol**,
plus a runnable multi-agent coordination demo.

> A2A is the open standard (now governed under the Linux Foundation) that lets autonomous
> AI agents from different vendors **discover each other, delegate tasks, and coordinate work**
> over JSON-RPC 2.0 / HTTP / SSE. Where **MCP** connects one agent to its *tools*, **A2A**
> connects *agents to agents*. This project implements the core of that protocol from scratch
> using only the Node.js standard library (`node:http`, `node:crypto`).

## What's implemented

| A2A concept | Where |
| :--- | :--- |
| **Agent Card** discovery (`/.well-known/agent-card.json`) | `src/a2a/server.ts`, `src/a2a/types.ts` |
| **JSON-RPC 2.0** transport + standard/A2A error codes | `src/a2a/jsonrpc.ts` |
| Methods: `message/send`, `message/stream`, `tasks/get`, `tasks/cancel` | `src/a2a/server.ts` |
| **Task lifecycle** (`submitted → working → completed/…`) | `src/a2a/taskStore.ts`, `src/a2a/types.ts` |
| **SSE streaming** of status & artifact events | `src/a2a/server.ts` (server), `src/a2a/client.ts` (client) |
| `AgentExecutor` abstraction for writing agents | `src/a2a/executor.ts` |
| Agent **registry / discovery** + skill lookup | `src/registry.ts` |
| **Orchestrator** running an agent-to-agent pipeline | `src/orchestrator.ts` |

Two example agents ship in `src/agents/`:

- **Summarization Agent** (`summarize`) — extractive sentence-ranking summary.
- **Keyword Extraction Agent** (`extract-keywords`) — frequency-ranked keywords.

Both are deterministic stand-ins for an LLM. To make them production-grade, replace the
core function (`summarize()` / `extract()`) with a real model call — **the A2A surface stays
identical**, which is exactly the point of the protocol.

## Requirements

- **Node.js ≥ 20** (uses the built-in test runner and global `fetch`/`ReadableStream`)
- TypeScript (a dev dependency) for the build

## Install & run

```bash
npm install        # installs TypeScript (the only dependency)

# End-to-end demo: boots two agents, discovers them, runs a pipeline
npm run demo

# Run the test suite (build + node:test)
npm test
```

### Expected demo output (abridged)

```
Discovered agents via Agent Cards:
• Summarization Agent @ http://127.0.0.1:xxxxx  [summarize]
• Keyword Extraction Agent @ http://127.0.0.1:xxxxx  [extract-keywords]

  [Summarize] working — Ranking sentences…
  [Summarize] artifact "summary" produced
  [Keywords]  working — Scanning text for salient terms…
  [Keywords]  artifact "keywords" produced

Pipeline results (agent-to-agent hand-off):
▸ Summarization Agent  (skill: summarize) …
▸ Keyword Extraction Agent  (skill: extract-keywords) …
```

## Poke a single agent with `curl`

```bash
npm run serve -- summary 41241      # or: keyword 41242
```

Fetch its Agent Card:

```bash
curl http://127.0.0.1:41241/.well-known/agent-card.json
```

Send it a message (`message/send`):

```bash
curl -s http://127.0.0.1:41241/ -H 'content-type: application/json' -d '{
  "jsonrpc":"2.0","id":"1","method":"message/send",
  "params":{"message":{"kind":"message","role":"user","messageId":"m1",
    "parts":[{"kind":"text","text":"Your text to summarize goes here."}]}}}'
```

Stream a message (`message/stream`, Server-Sent Events):

```bash
curl -N -s http://127.0.0.1:41241/ -H 'content-type: application/json' -d '{
  "jsonrpc":"2.0","id":"1","method":"message/stream",
  "params":{"message":{"kind":"message","role":"user","messageId":"m1",
    "parts":[{"kind":"text","text":"Stream this."}]}}}'
```

## Architecture

```
                    ┌────────────────────┐
                    │    Orchestrator    │  runPipeline(input, steps)
                    └─────────┬──────────┘
                              │ uses
                    ┌─────────▼──────────┐
                    │   AgentRegistry    │  discover() → Agent Cards
                    └──┬──────────────┬──┘
            discovers  │              │  discovers
        ┌──────────────▼───┐    ┌─────▼─────────────┐
        │  A2AClient       │    │  A2AClient        │
        │  (JSON-RPC/SSE)  │    │  (JSON-RPC/SSE)   │
        └───────┬──────────┘    └─────────┬─────────┘
        message/stream                message/stream
        ┌───────▼──────────┐    ┌─────────▼─────────┐
        │  A2AServer       │    │  A2AServer        │
        │  + SummaryAgent  │    │  + KeywordAgent   │
        │  (AgentExecutor) │    │  (AgentExecutor)  │
        └──────────────────┘    └───────────────────┘
```

Each agent is an ordinary HTTP server. The orchestrator never imports an agent's code — it
only knows the protocol. That is the whole promise of A2A: **swap, add, or relocate agents
without touching the coordinator.**

## Writing your own agent

```ts
import { A2AServer, type AgentExecutor, type RequestContext } from "./a2a/index.js";

class TranslateAgent implements AgentExecutor {
  async execute(ctx: RequestContext) {
    ctx.status("working", "Translating…");
    const out = await translate(ctx.text);          // your model call here
    ctx.artifact("translation", [{ kind: "text", text: out }]);
    ctx.complete("completed");
  }
}

const server = new A2AServer({ card: /* AgentCard */, executor: new TranslateAgent() });
await server.listen(41243);
```

## License

MIT
