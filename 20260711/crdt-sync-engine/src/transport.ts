/**
 * In-memory transport for exercising the sync engine without real networking.
 *
 * The engine itself makes no assumptions about the wire: a replica only needs a
 * peer's version vector to produce a delta, and a bag of ops to consume one.
 * These helpers wire replicas together and model a partitionable network so a
 * demo or test can take nodes offline, mutate them independently, then heal the
 * partition and watch them converge.
 */
import type { Replica } from "./replica.js";
import type { ReplicaId } from "./types.js";

/** Push everything `from` has that `to` is missing. Returns ops delivered. */
export function syncOneWay(from: Replica, to: Replica): number {
  return to.receive(from.deltaSince(to.versionVector()));
}

/**
 * Bidirectional anti-entropy between two replicas, repeated until neither has
 * anything new for the other. On a reliable link this leaves them identical.
 */
export function syncPair(a: Replica, b: Replica): number {
  let total = 0;
  let moved = true;
  while (moved) {
    const delivered = syncOneWay(a, b) + syncOneWay(b, a);
    total += delivered;
    moved = delivered > 0;
  }
  return total;
}

/**
 * A partitionable in-memory network. Replicas gossip only with peers they are
 * currently connected to; `partition`/`heal` toggle connectivity so tests and
 * demos can reproduce the classic "edit offline, sync later" scenario.
 */
export class Network {
  private readonly replicas = new Map<ReplicaId, Replica>();
  /** Undirected connectivity: unordered "a|b" pairs that are currently linked. */
  private readonly cut = new Set<string>();

  add(...replicas: Replica[]): this {
    for (const r of replicas) this.replicas.set(r.id, r);
    return this;
  }

  private edge(a: ReplicaId, b: ReplicaId): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  /** Cut the link between two replicas (they can no longer exchange ops). */
  partition(a: ReplicaId, b: ReplicaId): this {
    this.cut.add(this.edge(a, b));
    return this;
  }

  /** Restore a previously cut link. */
  heal(a: ReplicaId, b: ReplicaId): this {
    this.cut.delete(this.edge(a, b));
    return this;
  }

  isConnected(a: ReplicaId, b: ReplicaId): boolean {
    return a !== b && !this.cut.has(this.edge(a, b));
  }

  /**
   * Run anti-entropy across every currently-connected pair until the whole
   * network is quiescent. Returns the total number of ops delivered.
   */
  converge(): number {
    const ids = [...this.replicas.keys()];
    let total = 0;
    let moved = true;
    while (moved) {
      moved = false;
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = ids[i]!;
          const b = ids[j]!;
          if (!this.isConnected(a, b)) continue;
          const delivered = syncPair(this.replicas.get(a)!, this.replicas.get(b)!);
          if (delivered > 0) {
            total += delivered;
            moved = true;
          }
        }
      }
    }
    return total;
  }
}
