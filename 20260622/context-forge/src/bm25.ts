// BM25 lexical retriever.
//
// Vector search alone misses exact terms (names, acronyms, code symbols). The
// June-2026 trend data shows *hybrid* retrieval intent tripling — lexical +
// dense together. This is the lexical half: a classic Okapi BM25 index.

import type { Chunk } from "./types.ts";
import { termize } from "./tokenizer.ts";

const K1 = 1.5;
const B = 0.75;

export class BM25Index {
  private chunks: Chunk[] = [];
  private termFreqs: Map<string, number>[] = [];
  private docLengths: number[] = [];
  private avgDocLength = 0;
  /** document frequency: in how many chunks each term appears. */
  private df = new Map<string, number>();

  constructor(chunks: Chunk[]) {
    this.chunks = chunks;
    let totalLen = 0;
    for (const chunk of chunks) {
      const terms = termize(chunk.text);
      const tf = new Map<string, number>();
      for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      this.termFreqs.push(tf);
      this.docLengths.push(terms.length);
      totalLen += terms.length;
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    }
    this.avgDocLength = chunks.length ? totalLen / chunks.length : 0;
  }

  private idf(term: string): number {
    const n = this.chunks.length;
    const df = this.df.get(term) ?? 0;
    // BM25 idf with +1 smoothing to stay non-negative.
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  /** Return chunk indices scored by BM25 for the given query. */
  search(query: string, topK: number): { index: number; score: number }[] {
    const qTerms = termize(query);
    const scores = new Float64Array(this.chunks.length);
    for (const term of qTerms) {
      const idf = this.idf(term);
      if (idf === 0) continue;
      for (let i = 0; i < this.chunks.length; i++) {
        const tf = this.termFreqs[i].get(term);
        if (!tf) continue;
        const len = this.docLengths[i];
        const denom = tf + K1 * (1 - B + (B * len) / (this.avgDocLength || 1));
        scores[i] += idf * ((tf * (K1 + 1)) / denom);
      }
    }
    return [...scores]
      .map((score, index) => ({ index, score }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}
