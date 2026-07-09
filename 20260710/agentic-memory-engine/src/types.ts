/**
 * Core types for the agentic memory engine.
 *
 * The design mirrors the July 2026 "agent memory" wave: a hierarchical /
 * tiered store, hybrid retrieval, and a consolidation ("dreaming") cycle that
 * lets memory *grow* rather than merely accumulate.
 */

/**
 * Memory tiers, from most volatile to most durable.
 *
 * - `working`   : the current scratchpad — high churn, evicted quickly.
 * - `episodic`  : concrete events / observations tied to a session.
 * - `semantic`  : consolidated, distilled knowledge that survives sessions.
 */
export type MemoryTier = 'working' | 'episodic' | 'semantic';

export interface MemoryItem {
  /** Stable unique id. */
  id: string;
  /** Raw natural-language content. */
  text: string;
  /** Current tier. Items are promoted/decayed by the consolidation cycle. */
  tier: MemoryTier;
  /** 0..1 salience score. Boosted on access, decayed while dormant. */
  importance: number;
  /** How many times this item has been retrieved. */
  accessCount: number;
  /** Logical clock value at creation. */
  createdAt: number;
  /** Logical clock value at last retrieval. */
  lastAccessedAt: number;
  /** Approximate token cost (used for context-window budgeting). */
  tokens: number;
  /** Pre-computed local embedding (L2-normalised). */
  embedding: Float64Array;
  /** Arbitrary caller metadata (agent id, tags, source, ...). */
  metadata: Record<string, unknown>;
}

export interface RememberOptions {
  tier?: MemoryTier;
  importance?: number;
  metadata?: Record<string, unknown>;
  /** Provide a deterministic id (otherwise one is generated). */
  id?: string;
}

export interface RecallOptions {
  /** Max number of items to consider before budgeting. */
  k?: number;
  /**
   * Token budget for the assembled context block. Retrieval is quality-first:
   * items are added by fused rank until this budget is exhausted.
   */
  tokenBudget?: number;
  /** Restrict recall to specific tiers. */
  tiers?: MemoryTier[];
}

export interface ScoredMemory {
  item: MemoryItem;
  /** Fused hybrid score (higher is better). */
  score: number;
  /** Rank in the lexical (BM25) list, or -1 if unranked. */
  lexicalRank: number;
  /** Rank in the semantic (vector) list, or -1 if unranked. */
  semanticRank: number;
}

export interface RecallResult {
  query: string;
  /** Items selected within the token budget, best first. */
  selected: ScoredMemory[];
  /** Ranked candidates that did not fit the budget. */
  dropped: ScoredMemory[];
  /** Ready-to-inject context block assembled from `selected`. */
  context: string;
  usedTokens: number;
  tokenBudget: number;
}

export interface ConsolidationReport {
  cycle: number;
  promotedToEpisodic: string[];
  promotedToSemantic: string[];
  forgotten: string[];
  decayedCount: number;
}
