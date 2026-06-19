// A deliberately tiny, dependency-free token estimator.
//
// Real tokenizers (tiktoken etc.) need model-specific vocab files. For the
// purpose of *comparing* how much context two strategies would consume, a
// stable heuristic is enough and keeps the tool zero-dependency. We use the
// well-known "~4 characters per token" rule of thumb for English/code, with a
// small floor so empty-ish strings are not free.

/** Estimate the token cost of a string. */
export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Sum the estimated tokens of several strings. */
export function sumTokens(parts: string[]): number {
  return parts.reduce((acc, p) => acc + estimateTokens(p), 0);
}

/** Format a token count with thousands separators. */
export function fmtTokens(n: number): string {
  return n.toLocaleString("en-US");
}
