/**
 * Public API surface for skillforge — a SKILL.md progressive-disclosure runtime.
 */
export type {
  DisclosureStage,
  Skill,
  SkillCard,
  SkillFrontmatter,
  SkillMatch,
  ValidationResult,
  ExecutionResult,
} from "./types.ts";

export { parseDocument } from "./frontmatter.ts";
export { loadSkill, normalizeFrontmatter, toCard, resolveScript } from "./skill.ts";
export { SkillRegistry, loadRegistry } from "./registry.ts";
export { tokenize, scoreSkill, matchSkills } from "./matcher.ts";
export { validateSkill } from "./validator.ts";
export {
  estimateTokens,
  cardCost,
  discover,
  activate,
  loadResource,
} from "./disclosure.ts";
export { runScript } from "./executor.ts";
