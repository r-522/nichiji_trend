# crdt-sync-engine

A tiny, **dependency-free, local-first sync engine** written in TypeScript. It
demonstrates — from first principles, with no external libraries — how apps like
Linear, Figma, or a modern offline-first note app keep every device's copy of
the data identical without a central lock, even after editing offline.

The engine is an **operation-based CRDT** (CmRDT) delivered over a **causal
broadcast**, using **Hybrid Logical Clocks** for ordering and **version vectors**
for anti-entropy. It ships three canonical CRDTs on one op stream:

| CRDT | Semantics | Used for |
| :-- | :-- | :-- |
| **LWW-Map** | Last-Write-Wins register per key, decided by HLC | field values (title, done, …) |
| **OR-Set** | Observed-Remove set, **add-wins** on concurrent add/remove | set membership |
| **PN-Counter** | Increment/decrement counter, no lost updates | numeric aggregates (budget, likes) |

## Why this matters (July 2026 context)

2026 has been dubbed *"the year of the sync engine"*: local-first architecture,
CRDTs, and sync engines (ElectricSQL, Zero, PowerSync, Loro, Yjs, Automerge) are
one of the hottest topics in the developer community, with a dedicated FOSDEM
2026 track. This project is a from-scratch, readable core that shows what those
libraries do under the hood. See `../readme.md` for the trend write-up.

## Architecture

```
        local API calls                     ops from peers
              │                                    │
              ▼                                    ▼
   ┌──────────────────────┐            ┌───────────────────────┐
   │  Replica.set/add/... │            │   Replica.receive()   │
   │  → op with dot+HLC    │            │  dedup + gap-buffer   │
   └──────────┬───────────┘            └───────────┬───────────┘
              │        exactly-once causal delivery │
              └──────────────┬──────────────────────┘
                             ▼
                   ┌───────────────────┐      versionVector()  ──► peer
                   │     DocState      │      deltaSince(vv)    ◄── peer
                   │ LWW-Map / OR-Set  │
                   │    / PN-Counter   │
                   └───────────────────┘
```

Key idea: **an op is applied exactly once, in causal order.** That single
guarantee (implemented in `replica.ts` via a version-vector frontier plus a
buffer for out-of-order ops) is what lets the reducers stay trivial — the
non-idempotent counter is safe, and the OR-Set never sees a remove before the
adds it references.

### Source layout

```
src/
  types.ts      dots, version vectors, HLC timestamp shape
  hlc.ts        Hybrid Logical Clock (monotonic, causality-consistent)
  ops.ts        the immutable operation types exchanged on the wire
  state.ts      DocState: the materialized LWW-Map / OR-Set / PN-Counter
  replica.ts    a replica: local mutation + causal delivery + anti-entropy
  transport.ts  in-memory, partitionable network for demos/tests
  index.ts      public API
  examples/
    collab-todo.ts   runnable offline-first demo (partition → converge)
  test/
    hlc.test.ts          clock monotonicity & causality
    crdt-laws.test.ts    commutativity, idempotence, causal buffering
    convergence.test.ts  partition healing, add-wins, late joiner, LWW
```

## Run it

Requires Node.js ≥ 20 (uses the built-in test runner). No runtime dependencies;
the only dev dependencies are `typescript` and `@types/node`.

```bash
npm install     # dev deps only (typescript, @types/node)
npm run build   # tsc -> dist/
npm test        # build + node --test
npm run demo    # build + run the collaborative todo scenario
```

### Example: converging after an offline edit

```ts
import { Replica, Network } from "crdt-sync-engine";

const alice = new Replica("alice");
const bob = new Replica("bob");
const net = new Network().add(alice, bob);

alice.add("milk");
alice.set("todo:milk:title", "Buy milk");
net.converge();                 // bob now sees milk

net.partition("alice", "bob");  // go offline
alice.set("todo:milk:title", "Buy oat milk");
bob.increment("budget", 45);
net.heal("alice", "bob");
net.converge();                 // both identical again

alice.state.fingerprint() === bob.state.fingerprint(); // true
```

## Design notes & trade-offs

- **Correctness first.** Merge is a fold over an exactly-once, causally-ordered
  op stream, so convergence is easy to reason about and is asserted by the tests
  (order-independent fingerprints).
- **Anti-entropy is delta-based.** A peer advertises its version vector and
  receives only the ops beyond its causal frontier (`deltaSince`), not the whole
  state.
- **Known simplification.** The op log is retained in full (no compaction /
  snapshotting) and the transport is in-memory. A production engine would add log
  compaction, persistence, and a real network layer — the CRDT/causal-delivery
  core here is unchanged by those.

## License

MIT
