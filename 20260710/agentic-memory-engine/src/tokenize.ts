/**
 * Tiny, dependency-free tokenisation helpers shared by the lexical index and
 * the local embedder.
 */

const TOKEN_RE = /[a-z0-9]+/g;

/** Lower-case word/number tokens. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase();
  let m: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(lower)) !== null) {
    out.push(m[0]);
  }
  return out;
}

/**
 * Rough token count used for context-window budgeting. We approximate the
 * common "~4 characters / token" heuristic but never report fewer than the
 * word count, so short-but-many-word snippets are not undercounted.
 */
export function estimateTokens(text: string): number {
  const words = tokenize(text).length;
  const byChars = Math.ceil(text.length / 4);
  return Math.max(1, words, byChars);
}
