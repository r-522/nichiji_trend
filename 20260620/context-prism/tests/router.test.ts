import { test } from "node:test";
import assert from "node:assert/strict";
import { route, tokenize } from "../src/router.js";
import type { Skill } from "../src/types.js";

function mkSkill(id: string, description: string, keywords: string[]): Skill {
  return { id, name: id, description, keywords, body: "", resources: [], dir: "" };
}

const skills = [
  mkSkill("pdf-extract", "Extract text and tables from PDF documents", ["pdf", "ocr", "table"]),
  mkSkill("sql-tuning", "Speed up slow Postgres queries", ["sql", "postgres", "slow", "index"]),
  mkSkill("release-notes", "Generate changelog from PRs", ["release", "changelog"]),
];

test("tokenize drops stopwords and punctuation", () => {
  assert.deepEqual(tokenize("How do I extract a PDF?!"), ["extract", "pdf"]);
});

test("routes a query to the single relevant skill", () => {
  const matches = route(skills, "extract a table from this pdf");
  assert.equal(matches[0]?.skill.id, "pdf-extract");
  assert.ok(matches[0]!.score >= 6); // pdf + table keyword hits
});

test("ranks the better keyword match first", () => {
  const matches = route(skills, "my postgres query is slow, need an index");
  assert.equal(matches[0]?.skill.id, "sql-tuning");
});

test("no match returns empty", () => {
  assert.equal(route(skills, "make me a sandwich").length, 0);
});

test("matched skill exposes its hits for explainability", () => {
  const [top] = route(skills, "pdf ocr");
  assert.ok(top!.hits.includes("pdf"));
  assert.ok(top!.hits.includes("ocr"));
});
