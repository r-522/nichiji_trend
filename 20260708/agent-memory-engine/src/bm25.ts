/**
 * bm25.ts — sparse keyword retrieval (Okapi BM25).
 *
 * The keyword half of hybrid retrieval. BM25 catches exact-term matches that
 * dense embeddings blur away (identifiers, error codes, rare proper nouns).
 * The index is incremental: documents can be added or removed as memories
 * are written and invalidated.
 */

import { tokenize } from "./embed.ts";

const K1 = 1.5; // term-frequency saturation
const B = 0.75; // length-normalisation strength

export class BM25Index {
  /** docId -> term -> frequency */
  private tf = new Map<string, Map<string, number>>();
  /** docId -> total token count */
  private len = new Map<string, number>();
  /** term -> number of docs containing it */
  private df = new Map<string, number>();
  private totalLen = 0;

  get size(): number {
    return this.len.size;
  }

  add(docId: string, text: string): void {
    if (this.tf.has(docId)) this.remove(docId);
    const tokens = tokenize(text);
    const counts = new Map<string, number>();
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const term of counts.keys()) this.df.set(term, (this.df.get(term) ?? 0) + 1);
    this.tf.set(docId, counts);
    this.len.set(docId, tokens.length);
    this.totalLen += tokens.length;
  }

  remove(docId: string): void {
    const counts = this.tf.get(docId);
    if (!counts) return;
    for (const term of counts.keys()) {
      const d = (this.df.get(term) ?? 1) - 1;
      if (d <= 0) this.df.delete(term);
      else this.df.set(term, d);
    }
    this.totalLen -= this.len.get(docId) ?? 0;
    this.tf.delete(docId);
    this.len.delete(docId);
  }

  private avgLen(): number {
    return this.size === 0 ? 0 : this.totalLen / this.size;
  }

  /** BM25 score of a query against one document. */
  score(docId: string, queryTokens: string[]): number {
    const counts = this.tf.get(docId);
    if (!counts) return 0;
    const N = this.size;
    const avg = this.avgLen() || 1;
    const dl = this.len.get(docId) ?? 0;
    let s = 0;
    for (const term of queryTokens) {
      const f = counts.get(term);
      if (!f) continue;
      const n = this.df.get(term) ?? 0;
      // idf with +0.5 smoothing, floored at 0 for very common terms
      const idf = Math.max(0, Math.log(1 + (N - n + 0.5) / (n + 0.5)));
      const denom = f + K1 * (1 - B + (B * dl) / avg);
      s += idf * ((f * (K1 + 1)) / denom);
    }
    return s;
  }

  /** Score every indexed document, returning only non-zero hits. */
  scoreAll(query: string): Map<string, number> {
    const q = tokenize(query);
    const out = new Map<string, number>();
    for (const docId of this.tf.keys()) {
      const s = this.score(docId, q);
      if (s > 0) out.set(docId, s);
    }
    return out;
  }
}
