// report.ts — turn the ledger into the reports that actually change behavior.
//
// Two views, deliberately contrasting:
//   · spendLeaderboard()  — the "Claudeonomics" vanity board that rewarded
//                            burning tokens. We render it precisely to show how
//                            misleading it is on its own.
//   · valueScoreboard()   — cost per accepted task, the metric that matters:
//                            dollars of AI spend per merged PR / shipped feature.

import { BudgetGuard, type Ledger } from "./budget.ts";

export interface ValueRow {
  principal: string;
  spentUsd: number;
  budgetUsd: number;
  utilization: number;
  totalTokens: number;
  tasks: number;
  acceptedTasks: number;
  costPerAcceptedTask: number | null;
}

export function spendLeaderboard(guard: BudgetGuard): Ledger[] {
  return guard
    .all()
    .slice()
    .sort((a, b) => b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens));
}

export function valueScoreboard(guard: BudgetGuard): ValueRow[] {
  return guard
    .all()
    .map((l): ValueRow => ({
      principal: l.principal,
      spentUsd: round(l.spentUsd),
      budgetUsd: l.monthlyBudgetUsd,
      utilization: round(l.monthlyBudgetUsd > 0 ? l.spentUsd / l.monthlyBudgetUsd : 0),
      totalTokens: l.inputTokens + l.outputTokens,
      tasks: l.tasks.size,
      acceptedTasks: l.acceptedTasks.size,
      costPerAcceptedTask: guard.costPerAcceptedTask(l.principal),
    }))
    .sort((a, b) => rankValue(a) - rankValue(b));
}

// Best value first: lowest cost-per-accepted-task, nulls (no accepted work) last.
function rankValue(r: ValueRow): number {
  return r.costPerAcceptedTask === null ? Number.POSITIVE_INFINITY : r.costPerAcceptedTask;
}

export function renderValueScoreboard(rows: ValueRow[]): string {
  const lines: string[] = [];
  lines.push("Cost-per-accepted-task scoreboard (best value first)");
  lines.push("-".repeat(78));
  lines.push(
    pad("principal", 16) +
      pad("spent/budget", 18) +
      pad("util", 8) +
      pad("tokens", 12) +
      pad("acc/tasks", 12) +
      "cost/accepted",
  );
  lines.push("-".repeat(78));
  for (const r of rows) {
    const cpa = r.costPerAcceptedTask === null ? "n/a" : `$${r.costPerAcceptedTask.toFixed(4)}`;
    lines.push(
      pad(r.principal, 16) +
        pad(`$${r.spentUsd.toFixed(4)}/$${r.budgetUsd}`, 18) +
        pad(`${(r.utilization * 100).toFixed(0)}%`, 8) +
        pad(String(r.totalTokens), 12) +
        pad(`${r.acceptedTasks}/${r.tasks}`, 12) +
        cpa,
    );
  }
  return lines.join("\n");
}

function pad(s: string, n: number): string {
  return s.length >= n ? s + " " : s + " ".repeat(n - s.length);
}
function round(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}
