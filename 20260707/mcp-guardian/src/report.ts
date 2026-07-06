/**
 * Human-readable and machine-readable report rendering.
 */
import { Summary } from "./scanner";
import { tierLabel } from "./severity";
import { CjsTier, Finding, ScanResult } from "./types";

const RESET = "\x1b[0m";
const COLORS: Record<CjsTier, string> = {
  4: "\x1b[41m\x1b[97m", // white on red
  3: "\x1b[31m", // red
  2: "\x1b[33m", // yellow
  1: "\x1b[36m", // cyan
  0: "\x1b[90m", // grey
};

export interface RenderOptions {
  color?: boolean;
  /** Hide findings below this tier. */
  minTier?: CjsTier;
}

function paint(tier: CjsTier, text: string, color: boolean): string {
  return color ? `${COLORS[tier]}${text}${RESET}` : text;
}

function renderFinding(f: Finding, color: boolean): string {
  const { severity } = f;
  const loc = [f.server, f.tool, f.field].filter(Boolean).join(" › ");
  const badge = paint(severity.tier, ` ${severity.label} `, color);
  const lines = [
    `${badge}  ${f.title}`,
    `    location : ${loc}`,
    `    rule     : ${f.ruleId}   index ${severity.index}   axes ` +
      `[cap ${severity.axes.capabilityGain} / breadth ${severity.axes.breadth} / ` +
      `weaponize ${severity.axes.easeOfWeaponization} / discover ${severity.axes.discoverability}]`,
    `    detail   : ${f.detail}`,
    `    fix      : ${f.remediation}`,
  ];
  if (f.reference) lines.push(`    ref      : ${f.reference}`);
  return lines.join("\n");
}

export function renderText(
  results: ScanResult[],
  summary: Summary,
  opts: RenderOptions = {},
): string {
  const color = opts.color ?? false;
  const minTier = opts.minTier ?? 0;
  const blocks: string[] = [];

  blocks.push("═".repeat(72));
  blocks.push("  mcp-guardian — MCP manifest security report");
  blocks.push("═".repeat(72));

  for (const r of results) {
    const shown = r.findings.filter((f) => f.severity.tier >= minTier);
    blocks.push("");
    blocks.push(`▮ server: ${r.server}  (${shown.length} finding(s))`);
    if (shown.length === 0) {
      blocks.push("    ✓ no findings at or above the requested tier");
      continue;
    }
    for (const f of shown) {
      blocks.push("");
      blocks.push(renderFinding(f, color));
    }
  }

  blocks.push("");
  blocks.push("─".repeat(72));
  blocks.push("  summary");
  blocks.push("─".repeat(72));
  blocks.push(`  servers scanned : ${summary.servers}`);
  blocks.push(`  total findings  : ${summary.total}`);
  for (let t = 4 as CjsTier; t >= 0; t = (t - 1) as CjsTier) {
    const n = summary.byTier[t] ?? 0;
    if (n > 0) blocks.push(`    ${tierLabel(t).padEnd(20)} : ${n}`);
  }
  blocks.push(`  highest tier    : ${tierLabel(summary.maxTier as CjsTier)}`);
  blocks.push("");
  return blocks.join("\n");
}

export function renderJson(results: ScanResult[], summary: Summary): string {
  return JSON.stringify({ summary, results }, null, 2);
}
