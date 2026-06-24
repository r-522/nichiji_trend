/**
 * Tests for the A2A mesh. Uses Node's built-in test runner (node:test).
 *
 * Run:  node --test test/   (Node 22.18+/24)
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { evaluate, extractExpression, buildCalcServer } from "../src/agents/calc-agent.ts";
import { analyze, buildTextServer } from "../src/agents/text-agent.ts";
import { buildOrchestratorServer } from "../src/agents/orchestrator-agent.ts";
import { A2AClient, artifactText } from "../src/a2a-client.ts";
import { isTerminal } from "../src/types.ts";

test("calc: shunting-yard evaluator honours precedence & associativity", () => {
  assert.equal(evaluate("3 + 4 * 2"), 11);
  assert.equal(evaluate("(10 - 2) / 4"), 2);
  assert.equal(evaluate("2 ^ 3 ^ 2"), 512); // right-associative
  assert.equal(evaluate("12 * (3 + 4) - 5"), 79);
  assert.equal(evaluate("10 % 3"), 1);
});

test("calc: extractExpression picks the arithmetic span out of prose", () => {
  assert.equal(extractExpression("please compute 12 * (3 + 4) now"), "12 * (3 + 4)");
  assert.equal(extractExpression("no math here"), null);
});

test("text: analyze counts words, sentences and top words", () => {
  const stats = analyze("The quick brown fox. The lazy dog sleeps.");
  assert.equal(stats.words, 8);
  assert.equal(stats.sentences, 2);
  assert.equal(stats.topWords[0].word, "the");
  assert.equal(stats.topWords[0].count, 2);
});

test("terminal-state helper", () => {
  assert.equal(isTerminal("completed"), true);
  assert.equal(isTerminal("working"), false);
});

test("A2A end-to-end: orchestrator discovers peers and delegates", async () => {
  const calc = buildCalcServer("http://127.0.0.1:0");
  const text = buildTextServer("http://127.0.0.1:0");
  const calcPort = await calc.listen(0);
  const textPort = await text.listen(0);
  const orch = buildOrchestratorServer("http://127.0.0.1:0", {
    calcUrl: `http://127.0.0.1:${calcPort}`,
    textUrl: `http://127.0.0.1:${textPort}`,
  });
  const orchPort = await orch.listen(0);

  try {
    // Agent Card discovery.
    const client = await A2AClient.discover(`http://127.0.0.1:${orchPort}`);
    assert.equal(client.card.name, "Orchestrator Agent");
    assert.ok(client.card.skills.some((s) => s.id === "assist"));

    // Delegated, blocking call.
    const task = await client.sendText("Analyze this and compute 6 * 7.");
    assert.equal(task.status.state, "completed");
    const out = artifactText(task);
    assert.match(out, /6 \* 7 = 42/);
    assert.match(out, /Text Agent: words=/);
  } finally {
    await Promise.all([calc.close(), text.close(), orch.close()]);
  }
});

test("A2A: direct call to a worker agent returns artifact + DataPart", async () => {
  const calc = buildCalcServer("http://127.0.0.1:0");
  const port = await calc.listen(0);
  try {
    const client = await A2AClient.discover(`http://127.0.0.1:${port}`);
    const task = await client.sendText("100 / 8");
    assert.equal(task.status.state, "completed");
    const dataPart = task.artifacts?.[0].parts.find((p) => p.kind === "data");
    assert.ok(dataPart && dataPart.kind === "data");
    assert.equal((dataPart.data as { result: number }).result, 12.5);
  } finally {
    await calc.close();
  }
});
