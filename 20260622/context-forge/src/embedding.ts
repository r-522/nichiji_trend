// Deterministic, offline "dense" embeddings.
//
// Production agentic-RAG stacks call an embedding model (e.g. an SLM running
// on-device — another June-2026 trend). To keep this project runnable with no
// network and no dependencies, we use the hashing trick: each term is hashed
// into a fixed-dimension vector with a signed bucket. The result is a stable,
// reproducible vector space where semantically-overlapping texts (shared
// vocabulary) land close together under cosine similarity. It is not a neural
// embedding, but it exercises the exact same hybrid-retrieval plumbing.

import { termize } from "./tokenizer.ts";

export const EMBED_DIM = 256;

/** FNV-1a 32-bit hash — small, fast, dependency-free. */
function fnv1a(str: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Embed text into an L2-normalized vector via the hashing trick. */
export function embed(text: string): Float64Array {
  const v = new Float64Array(EMBED_DIM);
  const terms = termize(text);
  for (const term of terms) {
    const h = fnv1a(term);
    const bucket = h % EMBED_DIM;
    // A second hash bit decides the sign, reducing collision cancellation bias.
    const sign = (fnv1a(term, 0x9e3779b1) & 1) === 0 ? 1 : -1;
    v[bucket] += sign;
  }
  // L2 normalize so cosine similarity reduces to a dot product.
  let norm = 0;
  for (let i = 0; i < EMBED_DIM; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBED_DIM; i++) v[i] /= norm;
  return v;
}

/** Cosine similarity of two L2-normalized vectors (== dot product). */
export function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}
