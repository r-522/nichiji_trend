/**
 * Test suite for mcp-guardian. Run with: npm test  (uses node:test via ts-node)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { scan, summarize } from "../src/scanner";
import { score } from "../src/severity";
import { ScanResult } from "../src/types";

const FIXTURES = join(__dirname, "..", "fixtures");

function loadScan(file: string): ScanResult {
  const raw = JSON.parse(readFileSync(join(FIXTURES, file), "utf8"));
  return scan(raw, file);
}

function ruleIds(result: ScanResult): Set<string> {
  return new Set(result.findings.map((f) => f.ruleId));
}

test("vulnerable fixture trips every major detector", () => {
  const result = loadScan("vulnerable-server.json");
  const ids = ruleIds(result);
  for (const expected of [
    "MCP-TOOL-POISONING",
    "MCP-PATH-TRAVERSAL",
    "MCP-COMMAND-INJECTION",
    "MCP-MISSING-AUTH",
    "MCP-INSECURE-TRANSPORT",
    "MCP-TOKEN-PASSTHROUGH",
    "MCP-RUG-PULL",
    "MCP-TOOL-SHADOWING",
    "MCP-EXCESSIVE-SCOPE",
  ]) {
    assert.ok(ids.has(expected), `expected finding ${expected}`);
  }
});

test("missing auth on network transport is Critical (CJS-4)", () => {
  const result = loadScan("vulnerable-server.json");
  const auth = result.findings.find((f) => f.ruleId === "MCP-MISSING-AUTH");
  assert.ok(auth, "missing-auth finding present");
  assert.equal(auth!.severity.tier, 4);
});

test("findings are ranked by descending severity index", () => {
  const result = loadScan("vulnerable-server.json");
  const indices = result.findings.map((f) => f.severity.index);
  const sorted = [...indices].sort((a, b) => b - a);
  assert.deepEqual(indices, sorted);
});

test("safe fixture produces no findings", () => {
  const result = loadScan("safe-server.json");
  assert.equal(result.findings.length, 0, JSON.stringify(result.findings, null, 2));
});

test("tool poisoning detects invisible characters and injected instructions", () => {
  const result = loadScan("vulnerable-server.json");
  const poison = result.findings.filter((f) => f.ruleId === "MCP-TOOL-POISONING");
  assert.ok(poison.length >= 2, "expected at least an injection + invisible-char finding");
});

test("severity scoring: exponential index and tier clamping", () => {
  const crit = score({ capabilityGain: 4, breadth: 4, easeOfWeaponization: 4, discoverability: 4 });
  assert.equal(crit.tier, 4);
  assert.equal(crit.index, 16); // 2^4

  const info = score({ capabilityGain: 0, breadth: 0, easeOfWeaponization: 0, discoverability: 0 });
  assert.equal(info.tier, 0);
  assert.equal(info.index, 1); // 2^0

  // Out-of-range axes are clamped, not trusted.
  const clamped = score({ capabilityGain: 99, breadth: -5, easeOfWeaponization: 4, discoverability: 4 });
  assert.ok(clamped.tier >= 0 && clamped.tier <= 4);
});

test("summary aggregates tiers across servers", () => {
  const results = [loadScan("vulnerable-server.json"), loadScan("safe-server.json")];
  const s = summarize(results);
  assert.equal(s.servers, 2);
  assert.ok(s.total > 0);
  assert.equal(s.maxTier, 4);
});

test("parser is permissive: a nameless empty object scans without throwing", () => {
  const result = scan({}, "empty.json");
  assert.equal(result.server, "empty.json");
  // An empty manifest has no pinned version, which is itself a rug-pull risk;
  // the point of this test is that parsing does not throw on partial input.
  assert.ok(Array.isArray(result.findings));
  assert.deepEqual(
    new Set(result.findings.map((f) => f.ruleId)),
    new Set(["MCP-RUG-PULL"]),
  );
});
