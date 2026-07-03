import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, specFromMarkdown } from "../src/generator.js";
import { parse } from "../src/parser.js";
import { lint } from "../src/linter.js";

test("generate emits a canonical, lint-clean document", () => {
  const out = generate({
    title: "Acme",
    summary: "A short summary.",
    info: ["Intro paragraph."],
    sections: [
      {
        name: "Docs",
        links: [
          { title: "Quickstart", url: "https://acme.dev/quickstart", description: "Start here" },
          { title: "API", url: "https://acme.dev/api", description: "Reference" },
        ],
      },
    ],
    optional: [
      { title: "Changelog", url: "https://acme.dev/changelog", description: "History" },
    ],
  });

  assert.ok(out.startsWith("# Acme\n"));
  assert.ok(out.endsWith("\n"));
  assert.ok(out.includes("## Optional"));
  // Round-trips cleanly: no error- or warning-level diagnostics. (The
  // `## Optional` section produces an informational LT014, which is expected.)
  const diags = lint(out);
  assert.equal(diags.filter((d) => d.severity === "error").length, 0);
  assert.equal(diags.filter((d) => d.severity === "warning").length, 0);
});

test("generate throws on an empty title", () => {
  assert.throws(() => generate({ title: "   " }), /title/);
});

test("generate round-trips through the parser", () => {
  const out = generate({
    title: "T",
    summary: "S",
    sections: [{ name: "Docs", links: [{ title: "A", url: "https://x.dev/a" }] }],
  });
  const doc = parse(out);
  assert.equal(doc.title, "T");
  assert.equal(doc.summary, "S");
  assert.equal(doc.sections[0]!.links[0]!.url, "https://x.dev/a");
});

test("specFromMarkdown derives titles and summaries from files", () => {
  const spec = specFromMarkdown(
    "My Project",
    [
      {
        path: "docs/intro.md",
        contents: "# Introduction\n> Learn the basics.\nbody",
        url: "https://p.dev/intro",
      },
      { path: "docs/no-heading.md", contents: "just text" },
    ],
    { summary: "Docs index." },
  );

  assert.equal(spec.title, "My Project");
  assert.equal(spec.summary, "Docs index.");
  const links = spec.sections![0]!.links;
  assert.equal(links[0]!.title, "Introduction");
  assert.equal(links[0]!.description, "Learn the basics.");
  assert.equal(links[0]!.url, "https://p.dev/intro");
  // Falls back to the file base name when there is no H1.
  assert.equal(links[1]!.title, "no-heading");
});
