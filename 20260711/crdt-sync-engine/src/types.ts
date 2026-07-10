/**
 * Shared types for the CRDT sync engine.
 *
 * This engine is an **operation-based CRDT** (CmRDT) delivered over a simulated
 * **causal broadcast**. Two primitives make that work:
 *
 *  - A **Hybrid Logical Clock (HLC)** stamps every operation with a globally
 *    comparable timestamp that tracks wall-clock time but never moves backwards,
 *    even when replica clocks are skewed. The Last-Write-Wins register uses it to
 *    pick a winner every replica agrees on. (see hlc.ts)
 *
 *  - A **Version Vector (VV)** maps each replica id to the highest *contiguous*
 *    operation sequence number this replica has delivered from it. It is both the
 *    causal frontier (used to detect gaps and deliver operations in order) and the
 *    summary a peer uses to compute a minimal delta during anti-entropy.
 */

/** Stable identifier for a replica (a device, browser tab, or server process). */
export type ReplicaId = string;

/**
 * A version vector: replica id -> highest *contiguous* sequence number delivered
 * from that replica. Absent entries are treated as 0.
 */
export type VersionVector = Record<ReplicaId, number>;

/**
 * A "dot" uniquely identifies a single operation: the replica that produced it
 * and that replica's per-replica sequence number (1, 2, 3, ... with no gaps).
 */
export interface Dot {
  readonly node: ReplicaId;
  readonly seq: number;
}

/** JSON-serializable value that a LWW register may hold. */
export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

/** Serialized HLC timestamp (see hlc.ts). */
export interface HlcTimestamp {
  /** Physical time component, milliseconds since the Unix epoch. */
  readonly physical: number;
  /** Logical counter that breaks ties within one physical millisecond. */
  readonly logical: number;
  /** Origin replica, the final tie-breaker for a total order. */
  readonly node: ReplicaId;
}

/** Canonical string form of a dot, used as an OR-Set unique tag. */
export function dotKey(dot: Dot): string {
  return `${dot.node}#${dot.seq}`;
}

/** Returns `vv[node]`, treating a missing entry as 0. */
export function vvGet(vv: VersionVector, node: ReplicaId): number {
  return vv[node] ?? 0;
}

/** Deep copy of a version vector. */
export function vvClone(vv: VersionVector): VersionVector {
  return { ...vv };
}
