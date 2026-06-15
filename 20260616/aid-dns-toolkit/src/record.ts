/**
 * AID (Agent Identity & Discovery) v1 TXT record model.
 *
 * An AID record is a single DNS TXT record published at `_agent.<domain>`
 * (or the protocol-specific `_agent._<proto>.<domain>`) whose value is a
 * semicolon-delimited list of `key=value` pairs, e.g.:
 *
 *   v=aid1;u=https://api.example.com/mcp;p=mcp;a=pat;s=Example MCP Assistant
 *
 * This module parses, validates and serializes those records. It is a
 * faithful, dependency-free re-implementation of the AID v1 core for
 * educational / tooling purposes.
 */

export const AID_VERSION = "aid1";

/** Well-known proto tokens (Appendix A in the spec). Unknown tokens are warned, not rejected. */
export const PROTO_TOKENS = [
  "mcp",
  "a2a",
  "openapi",
  "graphql",
  "grpc",
  "websocket",
  "rest",
  "local",
] as const;

/** Well-known auth tokens (Appendix B in the spec). */
export const AUTH_TOKENS = [
  "none",
  "pat",
  "apikey",
  "basic",
  "bearer",
  "oauth2_device",
  "oauth2_code",
  "mtls",
  "custom",
] as const;

export type ProtoToken = (typeof PROTO_TOKENS)[number] | string;
export type AuthToken = (typeof AUTH_TOKENS)[number] | string;

/**
 * Canonical short keys (v1.x emits the short form) mapped to long aliases.
 * Both forms are accepted on parse; serialization always uses short keys.
 */
const KEY_ALIASES: Record<string, string> = {
  v: "v",
  version: "v",
  u: "u",
  uri: "u",
  p: "p",
  proto: "p",
  a: "a",
  auth: "a",
  s: "s",
  desc: "s",
  d: "d",
  docs: "d",
  e: "e",
  expires: "e",
  k: "k",
  kid: "k",
  key: "k",
  i: "i",
  id: "i",
};

const SHORT_KEYS = ["v", "u", "p", "a", "s", "d", "e", "k", "i"] as const;
type ShortKey = (typeof SHORT_KEYS)[number];

/** Parsed AID record (long-named fields for ergonomics). */
export interface AidRecord {
  version: string; // v   (must be "aid1")
  uri: string; // u   (absolute endpoint URL)
  proto: ProtoToken; // p   (protocol token)
  auth?: AuthToken; // a   (auth scheme token)
  desc?: string; // s   (human readable description)
  docs?: string; // d   (capability / documentation URL)
  expires?: string; // e   (ISO 8601 timestamp)
  kid?: string; // k   (public key id, for PKA signing)
  id?: string; // i   (stable agent identifier)
}

export interface ValidationIssue {
  level: "error" | "warning";
  field?: string;
  message: string;
}

export interface ParseResult {
  /** Parsed record (best-effort; present even when there are errors). */
  record: AidRecord | null;
  issues: ValidationIssue[];
  /** True when there are no `error`-level issues. */
  ok: boolean;
}

/** DNS TXT strings are limited to 255 octets each (RFC 1035). */
export const TXT_STRING_LIMIT = 255;

/**
 * Parse a raw AID TXT value into a record plus a list of validation issues.
 * Parsing is lenient (it always returns the best-effort record) while
 * validation flags spec violations.
 */
export function parseRecord(raw: string): ParseResult {
  const issues: ValidationIssue[] = [];
  const fields: Partial<Record<ShortKey, string>> = {};
  const seen = new Set<string>();

  const trimmed = raw.trim();
  if (trimmed === "") {
    issues.push({ level: "error", message: "empty record" });
    return { record: null, issues, ok: false };
  }

  // Split on ';' — empty segments (e.g. a trailing ';') are ignored.
  for (const segment of trimmed.split(";")) {
    const part = segment.trim();
    if (part === "") continue;

    const eq = part.indexOf("=");
    if (eq === -1) {
      issues.push({
        level: "error",
        message: `segment "${part}" is not a key=value pair`,
      });
      continue;
    }

    const rawKey = part.slice(0, eq).trim().toLowerCase();
    const value = part.slice(eq + 1).trim();
    const key = KEY_ALIASES[rawKey];

    if (!key) {
      issues.push({
        level: "warning",
        field: rawKey,
        message: `unknown key "${rawKey}" (ignored)`,
      });
      continue;
    }
    if (seen.has(key)) {
      issues.push({
        level: "error",
        field: key,
        message: `duplicate key "${key}"`,
      });
      continue;
    }
    seen.add(key);
    if (value === "") {
      issues.push({ level: "error", field: key, message: `empty value for "${key}"` });
      continue;
    }
    fields[key as ShortKey] = value;
  }

  const record: AidRecord = {
    version: fields.v ?? "",
    uri: fields.u ?? "",
    proto: fields.p ?? "",
    auth: fields.a,
    desc: fields.s,
    docs: fields.d,
    expires: fields.e,
    kid: fields.k,
    id: fields.i,
  };

  validateInto(record, raw, issues);
  const ok = !issues.some((i) => i.level === "error");
  return { record, issues, ok };
}

