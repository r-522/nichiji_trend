import { test } from "node:test";
import assert from "node:assert/strict";

import { PageAgent } from "../src/agent.js";
import { PageController } from "../src/controller.js";
import { parseTask, parseDecision, RuleBasedPlanner } from "../src/planner.js";
import { SAMPLES } from "../src/samples.js";

function agentFor(page: string) {
  const controller = new PageController(SAMPLES[page].build());
  return { controller, agent: new PageAgent(controller, new RuleBasedPlanner()) };
}

test("parseTask understands the login shorthand", () => {
  const goals = parseTask("log in as alice with password wonderland and check remember me then click Sign in");
  assert.deepEqual(goals, [
    { kind: "fill", field: "user", value: "alice" },
    { kind: "fill", field: "password", value: "wonderland" },
    { kind: "check", field: "remember me", value: true },
    { kind: "click", target: "Sign in" },
  ]);
});

test("login demo signs in successfully", async () => {
  const { controller, agent } = agentFor("login");
  const result = await agent.run(SAMPLES.login.demoTask);
  assert.equal(result.status, "finished");
  assert.match(controller.doc.status, /signed in as alice \(remembered\)/);
});

test("agent fills each field exactly once (observation-driven, idempotent)", async () => {
  const { agent } = agentFor("login");
  const result = await agent.run(SAMPLES.login.demoTask);
  const typeSteps = result.steps.filter((s) => s.action.kind === "type");
  assert.equal(typeSteps.length, 2); // username + password, no repeats
});

test("todo demo adds a task", async () => {
  const { controller, agent } = agentFor("todo");
  const result = await agent.run(SAMPLES.todo.demoTask);
  assert.equal(result.status, "finished");
  assert.match(controller.doc.status, /added task: Ship FlatDomTree demo/);
});

test("settings demo selects, toggles and saves", async () => {
  const { controller, agent } = agentFor("settings");
  const result = await agent.run(SAMPLES.settings.demoTask);
  assert.equal(result.status, "finished");
  assert.match(
    controller.doc.status,
    /theme=dark, notifications=false, beta=true/,
  );
});

test("bad credentials surface an error but the loop still terminates", async () => {
  const { controller, agent } = agentFor("login");
  const result = await agent.run(
    "log in as mallory with password guess then click Sign in",
  );
  assert.equal(result.status, "finished");
  assert.match(controller.doc.status, /invalid credentials/);
});

test("maxSteps guards against runaway loops", async () => {
  const { agent } = agentFor("login");
  // Impossible target: never satisfiable click keeps the planner looking,
  // but the click-once guard + maxSteps must still stop us.
  const result = await agent.run("click NonexistentButton", { maxSteps: 3 });
  assert.ok(["finished", "max-steps"].includes(result.status));
  assert.ok(result.steps.length <= 3);
});

test("parseDecision extracts a JSON action from a noisy LLM reply", () => {
  const reply = 'Sure! {"thought":"click it","action":{"kind":"click","index":2}} done';
  const d = parseDecision(reply);
  assert.equal(d.action.kind, "click");
  assert.equal(d.thought, "click it");
  if (d.action.kind === "click") assert.equal(d.action.index, 2);
});

test("parseDecision degrades gracefully on garbage", () => {
  const d = parseDecision("no json here");
  assert.equal(d.action.kind, "fail");
});
