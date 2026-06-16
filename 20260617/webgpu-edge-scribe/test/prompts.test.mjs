/**
 * Unit tests for the pure prompt-building logic.
 * Run after `npm run build` (the test script does this for you).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { TASKS, buildMessages } from "../dist/prompts.js";

test("every task is registered with an id and label", () => {
  assert.equal(TASKS.length, 4);
  for (const t of TASKS) {
    assert.ok(t.id, "task has id");
    assert.ok(t.label, "task has label");
  }
});

test("buildMessages produces a system + user message pair", () => {
  const msgs = buildMessages("summarize", "Hello world.", "");
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, "system");
  assert.equal(msgs[1].role, "user");
  assert.match(msgs[1].content, /Summarize/);
  assert.match(msgs[1].content, /Hello world\./);
});

test("translate uses the supplied target language", () => {
  const msgs = buildMessages("translate", "Good morning.", "Japanese");
  assert.match(msgs[1].content, /into Japanese/);
});

test("rewrite falls back to a default tone when none given", () => {
  const msgs = buildMessages("rewrite", "Some text.", "");
  assert.match(msgs[1].content, /clear and concise/);
});

test("ask embeds the question", () => {
  const msgs = buildMessages("ask", "The sky is blue.", "What colour is the sky?");
  assert.match(msgs[1].content, /What colour is the sky\?/);
});

test("empty source text is rejected", () => {
  assert.throws(() => buildMessages("summarize", "   ", ""), /required/);
});
