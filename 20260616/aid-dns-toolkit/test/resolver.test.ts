import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAgent, zoneLookup } from "../src/resolver.ts";

const zone = {
  "_agent.example.com": [
    "v=aid1;u=https://api.example.com/a2a;p=a2a;s=Base",
  ],
  "_agent._mcp.example.com": [
    "v=aid1;u=https://api.example.com/mcp;p=mcp;s=MCP",
  ],
  "_agent.baseonly.io": [
    "v=aid1;u=https://api.baseonly.io/mcp;p=mcp",
  ],
};
const lookup = zoneLookup(zone);

test("prefers proto-specific record when proto is requested", async () => {
  const r = await resolveAgent("example.com", { proto: "mcp", lookup });
  assert.equal(r.ok, true);
  assert.equal(r.source, "proto");
  assert.equal(r.name, "_agent._mcp.example.com");
  assert.equal(r.record?.proto, "mcp");
});

test("falls back to base record when no proto-specific record exists", async () => {
  const r = await resolveAgent("baseonly.io", { proto: "mcp", lookup });
  assert.equal(r.ok, true);
  assert.equal(r.source, "base");
  assert.equal(r.record?.uri, "https://api.baseonly.io/mcp");
});

test("uses base record when no proto requested", async () => {
  const r = await resolveAgent("example.com", { lookup });
  assert.equal(r.source, "base");
  assert.equal(r.record?.proto, "a2a");
});

test("reports not-found cleanly", async () => {
  const r = await resolveAgent("nope.test", { proto: "mcp", lookup });
  assert.equal(r.ok, false);
  assert.equal(r.record, null);
  assert.ok(r.issues.some((i) => i.message.includes("no AID record")));
});

test("zoneLookup matches owner names with or without trailing dot", async () => {
  const r = await resolveAgent("example.com.", { lookup });
  assert.equal(r.ok, true);
});
