/**
 * dehydrate.ts — DOM dehydration → FlatDomTree.
 *
 * This is the heart of the Page Agent technique. Instead of screenshotting the
 * page and asking a multi-modal model to "see" it, we:
 *
 *   1. scan the DOM,
 *   2. keep only the elements that matter (interactive controls + structural
 *      landmarks + meaningful text),
 *   3. give every interactive element a stable integer `index`, plus a `role`
 *      and a human-readable `label`,
 *   4. serialize the result into a compact, HTML-like text map that any
 *      text-only LLM can read cheaply.
 *
 * The `index` is the contract between the model and the page: the model replies
 * with `click #3` and PageController knows exactly which node that is.
 */

import { VDocument, VElement } from "./dom.js";

/** Roles we surface to the model. `text`/`heading` are context-only. */
export type Role =
  | "button"
  | "link"
  | "textbox"
  | "checkbox"
  | "radio"
  | "select"
  | "heading"
  | "text";

export interface FlatNode {
  /** Stable action index, assigned only to interactive nodes; -1 otherwise. */
  index: number;
  role: Role;
  label: string;
  /** Current value/checked state for form controls, when relevant. */
  state?: string;
  disabled: boolean;
  depth: number;
  /** Back-reference to the live element (used by PageController to act). */
  ref: VElement;
}

export interface FlatDomTree {
  nodes: FlatNode[];
  /** index -> live element, for O(1) action resolution. */
  byIndex: Map<number, VElement>;
}

const INTERACTIVE_ROLES = new Set<Role>([
  "button",
  "link",
  "textbox",
  "checkbox",
  "radio",
  "select",
]);

/** Map a DOM element to a role, or null if it carries no standalone meaning. */
function roleOf(elx: VElement): Role | null {
  const tag = elx.tagName;
  const explicit = elx.attr("role");
  if (explicit === "button") return "button";
  if (explicit === "link") return "link";

  switch (tag) {
    case "button":
      return "button";
    case "a":
      return elx.attr("href") !== undefined ? "link" : null;
    case "textarea":
      return "textbox";
    case "select":
      return "select";
    case "input": {
      const type = (elx.attr("type") ?? "text").toLowerCase();
      if (type === "checkbox") return "checkbox";
      if (type === "radio") return "radio";
      if (type === "submit" || type === "button") return "button";
      if (type === "hidden") return null;
      return "textbox";
    }
    case "h1":
    case "h2":
    case "h3":
    case "h4":
      return "heading";
    default:
      return null;
  }
}

/** Best-effort accessible label, mirroring the browser's name computation. */
function labelOf(elx: VElement, role: Role): string {
  const aria = elx.attr("aria-label");
  if (aria) return aria.trim();

  const placeholder = elx.attr("placeholder");
  const name = elx.attr("name");
  const value = elx.attr("value");

  if (role === "textbox" || role === "select") {
    return (placeholder || name || elx.attr("id") || "field").trim();
  }
  if (role === "checkbox" || role === "radio") {
    // Prefer nearby text (a wrapping <label>'s text lives on the parent).
    const own = elx.textContent();
    if (own) return own;
    if (elx.parent) {
      const parentText = elx.parent.text.trim();
      if (parentText) return parentText;
    }
    return (name || value || role).trim();
  }
  // buttons, links, headings, text
  const txt = elx.textContent();
  if (txt) return txt;
  return (value || name || role).trim();
}

function stateOf(elx: VElement, role: Role): string | undefined {
  if (role === "textbox") return elx.value ? `"${elx.value}"` : "empty";
  if (role === "checkbox" || role === "radio")
    return elx.checked ? "checked" : "unchecked";
  if (role === "select") return elx.value ? `"${elx.value}"` : "unset";
  return undefined;
}

/**
 * Dehydrate a document into a FlatDomTree.
 *
 * Only visible nodes are considered. Interactive nodes get a fresh, sequential
 * `index`; structural text/headings are kept (index -1) purely as context so
 * the model understands page layout.
 */
export function dehydrate(doc: VDocument): FlatDomTree {
  const nodes: FlatNode[] = [];
  const byIndex = new Map<number, VElement>();
  let nextIndex = 0;

  const depthOf = (elx: VElement): number => {
    let d = 0;
    let p = elx.parent;
    while (p) {
      d++;
      p = p.parent;
    }
    return d;
  };

  for (const elx of doc.walk()) {
    if (!elx.isVisible()) continue;
    const role = roleOf(elx);
    if (!role) continue;

    const label = labelOf(elx, role);
    // Skip empty, meaningless text/heading noise.
    if ((role === "text" || role === "heading") && !label) continue;

    const node: FlatNode = {
      index: -1,
      role,
      label,
      state: stateOf(elx, role),
      disabled: elx.disabled,
      depth: depthOf(elx),
      ref: elx,
    };

    if (INTERACTIVE_ROLES.has(role)) {
      node.index = nextIndex++;
      byIndex.set(node.index, elx);
    }
    nodes.push(node);
  }

  return { nodes, byIndex };
}

/**
 * Serialize a FlatDomTree into the compact, HTML-like text the model reads.
 *
 * Example line:
 *   [3] textbox "Username" (empty)
 *   [4] button "Sign in"
 *       heading "Welcome back"
 */
export function serialize(tree: FlatDomTree): string {
  const lines: string[] = [];
  for (const n of tree.nodes) {
    const idx = n.index >= 0 ? `[${n.index}] ` : "    ";
    const state = n.state ? ` (${n.state})` : "";
    const dis = n.disabled ? " [disabled]" : "";
    lines.push(`${idx}${n.role} "${n.label}"${state}${dis}`);
  }
  return lines.join("\n");
}
