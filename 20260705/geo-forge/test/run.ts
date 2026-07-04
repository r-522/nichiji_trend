/**
 * Tiny zero-dependency test runner. Run with `npm test` (after `npm run build`).
 */
import { generate } from "../src/generate.js";
import { validate } from "../src/validate.js";
import { score } from "../src/score.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const sampleSite = join(here, "..", "..", "examples", "sample-site");

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (e) {
    failed++;
    console.log(`  \x1b[31m✗ ${name}\x1b[0m`);
    console.log(`      ${(e as Error).message}`);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

console.log("\ngeo-forge tests\n");

test("generate produces a valid, spec-compliant llms.txt", () => {
  const res = generate({
    root: sampleSite,
    baseUrl: "https://acme.dev",
    siteName: "Acme Docs",
  });
  assert(res.pageCount > 0, "expected pages to be discovered");
  assert(res.llmsTxt.startsWith("# Acme Docs"), "must start with H1 project name");
  assert(res.llmsTxt.includes("\n> "), "must contain a blockquote summary");
  assert(/^- \[.+\]\(https:\/\/acme\.dev\/.+\)/m.test(res.llmsTxt), "must contain link items");
  const v = validate(res.llmsTxt);
  assert(v.ok, "generated llms.txt should validate: " + v.errors.join("; "));
});

test("generate --full inlines page content", () => {
  const res = generate({
    root: sampleSite,
    baseUrl: "https://acme.dev",
    siteName: "Acme Docs",
    full: true,
  });
  assert(res.llmsFullTxt !== undefined, "expected llms-full.txt");
  assert(res.llmsFullTxt!.includes("Source: https://acme.dev/"), "full text should cite sources");
});

test("validate rejects a document with no H1", () => {
  const v = validate("> just a summary\n\n## Section\n- [x](https://a.com)");
  assert(!v.ok, "should be invalid");
  assert(v.errors.some((e) => /H1/.test(e)), "should complain about missing H1");
});

test("validate flags malformed link items", () => {
  const doc = "# Title\n\n> summary\n\n## Docs\n- broken item without link\n";
  const v = validate(doc);
  assert(!v.ok, "malformed link should be an error");
  assert(v.errors.some((e) => /malformed/.test(e)), "should report malformed link");
});

test("validate warns on relative link targets", () => {
  const doc = "# Title\n\n> summary\n\n## Docs\n- [rel](docs/x.md)\n";
  const v = validate(doc);
  assert(v.ok, "relative link is a warning, not an error");
  assert(v.warnings.some((w) => /absolute URL/.test(w)), "should warn about relative link");
});

test("score rewards citable content over thin content", () => {
  const strong = `---
title: What is Vector Search?
date: 2026-06-30
---
# What is Vector Search?

Vector search is a retrieval technique that ranks documents by embedding
similarity. In 2026 benchmarks it cut irrelevant results by 38% versus keyword
search.

> "Embeddings turn meaning into geometry," notes the FAISS team.

## How it works
- Encode text into vectors
- Index with HNSW
- Query by nearest neighbour

See the [FAISS paper](https://arxiv.org/abs/1702.08734) for details. Studies
show 42% higher recall on semantic queries.`;

  const weak = `# Notes

Some thoughts about stuff. It is nice. We like it. More later maybe.`;

  const s1 = score(strong).score;
  const s2 = score(weak).score;
  assert(s1 > s2, `strong (${s1}) should outscore weak (${s2})`);
  assert(s1 >= 60, `strong content should score reasonably, got ${s1}`);
});

test("score detects JSON-LD only in HTML mode", () => {
  const html = `<html><head><title>Guide</title>
<script type="application/ld+json">{"@type":"Article"}</script></head>
<body><h1>Guide</h1><p>A guide is a document. Updated 2026-06-01.</p></body></html>`;
  const r = score(html, { isHtml: true });
  const schema = r.factors.find((f) => f.key === "schema")!;
  assert(schema.ratio === 1, "should detect JSON-LD in HTML");
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
