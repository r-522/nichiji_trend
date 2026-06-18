/**
 * Core type definitions for the agentic memory layer.
 *
 * The design follows the 2026 "memory as a first-class architectural component"
 * pattern: memories are extracted from conversation turns, stored in a vector
 * index keyed by user/session/agent, consolidated against existing memories, and
 * retrieved via hybrid (semantic + keyword + entity) scoring.
 */

/** A single chat turn fed into the memory layer. */
export interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

/** Identity scope used to index and filter memories. */
export interface MemoryScope {
  userId: string;
  /** Optional finer-grained scope; omit to address all sessions of a user. */
  sessionId?: string;
  /** Optional agent identity; lets multiple agents keep separate memories. */
  agentId?: string;
}

/** High-level category of an extracted memory. */
export type MemoryKind =
  | "identity" // who the user is: name, role, location
  | "preference" // likes / dislikes / wants
  | "fact" // a stable factual statement
  | "event"; // something that happened

/** A persisted memory record. */
export interface MemoryRecord {
  id: string;
  text: string;
  kind: MemoryKind;
  scope: MemoryScope;
  /** Salient entities (lowercased) extracted from the text. */
  entities: string[];
  embedding: Float64Array;
  createdAt: number;
  updatedAt: number;
  /** Number of times this memory was reinforced (consolidated into). */
  reinforced: number;
}

/** Result of a retrieval query. */
export interface MemoryHit {
  record: MemoryRecord;
  /** Blended relevance score in [0, 1]. */
  score: number;
  semantic: number;
  keyword: number;
  entity: number;
}

/** What happened to a candidate memory during `add`. */
export interface AddOutcome {
  action: "added" | "updated" | "skipped";
  record: MemoryRecord;
  /** For "updated"/"skipped": the similarity to the matched existing memory. */
  similarity?: number;
}
