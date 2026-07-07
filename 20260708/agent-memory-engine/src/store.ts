/**
 * store.ts — the AI Agent Memory Engine.
 *
 * A local-first memory layer for LLM agents that combines the three ideas
 * dominating 2026 agent-memory work:
 *
 *   1. Hybrid retrieval  — dense vectors + BM25 + entity overlap, fused with
 *      Reciprocal Rank Fusion (Zep / MemOS / EverOS style).
 *   2. Temporal validity — memories can be invalidated; stale facts are
 *      filtered out of retrieval instead of being deleted (audit trail kept).
 *   3. Causal conflict resolution — concurrent writes are detected with a
 *      vector clock and settled last-write-wins (MemSync style).
 */

import { embed, cosine } from "./embed.ts";
import { BM25Index } from "./bm25.ts";
import { extractEntities, entityOverlap } from "./entity.ts";
import { reciprocalRankFusion, type RankedList } from "./fusion.ts";
import {
  emptyClock,
  increment,
  merge,
  compare,
  type VectorClock,
} from "./vectorclock.ts";

export interface MemoryRecord {
  /** Stable identity of the fact/slot this memory occupies. */
  key: string;
  content: string;
  entities: string[];
  tags: string[];
  /** Vector clock of the write that produced this version. */
  clock: VectorClock;
  /** Origin time of the write (real event time) — the LWW ordering key. */
  writtenAt: number;
  /** Store-assigned unique sequence number (arrival order, stable doc id). */
  seq: number;
  /** Author node id of the last accepted write. */
  author: string;
  /** True once superseded by newer valid knowledge. */
  invalidated: boolean;
  invalidatedReason?: string;
}

export interface WriteOptions {
  /** Node id of the writing agent/replica. */
  node: string;
  /** Explicit tags (merged with auto-extracted entities). */
  tags?: string[];
  /**
   * The clock the writer had observed before writing. Omit for a normal
   * sequential write (defaults to the store's current clock for the key).
   * Pass a stale clock to simulate a concurrent write from another replica.
   */
  observed?: VectorClock;
  /**
   * Origin time of this write (real event time), used as the last-write-wins
   * ordering key when two writes are concurrent. Omit for a normal write
   * (defaults to arrival order). Supplying a smaller value than the incumbent
   * models an out-of-order / late-arriving write that must lose the conflict.
   */
  originTime?: number;
}

export interface WriteResult {
  record: MemoryRecord;
  /** "created" | "updated" | "won-conflict" | "lost-conflict" */
  outcome: "created" | "updated" | "won-conflict" | "lost-conflict";
  note: string;
}

export interface RetrieveOptions {
  topK?: number;
  weights?: { vector?: number; bm25?: number; entity?: number };
  /** Include invalidated memories in the result (default false). */
  includeInvalidated?: boolean;
}

export interface RetrievalHit {
  record: MemoryRecord;
  score: number;
  signals: Record<string, { rank: number; raw: number; contribution: number }>;
}

interface Internal {
  record: MemoryRecord;
  vector: Float64Array;
  entitySet: Set<string>;
}

const DEFAULT_WEIGHTS = { vector: 1.0, bm25: 1.0, entity: 0.6 };

export class MemoryEngine {
  private mem = new Map<string, Internal>();
  private bm25 = new BM25Index();
  private logicalClock = 0;
  private seqCounter = 0;
  /** Append-only log of superseded versions, for auditing. */
  readonly history: MemoryRecord[] = [];

  get size(): number {
    return this.mem.size;
  }

