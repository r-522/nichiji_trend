import { test } from "node:test";
import assert from "node:assert/strict";
import { PlanCache } from "../src/cache";
import { CachedAgent } from "../src/agent";
import { MockPlanner } from "../src/planner";
import { Plan } from "../src/types";

function weatherPlan(city: string): Plan {
  return {
    task: `What is the weather in ${city} and summarize it`,
    steps: [
      { tool: "web_search", arg: `weather forecast ${city} next 24 hours` },
      { tool: "summarize", arg: `concise weather briefing for ${city}` },
    ],
  };
}

test("cache misses on empty store, hits after storing a template", () => {
  const cache = new PlanCache();
  assert.equal(cache.match("What is the weather in Tokyo and summarize it"), null);
  cache.store(weatherPlan("Tokyo"), ["Tokyo"]);
  const m = cache.match("What is the weather in Osaka and summarize it");
  assert.ok(m, "expected a cache hit for a same-intent task");
  assert.equal(m!.bindings.slot0, "osaka");
  assert.ok(m!.score >= cache.threshold);
});

test("identical task patterns are not duplicated", () => {
  const cache = new PlanCache();
  cache.store(weatherPlan("Tokyo"), ["Tokyo"]);
  cache.store(weatherPlan("Osaka"), ["Osaka"]);
  assert.equal(cache.size, 1, "same pattern should refresh, not duplicate");
});

test("structurally different task does not falsely hit", () => {
  const cache = new PlanCache();
  cache.store(weatherPlan("Tokyo"), ["Tokyo"]);
  assert.equal(cache.match("Translate good morning into French"), null);
});

test("LRU eviction respects capacity", () => {
  const cache = new PlanCache({ capacity: 2 });
  cache.store(weatherPlan("Tokyo"), ["Tokyo"]);
  cache.store(
    { task: "Get the stock price of Apple and summarize", steps: [{ tool: "x", arg: "Apple" }] },
    ["Apple"],
  );
  cache.store(
    { task: "Summarize the wikipedia article about chess", steps: [{ tool: "x", arg: "chess" }] },
    ["chess"],
  );
  assert.equal(cache.size, 2);
});

test("CachedAgent yields hits and positive savings on repeated intents", async () => {
  const agent = new CachedAgent(new MockPlanner(), new PlanCache());
  await agent.run("What is the weather in Tokyo and summarize it"); // miss
  await agent.run("What is the weather in Osaka and summarize it"); // hit
  await agent.run("What is the weather in Nagoya and summarize it"); // hit
  const m = agent.metrics();
  assert.equal(m.requests, 3);
  assert.equal(m.hits, 2);
  assert.ok(m.costSavedRatio > 0, "expected cost savings from cache hits");
  assert.ok(m.latencySavedRatio > 0, "expected latency savings from cache hits");
});

test("first occurrence of an intent is always a miss", async () => {
  const agent = new CachedAgent(new MockPlanner(), new PlanCache());
  const r = await agent.run("Get the stock price of Apple and summarize");
  assert.equal(r.cacheHit, false);
});
