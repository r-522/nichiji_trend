import { test } from "node:test";
import assert from "node:assert/strict";

import { compileContext } from "../src/budget.ts";
import { estimateTokens, normalizeForDedup } from "../src/tokenizer.ts";
import { arrangeForEdges } from "../src/strategies.ts";
import type { ContextItem } from "../src/types.ts";

function item(partial: Partial<ContextItem> & Pick<ContextItem, "id" | "kind">): ContextItem {
  return { content: "x".repeat(40), ...partial };
}

test("system and instruction items are pinned by default and always included", () => {
  const items: ContextItem[] = [
    item({ id: "sys", kind: "system" }),
    item({ id: "rule", kind: "instruction" }),
    item({ id: "doc", kind: "document", content: "y".repeat(400), priority: 1 }),
  ];
  // Tiny budget that cannot fit the document, but pinned items survive.
  const result = compileContext(items, { budget: 30 });
  const ids = result.included.map((i) => i.id);
  assert.ok(ids.includes("sys"));
  assert.ok(ids.includes("rule"));
  assert.ok(!ids.includes("doc"));
  assert.equal(
    result.outcomes.find((o) => o.item.id === "doc")?.decision,
    "dropped-budget"
  );
});

test("duplicate documents are removed", () => {
  const dup = "the quick brown fox jumps over the lazy dog repeatedly";
  const items: ContextItem[] = [
    item({ id: "a", kind: "document", content: dup, priority: 5 }),
    item({ id: "b", kind: "document", content: dup.toUpperCase() + "!!!", priority: 5 }),
  ];
  const result = compileContext(items, { budget: 10_000 });
  const decisions = new Map(result.outcomes.map((o) => [o.item.id, o.decision]));
  assert.equal(decisions.get("a"), "selected");
  assert.equal(decisions.get("b"), "dropped-duplicate");
});

test("packing prefers higher priority-density items under budget pressure", () => {
  const items: ContextItem[] = [
    // same size, different priority -> higher priority wins
    item({ id: "hi", kind: "document", content: "z".repeat(40), priority: 10 }),
    item({ id: "lo", kind: "document", content: "z".repeat(40), priority: 1 }),
  ];
  // Budget fits exactly one of the two documents.
  const oneDocTokens = estimateTokens("z".repeat(40));
  const result = compileContext(items, { budget: oneDocTokens });
  const ids = result.included.map((i) => i.id);
  assert.ok(ids.includes("hi"));
  assert.ok(!ids.includes("lo"));
});

test("lost-in-the-middle: highest priority items land at the edges", () => {
  const items = [
    item({ id: "p1", kind: "document", content: "a", priority: 1 }),
    item({ id: "p5", kind: "document", content: "a", priority: 5 }),
    item({ id: "p3", kind: "document", content: "a", priority: 3 }),
    item({ id: "p4", kind: "document", content: "a", priority: 4 }),
    item({ id: "p2", kind: "document", content: "a", priority: 2 }),
  ];
  const arranged = arrangeForEdges(items).map((i) => i.id);
  // top priority at the very start, second at the very end (valley shape)
  assert.equal(arranged[0], "p5");
  assert.equal(arranged[arranged.length - 1], "p4");
  // lowest priority should sit somewhere in the interior, not at an edge
  assert.notEqual(arranged[0], "p1");
  assert.notEqual(arranged[arranged.length - 1], "p1");
});

test("report accounts for budget, utilization and response reserve", () => {
  const items: ContextItem[] = [
    item({ id: "sys", kind: "system", content: "s".repeat(40) }),
    item({ id: "d1", kind: "document", content: "d".repeat(80), priority: 3 }),
  ];
  const result = compileContext(items, { budget: 100, reserveForResponse: 20 });
  assert.equal(result.report.budget, 100);
  assert.equal(result.report.effectiveBudget, 80);
  assert.equal(result.report.usedTokens + result.report.freeTokens, 80);
  assert.ok(result.report.utilization >= 0 && result.report.utilization <= 1);
});

test("a compaction placeholder is emitted when items are dropped for budget", () => {
  const items: ContextItem[] = [
    item({ id: "sys", kind: "system", content: "s".repeat(20) }),
    item({ id: "big", kind: "document", content: "d".repeat(4000), priority: 1 }),
  ];
  const result = compileContext(items, { budget: 30 });
  assert.ok(result.included.some((i) => i.id === "__compaction__"));
});

test("compiled window never exceeds the effective budget, even with a placeholder", () => {
  const items: ContextItem[] = [
    item({ id: "sys", kind: "system", content: "s".repeat(40) }),
    ...Array.from({ length: 12 }, (_, i) =>
      item({
        id: `doc${i}`,
        kind: "document",
        content: `chunk number ${i}: ${String.fromCharCode(97 + i).repeat(50)}`,
        priority: 12 - i,
      })
    ),
  ];
  const result = compileContext(items, { budget: 200, reserveForResponse: 30 });
  assert.ok(
    result.report.usedTokens <= result.report.effectiveBudget,
    `used ${result.report.usedTokens} must not exceed effective ${result.report.effectiveBudget}`
  );
  assert.equal(result.report.utilization <= 1, true);
  // placeholder present because items were dropped
  assert.ok(result.included.some((i) => i.id === "__compaction__"));
});

test("invalid budget throws", () => {
  assert.throws(() => compileContext([], { budget: 0 }));
  assert.throws(() => compileContext([], { budget: -5 }));
});

test("tokenizer is monotonic and dedup-normalizes consistently", () => {
  assert.ok(estimateTokens("hello world") < estimateTokens("hello world ".repeat(20)));
  assert.equal(
    normalizeForDedup("Hello,  WORLD!!"),
    normalizeForDedup("hello world")
  );
});
