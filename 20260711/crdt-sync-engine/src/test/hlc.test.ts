import { test } from "node:test";
import assert from "node:assert/strict";
import { Hlc, compareHlc } from "../hlc.js";
import type { HlcTimestamp } from "../types.js";

test("HLC is strictly monotonic even when the wall clock stands still", () => {
  let wall = 1000;
  const hlc = new Hlc("a", () => wall);
  const stamps: HlcTimestamp[] = [];
  for (let i = 0; i < 5; i++) stamps.push(hlc.now()); // physical frozen
  for (let i = 1; i < stamps.length; i++) {
    assert.ok(compareHlc(stamps[i]!, stamps[i - 1]!) > 0, "each stamp must exceed the last");
  }
  // Frozen wall clock => logical counter carries the ordering.
  assert.equal(stamps[0]!.logical, 0);
  assert.equal(stamps[4]!.logical, 4);
});

test("HLC adopts a newly advanced wall clock and resets the logical counter", () => {
  let wall = 1000;
  const hlc = new Hlc("a", () => wall);
  hlc.now();
  hlc.now(); // logical == 1
  wall = 2000;
  const t = hlc.now();
  assert.equal(t.physical, 2000);
  assert.equal(t.logical, 0);
});

test("receive() produces a timestamp dominating both local and remote", () => {
  const local = new Hlc("a", () => 1000);
  const remote: HlcTimestamp = { physical: 5000, logical: 7, node: "b" };
  const t = local.receive(remote);
  assert.ok(compareHlc(t, remote) > 0, "must dominate the remote stamp");
  assert.equal(t.physical, 5000);
  assert.equal(t.logical, 8);
  assert.equal(t.node, "a");
});

test("compareHlc is a total order with node as the final tie-breaker", () => {
  const a: HlcTimestamp = { physical: 10, logical: 2, node: "alice" };
  const b: HlcTimestamp = { physical: 10, logical: 2, node: "bob" };
  assert.ok(compareHlc(a, b) < 0);
  assert.ok(compareHlc(b, a) > 0);
  assert.equal(compareHlc(a, a), 0);
});
