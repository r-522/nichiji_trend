/**
 * report.ts
 *
 * Human-readable rendering of a Comparison.
 */

import type { ChannelReport, Comparison } from "./harness.ts";

function pad(s: string | number, width: number): string {
  const str = String(s);
  return str.length >= width ? str : str + " ".repeat(width - str.length);
}

function padLeft(s: string | number, width: number): string {
  const str = String(s);
  return str.length >= width ? str : " ".repeat(width - str.length) + str;
}

function channelBlock(label: string, r: ChannelReport): string {
  const lines: string[] = [];
  lines.push(`  ${label}: ${r.channel}`);
  lines.push(`    tool catalogue (resident, 1 copy) : ${padLeft(r.catalogueTokens, 8)} tok`);
  lines.push(`    interaction (calls + results)     : ${padLeft(r.interactionTokens, 8)} tok`);
  lines.push(`    turns                             : ${padLeft(r.turns, 8)}`);
  lines.push(`    total (catalogue x1)              : ${padLeft(r.totalSingleCopy, 8)} tok`);
  lines.push(`    total (catalogue resident/turn)   : ${padLeft(r.totalAmortized, 8)} tok`);
  return lines.join("\n");
}

export function renderReport(c: Comparison): string {
  const out: string[] = [];
  out.push("══════════════════════════════════════════════════════════════════");
  out.push("  mcp-cli-token-meter — tool-channel context cost comparison");
  out.push("══════════════════════════════════════════════════════════════════");
  out.push("");
  out.push(channelBlock("MCP", c.mcp));
  out.push("");
  out.push(channelBlock("CLI", c.cli));
  out.push("");
  out.push("  ── per-step breakdown (call tok / result tok) ───────────────────");
  out.push(
    "    " +
      pad("step", 18) +
      pad("MCP call", 10) +
      pad("MCP res", 10) +
      pad("CLI call", 10) +
      "CLI res",
  );
  for (let i = 0; i < c.mcp.steps.length; i++) {
    const m = c.mcp.steps[i];
    const l = c.cli.steps[i];
    out.push(
      "    " +
        pad(`${i + 1}. ${m.tool}`, 18) +
        pad(m.callTokens, 10) +
        pad(m.resultTokens, 10) +
        pad(l.callTokens, 10) +
        String(l.resultTokens),
    );
  }
  out.push("");
  out.push("  ── verdict ──────────────────────────────────────────────────────");
  out.push(`    single-copy ratio (MCP / CLI)      : ${c.singleCopyRatio}x`);
  out.push(`    amortized ratio  (MCP / CLI)       : ${c.amortizedRatio}x`);
  out.push(`    tokens saved by CLI (amortized)    : ${c.tokensSaved} tok`);
  out.push("");
  out.push("  The CLI channel keeps a tiny catalogue resident, so its per-turn");
  out.push("  tax is small; MCP's self-describing JSON Schema is re-presented on");
  out.push("  every turn, which is where the gap compounds. Neither is 'better' —");
  out.push("  the point is to MEASURE the trade-off and choose per workload.");
  out.push("══════════════════════════════════════════════════════════════════");
  return out.join("\n");
}
