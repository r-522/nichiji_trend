/**
 * entity.ts — lightweight entity/keyword extraction.
 *
 * The third retrieval signal. Entity overlap sharply boosts memories that
 * mention the same proper nouns, #tags, or code-like identifiers as the
 * query — the kind of precision BM25 and dense vectors both under-weight.
 */

const STOP = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for",
  "with", "is", "are", "was", "were", "be", "it", "this", "that", "as",
  "at", "by", "from", "we", "i", "you",
]);

/**
 * Extract a set of salient entities from text:
 *  - #hashtags
 *  - Capitalised words / TitleCase (proper nouns)
 *  - snake_case / camelCase / dotted identifiers
 *  - ALLCAPS tokens (codes, acronyms)
 */
export function extractEntities(text: string): Set<string> {
  const out = new Set<string>();

  for (const m of text.matchAll(/#([\p{L}0-9_-]+)/gu)) {
    out.add(m[1].toLowerCase());
  }
  for (const m of text.matchAll(/\b([a-z]+[._][a-z0-9._]+|[a-z]+[A-Z][a-zA-Z0-9]+)\b/g)) {
    out.add(m[1].toLowerCase());
  }
  for (const m of text.matchAll(/\b([A-Z][a-zA-Z0-9]{2,})\b/g)) {
    const w = m[1];
    if (!STOP.has(w.toLowerCase())) out.add(w.toLowerCase());
  }
  return out;
}

/** Jaccard similarity between two entity sets (0..1). */
export function entityOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const e of a) if (b.has(e)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}