/** Run validation rules, pushing issues into `issues`. */
function validateInto(record: AidRecord, raw: string, issues: ValidationIssue[]): void {
  // version
  if (!record.version) {
    issues.push({ level: "error", field: "v", message: "missing required key v (version)" });
  } else if (record.version !== AID_VERSION) {
    issues.push({
      level: "error",
      field: "v",
      message: `unsupported version "${record.version}" (expected "${AID_VERSION}")`,
    });
  }

  // proto
  if (!record.proto) {
    issues.push({ level: "error", field: "p", message: "missing required key p (proto)" });
  } else if (!(PROTO_TOKENS as readonly string[]).includes(record.proto)) {
    issues.push({
      level: "warning",
      field: "p",
      message: `non-registered proto token "${record.proto}"`,
    });
  }

  // uri
  if (!record.uri) {
    issues.push({ level: "error", field: "u", message: "missing required key u (uri)" });
  } else {
    const url = safeUrl(record.uri);
    if (!url) {
      issues.push({ level: "error", field: "u", message: `invalid absolute URL "${record.uri}"` });
    } else {
      const isLocal = record.proto === "local";
      if (!isLocal && url.protocol !== "https:") {
        issues.push({
          level: "warning",
          field: "u",
          message: `remote endpoint should use https (got "${url.protocol}")`,
        });
      }
    }
  }

  // auth
  if (record.auth && !(AUTH_TOKENS as readonly string[]).includes(record.auth)) {
    issues.push({
      level: "warning",
      field: "a",
      message: `non-registered auth token "${record.auth}"`,
    });
  }

  // docs URL
  if (record.docs && !safeUrl(record.docs)) {
    issues.push({ level: "warning", field: "d", message: `docs is not a valid URL "${record.docs}"` });
  }

  // expires
  if (record.expires) {
    const t = Date.parse(record.expires);
    if (Number.isNaN(t)) {
      issues.push({ level: "warning", field: "e", message: `expires is not a valid date "${record.expires}"` });
    } else if (t < Date.now()) {
      issues.push({ level: "warning", field: "e", message: `record expired at ${record.expires}` });
    }
  }

  // TXT octet length
  const len = Buffer.byteLength(raw, "utf8");
  if (len > TXT_STRING_LIMIT) {
    issues.push({
      level: "warning",
      message: `record is ${len} octets; a single DNS TXT string is limited to ${TXT_STRING_LIMIT}`,
    });
  }
}

/** Parse to absolute URL, returning null if invalid. */
export function safeUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** Serialize a record back to canonical short-key TXT form. */
export function serializeRecord(record: AidRecord): string {
  const pairs: string[] = [
    `v=${record.version || AID_VERSION}`,
    `u=${record.uri}`,
    `p=${record.proto}`,
  ];
  if (record.auth) pairs.push(`a=${record.auth}`);
  if (record.desc) pairs.push(`s=${record.desc}`);
  if (record.docs) pairs.push(`d=${record.docs}`);
  if (record.expires) pairs.push(`e=${record.expires}`);
  if (record.kid) pairs.push(`k=${record.kid}`);
  if (record.id) pairs.push(`i=${record.id}`);
  return pairs.join(";");
}

/** The fully-qualified TXT owner name for a domain (optionally proto-specific). */
export function recordName(domain: string, proto?: string): string {
  const host = domain.replace(/\.$/, "");
  return proto ? `_agent._${proto}.${host}` : `_agent.${host}`;
}
