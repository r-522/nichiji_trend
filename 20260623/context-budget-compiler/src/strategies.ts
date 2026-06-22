/**
 * Context-engineering placement strategies.
 *
 * Once the compiler has decided *which* items survive the budget, it must decide
 * *where* they go. The dominant failure mode of long contexts is
 * "lost-in-the-middle": models reliably attend to the start and end of a window
 * but neglect the middle. We exploit that by placing the highest-priority items
 * at the edges and demoting low-priority filler to the center.
 */

import type { ContextItem } from "./types.ts";

/** Effective priority of an item, with a sane default. */
export function priorityOf(item: ContextItem): number {
  return item.priority ?? 1;
}

/**
 * Reorder a list of selected, non-pinned items so the most important ones sit at
 * the two edges and the least important in the middle.
 *
 * Algorithm: sort by priority descending, then deal items alternately onto the
 * front and back of the output. The top item lands at the very start, the
 * second at the very end, the third just after the start, and so on. The result
 * is a "valley" of importance — high at both rims, low in the trough.
 */
export function arrangeForEdges(items: ContextItem[]): ContextItem[] {
  const sorted = [...items].sort((a, b) => priorityOf(b) - priorityOf(a));
  const head: ContextItem[] = [];
  const tail: ContextItem[] = [];
  sorted.forEach((item, index) => {
    if (index % 2 === 0) head.push(item);
    else tail.push(item);
  });
  // tail was filled front-to-back with descending priority; reverse it so the
  // highest-priority tail item ends up at the very end of the window.
  return [...head, ...tail.reverse()];
}

/**
 * Build a synthetic compaction placeholder summarizing dropped items.
 * Mirrors the real-world "context compaction" pattern where elided history is
 * replaced by a short note so the model knows information was omitted.
 */
export function buildCompactionPlaceholder(dropped: ContextItem[]): ContextItem | null {
  if (dropped.length === 0) return null;
  const byKind = new Map<string, number>();
  for (const item of dropped) {
    byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1);
  }
  const summary = [...byKind.entries()]
    .map(([kind, count]) => `${count} ${kind}`)
    .join(", ");
  return {
    id: "__compaction__",
    kind: "instruction",
    content: `[compacted: ${dropped.length} lower-priority item(s) elided to fit the context budget — ${summary}]`,
    priority: Number.POSITIVE_INFINITY,
    pinned: true,
  };
}
