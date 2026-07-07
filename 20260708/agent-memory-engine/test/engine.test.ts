/**
 * Tests for the AI Agent Memory Engine.
 * Run: node --experimental-strip-types --test
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { MemoryEngine } from "../src/index.ts";
import { compare, increment, merge, emptyClock } from "../src/vectorclock.ts";
import { reciprocalRankFusion } from "../src/fusion.ts";
import { BM25Index } from "../src/bm25.ts";
import { extractEntities, entityOverlap } from "../src/entity.ts";
import { embed, cosine } from "../src/embed.ts";

test("vector clock ordering", () => {
  const a = { A: 1 };
  const b = increment(a, "A"); // {A:2}
  assert.equal(compare(a, b), "before");
  assert.equal(compare(b, a), "after");
  assert.equal(compare(a, a), "equal");
  const c = increment(emptyClock(), "B"); // {B:1}
  assert.equal(compare(a, c), "concurrent");
  assert.deepEqual(merge(a, c), { A: 1, B: 1 });
});

test("bm25 rewards exact keyword matches", () => {
  const idx = new BM25Index();
  idx.add("d1", "the WASI component model targets edge functions");
  idx.add("d2", "cats and dogs are common household pets");
  const scores = idx.scoreAll("WASI component");
  assert.ok((scores.get("d1") ?? 0) > 0);
  assert.ok(!scores.has("d2"));
});

test("entity extraction and overlap", () => {
  const e = extractEntities("Ken deploys to Cloudflare with #typescript and camelCaseVar");
  assert.ok(e.has("ken"));
  assert.ok(e.has("cloudflare"));
  assert.ok(e.has("typescript"));
  assert.ok(e.has("camelcasevar"));
  const overlap = entityOverlap(e, extractEntities("Does Ken use Cloudflare?"));
  assert.ok(overlap > 0);
});

test("embedding cosine: related text scores higher than unrelated", () => {
  const q = embed("deploy typescript agent to cloudflare");
  const near = embed("Ken deploys a TypeScript agent to Cloudflare Workers");
  const far = embed("the weather is sunny with a chance of rain");
  assert.ok(cosine(q, near) > cosine(q, far));
});

test("RRF fuses ranked lists and sums weighted votes", () => {
  const vec = new Map([["a", 0.9], ["b", 0.8]]);
  const bm = new Map([["b", 5], ["c", 1]]);
  const fused = reciprocalRankFusion([
    { name: "vector", weight: 1, scores: vec },
    { name: "bm25", weight: 1, scores: bm },
  ]);
  // "b" appears in both lists → should rank first.
  assert.equal(fused[0].id, "b");
  assert.ok("vector" in fused[0].signals && "bm25" in fused[0].signals);
});

test("engine: hybrid retrieval finds the relevant memory", () => {
  const e = new MemoryEngine();
  e.write("stack", "Ken builds AI agents in TypeScript on Cloudflare Workers.", { node: "A", tags: ["profile"] });
  e.write("food", "Ken's favourite lunch is ramen with extra chashu.", { node: "A" });
  const hits = e.retrieve("what platform does Ken deploy TypeScript agents to?", { topK: 1 });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].record.key, "stack");
});

test("engine: causal update supersedes old version", () => {
  const e = new MemoryEngine();
  const r1 = e.write("editor", "Ken uses Neovim.", { node: "A" });
  assert.equal(r1.outcome, "created");
  const r2 = e.write("editor", "Ken uses Zed now.", { node: "A" });
  assert.equal(r2.outcome, "updated");
  assert.equal(e.get("editor")!.content, "Ken uses Zed now.");
  assert.equal(e.history.length, 1);
  assert.ok(e.history[0].invalidated);
});

test("engine: invalidation removes a memory from retrieval but keeps history", () => {
  const e = new MemoryEngine();
  e.write("editor", "Ken uses Neovim with LSP.", { node: "A", tags: ["profile"] });
  assert.ok(e.retrieve("which editor does Ken use?", { topK: 1 }).length === 1);
  const ok = e.invalidate("editor", "switched editors");
  assert.equal(ok, true);
  assert.equal(e.get("editor"), undefined);
  const hits = e.retrieve("which editor does Ken use?", { topK: 3 });
  assert.ok(hits.every((h) => h.record.key !== "editor"));
});

test("engine: an in-sync write is a causal update, not a conflict", () => {
  const e = new MemoryEngine();
  e.write("stack", "Ken uses TypeScript.", { node: "A" });
  const base = e.get("stack")!.clock;
  // observed == current clock → writer is up to date → causal update.
  const r = e.write("stack", "Ken uses TypeScript and Bun.", { node: "B", observed: base });
  assert.equal(r.outcome, "updated");
});

test("engine: newer origin time wins a concurrent conflict, later arrival can lose", () => {
  const e = new MemoryEngine();
  e.write("stack", "v1", { node: "A" });
  const base = e.get("stack")!.clock; // {A:1}
  // agent-A edits again → base is now stale for both replicas.
  e.write("stack", "v2 by A", { node: "A" });
  // replica-B's edit really happened at t=50; replica-C's at t=40 but arrives later.
  const rB = e.write("stack", "from-B", { node: "B", observed: base, originTime: 50 });
  const rC = e.write("stack", "from-C", { node: "C", observed: base, originTime: 40 });
  assert.equal(rB.outcome, "won-conflict");
  assert.equal(rC.outcome, "lost-conflict"); // older origin time loses despite arriving last
  assert.equal(e.get("stack")!.content, "from-B");
  assert.equal(e.get("stack")!.author, "B");
});

test("engine: LWW ties break deterministically by author id", () => {
  const e = new MemoryEngine();
  e.write("k", "v1", { node: "A" });
  const base = e.get("k")!.clock;
  e.write("k", "v2 by A", { node: "A" });
  // Two concurrent writes at the exact same origin time → higher author id wins.
  const rLo = e.write("k", "from-m", { node: "m", observed: base, originTime: 99 });
  const rHi = e.write("k", "from-z", { node: "z", observed: base, originTime: 99 });
  assert.equal(rLo.outcome, "won-conflict"); // beat the incumbent v2
  assert.equal(rHi.outcome, "won-conflict"); // z > m at equal time
  assert.equal(e.get("k")!.author, "z");
  // The reverse ordering converges to the same winner.
  const e2 = new MemoryEngine();
  e2.write("k", "v1", { node: "A" });
  const base2 = e2.get("k")!.clock;
  e2.write("k", "v2 by A", { node: "A" });
  e2.write("k", "from-z", { node: "z", observed: base2, originTime: 99 });
  const rMlate = e2.write("k", "from-m", { node: "m", observed: base2, originTime: 99 });
  assert.equal(rMlate.outcome, "lost-conflict"); // m < z at equal time → loses
  assert.equal(e2.get("k")!.author, "z");
});
