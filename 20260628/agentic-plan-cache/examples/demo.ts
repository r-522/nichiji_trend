/**
 * End-to-end demo of Agentic Plan Caching.
 *
 * Run a stream of agent tasks where many share the same *intent* but differ in
 * their *entities* (city, company, topic…). The first task of each intent is a
 * cache miss (full planning); later same-intent tasks are cache hits served by
 * adapting the stored template — demonstrating APC's cost/latency savings.
 *
 *   npm run demo
 */

import { CachedAgent, MockPlanner, PlanCache } from "../src";

const TASKS: string[] = [
  // weather intent — first miss, rest hits with different cities
  "What is the weather in Tokyo and summarize it",
  "What is the weather in Osaka and summarize it",
  "What is the weather in San Francisco and summarize it",
  // stock intent — first miss, then hits
  "Get the stock price of Apple and summarize",
  "Get the stock price of Nvidia and summarize",
  "Get the stock price of Toyota Motor and summarize",
  // wiki summary intent
  "Summarize the wikipedia article about quantum computing",
  "Summarize the wikipedia article about agentic ai",
  // restaurant intent — two slots
  "Find ramen restaurants in Kyoto",
  "Find sushi restaurants in Sapporo",
  // weather again — still hits
  "What is the weather in Nagoya and summarize it",
  // a genuinely novel one — miss
  "Translate good morning into French",
];

function bar(ratio: number, width = 24): string {
  const filled = Math.round(ratio * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

async function main(): Promise<void> {
  const planner = new MockPlanner();
  const cache = new PlanCache({ threshold: 0.55, keywordWeight: 0.6 });
  const agent = new CachedAgent(planner, cache);

  console.log("=".repeat(70));
  console.log(" Agentic Plan Caching (APC) — demo");
  console.log("=".repeat(70));

  for (const task of TASKS) {
    const r = await agent.run(task);
    const tag = r.cacheHit ? "HIT " : "MISS";
    const extra = r.cacheHit
      ? `via ${r.matchedTemplateId} (score ${r.matchScore!.toFixed(2)})`
      : `planned ${r.plan.steps.length} steps`;
    console.log(
      `\n[${tag}] ${task}\n` +
        `       cost=${String(r.costTokens).padStart(5)} tok  ` +
        `latency=${String(r.latencyMs).padStart(4)} ms  ${extra}`,
    );
    if (r.cacheHit) {
      for (const s of r.plan.steps) {
        console.log(`         · ${s.tool}: ${s.arg}`);
      }
    }
  }

  const m = agent.metrics();
  console.log("\n" + "=".repeat(70));
  console.log(" Aggregate metrics");
  console.log("=".repeat(70));
  console.log(`  requests        : ${m.requests}`);
  console.log(`  cache hits      : ${m.hits}  (misses ${m.misses})`);
  console.log(`  hit rate        : ${(m.hitRate * 100).toFixed(1)}%`);
  console.log(`  templates stored: ${cache.size}`);
  console.log(
    `\n  cost    : ${m.costTokens} / ${m.costTokensBaseline} tok  ` +
      `→ saved ${(m.costSavedRatio * 100).toFixed(1)}%  ${bar(m.costSavedRatio)}`,
  );
  console.log(
    `  latency : ${m.latencyMs} / ${m.latencyMsBaseline} ms  ` +
      `→ saved ${(m.latencySavedRatio * 100).toFixed(1)}%  ${bar(m.latencySavedRatio)}`,
  );
  console.log(
    "\n  (APC paper reports ~50% cost / ~27% latency savings on real agents;",
  );
  console.log("   exact figures here depend on the hit rate of the workload.)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
