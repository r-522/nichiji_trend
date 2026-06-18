/**
 * Tests for the agentic memory layer.
 *
 *   npm test     (runs: node --test via tsx)
 */

import test from "node:test";
import assert from "node:assert/strict";

import { MemoryLayer } from "../src/memory.js";
import { embed, cosine, tokenize } from "../src/embedding.js";
import { extractMemories } from "../src/extractor.js";
import type { MemoryScope } from "../src/types.js";

const scope: MemoryScope = { userId: "u1", agentId: "a1" };

test("embeddings are L2-normalized and self-similar", () => {
  const v = embed("I prefer TypeScript over Python");
  let norm = 0;
  for (const x of v) norm += x * x;
  assert.ok(Math.abs(Math.sqrt(norm) - 1) < 1e-9);
  assert.ok(cosine(v, v) > 0.999);
});

test("related sentences score higher than unrelated ones", () => {
  const a = embed("I love filter coffee in the morning");
  const b = embed("My favorite drink is coffee");
  const c = embed("The quantum compiler emits gpu kernels");
  assert.ok(cosine(a, b) > cosine(a, c));
});

test("tokenize drops stopwords and punctuation", () => {
  const toks = tokenize("I am, with the, RObotics startup!");
  assert.deepEqual(toks, ["robotics", "startup"]);
});

test("extractor classifies identity and preference clauses", () => {
  const cands = extractMemories("My name is Hiro and I prefer TypeScript over Python");
  const kinds = cands.map((c) => c.kind);
  assert.ok(kinds.includes("identity"));
  assert.ok(kinds.includes("preference"));
});

test("add() stores extracted user memories", () => {
  const m = new MemoryLayer();
  const outcomes = m.add(
    [{ role: "user", content: "My name is Hiro. I live in Kyoto." }],
    scope,
  );
  assert.ok(outcomes.every((o) => o.action === "added"));
  assert.equal(m.count(), 2);
});

test("assistant turns are not mined for memories", () => {
  const m = new MemoryLayer();
  const outcomes = m.add(
    [{ role: "assistant", content: "My name is Assistant and I live in the cloud." }],
    scope,
  );
  assert.equal(outcomes.length, 0);
  assert.equal(m.count(), 0);
});

test("near-identical memory is SKIPPED (reinforced, not duplicated)", () => {
  const m = new MemoryLayer();
  m.remember("My name is Hiro", "identity", scope);
  const out = m.remember("My name is Hiro", "identity", scope);
  assert.equal(out.action, "skipped");
  assert.equal(out.record.reinforced, 1);
  assert.equal(m.count(), 1);
});

test("same-topic restatement triggers UPDATE, not a new record", () => {
  const m = new MemoryLayer({ consolidateThreshold: 0.5 });
  m.remember("I prefer TypeScript over Python for backend", "preference", scope);
  const before = m.count();
  const out = m.remember("I prefer TypeScript over Python for backend services", "preference", scope);
  assert.equal(out.action, "updated");
  assert.equal(m.count(), before);
  assert.match(out.record.text, /services/);
});

test("an unrelated fact is ADDED as a new record", () => {
  const m = new MemoryLayer();
  m.remember("I prefer TypeScript over Python", "preference", scope);
  const out = m.remember("I recently started learning Zig", "event", scope);
  assert.equal(out.action, "added");
  assert.equal(m.count(), 2);
});

test("scope isolation: memories don't leak across users", () => {
  const m = new MemoryLayer();
  m.remember("I live in Kyoto", "identity", { userId: "u1" });
  m.remember("I live in Berlin", "identity", { userId: "u2" });
  const hits = m.search("where do I live", { userId: "u1" });
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.record.scope.userId === "u1"));
  assert.match(hits[0].record.text, /Kyoto/);
});

test("search blends semantic + keyword + entity and ranks the right memory first", () => {
  const m = new MemoryLayer();
  m.remember("I love filter coffee", "preference", scope);
  m.remember("I prefer TypeScript over Python", "preference", scope);
  m.remember("I live in Kyoto", "identity", scope);
  const hits = m.search("what programming language do I like", scope, 3);
  assert.match(hits[0].record.text, /TypeScript/);
});

test("buildContext emits a compact, injectable block", () => {
  const m = new MemoryLayer();
  m.remember("I prefer TypeScript over Python", "preference", scope);
  m.remember("I live in Kyoto", "identity", scope);
  const ctx = m.buildContext("user language preference", scope, 2);
  assert.match(ctx, /### Relevant memory/);
  assert.match(ctx, /TypeScript/);
});

test("forget() removes a memory", () => {
  const m = new MemoryLayer();
  const out = m.remember("I live in Kyoto", "identity", scope);
  assert.equal(m.forget(out.record.id), true);
  assert.equal(m.count(), 0);
});
