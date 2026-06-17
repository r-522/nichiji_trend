# a2a-mesh

A small, **zero-runtime-dependency** TypeScript implementation of the
**Agent2Agent (A2A) protocol** — the open standard for letting independent AI
agents discover one another and collaborate over plain web primitives
(**HTTP + JSON-RPC 2.0 + SSE**).

It boots a *mesh* of specialist agents and an orchestrator that delegates work
to them purely over the wire — there is no shared in-process code path between
agents, only the protocol.

```
            ┌─────────────────────────┐
 client ──► │   orchestrator-agent     │  skill: coordinate
            └───────────┬─────────────┘
        discovers via /.well-known/agent.json
        delegates via  message/send (JSON-RPC 2.0)
          ┌────────────┼─────────────┐
          ▼            ▼             ▼
     calc-agent   textstats-agent  transform-agent
   (math/compute)  (text/analyze)   (text/transform)
```

## What it demonstrates

| A2A concept              | Where it lives                                             |
| ------------------------ | ---------------------------------------------------------- |
| **Agent Card** discovery | `GET /.well-known/agent.json` (`src/server.ts`)            |
| **JSON-RPC 2.0** endpoint| `message/send`, `message/stream`, `tasks/get`, `tasks/cancel` |
| **Task lifecycle**       | `submitted → working → completed/failed/canceled`          |
| **Message / Part** model | `text` and `data` parts (`src/types.ts`)                   |
| **Artifacts**            | task outputs returned to the caller                        |
| **Capability negotiation** | orchestrator routes by skill **tags** (`src/orchestrator.ts`) |
| **Streaming**            | `message/stream` over Server-Sent Events                   |

## Agents

- **calc-agent** — evaluates arithmetic with a hand-written recursive-descent
  parser (no `eval`). Skill tags: `math`, `compute`, `arithmetic`.
- **textstats-agent** — word / char / sentence counts + top words. Tags:
  `text`, `analyze`, `nlp`. Advertises `streaming: true`.
- **transform-agent** — uppercase / reverse / title-case. Tags: `text`,
  `transform`.
- **orchestrator-agent** — discovers the three peers, inspects their Agent
  Cards, then routes: arithmetic → `calc-agent`; otherwise **fan-out** to the
  `analyze` and `transform` peers in parallel and aggregate.

## Requirements

- Node.js **>= 20** (uses the global `fetch` and `node:test`).

## Run it

```bash
npm install      # installs typescript + @types/node (dev only)
npm run demo     # builds, then runs the end-to-end mesh demo
npm test         # builds, then runs the integration test suite
```

Expected demo output:

```
> (2 + 3) * 4 - 10 / 2
  status: completed
  Routed to calc-agent: (2 + 3) * 4 - 10 / 2 = 15

> the quick brown fox jumps over the lazy dog. the dog sleeps.
  status: completed
  Fan-out to 2 agents:
  - textstats-agent: 12 words, 60 chars, 2 sentences; top: the(3), dog(2), brown(1)
  - transform-agent: THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG. THE DOG SLEEPS.
```

## Talk to an agent directly

Every agent speaks raw A2A, so you can drive one with `curl`:

```bash
# 1. Discover the Agent Card
curl -s http://127.0.0.1:PORT/.well-known/agent.json | jq

# 2. Send a message (JSON-RPC 2.0)
curl -s http://127.0.0.1:PORT/ -H 'content-type: application/json' -d '{
  "jsonrpc": "2.0",
  "id": "1",
  "method": "message/send",
  "params": {
    "message": {
      "kind": "message",
      "role": "user",
      "messageId": "m1",
      "parts": [{ "kind": "text", "text": "(7 + 1) * 6" }]
    }
  }
}' | jq
```

## Layout

```
src/
  types.ts          # A2A protocol types (Agent Card, Message, Task, JSON-RPC)
  server.ts         # A2AServer: discovery + JSON-RPC + task lifecycle
  client.ts         # A2AClient: discover, send, get, cancel
  orchestrator.ts   # the coordinating agent (acts as client of peers)
  demo.ts           # end-to-end runnable demo
  agents/
    calc-agent.ts
    textstats-agent.ts
    transform-agent.ts
test/
  mesh.test.ts      # integration tests over real loopback HTTP
```

## License

MIT — educational reference implementation, not affiliated with the official
A2A project.
