/**
 * index.ts — CLI entry point.
 *
 * Usage:
 *   node --experimental-strip-types src/index.ts            # pretty report
 *   node --experimental-strip-types src/index.ts --json     # machine-readable
 *
 * (See package.json scripts for convenient aliases: `npm start`, `npm run json`.)
 */

import { McpChannel, CliChannel } from "./channel.ts";
import { compare, runScenario } from "./harness.ts";
import { renderReport } from "./report.ts";
import { DEFAULT_SCENARIO } from "./scenario.ts";
import { createRegistry, DEFAULT_TOOLS } from "./tools.ts";

export function buildComparison() {
  const registry = createRegistry(DEFAULT_TOOLS);
  const mcp = runScenario(registry, new McpChannel(), DEFAULT_SCENARIO);
  const cli = runScenario(registry, new CliChannel(), DEFAULT_SCENARIO);
  return compare(mcp, cli);
}

function main(argv: readonly string[]): void {
  const comparison = buildComparison();
  if (argv.includes("--json")) {
    process.stdout.write(JSON.stringify(comparison, null, 2) + "\n");
  } else {
    process.stdout.write(renderReport(comparison) + "\n");
  }
}

import { fileURLToPath } from "node:url";

// Only run when invoked directly, not when imported by the test suite.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2));
}
