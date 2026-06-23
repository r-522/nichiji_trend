/**
 * Tests run on Node's built-in test runner with TypeScript type-stripping:
 *   node --experimental-strip-types --test tests/*.test.ts
 * (aliased as `npm test`). No third-party dependencies.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { estimateTokens, estimateTokensAll } from "../src/tokenizer.ts";
import { CliChannel, McpChannel } from "../src/channel.ts";
import { compare, runScenario } from "../src/harness.ts";
import { DEFAULT_SCENARIO } from "../src/scenario.ts";
import { createRegistry, DEFAULT_TOOLS } from "../src/tools.ts";
import { buildComparison } from "../src/index.ts";

test("tokenizer is deterministic and handles empty input", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("hello"), estimateTokens("hello"));
  assert.ok(estimateTokens("hello world") > 0);
});

test("tokenizer charges punctuation, so JSON costs more than plain words", () => {
  const json = `{"name":"search","args":{"q":"x","n":3}}`;
  const plain = "search q x n 3";
  assert.ok(estimateTokens(json) > estimateTokens(plain));
});

test("estimateTokensAll equals the sum of parts", () => {
  const parts = ["alpha beta", "{\"k\":1}", ""];
  const sum = parts.reduce((acc, p) => acc + estimateTokens(p), 0);
  assert.equal(estimateTokensAll(parts), sum);
});

test("registry rejects duplicate tool names", () => {
  assert.throws(() => createRegistry([DEFAULT_TOOLS[0], DEFAULT_TOOLS[0]]));
});

test("scenario actually executes tools and produces outputs", () => {
  const registry = createRegistry(DEFAULT_TOOLS);
  const report = runScenario(registry, new CliChannel(), DEFAULT_SCENARIO);
  assert.equal(report.steps.length, DEFAULT_SCENARIO.length);
  for (const step of report.steps) {
    assert.ok(step.output !== undefined && step.output !== null);
    assert.ok(step.callTokens > 0);
    assert.ok(step.resultTokens > 0);
  }
});

test("unknown tool in a scenario throws", () => {
  const registry = createRegistry(DEFAULT_TOOLS);
  assert.throws(() =>
    runScenario(registry, new CliChannel(), [{ tool: "does_not_exist", args: {} }]),
  );
});

test("MCP catalogue is much larger than the CLI catalogue", () => {
  const registry = createRegistry(DEFAULT_TOOLS);
  const mcp = runScenario(registry, new McpChannel(), DEFAULT_SCENARIO);
  const cli = runScenario(registry, new CliChannel(), DEFAULT_SCENARIO);
  assert.ok(mcp.catalogueTokens > cli.catalogueTokens * 2);
});

test("CLI spends fewer total tokens than MCP, both measures", () => {
  const registry = createRegistry(DEFAULT_TOOLS);
  const mcp = runScenario(registry, new McpChannel(), DEFAULT_SCENARIO);
  const cli = runScenario(registry, new CliChannel(), DEFAULT_SCENARIO);
  const c = compare(mcp, cli);
  assert.ok(c.cli.totalSingleCopy < c.mcp.totalSingleCopy);
  assert.ok(c.cli.totalAmortized < c.mcp.totalAmortized);
  assert.ok(c.singleCopyRatio > 1);
  assert.ok(c.amortizedRatio > c.singleCopyRatio); // resident tax compounds
  assert.ok(c.tokensSaved > 0);
});

test("buildComparison wires the default scenario end-to-end", () => {
  const c = buildComparison();
  assert.equal(c.mcp.turns, DEFAULT_SCENARIO.length);
  assert.equal(c.cli.turns, DEFAULT_SCENARIO.length);
  assert.ok(c.amortizedRatio > 1);
});
