/**
 * controller.ts — PageController.
 *
 * The bridge between the abstract action vocabulary and the live DOM.
 * It has exactly two responsibilities, mirroring Alibaba Page Agent's
 * PageController:
 *
 *   - observe(): dehydrate the current document into a FlatDomTree
 *   - act(action): resolve `index` back to a live element and mutate the DOM
 *     the way a real user interaction would (set input value, toggle checkbox,
 *     fire click handlers, scroll).
 *
 * Keeping all DOM mutation here means the agent/planner never touch the DOM
 * directly — they only ever speak in `Action`s and read `FlatDomTree`s.
 */

import { Action } from "./actions.js";
import { dehydrate, FlatDomTree, serialize } from "./dehydrate.js";
import { VDocument, VElement } from "./dom.js";

export interface ActResult {
  ok: boolean;
  /** Human-readable outcome, fed back to the planner as observation history. */
  message: string;
}

export class PageController {
  constructor(public doc: VDocument) {}

  observe(): FlatDomTree {
    return dehydrate(this.doc);
  }

  /** Render the current page as the compact text the model reads. */
  snapshot(): string {
    const tree = this.observe();
    const header = this.doc.status ? `status: ${this.doc.status}\n` : "";
    return `${header}${serialize(tree)}`;
  }

  act(action: Action): ActResult {
    switch (action.kind) {
      case "scroll": {
        const before = this.doc.scrollY;
        this.doc.scrollY = Math.max(
          0,
          this.doc.scrollY + (action.direction === "down" ? 1 : -1),
        );
        return {
          ok: true,
          message:
            this.doc.scrollY === before
              ? `already at ${action.direction === "down" ? "bottom" : "top"}`
              : `scrolled ${action.direction} (row ${this.doc.scrollY})`,
        };
      }
      case "finish":
        return { ok: true, message: `finished: ${action.answer}` };
      case "fail":
        return { ok: false, message: `failed: ${action.reason}` };
    }

    // The remaining actions all target an indexed element.
    const el = this.resolve(action.index);
    if (!el) {
      return { ok: false, message: `no element with index #${action.index}` };
    }
    if (el.disabled) {
      return { ok: false, message: `element #${action.index} is disabled` };
    }

    switch (action.kind) {
      case "click": {
        el.onClick?.(el, this.doc);
        return { ok: true, message: `clicked "${labelHint(el)}"` };
      }
      case "type": {
        el.value = action.text;
        return {
          ok: true,
          message: `typed "${action.text}" into "${labelHint(el)}"`,
        };
      }
      case "check": {
        el.checked = action.value;
        return {
          ok: true,
          message: `${action.value ? "checked" : "unchecked"} "${labelHint(el)}"`,
        };
      }
      case "select": {
        el.value = action.option;
        return {
          ok: true,
          message: `selected "${action.option}" in "${labelHint(el)}"`,
        };
      }
    }
  }

  private resolve(index: number): VElement | undefined {
    // Re-dehydrate so indices always match the most recent observation.
    return this.observe().byIndex.get(index);
  }
}

function labelHint(el: VElement): string {
  return (
    el.attr("aria-label") ||
    el.attr("placeholder") ||
    el.textContent() ||
    el.attr("name") ||
    el.tagName
  );
}
