/**
 * embed.ts — dependency-free, deterministic local text embedding.
 *
 * Real 2026 memory stacks (MemOS, Zep, MemSearch) pair a dense vector index
 * with a sparse keyword index. To keep this engine runnable fully offline
 * (no API keys, no model download), we synthesise a deterministic embedding
 * from hashed character trigrams + word tokens. Near-spelled words share
 * trigram buckets, so cosine similarity behaves like a cheap semantic signal.
 */

export const EMBED_DIM = 256;

/** FNV-1a 32-bit hash — small, fast, deterministic. */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Lowercase, split on non-alphanumerics, drop empties. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9À-￿]+/i)
    .filter((t) => t.length > 0);
}

function charTrigrams(token: string): string[] {
  const padded = `#${token}#`;
  const grams: string[] = [];
  for (let i = 0; i < padded.length - 2; i++) {
    grams.push(padded.slice(i, i + 3));
  }
  return grams;
}

/**
 * Build an L2-normalised embedding vector for a piece of text.
 * Word tokens get full weight; character trigrams add fuzzy overlap.
 */
export function embed(text: string): Float64Array {
  const vec = new Float64Array(EMBED_DIM);
  const tokens = tokenize(text);
  for (const tok of tokens) {
    const wh = fnv1a(tok);
    const wi = wh % EMBED_DIM;
    vec[wi] += (wh & 1) === 0 ? 1.0 : -1.0;
    for (const g of charTrigrams(tok)) {
      const gh = fnv1a(g);
      const gi = gh % EMBED_DIM;
      vec[gi] += (gh & 1) === 0 ? 0.35 : -0.35;
    }
  }
  let norm = 0;
  for (let i = 0; i < EMBED_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBED_DIM; i++) vec[i] /= norm;
  return vec;
}

/** Cosine similarity of two equal-length vectors (already normalised → dot). */
export function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}
