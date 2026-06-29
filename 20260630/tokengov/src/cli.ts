// cli.ts — run a workload of requests through the governor and print reports.
//
// Usage:
//   node --experimental-strip-types src/cli.ts examples/workload.json
//   node --experimental-strip-types src/cli.ts          (uses the bundled demo)
//
// The workload file is JSON: { principals: [...], requests: [...] }. Each
// request may carry an `accepted` flag describing whether its output was
// ultimately merged/shipped, which feeds the cost-per-accepted-task metric.

import { readFile } from "node:fs/promises";
import { Governor } from "./governor.ts";
import { BudgetGuard } from "./budget.ts";
import { valueScoreboard, renderValueScoreboard, spendLeaderboard } from "./report.ts";
import type { LlmRequest } from "./router.ts";

interface WorkloadPrincipal {
  name: string;
  monthlyBudgetUsd: number;
}
interface WorkloadRequest extends LlmRequest {
  accepted?: boolean;
}
interface Workload {
  principals: WorkloadPrincipal[];
  requests: WorkloadRequest[];
}

const DEMO: Workload = {
  principals: [
    { name: "alice", monthlyBudgetUsd: 5 },
    { name: "bob-the-tokenmaxxer", monthlyBudgetUsd: 5 },
  ],
  requests: [
    { taskId: "t1", principal: "alice", prompt: "Translate this sentence to French." },
    { taskId: "t2", principal: "alice", prompt: "Summarize the meeting notes in 3 bullet points.", accepted: true },
    {
      taskId: "t3",
      principal: "alice",
      prompt: "Refactor the payment service to remove the distributed lock and reason about the concurrency trade-offs.",
      accepted: true,
    },
    // Bob routes everything to the biggest model "to be safe" — classic tokenmaxxing.
    { taskId: "t4", principal: "bob-the-tokenmaxxer", prompt: "Capitalize this string.", minTier: "frontier", accepted: true },
    { taskId: "t5", principal: "bob-the-tokenmaxxer", prompt: "List the days of the week.", minTier: "frontier", accepted: true },
    { taskId: "t6", principal: "bob-the-tokenmaxxer", prompt: "Format this JSON.", minTier: "frontier" },
  ],
};

async function loadWorkload(path: string | undefined): Promise<Workload> {
  if (!path) return DEMO;
  const raw = await readFile(path, "utf8");
  return JSON.parse(raw) as Workload;
}

async function main(): Promise<void> {
  const path = process.argv[2];
  const wl = await loadWorkload(path);

  const guard = new BudgetGuard();
  for (const p of wl.principals) guard.register(p.name, p.monthlyBudgetUsd);
  const gov = new Governor({ budget: guard });

  console.log(`tokengov — processing ${wl.requests.length} request(s)\n`);
  for (const req of wl.requests) {
    const res = await gov.submit(req);
    if (typeof req.accepted === "boolean" && !res.blocked) {
      gov.recordOutcome(req.principal, req.taskId, req.accepted);
    }
    const tag = res.blocked ? "BLOCKED" : `${res.finalTier.padEnd(8)} $${res.costUsd.toFixed(5)} q=${res.quality.toFixed(2)}`;
    const esc = res.attempts.length > 1 ? ` (${res.attempts.length} attempts)` : "";
    console.log(`  ${req.taskId.padEnd(4)} ${req.principal.padEnd(22)} ${tag}${esc}`);
  }

  console.log("\n" + renderValueScoreboard(valueScoreboard(guard)) + "\n");

  console.log("Raw token leaderboard (the misleading 'Claudeonomics' view):");
  for (const l of spendLeaderboard(guard)) {
    console.log(`  ${l.principal.padEnd(22)} ${(l.inputTokens + l.outputTokens).toString().padStart(8)} tokens  $${l.spentUsd.toFixed(4)}`);
  }
  console.log("\nNote: raw token volume rewards the wrong behavior. Optimize cost/accepted-task instead.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
