// tokenizer.ts — a tiny, dependency-free token estimator.
//
// Real gateways call a provider-specific tokenizer (tiktoken / the model's own
// BPE). For an offline, self-contained demo we use the well-known ~4-chars-per
// -token heuristic, with a small floor so empty-ish strings still cost a token.
//
// The estimate is intentionally deterministic: the whole governor is built to
// be testable without network access or randomness.

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Whitespace-normalize so formatting noise doesn't skew the estimate.
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) return 0;
  return Math.max(1, Math.ceil(normalized.length / 4));
}

/**
 * Estimate how many output tokens a request is likely to produce. Callers can
 * pin this with `maxOutputTokens`; otherwise we assume the model answers at a
 * length proportional to the prompt, clamped to a sane band. Output tokens are
 * what dominate cost (5x input), so the router treats this as the key driver.
 */
export function estimateOutputTokens(inputTokens: number, maxOutputTokens?: number): number {
  if (typeof maxOutputTokens === "number" && maxOutputTokens > 0) {
    return Math.ceil(maxOutputTokens);
  }
  const projected = Math.ceil(inputTokens * 0.6);
  return Math.min(Math.max(projected, 64), 4096);
}
