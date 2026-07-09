/** Public entry point for the agentic memory engine. */

export { MemoryEngine } from './engine.js';
export type { EngineOptions } from './engine.js';
export { BM25Index } from './bm25.js';
export { embed, cosine, EMBEDDING_DIM } from './embedding.js';
export { estimateTokens, tokenize } from './tokenize.js';
export {
  DEFAULT_CONSOLIDATION,
  type ConsolidationConfig,
} from './consolidation.js';
export type {
  MemoryItem,
  MemoryTier,
  RememberOptions,
  RecallOptions,
  RecallResult,
  ScoredMemory,
  ConsolidationReport,
} from './types.js';
