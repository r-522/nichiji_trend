/**
 * crdt-sync-engine — a dependency-free, local-first CRDT sync engine.
 *
 * Public entry point. See README.md for the architecture and the `examples/`
 * directory for a runnable offline-first collaborative todo demo.
 */
export { Replica } from "./replica.js";
export { DocState } from "./state.js";
export { Network, syncPair, syncOneWay } from "./transport.js";
export { Hlc, compareHlc, hlcToString } from "./hlc.js";
export { describeOp, type Op } from "./ops.js";
export {
  dotKey,
  vvGet,
  vvClone,
  type Dot,
  type Json,
  type HlcTimestamp,
  type ReplicaId,
  type VersionVector,
} from "./types.js";
