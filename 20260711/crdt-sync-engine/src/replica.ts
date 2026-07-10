/**
 * A replica: one local copy of the shared document plus everything needed to
 * gossip with peers.
 *
 * Responsibilities:
 *   1. **Local mutation** — turn API calls into ops with contiguous dots and
 *      fresh HLC timestamps, then deliver them locally.
 *   2. **Causal delivery** — accept ops from peers, discard duplicates, buffer
 *      ops that arrive ahead of their causal predecessors, and deliver each op
 *      exactly once in an order consistent with causality.
 *   3. **Anti-entropy** — expose its version vector so a peer can compute the
 *      minimal set of ops this replica is still missing (`deltaSince`).
 *
 * Exactly-once causal delivery is what lets the CRDT reducers stay simple: the
 * non-idempotent PN-counter is safe because no op is ever applied twice, and the
 * OR-Set never sees a remove before the adds it references.
 */
import { Hlc, type PhysicalClock } from "./hlc.js";
import type { Op } from "./ops.js";
import { DocState } from "./state.js";
import {
  dotKey,
  vvGet,
  vvClone,
  type Dot,
  type Json,
  type ReplicaId,
  type VersionVector,
} from "./types.js";

export class Replica {
  readonly id: ReplicaId;
  private readonly hlc: Hlc;
  private readonly doc = new DocState();

  /** Every op this replica has delivered, in delivery order. */
  private readonly log: Op[] = [];
  /** Causal frontier: vv[node] = highest contiguous seq delivered from node. */
  private readonly vv: VersionVector = {};
  /** Ops received but not yet deliverable, keyed by their dot string. */
  private readonly pending = new Map<string, Op>();

  constructor(id: ReplicaId, clock?: PhysicalClock) {
    this.id = id;
    this.hlc = new Hlc(id, clock);
  }

  /** Read-only view of the materialized document. */
  get state(): DocState {
    return this.doc;
  }

  /** Copy of this replica's version vector (safe to hand to a peer). */
  versionVector(): VersionVector {
    return vvClone(this.vv);
  }

  /** Number of ops delivered so far (log size). */
  get opCount(): number {
    return this.log.length;
  }

  // ---- Local mutations --------------------------------------------------

  set(key: string, value: Json): void {
    this.emit((dot, hlc) => ({ type: "lww-set", dot, hlc, key, value }));
  }

  delete(key: string): void {
    this.emit((dot, hlc) => ({ type: "lww-delete", dot, hlc, key }));
  }

  add(element: string): void {
    this.emit((dot, hlc) => ({ type: "orset-add", dot, hlc, element }));
  }

  /** Observed-Remove: only tags visible *now* are removed, so a concurrent
   *  add elsewhere survives (add-wins). */
  remove(element: string): void {
    const tags = this.doc.orTagsOf(element);
    if (tags.length === 0) return; // nothing observed to remove
    this.emit((dot, hlc) => ({ type: "orset-remove", dot, hlc, element, tags }));
  }

  increment(name: string, by = 1): void {
    this.emit((dot, hlc) => ({ type: "counter-add", dot, hlc, name, delta: by }));
  }

  decrement(name: string, by = 1): void {
    this.increment(name, -by);
  }

  /** Build the next local op with a contiguous dot + fresh HLC, then deliver it. */
  private emit(build: (dot: Dot, hlc: ReturnType<Hlc["now"]>) => Op): void {
    const seq = vvGet(this.vv, this.id) + 1;
    const dot: Dot = { node: this.id, seq };
    const op = build(dot, this.hlc.now());
    this.deliver(op);
  }

  // ---- Anti-entropy (gossip) -------------------------------------------

  /**
   * Compute the ops a peer is missing given the version vector it advertises.
   * Because our log holds a contiguous 1..vv[node] run per node, the result is a
   * per-node contiguous suffix that the peer can deliver in causal order.
   */
  deltaSince(peerVv: VersionVector): Op[] {
    return this.log.filter((op) => op.dot.seq > vvGet(peerVv, op.dot.node));
  }

  /**
   * Receive ops from a peer. Duplicates (already delivered) are dropped; ops
   * that arrive before their causal predecessor are buffered until the gap
   * fills. Returns the number of ops newly delivered.
   */
  receive(ops: Iterable<Op>): number {
    let buffered = false;
    for (const op of ops) {
      const key = dotKey(op.dot);
      if (op.dot.seq <= vvGet(this.vv, op.dot.node)) continue; // already delivered
      if (this.pending.has(key)) continue; // already buffered
      this.pending.set(key, op);
      buffered = true;
    }
    return buffered ? this.drain() : 0;
  }

  /** Deliver every pending op that has become causally ready, repeatedly. */
  private drain(): number {
    let delivered = 0;
    let progress = true;
    while (progress) {
      progress = false;
      for (const [key, op] of this.pending) {
        const expected = vvGet(this.vv, op.dot.node) + 1;
        if (op.dot.seq === expected) {
          this.pending.delete(key);
          this.hlc.receive(op.hlc); // keep our clock ahead of what we've seen
          this.deliver(op);
          delivered += 1;
          progress = true;
        } else if (op.dot.seq <= vvGet(this.vv, op.dot.node)) {
          this.pending.delete(key); // became a duplicate while draining
        }
      }
    }
    return delivered;
  }

  /** Commit an op locally: advance the frontier, append to the log, fold it in. */
  private deliver(op: Op): void {
    this.vv[op.dot.node] = op.dot.seq;
    this.log.push(op);
    this.doc.apply(op);
  }
}
