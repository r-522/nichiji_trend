#!/usr/bin/env node
/**
 * mcp-guardian CLI.
 *
 *   mcp-guardian scan <file...> [options]
 *
 * Options:
 *   --json              Emit a JSON report instead of the text report.
 *   --min-tier <0..4>   Hide findings below this CJS tier in the text report.
 *   --fail-on <0..4>    Exit non-zero if any finding is at/above this tier
 *                       (default 3). Use for CI gating.
 *   --no-color          Disable ANSI colors.
 *   -h, --help          Show help.
 *
 * Exit codes: 0 = clean (below --fail-on), 2 = findings gate tripped,
 * 1 = usage / IO error.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { renderJson, renderText } from "./report";
import { ManifestParseError, scan, summarize } from "./scanner";
import { CjsTier, ScanResult } from "./types";

interface Options {
  files: string[];
  json: boolean;
  minTier: CjsTier;
  failOn: CjsTier;
  color: boolean;
}

const HELP = `mcp-guardian — static security scanner for MCP server manifests

USAGE
  mcp-guardian scan <file...> [options]

OPTIONS
  --json              Emit a JSON report
  --min-tier <0..4>   Hide findings below this CJS tier (text report)
  --fail-on <0..4>    Exit code 2 if any finding >= this tier (default 3)
  --no-color          Disable ANSI colors
  -h, --help          Show this help

EXAMPLES
  mcp-guardian scan fixtures/vulnerable-server.json
  mcp-guardian scan servers/*.json --fail-on 4 --json
`;

function parseTier(value: string | undefined, flag: string): CjsTier {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 4) {
    throw new Error(`${flag} expects an integer 0..4, got "${value}"`);
  }
  return n as CjsTier;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { files: [], json: false, minTier: 0, failOn: 3, color: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--json":
        opts.json = true;
        break;
      case "--no-color":
        opts.color = false;
        break;
      case "--min-tier":
        opts.minTier = parseTier(argv[++i], "--min-tier");
        break;
      case "--fail-on":
        opts.failOn = parseTier(argv[++i], "--fail-on");
        break;
      default:
        if (arg.startsWith("-")) throw new Error(`unknown option: ${arg}`);
        opts.files.push(arg);
    }
  }
  return opts;
}

function scanFile(file: string): ScanResult {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    throw new Error(`cannot read ${file}: ${(err as Error).message}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new Error(`invalid JSON in ${file}: ${(err as Error).message}`);
  }
  return scan(raw, basename(file));
}

function main(argv: string[]): number {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    process.stdout.write(HELP);
    return argv.length === 0 ? 1 : 0;
  }

  const [command, ...rest] = argv;
  if (command !== "scan") {
    process.stderr.write(`unknown command: ${command}\n\n${HELP}`);
    return 1;
  }

  let opts: Options;
  try {
    opts = parseArgs(rest);
  } catch (err) {
    process.stderr.write(`error: ${(err as Error).message}\n`);
    return 1;
  }

  if (opts.files.length === 0) {
    process.stderr.write("error: no manifest files given\n\n" + HELP);
    return 1;
  }

  const results: ScanResult[] = [];
  for (const file of opts.files) {
    try {
      results.push(scanFile(file));
    } catch (err) {
      const msg = err instanceof ManifestParseError ? err.message : (err as Error).message;
      process.stderr.write(`error: ${msg}\n`);
      return 1;
    }
  }

  const summary = summarize(results);
  const color = opts.color && process.stdout.isTTY === true;
  process.stdout.write(
    opts.json
      ? renderJson(results, summary) + "\n"
      : renderText(results, summary, { color, minTier: opts.minTier }),
  );

  return summary.maxTier >= opts.failOn ? 2 : 0;
}

process.exit(main(process.argv.slice(2)));
