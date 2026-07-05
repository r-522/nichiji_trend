/**
 * planner.ts — the "Think" step of the ReAct loop.
 *
 * A Planner looks at the current dehydrated page plus the task and history, and
 * decides the single next Action. This is where a real deployment plugs in an
 * LLM ("given this FlatDomTree text, what should I click?").
 *
 * We ship two implementations:
 *
 *   - RuleBasedPlanner: a fully offline, deterministic planner that parses a
 *     small natural-language grammar and drives the page observation-first,
 *     exactly like a model would (find the first unmet sub-goal, act on it).
 *     This keeps the whole project runnable with zero network / API keys.
 *
 *   - LLMPlanner: the real adapter shape. You hand it a `complete(prompt)`
 *     function (Qwen, GPT, Claude, a local Ollama model — anything text-only)
 *     and it builds the prompt from the FlatDomTree and parses the model's
 *     JSON action back out. It is wired but not exercised in the offline demo.
 */

import { Action } from "./actions.js";
import { FlatDomTree, FlatNode } from "./dehydrate.js";

export interface Step {
  thought: string;
  action: Action;
  observation: string; // result message after acting
}

export interface PlanContext {
  task: string;
  tree: FlatDomTree;
  serialized: string;
  history: Step[];
  stepIndex: number;
}

export interface PlanDecision {
  thought: string;
  action: Action;
}

export interface Planner {
  plan(ctx: PlanContext): PlanDecision;
}

// ---------------------------------------------------------------------------
// RuleBasedPlanner — deterministic, offline
// ---------------------------------------------------------------------------

type Goal =
  | { kind: "fill"; field: string; value: string }
  | { kind: "check"; field: string; value: boolean }
  | { kind: "select"; field: string; option: string }
  | { kind: "click"; target: string };

export class RuleBasedPlanner implements Planner {
  private cache = new Map<string, Goal[]>();

  plan(ctx: PlanContext): PlanDecision {
    const goals = this.goalsFor(ctx.task);

    for (const goal of goals) {
      const decision = this.tryGoal(goal, ctx);
      if (decision) return decision;
    }

    // Every goal is satisfied.
    return {
      thought: "All sub-goals satisfied; nothing left to do.",
      action: { kind: "finish", answer: this.summarize(ctx) },
    };
  }

  private tryGoal(goal: Goal, ctx: PlanContext): PlanDecision | null {
    switch (goal.kind) {
      case "fill": {
        const node = findByRole(ctx.tree, ["textbox", "select"], goal.field);
        if (!node) return null;
        if ((node.ref.value ?? "") === goal.value) return null; // already done
        // Also done if we already typed this value here and a later action
        // (e.g. a submit) cleared the field — don't re-type it.
        const alreadyTyped = ctx.history.some(
          (s) =>
            s.action.kind === "type" &&
            s.action.text === goal.value &&
            matches(labelForIndex(ctx, s.action.index), goal.field),
        );
        if (alreadyTyped) return null;
        return {
          thought: `Field "${node.label}" should be "${goal.value}".`,
          action: { kind: "type", index: node.index, text: goal.value },
        };
      }
      case "check": {
        const node = findByRole(ctx.tree, ["checkbox", "radio"], goal.field);
        if (!node) return null;
        if (node.ref.checked === goal.value) return null;
        return {
          thought: `Toggle "${node.label}" to ${goal.value ? "checked" : "unchecked"}.`,
          action: { kind: "check", index: node.index, value: goal.value },
        };
      }
      case "select": {
        const node = findByRole(ctx.tree, ["select"], goal.field);
        if (!node) return null;
        if (node.ref.value === goal.option) return null;
        return {
          thought: `Set "${node.label}" to "${goal.option}".`,
          action: { kind: "select", index: node.index, option: goal.option },
        };
      }
      case "click": {
        // Considered done once history shows a successful click on this target.
        const already = ctx.history.some(
          (s) =>
            s.action.kind === "click" &&
            matches(labelForIndex(ctx, s.action.index), goal.target),
        );
        if (already) return null;
        const node = findByRole(ctx.tree, ["button", "link"], goal.target);
        if (!node) return null;
        return {
          thought: `Click "${node.label}" to proceed.`,
          action: { kind: "click", index: node.index },
        };
      }
    }
  }

  /** Parse a task string into an ordered list of goals (cached per task). */
  private goalsFor(task: string): Goal[] {
    const hit = this.cache.get(task);
    if (hit) return hit;
    const goals = parseTask(task);
    this.cache.set(task, goals);
    return goals;
  }

  private summarize(ctx: PlanContext): string {
    const acted = ctx.history
      .filter((s) => s.action.kind !== "finish")
      .map((s) => s.observation)
      .join("; ");
    return acted || "no actions were necessary";
  }
}

// ---------------------------------------------------------------------------
// Task grammar
// ---------------------------------------------------------------------------

/**
 * A small but real natural-language grammar. Clauses are separated by
 * " and ", " then ", commas, or semicolons and matched in order. Recognised
 * forms:
 *
 *   set <field> to <value>                 -> fill
 *   type/enter/input <value> in/into <field>
 *   fill <field> with <value>
 *   log in as <user> with password <pass>  -> fill username + password
 *   check/enable/tick <label>              -> check(true)
 *   uncheck/disable/untick <label>         -> check(false)
 *   select/choose <option> in/for <field>  -> select
 *   click/press/tap/submit <label>         -> click
 */
