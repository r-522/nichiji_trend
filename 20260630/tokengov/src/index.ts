// index.ts — public library surface for tokengov.
export { CATALOG, TIER_ORDER, priceUsd, modelForTier, modelById, tierForRank, tierRank } from "./pricing.ts";
export type { Tier, ModelSpec } from "./pricing.ts";
export { estimateTokens, estimateOutputTokens } from "./tokenizer.ts";
export { route, scoreDifficulty, tierForDifficulty } from "./router.ts";
export type { LlmRequest, RoutingDecision } from "./router.ts";
export { BudgetGuard } from "./budget.ts";
export type { Ledger, BudgetCheck, EnforcementPolicy } from "./budget.ts";
export { MockProvider } from "./provider.ts";
export type { LlmProvider, CompletionRequest, CompletionResult } from "./provider.ts";
export { Governor } from "./governor.ts";
export type { GovernorOptions, GovernedResponse, AttemptRecord } from "./governor.ts";
export { spendLeaderboard, valueScoreboard, renderValueScoreboard } from "./report.ts";
export type { ValueRow } from "./report.ts";
