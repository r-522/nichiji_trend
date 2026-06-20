# a2a-agent-mesh

A **dependency-free TypeScript / Node.js** implementation of the
**Agent2Agent (A2A) Protocol** — the open, Linux Foundation–governed standard
for letting independent AI agents discover each other and delegate work.

> Trend date (JST): **2026-06-21** · Trend topic: **Agent2Agent (A2A) Protocol**
> (the "horizontal" agent-to-agent counterpart to MCP's agent-to-tool integration).

This project implements the core of A2A on top of plain Web standards
(**HTTP + JSON-RPC 2.0 + Server-Sent Events**) using only Node's standard
library — no `npm install` required to run the demo.

## What's inside

| File | Role |
| :--- | :--- |
| `src/types.ts` | A2A data model: Agent Card, Message/Part, Task/TaskStatus, JSON-RPC envelopes |
| `src/server.ts` | `A2AServer` framework: Agent Card endpoint + JSON-RPC + SSE + in-memory task store |
| `src/client.ts` | `A2AClient`: discovery, `message/send`, `message/stream`, `tasks/get`, `tasks/cancel` |
| `src/agents/math-agent.ts` | Leaf agent exposing a `calculate` skill (safe arithmetic parser, no `eval`) |
| `src/agents/orchestrator-agent.ts` | Agent that **delegates to the Math Agent over A2A** (the agent2agent pattern) |
| `examples/run-demo.ts` | End-to-end scenario across two live agents |

## A2A features implemented

- **Agent Card discovery** at `GET /.well-known/agent-card.json`
  (`name`, `description`, `capabilities`, `skills`, …).
- **JSON-RPC 2.0 methods**: `message/send`, `message/stream`, `tasks/get`, `tasks/cancel`.
- **Streaming** via Server-Sent Events: `status-update` and `artifact-update` events.
- **Task lifecycle** with the full `TaskState` enum
  (`submitted → working → completed | failed | canceled | …`) and state-transition history.
- **Agent-to-agent delegation**: the Orchestrator is itself an A2A *client* of the Math Agent.
- **Standard error codes** (parse / invalid request / method-not-found / task-not-found / not-cancelable).

## Requirements

- **Node.js ≥ 22.6** (uses native TypeScript type-stripping via
  `--experimental-strip-types`; on Node ≥ 23.6 the flag is optional).

No dependencies are needed to run the demo. (`typescript` is listed only as a
dev dependency for the optional `npm run typecheck`.)

## Run the demo

```bash
cd a2a-agent-mesh
npm run demo
# or directly:
node --experimental-strip-types examples/run-demo.ts
```

Expected output (abridged):

```
Math Agent listening on http://127.0.0.1:4001
Orchestrator Agent listening on http://127.0.0.1:4002

============================================================
1. Agent Card discovery (/.well-known/agent-card.json)
============================================================
Discovered: Math Agent -> skills: calculate
Discovered: Orchestrator Agent -> skills: solve

============================================================
2. Direct call to Math Agent via message/stream (SSE)
============================================================
  [task]     created id=xxxxxxxx state=submitted
  [status]   working — Parsing expression: "12 * (3 + 4)"
  [artifact] 12 * (3 + 4) = 84
  [status]   completed — Calculation finished.
...
============================================================
4. Agent-to-agent delegation (Orchestrator -> Math Agent)
============================================================
  Orchestrator task state: completed
  Result: Orchestrator result (via Math Agent): (100 - 28) / 9 = 8
```

## Try it with curl

Start an agent, then talk to it over raw JSON-RPC:

```bash
node --experimental-strip-types -e "import('./src/agents/math-agent.ts').then(m=>m.createMathAgent().listen(4001))"

# Agent Card
curl http://127.0.0.1:4001/.well-known/agent-card.json

# message/send
curl -s http://127.0.0.1:4001/ -H 'Content-Type: application/json' -d '{
  "jsonrpc":"2.0","id":1,"method":"message/send",
  "params":{"message":{"kind":"message","role":"user",
    "parts":[{"kind":"text","text":"2 + 2 * 10"}],"messageId":"m1"}}}'
```

## How it maps to the real A2A spec

This is a faithful, compact subset of the
[Agent2Agent Protocol](https://a2a-protocol.org/latest/specification/):
the Agent Card shape, JSON-RPC method names, the Message/Part/Task data model,
the `TaskState` enum, and the SSE streaming event shapes all follow the
specification. Omitted for brevity: signed Agent Cards, webhook push
notifications, authentication schemes, and the file/data part transfer details.

## License

MIT
