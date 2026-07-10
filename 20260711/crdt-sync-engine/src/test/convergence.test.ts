import { test } from "node:test";
import assert from "node:assert/strict";
import { Replica } from "../replica.js";
import { Network, syncPair } from "../index.js";

function makeClock(start = 1000) {
  const box = { t: start };
  return { clock: () => box.t, tick: (ms = 1000) => (box.t += ms) };
}

test("replicas converge after an offline partition heals", () => {
  const { clock, tick } = makeClock();
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);
  const net = new Network().add(alice, bob);

  alice.add("milk");
  alice.increment("budget", 300);
  net.converge();
  assert.ok(bob.state.orHas("milk"));

  net.partition("alice", "bob");
  tick();
  alice.add("eggs");
  alice.increment("budget", 120);
  tick();
  bob.add("bread");
  bob.increment("budget", 45);

  // Diverged while offline.
  assert.notEqual(alice.state.fingerprint(), bob.state.fingerprint());

  net.heal("alice", "bob");
  net.converge();
  assert.equal(alice.state.fingerprint(), bob.state.fingerprint());
  assert.deepEqual(alice.state.orValues(), ["bread", "eggs", "milk"]);
  assert.equal(alice.state.counter("budget"), 465, "no lost counter updates");
});

test("OR-Set is add-wins under concurrent add vs remove", () => {
  const { clock, tick } = makeClock();
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);

  alice.add("item");
  syncPair(alice, bob); // both observe the same single add-tag

  // Concurrent: Alice removes the tag she observed; Bob adds a fresh tag.
  tick();
  alice.remove("item");
  bob.add("item");

  syncPair(alice, bob);
  assert.ok(alice.state.orHas("item"), "concurrent add must survive the remove");
  assert.ok(bob.state.orHas("item"));
  assert.equal(alice.state.fingerprint(), bob.state.fingerprint());
});

test("OR-Set remove wins when it observed all current tags (no concurrent add)", () => {
  const alice = new Replica("alice");
  const bob = new Replica("bob");
  alice.add("item");
  syncPair(alice, bob);

  bob.remove("item"); // observed the only tag; no concurrent add
  syncPair(alice, bob);
  assert.equal(alice.state.orHas("item"), false);
  assert.equal(bob.state.orHas("item"), false);
});

test("a late-joining replica catches up to full state", () => {
  const { clock, tick } = makeClock();
  const alice = new Replica("alice", clock);
  const bob = new Replica("bob", clock);
  const net = new Network().add(alice, bob);

  for (let i = 0; i < 4; i++) {
    tick();
    alice.set(`k${i}`, i);
    bob.increment("budget", 10);
  }
  net.converge();

  const carol = new Replica("carol", clock);
  net.add(carol);
  net.converge();

  assert.equal(carol.state.fingerprint(), alice.state.fingerprint());
  assert.equal(carol.state.counter("budget"), 40);
});

test("three-way concurrent LWW converges to one deterministic winner", () => {
  const { clock, tick } = makeClock();
  const a = new Replica("a", clock);
  const b = new Replica("b", clock);
  const c = new Replica("c", clock);
  const net = new Network().add(a, b, c);

  // All edit the same key concurrently at increasing times; last write wins.
  a.set("x", "from-a");
  tick();
  b.set("x", "from-b");
  tick();
  c.set("x", "from-c");

  net.converge();
  const fp = a.state.fingerprint();
  assert.equal(b.state.fingerprint(), fp);
  assert.equal(c.state.fingerprint(), fp);
  assert.equal(a.state.lwwGet("x"), "from-c");
});
