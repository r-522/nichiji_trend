import { test } from "node:test";
import assert from "node:assert/strict";

import { dehydrate, serialize } from "../src/dehydrate.js";
import { el, VDocument } from "../src/dom.js";

function loginDoc(): VDocument {
  const body = el(
    "body",
    {},
    el("h1", {}, "Welcome back"),
    el("input", { type: "text", placeholder: "Username" }),
    el("input", { type: "password", placeholder: "Password" }),
    el("input", { type: "checkbox", name: "remember" }),
    el("button", {}, "Sign in"),
    el("input", { type: "hidden", name: "csrf" }),
  );
  return new VDocument(body);
}

test("dehydrate assigns sequential indices only to interactive nodes", () => {
  const tree = dehydrate(loginDoc());
  const interactive = tree.nodes.filter((n) => n.index >= 0);
  // textbox, textbox, checkbox, button = 4 interactive; hidden input excluded.
  assert.equal(interactive.length, 4);
  assert.deepEqual(
    interactive.map((n) => n.index),
    [0, 1, 2, 3],
  );
});

test("dehydrate infers roles and labels", () => {
  const tree = dehydrate(loginDoc());
  const roles = tree.nodes.filter((n) => n.index >= 0).map((n) => n.role);
  assert.deepEqual(roles, ["textbox", "textbox", "checkbox", "button"]);

  const button = tree.nodes.find((n) => n.role === "button");
  assert.equal(button?.label, "Sign in");
  const username = tree.nodes.find((n) => n.role === "textbox");
  assert.equal(username?.label, "Username");
});

test("hidden subtrees are dropped from the FlatDomTree", () => {
  const hidden = el("input", { type: "text", placeholder: "Secret" });
  const wrap = el("div", {}, hidden);
  wrap.hidden = true;
  const body = el("body", {}, wrap, el("button", {}, "Go"));
  const tree = dehydrate(new VDocument(body));
  assert.equal(tree.nodes.filter((n) => n.index >= 0).length, 1);
  assert.equal(tree.nodes[0].label, "Go");
});

test("byIndex resolves back to the live element", () => {
  const tree = dehydrate(loginDoc());
  const el0 = tree.byIndex.get(0);
  assert.ok(el0);
  assert.equal(el0!.attr("placeholder"), "Username");
});

test("serialize produces compact, indexed text with state", () => {
  const tree = dehydrate(loginDoc());
  const text = serialize(tree);
  assert.match(text, /\[0\] textbox "Username" \(empty\)/);
  assert.match(text, /\[3\] button "Sign in"/);
  assert.match(text, /heading "Welcome back"/);
  // hidden csrf input must not appear
  assert.doesNotMatch(text, /csrf/);
});

test("disabled controls are flagged in the serialization", () => {
  const btn = el("button", {}, "Locked");
  btn.disabled = true;
  const tree = dehydrate(new VDocument(el("body", {}, btn)));
  assert.match(serialize(tree), /\[0\] button "Locked" \[disabled\]/);
});
