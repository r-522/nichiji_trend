/**
 * MemoryEngine — the public facade.
 *
 * A logical clock (a monotonically increasing tick incremented on every
 * mutating operation) is used instead of wall-clock time so that behaviour is
 * fully deterministic and reproducible in tests and demos.
 */

import { BM25Index } from './bm25.js';
import {
  consolidate,
  DEFAULT_CONSOLIDATION,
  type ConsolidationConfig,
} from './consolidation.js';
import { embed } from './embedding.js';
import { hybridRank, selectWithinBudget } from './retriever.js';
import { estimateTokens } from './tokenize.js';
import type {
  ConsolidationReport,
  MemoryItem,
  MemoryTier,
  RecallOptions,
  RecallResult,
  RememberOptions,
} from './types.js';

export interface EngineOptions {
  consolidation?: Partial<ConsolidationConfig>;
  /** Run a consolidation cycle automatically every N `remember` calls. 0 = off. */
  autoConsolidateEvery?: number;
}

export class MemoryEngine {
  private items = new Map<string, MemoryItem>();
  private bm25 = new BM25Index();
  private clock = 0;
  private idSeq = 0;
  private cycle = 0;
  private writesSinceConsolidation = 0;

  private readonly cfg: ConsolidationConfig;
  private readonly autoEvery: number;

  constructor(opts: EngineOptions = {}) {
    this.cfg = { ...DEFAULT_CONSOLIDATION, ...opts.consolidation };
    this.autoEvery = opts.autoConsolidateEvery ?? 0;
  }

  /** Current logical clock value. */
  get now(): number {
    return this.clock;
  }

  get consolidationCycles(): number {
    return this.cycle;
  }

  /** Store a new memory and return it. */
  remember(text: string, opts: RememberOptions = {}): MemoryItem {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('remember(): text must be non-empty');

    const tick = ++this.clock;
    const id = opts.id ?? `m${(++this.idSeq).toString(36)}`;
    if (this.items.has(id)) {
      throw new Error(`remember(): duplicate id "${id}"`);
    }

    const item: MemoryItem = {
      id,
      text: trimmed,
      tier: opts.tier ?? 'working',
      importance: clamp01(opts.importance ?? 0.5),
      accessCount: 0,
      createdAt: tick,
      lastAccessedAt: tick,
      tokens: estimateTokens(trimmed),
      embedding: embed(trimmed),
      metadata: opts.metadata ?? {},
    };
    this.items.set(id, item);
    this.bm25.add(id, trimmed);

    if (this.autoEvery > 0 && ++this.writesSinceConsolidation >= this.autoEvery) {
      this.consolidate();
    }
    return item;
  }

  /** Hybrid recall, budgeted to fit a context window. */
  recall(query: string, opts: RecallOptions = {}): RecallResult {
    const k = opts.k ?? 8;
    const tokenBudget = opts.tokenBudget ?? 512;
    const tierSet = opts.tiers ? new Set<string>(opts.tiers) : null;

    const ranked = hybridRank(query, this.items, this.bm25, tierSet);
    const { selected, dropped, usedTokens } = selectWithinBudget(ranked, { k, tokenBudget });

    // Retrieval reinforces the selected memories (recency + salience feedback).
    const tick = ++this.clock;
    for (const s of selected) {
      s.item.accessCount++;
      s.item.lastAccessedAt = tick;
      s.item.importance = clamp01(s.item.importance + 0.05);
    }

    return {
      query,
      selected,
      dropped,
      context: assembleContext(selected.map((s) => s.item)),
      usedTokens,
      tokenBudget,
    };
  }

  /** Run one consolidation ("dreaming") cycle. */
  consolidate(): ConsolidationReport {
    this.writesSinceConsolidation = 0;
    const tick = ++this.clock;
    const report = consolidate(this.items, tick, ++this.cycle, this.cfg, (id) =>
      this.bm25.remove(id),
    );
    return report;
  }

  get(id: string): MemoryItem | undefined {
    return this.items.get(id);
  }

  get size(): number {
    return this.items.size;
  }

  /** Count of items per tier. */
  stats(): Record<MemoryTier, number> {
    const s: Record<MemoryTier, number> = { working: 0, episodic: 0, semantic: 0 };
    for (const it of this.items.values()) s[it.tier]++;
    return s;
  }

  /** All items, newest first. */
  all(): MemoryItem[] {
    return [...this.items.values()].sort((a, b) => b.createdAt - a.createdAt);
  }
}

function assembleContext(items: MemoryItem[]): string {
  if (items.length === 0) return '';
  return items
    .map((it) => `- [${it.tier}] ${it.text}`)
    .join('\n');
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}
