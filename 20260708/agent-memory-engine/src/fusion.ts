/**
 * fusion.ts — Reciprocal Rank Fusion (RRF).
 *
 * The 2026 consensus (Zep, MinnsDB, EverOS) is that fusing *ranks* beats
 * fusing raw scores: BM25 magnitudes and cosine magnitudes live on
 * incomparable scales, but their rank positions do not. RRF gives each
 * signal a weighted vote of 1 / (k + rank).
 */

export interface RankedList {
  /** Human label for the signal, e.g. "vector" | "bm25" | "entity". */
  name: string;
  /** Relative weight of this signal's votes. */
  weight: number;
  /** docId -> raw score for that signal (higher = better). */
  scores: Map<string, number>;
}

export interface FusedHit {
  id: string;
  score: number;
  /** Per-signal contribution: signal name -> { rank, raw, contribution }. */
  signals: Record<string, { rank: number; raw: number; contribution: number }>;
}

/**
 * Fuse several ranked lists into one ordering.
 * @param lists  the per-signal score maps
 * @param k      RRF damping constant (60 is the field default)
 */
export function reciprocalRankFusion(lists: RankedList[], k = 60): FusedHit[] {
  const agg = new Map<string, FusedHit>();

  for (const list of lists) {
    // Sort docs of this signal descending by raw score → assign ranks.
    const ordered = [...list.scores.entries()].sort((a, b) => b[1] - a[1]);
    ordered.forEach(([id, raw], idx) => {
      const rank = idx + 1;
      const contribution = list.weight * (1 / (k + rank));
      let hit = agg.get(id);
      if (!hit) {
        hit = { id, score: 0, signals: {} };
        agg.set(id, hit);
      }
      hit.score += contribution;
      hit.signals[list.name] = { rank, raw, contribution };
    });
  }

  return [...agg.values()].sort((a, b) => b.score - a.score);
}
