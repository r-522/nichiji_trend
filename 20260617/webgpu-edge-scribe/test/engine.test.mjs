/**
 * Unit tests for the engine layer using the deterministic MockEngine.
 * These verify the streaming + lifecycle contract that the real WebGPU engine
 * must also satisfy.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MockEngine,
  countWords,
  createEngine,
  isWebGpuAvailable,
} from "../dist/engine.js";

test("countWords handles empty and multi-space input", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   "), 0);
  assert.equal(countWords("one"), 1);
  assert.equal(countWords("  one   two  three "), 3);
});

test("MockEngine is not ready until init() completes", async () => {
  const e = new MockEngine();
  assert.equal(e.ready(), false);
  await e.init();
  assert.equal(e.ready(), true);
});

test("MockEngine reports bounded progress 0..1", async () => {
  const e = new MockEngine();
  const seen = [];
  await e.init((r) => seen.push(r.progress));
  assert.ok(seen.length > 0);
  assert.equal(seen.at(-1), 1);
  assert.ok(seen.every((p) => p >= 0 && p <= 1));
});

test("chat() before init() throws", async () => {
  const e = new MockEngine();
  await assert.rejects(() => e.chat([{ role: "user", content: "hi" }]), /not initialised/);
});

test("MockEngine streams tokens that concatenate to the final string", async () => {
  const e = new MockEngine();
  await e.init();
  let lastFull = "";
  let pieces = "";
  const result = await e.chat([{ role: "user", content: "hello there friend" }], {
    onToken: (delta, full) => {
      pieces += delta;
      lastFull = full;
    },
  });
  assert.equal(result, lastFull);
  assert.equal(result, pieces);
  assert.match(result, /3 words/);
});

test("createEngine() falls back to MockEngine without WebGPU (Node)", () => {
  // Node has no navigator.gpu, so this exercises the fallback branch.
  assert.equal(isWebGpuAvailable(), false);
  const e = createEngine();
  assert.equal(e.id, "mock-echo");
});
