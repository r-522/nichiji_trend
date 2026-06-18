/** Public entry point for the agentic-memory-layer package. */
export { MemoryLayer } from "./memory.js";
export type { MemoryLayerOptions } from "./memory.js";
export { VectorStore } from "./store.js";
export { embed, cosine, tokenize, EMBEDDING_DIM } from "./embedding.js";
export { extractMemories } from "./extractor.js";
export type {
  Message,
  MemoryScope,
  MemoryKind,
  MemoryRecord,
  MemoryHit,
  AddOutcome,
} from "./types.js";
