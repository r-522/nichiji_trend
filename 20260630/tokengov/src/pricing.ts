// pricing.ts — model catalog and token-cost arithmetic.
//
// The 2026 "tokenmaxxing" crisis is fundamentally a pricing-spread problem:
// the cheapest production models cost ~$0.04 / 1M input tokens while frontier
// reasoning models run upward of $180 / 1M output tokens — a ~4,500x spread.
// Output tokens cost roughly 5x input tokens across the whole frontier lineup.
//
// This module encodes that reality as a small, illustrative catalog and the
// arithmetic to price a request. Prices are USD per 1,000,000 tokens.

export type Tier = "nano" | "small" | "medium" | "frontier";

export interface ModelSpec {
  id: string;
  tier: Tier;
  /** USD per 1M input tokens. */
  inputPerM: number;
  /** USD per 1M output tokens (≈ 5x input, per 2026 frontier pricing). */
  outputPerM: number;
  /** Rough relative capability score in [0,1], used by the router. */
  capability: number;
}

// Tiers are ordered cheapest -> most capable. Each output price is 5x input,
// mirroring the observed frontier pricing structure.
export const CATALOG: ModelSpec[] = [
  { id: "nano-1", tier: "nano", inputPerM: 0.04, outputPerM: 0.2, capability: 0.45 },
  { id: "small-1", tier: "small", inputPerM: 0.8, outputPerM: 4.0, capability: 0.68 },
  { id: "medium-1", tier: "medium", inputPerM: 3.0, outputPerM: 15.0, capability: 0.85 },
  { id: "frontier-1", tier: "frontier", inputPerM: 36.0, outputPerM: 180.0, capability: 0.98 },
];

export const TIER_ORDER: Tier[] = ["nano", "small", "medium", "frontier"];

export function tierRank(tier: Tier): number {
  return TIER_ORDER.indexOf(tier);
}

export function tierForRank(rank: number): Tier {
  const clamped = Math.min(TIER_ORDER.length - 1, Math.max(0, rank));
  return TIER_ORDER[clamped];
}

export function modelForTier(tier: Tier): ModelSpec {
  const m = CATALOG.find((c) => c.tier === tier);
  if (!m) throw new Error(`no model registered for tier: ${tier}`);
  return m;
}

export function modelById(id: string): ModelSpec {
  const m = CATALOG.find((c) => c.id === id);
  if (!m) throw new Error(`unknown model id: ${id}`);
  return m;
}

/** Price a request given a model and its input/output token counts (USD). */
export function priceUsd(model: ModelSpec, inputTokens: number, outputTokens: number): number {
  const cost = (inputTokens / 1_000_000) * model.inputPerM + (outputTokens / 1_000_000) * model.outputPerM;
  // Round to 6 decimals to keep ledger math stable.
  return Math.round(cost * 1e6) / 1e6;
}
