/**
 * tokenizer.ts
 *
 * A small, deterministic, dependency-free token estimator.
 *
 * This is NOT a faithful re-implementation of any model's BPE tokenizer. It is
 * a heuristic designed to capture the *relative* cost that matters for the
 * MCP-vs-CLI debate: verbose, punctuation-heavy JSON (the MCP channel) costs
 * more tokens than terse, mostly-alphanumeric CLI text.
 *
 * Heuristic, applied per matched chunk:
 *   - alphanumeric run  -> ceil(length / 4)   (sub-word pieces, ~4 chars each)
 *   - single punctuation -> 1 token           (braces, quotes, commas, colons…)
 *   - whitespace run    -> number of newlines (spaces usually merge into the
 *                          following token in real BPE, newlines are their own)
 *
 * Because JSON Schema and JSON-RPC envelopes are dense with punctuation, this
 * naturally reproduces the large MCP/CLI ratio observed in practice.
 */

const CHUNK = /[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_]/g;
const SUBWORD_CHARS = 4;

/** Estimate the number of tokens in a piece of text. Pure and deterministic. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let tokens = 0;
  const matches = text.match(CHUNK);
  if (!matches) return 0;
  for (const chunk of matches) {
    if (/^\s+$/.test(chunk)) {
      // Count newlines only; spaces are assumed to merge with adjacent tokens.
      const newlines = chunk.match(/\n/g);
      tokens += newlines ? newlines.length : 0;
    } else if (/^[A-Za-z0-9_]+$/.test(chunk)) {
      tokens += Math.ceil(chunk.length / SUBWORD_CHARS);
    } else {
      // A run of the regex always yields a single punctuation char here.
      tokens += 1;
    }
  }
  return tokens;
}

/** Estimate tokens for several strings at once. */
export function estimateTokensAll(parts: readonly string[]): number {
  let total = 0;
  for (const p of parts) total += estimateTokens(p);
  return total;
}
