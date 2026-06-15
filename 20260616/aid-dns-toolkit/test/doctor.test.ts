import { test } from "node:test";
import assert from "node:assert/strict";
import { doctor } from "../src/doctor.ts";

test("flags an embedded secret as an error", () => {
  const r = doctor("v=aid1;u=https://x.io/mcp;p=mcp;a=apikey;s=key sk-ABCD1234ABCD1234ABCD");
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.message.includes("secret")));
});

test("flags credentials embedded in the endpoint URL", () => {
  const r = doctor("v=aid1;u=https://user:pass@x.io/mcp;p=mcp");
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.field === "u" && i.message.includes("userinfo")));
});

test("warns when description and key id are absent", () => {
  const r = doctor("v=aid1;u=https://x.io/mcp;p=mcp");
  assert.equal(r.ok, true);
  assert.ok(r.issues.some((i) => i.field === "s"));
  assert.ok(r.issues.some((i) => i.field === "k"));
});

test("warns when endpoint is localhost but proto is not local", () => {
  const r = doctor("v=aid1;u=https://localhost:8080/mcp;p=mcp;s=Dev");
  assert.ok(r.issues.some((i) => i.field === "u" && i.message.includes("localhost")));
});

test("clean record with description + key id passes without security errors", () => {
  const r = doctor("v=aid1;u=https://x.io/mcp;p=mcp;a=pat;s=Assistant;k=key-1");
  assert.equal(r.ok, true);
});
