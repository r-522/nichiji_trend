// CLI entry point.
//
//   node src/index.ts                 # offline scripted demo (no API key needed)
//   LLM_API_KEY=... node src/index.ts "your task"   # drive a real LLM
//
// With an API key in the environment it uses a real OpenAI-compatible backend;
// otherwise it falls back to the deterministic MockCodeActLLM so the loop is
// always demonstrable.

import { CodeActAgent } from "./agent.ts";
import { llmFromEnv, MockCodeActLLM } from "./llm.ts";
import { buildToolset } from "./tools.ts";
import type { AgentStep, LLM } from "./types.ts";

const DEMO_TASK =
  "Find the trending code-as-action agent projects, compute their combined GitHub stars, " +
  "and report the leader by star count.";

// Scripted plan used only when no real LLM is configured. It exercises every
// part of the loop: tool call -> inspect -> compute on persistent memory -> finish.
const DEMO_SCRIPT: string[] = [
  [
    "Search the corpus for the relevant projects and stash them in memory.",
    "```js",
    "memory.hits = webSearch('code-as-action agent');",
    "console.log('matched', memory.hits.length, 'projects');",
    "console.log(memory.hits.map(h => h.name + ' (' + h.stars + ')').join(', '));",
    "```",
  ].join("\n"),
  [
    "Now reduce over the stored hits to get totals and the leader.",
    "```js",
    "memory.total = memory.hits.reduce((s, h) => s + h.stars, 0);",
    "memory.leader = memory.hits.slice().sort((a, b) => b.stars - a.stars)[0];",
    "console.log('total stars =', memory.total);",
    "console.log('leader =', memory.leader.name);",
    "```",
  ].join("\n"),
  [
    "I have everything needed; return a structured answer.",
    "```js",
    "final_answer({",
    "  leader: memory.leader.name,",
    "  leaderStars: memory.leader.stars,",
    "  combinedStars: memory.total,",
    "  considered: memory.hits.map(h => h.name),",
    "});",
    "```",
  ].join("\n"),
];

function printStep(step: AgentStep): void {
  console.log(`\n── Step ${step.index + 1} ─────────────────────────────`);
  console.log("Thought/code:\n" + step.thought.trim());
  console.log("\nObservation:\n" + step.observation);
}

async function main(): Promise<void> {
  const task = process.argv.slice(2).join(" ").trim() || DEMO_TASK;

  let llm: LLM;
  const real = llmFromEnv(process.env);
  if (real) {
    llm = real;
    console.log(`Backend: ${llm.name} (live)\n`);
  } else {
    llm = new MockCodeActLLM(DEMO_SCRIPT);
    console.log("Backend: mock-codeact (offline demo — set LLM_API_KEY for a live model)\n");
  }

  console.log(`Task: ${task}`);

  const agent = new CodeActAgent(llm, buildToolset(), { maxSteps: 8, onStep: printStep });
  const run = await agent.run(task);

  console.log("\n══════════════════════════════════════════════");
  if (run.finished) {
    console.log("Final answer:\n" + JSON.stringify(run.answer, null, 2));
  } else {
    console.log(`Did not finish within ${run.steps.length} steps.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
