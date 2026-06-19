// Builds the progressively-disclosed context block and measures what it saves.

import { DisclosureLevel } from "./types.js";
import type { Skill, SkillMatch, Workspace } from "./types.js";
import { estimateTokens, sumTokens } from "./tokens.js";

export interface DisclosureResult {
  /** The assembled context string an agent would actually receive. */
  context: string;
  /** Highest level reached. */
  level: DisclosureLevel;
  /** Token cost of the disclosed (progressive) context. */
  disclosedTokens: number;
  /** Token cost if we had naively concatenated the ENTIRE workspace. */
  naiveTokens: number;
  /** Skills whose bodies were disclosed (Level >= 1). */
  disclosed: string[];
}

/** One always-on metadata line per skill: the Level 0 footprint. */
export function metadataLine(skill: Skill): string {
  return `- ${skill.id} (${skill.name}): ${skill.description}`;
}

/** The full Level 0 index for a workspace. */
export function metadataIndex(skills: Skill[]): string {
  return ["## Available skills (metadata)", ...skills.map(metadataLine)].join("\n");
}

/**
 * Assemble context for `matches` up to `maxLevel`, and compute the token cost
 * versus naively loading the whole workspace.
 */
export function discloseContext(
  ws: Workspace,
  matches: SkillMatch[],
  maxLevel: DisclosureLevel,
): DisclosureResult {
  const blocks: string[] = [];

  // AGENTS.md is the project-wide, always-on context.
  if (ws.agents.trim().length > 0) {
    blocks.push("## AGENTS.md\n" + ws.agents.trim());
  }

  // Level 0 — metadata for ALL skills is always present.
  blocks.push(metadataIndex(ws.skills));

  const disclosed: string[] = [];

  // Level 1 — bodies of matched skills only.
  if (maxLevel >= DisclosureLevel.Body) {
    for (const m of matches) {
      blocks.push(
        `## Skill: ${m.skill.id}\n` +
          `<!-- matched on: ${m.hits.join(", ") || "(metadata)"} -->\n` +
          m.skill.body,
      );
      disclosed.push(m.skill.id);
    }
  }

  // Level 2 — resources referenced by matched skills, fetched on demand.
  if (maxLevel >= DisclosureLevel.Resource) {
    for (const m of matches) {
      for (const res of m.skill.resources) {
        blocks.push(
          `### Resource: ${m.skill.id}/${res.relPath}\n` +
            "```\n" +
            res.read().trim() +
            "\n```",
        );
      }
    }
  }

  const context = blocks.join("\n\n");

  return {
    context,
    level: maxLevel,
    disclosedTokens: estimateTokens(context),
    naiveTokens: naiveWorkspaceTokens(ws),
    disclosed,
  };
}

/** Token cost of dumping the entire workspace (the anti-pattern we avoid). */
export function naiveWorkspaceTokens(ws: Workspace): number {
  const parts: string[] = [ws.agents];
  for (const skill of ws.skills) {
    parts.push(metadataLine(skill));
    parts.push(skill.body);
    for (const res of skill.resources) parts.push(res.read());
  }
  return sumTokens(parts);
}

/** Savings of progressive disclosure vs naive, as a 0..100 percentage. */
export function savingsPct(result: DisclosureResult): number {
  if (result.naiveTokens === 0) return 0;
  const saved = result.naiveTokens - result.disclosedTokens;
  return Math.max(0, Math.round((saved / result.naiveTokens) * 1000) / 10);
}
