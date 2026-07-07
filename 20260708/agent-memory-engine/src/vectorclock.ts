/**
 * vectorclock.ts — causal ordering for distributed memory writes.
 *
 * 2026 memory protocols (MemSync-style) resolve conflicting writes with
 * "last-write-wins ordered by a vector clock". A vector clock tags each
 * write with what its author had already observed, letting the store tell
 * a genuine causal update apart from two concurrent edits that must be
 * reconciled.
 */

export type VectorClock = Record<string, number>;

export type ClockOrder = "equal" | "before" | "after" | "concurrent";

export function emptyClock(): VectorClock {
  return {};
}

export function cloneClock(c: VectorClock): VectorClock {
  return { ...c };
}

/** Return a new clock with `node`'s counter advanced by one. */
export function increment(c: VectorClock, node: string): VectorClock {
  const next = { ...c };
  next[node] = (next[node] ?? 0) + 1;
  return next;
}

/** Element-wise maximum of two clocks (the causal join). */
export function merge(a: VectorClock, b: VectorClock): VectorClock {
  const out: VectorClock = { ...a };
  for (const [node, v] of Object.entries(b)) {
    out[node] = Math.max(out[node] ?? 0, v);
  }
  return out;
}

/**
 * Compare two clocks:
 *  - "equal"      identical knowledge
 *  - "before"     a happened-before b (a ⊑ b, a ≠ b)
 *  - "after"      b happened-before a
 *  - "concurrent" neither dominates → a real conflict
 */
export function compare(a: VectorClock, b: VectorClock): ClockOrder {
  const nodes = new Set([...Object.keys(a), ...Object.keys(b)]);
  let aGreater = false;
  let bGreater = false;
  for (const n of nodes) {
    const av = a[n] ?? 0;
    const bv = b[n] ?? 0;
    if (av > bv) aGreater = true;
    else if (av < bv) bGreater = true;
  }
  if (aGreater && bGreater) return "concurrent";
  if (aGreater) return "after";
  if (bGreater) return "before";
  return "equal";
}
