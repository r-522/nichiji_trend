/**
 * Lightweight, dependency-free token estimator.
 *
 * Real LLMs use byte-pair-encoding (BPE) tokenizers such as `cl100k_base`.
 * Shipping a full BPE vocabulary would add megabytes of data and a build step,
 * so this module approximates BPE behaviour with a deterministic heuristic that
 * is good enough to *compare* prompts and to drive budget-based compression:
 *
 *   - Runs of ASCII word characters are chunked into ~4-character sub-words
 *     (BPE typically emits one token per 3–5 characters of English text).
 *   - Each punctuation / symbol character counts as one token.
 *   - Each CJK (Chinese / Japanese / Korean) character counts as ~one token,
 *     which matches how modern multilingual tokenizers behave.
 *
 * The estimate is intentionally conservative and monotonic: removing text never
 * increases the count, which is the only property the compression pipeline relies on.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;

  let tokens = 0;
  // Match either a run of ASCII alphanumerics, or a single other non-space char.
  const matcher = /[A-Za-z0-9]+|[^\sA-Za-z0-9]/g;
  let m: RegExpExecArray | null;
  while ((m = matcher.exec(text)) !== null) {
    const chunk = m[0];
    const first = chunk.charCodeAt(0);
    const isWord =
      (first >= 48 && first <= 57) || // 0-9
      (first >= 65 && first <= 90) || // A-Z
      (first >= 97 && first <= 122); // a-z
    if (isWord) {
      tokens += Math.max(1, Math.ceil(chunk.length / 4));
    } else {
      tokens += 1;
    }
  }
  return tokens;
}

/** Human-readable percentage saved, e.g. 0.62 -> "62.0%". */
export function formatRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
