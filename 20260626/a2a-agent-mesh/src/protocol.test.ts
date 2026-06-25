import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { A2AServer, A2AClient, A2AClientError, artifactText } from "./a2a/index.js";
import { SummaryAgent } from "./agents/summaryAgent.js";

let server: A2AServer;
let client: A2AClient;

before(async () => {
  server = new A2AServer({ card: SummaryAgent.card(""), executor: new SummaryAgent() });
  await server.listen(0);
  client = await A2AClient.discover(server.agentCard().url);
});

after(async () => {
  await server.close();
});

test("Agent Card is discoverable and well-formed", () => {
  assert.equal(client.card.name, "Summarization Agent");
  assert.equal(client.card.protocolVersion, "0.3.0");
  assert.ok(client.card.capabilities.streaming);
  assert.ok(client.card.skills.some((s) => s.id === "summarize"));
});

test("message/send drives a task to completed with an artifact", async () => {
  const task = await client.sendMessage({
    message: A2AClient.userMessage("Alpha beta gamma. Delta epsilon. Beta gamma delta."),
  });
  assert.equal(task.kind, "task");
  assert.equal(task.status.state, "completed");
  assert.ok((task.artifacts ?? []).length >= 1);
  assert.ok(artifactText(task).length > 0);
});

test("tasks/get returns the same task by id", async () => {
  const task = await client.sendMessage({
    message: A2AClient.userMessage("One two three. Four five six."),
  });
  const fetched = await client.getTask(task.id);
  assert.equal(fetched.id, task.id);
  assert.equal(fetched.status.state, "completed");
});

test("message/stream yields working then a final status-update", async () => {
  const seen: string[] = [];
  let finalSeen = false;
  for await (const event of client.sendStreamingMessage({
    message: A2AClient.userMessage("Streaming sentence one. Streaming sentence two."),
  })) {
    seen.push(event.kind);
    if (event.kind === "status-update" && event.final) {
      finalSeen = true;
      assert.equal(event.status.state, "completed");
    }
  }
  assert.ok(seen.includes("status-update"));
  assert.ok(seen.includes("artifact-update"));
  assert.ok(finalSeen, "stream must end with a final status-update");
});

test("tasks/get on an unknown id returns a TASK_NOT_FOUND error", async () => {
  await assert.rejects(
    () => client.getTask("does-not-exist"),
    (err: unknown) => err instanceof A2AClientError && err.code === -32001,
  );
});
