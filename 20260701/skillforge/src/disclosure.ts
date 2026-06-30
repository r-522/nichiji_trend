/**
 * The progressive-disclosure engine — the heart of the SKILL.md standard.
 *
 * It models the three-stage loading lifecycle and, critically, *tracks how much
 * context each stage would cost*. The whole point of Agent Skills is that an
 * agent can keep many skills on hand while only paying the token cost of the
 * ones a task actually activates.
 *
 *   1. Discovery  — only `name` + `description` are in context for every skill.
 *   2. Activation — a matched skill's full SKILL.md body is loaded.
 *   3. Execution  — referenced files / bundled scripts are loaded on demand.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { matchSkills, type MatchOptions } from "./matcher.ts";
import type { SkillRegistry } from "./registry.ts";
import type { DisclosureStage, Skill, SkillCard, SkillMatch, SkillFrontmatter } from "./types.ts";

/** Rough token estimate (~4 chars/token) for context-budget reporting. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** The cost, in estimated tokens, of a Discovery-stage card. */
export function cardCost(card: SkillCard): number {
  return estimateTokens(`${card.name}: ${card.description}`);
}

export interface DiscoveryReport {
  stage: DisclosureStage;
  skillCount: number;
  cards: SkillCard[];
  /** Total tokens the agent pays just to *know these skills exist*. */
  contextTokens: number;
}

export interface ActivationReport {
  stage: DisclosureStage;
  task: string;
  matches: SkillMatch[];
  /** The single best skill, if any cleared the activation threshold. */
  activated?: Skill;
  /** Tokens loaded by reading the activated skill's full body. */
  activationTokens: number;
}

/** Build a Discovery-stage report for the whole registry. */
export function discover(registry: SkillRegistry): DiscoveryReport {
  const cards = registry.cards();
  return {
    stage: "discovery",
    skillCount: cards.length,
    cards,
    contextTokens: cards.reduce((sum, c) => sum + cardCost(c), 0),
  };
}

/** Build a map of name -> frontmatter, used by the matcher for keyword scoring. */
function metaIndex(registry: SkillRegistry): Map<string, SkillFrontmatter> {
  const map = new Map<string, SkillFrontmatter>();
  for (const s of registry.list()) map.set(s.meta.name, s.meta);
  return map;
}

/**
 * Activation stage: match the task against discovered cards, and if the top
 * match clears the threshold, "load" its full body into context.
 */
export function activate(
  registry: SkillRegistry,
  task: string,
  options?: MatchOptions,
): ActivationReport {
  const matches = matchSkills(task, registry.cards(), metaIndex(registry), options);
  const top = matches[0];
  const activated = top ? registry.get(top.card.name) : undefined;
  const activationTokens = activated ? estimateTokens(activated.body) : 0;

  return {
    stage: "activation",
    task,
    matches,
    activated,
    activationTokens,
  };
}

/**
 * Execution stage: lazily load a file the skill references, relative to the
 * skill directory. This is the third disclosure layer — paid only when the
 * instructions actually call for the resource.
 */
export async function loadResource(skill: Skill, relativePath: string): Promise<string> {
  const abs = join(skill.dir, relativePath);
  return readFile(abs, "utf8");
}
