import { test } from "node:test";
import assert from "node:assert/strict";
import { extractTemplate, inferBindings, adaptTemplate } from "../src/template";
import { Plan } from "../src/types";

const plan: Plan = {
  task: "What is the weather in Tokyo and summarize it",
  steps: [
    { tool: "web_search", arg: "weather forecast Tokyo next 24 hours" },
    { tool: "summarize", arg: "concise weather briefing for Tokyo" },
  ],
};

test("extractTemplate replaces entities with slots", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  assert.equal(t.slots.length, 1);
  assert.match(t.taskPattern, /\{slot0\}/);
  assert.ok(t.steps.every((s) => !/tokyo/i.test(s.arg)));
  assert.ok(t.steps.some((s) => s.arg.includes("{slot0}")));
  // Keywords are intent-only (city removed).
  assert.ok(t.keywords.includes("weather"));
  assert.ok(!t.keywords.includes("tokyo"));
});

test("inferBindings recovers the variable part of a new task", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  const b = inferBindings(t.taskPattern, "What is the weather in Osaka and summarize it");
  assert.deepEqual(b, { slot0: "osaka" });
});

test("inferBindings supports multi-token entities", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  const b = inferBindings(
    t.taskPattern,
    "What is the weather in San Francisco and summarize it",
  );
  assert.deepEqual(b, { slot0: "san francisco" });
});

test("inferBindings rejects structurally different tasks", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  assert.equal(inferBindings(t.taskPattern, "translate hello into french"), null);
});

test("adaptTemplate substitutes the new entity into every step", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  const adapted = adaptTemplate(t, "What is the weather in Osaka and summarize it");
  assert.ok(adapted);
  assert.ok(adapted!.steps.every((s) => /osaka/i.test(s.arg)));
  assert.ok(adapted!.steps.every((s) => !s.arg.includes("{slot0}")));
});

test("adaptTemplate returns null when the task does not fit", () => {
  const t = extractTemplate("t0", plan, ["Tokyo"]);
  assert.equal(adaptTemplate(t, "find sushi restaurants in Sapporo"), null);
});
