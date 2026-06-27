import { test } from "node:test";
import assert from "node:assert/strict";
import { extractKeywords, jaccard, tokenize } from "../src/keywords";

test("tokenize lowercases and strips punctuation", () => {
  assert.deepEqual(tokenize("Weather in Tokyo!"), ["weather", "in", "tokyo"]);
});

test("extractKeywords drops stop words and numbers", () => {
  assert.deepEqual(
    extractKeywords("What is the weather in Tokyo for 24 hours"),
    ["weather", "tokyo", "hours"],
  );
});

test("jaccard similarity is symmetric and bounded", () => {
  const a = ["weather", "tokyo", "summarize"];
  const b = ["weather", "osaka", "summarize"];
  const s = jaccard(a, b);
  assert.equal(s, jaccard(b, a));
  assert.ok(s > 0 && s < 1);
  assert.equal(jaccard(a, a), 1);
  assert.equal(jaccard(["x"], ["y"]), 0);
});
