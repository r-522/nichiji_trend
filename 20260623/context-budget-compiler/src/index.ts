/**
 * context-budget-compiler — public API surface.
 *
 * Programmatic usage:
 *
 *   import { compileContext, formatReport } from "context-budget-compiler";
 *
 *   const result = compileContext(items, { budget: 8000, reserveForResponse: 1000 });
 *   console.log(formatReport(result));
 *   sendToModel(result.included);
 */

export { compileContext } from "./budget.ts";
export { formatReport } from "./report.ts";
export { estimateTokens, normalizeForDedup } from "./tokenizer.ts";
export {
  arrangeForEdges,
  buildCompactionPlaceholder,
  priorityOf,
} from "./strategies.ts";
export type {
  ContextItem,
  ContextKind,
  CompileOptions,
  CompiledContext,
  BudgetReport,
  ItemOutcome,
  Decision,
} from "./types.ts";
