# a2a-agent-mesh

A **zero-dependency TypeScript** implementation of the **Agent2Agent (A2A) protocol** —
the open standard (originally from Google, April 2025; now a Linux Foundation
project with 150+ backing organizations and version 0.3.x in 2026) that lets
independent AI agents **discover** and **delegate work to** each other.

This project implements the protocol's core surface from scratch — no
`@a2a-js/sdk`, no web framework — using only Node's built-in `http` module and
native TypeScript type-stripping (Node ≥ 22.6). It runs with plain `node
file.ts`, no build step.

## What A2A actually is

| Concept | This repo |
| :--- | :--- |
| **Agent Card** at `/.well-known/agent-card.json` | `src/types.ts` (`AgentCard`), served by `A2AServer` |
| **JSON-RPC 2.0** methods `message/send`, `message/stream`, `tasks/get`, `tasks/cancel` | `src/server.ts` |
| **Task** lifecycle (`submitted → working → completed / canceled / failed`) | `src/types.ts`, `src/taskStore.ts` |
| **Message / Part / Artifact** structures | `src/types.ts` |
| **SSE streaming** of `status-update` / `artifact-update` events | `src/server.ts` + `src/client.ts` |
| **Agent-to-agent delegation** (an agent that is also a client) | `src/agents/orchestratorAgent.ts` |

## Architecture

```
                       A2AClient (streamMessage)
                                │  JSON-RPC / SSE
                                ▼
        ┌─────────────────────────────────────────┐
        │  Orchestrator Agent  (A2AServer)         │
        │  — is ALSO an A2AClient —                │
        └───────────────┬──────────────┬──────────┘
             delegate    │              │  delegate
          message/send   ▼              ▼  message/send
        ┌──────────────────┐   ┌────────────────────┐
        │ Translator Agent │   │  Text-Stats Agent  │
        │   (A2AServer)    │   │    (A2AServer)     │
        └──────────────────┘   └────────────────────┘
```

The orchestrator receives a task, **discovers** its two peers by fetching their
Agent Cards, then **delegates** sub-tasks to them over the wire and composes
the results — the defining pattern A2A standardizes.

## Layout

```
src/
  types.ts                 A2A protocol types + error codes
  util.ts                  id/message helpers (no deps)
  taskStore.ts             in-memory Task store; folds stream events into state
  executor.ts              AgentExecutor contract + event factory helpers
  server.ts                A2AServer: Agent Card + JSON-RPC + SSE over node:http
  client.ts                A2AClient: card discovery, send, stream (SSE parser)
  agents/
    translatorAgent.ts     leaf skill agent (EN→JA, deterministic)
    statsAgent.ts          leaf skill agent (text metrics)
    orchestratorAgent.ts   server + client; delegates to the two leaf agents
  examples/
    demo.ts                full end-to-end run in one process
    serve.ts               standalone translator server for curl probing
test/
  protocol.test.ts         5 tests over real in-process HTTP servers
```

## Run it

Requires **Node ≥ 22.6** (for native `.ts` execution). No `npm install` needed
to run the demo or tests.

```bash
# End-to-end demo: 3 agents, discovery, streaming, delegation
node src/examples/demo.ts

# Protocol test suite (5 tests)
node --test test/protocol.test.ts

# Optional type-check (needs `npm i -D typescript @types/node`)
npx tsc --noEmit
```

### Probe a live agent with curl

```bash
node src/examples/serve.ts 41241

curl http://127.0.0.1:41241/.well-known/agent-card.json

curl -X POST http://127.0.0.1:41241/ -H 'content-type: application/json' -d '{
  "jsonrpc":"2.0","id":1,"method":"message/send",
  "params":{"message":{"kind":"message","role":"user","messageId":"m1",
    "parts":[{"kind":"text","text":"hello"}]}}}'
# → { ... "artifacts":[{"parts":[{"kind":"text","text":"こんにちは"}]}] ... }
```

## Example output

```
🧭 Orchestrator     : http://127.0.0.1:35629
Discovered agent: Orchestrator Agent (A2A 0.3.0)
▶ Sending task: "artificial intelligence"
  · status   [working] — Discovering peer agents…
  · status   [working] — Delegating to "Translator Agent" and "Text Stats Agent"…
  · artifact "composed-result"
      data: {"input":"artificial intelligence","translation":"人工知能", ... "delegatedTo":["Translator Agent","Text Stats Agent"]}
  · status   [completed] — Translated to "人工知能" and analyzed via 2 delegated agents.
```

## Notes & scope

- The translator and stats agents use deterministic local logic (a small
  dictionary and string metrics) so the demo runs fully offline. Swapping in a
  real LLM only means changing the `AgentExecutor.execute` body.
- Task state is stored in memory. Push-notification webhooks and `tasks/resubscribe`
  are declared in the type surface but intentionally out of scope for this demo.
- Educational reference implementation, not the official SDK.

## License

MIT
