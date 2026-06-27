/**
 * A tiny, deterministic, dependency-free text embedding.
 *
 * Real APC deployments back the semantic-similarity signal with a learned
 * embedding model. To keep this project fully offline and reproducible we
 * use a hashed bag-of-words vector: each token is hashed into a fixed-width
 * vector with sub-word shingles, then the vector is L2-normalised. Cosine
 * similarity over these vectors is a cheap stand-in that still captures
 * meaningful lexical overlap.
 */

import { tokenize } from "./keywords";

export const EMBED_DIM = 128;

/** FNV-1a 32-bit hash — small, fast, good enough for feature hashing. */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    // h *= 16777619 (mod 2^32), done with shifts to stay in 32-bit range.
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

/** Generate character tri-gram shingles for a token (adds fuzziness). */
function shingles(token: string): string[] {
  const padded = `^${token}$`;
  if (padded.length <= 3) return [padded];
  const out: string[] = [];
  for (let i = 0; i + 3 <= padded.length; i++) {
    out.push(padded.slice(i, i + 3));
  }
  return out;
}

/**
 * Embed text into a fixed-dimension L2-normalised vector using feature
 * hashing over tokens and their character shingles.
 */
export function embed(text: string): Float64Array {
  const v = new Float64Array(EMBED_DIM);
  const tokens = tokenize(text);
  for (const tok of tokens) {
    // Whole-token feature (signed to reduce collisions).
    const th = fnv1a(tok);
    v[th % EMBED_DIM] += (th & 1) === 0 ? 1 : -1;
    // Sub-word shingles, down-weighted.
    for (const sh of shingles(tok)) {
      const shh = fnv1a(sh);
      v[shh % EMBED_DIM] += ((shh & 1) === 0 ? 1 : -1) * 0.5;
    }
  }
  // L2 normalise.
  let norm = 0;
  for (let i = 0; i < EMBED_DIM; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < EMBED_DIM; i++) v[i] /= norm;
  }
  return v;
}

/** Cosine similarity of two equal-length vectors, clamped to [0, 1]. */
export function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  // Vectors are L2-normalised, so dot == cosine. Clamp negatives to 0.
  return dot < 0 ? 0 : dot > 1 ? 1 : dot;
}
