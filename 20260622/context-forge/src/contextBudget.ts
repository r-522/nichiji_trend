// Context budgeting — the core idea behind "context engineering".
//
// Stuffing every retrieved chunk into the prompt degrades quality ("context
// rot") and costs money. Instead we treat the context window as a knapsack:
// given a fixed token budget, pack the highest-value chunks, deduplicate
// overlapping ones, and report exactly what was dropped so the decision is
// auditable.

import type {
  ContextBudget,
  EngineeredContext,
  ScoredChunk,
} from "./types.ts";

/** Available tokens for retrieved context after fixed reservations. */
export function availableForContext(budget: ContextBudget): number {
  return Math.max(
    0,
    budget.total - budget.reservedSystem - budget.reservedOutput,
  );
}

/**
 * Greedy budget packer. Chunks are assumed pre-sorted by descending value
 * (fused relevance). We skip near-duplicates so overlap from chunking and
 * multi-subquery retrieval doesn't waste the budget.
 */
export function packContext(
  ranked: ScoredChunk[],
  budget: ContextBudget,
): EngineeredContext {
  const available = availableForContext(budget);
  const packed: ScoredChunk[] = [];
  const dropped: ScoredChunk[] = [];
  const seenChunkIds = new Set<string>();
  let used = 0;

  for (const item of ranked) {
    if (seenChunkIds.has(item.chunk.id)) continue; // exact dup from sub-queries
    seenChunkIds.add(item.chunk.id);

    if (isNearDuplicate(item, packed)) {
      dropped.push(item);
      continue;
    }
    if (used + item.chunk.tokens <= available) {
      packed.push(item);
      used += item.chunk.tokens;
    } else {
      dropped.push(item);
    }
  }

  return { packedChunks: packed, usedTokens: used, availableTokens: available, dropped };
}

/** Jaccard-overlap dedup so two highly-similar chunks don't both get packed. */
function isNearDuplicate(item: ScoredChunk, packed: ScoredChunk[]): boolean {
  const a = shingle(item.chunk.text);
  for (const p of packed) {
    const b = shingle(p.chunk.text);
    let inter = 0;
    for (const s of a) if (b.has(s)) inter++;
    const union = a.size + b.size - inter;
    if (union > 0 && inter / union > 0.7) return true;
  }
  return false;
}

function shingle(text: string): Set<string> {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const grams = new Set<string>();
  for (let i = 0; i < words.length - 2; i++) {
    grams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  if (grams.size === 0 && words.length) grams.add(words.join(" "));
  return grams;
}
