import { test } from "node:test";
import assert from "node:assert/strict";
import { CodeSandbox } from "../src/sandbox.ts";
import type { ToolSpec } from "../src/types.ts";

const echoTools: ToolSpec[] = [
  {
    name: "double",
    signature: "double(n)",
    description: "doubles a number",
    fn: (n: unknown) => Number(n) * 2,
  },
];

test("captures console output", async () => {
  const sb = new CodeSandbox(echoTools);
  const r = await sb.execute("console.log('hello', 42);");
  assert.deepEqual(r.logs, ["hello 42"]);
  assert.equal(r.finished, false);
});

test("tools are callable from code", async () => {
  const sb = new CodeSandbox(echoTools);
  const r = await sb.execute("console.log(double(21));");
  assert.deepEqual(r.logs, ["42"]);
});

test("final_answer stops and captures the value", async () => {
  const sb = new CodeSandbox(echoTools);
  const r = await sb.execute("final_answer({ ok: true });");
  assert.equal(r.finished, true);
  // Cross-realm object: compare by content, not prototype identity.
  assert.equal((r.finalAnswer as { ok: boolean }).ok, true);
});

test("memory persists across executions", async () => {
  const sb = new CodeSandbox(echoTools);
  await sb.execute("memory.x = double(5);");
  const r = await sb.execute("console.log(memory.x);");
  assert.deepEqual(r.logs, ["10"]);
});

test("runtime errors are reported, not thrown", async () => {
  const sb = new CodeSandbox(echoTools);
  const r = await sb.execute("notAFunction();");
  assert.equal(r.finished, false);
  assert.match(r.error ?? "", /notAFunction/);
});

test("dangerous globals are absent", async () => {
  const sb = new CodeSandbox(echoTools);
  const r = await sb.execute("console.log(typeof process, typeof require);");
  assert.deepEqual(r.logs, ["undefined undefined"]);
});
