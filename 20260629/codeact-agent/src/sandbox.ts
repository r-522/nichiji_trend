// CodeSandbox: a constrained execution context for the agent's code actions.
//
// In a code-as-action agent the model emits JavaScript, so we need somewhere to
// run it that (a) only exposes the tools we choose, (b) keeps interpreter state
// between steps (just like smolagents' persistent Python interpreter), and
// (c) captures output and the `final_answer(...)` signal.
//
// SECURITY NOTE: `node:vm` is *not* a hardened security boundary — it shares the
// host realm and a determined payload can escape it. This is the same caveat
// smolagents documents for its LocalPythonExecutor. For untrusted code use a
// real isolate (separate process / worker / container / E2B). Here the sandbox
// is a deny-by-default *scoping* layer for trusted-but-generated code, plus a
// synchronous timeout. See README for the full discussion.

import vm from "node:vm";
import type { SandboxResult, ToolSpec } from "./types.ts";

/** Thrown by `final_answer(...)` to unwind the action and stop the loop. */
const FINAL = Symbol("final_answer");

function fmt(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 0) ?? String(value);
  } catch {
    return String(value);
  }
}

export interface SandboxOptions {
  /** Hard wall-clock budget for the *synchronous* part of an action. */
  timeoutMs?: number;
}

export class CodeSandbox {
  private readonly context: vm.Context;
  private logs: string[] = [];
  private finalValue: unknown = undefined;
  private finished = false;
  private readonly timeoutMs: number;
  /** Persistent scratch object the agent uses to carry state between actions. */
  private readonly memory: Record<string, unknown> = {};

  constructor(tools: ToolSpec[], opts: SandboxOptions = {}) {
    this.timeoutMs = opts.timeoutMs ?? 5000;

    // A deny-by-default global scope: only the builtins and tools we list exist.
    // Notably absent: require, process, globalThis, module, fetch, eval-by-name.
    const scope: Record<string, unknown> = {
      Math,
      JSON,
      Object,
      Array,
      Number,
      String,
      Boolean,
      Date,
      RegExp,
      Map,
      Set,
      Promise,
      isNaN,
      parseInt,
      parseFloat,
      console: {
        log: (...a: unknown[]) => this.logs.push(a.map(fmt).join(" ")),
        error: (...a: unknown[]) => this.logs.push("[error] " + a.map(fmt).join(" ")),
      },
      // Convenience alias mirroring smolagents' `print`.
      print: (...a: unknown[]) => this.logs.push(a.map(fmt).join(" ")),
      // Same object reference every turn, so assignments to it survive the loop.
      memory: this.memory,
      // The single escape hatch the model uses to declare it is done.
      final_answer: (value: unknown) => {
        this.finalValue = value;
        this.finished = true;
        throw FINAL;
      },
    };

    for (const tool of tools) {
      scope[tool.name] = (...args: unknown[]) => tool.fn(...args);
    }

    this.context = vm.createContext(scope, { name: "codeact-sandbox" });
  }

  /** Run one code action. State (via `var`/global assignment) persists across calls. */
  async execute(code: string): Promise<SandboxResult> {
    this.logs = [];
    this.finished = false;
    this.finalValue = undefined;

    // Wrap in an async IIFE so actions may `await` async tools, and so a bare
    // final expression becomes the resolved value.
    const wrapped = `(async () => {\n${code}\n})()`;

    try {
      const script = new vm.Script(wrapped, { filename: "action.js" });
      const pending = script.runInContext(this.context, { timeout: this.timeoutMs });
      const returnValue = await pending;
      return {
        logs: [...this.logs],
        finished: this.finished,
        finalAnswer: this.finalValue,
        returnValue,
      };
    } catch (err) {
      if (err === FINAL) {
        return { logs: [...this.logs], finished: true, finalAnswer: this.finalValue };
      }
      const message = err instanceof Error ? err.message : String(err);
      return { logs: [...this.logs], finished: false, error: message };
    }
  }
}
