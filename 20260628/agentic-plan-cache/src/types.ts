/**
 * Core data types for Agentic Plan Caching (APC).
 *
 * APC caches *plan templates* (the reusable skeleton of an agent's plan),
 * not final answers. This file defines the shared shapes used across the
 * extractor, matcher, adapter and cache.
 */

/** A single step in an agent plan (e.g. one tool call). */
export interface PlanStep {
  /** Tool / action name, e.g. "web_search", "summarize". */
  tool: string;
  /**
   * Free-form argument string for the step. In a concrete plan this holds
   * literal values; in a template it may contain `{slot}` placeholders.
   */
  arg: string;
}

/** A concrete, executable plan produced for a specific task. */
export interface Plan {
  /** The natural-language task this plan was produced for. */
  task: string;
  steps: PlanStep[];
}

/**
 * A reusable plan template extracted from one or more concrete plans.
 * Literal values have been replaced by named slots (e.g. `{city}`).
 */
export interface PlanTemplate {
  id: string;
  /** Canonicalised task pattern with slots, e.g. "weather in {city} summarize". */
  taskPattern: string;
  steps: PlanStep[];
  /** Ordered slot names discovered while parameterising the plan. */
  slots: string[];
  /** Keywords used for keyword-based matching (APC's primary signal). */
  keywords: string[];
  /** Local bag-of-words embedding used for semantic similarity. */
  embedding: Float64Array;
  /** How many times this template has been reused (popularity). */
  hits: number;
  /** Monotonic counter used for LRU-style eviction. */
  lastUsed: number;
}

/** Result of looking up a task in the plan cache. */
export interface MatchResult {
  template: PlanTemplate;
  /** Combined hybrid score in [0, 1]. */
  score: number;
  /** Keyword (Jaccard) component of the score. */
  keywordScore: number;
  /** Embedding (cosine) component of the score. */
  semanticScore: number;
  /** Slot values inferred for the incoming task. */
  bindings: Record<string, string>;
}

/** Per-request outcome returned by the cached agent. */
export interface RunResult {
  task: string;
  plan: Plan;
  /** True when the plan was served (adapted) from cache. */
  cacheHit: boolean;
  /** Tokens charged for this request (0-ish on a hit). */
  costTokens: number;
  /** Wall-clock-ish latency in milliseconds (simulated by the mock planner). */
  latencyMs: number;
  /** The matched template id, when this was a cache hit. */
  matchedTemplateId?: string;
  /** Hybrid match score, when this was a cache hit. */
  matchScore?: number;
}

/** Aggregate metrics across many requests. */
export interface Metrics {
  requests: number;
  hits: number;
  misses: number;
  hitRate: number;
  costTokens: number;
  costTokensBaseline: number;
  costSavedRatio: number;
  latencyMs: number;
  latencyMsBaseline: number;
  latencySavedRatio: number;
}
