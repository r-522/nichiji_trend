// Core domain types for context-prism.
//
// The whole tool is organised around the "Progressive Disclosure" idea that
// is dominating context-engineering discourse in 2026: an agent should never
// be handed the entire knowledge base. Instead it sees three escalating
// levels of detail and only pays the token cost of the level it actually
// reaches.

/** The three disclosure levels, smallest first. */
export enum DisclosureLevel {
  /** Always-resident: just `name: description` for every skill. Tiny. */
  Metadata = 0,
  /** Loaded only for skills a query matches: the full SKILL.md body. */
  Body = 1,
  /** Fetched on explicit demand: resource files a matched skill references. */
  Resource = 2,
}

/** A resource file a skill can pull in at Level 2. */
export interface SkillResource {
  /** Path relative to the skill directory, e.g. "scripts/extract.py". */
  relPath: string;
  /** Absolute path on disk (resolved during load). */
  absPath: string;
  /** Raw file contents, lazily read. */
  read: () => string;
}

/** A single Agent Skill discovered under <workspace>/skills/<id>/SKILL.md. */
export interface Skill {
  /** Directory id, e.g. "pdf-extract". */
  id: string;
  /** Human name from frontmatter `name:`. */
  name: string;
  /** One-line description from frontmatter `description:`. */
  description: string;
  /** Trigger keywords/phrases from frontmatter `keywords:`. */
  keywords: string[];
  /** Markdown body of SKILL.md (everything after frontmatter). */
  body: string;
  /** Resource files declared in frontmatter `resources:`. */
  resources: SkillResource[];
  /** Absolute path of the skill directory. */
  dir: string;
}

/** The fully-loaded workspace: AGENTS.md plus every skill. */
export interface Workspace {
  root: string;
  /** Contents of AGENTS.md (the project-wide always-on context). */
  agents: string;
  skills: Skill[];
}

/** A skill matched against a query, with a relevance score. */
export interface SkillMatch {
  skill: Skill;
  /** Higher is more relevant. */
  score: number;
  /** Which query terms hit which skill terms (for explainability). */
  hits: string[];
}

/** A problem found by the linter. */
export interface LintIssue {
  level: "error" | "warning";
  where: string;
  message: string;
}
