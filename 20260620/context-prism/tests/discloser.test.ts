import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadWorkspace } from "../src/loader.js";
import { route } from "../src/router.js";
import { discloseContext, savingsPct, naiveWorkspaceTokens } from "../src/discloser.js";
import { lintWorkspace } from "../src/linter.js";
import { DisclosureLevel } from "../src/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
// dist/tests -> ../../examples/workspace
const WS = resolve(HERE, "..", "..", "examples", "workspace");

test("example workspace loads with three skills", () => {
  const ws = loadWorkspace(WS);
  assert.equal(ws.skills.length, 3);
  assert.ok(ws.agents.includes("Acme Data Platform"));
});

test("progressive disclosure costs strictly less than a naive dump", () => {
  const ws = loadWorkspace(WS);
  const matches = route(ws.skills, "extract a table from a scanned pdf invoice");
  const lvl2 = discloseContext(ws, matches, DisclosureLevel.Resource);
  assert.ok(lvl2.disclosedTokens < lvl2.naiveTokens);
  assert.ok(savingsPct(lvl2) > 0);
  assert.deepEqual(lvl2.disclosed, ["pdf-extract"]);
});

test("higher levels disclose more tokens", () => {
  const ws = loadWorkspace(WS);
  const matches = route(ws.skills, "slow postgres query index");
  const l0 = discloseContext(ws, matches, DisclosureLevel.Metadata).disclosedTokens;
  const l1 = discloseContext(ws, matches, DisclosureLevel.Body).disclosedTokens;
  const l2 = discloseContext(ws, matches, DisclosureLevel.Resource).disclosedTokens;
  assert.ok(l0 <= l1);
  assert.ok(l1 <= l2);
  assert.ok(l2 <= naiveWorkspaceTokens(ws));
});

test("the bundled example workspace is lint-clean", () => {
  const ws = loadWorkspace(WS);
  const errors = lintWorkspace(ws).filter((i) => i.level === "error");
  assert.deepEqual(errors, []);
});
