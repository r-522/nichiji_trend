/**
 * Heuristic token estimation.
 *
 * Real production systems call the model provider's tokenizer (e.g. tiktoken).
 * To keep this project dependency-free and deterministic, we use a well-known
 * approximation: English/code text averages ~4 characters per token, and every
 * message carries a small structural overhead (role markers, delimiters).
 *
 * The estimate is intentionally conservative (rounds up) so a compiled window
 * never silently overflows the real budget.
 */

/** Average characters per token for mixed natural-language + code text. */
const CHARS_PER_TOKEN = 4;

/** Structural overhead charged per message/item (role tags, separators). */
const PER_ITEM_OVERHEAD = 3;

/**
 * Estimate the number of tokens a string will consume.
 * Whitespace runs are collapsed for counting purposes since most tokenizers do
 * not spend a full token per consecutive space.
 */
export function estimateTokens(content: string): number {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) return PER_ITEM_OVERHEAD;
  return Math.ceil(normalized.length / CHARS_PER_TOKEN) + PER_ITEM_OVERHEAD;
}

/**
 * Normalize content for duplicate detection: lowercase, collapse whitespace,
 * strip surrounding punctuation. Two chunks that normalize identically are
 * treated as the same retrieved fact.
 */
export function normalizeForDedup(content: string): string {
  return content
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim();
}
