// CodeActAgent: the core think -> code -> execute -> observe loop.
//
// This is the "code-as-action" pattern popularised by CodeAct / smolagents: the
// model's action is a JavaScript snippet, not a JSON tool-call. The snippet runs
// in a persistent sandbox, its output becomes the next observation, and the loop
// continues until the model calls `final_answer(...)` or we hit the step budget.

import { CodeSandbox } from "./sandbox.ts";
import type { AgentRun, AgentStep, LLM, Message, SandboxResult, ToolSpec } from "./types.ts";

export interface AgentOptions {
  maxSteps?: number;
  timeoutMs?: number;
  /** Optional hook to observe each step as it happens (e.g. for live tracing). */
  onStep?: (step: AgentStep) => void;
}

/** Builds the system prompt that teaches the model the code-action protocol. */
export function buildSystemPrompt(tools: ToolSpec[]): string {
  const toolDocs = tools
    .map((t) => `- ${t.signature}\n    ${t.description}`)
    .join("\n");
  return [
    "You are a CodeAct agent. You act by WRITING JAVASCRIPT, not by calling JSON tools.",
    "",
    "On each turn, think briefly, then emit exactly one code block:",
    "```js",
    "// your code here",
    "```",
    "",
    "Rules:",
    "- Tool functions are available as plain globals. Call them directly.",
    "- Use console.log(...) (or print(...)) to inspect values; output is fed back to you.",
    "- A persistent `memory` object survives across turns. Store anything you need later on it (e.g. `memory.hits = webSearch(...)`).",
    "- When you have the answer, call final_answer(value). This ends the task.",
    "- Keep each action small and verify with logs before finishing.",
    "",
    "Available tools:",
    toolDocs,
  ].join("\n");
}

/** Extracts the first fenced code block; falls back to the whole message. */
export function extractCode(message: string): string {
  const fence = /```(?:js|javascript)?\s*\n([\s\S]*?)```/i.exec(message);
  if (fence && fence[1] !== undefined) return fence[1].trim();
  return message.trim();
}

/** Renders a sandbox result into the observation string shown to the model. */
function renderObservation(result: SandboxResult): string {
  const parts: string[] = [];
  if (result.logs.length > 0) {
    parts.push("Output:\n" + result.logs.join("\n"));
  }
  if (result.error) {
    parts.push(`Error: ${result.error}`);
  }
  if (!result.error && result.logs.length === 0 && !result.finished) {
    parts.push("(no output)");
  }
  return parts.join("\n") || "(no output)";
}

export class CodeActAgent {
  private readonly llm: LLM;
  private readonly tools: ToolSpec[];
  private readonly maxSteps: number;
  private readonly timeoutMs: number;
  private readonly onStep?: (step: AgentStep) => void;

  constructor(llm: LLM, tools: ToolSpec[], opts: AgentOptions = {}) {
    this.llm = llm;
    this.tools = tools;
    this.maxSteps = opts.maxSteps ?? 8;
    this.timeoutMs = opts.timeoutMs ?? 5000;
    this.onStep = opts.onStep;
  }

  async run(task: string): Promise<AgentRun> {
    const sandbox = new CodeSandbox(this.tools, { timeoutMs: this.timeoutMs });
    const messages: Message[] = [
      { role: "system", content: buildSystemPrompt(this.tools) },
      { role: "user", content: `Task: ${task}` },
    ];
    const steps: AgentStep[] = [];

    for (let i = 0; i < this.maxSteps; i++) {
      const thought = await this.llm.complete(messages);
      messages.push({ role: "assistant", content: thought });

      const code = extractCode(thought);
      const result = await sandbox.execute(code);
      const observation = renderObservation(result);

      const step: AgentStep = { index: i, thought, code, result, observation };
      steps.push(step);
      this.onStep?.(step);

      if (result.finished) {
        return { task, steps, answer: result.finalAnswer, finished: true };
      }

      messages.push({ role: "user", content: `Observation:\n${observation}` });
    }

    return { task, steps, answer: undefined, finished: false };
  }
}
