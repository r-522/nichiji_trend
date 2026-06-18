/**
 * In-memory vector store with scope filtering.
 *
 * Stands in for a production vector DB (pgvector, Qdrant, etc.). It keeps every
 * record in a flat array and does a linear scan — fine for a demo, and the
 * interface (`insert` / `update` / `query`) is what you'd back with a real index.
 */

import { cosine } from "./embedding.js";
import type { MemoryRecord, MemoryScope } from "./types.js";

/** A record matches a filter scope when every provided field is equal. */
function scopeMatches(record: MemoryScope, filter: MemoryScope): boolean {
  if (record.userId !== filter.userId) return false;
  if (filter.sessionId !== undefined && record.sessionId !== filter.sessionId) return false;
  if (filter.agentId !== undefined && record.agentId !== filter.agentId) return false;
  return true;
}

export interface ScoredRecord {
  record: MemoryRecord;
  semantic: number;
}

export class VectorStore {
  private records = new Map<string, MemoryRecord>();

  insert(record: MemoryRecord): void {
    this.records.set(record.id, record);
  }

  update(record: MemoryRecord): void {
    this.records.set(record.id, record);
  }

  delete(id: string): boolean {
    return this.records.delete(id);
  }

  get(id: string): MemoryRecord | undefined {
    return this.records.get(id);
  }

  size(): number {
    return this.records.size;
  }

  /** All records visible under a scope filter, newest first. */
  list(filter: MemoryScope): MemoryRecord[] {
    return [...this.records.values()]
      .filter((r) => scopeMatches(r.scope, filter))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * Rank records under a scope by semantic similarity to `embedding`.
   * Returns at most `limit` hits sorted by similarity descending.
   */
  query(embedding: Float64Array, filter: MemoryScope, limit: number): ScoredRecord[] {
    const scored: ScoredRecord[] = [];
    for (const record of this.records.values()) {
      if (!scopeMatches(record.scope, filter)) continue;
      scored.push({ record, semantic: cosine(embedding, record.embedding) });
    }
    scored.sort((a, b) => b.semantic - a.semantic);
    return scored.slice(0, limit);
  }
}
