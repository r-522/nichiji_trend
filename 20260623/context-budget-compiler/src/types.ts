/**
 * Core domain types for the Context Budget Compiler.
 *
 * A "context item" is any chunk of information that competes for space in an
 * LLM's context window: a system prompt, a tool definition, a turn of message
 * history, a retrieved document, or a standing instruction. Context engineering
 * is the discipline of deciding which of these survive, how they are compressed,
 * and where they are placed inside the limited attention budget.
 */

/** The kind of context an item represents. Used for reporting and default pinning. */
export type ContextKind =
  | "system" // top-level system prompt / persona — almost always pinned
  | "instruction" // standing rules the agent must keep
  | "tool" // a tool / function definition
  | "history" // a turn of prior conversation
  | "document"; // a retrieved knowledge chunk (RAG)

/** A single unit of context to be considered for inclusion. */
export interface ContextItem {
  /** Stable identifier, unique within a request. */
  id: string;
  /** Which category this item belongs to. */
  kind: ContextKind;
  /** The raw textual content. */
  content: string;
  /**
   * Relative importance, higher = more valuable. Drives the priority-density
   * knapsack and the lost-in-the-middle placement. Defaults to 1.
   */
  priority?: number;
  /**
   * If true, the item is always included regardless of budget (e.g. the system
   * prompt). Defaults to true for `system`/`instruction`, false otherwise.
   */
  pinned?: boolean;
  /**
   * Pre-computed token count. If omitted, the compiler estimates it from the
   * content using a heuristic tokenizer.
   */
  tokens?: number;
}

/** Configuration for a single compile pass. */
export interface CompileOptions {
  /** Hard upper bound on tokens the compiled context may consume. */
  budget: number;
  /**
   * Reserve this many tokens of headroom for the model's response and any
   * runtime additions. Effective budget = budget - reserveForResponse.
   * Defaults to 0.
   */
  reserveForResponse?: number;
  /**
   * Drop document items whose normalized content is a duplicate of an already
   * selected item. Defaults to true.
   */
  deduplicate?: boolean;
  /**
   * Apply lost-in-the-middle mitigation: place the most important non-pinned
   * items at the beginning and end, least important in the middle.
   * Defaults to true.
   */
  mitigateLostInMiddle?: boolean;
  /**
   * When history/document items are dropped, emit a single synthetic
   * "compaction" placeholder summarizing how much was elided. Defaults to true.
   */
  compactionPlaceholder?: boolean;
}

/** Why an item was kept or removed — useful for debugging context decisions. */
export type Decision = "pinned" | "selected" | "dropped-budget" | "dropped-duplicate";

/** The outcome for one input item. */
export interface ItemOutcome {
  item: ContextItem;
  tokens: number;
  decision: Decision;
}

/** A fully compiled context window plus the audit trail of how it was built. */
export interface CompiledContext {
  /** Items that made it into the window, in final placement order. */
  included: ContextItem[];
  /** Per-item decisions for every input item (included and excluded). */
  outcomes: ItemOutcome[];
  /** Aggregate budget accounting. */
  report: BudgetReport;
}

/** Aggregate accounting for a compile pass. */
export interface BudgetReport {
  budget: number;
  effectiveBudget: number;
  usedTokens: number;
  freeTokens: number;
  utilization: number; // usedTokens / effectiveBudget, 0..1
  includedCount: number;
  droppedCount: number;
  /** Tokens used, broken down by kind. */
  byKind: Record<ContextKind, { count: number; tokens: number }>;
}
