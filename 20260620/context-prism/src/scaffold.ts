// `prism init <dir>` — write a minimal but valid workspace to start from.

import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

interface FileSpec {
  path: string;
  content: string;
}

const FILES: FileSpec[] = [
  {
    path: "AGENTS.md",
    content: `# Project agents guide

This file is the always-on, project-wide context handed to every agent.
Keep it short — it is paid for on every single turn.

## Conventions
- Language: (describe here)
- Tests: (how to run)
`,
  },
  {
    path: "skills/example/SKILL.md",
    content: `---
name: Example Skill
description: One sentence the router can match a query against.
keywords: [example, demo, sample]
resources:
  - REFERENCE.md
---

# Example Skill

Put the full, detailed instructions here. This body is Level 1 — it is only
disclosed to the agent when a query matches one of the keywords above.
`,
  },
  {
    path: "skills/example/REFERENCE.md",
    content: `# Reference

Heavyweight detail lives in resources like this one. It is Level 2: fetched
only when the agent explicitly needs it.
`,
  },
];

export function scaffold(dir: string): string[] {
  const written: string[] = [];
  for (const spec of FILES) {
    const target = join(dir, spec.path);
    mkdirSync(join(target, ".."), { recursive: true });
    if (existsSync(target)) continue; // never clobber
    writeFileSync(target, spec.content);
    written.push(spec.path);
  }
  return written;
}
