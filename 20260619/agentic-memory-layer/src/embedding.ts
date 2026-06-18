/**
 * Deterministic, dependency-free local embeddings.
 *
 * Production memory layers call a hosted embedding model, but that needs network
 * access and API keys. To keep this app fully runnable offline we use a hashed
 * bag-of-words embedding: every token is hashed into a fixed-width vector with a
 * sign, and the L2-normalized accumulation gives a stable, comparable vector.
 *
 * It is intentionally simple yet good enough to cluster semantically related
 * sentences (shared vocabulary -> higher cosine similarity), which is all the
 * consolidation/retrieval logic needs to demonstrate the pattern.
 */

import { expandConcepts } from "./concepts.js";

export const EMBEDDING_DIM = 256;

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "has",
  "have", "he", "her", "his", "i", "in", "is", "it", "its", "me", "my", "of",
  "on", "or", "she", "that", "the", "their", "they", "this", "to", "was", "we",
  "were", "with", "you", "your", "am", "do", "does", "did",
]);

/** Lowercase, strip punctuation, split on whitespace, drop stopwords. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^['-]+|['-]+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** FNV-1a 32-bit hash — small, fast, well-distributed. */
function fnv1a(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Build an L2-normalized hashed bag-of-words embedding. */
export function embed(text: string): Float64Array {
  const vec = new Float64Array(EMBEDDING_DIM);
  // Enrich with concept tags so semantically related vocabulary clusters.
  const tokens = expandConcepts(tokenize(text));
  for (const token of tokens) {
    const h = fnv1a(token);
    const idx = h % EMBEDDING_DIM;
    // Use a second bit of the hash to pick the sign, reducing collisions.
    const sign = (h & 0x100) === 0 ? 1 : -1;
    vec[idx] += sign;
  }
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm;
  }
  return vec;
}

/** Cosine similarity of two L2-normalized vectors == dot product. */
export function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  // Clamp to guard against tiny FP drift outside [-1, 1].
  return Math.max(-1, Math.min(1, dot));
}
