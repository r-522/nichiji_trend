import type { AuditReport, Diagnostic, Severity } from "./types.js";

const COLOR = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  green: "\x1b[32m",
  gray: "\x1b[90m",
} as const;

let colorEnabled = true;

/** Toggle ANSI colouring (disabled automatically when stdout is not a TTY). */
export function setColorEnabled(on: boolean): void {
  colorEnabled = on;
}

function c(code: keyof typeof COLOR, text: string): string {
  return colorEnabled ? `${COLOR[code]}${text}${COLOR.reset}` : text;
}

const SEVERITY_STYLE: Record<Severity, { color: keyof typeof COLOR; label: string }> =
  {
    error: { color: "red", label: "error" },
    warning: { color: "yellow", label: "warn " },
    info: { color: "blue", label: "info " },
  };

/** Render lint diagnostics as a human-readable report. */
export function formatDiagnostics(source: string, diags: Diagnostic[]): string {
  if (diags.length === 0) {
    return c("green", "✓ ") + "No problems found — this llms.txt looks good.";
  }

  const lines: string[] = [];
  for (const d of diags) {
    const style = SEVERITY_STYLE[d.severity];
    const loc = d.line !== null ? c("gray", `:${d.line}`) : "";
    lines.push(
      `${c(style.color, style.label)} ${c("dim", d.code)}${loc}  ${d.message}`,
    );
  }

  const counts = tally(diags);
  lines.push("");
  lines.push(
    c("bold", "Summary: ") +
      `${counts.error} error(s), ${counts.warning} warning(s), ${counts.info} info.`,
  );
  return lines.join("\n");
}

/** Render an audit report as a human-readable table. */
export function formatAuditReport(report: AuditReport): string {
  const lines: string[] = [];
  lines.push(c("bold", `Agentic Browsing audit — ${report.url}`));
  lines.push(
    c("gray", `HTTP ${report.httpStatus ?? "—"}  ·  score ${scoreLabel(report.score)}`),
  );
  lines.push("");

  const glyph = {
    pass: c("green", "✓ pass"),
    fail: c("red", "✗ fail"),
    warn: c("yellow", "! warn"),
    "not-applicable": c("gray", "· n/a "),
  } as const;

  for (const check of report.checks) {
    lines.push(`${glyph[check.status]}  ${c("bold", check.title)}`);
    lines.push(`        ${c("dim", check.detail)}`);
  }

  if (report.diagnostics.length) {
    lines.push("");
    lines.push(c("bold", "Lint details:"));
    lines.push(formatDiagnostics(report.document?.raw ?? "", report.diagnostics));
  }
  return lines.join("\n");
}

function scoreLabel(score: number): string {
  const pct = Math.round(score * 100);
  const key: keyof typeof COLOR = pct >= 90 ? "green" : pct >= 50 ? "yellow" : "red";
  return c(key, `${pct}%`);
}

function tally(diags: Diagnostic[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const d of diags) counts[d.severity] += 1;
  return counts;
}
