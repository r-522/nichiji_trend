import {
  Level,
  type CompressOptions,
  type CompressResult,
  type Technique,
  type TechniqueContext,
} from './types.js';
import { estimateTokens } from './tokenizer.js';
import { whitespace } from './techniques/whitespace.js';
import { dedup } from './techniques/dedup.js';
import { comments } from './techniques/comments.js';
import { fillers } from './techniques/fillers.js';
import { stopwords } from './techniques/stopwords.js';
import { relevance } from './techniques/relevance.js';

/**
 * Pipeline order matters: cheap lossless structural passes first, then
 * progressively lossier passes, and finally the budget-driven relevance trim so
 * it operates on already-cleaned text.
 */
const PIPELINE: Technique[] = [
  whitespace,
  dedup,
  comments,
  fillers,
  stopwords,
  relevance,
];

/**
 * Compress an LLM prompt / context block, returning the compressed text and
 * statistics about how many tokens were saved.
 */
export function compress(text: string, options: CompressOptions = {}): CompressResult {
  // A budget implies aggressive trimming unless the caller pins a level.
  const level = options.level ?? (options.budget != null ? Level.Aggressive : Level.Light);
  const ctx: TechniqueContext = {
    query: options.query,
    level,
    code: options.code ?? false,
    budget: options.budget,
  };

  const originalTokens = estimateTokens(text);
  const applied: string[] = [];
  let current = text;

  for (const technique of PIPELINE) {
    if (technique.minLevel > level) continue;
    // The budget-driven relevance pass only runs when a budget is supplied.
    if (technique === relevance && options.budget == null) continue;

    const next = technique.apply(current, ctx);
    if (next !== current) applied.push(technique.name);
    current = next;
  }

  const compressedTokens = estimateTokens(current);
  const savedTokens = originalTokens - compressedTokens;

  return {
    compressed: current,
    stats: {
      originalTokens,
      compressedTokens,
      savedTokens,
      ratio: originalTokens === 0 ? 0 : savedTokens / originalTokens,
      appliedTechniques: applied,
      budget: options.budget,
      withinBudget:
        options.budget == null ? undefined : compressedTokens <= options.budget,
    },
  };
}
