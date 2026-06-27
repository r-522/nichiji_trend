/**
 * PlanCache — the test-time memory of APC.
 *
 * Stores plan templates and looks them up for new tasks using a *hybrid*
 * score: keyword (Jaccard) similarity, which APC treats as the primary
 * signal, blended with a semantic (cosine) similarity over a local
 * embedding. A match is only accepted when the template can actually be
 * adapted to the new task (slot bindings succeed), which guards against
 * returning a structurally-incompatible plan.
 */

import { MatchResult, Plan, PlanTemplate } from "./types";
import { extractKeywords } from "./keywords";
import { embed, cosine } from "./embedding";
import { jaccard } from "./keywords";
import { extractTemplate, inferBindings } from "./template";

export interface PlanCacheOptions {
  /** Minimum hybrid score to accept a cache hit. Default 0.55. */
  threshold?: number;
  /** Weight on the keyword component (APC favours keywords). Default 0.6. */
  keywordWeight?: number;
  /** Maximum templates kept before LRU eviction. Default 256. */
  capacity?: number;
}

export class PlanCache {
  private templates: PlanTemplate[] = [];
  private clock = 0;
  private nextId = 0;
  readonly threshold: number;
  readonly keywordWeight: number;
  readonly capacity: number;

  constructor(opts: PlanCacheOptions = {}) {
    this.threshold = opts.threshold ?? 0.55;
    this.keywordWeight = opts.keywordWeight ?? 0.6;
    this.capacity = opts.capacity ?? 256;
  }

  get size(): number {
    return this.templates.length;
  }

  /** Snapshot of stored templates (read-only view for inspection/tests). */
  list(): ReadonlyArray<PlanTemplate> {
    return this.templates;
  }

  /**
   * Find the best template for a task. Returns the highest-scoring template
   * whose score clears the threshold AND which can bind its slots to the task.
   */
  match(task: string): MatchResult | null {
    const kw = extractKeywords(task);
    const vec = embed(task);
    let best: MatchResult | null = null;

    for (const t of this.templates) {
      const keywordScore = jaccard(kw, t.keywords);
      const semanticScore = cosine(vec, t.embedding);
      const score =
        this.keywordWeight * keywordScore +
        (1 - this.keywordWeight) * semanticScore;
      if (score < this.threshold) continue;
      // Structural guard: only a hit if the template actually fits the task.
      const bindings = inferBindings(t.taskPattern, task);
      if (!bindings) continue;
      if (!best || score > best.score) {
        best = { template: t, score, keywordScore, semanticScore, bindings };
      }
    }

    if (best) {
      best.template.hits++;
      best.template.lastUsed = ++this.clock;
    }
    return best;
  }

  /**
   * Store a freshly-planned (task, plan, entities) triple as a template.
   * If an identical task pattern already exists, it is refreshed instead of
   * duplicated.
   */
  store(plan: Plan, entities: string[]): PlanTemplate {
    const candidate = extractTemplate(`tpl-${this.nextId}`, plan, entities);
    const existing = this.templates.find(
      (t) => t.taskPattern === candidate.taskPattern,
    );
    if (existing) {
      existing.steps = candidate.steps;
      existing.lastUsed = ++this.clock;
      return existing;
    }
    candidate.id = `tpl-${this.nextId++}`;
    candidate.lastUsed = ++this.clock;
    this.templates.push(candidate);
    this.evictIfNeeded();
    return candidate;
  }

  private evictIfNeeded(): void {
    while (this.templates.length > this.capacity) {
      // Evict least-recently-used template.
      let lruIdx = 0;
      for (let i = 1; i < this.templates.length; i++) {
        if (this.templates[i].lastUsed < this.templates[lruIdx].lastUsed) {
          lruIdx = i;
        }
      }
      this.templates.splice(lruIdx, 1);
    }
  }
}
