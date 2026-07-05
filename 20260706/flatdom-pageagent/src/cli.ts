/**
 * cli.ts — command line entry point.
 *
 * Usage:
 *   flatdom demo                 run all sample pages with their demo tasks
 *   flatdom tree  <page>         print the dehydrated FlatDomTree for a page
 *   flatdom run   <page> <task>  drive a page with a natural-language task
 *   flatdom pages                list available sample pages
 *
 * <page> is one of: login | todo | settings
 */

import { PageAgent, describeAction } from "./agent.js";
import { PageController } from "./controller.js";
import { RuleBasedPlanner, Step } from "./planner.js";
import { SAMPLES } from "./samples.js";

function listPages(): void {
  console.log("Available sample pages:");
  for (const s of Object.values(SAMPLES)) {
    console.log(`  ${s.name.padEnd(10)} ${s.description}`);
    console.log(`  ${"".padEnd(10)} demo task: ${s.demoTask}`);
  }
}

function printTree(page: string): void {
  const sample = SAMPLES[page];
  if (!sample) return fail(`unknown page "${page}"`);
  const controller = new PageController(sample.build());
  console.log(`# FlatDomTree for "${page}"\n`);
  console.log(controller.snapshot());
}

async function runTask(page: string, task: string): Promise<boolean> {
  const sample = SAMPLES[page];
  if (!sample) {
    fail(`unknown page "${page}"`);
    return false;
  }
  const controller = new PageController(sample.build());
  const agent = new PageAgent(controller, new RuleBasedPlanner());

  console.log(`\n=== page: ${page} ===`);
  console.log(`task: ${task}\n`);
  console.log("initial page:");
  console.log(indent(controller.snapshot()));
  console.log();

  const trace = (s: Step, i: number) => {
    const mark = s.observation.startsWith("error") || s.action.kind === "fail" ? "✗" : "•";
    console.log(`  ${mark} step ${i + 1}: ${describeAction(s.action)}`);
    console.log(`      think: ${s.thought}`);
    console.log(`      obs:   ${s.observation}`);
  };

  const result = await agent.run(task, { onStep: trace });

  console.log(`\nresult: ${result.status}`);
  console.log(`answer: ${result.answer}`);
  console.log("\nfinal page:");
  console.log(indent(controller.snapshot()));
  return result.status === "finished";
}

async function demo(): Promise<void> {
  let ok = true;
  for (const sample of Object.values(SAMPLES)) {
    ok = (await runTask(sample.name, sample.demoTask)) && ok;
  }
  console.log(`\n${ok ? "✓ all demos finished" : "✗ some demos did not finish"}`);
  if (!ok) process.exitCode = 1;
}

function indent(s: string): string {
  return s
    .split("\n")
    .map((l) => "    " + l)
    .join("\n");
}

function fail(msg: string): void {
  console.error(`error: ${msg}`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  switch (cmd) {
    case undefined:
    case "demo":
      await demo();
      break;
    case "pages":
      listPages();
      break;
    case "tree":
      printTree(rest[0]);
      break;
    case "run": {
      const [page, ...taskParts] = rest;
      const task = taskParts.join(" ");
      if (!page || !task) {
        fail('usage: flatdom run <page> "<task>"');
        break;
      }
      await runTask(page, task);
      break;
    }
    default:
      fail(`unknown command "${cmd}" (try: demo | pages | tree | run)`);
  }
}

main();
