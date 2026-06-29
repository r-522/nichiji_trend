// router.ts — complexity-based model routing.
//
// The single highest-leverage governance move identified in 2026 is model
// routing: default routine work to a cheap tier and escalate to frontier
// reasoning ONLY when the task genuinely needs it. Reported result: ~85% cost
// reduction while preserving ~95% of output quality.
//
// This router scores a request's difficulty from cheap, transparent signals
// (length, task-type keywords, tool use, explicit hints) and maps the score to
// the cheapest tier expected to clear a quality bar. It deliberately starts low
// and escalates — the opposite of "nobody got fired for picking the big model".

import { TIER_ORDER, type Tier, modelForTier } from "./pricing.ts";
import { estimateTokens, estimateOutputTokens } from "./tokenizer.ts";

export interface LlmRequest {
  /** Stable id for the task this request belongs to. */
  taskId: string;
  /** Who/what is spending — used for budget attribution. */
  principal: string;
  prompt: string;
  /** Optional hard cap on output tokens. */
  maxOutputTokens?: number;
  /** Optional explicit floor: never route below this tier. */
  minTier?: Tier;
  /** Caller hint in [0,1]; nudges the difficulty score. */
  difficultyHint?: number;
  /** Whether the request needs tool/function calling. */
  requiresTools?: boolean;
}

export interface RoutingDecision {
  tier: Tier;
  modelId: string;
  difficulty: number;
  inputTokens: number;
  estOutputTokens: number;
  reasons: string[];
}

// Keywords that reliably indicate genuinely hard work worth escalating for.
const HARD_SIGNALS: RegExp = /\b(prove|proof|refactor|architect|architecture|design|migrate|migration|debug|root cause|security|threat model|optimi[sz]e|algorithm|concurren|distributed|reason about|trade-?offs?)\b/i;
// Keywords for cheap, mechanical work that should stay on the nano tier.
const EASY_SIGNALS: RegExp = /\b(list|format|translate|rephrase|summari[sz]e|tldr|capitali[sz]e|lowercase|uppercase|extract|classify|tag|yes\/no|spell)\b/i;

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Map a difficulty score in [0,1] to a tier (cheapest that should suffice). */
export function tierForDifficulty(difficulty: number): Tier {
  if (difficulty < 0.3) return "nano";
  if (difficulty < 0.6) return "small";
  if (difficulty < 0.85) return "medium";
  return "frontier";
}

export function scoreDifficulty(req: LlmRequest): { difficulty: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0.2; // baseline: assume routine until signals say otherwise.

  const inputTokens = estimateTokens(req.prompt);
  // Long prompts correlate with harder tasks; saturate around ~2k tokens.
  const lengthFactor = clamp01(inputTokens / 2000) * 0.3;
  if (lengthFactor > 0.05) {
    score += lengthFactor;
    reasons.push(`length +${lengthFactor.toFixed(2)} (${inputTokens} input tokens)`);
  }

  if (HARD_SIGNALS.test(req.prompt)) {
    score += 0.4;
    reasons.push("hard-task keyword +0.40");
  }
  if (EASY_SIGNALS.test(req.prompt)) {
    score -= 0.2;
    reasons.push("easy-task keyword -0.20");
  }
  if (req.requiresTools) {
    score += 0.15;
    reasons.push("requires tools +0.15");
  }
  if (typeof req.difficultyHint === "number") {
    const h = clamp01(req.difficultyHint);
    score = score * 0.6 + h * 0.4; // blend caller knowledge with heuristics.
    reasons.push(`caller hint blend -> ${h.toFixed(2)}`);
  }

  return { difficulty: clamp01(score), reasons };
}

export function route(req: LlmRequest): RoutingDecision {
  const { difficulty, reasons } = scoreDifficulty(req);
  let tier = tierForDifficulty(difficulty);

  // Honor an explicit floor (e.g. compliance requires >= medium).
  if (req.minTier && TIER_ORDER.indexOf(req.minTier) > TIER_ORDER.indexOf(tier)) {
    reasons.push(`raised to min tier ${req.minTier}`);
    tier = req.minTier;
  }

  const inputTokens = estimateTokens(req.prompt);
  const estOutputTokens = estimateOutputTokens(inputTokens, req.maxOutputTokens);
  return {
    tier,
    modelId: modelForTier(tier).id,
    difficulty,
    inputTokens,
    estOutputTokens,
    reasons,
  };
}
