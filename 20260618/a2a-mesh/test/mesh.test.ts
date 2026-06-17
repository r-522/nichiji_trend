/**
 * Integration tests for the A2A mesh, using Node's built-in test runner.
 * These exercise the real protocol over loopback HTTP.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { A2AClient, artifactData, artifactText } from "../src/client.js";
import { createCalcAgent } from "../src/agents/calc-agent.js";
import { createTextStatsAgent, analyze } from "../src/agents/textstats-agent.js";
import { createTransformAgent, transform } from "../src/agents/transform-agent.js";
import { evaluate } from "../src/agents/calc-agent.js";
import { createOrchestratorAgent } from "../src/orchestrator.js";

test("calc evaluator handles precedence, parentheses and unary minus", () => {
  assert.equal(evaluate("2 + 3 * 4"), 14);
  assert.equal(evaluate("(2 + 3) * 4"), 20);
  assert.equal(evaluate("-5 + 10 / 2"), 0);
  assert.throws(() => evaluate("1 / 0"), /division by zero/);
});

test("text analyzer counts words, sentences and top words", () => {
  const s = analyze("the cat. the cat ran!");
  assert.equal(s.words, 5);
  assert.equal(s.sentences, 2);
  // "the" and "cat" both appear twice; ties break alphabetically → "cat" first.
  assert.equal(s.topWords[0].word, "cat");
  assert.equal(s.topWords[0].count, 2);
  assert.equal(s.topWords[1].word, "the");
});

test("transform applies the requested mode", () => {
  assert.equal(transform("abc", "upper"), "ABC");
  assert.equal(transform("abc", "reverse"), "cba");
  assert.equal(transform("hello world", "title"), "Hello World");
});

test("agent serves a discoverable Agent Card at the well-known path", async () => {
  const calc = createCalcAgent();
  const port = await calc.listen();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/.well-known/agent.json`);
    const card = (await res.json()) as { name: string; skills: Array<{ id: string }> };
    assert.equal(card.name, "calc-agent");
    assert.ok(card.skills.some((sk) => sk.id === "evaluate-expression"));
  } finally {
    await calc.close();
  }
});

test("client can send a message and read the task artifact", async () => {
  const calc = createCalcAgent();
  const port = await calc.listen();
  try {
    const client = await A2AClient.discover(`http://127.0.0.1:${port}/`);
    const task = await client.sendMessage(A2AClient.textMessage("6 * 7"));
    assert.equal(task.status.state, "completed");
    assert.equal(artifactData(task)?.result, 42);
  } finally {
    await calc.close();
  }
});

test("tasks/get round-trips and tasks/cancel rejects terminal tasks", async () => {
  const calc = createCalcAgent();
  const port = await calc.listen();
  try {
    const client = await A2AClient.discover(`http://127.0.0.1:${port}/`);
    const task = await client.sendMessage(A2AClient.textMessage("1 + 1"));
    const fetched = await client.getTask(task.id);
    assert.equal(fetched.id, task.id);
    await assert.rejects(() => client.cancelTask(task.id), /terminal/);
  } finally {
    await calc.close();
  }
});

test("orchestrator routes arithmetic to the math peer", async () => {
  const calc = createCalcAgent();
  const stats = createTextStatsAgent();
  const calcPort = await calc.listen();
  const statsPort = await stats.listen();
  const orch = createOrchestratorAgent([
    `http://127.0.0.1:${calcPort}/`,
    `http://127.0.0.1:${statsPort}/`,
  ]);
  const orchPort = await orch.listen();
  try {
    const client = await A2AClient.discover(`http://127.0.0.1:${orchPort}/`);
    const task = await client.sendMessage(A2AClient.textMessage("(2 + 3) * 4"));
    assert.equal(task.status.state, "completed");
    assert.equal(artifactData(task)?.route, "math");
    assert.equal(artifactData(task)?.result, 20);
  } finally {
    await Promise.all([calc.close(), stats.close(), orch.close()]);
  }
});

test("orchestrator fans out non-arithmetic text to specialist peers", async () => {
  const stats = createTextStatsAgent();
  const transformAgent = createTransformAgent();
  const statsPort = await stats.listen();
  const transformPort = await transformAgent.listen();
  const orch = createOrchestratorAgent([
    `http://127.0.0.1:${statsPort}/`,
    `http://127.0.0.1:${transformPort}/`,
  ]);
  const orchPort = await orch.listen();
  try {
    const client = await A2AClient.discover(`http://127.0.0.1:${orchPort}/`);
    const task = await client.sendMessage(A2AClient.textMessage("hello brave new world"));
    assert.equal(task.status.state, "completed");
    assert.equal(artifactData(task)?.route, "fan-out");
    assert.match(artifactText(task), /transform-agent/);
    assert.match(artifactText(task), /textstats-agent/);
  } finally {
    await Promise.all([stats.close(), transformAgent.close(), orch.close()]);
  }
});
