import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, scoreSkill, matchSkills } from "../src/matcher.ts";
import type { SkillCard, SkillFrontmatter } from "../src/types.ts";

test("tokenize lowercases and drops stop words", () => {
  assert.deepEqual(tokenize("Extract text FROM a PDF"), ["extract", "text", "pdf"]);
});

test("scoreSkill rewards overlap and respects keyword boost", () => {
  const card: SkillCard = {
    name: "pdf-invoice-extract",
    description: "Extract invoice fields from a PDF",
    dir: "/x",
  };
  const m = scoreSkill(tokenize("extract a pdf invoice"), card, ["invoice", "pdf"]);
  assert.ok(m.score > 0.5, `expected strong score, got ${m.score}`);
  assert.ok(m.matchedTerms.includes("pdf"));
  assert.ok(m.matchedTerms.includes("invoice"));
});

test("score is bounded to [0,1]", () => {
  const card: SkillCard = { name: "a-b", description: "alpha beta", dir: "/x" };
  const m = scoreSkill(tokenize("alpha beta a b"), card, ["alpha", "beta"]);
  assert.ok(m.score <= 1);
});

test("matchSkills ranks the most relevant skill first and filters below threshold", () => {
  const cards: SkillCard[] = [
    { name: "pdf-invoice-extract", description: "Extract invoice fields from a PDF", dir: "/a" },
    { name: "git-commit-message", description: "Write a git commit message", dir: "/b" },
    { name: "csv-data-profile", description: "Profile a CSV dataset", dir: "/c" },
  ];
  const meta = new Map<string, SkillFrontmatter>([
    ["pdf-invoice-extract", { name: "pdf-invoice-extract", description: "", keywords: ["pdf", "invoice"] }],
  ]);

  const results = matchSkills("pull fields from a pdf invoice", cards, meta);
  assert.equal(results[0]?.card.name, "pdf-invoice-extract");
  // Unrelated skills should not appear for this query.
  assert.ok(!results.some((r) => r.card.name === "git-commit-message"));
});

test("matchSkills returns empty when nothing is relevant", () => {
  const cards: SkillCard[] = [
    { name: "csv-data-profile", description: "Profile a CSV dataset", dir: "/c" },
  ];
  const results = matchSkills("translate japanese poetry", cards, new Map());
  assert.equal(results.length, 0);
});
