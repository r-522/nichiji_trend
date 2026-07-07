/**
 * agent-memory-engine — public API surface.
 *
 * A dependency-free, local-first memory layer for LLM agents that implements
 * the 2026 agent-memory playbook: hybrid retrieval (dense + BM25 + entity)
 * fused with RRF, temporal invalidation, and vector-clock conflict resolution.
 */

export { MemoryEngine } from "./store.ts";
export type {
  MemoryRecord,
  WriteOptions,
  WriteResult,
  RetrieveOptions,
  RetrievalHit,
} from "./store.ts";

export { embed, cosine, tokenize, EMBED_DIM } from "./embed.ts";
export { BM25Index } from "./bm25.ts";
export { extractEntities, entityOverlap } from "./entity.ts";
export { reciprocalRankFusion } from "./fusion.ts";
export type { RankedList, FusedHit } from "./fusion.ts";
export {
  emptyClock,
  increment,
  merge,
  compare,
  cloneClock,
} from "./vectorclock.ts";
export type { VectorClock, ClockOrder } from "./vectorclock.ts";
