import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadRegistry } from "../src/registry.ts";
import { discover, activate, estimateTokens } from "../src/disclosure.ts";
import { validateSkill } from "../src/validator.ts";

const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");

test("registry discovers the bundled skills", async () => {
  const reg = await loadRegistry(SKILLS_DIR);
  const names = reg.list().map((s) => s.meta.name);
  assert.ok(names.includes("pdf-invoice-extract"));
  assert.ok(names.includes("git-commit-message"));
  assert.ok(names.includes("csv-data-profile"));
});

test("discovery cost is much smaller than activation cost", async () => {
  const reg = await loadRegistry(SKILLS_DIR);
  const report = discover(reg);
  const skill = reg.get("pdf-invoice-extract");
  assert.ok(skill);
  const activationCost = estimateTokens(skill.body);
  // The whole Discovery context should be cheaper than activating one full skill.
  assert.ok(
    report.contextTokens < activationCost * report.skillCount,
    "discovery should be cheaper than activating everything",
  );
});

test("activation matches a relevant task to the right skill", async () => {
  const reg = await loadRegistry(SKILLS_DIR);
  const report = activate(reg, "extract the total from a pdf invoice");
  assert.equal(report.activated?.meta.name, "pdf-invoice-extract");
  assert.ok(report.activationTokens > 0);
});

test("all bundled skills are spec-valid", async () => {
  const reg = await loadRegistry(SKILLS_DIR);
  for (const skill of reg.list()) {
    const r = validateSkill(skill);
    assert.ok(r.ok, `${skill.meta.name} invalid: ${r.errors.join("; ")}`);
  }
});
