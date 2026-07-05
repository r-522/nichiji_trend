/**
 * dom.ts — a tiny, self-contained virtual DOM.
 *
 * Page Agent runs *inside* a real browser page and reads `document`.
 * To keep this project runnable with zero external dependencies (no jsdom,
 * no headless browser), we model just enough of the DOM to demonstrate the
 * real technique: dehydrating a live element tree into a compact text map.
 *
 * The shape here intentionally mirrors the browser DOM (`tagName`,
 * `attributes`, `children`, `value`, `checked`, `disabled`, `hidden`) so the
 * dehydration logic in `dehydrate.ts` reads almost identically to code that
 * would run against a genuine `HTMLElement`.
 */

export type Attributes = Record<string, string>;

/** A click handler receives the element it fired on and the owning document. */
export type ClickHandler = (el: VElement, doc: VDocument) => void;

export class VElement {
  tagName: string;
  attributes: Attributes;
  children: VElement[] = [];
  parent: VElement | null = null;

  /** Text owned directly by this node (not by its children). */
  text = "";

  // --- form / interactive state, mirroring real DOM properties ---
  value = ""; // <input>, <textarea>, <select>
  checked = false; // checkbox / radio
  disabled = false;
  hidden = false; // treated like display:none / [hidden]

  /** Optional behaviour fired by PageController when the element is clicked. */
  onClick?: ClickHandler;

  constructor(tagName: string, attributes: Attributes = {}) {
    this.tagName = tagName.toLowerCase();
    this.attributes = attributes;
  }

  append(...nodes: VElement[]): this {
    for (const n of nodes) {
      n.parent = this;
      this.children.push(n);
    }
    return this;
  }

  attr(name: string): string | undefined {
    return this.attributes[name];
  }

  /** Concatenated visible text of this node and its descendants. */
  textContent(): string {
    let out = this.text;
    for (const c of this.children) {
      if (c.hidden) continue;
      const t = c.textContent();
      if (t) out += (out && !out.endsWith(" ") ? " " : "") + t;
    }
    return out.trim();
  }

  /** Depth-first walk over this subtree (self first). */
  *walk(): Generator<VElement> {
    yield this;
    for (const c of this.children) yield* c.walk();
  }

  /** Is this element (and every ancestor) rendered? */
  isVisible(): boolean {
    let el: VElement | null = this;
    while (el) {
      if (el.hidden) return false;
      el = el.parent;
    }
    return true;
  }
}

export class VDocument {
  root: VElement;
  /** Simulated vertical scroll offset in "rows"; scroll actions mutate it. */
  scrollY = 0;
  /** Free-form page state the sample apps mutate (e.g. flash messages). */
  status = "";

  constructor(root?: VElement) {
    this.root = root ?? new VElement("body");
  }

  *walk(): Generator<VElement> {
    yield* this.root.walk();
  }
}

/** Small helper to build elements fluently: `el("button", { id: "go" }, "Go")`. */
export function el(
  tagName: string,
  attributes: Attributes = {},
  ...children: (VElement | string)[]
): VElement {
  const node = new VElement(tagName, attributes);
  for (const c of children) {
    if (typeof c === "string") {
      node.text = node.text ? `${node.text} ${c}` : c;
    } else {
      node.append(c);
    }
  }
  return node;
}
