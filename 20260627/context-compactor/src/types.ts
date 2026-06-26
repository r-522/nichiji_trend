/** Shared types for the compression pipeline. */

/** How aggressively to compress. Higher levels enable lossy techniques. */
export enum Level {
  /** Lossless only: whitespace + dedup + code-comment stripping. */
  Lossless = 0,
  /** + filler-phrase removal (mildly lossy on prose). */
  Light = 1,
  /** + stop-word thinning of prose. */
  Medium = 2,
  /** + query/relevance-aware sentence dropping to hit a token budget. */
  Aggressive = 3,
}

export interface CompressOptions {
  /** Optional query the compressed context will be used to answer.
   *  Drives relevance-aware sentence ranking. */
  query?: string;
  /** Target token budget. The pipeline trims until the output fits (best effort). */
  budget?: number;
  /** Aggressiveness level. Defaults to Level.Light. */
  level?: Level;
  /** Treat the *entire* input as source code (strip comments everywhere,
   *  not just inside fenced ``` blocks). */
  code?: boolean;
}

/** Context handed to every technique. */
export interface TechniqueContext {
  query?: string;
  level: Level;
  code: boolean;
  budget?: number;
}

/** A single, composable compression step. */
export interface Technique {
  readonly name: string;
  /** Whether the step can change meaning (true) or is purely structural (false). */
  readonly lossy: boolean;
  /** Minimum level at which this technique runs. */
  readonly minLevel: Level;
  apply(text: string, ctx: TechniqueContext): string;
}

export interface CompressionStats {
  originalTokens: number;
  compressedTokens: number;
  savedTokens: number;
  /** Fraction of tokens removed, 0..1. */
  ratio: number;
  appliedTechniques: string[];
  budget?: number;
  /** True when a budget was set and the output fits within it. */
  withinBudget?: boolean;
}

export interface CompressResult {
  compressed: string;
  stats: CompressionStats;
}
