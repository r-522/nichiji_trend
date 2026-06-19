import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFrontmatter, asList, asString } from "../src/frontmatter.js";

test("parses scalar fields and inline list", () => {
  const raw = [
    "---",
    "name: PDF Extract",
    'description: "Pull text out of PDFs."',
    "keywords: [pdf, ocr, table]",
    "---",
    "",
    "# Body",
    "hello",
  ].join("\n");

  const { data, body } = parseFrontmatter(raw);
  assert.equal(asString(data["name"]), "PDF Extract");
  assert.equal(asString(data["description"]), "Pull text out of PDFs.");
  assert.deepEqual(asList(data["keywords"]), ["pdf", "ocr", "table"]);
  assert.equal(body, "# Body\nhello");
});

test("parses block-style list", () => {
  const raw = [
    "---",
    "name: X",
    "resources:",
    "  - scripts/extract.py",
    "  - REFERENCE.md",
    "---",
    "body",
  ].join("\n");

  const { data } = parseFrontmatter(raw);
  assert.deepEqual(asList(data["resources"]), ["scripts/extract.py", "REFERENCE.md"]);
});

test("file with no frontmatter is all body", () => {
  const { data, body } = parseFrontmatter("# just markdown\ntext");
  assert.deepEqual(data, {});
  assert.equal(body, "# just markdown\ntext");
});

test("unterminated frontmatter does not throw", () => {
  const { body } = parseFrontmatter("---\nname: X\nno closing fence");
  assert.match(body, /no closing fence/);
});
