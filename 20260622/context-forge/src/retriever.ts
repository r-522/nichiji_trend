// Hybrid retriever: dense (vector) + sparse (BM25) fused with Reciprocal
// Rank Fusion (RRF). RRF combines rankings without needing the two scorers to
// share a scale, which is why it has become the default fusion method in 2026
// hybrid stacks.

import type { Chunk, ScoredChunk } from "./types.ts";
import { BM25Index } from "./bm25.ts";
import { cosine, embed } from "./embedding.ts";

const RRF_K = 60; // standard RRF damping constant

export class HybridRetriever {
  private chunks: Chunk[];
  private bm25: BM25Index;

  constructor(chunks: Chunk[]) {
    // Ensure every chunk carries a cached dense vector.
    this.chunks = chunks.map((c) => ({ ...c, vector: c.vector ?? embed(c.text) }));
    this.bm25 = new BM25Index(this.chunks);
  }

  private denseRank(query: string, topK: number): number[] {
    const qv = embed(query);
    return this.chunks
      .map((c, index) => ({ index, score: cosine(qv, c.vector!) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((r) => r.index);
  }

  /** Hybrid search. `topK` chunks returned after RRF fusion. */
  search(query: string, topK = 6, poolK = 20): ScoredChunk[] {
    const dense = this.denseRank(query, poolK);
    const sparse = this.bm25.search(query, poolK).map((r) => r.index);

    const fused = new Map<number, { score: number; via: Set<string> }>();
    const add = (idx: number, rank: number, source: string) => {
      const entry = fused.get(idx) ?? { score: 0, via: new Set<string>() };
      entry.score += 1 / (RRF_K + rank + 1); // rank is 0-based
      entry.via.add(source);
      fused.set(idx, entry);
    };
    dense.forEach((idx, rank) => add(idx, rank, "dense"));
    sparse.forEach((idx, rank) => add(idx, rank, "bm25"));

    return [...fused.entries()]
      .map(([index, { score, via }]) => ({
        chunk: this.chunks[index],
        score,
        via: [...via],
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}
