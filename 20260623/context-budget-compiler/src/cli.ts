#!/usr/bin/env node
/**
 * CLI entry point for the Context Budget Compiler.
 *
 * Usage:
 *   ctx-compile <input.json> [--budget N] [--reserve N]
 *                            [--no-dedup] [--no-mitigate] [--json]
 *
 * The input JSON is either:
 *   - an array of ContextItem, or
 *   - an object: { "items": ContextItem[], "options"?: Partial<CompileOptions> }
 *
 * CLI flags override any options found in the input file.
 */

import { readFileSync } from "node:fs";
import { compileContext } from "./budget.ts";
import { formatReport } from "./report.ts";
import type { CompileOptions, ContextItem } from "./types.ts";

interface ParsedArgs {
  file?: string;
  budget?: number;
  reserve?: number;
  dedup: boolean;
  mitigate: boolean;
  json: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const args: ParsedArgs = {
    dedup: true,
    mitigate: true,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === undefined) continue;
    switch (a) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "--budget":
        args.budget = Number(argv[++i]);
        break;
      case "--reserve":
        args.reserve = Number(argv[++i]);
        break;
      case "--no-dedup":
        args.dedup = false;
        break;
      case "--no-mitigate":
        args.mitigate = false;
        break;
      case "--json":
        args.json = true;
        break;
      default:
        if (a.startsWith("-")) {
          throw new Error(`unknown flag: ${a}`);
        }
        args.file = a;
    }
  }
  return args;
}

const HELP = `context-budget-compiler — pack context items into a token budget

Usage:
  ctx-compile <input.json> [options]

Options:
  --budget N      Token budget for the context window (required if not in file)
  --reserve N     Tokens to reserve for the model response (default 0)
  --no-dedup      Disable duplicate document removal
  --no-mitigate   Disable lost-in-the-middle reordering
  --json          Emit the full result as JSON instead of a report
  -h, --help      Show this help

Input JSON:
  An array of ContextItem, or { "items": [...], "options": {...} }.
`;

function loadInput(file: string): { items: ContextItem[]; options: Partial<CompileOptions> } {
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  if (Array.isArray(parsed)) return { items: parsed, options: {} };
  if (parsed && Array.isArray(parsed.items)) {
    return { items: parsed.items, options: parsed.options ?? {} };
  }
  throw new Error("input must be an array of items or { items, options }");
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.file) {
    process.stdout.write(HELP);
    process.exit(args.help ? 0 : 1);
  }

  const { items, options } = loadInput(args.file);

  const budget = args.budget ?? options.budget;
  if (budget === undefined || Number.isNaN(budget)) {
    throw new Error("a token --budget is required (flag or input options.budget)");
  }

  const compileOptions: CompileOptions = {
    budget,
    reserveForResponse: args.reserve ?? options.reserveForResponse ?? 0,
    deduplicate: args.dedup && (options.deduplicate ?? true),
    mitigateLostInMiddle: args.mitigate && (options.mitigateLostInMiddle ?? true),
    compactionPlaceholder: options.compactionPlaceholder ?? true,
  };

  const result = compileContext(items, compileOptions);

  if (args.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } else {
    process.stdout.write(formatReport(result) + "\n");
  }
}

try {
  main();
} catch (err) {
  process.stderr.write(`error: ${(err as Error).message}\n`);
  process.exit(1);
}
