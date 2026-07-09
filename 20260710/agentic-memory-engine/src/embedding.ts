/**
 * Local, deterministic embedder.
 *
 * Real agent-memory stacks call out to an embedding model. To keep this engine
 * fully offline and reproducible, we build a hashed bag-of-features vector over
 * word tokens plus character tri-grams (which captures partial/typo overlap),
 * then L2-normalise. It is not competitive with a learned model, but it gives a
 * stable, meaningful semantic-similarity signal with zero dependencies — enough
 * to demonstrate hybrid retrieval end to end.
 */

import { tokenize } from './tokenize.js';

export const EMBEDDING_DIM = 256;

/** Deterministic 32-bit FNV-1a hash. */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    // h *= 16777619 with 32-bit overflow
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function charTrigrams(token: string): string[] {
  const padded = `^${token}$`;
  if (padded.length <= 3) return [padded];
  const grams: string[] = [];
  for (let i = 0; i + 3 <= padded.length; i++) {
    grams.push(padded.slice(i, i + 3));
  }
  return grams;
}

/** Build an L2-normalised embedding for `text`. */
export function embed(text: string, dim: number = EMBEDDING_DIM): Float64Array {
  const vec = new Float64Array(dim);
  const tokens = tokenize(text);

  for (const tok of tokens) {
    // Whole-word feature (weighted higher than sub-word signal).
    addFeature(vec, `w:${tok}`, 1.0, dim);
    // Character tri-gram features for fuzzy overlap.
    for (const g of charTrigrams(tok)) {
      addFeature(vec, `g:${g}`, 0.4, dim);
    }
  }

  // L2 normalise.
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) vec[i] /= norm;
  }
  return vec;
}

function addFeature(vec: Float64Array, feature: string, weight: number, dim: number): void {
  const h = fnv1a(feature);
  const idx = h % dim;
  // Sign hashing keeps unrelated features from always adding constructively.
  const sign = (h & 0x100) === 0 ? 1 : -1;
  vec[idx] += sign * weight;
}

/** Cosine similarity of two already-normalised vectors. */
export function cosine(a: Float64Array, b: Float64Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}
