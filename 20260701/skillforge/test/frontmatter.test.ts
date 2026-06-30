import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDocument } from "../src/frontmatter.ts";

test("parses scalars, lists and body", () => {
  const raw = [
    "---",
    "name: my-skill",
    'description: "Does a thing, well."',
    "version: 1.2.0",
    "keywords:",
    "  - alpha",
    "  - beta",
    "---",
    "",
    "# Body",
    "Hello.",
  ].join("\n");

  const { frontmatter, body } = parseDocument(raw);
  assert.equal(frontmatter.name, "my-skill");
  assert.equal(frontmatter.description, "Does a thing, well.");
  assert.equal(frontmatter.version, "1.2.0"); // version stays a string
  assert.deepEqual(frontmatter.keywords, ["alpha", "beta"]);
  assert.equal(body, "# Body\nHello.");
});

test("parses inline flow lists", () => {
  const { frontmatter } = parseDocument(
    "---\nname: x\nallowed-tools: [read, bash, write]\n---\nbody",
  );
  assert.deepEqual(frontmatter["allowed-tools"], ["read", "bash", "write"]);
});

test("parses a nested map (scripts)", () => {
  const { frontmatter } = parseDocument(
    "---\nname: x\nscripts:\n  parse: scripts/p.js\n  run: scripts/r.js\n---\nbody",
  );
  assert.deepEqual(frontmatter.scripts, {
    parse: "scripts/p.js",
    run: "scripts/r.js",
  });
});

test("coerces booleans and numbers but keeps versions as strings", () => {
  const { frontmatter } = parseDocument(
    "---\nname: x\nenabled: true\ncount: 42\n---\nbody",
  );
  assert.equal(frontmatter.enabled, true);
  assert.equal(frontmatter.count, 42);
});

test("no frontmatter returns full text as body", () => {
  const { frontmatter, body } = parseDocument("# Just markdown\ncontent");
  assert.deepEqual(frontmatter, {});
  assert.equal(body, "# Just markdown\ncontent");
});

test("unterminated frontmatter is treated as body", () => {
  const { frontmatter } = parseDocument("---\nname: x\nno closing delimiter");
  assert.deepEqual(frontmatter, {});
});
