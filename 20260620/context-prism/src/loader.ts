// Workspace discovery: read AGENTS.md and every skills/<id>/SKILL.md.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseFrontmatter, asString, asList } from "./frontmatter.js";
import type { Skill, SkillResource, Workspace } from "./types.js";

/** Load a workspace rooted at `root`. Throws if the directory is invalid. */
export function loadWorkspace(root: string): Workspace {
  const abs = resolve(root);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    throw new Error(`workspace not found: ${abs}`);
  }

  const agentsPath = join(abs, "AGENTS.md");
  const agents = existsSync(agentsPath) ? readFileSync(agentsPath, "utf8") : "";

  const skillsDir = join(abs, "skills");
  const skills: Skill[] = [];
  if (existsSync(skillsDir) && statSync(skillsDir).isDirectory()) {
    for (const entry of readdirSync(skillsDir).sort()) {
      const dir = join(skillsDir, entry);
      if (!statSync(dir).isDirectory()) continue;
      const skillFile = join(dir, "SKILL.md");
      if (!existsSync(skillFile)) continue;
      skills.push(loadSkill(entry, dir, readFileSync(skillFile, "utf8")));
    }
  }

  return { root: abs, agents, skills };
}

/** Parse a single SKILL.md into a Skill, resolving its declared resources. */
export function loadSkill(id: string, dir: string, raw: string): Skill {
  const { data, body } = parseFrontmatter(raw);

  const resources: SkillResource[] = asList(data["resources"]).map((relPath) => {
    const absPath = join(dir, relPath);
    return {
      relPath,
      absPath,
      read: () =>
        existsSync(absPath)
          ? readFileSync(absPath, "utf8")
          : `// (missing resource: ${relPath})`,
    };
  });

  return {
    id,
    name: asString(data["name"]) || id,
    description: asString(data["description"]),
    keywords: asList(data["keywords"]),
    body: body.trim(),
    resources,
    dir,
  };
}
