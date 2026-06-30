/**
 * Validates skills against the SKILL.md open standard. Errors block a skill
 * from being considered spec-compliant; warnings are advisory (best practices).
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Skill, ValidationResult } from "./types.ts";

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_DESCRIPTION = 1024;

/** Validate one loaded skill, returning structured errors and warnings. */
export function validateSkill(skill: Skill): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { meta } = skill;

  // --- Required fields ---
  if (!meta.name) {
    errors.push("missing required field: name");
  } else if (!NAME_PATTERN.test(meta.name)) {
    errors.push(`name must be kebab-case ([a-z0-9-]): "${meta.name}"`);
  }

  if (!meta.description) {
    errors.push("missing required field: description");
  } else if (meta.description.length > MAX_DESCRIPTION) {
    errors.push(
      `description too long (${meta.description.length} > ${MAX_DESCRIPTION} chars)`,
    );
  }

  // --- Body ---
  if (skill.body.trim().length === 0) {
    errors.push("SKILL.md has an empty instruction body");
  }

  // --- Declared scripts must exist on disk ---
  for (const [scriptName, rel] of Object.entries(meta.scripts ?? {})) {
    const abs = join(skill.dir, rel);
    if (!existsSync(abs)) {
      errors.push(`script "${scriptName}" points to a missing file: ${rel}`);
    }
  }

  // --- Best-practice warnings ---
  if (!meta.version) warnings.push("no version specified (recommended)");
  if (!meta.license) warnings.push("no license specified (recommended)");
  if (meta.description && meta.description.length < 20) {
    warnings.push("description is very short; matching quality may suffer");
  }
  if (!meta.keywords || meta.keywords.length === 0) {
    warnings.push("no keywords specified; matching relies on description only");
  }

  return {
    name: meta.name || "(unnamed)",
    path: skill.path,
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
