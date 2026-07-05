/**
 * agent.ts — PageAgent, the ReAct control loop.
 *
 * The loop is the classic Observe → Think → Act:
 *
 *   Observe: PageController dehydrates the DOM into a FlatDomTree.
 *   Think:   the Planner (LLM or rule-based) reads the tree + task + history
 *            and returns one Action.
 *   Act:     PageController applies the Action to the live DOM.
 *
 * It stops when the planner emits `finish`/`fail`, or after `maxSteps`
 * (a guard against loops — critical for real agents).
 */

import { Action, describeAction } from "./actions.js";
import { serialize } from "./dehydrate.js";
import { PageController } from "./controller.js";
import { PlanContext, PlanDecision, Step } from "./planner.js";

/** Both RuleBasedPlanner (sync) and LLMPlanner (async) satisfy this. */
export interface AnyPlanner {
  plan(ctx: PlanContext): PlanDecision | Promise<PlanDecision>;
}

export interface RunOptions {
  maxSteps?: number;
  /** Called after each step; handy for CLI tracing. */
  onStep?: (step: Step, index: number) => void;
}

export interface RunResult {
  status: "finished" | "failed" | "max-steps";
  answer: string;
  steps: Step[];
}

export class PageAgent {
  constructor(
    private controller: PageController,
    private planner: AnyPlanner,
  ) {}

  async run(task: string, opts: RunOptions = {}): Promise<RunResult> {
    const maxSteps = opts.maxSteps ?? 20;
    const steps: Step[] = [];

    for (let i = 0; i < maxSteps; i++) {
      // --- Observe ---
      const tree = this.controller.observe();
      const serialized = serialize(tree);

      // --- Think ---
      const ctx: PlanContext = {
        task,
        tree,
        serialized,
        history: steps,
        stepIndex: i,
      };
      const decision = await this.planner.plan(ctx);
      const action: Action = decision.action;

      // --- Act ---
      const result =
        action.kind === "finish"
          ? { ok: true, message: action.answer }
          : this.controller.act(action);

      const step: Step = {
        thought: decision.thought,
        action,
        observation: result.message,
      };
      steps.push(step);
      opts.onStep?.(step, i);

      if (action.kind === "finish") {
        return { status: "finished", answer: action.answer, steps };
      }
      if (action.kind === "fail") {
        return { status: "failed", answer: action.reason, steps };
      }
    }

    return {
      status: "max-steps",
      answer: `stopped after ${maxSteps} steps`,
      steps,
    };
  }
}

export { describeAction };
