# a2a-agent-mesh

A dependency-free **TypeScript** implementation of the **A2A (Agent2Agent) Protocol**,
plus a runnable multi-agent orchestration demo.

A2A is the open standard (v1.0 shipped April 2026, now governed by the Linux
Foundation) that lets independent AI agents — built by different teams, in
different languages, on different stacks — **discover each other and delegate
work** to one another. This project implements the JSON-RPC transport of A2A
from scratch, using only Node's built-in `http` module (no runtime deps), so
the whole protocol fits in a few readable files.

## What's inside

| Piece | File | Role |
| :--- | :--- | :--- |
| Spec types | `src/types.ts` | `AgentCard`, `Task`, `Message`, `Part`, `Artifact`, `TaskState` |
| JSON-RPC | `src/jsonrpc.ts` | JSON-RPC 2.0 envelope + A2A error codes |
| Server | `src/server.ts` | Serves the Agent Card + handles `message/send`, `tasks/get`, `tasks/cancel` |
| Client | `src/client.ts` | Discovers an agent via its card and calls it over A2A |
| Executor | `src/executor.ts` | `AgentExecutor` interface + `TaskUpdater` (emits artifacts / drives state) |
| Specialists | `src/agents/{math,translate,summarize}Agent.ts` | Real, deterministic skills (no API keys needed) |
| Orchestrator | `src/agents/orchestratorAgent.ts` | An agent that routes sub-tasks to specialists **over A2A** |
| Demo | `src/demo.ts` | Boots the whole mesh and runs an end-to-end scenario |

### The mesh

```
client ──▶ Orchestrator Agent ──▶ Math Agent        (skill: arithmetic)
                              ├──▶ Translate Agent   (skill: translate)
                              └──▶ Summarize Agent   (skill: summarize)
```

Every arrow is a genuine A2A call: Agent Card discovery at
`/.well-known/agent-card.json`, then a JSON-RPC `message/send` over HTTP. The
orchestrator is simultaneously an **A2A server** (to its client) and an **A2A
client** (of the specialists) — the exact interoperability pattern the protocol
exists to enable.

## Requirements

- **Node.js ≥ 22.6** — the sources run directly via native TypeScript
  type-stripping. **No `npm install` is required to run the demo or tests.**

## Run it

```bash
# End-to-end demo (boots 4 agents on random ports, runs a compound request)
node --experimental-strip-types src/demo.ts
#   or: npm run demo

# Protocol conformance tests (8 tests, Node's built-in runner)
node --experimental-strip-types --test test/protocol.test.ts
#   or: npm test

# Optional strict type-check (requires: npm install)
npm run typecheck
```

### Example output

```
 Agent discovery (/.well-known/agent-card.json)
  • Math Agent         skills=[arithmetic]  http://127.0.0.1:34697/
  • Translate Agent    skills=[translate]  http://127.0.0.1:43743/
  • Summarize Agent    skills=[summarize]  http://127.0.0.1:35069/

 Compound request → Orchestrator (delegates over A2A)
  [step-math]       80
  [step-translate]  こんにちは世界その未来のエージェント
  [step-summarize]  The A2A protocol lets independent agents talk. Agents
                    discover each other via Agent Cards and delegate work using JSON-RPC.
```

## Talk to an agent by hand

Boot one agent, then hit it with plain `curl`:

```bash
# 1. Discover the Agent Card
curl -s http://127.0.0.1:PORT/.well-known/agent-card.json | jq

# 2. Send a message (JSON-RPC 2.0)
curl -s http://127.0.0.1:PORT/ -H 'content-type: application/json' -d '{
  "jsonrpc": "2.0",
  "id": "1",
  "method": "message/send",
  "params": {
    "message": {
      "role": "user",
      "messageId": "m1",
      "parts": [{ "kind": "text", "text": "2 + 3 * 4" }]
    }
  }
}' | jq '.result.artifacts[0].parts'
```

## Protocol coverage

- ✅ Agent Card discovery (`GET /.well-known/agent-card.json`)
- ✅ `message/send` — create a task, run the executor, return the terminal `Task`
- ✅ Task continuation (send a follow-up `message` with an existing `taskId`)
- ✅ `tasks/get` (with optional `historyLength`)
- ✅ `tasks/cancel` (rejects tasks already in a terminal state)
- ✅ Full `TaskState` lifecycle: `submitted → working → completed | failed | canceled`
- ✅ `TextPart` / `DataPart` / `FilePart` content parts and `Artifact`s
- ✅ JSON-RPC 2.0 error semantics (`MethodNotFound`, `InvalidParams`, `TaskNotFound`, …)
- ⚪ Streaming (`message/stream` / SSE) and push notifications are intentionally
  out of scope for this compact reference.

## Extend it

Add a new agent in three steps:

1. Write an `AgentExecutor` whose `execute(ctx)` emits artifacts via `ctx.updater`.
2. Describe it with an `AgentCard` (name, skills, tags).
3. `new A2AServer(card, executor).start(port)` — and register a client of it with
   the orchestrator.

## License

MIT
