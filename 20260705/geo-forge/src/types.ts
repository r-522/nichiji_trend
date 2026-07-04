/**
 * Shared type definitions for geo-forge.
 */

/** A single page discovered while walking a content source. */
export interface Page {
  /** Absolute path on disk. */
  path: string;
  /** Public-facing URL derived from `baseUrl` + relative path. */
  url: string;
  /** Section the page belongs to (top-level folder, or "Docs" at the root). */
  section: string;
  /** First H1 / <title> found, falling back to the file name. */
  title: string;
  /** One-line summary (frontmatter `summary`/`description`, or first sentence). */
  summary: string;
  /** Raw text content, stripped of markup. */
  text: string;
}

/** Result of validating an llms.txt document. */
export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Parsed structure, useful for tooling. */
  structure: {
    title: string | null;
    summary: string | null;
    detailBlocks: number;
    sections: { name: string; links: number }[];
  };
}

/** One weighted factor in the GEO score. */
export interface ScoreFactor {
  key: string;
  label: string;
  /** 0..1 raw achievement of this factor. */
  ratio: number;
  /** Relative weight in the final score. */
  weight: number;
  /** Human-readable detail about what was found. */
  detail: string;
  /** Research-backed note explaining why the factor matters. */
  rationale: string;
}

/** Full GEO analysis of a single piece of content. */
export interface ScoreReport {
  /** Final blended score, 0..100. */
  score: number;
  grade: string;
  factors: ScoreFactor[];
  recommendations: string[];
  wordCount: number;
}
