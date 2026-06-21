// Lightweight, dependency-free token estimation.
//
// Real systems call a model-specific tokenizer (tiktoken / SentencePiece).
// For a deterministic, offline demo we approximate: a token is roughly a
// whitespace word, plus a correction for sub-word splitting and punctuation.
// This is good enough for *budgeting* decisions, which only need to be
// proportional and stable — the heart of context engineering.

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Empirically ~1.3 sub-word tokens per English word; round up so we never
  // under-budget and overflow the real context window.
  return Math.max(1, Math.ceil(words * 1.3));
}

/** Tokenize into lowercased alphanumeric terms for lexical retrieval. */
export function termize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s\-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for",
  "with", "as", "is", "are", "was", "were", "be", "been", "by", "at",
  "it", "its", "this", "that", "these", "those", "from", "into", "than",
  "then", "so", "such", "can", "will", "would", "should", "could", "do",
  "does", "how", "what", "which", "when", "where", "why", "who",
]);
