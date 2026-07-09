/**
 * The consolidation ("dreaming") cycle.
 *
 * Modelled loosely on the sleep-stage / async-consolidation idea popularised by
 * the July 2026 agent-memory frameworks: periodically sweep the store to
 *
 *   1. age `working` scratch memories down into `episodic`,
 *   2. promote frequently-recalled or high-importance `episodic` memories into
 *      durable `semantic` knowledge,
 *   3. decay the importance of everything, and
 *   4. forget faint, dormant episodic/working memories.
 *
 * The goal (per the trend) is for memory to *grow* — distilling what matters —
 * rather than accumulate unbounded.
 */

import type { ConsolidationReport, MemoryItem, MemoryTier } from './types.js';

export interface ConsolidationConfig {
  /** Multiplicative importance decay applied each cycle. */
  decay: number;
  /** `working` items older than this many logical ticks drop to `episodic`. */
  workingMaxAge: number;
  /** Access count at/above which an episodic memory is promoted to semantic. */
  promoteAccessCount: number;
  /** Importance at/above which an episodic memory is promoted to semantic. */
  promoteImportance: number;
  /** Episodic/working items below this importance and dormant are forgotten. */
  forgetImportance: number;
  /** An item must be dormant this many ticks before it can be forgotten. */
  forgetMinDormancy: number;
}

export const DEFAULT_CONSOLIDATION: ConsolidationConfig = {
  decay: 0.9,
  workingMaxAge: 5,
  promoteAccessCount: 3,
  promoteImportance: 0.8,
  forgetImportance: 0.05,
  forgetMinDormancy: 20,
};

const TIER_RANK: Record<MemoryTier, number> = { working: 0, episodic: 1, semantic: 2 };

export function consolidate(
  items: Map<string, MemoryItem>,
  now: number,
  cycle: number,
  cfg: ConsolidationConfig,
  onForget: (id: string) => void,
): ConsolidationReport {
  const report: ConsolidationReport = {
    cycle,
    promotedToEpisodic: [],
    promotedToSemantic: [],
    forgotten: [],
    decayedCount: 0,
  };

  for (const item of [...items.values()]) {
    // 3. Decay importance (semantic memories decay more slowly — they are the
    //    distilled long-term store).
    const decay = item.tier === 'semantic' ? Math.sqrt(cfg.decay) : cfg.decay;
    item.importance = round(item.importance * decay);
    report.decayedCount++;

    const dormancy = now - item.lastAccessedAt;

    // 1. Age working -> episodic.
    if (item.tier === 'working' && now - item.createdAt >= cfg.workingMaxAge) {
      item.tier = 'episodic';
      report.promotedToEpisodic.push(item.id);
    }

    // 2. Promote episodic -> semantic when it has proven useful.
    if (
      item.tier === 'episodic' &&
      (item.accessCount >= cfg.promoteAccessCount || item.importance >= cfg.promoteImportance)
    ) {
      item.tier = 'semantic';
      // Consolidation reinforces salience.
      item.importance = round(Math.min(1, item.importance + 0.1));
      report.promotedToSemantic.push(item.id);
    }

    // 4. Forget faint, dormant, non-semantic memories.
    if (
      TIER_RANK[item.tier] < TIER_RANK.semantic &&
      item.importance < cfg.forgetImportance &&
      dormancy >= cfg.forgetMinDormancy
    ) {
      items.delete(item.id);
      onForget(item.id);
      report.forgotten.push(item.id);
    }
  }

  return report;
}

function round(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}
