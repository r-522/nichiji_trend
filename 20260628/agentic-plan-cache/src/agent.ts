/**
 * CachedAgent — wires a Planner together with a PlanCache and tracks metrics.
 *
 * For every task it first consults the cache:
 *   • hit  → adapt the cached template (cheap "lightweight model" step) and
 *            skip the expensive planner entirely.
 *   • miss → run the planner, then extract & store a template for next time.
 *
 * Cost and latency are accumulated against a baseline (what every request
 * would have cost if always planned fresh) so the savings are quantifiable.
 */

import { Metrics, Plan, RunResult } from "./types";
import { PlanCache } from "./cache";
import { Planner } from "./planner";
import { adaptTemplate } from "./template";

export interface CachedAgentOptions {
  /** Tokens charged for the lightweight template-adaptation step. Default 150. */
  adaptCostTokens?: number;
  /** Latency in ms for the lightweight template-adaptation step. Default 110. */
  adaptLatencyMs?: number;
}

export class CachedAgent {
  private planner: Planner;
  private cache: PlanCache;
  private adaptCost: number;
  private adaptLatency: number;

  // running metrics
  private requests = 0;
  private hits = 0;
  private cost = 0;
  private costBaseline = 0;
  private latency = 0;
  private latencyBaseline = 0;

  constructor(planner: Planner, cache: PlanCache, opts: CachedAgentOptions = {}) {
    this.planner = planner;
    this.cache = cache;
    this.adaptCost = opts.adaptCostTokens ?? 150;
    this.adaptLatency = opts.adaptLatencyMs ?? 110;
  }

  async run(task: string): Promise<RunResult> {
    this.requests++;
    const fresh = this.planner.estimate(task);
    // Baseline = always-plan-fresh cost for this request.
    this.costBaseline += fresh.costTokens;
    this.latencyBaseline += fresh.latencyMs;

    const match = this.cache.match(task);
    if (match) {
      const adapted = adaptTemplate(match.template, task);
      if (adapted) {
        this.hits++;
        this.cost += this.adaptCost;
        this.latency += this.adaptLatency;
        return {
          task,
          plan: adapted,
          cacheHit: true,
          costTokens: this.adaptCost,
          latencyMs: this.adaptLatency,
          matchedTemplateId: match.template.id,
          matchScore: match.score,
        };
      }
    }

    // Cache miss → run the expensive planner and memoise the result.
    const result = await this.planner.plan(task);
    const plan: Plan = { task, steps: result.steps };
    this.cache.store(plan, result.entities);
    this.cost += result.costTokens;
    this.latency += result.latencyMs;
    return {
      task,
      plan,
      cacheHit: false,
      costTokens: result.costTokens,
      latencyMs: result.latencyMs,
    };
  }

  metrics(): Metrics {
    const misses = this.requests - this.hits;
    return {
      requests: this.requests,
      hits: this.hits,
      misses,
      hitRate: this.requests === 0 ? 0 : this.hits / this.requests,
      costTokens: this.cost,
      costTokensBaseline: this.costBaseline,
      costSavedRatio:
        this.costBaseline === 0 ? 0 : 1 - this.cost / this.costBaseline,
      latencyMs: this.latency,
      latencyMsBaseline: this.latencyBaseline,
      latencySavedRatio:
        this.latencyBaseline === 0 ? 0 : 1 - this.latency / this.latencyBaseline,
    };
  }
}
