/**
 * Scans a directory tree for skills (folders containing a SKILL.md) and holds
 * them in memory. The registry is the entry point for progressive disclosure:
 * `cards()` exposes only Discovery-stage metadata, while `get()` returns the
 * fully-loaded skill needed for Activation.
 */
import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadSkill, toCard } from "./skill.ts";
import type { Skill, SkillCard } from "./types.ts";

export class SkillRegistry {
  private skills = new Map<string, Skill>();

  /** All loaded skills, ordered by name. */
  list(): Skill[] {
    return [...this.skills.values()].sort((a, b) =>
      a.meta.name.localeCompare(b.meta.name),
    );
  }

  /** Discovery-stage view: only name + description per skill. */
  cards(): SkillCard[] {
    return this.list().map(toCard);
  }

  /** Look up a fully-loaded skill by its `name`. */
  get(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  get size(): number {
    return this.skills.size;
  }

  /**
   * Recursively scan `root` for `SKILL.md` files (up to `maxDepth` levels) and
   * register each discovered skill. Returns the registry for chaining.
   */
  async scan(root: string, maxDepth = 4): Promise<this> {
    // Resolve to an absolute path so loaded skills carry absolute dirs, which
    // keeps script execution (cwd + path) robust regardless of the input form.
    await this.walk(resolve(root), maxDepth);
    return this;
  }

  private async walk(dir: string, depthLeft: number): Promise<void> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return; // Unreadable directory: skip silently.
    }

    // If this directory itself contains a SKILL.md, register it as a skill.
    if (entries.some((e) => e.isFile() && e.name === "SKILL.md")) {
      const skill = await loadSkill(join(dir, "SKILL.md"));
      // Last-writer-wins on name collisions; deterministic via sorted walk.
      this.skills.set(skill.meta.name, skill);
    }

    if (depthLeft <= 0) return;

    const subdirs = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules")
      .map((e) => e.name)
      .sort();

    for (const name of subdirs) {
      await this.walk(join(dir, name), depthLeft - 1);
    }
  }
}

/** Convenience: build and populate a registry from a directory in one call. */
export async function loadRegistry(root: string): Promise<SkillRegistry> {
  const exists = await stat(root).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (!exists) throw new Error(`skills directory not found: ${root}`);
  return new SkillRegistry().scan(root);
}
