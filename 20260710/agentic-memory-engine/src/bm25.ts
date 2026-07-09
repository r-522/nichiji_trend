/**
 * A small incremental BM25 lexical index.
 *
 * Hybrid retrieval needs a strong exact-term signal: semantic vectors blur
 * rare literals (ticket ids, error codes, API names) that agents must match
 * precisely. BM25 supplies that lexical half.
 */

import { tokenize } from './tokenize.js';

interface Posting {
  docId: string;
  freq: number;
}

export class BM25Index {
  private readonly k1: number;
  private readonly b: number;

  private postings = new Map<string, Posting[]>();
  private docLen = new Map<string, number>();
  private totalLen = 0;

  constructor(k1 = 1.5, b = 0.75) {
    this.k1 = k1;
    this.b = b;
  }

  get size(): number {
    return this.docLen.size;
  }

  add(docId: string, text: string): void {
    if (this.docLen.has(docId)) this.remove(docId);
    const terms = tokenize(text);
    const freqs = new Map<string, number>();
    for (const t of terms) freqs.set(t, (freqs.get(t) ?? 0) + 1);

    for (const [term, freq] of freqs) {
      let list = this.postings.get(term);
      if (!list) {
        list = [];
        this.postings.set(term, list);
      }
      list.push({ docId, freq });
    }
    this.docLen.set(docId, terms.length);
    this.totalLen += terms.length;
  }

  remove(docId: string): void {
    const len = this.docLen.get(docId);
    if (len === undefined) return;
    this.totalLen -= len;
    this.docLen.delete(docId);
    for (const [term, list] of this.postings) {
      const filtered = list.filter((p) => p.docId !== docId);
      if (filtered.length === 0) this.postings.delete(term);
      else this.postings.set(term, filtered);
    }
  }

  /** Score every document that shares a term with the query. */
  search(query: string): Map<string, number> {
    const scores = new Map<string, number>();
    const N = this.docLen.size;
    if (N === 0) return scores;
    const avgdl = this.totalLen / N;

    const qTerms = new Set(tokenize(query));
    for (const term of qTerms) {
      const list = this.postings.get(term);
      if (!list) continue;
      // IDF with the standard BM25 +0.5 smoothing (floored at a small epsilon
      // so terms present in most docs still contribute a little).
      const df = list.length;
      const idf = Math.max(1e-6, Math.log(1 + (N - df + 0.5) / (df + 0.5)));
      for (const { docId, freq } of list) {
        const dl = this.docLen.get(docId) ?? 0;
        const denom = freq + this.k1 * (1 - this.b + (this.b * dl) / avgdl);
        const contrib = idf * ((freq * (this.k1 + 1)) / denom);
        scores.set(docId, (scores.get(docId) ?? 0) + contrib);
      }
    }
    return scores;
  }
}
