// test/harness.mjs
//
// Headless proof that the whole WebMCP round trip works without a browser:
//   install polyfill -> page registers tools -> agent discovers -> agent calls.
// Run with:  node test/harness.mjs   (or: npm test)
//
// Uses only Node's built-in assert — zero dependencies.

import assert from "node:assert/strict";
import { installWebMCP } from "../src/webmcp-runtime.js";
import { TaskStore } from "../src/store.js";
import { registerTaskBoardTools } from "../src/register-tools.js";
import { SimpleAgent } from "../src/agent.js";

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    process.exitCode = 1;
  }
}

function freshWorld(seed = []) {
  // Fresh host per test so navigator.modelContext doesn't bleed across cases.
  const host = { navigator: {} };
  const store = new TaskStore(seed);
  const { modelContext, agent } = installWebMCP(host);
  registerTaskBoardTools(store, modelContext);
  return { host, store, modelContext, agent, botOf: () => new SimpleAgent(agent) };
}

console.log("WebMCP task board — headless harness\n");

await test("polyfill installs navigator.modelContext", () => {
  const { host } = freshWorld();
  assert.equal(typeof host.navigator.modelContext.registerTool, "function");
  assert.equal(typeof host.navigator.modelContext.provideContext, "function");
});

await test("agent discovers all six registered tools with schemas", () => {
  const { agent } = freshWorld();
  const tools = agent.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    "addTask",
    "boardSummary",
    "completeTask",
    "deleteTask",
    "listTasks",
    "reopenTask",
  ]);
  // Every tool must expose an inputSchema to the agent.
  for (const t of tools) assert.ok(t.inputSchema, `${t.name} missing schema`);
});

await test("callTool addTask mutates the shared store", async () => {
  const { store, agent } = freshWorld();
  const res = await agent.callTool("addTask", { title: "Ship WebMCP demo", priority: "high" });
  assert.equal(res.ok, true);
  assert.match(res.content[0].text, /Added task #1/);
  assert.equal(store.tasks.length, 1);
  assert.equal(store.tasks[0].priority, "high");
});

await test("schema validation rejects bad arguments before execute runs", async () => {
  const { store, agent } = freshWorld();
  const missing = await agent.callTool("addTask", { priority: "high" }); // no title
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /required/);

  const badEnum = await agent.callTool("addTask", { title: "x", priority: "urgent" });
  assert.equal(badEnum.isError, true);
  assert.match(badEnum.content[0].text, /one of/);

  const badType = await agent.callTool("completeTask", { id: "not-a-number" });
  assert.equal(badType.isError, true);

  assert.equal(store.tasks.length, 0, "no invalid task should have been created");
});

await test("unknown tool is reported, not thrown", async () => {
  const { agent } = freshWorld();
  const res = await agent.callTool("teleport", {});
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /No such tool/);
});

await test("tool exceptions surface as isError results", async () => {
  const { agent } = freshWorld();
  const res = await agent.callTool("completeTask", { id: 999 });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /no task with id 999/);
});

await test("listTasks honours status + priority filters", async () => {
  const { agent } = freshWorld();
  await agent.callTool("addTask", { title: "A", priority: "high" });
  await agent.callTool("addTask", { title: "B", priority: "low" });
  await agent.callTool("completeTask", { id: 1 });

  const done = await agent.callTool("listTasks", { status: "done" });
  assert.match(done.content[0].text, /#1/);
  assert.doesNotMatch(done.content[0].text, /#2/);

  const low = await agent.callTool("listTasks", { priority: "low" });
  assert.match(low.content[0].text, /#2/);
});

await test("provideContext replaces the entire tool set atomically", () => {
  const { modelContext, agent } = freshWorld();
  modelContext.provideContext({
    tools: [
      {
        name: "onlyTool",
        description: "solo",
        inputSchema: { type: "object", properties: {} },
        async execute() {
          return { content: [{ type: "text", text: "ok" }] };
        },
      },
    ],
  });
  const names = agent.listTools().map((t) => t.name);
  assert.deepEqual(names, ["onlyTool"]);
});

await test("end-to-end: natural language -> agent -> WebMCP tool", async () => {
  const { store, botOf } = freshWorld();
  const bot = botOf();

  let turn = await bot.handle('add "Prepare launch slides" with high priority');
  assert.equal(turn.plan.tool, "addTask");
  assert.equal(turn.result.ok, true);
  assert.equal(store.tasks[0].title, "Prepare launch slides");
  assert.equal(store.tasks[0].priority, "high");

  turn = await bot.handle("add buy milk");
  assert.equal(turn.plan.tool, "addTask");

  turn = await bot.handle("mark task #1 as done");
  assert.equal(turn.plan.tool, "completeTask");
  assert.equal(store.tasks.find((t) => t.id === 1).status, "done");

  turn = await bot.handle("what's the status?");
  assert.equal(turn.plan.tool, "boardSummary");
  assert.match(turn.result.content[0].text, /2 tasks — 1 open, 1 done/);

  turn = await bot.handle("delete #2");
  assert.equal(turn.plan.tool, "deleteTask");
  assert.equal(store.tasks.length, 1);
});

console.log(`\n${passed} checks passed.`);
if (process.exitCode) console.error("\nSOME TESTS FAILED");
