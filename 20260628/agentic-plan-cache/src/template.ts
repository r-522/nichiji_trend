/**
 * Plan-template extraction and adaptation — the core of APC.
 *
 * Extraction:  a concrete plan + its variable "entities" (e.g. a city name)
 *              is turned into a reusable template where each entity value is
 *              replaced by a named slot like `{slot0}`.
 *
 * Adaptation:  given a new task and a matched template, the variable parts of
 *              the new task are inferred (slot bindings) and substituted back
 *              into the template's steps, producing an executable plan without
 *              re-running the expensive planner.
 */

import { Plan, PlanStep, PlanTemplate } from "./types";
import { extractKeywords, tokenize } from "./keywords";
import { embed } from "./embedding";

const SLOT_RE = /^\{slot\d+\}$/;

/** Find the start index of the first contiguous occurrence of `needle` in `hay`. */
function findSpan(hay: string[], needle: string[]): number {
  if (needle.length === 0) return -1;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    let ok = true;
    for (let k = 0; k < needle.length; k++) {
      if (hay[i + k] !== needle[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

/** Replace all case-insensitive occurrences of `value` in `text` with `slot`. */
function replaceLiteral(text: string, value: string, slot: string): string {
  if (!value) return text;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(escaped, "gi"), slot);
}

/**
 * Build a plan template from a concrete plan and the list of literal entity
 * values that should become slots. Entities are matched against the task and
 * each step argument and replaced by `{slotN}` placeholders.
 */
export function extractTemplate(
  id: string,
  plan: Plan,
  entities: string[],
): PlanTemplate {
  const taskTokens = tokenize(plan.task);
  // Map each distinct entity to a stable slot name.
  const slotOf = new Map<string, string>();
  const slots: string[] = [];
  entities.forEach((e) => {
    const key = e.toLowerCase();
    if (!slotOf.has(key)) {
      const name = `slot${slots.length}`;
      slotOf.set(key, name);
      slots.push(name);
    }
  });

  // Parameterise the task token stream, longest entities first to avoid
  // partial overlaps.
  const patternTokens = taskTokens.slice();
  const ordered = [...slotOf.keys()].sort(
    (a, b) => tokenize(b).length - tokenize(a).length,
  );
  for (const key of ordered) {
    const needle = tokenize(key);
    let at = findSpan(patternTokens, needle);
    while (at !== -1) {
      patternTokens.splice(at, needle.length, `{${slotOf.get(key)}}`);
      at = findSpan(patternTokens, needle);
    }
  }
  const taskPattern = patternTokens.join(" ");

  // Parameterise step arguments.
  const steps: PlanStep[] = plan.steps.map((s) => {
    let arg = s.arg;
    for (const [key, slot] of slotOf) {
      arg = replaceLiteral(arg, key, `{${slot}}`);
    }
    return { tool: s.tool, arg };
  });

  // Keywords + embedding are derived from the *intent* (slots removed) so that
  // matching keys on the stable parts of the task, not the variable values.
  const intentTokens = patternTokens.filter((t) => !SLOT_RE.test(t));
  const intentText = intentTokens.join(" ");
  const keywords = extractKeywords(intentText);
  const embedding = embed(intentText);

  return {
    id,
    taskPattern,
    steps,
    slots,
    keywords,
    embedding,
    hits: 0,
    lastUsed: 0,
  };
}

/**
 * Infer slot bindings by aligning a template's pattern token stream against a
 * new task's tokens. Literal tokens act as anchors; the tokens between anchors
 * fill the surrounding slot. Returns null when the new task does not fit the
 * template's shape (caller should then fall back to full planning).
 */
export function inferBindings(
  taskPattern: string,
  newTask: string,
): Record<string, string> | null {
  const pat = taskPattern.split(" ").filter((t) => t.length > 0);
  const task = tokenize(newTask);
  const bindings: Record<string, string> = {};
  let i = 0; // pattern index
  let j = 0; // task index

  while (i < pat.length) {
    const tok = pat[i];
    if (SLOT_RE.test(tok)) {
      const slotName = tok.slice(1, -1);
      // Find the next literal anchor after this slot.
      let nextLit = i + 1;
      while (nextLit < pat.length && SLOT_RE.test(pat[nextLit])) nextLit++;
      if (nextLit >= pat.length) {
        // Trailing slot: consume the rest of the task.
        const value = task.slice(j).join(" ");
        if (!value) return null;
        bindings[slotName] = value;
        j = task.length;
        i = pat.length;
      } else {
        // Locate the anchor literal in the remaining task tokens.
        const anchor = pat[nextLit];
        let p = j;
        while (p < task.length && task[p] !== anchor) p++;
        if (p >= task.length) return null; // anchor missing → no fit
        const value = task.slice(j, p).join(" ");
        if (!value) return null; // empty slot → reject
        bindings[slotName] = value;
        j = p;
        i = nextLit;
      }
    } else {
      // Literal anchor must match the current task token.
      if (j < task.length && task[j] === tok) {
        i++;
        j++;
      } else {
        return null;
      }
    }
  }
  // Any leftover task tokens mean the shapes differ.
  if (j !== task.length) return null;
  return bindings;
}

/**
 * Adapt a template into an executable plan for `newTask`, substituting the
 * inferred slot values into every step argument. Returns null on no fit.
 */
export function adaptTemplate(
  template: PlanTemplate,
  newTask: string,
): Plan | null {
  const bindings = inferBindings(template.taskPattern, newTask);
  if (!bindings) return null;

  const steps: PlanStep[] = template.steps.map((s) => {
    let arg = s.arg;
    for (const slot of template.slots) {
      const value = bindings[slot] ?? "";
      arg = arg.split(`{${slot}}`).join(value);
    }
    return { tool: s.tool, arg };
  });

  return { task: newTask, steps };
}