  /**
   * Write (create or update) the memory stored under `key`.
   * Returns how the write was resolved against any existing version.
   */
  write(key: string, content: string, opts: WriteOptions): WriteResult {
    // Origin time drives LWW; default to a monotonic counter (arrival order).
    // A caller may pass a smaller originTime to model a late/out-of-order write.
    this.logicalClock++;
    const now = opts.originTime ?? this.logicalClock;
    const autoEntities = extractEntities(content);
    const tags = (opts.tags ?? []).map((t) => t.toLowerCase());
    for (const t of tags) autoEntities.add(t);

    const existing = this.mem.get(key);

    if (!existing) {
      const clock = increment(emptyClock(), opts.node);
      const record = this.materialize(key, content, autoEntities, tags, clock, now, opts.node);
      return { record, outcome: "created", note: `new memory under "${key}"` };
    }

    const observed = opts.observed ?? existing.record.clock;
    const order = compare(observed, existing.record.clock);

    // Causal update: writer had seen the current version (or newer).
    if (order === "after" || order === "equal") {
      const clock = increment(merge(existing.record.clock, observed), opts.node);
      this.archive(existing.record);
      const record = this.materialize(key, content, autoEntities, tags, clock, now, opts.node);
      return { record, outcome: "updated", note: `causal update of "${key}"` };
    }

    // order === "before" or "concurrent" → conflict. Resolve last-write-wins
    // on origin time, tie-broken deterministically by author id so that all
    // replicas converge on the same winner regardless of arrival order.
    const incumbent = existing.record;
    const challengerWins =
      now > incumbent.writtenAt ||
      (now === incumbent.writtenAt && opts.node > incumbent.author);

    if (challengerWins) {
      const clock = increment(merge(incumbent.clock, observed), opts.node);
      this.archive(incumbent);
      const record = this.materialize(key, content, autoEntities, tags, clock, now, opts.node);
      return {
        record,
        outcome: "won-conflict",
        note: `concurrent write won LWW over ${incumbent.author}@${incumbent.writtenAt}`,
      };
    }

    // Challenger loses: keep incumbent, log the rejected version.
    const clock = increment(merge(incumbent.clock, observed), opts.node);
    const rejected: MemoryRecord = {
      key,
      content,
      entities: [...autoEntities],
      tags,
      clock,
      writtenAt: now,
      seq: ++this.seqCounter,
      author: opts.node,
      invalidated: true,
      invalidatedReason: `lost LWW conflict to ${incumbent.author}@${incumbent.writtenAt}`,
    };
    this.history.push(rejected);
    return {
      record: rejected,
      outcome: "lost-conflict",
      note: `concurrent write lost LWW to ${incumbent.author}@${incumbent.writtenAt}`,
    };
  }

  /** Mark the memory under `key` stale. It stays in history but leaves retrieval. */
  invalidate(key: string, reason = "manually invalidated"): boolean {
    const cur = this.mem.get(key);
    if (!cur || cur.record.invalidated) return false;
    cur.record.invalidated = true;
    cur.record.invalidatedReason = reason;
    this.bm25.remove(this.docId(cur.record));
    return true;
  }

  get(key: string): MemoryRecord | undefined {
    const cur = this.mem.get(key);
    return cur && !cur.record.invalidated ? cur.record : undefined;
  }

  /** Hybrid retrieval: dense + BM25 + entity, fused with RRF. */
  retrieve(query: string, opts: RetrieveOptions = {}): RetrievalHit[] {
    const topK = opts.topK ?? 5;
    const weights = { ...DEFAULT_WEIGHTS, ...(opts.weights ?? {}) };
    const qVec = embed(query);
    const qEntities = extractEntities(query);

    const vectorScores = new Map<string, number>();
    const entityScores = new Map<string, number>();

    for (const [key, item] of this.mem) {
      if (item.record.invalidated && !opts.includeInvalidated) continue;
      const cos = cosine(qVec, item.vector);
      if (cos > 0) vectorScores.set(key, cos);
      const ent = entityOverlap(qEntities, item.entitySet);
      if (ent > 0) entityScores.set(key, ent);
    }

    // BM25 scores keyed by docId → remap to memory key.
    const bmRaw = this.bm25.scoreAll(query);
    const bm25Scores = new Map<string, number>();
    for (const [key, item] of this.mem) {
      if (item.record.invalidated && !opts.includeInvalidated) continue;
      const s = bmRaw.get(this.docId(item.record));
      if (s && s > 0) bm25Scores.set(key, s);
    }

    const lists: RankedList[] = [
      { name: "vector", weight: weights.vector, scores: vectorScores },
      { name: "bm25", weight: weights.bm25, scores: bm25Scores },
      { name: "entity", weight: weights.entity, scores: entityScores },
    ];

    const fused = reciprocalRankFusion(lists);
    const hits: RetrievalHit[] = [];
    for (const f of fused) {
      const item = this.mem.get(f.id);
      if (!item) continue;
      hits.push({ record: item.record, score: f.score, signals: f.signals });
      if (hits.length >= topK) break;
    }
    return hits;
  }

  // ---- internals -------------------------------------------------------

  private docId(r: MemoryRecord): string {
    return `${r.key}#${r.seq}`;
  }

  private materialize(
    key: string,
    content: string,
    entities: Set<string>,
    tags: string[],
    clock: VectorClock,
    now: number,
    author: string,
  ): MemoryRecord {
    const record: MemoryRecord = {
      key,
      content,
      entities: [...entities],
      tags,
      clock,
      writtenAt: now,
      seq: ++this.seqCounter,
      author,
      invalidated: false,
    };
    const item: Internal = {
      record,
      vector: embed(content),
      entitySet: entities,
    };
    this.mem.set(key, item);
    this.bm25.add(this.docId(record), content);
    return record;
  }

  private archive(old: MemoryRecord): void {
    old.invalidated = true;
    old.invalidatedReason = "superseded by newer version";
    this.bm25.remove(this.docId(old));
    this.history.push({ ...old });
  }
}
