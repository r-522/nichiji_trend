#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { parse } from "./parser.js";
import { lintDocument, worstSeverity } from "./linter.js";
import { generate } from "./generator.js";
import { audit } from "./auditor.js";
import {
  formatAuditReport,
  formatDiagnostics,
  setColorEnabled,
} from "./reporter.js";
import type { GenerateSpec } from "./types.js";

const USAGE = `llmstxt-forge — tools for the llms.txt standard

Usage:
  llmstxt-forge lint <file> [--json] [--no-relative]
  llmstxt-forge parse <file> [--json]
  llmstxt-forge generate <spec.json> [-o <out>]
  llmstxt-forge audit <url> [--check-links] [--json] [--timeout <ms>]

Options:
  --json           Emit machine-readable JSON instead of a report.
  --no-relative    Do not warn about relative URLs (lint).
  --check-links    Probe every linked URL with a HEAD request (audit).
  --timeout <ms>   Per-request timeout for audit (default 8000).
  -o <out>         Write generator output to a file instead of stdout.
  -h, --help       Show this help.

Exit codes:
  0  success / no errors
  1  lint or audit found errors (or the file failed)
  2  bad usage
`;

interface Args {
  command: string | undefined;
  positionals: string[];
  flags: Set<string>;
  options: Map<string, string>;
}

function parseArgs(argv: string[]): Args {
  const flags = new Set<string>();
  const options = new Map<string, string>();
  const positionals: string[] = [];
  const withValue = new Set(["-o", "--timeout"]);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (withValue.has(a)) {
      options.set(a, argv[++i] ?? "");
    } else if (a.startsWith("-")) {
      flags.add(a);
    } else {
      positionals.push(a);
    }
  }
  return { command: positionals[0], positionals: positionals.slice(1), flags, options };
}

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);

  if (!process.stdout.isTTY || args.flags.has("--no-color")) {
    setColorEnabled(false);
  }
  if (args.flags.has("-h") || args.flags.has("--help") || !args.command) {
    process.stdout.write(USAGE);
    return args.command ? 0 : 2;
  }

  switch (args.command) {
    case "lint":
      return cmdLint(args);
    case "parse":
      return cmdParse(args);
    case "generate":
      return cmdGenerate(args);
    case "audit":
      return cmdAudit(args);
    default:
      process.stderr.write(`Unknown command: ${args.command}\n\n${USAGE}`);
      return 2;
  }
}

async function cmdLint(args: Args): Promise<number> {
  const file = args.positionals[0];
  if (!file) return usageError("lint requires a <file> argument.");
  const source = await readFile(file, "utf8");
  const doc = parse(source);
  const diags = lintDocument(doc, {
    flagRelativeUrls: !args.flags.has("--no-relative"),
  });

  if (args.flags.has("--json")) {
    process.stdout.write(JSON.stringify({ diagnostics: diags }, null, 2) + "\n");
  } else {
    process.stdout.write(formatDiagnostics(source, diags) + "\n");
  }
  return worstSeverity(diags) === "error" ? 1 : 0;
}

async function cmdParse(args: Args): Promise<number> {
  const file = args.positionals[0];
  if (!file) return usageError("parse requires a <file> argument.");
  const source = await readFile(file, "utf8");
  const doc = parse(source);
  if (args.flags.has("--json")) {
    // Drop the bulky raw source from the JSON view for readability.
    const { raw, ...rest } = doc;
    void raw;
    process.stdout.write(JSON.stringify(rest, null, 2) + "\n");
  } else {
    process.stdout.write(`Title:   ${doc.title ?? "(none)"}\n`);
    process.stdout.write(`Summary: ${doc.summary ?? "(none)"}\n`);
    process.stdout.write(`Sections: ${doc.sections.length}\n`);
    for (const s of doc.sections) {
      process.stdout.write(
        `  ## ${s.name}${s.optional ? " (optional)" : ""} — ${s.links.length} link(s)\n`,
      );
    }
  }
  return 0;
}

async function cmdGenerate(args: Args): Promise<number> {
  const file = args.positionals[0];
  if (!file) return usageError("generate requires a <spec.json> argument.");
  const spec = JSON.parse(await readFile(file, "utf8")) as GenerateSpec;
  let output: string;
  try {
    output = generate(spec);
  } catch (err) {
    process.stderr.write(`generate failed: ${(err as Error).message}\n`);
    return 1;
  }
  const out = args.options.get("-o");
  if (out) {
    await writeFile(out, output, "utf8");
    process.stderr.write(`Wrote ${output.length} bytes to ${out}\n`);
  } else {
    process.stdout.write(output);
  }
  return 0;
}

async function cmdAudit(args: Args): Promise<number> {
  const url = args.positionals[0];
  if (!url) return usageError("audit requires a <url> argument.");
  const timeout = Number(args.options.get("--timeout") ?? "8000");
  const report = await audit(url, {
    checkLinks: args.flags.has("--check-links"),
    timeoutMs: Number.isFinite(timeout) ? timeout : 8000,
  });

  if (args.flags.has("--json")) {
    const { document, ...rest } = report;
    void document;
    process.stdout.write(JSON.stringify(rest, null, 2) + "\n");
  } else {
    process.stdout.write(formatAuditReport(report) + "\n");
  }
  const failed = report.checks.some((c) => c.status === "fail");
  return failed ? 1 : 0;
}

function usageError(message: string): number {
  process.stderr.write(`${message}\n\n${USAGE}`);
  return 2;
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((err) => {
    process.stderr.write(`Fatal: ${(err as Error).message}\n`);
    process.exit(1);
  });
