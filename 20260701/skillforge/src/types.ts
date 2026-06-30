/**
 * Core type definitions for the SKILL.md open standard.
 *
 * A "skill" is a directory containing a `SKILL.md` file. The file is split into
 * a YAML frontmatter block (metadata) and a Markdown body (the instructions an
 * agent follows). Skills are loaded via progressive disclosure in three stages:
 * Discovery -> Activation -> Execution.
 */

/** The three progressive-disclosure stages, in promotion order. */
export type DisclosureStage = "discovery" | "activation" | "execution";

/**
 * Frontmatter metadata parsed from the top of a SKILL.md file.
 * `name` and `description` are the only required fields per the open standard.
 */
export interface SkillFrontmatter {
  /** Unique, kebab-case identifier for the skill (required). */
  name: string;
  /** One-line description used for Discovery + task matching (required). */
  description: string;
  /** Semantic version of the skill (optional). */
  version?: string;
  /** SPDX license identifier (optional). */
  license?: string;
  /** Tools the skill is permitted to use (optional). */
  "allowed-tools"?: string[];
  /** Free-form keywords that improve task matching (optional). */
  keywords?: string[];
  /**
   * Named, runnable scripts the Execution stage may invoke, mapping a logical
   * script name to a path relative to the skill directory (optional).
   */
  scripts?: Record<string, string>;
  /** Any additional frontmatter keys are preserved here. */
  [extra: string]: unknown;
}

/** A fully-loaded skill (Activation stage: frontmatter + full body available). */
export interface Skill {
  /** Absolute path to the skill directory. */
  dir: string;
  /** Absolute path to the SKILL.md file. */
  path: string;
  /** Parsed frontmatter metadata. */
  meta: SkillFrontmatter;
  /** The Markdown instruction body (everything after the frontmatter). */
  body: string;
}

/** Lightweight Discovery-stage view: only name + description are exposed. */
export interface SkillCard {
  name: string;
  description: string;
  dir: string;
}

/** A skill scored against a task query during Activation matching. */
export interface SkillMatch {
  card: SkillCard;
  /** Normalized relevance score in the range [0, 1]. */
  score: number;
  /** Query tokens that contributed to the score. */
  matchedTerms: string[];
}

/** Result of validating a single skill against the spec. */
export interface ValidationResult {
  name: string;
  path: string;
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Outcome of executing a skill's bundled script (Execution stage). */
export interface ExecutionResult {
  skill: string;
  script: string;
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}
