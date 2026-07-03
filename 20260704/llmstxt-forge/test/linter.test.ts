import { test } from "node:test";
import assert from "node:assert/strict";
import { lint, worstSeverity } from "../src/linter.js";
import type { DiagnosticCode } from "../src/types.js";

function codes(src: string, opts?: { flagRelativeUrls?: boolean }): DiagnosticCode[] {
  return lint(src, opts).map((d) => d.code);
}

test("a well-formed document has no errors or warnings", () => {
  const src = [
    "# Acme",
    "> A short summary.",
    "## Docs",
    "- [Quickstart](https://acme.dev/quickstart): How to start",
    "- [Guide](https://acme.dev/guide): Deep dive",
  ].join("\n");
  const diags = lint(src);
  assert.equal(worstSeverity(diags), null);
});

test("missing title is an error (LT001)", () => {
  assert.ok(codes("> just a summary\n").includes("LT001"));
});

test("missing summary is a warning (LT002)", () => {
  assert.ok(codes("# Title only\n").includes("LT002"));
});

test("empty document reports LT011 only", () => {
  assert.deepEqual(codes("   \n  \n"), ["LT011"]);
});

test("multiple H1 headings warn (LT003)", () => {
  assert.ok(codes("# One\n# Two\n> s\n").includes("LT003"));
});

test("deep headings warn (LT004)", () => {
  assert.ok(codes("# T\n> s\n### too deep\n").includes("LT004"));
});

test("relative URLs warn by default (LT009) and can be silenced", () => {
  const src = "# T\n> s\n## S\n- [rel](/docs/x): d\n";
  assert.ok(codes(src).includes("LT009"));
  assert.ok(!codes(src, { flagRelativeUrls: false }).includes("LT009"));
});

test("insecure http URLs warn (LT010)", () => {
  assert.ok(codes("# T\n> s\n## S\n- [x](http://x.dev): d\n").includes("LT010"));
});

test("duplicate URLs warn (LT008)", () => {
  const src = "# T\n> s\n## S\n- [a](https://x.dev): d\n- [b](https://x.dev): d\n";
  assert.ok(codes(src).includes("LT008"));
});

test("missing link description is info (LT007)", () => {
  assert.ok(codes("# T\n> s\n## S\n- [a](https://x.dev)\n").includes("LT007"));
});

test("Optional section is reported as info (LT014)", () => {
  const src = "# T\n> s\n## Optional\n- [a](https://x.dev): d\n";
  assert.ok(codes(src).includes("LT014"));
});

test("diagnostics are sorted errors-first", () => {
  const diags = lint("## S\n- [a](/x)\n");
  assert.equal(diags[0]!.severity, "error");
});
