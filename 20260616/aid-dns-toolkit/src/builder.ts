/**
 * Helpers for building AID records and full DNS zone lines from structured input.
 */
import {
  AID_VERSION,
  type AidRecord,
  parseRecord,
  recordName,
  serializeRecord,
  type ValidationIssue,
} from "./record.ts";

export interface BuildInput {
  uri: string;
  proto: string;
  auth?: string;
  desc?: string;
  docs?: string;
  expires?: string;
  kid?: string;
  id?: string;
}

export interface BuildResult {
  record: AidRecord;
  txt: string;
  issues: ValidationIssue[];
  ok: boolean;
}

/**
 * Build (and validate) an AID record from structured input. The result is
 * validated by round-tripping through the parser so callers get the same
 * issue list a resolver would see.
 */
export function buildRecord(input: BuildInput): BuildResult {
  const record: AidRecord = {
    version: AID_VERSION,
    uri: input.uri,
    proto: input.proto,
    auth: input.auth,
    desc: input.desc,
    docs: input.docs,
    expires: input.expires,
    kid: input.kid,
    id: input.id,
  };
  const txt = serializeRecord(record);
  const parsed = parseRecord(txt);
  return { record, txt, issues: parsed.issues, ok: parsed.ok };
}

/**
 * Render a full BIND-style zone line, e.g.:
 *   _agent.example.com. 300 IN TXT "v=aid1;u=...;p=mcp"
 */
export function toZoneLine(
  domain: string,
  txt: string,
  opts: { proto?: string; ttl?: number } = {},
): string {
  const owner = recordName(domain, opts.proto);
  const ttl = opts.ttl ?? 300;
  const escaped = txt.replace(/"/g, '\\"');
  return `${owner}. ${ttl} IN TXT "${escaped}"`;
}
