import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, scoreChecks, resolveLlmsUrl } from "../src/auditor.js";
import type { FetchLike } from "../src/auditor.js";

/** Build a fake fetch that serves fixed bodies per URL. */
function fakeFetch(routes: Record<string, { status: number; body: string }>): FetchLike {
  return async (url) => {
    const hit = routes[url] ?? { status: 404, body: "" };
    return { status: hit.status, text: async () => hit.body };
  };
}

test("resolveLlmsUrl appends /llms.txt and defaults to https", () => {
  assert.equal(resolveLlmsUrl("acme.dev"), "https://acme.dev/llms.txt");
  assert.equal(resolveLlmsUrl("https://acme.dev/"), "https://acme.dev/llms.txt");
  assert.equal(resolveLlmsUrl("https://acme.dev/llms.txt"), "https://acme.dev/llms.txt");
});

test("a healthy llms.txt scores 1.0 and passes the core checks", async () => {
  const body = [
    "# Acme",
    "> A short summary.",
    "## Docs",
    "- [Quickstart](https://acme.dev/quickstart): Start here",
  ].join("\n");
  const report = await audit("acme.dev", {
    fetchImpl: fakeFetch({ "https://acme.dev/llms.txt": { status: 200, body } }),
  });

  assert.equal(report.httpStatus, 200);
  assert.equal(report.score, 1);
  const byId = Object.fromEntries(report.checks.map((c) => [c.id, c.status]));
  assert.equal(byId["llms-txt-present"], "pass");
  assert.equal(byId["llms-txt-valid"], "pass");
  assert.equal(byId["llms-txt-title"], "pass");
  assert.equal(byId["llms-txt-summary"], "pass");
});

test("a 404 fails presence and scores 0", async () => {
  const report = await audit("acme.dev", {
    fetchImpl: fakeFetch({}),
  });
  assert.equal(report.httpStatus, 404);
  assert.equal(report.score, 0);
  assert.equal(report.checks[0]!.id, "llms-txt-present");
  assert.equal(report.checks[0]!.status, "fail");
});

test("missing summary warns rather than fails", async () => {
  const body = "# Acme\n## Docs\n- [Q](https://acme.dev/q): d\n";
  const report = await audit("acme.dev", {
    fetchImpl: fakeFetch({ "https://acme.dev/llms.txt": { status: 200, body } }),
  });
  const summary = report.checks.find((c) => c.id === "llms-txt-summary");
  assert.equal(summary!.status, "warn");
  assert.ok(report.score < 1 && report.score > 0);
});

test("scoreChecks excludes not-applicable checks", () => {
  assert.equal(
    scoreChecks([
      { id: "a", title: "", status: "pass", detail: "" },
      { id: "b", title: "", status: "not-applicable", detail: "" },
    ]),
    1,
  );
  assert.equal(
    scoreChecks([
      { id: "a", title: "", status: "pass", detail: "" },
      { id: "b", title: "", status: "fail", detail: "" },
    ]),
    0.5,
  );
});
