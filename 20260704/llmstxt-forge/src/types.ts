/**
 * Core type definitions for llmstxt-forge.
 *
 * The data model mirrors the llms.txt specification (https://llmstxt.org):
 *
 *   # Title                    <- required H1, the only mandatory element
 *   > Summary blockquote       <- optional one-paragraph summary
 *   Free-form markdown...       <- optional detail blocks (no headings)
 *   ## Section                 <- zero or more H2 "file list" sections
 *   - [name](url): description <- link items inside a section
 *   ## Optional                <- special section: links safe to skip for a
 *                                  shorter context window
 */

/** A single link entry inside an H2 section. */
export interface LlmsLink {
  /** Anchor text, i.e. the `name` in `- [name](url)`. */
  title: string;
  /** Target URL. May be relative in the source document. */
  url: string;
  /** Optional trailing `: description` text. `null` when absent. */
  description: string | null;
  /** The verbatim source line the link was parsed from. */
  raw: string;
  /** 1-based line number in the source document. */
  line: number;
}

/** An H2 section holding a bullet list of links. */
export interface LlmsSection {
  /** The H2 heading text. */
  name: string;
  /** True when the heading is exactly `Optional` (case-insensitive). */
  optional: boolean;
  /** Parsed link items. */
  links: LlmsLink[];
  /** Non-link lines that appeared inside the section (prose, stray bullets). */
  notes: string[];
  /** 1-based line number of the H2 heading. */
  line: number;
}

/** A fully parsed llms.txt document (an AST). */
export interface LlmsDocument {
  /** H1 title text, or `null` when the document has no H1. */
  title: string | null;
  /** Joined blockquote summary, or `null` when absent. */
  summary: string | null;
  /** Free-form markdown blocks that appear before the first H2. */
  info: string[];
  /** H2 sections in document order. */
  sections: LlmsSection[];
  /** The original source text. */
  raw: string;
}

/** Diagnostic severities, ordered by ascending importance. */
export type Severity = "info" | "warning" | "error";

/** A stable machine-readable code for every lint rule. */
export type DiagnosticCode =
  | "LT001" // missing H1 title
  | "LT002" // missing summary blockquote
  | "LT003" // multiple H1 titles
  | "LT004" // heading deeper than H2 (H3+)
  | "LT005" // section with no links
  | "LT006" // malformed link markup
  | "LT007" // link missing description
  | "LT008" // duplicate URL
  | "LT009" // relative URL (agents resolve absolute URLs more reliably)
  | "LT010" // non-HTTPS URL
  | "LT011" // empty document
  | "LT012" // title is present but empty
  | "LT013" // whitespace / formatting nit
  | "LT014"; // "Optional" section detected (informational, this is good practice)

/** A single lint finding. */
export interface Diagnostic {
  code: DiagnosticCode;
  severity: Severity;
  message: string;
  /** 1-based line number the finding anchors to, when known. */
  line: number | null;
}

/** Input shape accepted by the generator to emit a canonical llms.txt. */
export interface GenerateSpec {
  title: string;
  summary?: string;
  /** Free-form markdown detail blocks placed after the summary. */
  info?: string[];
  sections?: Array<{
    name: string;
    links: Array<{ title: string; url: string; description?: string }>;
  }>;
  /** Convenience: links emitted under a trailing `## Optional` section. */
  optional?: Array<{ title: string; url: string; description?: string }>;
}

/** Result of one Agentic-Browsing-style audit check. */
export type AuditStatus = "pass" | "fail" | "warn" | "not-applicable";

export interface AuditCheck {
  id: string;
  title: string;
  status: AuditStatus;
  /** Human-readable explanation of the outcome. */
  detail: string;
}

/** Aggregate outcome of auditing a site's llms.txt. */
export interface AuditReport {
  /** The `${base}/llms.txt` URL that was fetched. */
  url: string;
  /** HTTP status of the fetch, or `null` on network failure. */
  httpStatus: number | null;
  checks: AuditCheck[];
  /** Fraction of applicable checks that passed, in [0, 1]. */
  score: number;
  /** Parsed document, when the file was retrieved and non-empty. */
  document: LlmsDocument | null;
  /** Lint diagnostics for the fetched document. */
  diagnostics: Diagnostic[];
}
