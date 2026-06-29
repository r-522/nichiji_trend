// tokengov.test.ts — runs with the Node built-in test runner.
//   node --experimental-strip-types --test tests/tokengov.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { estimateTokens, estimateOutputTokens } from "../src/tokenizer.ts";
import { priceUsd, modelForTier, tierForRank } from "../src/pricing.ts";
import { route, scoreDifficulty, tierForDifficulty } from "../src/router.ts";
import { BudgetGuard } from "../src/budget.ts";
import { Governor } from "../src/governor.ts";
import { MockProvider } from "../src/provider.ts";
import { valueScoreboard } from "../src/report.ts";

test("token estimate is deterministic and ~chars/4", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("    "), 0);
  assert.equal(estimateTokens("abcd"), 1);
  assert.equal(estimateTokens("a".repeat(40)), 10);
});

test("output token estimate honors explicit cap and clamps band", () => {
  assert.equal(estimateOutputTokens(1000, 200), 200);
  assert.equal(estimateOutputTokens(10), 64); // floored
  assert.equal(estimateOutputTokens(100000), 4096); // ceilinged
});

test("output tokens cost 5x input across the catalog", () => {
  for (const tier of ["nano", "small", "medium", "frontier"] as const) {
    const m = modelForTier(tier);
    assert.ok(Math.abs(m.outputPerM - m.inputPerM * 5) < 1e-9, `${tier} not 5x`);
  }
});

test("pricing arithmetic", () => {
  const frontier = modelForTier("frontier");
  // 1M input + 1M output on frontier = 36 + 180 = 216
  assert.equal(priceUsd(frontier, 1_000_000, 1_000_000), 216);
});

test("router keeps easy tasks on nano and escalates hard ones", () => {
  const easy = route({ taskId: "a", principal: "u", prompt: "Translate this short sentence." });
  assert.equal(easy.tier, "nano");

  const hard = route({
    taskId: "b",
    principal: "u",
    prompt: "Refactor the distributed scheduler and reason about the concurrency trade-offs in the algorithm.",
  });
  assert.ok(["medium", "frontier"].includes(hard.tier), `expected high tier, got ${hard.tier}`);
});

test("router honors explicit min tier floor", () => {
  const d = route({ taskId: "c", principal: "u", prompt: "Capitalize this.", minTier: "medium" });
  assert.equal(d.tier, "medium");
});

test("difficulty hint blends with heuristics", () => {
  const low = scoreDifficulty({ taskId: "d", principal: "u", prompt: "List items.", difficultyHint: 0 });
  const high = scoreDifficulty({ taskId: "e", principal: "u", prompt: "List items.", difficultyHint: 1 });
  assert.ok(high.difficulty > low.difficulty);
});

test("tierForDifficulty / tierForRank are inverses at boundaries", () => {
  assert.equal(tierForDifficulty(0.1), "nano");
  assert.equal(tierForDifficulty(0.5), "small");
  assert.equal(tierForDifficulty(0.7), "medium");
  assert.equal(tierForDifficulty(0.95), "frontier");
  assert.equal(tierForRank(0), "nano");
  assert.equal(tierForRank(99), "frontier"); // clamped
});

test("budget guard blocks spend over the monthly ceiling", () => {
  const g = new BudgetGuard();
  g.register("u", 1.0);
  assert.equal(g.check("u", 0.5).allowed, true);
  g.charge("u", "t1", 0.95, 100, 100);
  const over = g.check("u", 0.2);
  assert.equal(over.allowed, false);
  assert.equal(over.policy, "block");
});

test("budget guard warns above 90% utilization", () => {
  const g = new BudgetGuard();
  g.register("u", 1.0);
  g.charge("u", "t1", 0.85, 10, 10);
  const c = g.check("u", 0.1);
  assert.equal(c.allowed, true);
  assert.equal(c.policy, "warn");
});

test("cost per accepted task ignores rejected work", () => {
  const g = new BudgetGuard();
  g.register("u", 100);
  g.charge("u", "t1", 2.0, 10, 10);
  g.charge("u", "t2", 4.0, 10, 10);
  g.recordOutcome("u", "t1", true);
  g.recordOutcome("u", "t2", false);
  // $6 spent, 1 accepted task -> $6 / accepted.
  assert.equal(g.costPerAcceptedTask("u"), 6);
});

test("governor escalates when quality target is high and budget allows", async () => {
  const gov = new Governor({ qualityTarget: 0.95, maxEscalations: 3 });
  gov.budget.register("u", 1000);
  const res = await gov.submit({
    taskId: "hard",
    principal: "u",
    prompt: "Prove the correctness of this distributed consensus algorithm and reason about the trade-offs.",
  });
  assert.ok(res.attempts.length >= 2, "expected at least one escalation");
  assert.ok(!res.blocked);
});

test("governor blocks when even the cheapest model is unaffordable", async () => {
  const gov = new Governor();
  gov.budget.register("broke", 0); // zero budget
  const res = await gov.submit({ taskId: "x", principal: "broke", prompt: "anything" });
  assert.equal(res.blocked, true);
  assert.equal(res.costUsd, 0);
});

test("end-to-end: routing saves money vs always-frontier", async () => {
  // Routed governor.
  const routed = new Governor({ qualityTarget: 0.8 });
  routed.budget.register("smart", 1000);
  // Always-frontier governor (forces min tier on every request).
  const maxxed = new Governor({ qualityTarget: 0.8 });
  maxxed.budget.register("maxxer", 1000);

  const prompts = ["Translate this.", "List the colors.", "Format this JSON.", "Summarize this paragraph."];
  for (let i = 0; i < prompts.length; i++) {
    await routed.submit({ taskId: `r${i}`, principal: "smart", prompt: prompts[i] });
    await maxxed.submit({ taskId: `m${i}`, principal: "maxxer", prompt: prompts[i], minTier: "frontier" });
  }
  const smart = routed.budget.ledger("smart").spentUsd;
  const maxxer = maxxed.budget.ledger("maxxer").spentUsd;
  assert.ok(smart < maxxer, `routing should be cheaper: ${smart} vs ${maxxer}`);
});

test("mock provider quality rises with capability", async () => {
  const p = new MockProvider();
  const nano = await p.complete({ model: modelForTier("nano"), prompt: "x", inputTokens: 10, maxOutputTokens: 64, difficulty: 0.5 });
  const frontier = await p.complete({ model: modelForTier("frontier"), prompt: "x", inputTokens: 10, maxOutputTokens: 64, difficulty: 0.5 });
  assert.ok(frontier.quality > nano.quality);
});

test("value scoreboard ranks best cost-per-accepted-task first", () => {
  const g = new BudgetGuard();
  g.register("efficient", 100);
  g.register("wasteful", 100);
  g.charge("efficient", "e1", 1.0, 10, 10);
  g.recordOutcome("efficient", "e1", true);
  g.charge("wasteful", "w1", 10.0, 10, 10);
  g.recordOutcome("wasteful", "w1", true);
  const board = valueScoreboard(g);
  assert.equal(board[0].principal, "efficient");
});
