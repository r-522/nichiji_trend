import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseRecord,
  serializeRecord,
  recordName,
  type AidRecord,
} from "../src/record.ts";

test("parses a minimal valid record", () => {
  const r = parseRecord("v=aid1;u=https://api.example.com/mcp;p=mcp");
  assert.equal(r.ok, true);
  assert.equal(r.record?.version, "aid1");
  assert.equal(r.record?.uri, "https://api.example.com/mcp");
  assert.equal(r.record?.proto, "mcp");
});

test("accepts long-form aliases and is whitespace tolerant", () => {
  const r = parseRecord("version=aid1 ; uri=https://x.io/a2a ; proto=a2a ; desc=Hi");
  assert.equal(r.ok, true);
  assert.equal(r.record?.proto, "a2a");
  assert.equal(r.record?.desc, "Hi");
});

test("flags missing required keys as errors", () => {
  const r = parseRecord("v=aid1;p=mcp");
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.level === "error" && i.field === "u"));
});

test("rejects wrong version", () => {
  const r = parseRecord("v=aid2;u=https://x.io/mcp;p=mcp");
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.field === "v" && i.level === "error"));
});

test("flags duplicate keys", () => {
  const r = parseRecord("v=aid1;u=https://x.io/mcp;p=mcp;p=a2a");
  assert.ok(r.issues.some((i) => i.message.includes("duplicate")));
});

test("warns on non-https remote endpoint but allows local proto", () => {
  const remote = parseRecord("v=aid1;u=http://x.io/mcp;p=mcp");
  assert.ok(remote.issues.some((i) => i.field === "u" && i.level === "warning"));

  const local = parseRecord("v=aid1;u=docker:ghcr.io/acme/agent:1;p=local");
  assert.equal(local.ok, true);
  assert.ok(!local.issues.some((i) => i.field === "u"));
});

test("warns on unknown proto/auth tokens without failing", () => {
  const r = parseRecord("v=aid1;u=https://x.io/z;p=frobnicate;a=magic");
  assert.equal(r.ok, true);
  assert.equal(r.issues.filter((i) => i.level === "warning").length, 2);
});

test("serialize round-trips to canonical short keys", () => {
  const rec: AidRecord = {
    version: "aid1",
    uri: "https://x.io/mcp",
    proto: "mcp",
    auth: "pat",
    desc: "Hi",
  };
  const txt = serializeRecord(rec);
  assert.equal(txt, "v=aid1;u=https://x.io/mcp;p=mcp;a=pat;s=Hi");
  assert.equal(parseRecord(txt).ok, true);
});

test("recordName builds base and proto-specific owners", () => {
  assert.equal(recordName("example.com"), "_agent.example.com");
  assert.equal(recordName("example.com.", "mcp"), "_agent._mcp.example.com");
});

test("empty record is an error", () => {
  assert.equal(parseRecord("   ").ok, false);
});
