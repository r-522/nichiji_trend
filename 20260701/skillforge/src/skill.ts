/**
 * Loading and normalizing individual skills from disk.
 */
import { readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { parseDocument } from "./frontmatter.ts";
import type { Skill, SkillCard, SkillFrontmatter } from "./types.ts";

/** Coerce an unknown frontmatter value into a string array (or undefined). */
function asStringArray(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === "string" && value.trim() !== "") return [value];
  return undefined;
}

/** Normalize a raw parsed frontmatter object into a typed SkillFrontmatter. */
export function normalizeFrontmatter(raw: Record<string, unknown>): SkillFrontmatter {
  const meta: SkillFrontmatter = {
    name: typeof raw.name === "string" ? raw.name.trim() : "",
    description: typeof raw.description === "string" ? raw.description.trim() : "",
  };

  if (typeof raw.version === "string") meta.version = raw.version;
  if (typeof raw.license === "string") meta.license = raw.license;

  const allowed = asStringArray(raw["allowed-tools"]);
  if (allowed) meta["allowed-tools"] = allowed;

  const keywords = asStringArray(raw.keywords);
  if (keywords) meta.keywords = keywords;

  if (raw.scripts && typeof raw.scripts === "object" && !Array.isArray(raw.scripts)) {
    const scripts: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.scripts as Record<string, unknown>)) {
      scripts[k] = String(v);
    }
    meta.scripts = scripts;
  }

  // Preserve any extra keys we did not explicitly model.
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in meta)) meta[k] = v;
  }

  return meta;
}

/** Load and parse a single SKILL.md file into a fully-resolved Skill. */
export async function loadSkill(skillMdPath: string): Promise<Skill> {
  const raw = await readFile(skillMdPath, "utf8");
  const { frontmatter, body } = parseDocument(raw);
  const meta = normalizeFrontmatter(frontmatter);

  // Fall back to the directory name when `name` is missing, so the skill is
  // still addressable; validation will flag the missing field separately.
  if (meta.name === "") meta.name = basename(dirname(skillMdPath));

  return {
    dir: dirname(skillMdPath),
    path: skillMdPath,
    meta,
    body,
  };
}

/** Project a loaded skill down to its Discovery-stage card. */
export function toCard(skill: Skill): SkillCard {
  return {
    name: skill.meta.name,
    description: skill.meta.description,
    dir: skill.dir,
  };
}

/** Resolve a named script declared in frontmatter to an absolute path. */
export function resolveScript(skill: Skill, scriptName: string): string | undefined {
  const rel = skill.meta.scripts?.[scriptName];
  if (!rel) return undefined;
  return join(skill.dir, rel);
}
