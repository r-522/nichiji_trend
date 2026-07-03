import type {
  Diagnostic,
  DiagnosticCode,
  LlmsDocument,
  Severity,
} from "./types.js";
import { parse } from "./parser.js";

/** Matches an H3..H6 heading, which the spec does not permit. */
const DEEP_HEADING_RE = /^\s*#{3,6}\s+/;

interface LintOptions {
  /**
   * When true, links that use a relative URL are reported (LT009). Enabled by
   * default because AI agents resolve absolute URLs far more reliably.
   */
  flagRelativeUrls?: boolean;
}

/**
 * Validate a parsed document against the llms.txt structural rules and return
 * an ordered list of diagnostics (errors first, then by line).
 */
export function lintDocument(
  doc: LlmsDocument,
  options: LintOptions = {},
): Diagnostic[] {
  const { flagRelativeUrls = true } = options;
  const out: Diagnostic[] = [];
  const add = (
    code: DiagnosticCode,
    severity: Severity,
    message: string,
    line: number | null = null,
  ): void => {
    out.push({ code, severity, message, line });
  };

  const hasContent =
    doc.title !== null ||
    doc.summary !== null ||
    doc.info.length > 0 ||
    doc.sections.length > 0;

  if (!hasContent) {
    add("LT011", "error", "Document is empty.");
    return out;
  }

  // --- Title (H1) rules ---------------------------------------------------
  if (doc.title === null) {
    add(
      "LT001",
      "error",
      "Missing H1 title. An llms.txt file must start with a single `# Title`.",
      1,
    );
  } else if (doc.title.trim() === "") {
    add("LT012", "error", "H1 title is present but empty.", 1);
  }

  // Detect stray extra H1 lines directly from the source (parser keeps them
  // as info/notes, so scan the raw text for a reliable count).
  const h1Count = doc.raw
    .split(/\r\n|\r|\n/)
    .filter((l) => /^#\s+\S/.test(l.trim())).length;
  if (h1Count > 1) {
    add(
      "LT003",
      "warning",
      `Found ${h1Count} H1 headings; llms.txt should have exactly one.`,
    );
  }

  // --- Summary ------------------------------------------------------------
  if (doc.summary === null) {
    add(
      "LT002",
      "warning",
      "No `>` summary blockquote. A one-line summary greatly improves how agents index the site.",
    );
  }

  // --- Deep headings ------------------------------------------------------
  doc.raw.split(/\r\n|\r|\n/).forEach((l, idx) => {
    if (DEEP_HEADING_RE.test(l)) {
      add(
        "LT004",
        "warning",
        "Headings deeper than H2 are not part of the llms.txt structure.",
        idx + 1,
      );
    }
  });

  // --- Sections & links ---------------------------------------------------
  const seenUrls = new Map<string, number>();
  let sawOptional = false;

  for (const section of doc.sections) {
    if (section.optional) sawOptional = true;

    if (section.links.length === 0) {
      add(
        "LT005",
        "warning",
        `Section "${section.name}" contains no links.`,
        section.line,
      );
    }

    for (const link of section.links) {
      if (link.title === "" || link.url === "") {
        add("LT006", "error", "Malformed link: empty name or URL.", link.line);
        continue;
      }

      if (link.description === null) {
        add(
          "LT007",
          "info",
          `Link "${link.title}" has no description; a short note helps agents pick the right page.`,
          link.line,
        );
      }

      const abs = isAbsoluteUrl(link.url);
      if (!abs && flagRelativeUrls) {
        add(
          "LT009",
          "warning",
          `Relative URL "${link.url}". Prefer an absolute https:// URL so agents can fetch it without a base.`,
          link.line,
        );
      } else if (abs && link.url.startsWith("http://")) {
        add("LT010", "warning", `Insecure http:// URL "${link.url}".`, link.line);
      }

      const key = link.url.toLowerCase();
      const prev = seenUrls.get(key);
      if (prev !== undefined) {
        add(
          "LT008",
          "warning",
          `Duplicate URL "${link.url}" (first seen on line ${prev}).`,
          link.line,
        );
      } else {
        seenUrls.set(key, link.line);
      }
    }
  }

  if (sawOptional) {
    add(
      "LT014",
      "info",
      'An "Optional" section is present — agents may skip it when the context budget is tight.',
    );
  }

  return sortDiagnostics(out);
}

/** Convenience wrapper: parse then lint raw source. */
export function lint(source: string, options: LintOptions = {}): Diagnostic[] {
  return lintDocument(parse(source), options);
}

/** True when the URL has a scheme (http, https, mailto, …). */
export function isAbsoluteUrl(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//");
}

const SEVERITY_ORDER: Record<Severity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

function sortDiagnostics(diags: Diagnostic[]): Diagnostic[] {
  return [...diags].sort((a, b) => {
    const s = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (s !== 0) return s;
    return (a.line ?? Infinity) - (b.line ?? Infinity);
  });
}

/** Highest severity in a diagnostic list, or `null` when empty. */
export function worstSeverity(diags: Diagnostic[]): Severity | null {
  if (diags.some((d) => d.severity === "error")) return "error";
  if (diags.some((d) => d.severity === "warning")) return "warning";
  if (diags.some((d) => d.severity === "info")) return "info";
  return null;
}
