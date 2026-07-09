/**
 * Hybrid retrieval: fuse a lexical (BM25) ranking and a semantic (vector)
 * ranking with Reciprocal Rank Fusion, then select the best items that fit a
 * token budget.
 *
 * RRF is used instead of a weighted score sum because BM25 scores and cosine
 * similarities live on incomparable scales; fusing on *rank* sidesteps any
 * fragile normalisation.
 */

import { BM25Index } from './bm25.js';
import { cosine, embed } from './embedding.js';
import type { MemoryItem, RecallOptions, ScoredMemory } from './types.js';

/** RRF damping constant. 60 is the value from the original Cormack et al. paper. */
const RRF_K = 60;

function rankMap(scores: Array<[string, number]>): Map<string, number> {
  // Sort desc by score; ties broken by id for determinism.
  const sorted = [...scores].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const ranks = new Map<string, number>();
  sorted.forEach(([id], i) => ranks.set(id, i + 1));
  return ranks;
}

export function hybridRank(
  query: string,
  items: Map<string, MemoryItem>,
  bm25: BM25Index,
  tiers: Set<string> | null,
): ScoredMemory[] {
  const candidates = [...items.values()].filter((it) => !tiers || tiers.has(it.tier));
  if (candidates.length === 0) return [];

  // --- Lexical half ---
  const lexScores = bm25.search(query);
  const lexRanks = rankMap(
    candidates.filter((c) => lexScores.has(c.id)).map((c) => [c.id, lexScores.get(c.id)!]),
  );

  // --- Semantic half ---
  const qEmb = embed(query);
  const semRanks = rankMap(candidates.map((c) => [c.id, cosine(qEmb, c.embedding)]));

  // --- Reciprocal Rank Fusion, with a mild importance prior ---
  const fused: ScoredMemory[] = candidates.map((item) => {
    const lr = lexRanks.get(item.id) ?? -1;
    const sr = semRanks.get(item.id) ?? -1;
    let score = 0;
    if (lr > 0) score += 1 / (RRF_K + lr);
    if (sr > 0) score += 1 / (RRF_K + sr);
    // Salience prior: durable, important memories get a small, bounded nudge.
    score *= 1 + 0.25 * item.importance;
    return { item, score, lexicalRank: lr, semanticRank: sr };
  });

  fused.sort((a, b) => b.score - a.score || (a.item.id < b.item.id ? -1 : 1));
  return fused;
}

export function selectWithinBudget(
  ranked: ScoredMemory[],
  opts: Required<Pick<RecallOptions, 'k' | 'tokenBudget'>>,
): { selected: ScoredMemory[]; dropped: ScoredMemory[]; usedTokens: number } {
  const pool = ranked.slice(0, opts.k);
  const selected: ScoredMemory[] = [];
  const dropped: ScoredMemory[] = [];
  let used = 0;

  for (const cand of pool) {
    if (used + cand.item.tokens <= opts.tokenBudget) {
      selected.push(cand);
      used += cand.item.tokens;
    } else {
      dropped.push(cand);
    }
  }
  // Anything beyond k is also "dropped" for reporting purposes.
  for (const cand of ranked.slice(opts.k)) dropped.push(cand);

  return { selected, dropped, usedTokens: used };
}
