import type {
  AuditCheck,
  AuditReport,
  AuditStatus,
  Diagnostic,
  LlmsDocument,
} from "./types.js";
import { parse } from "./parser.js";
import { lintDocument, isAbsoluteUrl } from "./linter.js";

/** Injectable fetch, so the auditor stays testable without real network I/O. */
export type FetchLike = (
  url: string,
  init?: { method?: string; signal?: AbortSignal },
) => Promise<{ status: number; text: () => Promise<string> }>;

export interface AuditOptions {
  /** Follow every link with a HEAD request and report unreachable ones. */
  checkLinks?: boolean;
  /** Per-request timeout in milliseconds (default 8000). */
  timeoutMs?: number;
  /** Override the fetch implementation (defaults to global `fetch`). */
  fetchImpl?: FetchLike;
}

/**
 * Audit a site's llms.txt the way Lighthouse's "Agentic Browsing" category
 * inspects it: fetch `${base}/llms.txt`, then run a series of pass/fail/warn/
 * not-applicable checks and compute a fractional score over the applicable ones.
 */
export async function audit(
  baseUrl: string,
  options: AuditOptions = {},
): Promise<AuditReport> {
  const { checkLinks = false, timeoutMs = 8000 } = options;
  const doFetch = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const url = resolveLlmsUrl(baseUrl);

  const checks: AuditCheck[] = [];
  let httpStatus: number | null = null;
  let body = "";

  try {
    const res = await withTimeout(doFetch(url, { method: "GET" }), timeoutMs);
    httpStatus = res.status;
    if (res.status >= 200 && res.status < 300) {
      body = await res.text();
    }
  } catch (err) {
    httpStatus = null;
    checks.push({
      id: "llms-txt-present",
      title: "llms.txt is reachable",
      status: "fail",
      detail: `Network error fetching ${url}: ${(err as Error).message}`,
    });
    return finalize(url, httpStatus, checks, null, []);
  }

  // Check 1: presence.
  if (httpStatus === null || httpStatus < 200 || httpStatus >= 300) {
    checks.push({
      id: "llms-txt-present",
      title: "llms.txt is reachable",
      status: "fail",
      detail: `Expected 2xx at ${url}, got ${httpStatus ?? "no response"}.`,
    });
    return finalize(url, httpStatus, checks, null, []);
  }

  if (body.trim() === "") {
    checks.push({
      id: "llms-txt-present",
      title: "llms.txt is reachable",
      status: "fail",
      detail: `${url} returned an empty body.`,
    });
    return finalize(url, httpStatus, checks, null, []);
  }

  checks.push({
    id: "llms-txt-present",
    title: "llms.txt is reachable",
    status: "pass",
    detail: `Fetched ${body.length} bytes from ${url}.`,
  });

  const doc = parse(body);
  const diagnostics = lintDocument(doc);

  // Check 2: valid structure (no lint errors).
  const errors = diagnostics.filter((d) => d.severity === "error");
  checks.push({
    id: "llms-txt-valid",
    title: "llms.txt has valid structure",
    status: errors.length === 0 ? "pass" : "fail",
    detail:
      errors.length === 0
        ? "No structural errors."
        : `${errors.length} structural error(s): ${errors
            .map((e) => e.code)
            .join(", ")}.`,
  });

  // Check 3: title present.
  checks.push({
    id: "llms-txt-title",
    title: "Has an H1 title",
    status: doc.title && doc.title.trim() ? "pass" : "fail",
    detail: doc.title ? `Title: "${doc.title}".` : "No H1 title found.",
  });

  // Check 4: summary present (warn, not fail — it is recommended, not required).
  checks.push({
    id: "llms-txt-summary",
    title: "Has a summary blockquote",
    status: doc.summary ? "pass" : "warn",
    detail: doc.summary
      ? "Summary blockquote present."
      : "No `>` summary; agents index sites better with one.",
  });

  // Check 5: has at least one linked section.
  const linkCount = doc.sections.reduce((n, s) => n + s.links.length, 0);
  checks.push({
    id: "llms-txt-links",
    title: "Lists linked resources",
    status: linkCount > 0 ? "pass" : "warn",
    detail:
      linkCount > 0
        ? `${linkCount} link(s) across ${doc.sections.length} section(s).`
        : "No links found; agents have nothing to follow.",
  });

  // Check 6 (optional): link reachability.
  if (checkLinks && linkCount > 0) {
    const status = await auditLinkReachability(doc, url, doFetch, timeoutMs);
    checks.push(status);
  } else {
    checks.push({
      id: "llms-txt-links-reachable",
      title: "Linked resources are reachable",
      status: "not-applicable",
      detail: checkLinks
        ? "No links to probe."
        : "Skipped (enable with checkLinks: true).",
    });
  }

  return finalize(url, httpStatus, checks, doc, diagnostics);
}

async function auditLinkReachability(
  doc: LlmsDocument,
  llmsUrl: string,
  doFetch: FetchLike,
  timeoutMs: number,
): Promise<AuditCheck> {
  const links = doc.sections.flatMap((s) => s.links);
  const base = new URL(llmsUrl);
  const broken: string[] = [];

  await Promise.all(
    links.map(async (link) => {
      const target = isAbsoluteUrl(link.url)
        ? link.url
        : new URL(link.url, base).toString();
      try {
        const res = await withTimeout(
          doFetch(target, { method: "HEAD" }),
          timeoutMs,
        );
        if (res.status >= 400) broken.push(`${target} (${res.status})`);
      } catch {
        broken.push(`${target} (unreachable)`);
      }
    }),
  );

  return {
    id: "llms-txt-links-reachable",
    title: "Linked resources are reachable",
    status: broken.length === 0 ? "pass" : "fail",
    detail:
      broken.length === 0
        ? `All ${links.length} link(s) returned < 400.`
        : `${broken.length} broken link(s): ${broken.slice(0, 5).join("; ")}${
            broken.length > 5 ? " …" : ""
          }.`,
  };
}

function finalize(
  url: string,
  httpStatus: number | null,
  checks: AuditCheck[],
  document: LlmsDocument | null,
  diagnostics: Diagnostic[],
): AuditReport {
  return {
    url,
    httpStatus,
    checks,
    score: scoreChecks(checks),
    document,
    diagnostics,
  };
}

/**
 * Score = passed / applicable. `not-applicable` checks are excluded (matching
 * Lighthouse, which never lets an N/A audit drag a category down). `warn`
 * counts as half a pass so recommendations nudge the score without failing it.
 */
export function scoreChecks(checks: AuditCheck[]): number {
  const weights: Record<AuditStatus, number | null> = {
    pass: 1,
    warn: 0.5,
    fail: 0,
    "not-applicable": null,
  };
  let total = 0;
  let earned = 0;
  for (const check of checks) {
    const w = weights[check.status];
    if (w === null) continue;
    total += 1;
    earned += w;
  }
  if (total === 0) return 1;
  return Math.round((earned / total) * 100) / 100;
}

/** Normalize a base URL or a direct llms.txt URL to the file location. */
export function resolveLlmsUrl(input: string): string {
  let raw = input.trim();
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  const u = new URL(raw);
  if (!/\/llms\.txt$/i.test(u.pathname)) {
    u.pathname = u.pathname.replace(/\/+$/, "") + "/llms.txt";
  }
  return u.toString();
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timed out after ${ms}ms`)),
      ms,
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
