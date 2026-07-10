/**
 * Operations exchanged by replicas.
 *
 * Every mutation to the replicated document is expressed as one immutable,
 * self-describing `Op` carrying its own dot (identity) and HLC timestamp
 * (ordering). Ops are the *only* thing that travels over the wire; a replica's
 * visible state is a pure fold over the ops it has delivered.
 */
import type { Dot, HlcTimestamp, Json } from "./types.js";

interface BaseOp {
  readonly dot: Dot;
  readonly hlc: HlcTimestamp;
}

/** Set a key in the Last-Write-Wins map. */
export interface LwwSetOp extends BaseOp {
  readonly type: "lww-set";
  readonly key: string;
  readonly value: Json;
}

/** Delete a key from the Last-Write-Wins map (leaves a timestamped tombstone). */
export interface LwwDeleteOp extends BaseOp {
  readonly type: "lww-delete";
  readonly key: string;
}

/**
 * Add an element to the Observed-Remove set. The op's own dot is the unique
 * tag, so re-adding the same element is always distinguishable from a prior add.
 */
export interface OrSetAddOp extends BaseOp {
  readonly type: "orset-add";
  readonly element: string;
}

/**
 * Remove an element from the Observed-Remove set. Carries the set of add-tags
 * that were *observed at the source* — add-wins semantics mean a concurrent add
 * (whose tag is not in this list) survives the removal.
 */
export interface OrSetRemoveOp extends BaseOp {
  readonly type: "orset-remove";
  readonly element: string;
  readonly tags: readonly string[];
}

/** Add a (possibly negative) delta to a named PN-counter. */
export interface CounterAddOp extends BaseOp {
  readonly type: "counter-add";
  readonly name: string;
  readonly delta: number;
}

export type Op =
  | LwwSetOp
  | LwwDeleteOp
  | OrSetAddOp
  | OrSetRemoveOp
  | CounterAddOp;

/** Human-readable one-line rendering of an op, for logs and demos. */
export function describeOp(op: Op): string {
  const at = `@${op.hlc.physical}.${op.hlc.logical}`;
  switch (op.type) {
    case "lww-set":
      return `set ${op.key} = ${JSON.stringify(op.value)} ${at}`;
    case "lww-delete":
      return `del ${op.key} ${at}`;
    case "orset-add":
      return `add "${op.element}" ${at}`;
    case "orset-remove":
      return `remove "${op.element}" (${op.tags.length} tags) ${at}`;
    case "counter-add":
      return `counter ${op.name} ${op.delta >= 0 ? "+" : ""}${op.delta} ${at}`;
  }
}
