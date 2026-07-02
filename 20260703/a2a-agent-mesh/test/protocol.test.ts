/**
 * Protocol tests — run with `node --test test/protocol.test.ts`.
 * Boots real in-process A2A servers and exercises them over HTTP.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { A2AServer } from "../src/server.ts";
import { A2AClient } from "../src/client.ts";
import { translatorCard, translatorExecutor } from "../src/agents/translatorAgent.ts";
import { statsCard, statsExecutor } from "../src/agents/statsAgent.ts";
import {
  makeOrchestratorCard,
  makeOrchestratorExecutor,
} from "../src/agents/orchestratorAgent.ts";

test("agent card is served at the well-known path", async () => {
  const server = new A2AServer({ card: { ...translatorCard }, executor: translatorExecutor });
  const url = await server.listen();
  try {
    const client = new A2AClient(url);
    const card = await client.resolveCard();
    assert.equal(card.name, "Translator Agent");
    assert.equal(card.protocolVersion, "0.3.0");
    assert.ok(card.skills.some((s) => s.id === "translate-en-ja"));
    assert.equal(card.url, url); // rewritten to the real bound port
  } finally {
    await server.close();
  }
});

test("message/send returns a completed task with an artifact", async () => {
  const server = new A2AServer({ card: { ...translatorCard }, executor: translatorExecutor });
  const url = await server.listen();
  try {
    const client = new A2AClient(url);
    const task = await client.sendMessage("hello");
    assert.equal(task.kind, "task");
    assert.equal(task.status.state, "completed");
    assert.equal(task.artifacts.length, 1);
    const part = task.artifacts[0].parts[0];
    assert.equal(part.kind === "text" ? part.text : "", "こんにちは");
  } finally {
    await server.close();
  }
});

test("message/stream emits ordered events ending in a final terminal state", async () => {
  const server = new A2AServer({ card: { ...statsCard }, executor: statsExecutor });
  const url = await server.listen();
  try {
    const client = new A2AClient(url);
    const kinds: string[] = [];
    let sawFinal = false;
    for await (const ev of client.streamMessage("one two three four")) {
      kinds.push(ev.kind);
      if (ev.kind === "status-update" && ev.final) sawFinal = true;
    }
    assert.equal(kinds[0], "task");
    assert.ok(kinds.includes("artifact-update"));
    assert.ok(sawFinal, "stream must end with a final status-update");
  } finally {
    await server.close();
  }
});

test("tasks/get returns a stored snapshot; unknown id errors", async () => {
  const server = new A2AServer({ card: { ...translatorCard }, executor: translatorExecutor });
  const url = await server.listen();
  try {
    const client = new A2AClient(url);
    const task = await client.sendMessage("world");
    const snap = await client.getTask(task.id);
    assert.equal(snap.id, task.id);
    assert.equal(snap.status.state, "completed");
    await assert.rejects(() => client.getTask("does-not-exist"), /Task not found/);
  } finally {
    await server.close();
  }
});

test("orchestrator delegates to two peer agents (agent-to-agent)", async () => {
  const translator = new A2AServer({ card: { ...translatorCard }, executor: translatorExecutor });
  const stats = new A2AServer({ card: { ...statsCard }, executor: statsExecutor });
  const translatorUrl = await translator.listen();
  const statsUrl = await stats.listen();
  const orchestrator = new A2AServer({
    card: makeOrchestratorCard(),
    executor: makeOrchestratorExecutor({ translatorUrl, statsUrl }),
  });
  const orchestratorUrl = await orchestrator.listen();
  try {
    const client = new A2AClient(orchestratorUrl);
    const task = await client.sendMessage("hello");
    assert.equal(task.status.state, "completed");
    const dataPart = task.artifacts
      .flatMap((a) => a.parts)
      .find((p) => p.kind === "data");
    assert.ok(dataPart && dataPart.kind === "data");
    const data = dataPart.data as Record<string, unknown>;
    assert.equal(data.translation, "こんにちは");
    assert.deepEqual(data.delegatedTo, ["Translator Agent", "Text Stats Agent"]);
  } finally {
    await Promise.all([translator.close(), stats.close(), orchestrator.close()]);
  }
});
