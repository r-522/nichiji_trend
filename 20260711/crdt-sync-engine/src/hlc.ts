/**
 * Hybrid Logical Clock (Kulkarni et al., 2014).
 *
 * An HLC produces timestamps that:
 *   1. track physical wall-clock time to within the network's clock skew, and
 *   2. are strictly monotonic per replica and consistent with causality
 *      (if event A happens-before B then hlc(A) < hlc(B)).
 *
 * Each timestamp is (physical, logical, node). Comparison is lexicographic on
 * (physical, logical, node), giving a deterministic *total* order across all
 * replicas — exactly what a Last-Write-Wins register needs to pick a winner
 * that every replica agrees on.
 */
import type { HlcTimestamp, ReplicaId } from "./types.js";

export type PhysicalClock = () => number;

export class Hlc {
  private lastPhysical = 0;
  private logical = 0;

  constructor(
    private readonly node: ReplicaId,
    private readonly physicalClock: PhysicalClock = () => Date.now(),
  ) {}

  /**
   * Produce a timestamp for a new local event.
   *
   * If the wall clock has advanced past our last timestamp we adopt it and
   * reset the logical counter; otherwise we keep the (possibly future) physical
   * value and bump the logical counter so the timestamp still moves forward.
   */
  now(): HlcTimestamp {
    const wall = this.physicalClock();
    if (wall > this.lastPhysical) {
      this.lastPhysical = wall;
      this.logical = 0;
    } else {
      this.logical += 1;
    }
    return { physical: this.lastPhysical, logical: this.logical, node: this.node };
  }

  /**
   * Update the clock on receiving a remote timestamp and return a fresh local
   * timestamp that dominates both our previous state and the remote one. This
   * is what keeps causality intact when replicas exchange data.
   */
  receive(remote: HlcTimestamp): HlcTimestamp {
    const wall = this.physicalClock();
    const physical = Math.max(this.lastPhysical, remote.physical, wall);

    if (physical === this.lastPhysical && physical === remote.physical) {
      this.logical = Math.max(this.logical, remote.logical) + 1;
    } else if (physical === this.lastPhysical) {
      this.logical += 1;
    } else if (physical === remote.physical) {
      this.logical = remote.logical + 1;
    } else {
      this.logical = 0;
    }

    this.lastPhysical = physical;
    return { physical, logical: this.logical, node: this.node };
  }
}

/** Total order over HLC timestamps: negative if a < b, 0 if equal, positive if a > b. */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.physical !== b.physical) return a.physical - b.physical;
  if (a.logical !== b.logical) return a.logical - b.logical;
  if (a.node < b.node) return -1;
  if (a.node > b.node) return 1;
  return 0;
}

export function hlcToString(t: HlcTimestamp): string {
  return `${t.physical}:${t.logical}:${t.node}`;
}
