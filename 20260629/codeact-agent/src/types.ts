// Shared types for the CodeAct agent runtime.
//
// The whole point of a "code-as-action" agent is that the LLM's action space is
// *executable code* rather than a fixed JSON tool-call schema. These types keep
// that contract small and explicit.

/** A single chat turn exchanged with the LLM. */
export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Minimal LLM contract. Any backend (mock, OpenAI-compatible, Anthropic gateway)
 *  only has to turn a list of messages into a single assistant completion. */
export interface LLM {
  readonly name: string;
  complete(messages: Message[]): Promise<string>;
}

/** A tool exposed to the sandbox as a plain callable. Unlike JSON tool-calling,
 *  the model never fills a schema — it simply *calls the function* from code. */
export interface ToolSpec {
  /** Identifier the model calls in code, e.g. `webSearch`. */
  name: string;
  /** Human-readable call signature shown in the system prompt. */
  signature: string;
  /** One-line description of what the tool does. */
  description: string;
  /** The actual implementation injected into the sandbox global scope. */
  fn: (...args: any[]) => unknown;
}

/** Result of executing one code action inside the sandbox. */
export interface SandboxResult {
  /** Everything printed via console.log / print, in order. */
  logs: string[];
  /** True once `final_answer(...)` was called. */
  finished: boolean;
  /** The value passed to `final_answer(...)`, if any. */
  finalAnswer?: unknown;
  /** The completion value of the action body (last expression / explicit return). */
  returnValue?: unknown;
  /** Runtime error message, if the action threw. */
  error?: string;
}

/** One iteration of the think -> code -> execute -> observe loop. */
export interface AgentStep {
  index: number;
  /** Raw assistant message (reasoning + fenced code block). */
  thought: string;
  /** Code extracted from the assistant message and actually run. */
  code: string;
  /** Outcome of running that code. */
  result: SandboxResult;
  /** The observation string fed back to the model for the next step. */
  observation: string;
}

/** Final outcome of an agent run. */
export interface AgentRun {
  task: string;
  steps: AgentStep[];
  answer: unknown;
  finished: boolean;
}