export function parseTask(task: string): Goal[] {
  const goals: Goal[] = [];
  const clauses = task
    .split(/\s+then\s+|\s+and\s+|[,;]/i)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    let m: RegExpMatchArray | null;

    if ((m = clause.match(/^log ?in as (.+?) with password (.+)$/i))) {
      goals.push({ kind: "fill", field: "user", value: m[1].trim() });
      goals.push({ kind: "fill", field: "password", value: m[2].trim() });
      continue;
    }
    if ((m = clause.match(/^set (?:the )?(.+?) to (.+)$/i))) {
      goals.push({ kind: "fill", field: m[1].trim(), value: unquote(m[2]) });
      continue;
    }
    if (
      (m = clause.match(/^fill (?:in )?(?:the )?(.+?) with (.+)$/i))
    ) {
      goals.push({ kind: "fill", field: m[1].trim(), value: unquote(m[2]) });
      continue;
    }
    if (
      (m = clause.match(
        /^(?:type|enter|input) (.+?) (?:in|into) (?:the )?(.+)$/i,
      ))
    ) {
      goals.push({ kind: "fill", field: m[2].trim(), value: unquote(m[1]) });
      continue;
    }
    if ((m = clause.match(/^(?:check|enable|tick|turn on) (?:the )?(.+)$/i))) {
      goals.push({ kind: "check", field: m[1].trim(), value: true });
      continue;
    }
    if (
      (m = clause.match(/^(?:uncheck|disable|untick|turn off) (?:the )?(.+)$/i))
    ) {
      goals.push({ kind: "check", field: m[1].trim(), value: false });
      continue;
    }
    if (
      (m = clause.match(/^(?:select|choose) (.+?) (?:in|for|from) (?:the )?(.+)$/i))
    ) {
      goals.push({ kind: "select", field: m[2].trim(), option: unquote(m[1]) });
      continue;
    }
    if ((m = clause.match(/^submit$/i))) {
      goals.push({ kind: "click", target: "submit" });
      continue;
    }
    if ((m = clause.match(/^(?:click|press|tap|submit) (?:the |on )?(.+)$/i))) {
      goals.push({ kind: "click", target: unquote(m[1]) });
      continue;
    }
    // Unrecognised clause: ignore rather than crash (robust like an LLM).
  }
  return goals;
}

function unquote(s: string): string {
  return s.trim().replace(/^["']|["']$/g, "").replace(/\s+button$/i, "").trim();
}

// ---------------------------------------------------------------------------
// FlatDomTree helpers
// ---------------------------------------------------------------------------

function findByRole(
  tree: FlatDomTree,
  roles: string[],
  keyword: string,
): FlatNode | undefined {
  const kw = normalize(keyword);
  const candidates = tree.nodes.filter(
    (n) => n.index >= 0 && roles.includes(n.role),
  );
  // Prefer an exact label match, then a substring/keyword match.
  return (
    candidates.find((n) => normalize(n.label) === kw) ??
    candidates.find((n) => matches(n.label, keyword))
  );
}

function matches(label: string | undefined, keyword: string): boolean {
  if (!label) return false;
  const l = normalize(label);
  const k = normalize(keyword);
  return l === k || l.includes(k) || k.includes(l);
}

function labelForIndex(ctx: PlanContext, index: number): string | undefined {
  return ctx.tree.nodes.find((n) => n.index === index)?.label;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// LLMPlanner — the real adapter shape (wired, not used in the offline demo)
// ---------------------------------------------------------------------------

/** A text-in/text-out completion function: Qwen, GPT, Claude, Ollama, … */
export type Complete = (prompt: string) => Promise<string>;

export const SYSTEM_PROMPT = `You are an in-page GUI agent. You are given a task
and a compact text map of the page (a "FlatDomTree"). Each interactive element
has an index like [3]. Respond with ONE action as JSON, e.g.:
  {"thought":"...","action":{"kind":"click","index":3}}
  {"thought":"...","action":{"kind":"type","index":1,"text":"alice"}}
  {"thought":"...","action":{"kind":"finish","answer":"done"}}
Only use indices that appear in the page map.`;

export function buildPrompt(ctx: PlanContext): string {
  const history = ctx.history
    .map((s, i) => `#${i + 1} ${s.thought} -> ${s.observation}`)
    .join("\n");
  return [
    SYSTEM_PROMPT,
    `\nTASK: ${ctx.task}`,
    history ? `\nHISTORY:\n${history}` : "",
    `\nPAGE:\n${ctx.serialized}`,
    `\nNext action (JSON only):`,
  ].join("\n");
}

/**
 * Note: `plan` is async on the real adapter. The offline demo uses the
 * synchronous RuleBasedPlanner; PageAgent supports both (see agent.ts).
 */
export class LLMPlanner {
  constructor(private complete: Complete) {}

  async plan(ctx: PlanContext): Promise<PlanDecision> {
    const raw = await this.complete(buildPrompt(ctx));
    return parseDecision(raw);
  }
}

/** Extract the first JSON object from a model reply and validate it. */
export function parseDecision(raw: string): PlanDecision {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) {
    return { thought: "unparseable reply", action: { kind: "fail", reason: raw.slice(0, 80) } };
  }
  try {
    const obj = JSON.parse(raw.slice(start, end + 1));
    const action = obj.action as Action;
    if (!action || typeof action.kind !== "string") {
      return { thought: "no action", action: { kind: "fail", reason: "missing action" } };
    }
    return { thought: String(obj.thought ?? ""), action };
  } catch (e) {
    return {
      thought: "invalid json",
      action: { kind: "fail", reason: (e as Error).message },
    };
  }
}
