// Structural linting for AGENTS.md + Agent Skills.
//
// Good context engineering depends on well-formed metadata: if a skill has no
// description or no keywords, the router can never surface it, and the agent
// silently falls back to stale training data. The linter catches that class of
// bug before it costs you a wrong answer.

import { existsSync } from "node:fs";
import type { LintIssue, Workspace } from "./types.js";
import { estimateTokens } from "./tokens.js";

/** Heuristic ceilings — tune to taste. */
const MAX_DESCRIPTION_TOKENS = 60;
const MAX_METADATA_INDEX_TOKENS = 2000;

export function lintWorkspace(ws: Workspace): LintIssue[] {
  const issues: LintIssue[] = [];

  if (ws.agents.trim().length === 0) {
    issues.push({
      level: "warning",
      where: "AGENTS.md",
      message: "missing or empty — agents have no project-wide context.",
    });
  }

  if (ws.skills.length === 0) {
    issues.push({
      level: "warning",
      where: "skills/",
      message: "no skills discovered.",
    });
  }

  const seen = new Map<string, string>(); // name -> id
  let metadataTokens = 0;

  for (const skill of ws.skills) {
    const at = `skills/${skill.id}`;

    if (skill.description.trim().length === 0) {
      issues.push({
        level: "error",
        where: at,
        message: "no `description:` — skill is invisible to the router.",
      });
    } else if (estimateTokens(skill.description) > MAX_DESCRIPTION_TOKENS) {
      issues.push({
        level: "warning",
        where: at,
        message: `description is long (>${MAX_DESCRIPTION_TOKENS} tokens); keep Level 0 cheap.`,
      });
    }

    if (skill.keywords.length === 0) {
      issues.push({
        level: "error",
        where: at,
        message: "no `keywords:` — nothing for the router to match on.",
      });
    }

    if (skill.body.trim().length === 0) {
      issues.push({
        level: "warning",
        where: at,
        message: "SKILL.md body is empty.",
      });
    }

    const prev = seen.get(skill.name.toLowerCase());
    if (prev) {
      issues.push({
        level: "warning",
        where: at,
        message: `duplicate skill name "${skill.name}" (also in skills/${prev}).`,
      });
    } else {
      seen.set(skill.name.toLowerCase(), skill.id);
    }

    for (const res of skill.resources) {
      if (!existsSync(res.absPath)) {
        issues.push({
          level: "error",
          where: `${at}/${res.relPath}`,
          message: "declared resource does not exist on disk.",
        });
      }
    }

    metadataTokens += estimateTokens(`- ${skill.id} (${skill.name}): ${skill.description}`);
  }

  if (metadataTokens > MAX_METADATA_INDEX_TOKENS) {
    issues.push({
      level: "warning",
      where: "skills/",
      message: `Level 0 metadata index is ${metadataTokens} tokens (>${MAX_METADATA_INDEX_TOKENS}); consider grouping skills.`,
    });
  }

  return issues;
}
