/**
 * "Doctor" — lints an AID record for spec compliance AND security smells.
 *
 * The core spec rules are checked by parseRecord(); doctor layers on the
 * security guidance from the AID spec, most importantly: a TXT record is
 * public and MUST NOT contain secrets.
 */
import { parseRecord, safeUrl, type ValidationIssue } from "./record.ts";

export interface DoctorReport {
  issues: ValidationIssue[];
  ok: boolean;
}

/** Heuristics that suggest a value embeds a secret it should not. */
const SECRET_HINTS: RegExp[] = [
  /(?:api[-_]?key|secret|token|password|passwd|bearer)\s*[=:]/i,
  /\bsk-[A-Za-z0-9]{16,}\b/, // OpenAI-style keys
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, // GitHub tokens
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access key id
  /\beyJ[A-Za-z0-9_-]{10,}\./, // JWT-ish
];

export function doctor(raw: string): DoctorReport {
  const parsed = parseRecord(raw);
  const issues: ValidationIssue[] = [...parsed.issues];

  // Secret detection across the whole record value.
  for (const re of SECRET_HINTS) {
    if (re.test(raw)) {
      issues.push({
        level: "error",
        message: "record appears to contain a secret — TXT records are public and MUST NOT carry secrets",
      });
      break;
    }
  }

  const rec = parsed.record;
  if (rec) {
    // DNSSEC reminder: authenticity of an unsigned TXT cannot be trusted.
    if (!rec.kid) {
      issues.push({
        level: "warning",
        field: "k",
        message: "no PKA key id (k=) — rely on DNSSEC for authenticity, or add record signing",
      });
    }

    // Endpoint reachability hints.
    const url = rec.uri ? safeUrl(rec.uri) : null;
    if (url && url.username) {
      issues.push({
        level: "error",
        field: "u",
        message: "endpoint URL embeds credentials (userinfo) — remove them",
      });
    }
    if (url && (url.hostname === "localhost" || url.hostname === "127.0.0.1") && rec.proto !== "local") {
      issues.push({
        level: "warning",
        field: "u",
        message: "endpoint points at localhost but proto is not 'local'",
      });
    }

    // Encourage discoverability metadata.
    if (!rec.desc) {
      issues.push({ level: "warning", field: "s", message: "no description (s=) — add one for human discovery" });
    }
  }

  const ok = !issues.some((i) => i.level === "error");
  return { issues, ok };
}
