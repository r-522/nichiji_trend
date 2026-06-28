import { test } from "node:test";
import assert from "node:assert/strict";
import { CodeActAgent, extractCode } from "../src/agent.ts";
import { MockCodeActLLM } from "../src/llm.ts";
import { buildToolset } from "../src/tools.ts";

test("extractCode pulls the first fenced js block", () => {
  const msg = "thinking...\n```js\nfinal_answer(1);\n```\ntrailing";
  assert.equal(extractCode(msg), "final_answer(1);");
});

test("extractCode falls back to the raw message", () => {
  assert.equal(extractCode("final_answer(1);"), "final_answer(1);");
});

test("agent runs a scripted multi-step plan to a final answer", async () => {
  const script = [
    "```js\nmemory.hits = webSearch('code-as-action agent');\nconsole.log(memory.hits.length);\n```",
    "```js\nmemory.total = memory.hits.reduce((s, h) => s + h.stars, 0);\nconsole.log(memory.total);\n```",
    "```js\nfinal_answer({ total: memory.total, count: memory.hits.length });\n```",
  ];
  const agent = new CodeActAgent(new MockCodeActLLM(script), buildToolset(), { maxSteps: 5 });
  const run = await agent.run("test task");

  assert.equal(run.finished, true);
  assert.equal(run.steps.length, 3);
  const answer = run.answer as { total: number; count: number };
  assert.ok(answer.count >= 1);
  assert.ok(answer.total > 0);
});

test("agent stops at maxSteps if never finished", async () => {
  const neverDone = new MockCodeActLLM(["```js\nconsole.log('still going');\n```"]);
  // The mock repeats the safety-net finisher after the script ends, so force a
  // case that loops: a script that only logs and a tiny step budget.
  const agent = new CodeActAgent(neverDone, buildToolset(), { maxSteps: 1 });
  const run = await agent.run("loop task");
  assert.equal(run.steps.length, 1);
});
