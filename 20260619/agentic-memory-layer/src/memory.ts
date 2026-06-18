/**
 * MemoryLayer — orchestrates the Extract -> Store -> Consolidate -> Retrieve
 * lifecycle that defines agentic memory / context engineering in 2026.
 *
 *   add(messages, scope)    Extract memory-worthy facts from a conversation and
 *                           either ADD them, UPDATE an existing near-duplicate
 *                           (consolidation), or SKIP exact repeats.
 *   search(query, scope)    Hybrid retrieval (semantic + keyword + entity) of the
 *                           most relevant memories for a new turn.
 *   buildContext(...)       Render retrieved memories into a compact block ready
 *                           to inject into a model's context window.
 */

import { cosine, embed, tokenize } from "./embedding.js";
import { extractMemories } from "./extractor.js";
import { VectorStore } from "./store.js";
import type {
  AddOutcome,
  MemoryHit,
  MemoryRecord,
  MemoryScope,
  Message,
} from "./types.js";

export interface MemoryLayerOptions {
  /** Above this cosine similarity a candidate is treated as the same memory. */
  consolidateThreshold: number;
  /** At/above this similarity an UPDATE is a no-op SKIP (essentially identical). */
  duplicateThreshold: number;
  /** Default number of memories returned by search. */
  topK: number;
  /** Blend weights for the hybrid score (need not sum to 1; normalized below). */
  weights: { semantic: number; keyword: number; entity: number };
}

const DEFAULTS: MemoryLayerOptions = {
  consolidateThreshold: 0.82,
  duplicateThreshold: 0.985,
  topK: 5,
  weights: { semantic: 0.6, keyword: 0.25, entity: 0.15 },
};

export class MemoryLayer {
  private store = new VectorStore();
  private opts: MemoryLayerOptions;
  private seq = 0;

  constructor(options: Partial<MemoryLayerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...options, weights: { ...DEFAULTS.weights, ...options.weights } };
  }

  /** Total number of stored memories (across all scopes). */
  count(): number {
    return this.store.size();
  }

  /** List memories visible under a scope, newest first. */
  list(scope: MemoryScope): MemoryRecord[] {
    return this.store.list(scope);
  }

  /**
   * Ingest conversation turns. Only `user` turns are mined for durable facts.
   * Returns one outcome per extracted candidate describing what was persisted.
   */
  add(messages: Message[], scope: MemoryScope): AddOutcome[] {
    const outcomes: AddOutcome[] = [];
    for (const msg of messages) {
      if (msg.role !== "user") continue;
      for (const cand of extractMemories(msg.content)) {
        outcomes.push(this.consolidate(cand.text, cand.kind, cand.entities, scope));
      }
    }
    return outcomes;
  }

  /** Add or consolidate a single explicit memory (bypasses extraction). */
  remember(
    text: string,
    kind: MemoryRecord["kind"],
    scope: MemoryScope,
    entities: string[] = tokenize(text),
  ): AddOutcome {
    return this.consolidate(text, kind, entities, scope);
  }

  private consolidate(
    text: string,
    kind: MemoryRecord["kind"],
    entities: string[],
    scope: MemoryScope,
  ): AddOutcome {
    const embedding = embed(text);
    // Compare only against memories in the *same* scope.
    const [best] = this.store.query(embedding, scope, 1);
    const now = Date.now();

    if (best && best.semantic >= this.opts.duplicateThreshold) {
      // Essentially identical: just reinforce, don't grow the store.
      const rec = best.record;
      rec.reinforced += 1;
      rec.updatedAt = now;
      this.store.update(rec);
      return { action: "skipped", record: rec, similarity: best.semantic };
    }

    if (best && best.semantic >= this.opts.consolidateThreshold) {
      // Same topic, fresher phrasing: replace text + embedding, keep identity.
      const rec = best.record;
      rec.text = text;
      rec.kind = kind;
      rec.entities = mergeEntities(rec.entities, entities);
      rec.embedding = embedding;
      rec.reinforced += 1;
      rec.updatedAt = now;
      this.store.update(rec);
      return { action: "updated", record: rec, similarity: best.semantic };
    }

    const record: MemoryRecord = {
      id: `mem_${(++this.seq).toString(36)}_${now.toString(36)}`,
      text,
      kind,
      scope,
      entities,
      embedding,
      createdAt: now,
      updatedAt: now,
      reinforced: 0,
    };
    this.store.insert(record);
    return { action: "added", record };
  }

  /**
   * Retrieve the memories most relevant to `query` under `scope`, blending
   * semantic similarity with keyword overlap and entity overlap.
   */
  search(query: string, scope: MemoryScope, topK = this.opts.topK): MemoryHit[] {
    const qEmbedding = embed(query);
    const qTokens = new Set(tokenize(query));
    // Pull a generous candidate pool semantically, then re-rank with the blend.
    const pool = this.store.query(qEmbedding, scope, Math.max(topK * 4, 20));

    const { semantic: ws, keyword: wk, entity: we } = this.opts.weights;
    const wSum = ws + wk + we || 1;

    const hits: MemoryHit[] = pool.map(({ record, semantic }) => {
      const keyword = jaccard(qTokens, new Set(tokenize(record.text)));
      const entity = jaccard(qTokens, new Set(record.entities));
      // Map cosine from [-1,1] to [0,1] so the blend stays in range.
      const sem01 = (semantic + 1) / 2;
      const score = (ws * sem01 + wk * keyword + we * entity) / wSum;
      return { record, score, semantic, keyword, entity };
    });

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, topK);
  }

  /**
   * Build a compact memory block to prepend to a model prompt. Only the most
   * relevant facts are surfaced, which is the whole point of context engineering:
   * keep token usage low while raising retrieval precision.
   */
  buildContext(query: string, scope: MemoryScope, topK = this.opts.topK): string {
    const hits = this.search(query, scope, topK);
    if (hits.length === 0) return "";
    const lines = hits.map((h) => `- (${h.record.kind}) ${h.record.text}`);
    return ["### Relevant memory", ...lines].join("\n");
  }

  /** Forget a specific memory by id. */
  forget(id: string): boolean {
    return this.store.delete(id);
  }
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function mergeEntities(a: string[], b: string[]): string[] {
  return [...new Set([...a, ...b])];
}

export { cosine };
