/**
 * The materialized document state — a deterministic fold over delivered ops.
 *
 * `DocState` bundles three canonical CRDTs that share one op stream:
 *
 *   - **LWW-Map**   : a map of key -> value where the highest HLC timestamp wins.
 *   - **OR-Set**    : an add-wins set of strings (Observed-Remove semantics).
 *   - **PN-Counter**: named integer counters supporting increment and decrement.
 *
 * Each op's effect is commutative and, because the delivery layer guarantees
 * exactly-once causal delivery (see replica.ts), the fold is order-independent:
 * two replicas that have delivered the same set of ops always show identical
 * state. `apply` therefore never needs to know *when* or *from where* an op came.
 */
import { compareHlc } from "./hlc.js";
import type { Op } from "./ops.js";
import { dotKey, type HlcTimestamp, type Json } from "./types.js";

interface LwwRegister {
  /** Present only when `deleted` is false. */
  value: Json | undefined;
  hlc: HlcTimestamp;
  deleted: boolean;
}

export class DocState {
  /** key -> Last-Write-Wins register (tombstones retained for correctness). */
  private readonly lww = new Map<string, LwwRegister>();
  /** element -> set of add-tags (dot strings) that have been observed. */
  private readonly orAdds = new Map<string, Set<string>>();
  /** add-tags that have been removed. An element is present iff it has an
   *  add-tag that is not in this set (add-wins on concurrent add/remove). */
  private readonly orRemoved = new Set<string>();
  /** counter name -> current integer value. */
  private readonly counters = new Map<string, number>();

  /** Fold a single delivered op into the state. Must be called exactly once
   *  per op (the replica's delivery layer enforces this). */
  apply(op: Op): void {
    switch (op.type) {
      case "lww-set":
        this.applyLww(op.key, { value: op.value, hlc: op.hlc, deleted: false });
        break;
      case "lww-delete":
        this.applyLww(op.key, { value: undefined, hlc: op.hlc, deleted: true });
        break;
      case "orset-add": {
        const tags = this.orAdds.get(op.element) ?? new Set<string>();
        tags.add(dotKey(op.dot));
        this.orAdds.set(op.element, tags);
        break;
      }
      case "orset-remove":
        for (const tag of op.tags) this.orRemoved.add(tag);
        break;
      case "counter-add":
        this.counters.set(op.name, (this.counters.get(op.name) ?? 0) + op.delta);
        break;
    }
  }

  private applyLww(key: string, next: LwwRegister): void {
    const cur = this.lww.get(key);
    // Higher HLC wins; the HLC total order guarantees a deterministic winner.
    if (!cur || compareHlc(next.hlc, cur.hlc) > 0) this.lww.set(key, next);
  }

  // ---- LWW-Map read API -------------------------------------------------

  lwwGet(key: string): Json | undefined {
    const reg = this.lww.get(key);
    return reg && !reg.deleted ? reg.value : undefined;
  }

  lwwHas(key: string): boolean {
    const reg = this.lww.get(key);
    return !!reg && !reg.deleted;
  }

  lwwEntries(): Array<[string, Json]> {
    const out: Array<[string, Json]> = [];
    for (const [key, reg] of this.lww) {
      if (!reg.deleted) out.push([key, reg.value as Json]);
    }
    return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }

  /** The live add-tags backing an element, for building a correct remove op. */
  orTagsOf(element: string): string[] {
    const tags = this.orAdds.get(element);
    if (!tags) return [];
    return [...tags].filter((t) => !this.orRemoved.has(t));
  }

  // ---- OR-Set read API --------------------------------------------------

  orHas(element: string): boolean {
    return this.orTagsOf(element).length > 0;
  }

  orValues(): string[] {
    const out: string[] = [];
    for (const element of this.orAdds.keys()) {
      if (this.orHas(element)) out.push(element);
    }
    return out.sort();
  }

  // ---- PN-Counter read API ---------------------------------------------

  counter(name: string): number {
    return this.counters.get(name) ?? 0;
  }

  /** Stable, order-independent fingerprint used by tests to assert convergence. */
  fingerprint(): string {
    const lww = this.lwwEntries().map(([k, v]) => `${k}=${JSON.stringify(v)}`);
    const set = this.orValues();
    const cnt = [...this.counters.entries()]
      .filter(([, v]) => v !== 0)
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([k, v]) => `${k}:${v}`);
    return JSON.stringify({ lww, set, cnt });
  }
}
