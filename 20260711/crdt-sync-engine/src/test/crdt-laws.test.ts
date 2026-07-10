import { test } from "node:test";
import assert from "node:assert/strict";
import { Replica } from "../replica.js";
import { dotKey, type Op } from "../index.js";

// Deterministic shared wall clock for reproducible timestamps.
function makeClock(start = 1000) {
  const box = { t: start };
  return { clock: () => box.t, tick: (ms = 1000) => (box.t += ms) };
}

/** Collect every distinct op produced across the given replicas. */
function collectOps(...replicas: Replica[]): Op[] {
  const seen = new Map<string, Op>();
  for (const r of replicas) {
    for (const op of r.deltaSince({})) seen.set(dotKey(op.dot), op);
  }
  return [...seen.values()];
}

/** Deliver ops to a fresh replica in a specific index order. */
function replay(id: string, ops: Op[], order: number[]): Replica {
  const r = new Replica(id);
  for (const i of order) r.receive([ops[i]!]);
  return r;
}

test("merge is commutative: delivery order does not change the result", () => {
  const { clock, tick } = makeClock();
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);

  // Concurrent, independent edits (never synced) => order-sensitive if buggy.
  tick();
  alice.set("k", "a-value");
  alice.add("x");
  alice.increment("n", 5);
  tick();
  bob.set("k", "b-value"); // conflicts with alice on "k"
  bob.add("y");
  bob.increment("n", 3);

  const ops = collectOps(alice, bob);
  const forward = ops.map((_, i) => i);
  const reversed = [...forward].reverse();
  const shuffled = [3, 0, 5, 1, 4, 2].filter((i) => i < ops.length);

  const r1 = replay("r1", ops, forward);
  const r2 = replay("r2", ops, reversed);
  const r3 = replay("r3", ops, shuffled.concat(forward)); // duplicates + reorder

  assert.equal(r1.state.fingerprint(), r2.state.fingerprint());
  assert.equal(r1.state.fingerprint(), r3.state.fingerprint());
});

test("delivery is idempotent: re-receiving ops changes nothing (counter safe)", () => {
  const r = new Replica("r");
  const src = new Replica("src");
  src.increment("n", 10);
  src.set("k", "v");
  const ops = src.deltaSince({});

  r.receive(ops);
  const once = r.state.fingerprint();
  const opsAfterFirst = r.opCount;

  r.receive(ops); // exact duplicates
  r.receive(ops); // and again
  assert.equal(r.state.fingerprint(), once);
  assert.equal(r.opCount, opsAfterFirst, "duplicates must not be re-applied");
  assert.equal(r.state.counter("n"), 10, "non-idempotent counter must not double-count");
});

test("LWW picks the same winner regardless of delivery order", () => {
  const { clock, tick } = makeClock();
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);

  alice.set("title", "early"); // earlier HLC
  tick();
  bob.set("title", "late"); // later HLC -> should win everywhere

  const ops = collectOps(alice, bob);
  const r1 = replay("r1", ops, ops.map((_, i) => i));
  const r2 = replay("r2", ops, [...ops.map((_, i) => i)].reverse());

  assert.equal(r1.state.lwwGet("title"), "late");
  assert.equal(r2.state.lwwGet("title"), "late");
});

test("causal delivery buffers ops that arrive before their predecessor", () => {
  const src = new Replica("src");
  src.set("a", 1); // seq 1
  src.set("b", 2); // seq 2
  src.set("c", 3); // seq 3
  const [op1, op2, op3] = src.deltaSince({});

  const r = new Replica("r");
  // Deliver seq 2 and seq 3 first: both must wait for seq 1.
  assert.equal(r.receive([op3!, op2!]), 0, "gap => nothing delivered yet");
  assert.equal(r.opCount, 0);

  // seq 1 arrives: the whole chain drains at once.
  assert.equal(r.receive([op1!]), 3, "gap fills => 1,2,3 all deliver");
  assert.equal(r.state.lwwGet("c"), 3);
});
