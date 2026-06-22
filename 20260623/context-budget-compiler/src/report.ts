/**
 * Human-readable rendering of a compile result. Kept separate from the compiler
 * so the core stays pure/data-only and easy to test.
 */

import type { CompiledContext, ContextKind } from "./types.ts";

const KIND_ORDER: ContextKind[] = ["system", "instruction", "tool", "history", "document"];

function bar(fraction: number, width = 24): string {
  const clamped = Math.max(0, Math.min(1, fraction));
  const filled = Math.round(clamped * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

/** Render a compile result as a colorless, terminal-friendly report. */
export function formatReport(result: CompiledContext): string {
  const { report } = result;
  const lines: string[] = [];

  lines.push("Context Budget Compiler — report");
  lines.push("=".repeat(48));
  lines.push(
    `Budget          : ${report.budget} tokens` +
      (report.effectiveBudget !== report.budget
        ? ` (effective ${report.effectiveBudget} after response reserve)`
        : "")
  );
  lines.push(
    `Used            : ${report.usedTokens} / ${report.effectiveBudget} ` +
      `(${(report.utilization * 100).toFixed(1)}%)`
  );
  lines.push(`Utilization     : ${bar(report.utilization)} ${report.freeTokens} free`);
  lines.push(`Items included  : ${report.includedCount}`);
  lines.push(`Items dropped   : ${report.droppedCount}`);
  lines.push("");
  lines.push("By kind:");
  for (const kind of KIND_ORDER) {
    const stat = report.byKind[kind];
    if (stat.count === 0) continue;
    lines.push(`  ${kind.padEnd(12)} ${String(stat.count).padStart(3)} item(s)  ${String(stat.tokens).padStart(5)} tok`);
  }
  lines.push("");
  lines.push("Final window order:");
  result.included.forEach((item, i) => {
    lines.push(`  ${String(i + 1).padStart(2)}. [${item.kind}] ${item.id}`);
  });
  lines.push("");
  lines.push("Decisions:");
  for (const o of result.outcomes) {
    lines.push(`  ${o.decision.padEnd(18)} ${o.item.id} (${o.tokens} tok)`);
  }
  return lines.join("\n");
}
