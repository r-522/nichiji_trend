/**
 * AID discovery / resolution.
 *
 * Discovery algorithm (AID v1):
 *   1. If a desired `proto` is given, first query `_agent._<proto>.<domain>`.
 *   2. Fall back to the base record `_agent.<domain>`.
 *   3. Parse + validate the TXT value.
 *
 * The actual DNS lookup is injected via a `LookupTxt` function so the resolver
 * works against real DNS, an in-memory zone, or a JSON zone file — and stays
 * fully testable offline.
 */
import { promises as dnsPromises } from "node:dns";
import {
  type AidRecord,
  parseRecord,
  recordName,
  type ValidationIssue,
} from "./record.ts";

/**
 * Resolve TXT strings for a fully-qualified owner name.
 * Returns the list of TXT records (each already joined into one string),
 * or an empty array when the name has no TXT records (NODATA / NXDOMAIN).
 */
export type LookupTxt = (name: string) => Promise<string[]>;

export interface ResolveOptions {
  /** Desired protocol token; enables the `_agent._<proto>` first-hop query. */
  proto?: string;
  /** Custom TXT lookup (defaults to system DNS). */
  lookup?: LookupTxt;
}

export interface ResolveResult {
  /** The owner name that produced the record, or null when nothing was found. */
  name: string | null;
  /** Whether resolution used the proto-specific record or the base record. */
  source: "proto" | "base" | null;
  record: AidRecord | null;
  issues: ValidationIssue[];
  ok: boolean;
}

/** Default lookup backed by the OS resolver (node:dns). */
export const systemLookup: LookupTxt = async (name) => {
  try {
    const chunks = await dnsPromises.resolveTxt(name);
    // node returns string[][]: each TXT record may be split into 255-octet chunks.
    return chunks.map((parts) => parts.join(""));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "ENODATA") return [];
    throw err;
  }
};

/**
 * Build a lookup function from a static zone map: { ownerName: [txt, ...] }.
 * Owner names are matched with or without a trailing dot.
 */
export function zoneLookup(zone: Record<string, string[]>): LookupTxt {
  const normalized = new Map<string, string[]>();
  for (const [k, v] of Object.entries(zone)) {
    normalized.set(k.replace(/\.$/, ""), v);
  }
  return async (name) => normalized.get(name.replace(/\.$/, "")) ?? [];
}

/** Pick the first TXT value at `name` that looks like an AID record (starts with v=). */
async function firstAidTxt(
  name: string,
  lookup: LookupTxt,
): Promise<string | null> {
  const txts = await lookup(name);
  const aid = txts.find((t) => /^\s*v\s*=\s*aid/i.test(t));
  return aid ?? txts[0] ?? null;
}

/**
 * Discover an agent for `domain`. Implements the proto-first / base-fallback
 * algorithm and returns the parsed, validated record.
 */
export async function resolveAgent(
  domain: string,
  opts: ResolveOptions = {},
): Promise<ResolveResult> {
  const lookup = opts.lookup ?? systemLookup;

  if (opts.proto) {
    const protoName = recordName(domain, opts.proto);
    const txt = await firstAidTxt(protoName, lookup);
    if (txt) return finish(protoName, "proto", txt);
  }

  const baseName = recordName(domain);
  const txt = await firstAidTxt(baseName, lookup);
  if (txt) return finish(baseName, "base", txt);

  return {
    name: null,
    source: null,
    record: null,
    issues: [
      {
        level: "error",
        message: `no AID record found for "${domain}"${opts.proto ? ` (proto=${opts.proto})` : ""}`,
      },
    ],
    ok: false,
  };
}

function finish(name: string, source: "proto" | "base", txt: string): ResolveResult {
  const parsed = parseRecord(txt);
  return { name, source, record: parsed.record, issues: parsed.issues, ok: parsed.ok };
}
