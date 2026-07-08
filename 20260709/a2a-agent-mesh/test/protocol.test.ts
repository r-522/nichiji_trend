/**
 * A2A protocol conformance tests. Run with:
 *   node --experimental-strip-types --test test/protocol.test.ts
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { A2AServer, AGENT_CARD_PATH } from "../src/server.ts";
import { A2AClient } from "../src/client.ts";
import { mathAgentCard, mathExecutor, evalArithmetic } from "../src/agents/mathAgent.ts";
import { translateAgentCard, translateExecutor, translateEnToJa } from "../src/agents/translateAgent.ts";
import { summarizeAgentCard, summarizeExecutor, summarize } from "../src/agents/summarizeAgent.ts";
import { OrchestratorExecutor, makeOrchestratorCard } from "../src/agents/orchestratorAgent.ts";
import { newId } from "../src/ids.ts";

let mathServer: A2AServer;
let mathPort: number;

before(async () => {
  mathServer = new A2AServer(mathAgentCard, mathExecutor);
  mathPort = await mathServer.start();
});

after(async () => {
  await mathServer.stop();
});

test("pure skill functions are correct", () => {
  assert.equal(evalArithmetic("2 + 3 * 4"), 14);
  assert.equal(evalArithmetic("(2 + 3) * 4 ^ 2"), 80);
  assert.equal(evalArithmetic("-5 + 10"), 5);
  assert.equal(translateEnToJa("hello world"), "こんにちは世界");
  assert.ok(summarize("A. B. C. D short.", 1).length > 0);
});

test("Agent Card is served at the well-known path", async () => {
  const res = await fetch(`http://127.0.0.1:${mathPort}${AGENT_CARD_PATH}`);
  assert.equal(res.status, 200);
  const card = (await res.json()) as { name: string; protocolVersion: string; skills: { id: string }[] };
  assert.equal(card.name, "Math Agent");
  assert.equal(card.skills[0].id, "arithmetic");
  assert.equal(card.protocolVersion, "0.3.0");
});

test("message/send creates a completed task with an artifact", async () => {
  const client = await A2AClient.fromBaseUrl(`http://127.0.0.1:${mathPort}`);
  const task = await client.sendText("2 + 3 * 4");
  assert.equal(task.status.state, "completed");
  assert.equal(task.kind, "task");
  const text = task.artifacts?.[0].parts.find((p) => p.kind === "text");
  assert.equal(text && "text" in text ? text.text : null, "14");
});

test("tasks/get returns the same task; history is preserved", async () => {
  const client = await A2AClient.fromBaseUrl(`http://127.0.0.1:${mathPort}`);
  const created = await client.sendText("7 * 6");
  const fetched = await client.getTask(created.id);
  assert.equal(fetched.id, created.id);
  assert.ok((fetched.history?.length ?? 0) >= 1);
});

test("unknown method yields a JSON-RPC MethodNotFound error", async () => {
  const res = await fetch(`http://127.0.0.1:${mathPort}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "does/notExist", params: {} }),
  });
  const body = (await res.json()) as { error: { code: number } };
  assert.equal(body.error.code, -32601);
});

test("tasks/get on a missing task yields TaskNotFound", async () => {
  const client = await A2AClient.fromBaseUrl(`http://127.0.0.1:${mathPort}`);
  await assert.rejects(() => client.getTask(newId("task")), /-32001/);
});

test("sending to an invalid expression fails the task, not the server", async () => {
  const client = await A2AClient.fromBaseUrl(`http://127.0.0.1:${mathPort}`);
  const task = await client.sendText("not a number");
  assert.equal(task.status.state, "failed");
});

test("orchestrator delegates across a live agent mesh", async () => {
  const translate = new A2AServer(translateAgentCard, translateExecutor);
  const summarize = new A2AServer(summarizeAgentCard, summarizeExecutor);
  const tPort = await translate.start();
  const sPort = await summarize.start();

  const clients = await Promise.all([
    A2AClient.fromBaseUrl(`http://127.0.0.1:${mathPort}`),
    A2AClient.fromBaseUrl(`http://127.0.0.1:${tPort}`),
    A2AClient.fromBaseUrl(`http://127.0.0.1:${sPort}`),
  ]);
  const orch = new OrchestratorExecutor(clients);
  const orchServer = new A2AServer(makeOrchestratorCard(orch.routableSkills), orch);
  const oPort = await orchServer.start();
  const orchClient = await A2AClient.fromBaseUrl(`http://127.0.0.1:${oPort}`);

  const task = await orchClient.sendText("math: 6 * 7\ntranslate: hello world");
  assert.equal(task.status.state, "completed");

  const digest = task.artifacts?.find((a) => a.name === "orchestration-digest");
  const dataPart = digest?.parts.find((p) => p.kind === "data");
  const results = dataPart && "data" in dataPart ? (dataPart.data.results as Array<{ output: string }>) : [];
  assert.equal(results[0].output, "42");
  assert.equal(results[1].output, "こんにちは世界");

  await Promise.all([orchServer.stop(), translate.stop(), summarize.stop()]);
});
