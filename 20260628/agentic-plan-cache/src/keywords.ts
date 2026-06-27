/**
 * Keyword extraction and tokenisation.
 *
 * APC relies primarily on *keyword* matching (rather than pure embedding
 * similarity) to decide whether a cached plan template applies to a new
 * request. This module provides tokenisation, stop-word filtering and a
 * lightweight keyword extractor.
 */

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with",
  "is", "are", "be", "this", "that", "it", "as", "at", "by", "from",
  "please", "can", "you", "me", "my", "i", "we", "us", "give", "show",
  "tell", "about", "into", "then", "do", "get", "find",
  "what", "when", "where", "who", "whom", "which", "how", "why",
  "will", "would", "should", "could", "was", "were",
]);

/** Lower-case, strip punctuation, split on whitespace. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/**
 * Extract distinct, meaningful keywords from a task description.
 * Stop words and pure numbers are dropped; order is preserved on first sight.
 */
export function extractKeywords(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of tokenize(text)) {
    if (STOP_WORDS.has(tok)) continue;
    if (/^\d+$/.test(tok)) continue;
    if (tok.length < 2) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}

/**
 * Jaccard similarity between two keyword sets: |A ∩ B| / |A ∪ B|.
 * Returns a value in [0, 1].
 */
export function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}
