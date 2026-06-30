import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeFrontmatter } from "../src/skill.ts";
import { validateSkill } from "../src/validator.ts";
import type { Skill } from "../src/types.ts";

function fakeSkill(fm: Record<string, unknown>, body = "instructions here"): Skill {
  const meta = normalizeFrontmatter(fm);
  return { dir: "/tmp/x", path: "/tmp/x/SKILL.md", meta, body };
}

test("flags missing required fields", () => {
  const r = validateSkill(fakeSkill({}));
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("name")));
  assert.ok(r.errors.some((e) => e.includes("description")));
});

test("rejects non-kebab-case names", () => {
  const r = validateSkill(fakeSkill({ name: "My_Skill", description: "x".repeat(30) }));
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("kebab-case")));
});

test("rejects an empty instruction body", () => {
  const r = validateSkill(fakeSkill({ name: "ok-skill", description: "x".repeat(30) }, "   "));
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("empty instruction body")));
});

test("flags a declared script that does not exist", () => {
  const r = validateSkill(
    fakeSkill({
      name: "ok-skill",
      description: "x".repeat(30),
      scripts: { run: "scripts/missing.js" },
    }),
  );
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("missing file")));
});

test("a complete skill passes with no errors", () => {
  const r = validateSkill(
    fakeSkill({
      name: "good-skill",
      description: "A sufficiently descriptive description of the skill.",
      version: "1.0.0",
      license: "MIT",
      keywords: ["one", "two"],
    }),
  );
  assert.ok(r.ok, r.errors.join("; "));
  assert.equal(r.warnings.length, 0);
});
