import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser.js";

test("parses title, summary, info and sections", () => {
  const src = [
    "# Acme Docs",
    "",
    "> Everything an agent needs to use Acme.",
    "",
    "Some free-form intro paragraph.",
    "",
    "## Docs",
    "",
    "- [Quickstart](https://acme.dev/quickstart): Get running in 5 minutes",
    "- [API](https://acme.dev/api)",
    "",
    "## Optional",
    "",
    "- [Changelog](https://acme.dev/changelog): Release history",
  ].join("\n");

  const doc = parse(src);
  assert.equal(doc.title, "Acme Docs");
  assert.equal(doc.summary, "Everything an agent needs to use Acme.");
  assert.deepEqual(doc.info, ["Some free-form intro paragraph."]);
  assert.equal(doc.sections.length, 2);

  const [docs, optional] = doc.sections;
  assert.equal(docs!.name, "Docs");
  assert.equal(docs!.optional, false);
  assert.equal(docs!.links.length, 2);
  assert.equal(docs!.links[0]!.title, "Quickstart");
  assert.equal(docs!.links[0]!.url, "https://acme.dev/quickstart");
  assert.equal(docs!.links[0]!.description, "Get running in 5 minutes");
  assert.equal(docs!.links[1]!.description, null);

  assert.equal(optional!.optional, true);
});

test("multi-line blockquote is joined into one summary", () => {
  const doc = parse("# T\n> line one\n> line two\n");
  assert.equal(doc.summary, "line one line two");
});

test("handles CRLF line endings", () => {
  const doc = parse("# T\r\n> S\r\n## Sec\r\n- [a](https://x.dev)\r\n");
  assert.equal(doc.title, "T");
  assert.equal(doc.summary, "S");
  assert.equal(doc.sections[0]!.links[0]!.url, "https://x.dev");
});

test("non-link bullets inside a section become notes, not links", () => {
  const doc = parse("# T\n## Sec\n- just a plain bullet\n- [ok](https://x.dev)\n");
  const sec = doc.sections[0]!;
  assert.equal(sec.links.length, 1);
  assert.equal(sec.notes.length, 1);
});

test("empty input yields an empty document", () => {
  const doc = parse("");
  assert.equal(doc.title, null);
  assert.equal(doc.summary, null);
  assert.equal(doc.sections.length, 0);
});

test("only the first H1 becomes the title", () => {
  const doc = parse("# First\n# Second\n");
  assert.equal(doc.title, "First");
});
