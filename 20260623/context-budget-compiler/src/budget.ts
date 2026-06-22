/**
 * The Context Budget Compiler.
 *
 * Takes a pile of raw context items and an explicit token budget, then produces
 * a packed, ordered context window plus a full audit trail. This is the
 * executable form of context engineering: pin what must survive, dedupe waste,
 * pack by value density, and place by attention sensitivity.
 */

import type {
  CompileOptions,
  CompiledContext,
  ContextItem,
  ContextKind,
  Decision,
  ItemOutcome,
  BudgetReport,
} from "./types.ts";
import { estimateTokens, normalizeForDedup } from "./tokenizer.ts";
import {
  arrangeForEdges,
  buildCompactionPlaceholder,
  priorityOf,
} from "./strategies.ts";

const ALL_KINDS: ContextKind[] = ["system", "instruction", "tool", "history", "document"];

/** Kinds that are pinned by default unless the item explicitly opts out. */
const DEFAULT_PINNED_KINDS = new Set<ContextKind>(["system", "instruction"]);

interface ResolvedItem {
  item: ContextItem;
  tokens: number;
  pinned: boolean;
}

function resolvePinned(item: ContextItem): boolean {
  return item.pinned ?? DEFAULT_PINNED_KINDS.has(item.kind);
}

function resolve(item: ContextItem): ResolvedItem {
  return {
    item,
    tokens: item.tokens ?? estimateTokens(item.content),
    pinned: resolvePinned(item),
  };
}

/**
 * Compile a set of context items into a budget-constrained context window.
 *
 * @throws if `budget` is not a positive number.
 */
export function compileContext(
  items: ContextItem[],
  options: CompileOptions
): CompiledContext {
  if (!(options.budget > 0)) {
    throw new Error(`budget must be a positive number, got ${options.budget}`);
  }
  const {
    reserveForResponse = 0,
    deduplicate = true,
    mitigateLostInMiddle = true,
    compactionPlaceholder = true,
  } = options;

  const effectiveBudget = Math.max(0, options.budget - reserveForResponse);
  const outcomes: ItemOutcome[] = [];

  // ---- Pass 1: resolve tokens/pinning, drop duplicates ----------------------
  const seen = new Set<string>();
  const pinned: ResolvedItem[] = [];
  const candidates: ResolvedItem[] = [];

  for (const raw of items) {
    const r = resolve(raw);

    if (deduplicate && !r.pinned) {
      const key = normalizeForDedup(raw.content);
      if (key.length > 0 && seen.has(key)) {
        outcomes.push({ item: raw, tokens: r.tokens, decision: "dropped-duplicate" });
        continue;
      }
      if (key.length > 0) seen.add(key);
    }

    if (r.pinned) pinned.push(r);
    else candidates.push(r);
  }

  // ---- Pass 2: pinned items are mandatory -----------------------------------
  let used = 0;
  for (const r of pinned) {
    used += r.tokens;
    outcomes.push({ item: r.item, tokens: r.tokens, decision: "pinned" });
  }

  // ---- Pass 3: knapsack the rest by priority density ------------------------
  // Greedy by value density (priority per token) is the standard, fast
  // approximation for the 0/1 knapsack that context packing reduces to.
  const ranked = [...candidates].sort((a, b) => {
    const da = priorityOf(a.item) / a.tokens;
    const db = priorityOf(b.item) / b.tokens;
    if (db !== da) return db - da;
    return priorityOf(b.item) - priorityOf(a.item);
  });

  const selected: ResolvedItem[] = [];
  const dropped: ContextItem[] = [];
  for (const r of ranked) {
    if (used + r.tokens <= effectiveBudget) {
      used += r.tokens;
      selected.push(r);
      outcomes.push({ item: r.item, tokens: r.tokens, decision: "selected" });
    } else {
      dropped.push(r.item);
      outcomes.push({ item: r.item, tokens: r.tokens, decision: "dropped-budget" });
    }
  }

  // ---- Pass 4: reserve room for the compaction placeholder ------------------
  // The placeholder itself costs tokens. Adding it naively could overflow the
  // budget, so we evict the lowest-value selected items (the tail of the
  // density-sorted `selected` list) until the note fits. The placeholder text
  // is rebuilt after each eviction so its summary stays accurate.
  let placeholder: ContextItem | null = null;
  if (compactionPlaceholder && dropped.length > 0) {
    placeholder = buildCompactionPlaceholder(dropped)!;
    let pTokens = estimateTokens(placeholder.content);
    while (selected.length > 0 && used + pTokens > effectiveBudget) {
      const evicted = selected.pop()!; // lowest priority-density survivor
      used -= evicted.tokens;
      dropped.push(evicted.item);
      flipDecision(outcomes, evicted.item, "dropped-budget");
      placeholder = buildCompactionPlaceholder(dropped)!;
      pTokens = estimateTokens(placeholder.content);
    }
    placeholder.tokens = pTokens;
    used += pTokens;
  }

  // ---- Pass 5: placement ----------------------------------------------------
  // Pinned anchors first (system before instruction before the rest), then the
  // optional compaction note, then budgeted items arranged to fight
  // lost-in-the-middle.
  const pinnedOrdered = [...pinned]
    .map((r) => r.item)
    .sort((a, b) => kindRank(a.kind) - kindRank(b.kind));

  const body = selected.map((r) => r.item);
  const arrangedBody = mitigateLostInMiddle ? arrangeForEdges(body) : body;

  const included: ContextItem[] = [...pinnedOrdered];
  if (placeholder) included.push(placeholder);
  included.push(...arrangedBody);

  // ---- Report ---------------------------------------------------------------
  const report = buildReport(included, used, options.budget, effectiveBudget, outcomes);
  return { included, outcomes, report };
}

/** Stable ordering of pinned anchors at the top of the window. */
function kindRank(kind: ContextKind): number {
  return ALL_KINDS.indexOf(kind);
}

/** Rewrite the recorded decision for an item (used when evicting late). */
function flipDecision(outcomes: ItemOutcome[], item: ContextItem, decision: Decision): void {
  const outcome = outcomes.find((o) => o.item.id === item.id && o.decision === "selected");
  if (outcome) outcome.decision = decision;
}

function buildReport(
  included: ContextItem[],
  used: number,
  budget: number,
  effectiveBudget: number,
  outcomes: ItemOutcome[]
): BudgetReport {
  const byKind = Object.fromEntries(
    ALL_KINDS.map((k) => [k, { count: 0, tokens: 0 }])
  ) as Record<ContextKind, { count: number; tokens: number }>;

  for (const item of included) {
    // The synthetic compaction placeholder is reported under `instruction`.
    const tokens = item.tokens ?? estimateTokens(item.content);
    byKind[item.kind].count += 1;
    byKind[item.kind].tokens += tokens;
  }

  const droppedCount = outcomes.filter(
    (o) => o.decision === "dropped-budget" || o.decision === "dropped-duplicate"
  ).length;

  return {
    budget,
    effectiveBudget,
    usedTokens: used,
    freeTokens: Math.max(0, effectiveBudget - used),
    utilization: effectiveBudget > 0 ? used / effectiveBudget : 0,
    includedCount: included.length,
    droppedCount,
    byKind,
  };
}
