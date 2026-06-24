# a2a-agent-mesh

A small, **dependency-free** reference implementation of the
[Agent2Agent (A2A) protocol](https://a2a-protocol.org/) in TypeScript.

A2A is the open standard (announced by Google in April 2025, donated to the
Linux Foundation, v1.0 in early 2026, 150+ orgs in production by mid-2026) for
how independent AI agents **discover one another and delegate tasks** —
the complement to Anthropic's MCP, which standardizes how a single agent talks
to its tools. This project implements the protocol end-to-end:

- **Agent Card discovery** at `/.well-known/agent-card.json`
- **JSON-RPC 2.0** transport: `message/send`, `message/stream`, `tasks/get`, `tasks/cancel`
- **Server-Sent Events** streaming of `status-update` / `artifact-update` events
- A stateful **Task** lifecycle (`submitted → working → completed/failed/...`)

## The mesh

Three agents, each a real A2A server:

| Agent | Skill | Role |
| :-- | :-- | :-- |
| **Calc Agent** | `calculate` | Evaluates arithmetic (safe shunting-yard parser, no `eval`) |
| **Text Agent** | `text-stats` | Word / char / sentence counts + top words |
| **Orchestrator Agent** | `assist` | **Discovers the other two via their Agent Cards and delegates to them over A2A**, then merges the results |

The orchestrator is the point of the demo: it is simultaneously an A2A
**server** (clients delegate to it) and an A2A **client** (it delegates to its
peers). That agent-discovers-and-delegates-to-agent loop is exactly what A2A
standardizes.

```
client ──message/send──▶ Orchestrator ──discover──▶ Calc Agent  (.well-known/agent-card.json)
                              │         ──message/send──▶ "12 * (3 + 4) - 5" → 79
                              └─────────discover──▶ Text Agent
                                        ──message/send──▶ "<prose>"  → stats
                              ◀── merged artifact ──
```

## Requirements

- **Node.js ≥ 22.18** (uses native TypeScript type-stripping — no build step, no
  dependencies). On older Node, run with `npx tsx <file>`.

## Run

```bash
# End-to-end demo: boots the 3-agent mesh and drives it
node src/demo.ts        # or: npm run demo

# Test suite (node:test)
node --test test/protocol.test.ts    # or: npm test
```

## Layout

```
src/
  types.ts                 A2A protocol types (AgentCard, Task, Message, JSON-RPC, SSE events)
  ids.ts                   id / timestamp helpers
  a2a-server.ts            generic A2A server: card endpoint + JSON-RPC dispatch + SSE
  a2a-client.ts            A2A client: discover() / sendText() / streamText() / getTask()
  agents/
    calc-agent.ts          arithmetic worker + safe expression evaluator
    text-agent.ts          text-statistics worker
    orchestrator-agent.ts  routes + delegates across peers via A2A
  demo.ts                  end-to-end demo
test/
  protocol.test.ts         unit + integration tests
```

## Notes & scope

This is a teaching implementation. The task store is in-memory; auth, push
notifications (`pushNotificationConfig`) and `tasks/resubscribe` are out of
scope. The protocol surface that *is* implemented follows the A2A v0.3.x shapes
(Agent Card fields, method names, task states, Part/Artifact structures).

## License

MIT
