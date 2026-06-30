# skillforge

A **zero-dependency TypeScript runtime & CLI** for the
[`SKILL.md` open standard](https://agentskills.io/home) — the format the AI-agent
ecosystem standardized on in 2026 for extending agents with reusable skills.

skillforge implements the standard's defining idea, **progressive disclosure**:
an agent can keep many skills on hand while only paying the context cost of the
ones a task actually needs.

```
Discovery   →   Activation   →   Execution
name+desc       full SKILL.md     bundled scripts /
only            instructions      reference files (on demand)
```

## Why this matters

A *skill* is just a folder with a `SKILL.md` file: YAML frontmatter
(`name`, `description`, …) plus a Markdown instruction body, optionally bundling
scripts and reference files. The runtime decides **when** to promote a skill
from one disclosure stage to the next, so dozens of skills cost only a handful
of tokens until one is activated.

## Requirements

- **Node.js ≥ 22.6** (uses `--experimental-strip-types` to run TypeScript
  directly — no build step, no `node_modules`).

## Quick start

```bash
# Discovery: what skills exist, and what do they cost in context?
npm run cli -- discover --dir skills

# Activation: match a task to a skill
npm run cli -- search "extract the total from a pdf invoice" --dir skills

# Read a skill's full instructions (Activation payload)
npm run cli -- show pdf-invoice-extract --dir skills

# Execution: run a skill's bundled script
printf 'Bill From: Acme KK\nTotal: $55.50\n' \
  | npm run cli -- run pdf-invoice-extract parse --dir skills

# Validate every skill against the spec
npm run cli -- validate --dir skills

# Run the test suite (node:test, zero deps)
npm test
```

> The `npm run cli --` wrapper just calls `node --experimental-strip-types
> src/cli.ts`. You can invoke that directly too.

## CLI

| Command | Stage | Description |
| :-- | :-- | :-- |
| `list` | — | List discovered skills |
| `discover` | Discovery | Show every skill's card and its token cost |
| `search "<task>"` | Activation | Rank skills by relevance to a task |
| `show <name>` | Activation | Print a skill's full instructions |
| `run <name> <script> [-- args]` | Execution | Run a skill's declared script |
| `validate` | — | Check skills against the spec |

Flags: `--dir DIR` (default `skills`), `--threshold N`, `--limit N`.

## Library API

```ts
import { loadRegistry, discover, activate, runScript } from "./src/index.ts";

const reg = await loadRegistry("skills");

discover(reg);                                  // Discovery-stage report
const a = activate(reg, "profile a csv file");  // Activation: best match + cost
if (a.activated) await runScript(a.activated, "profile", ["data.csv"]);
```

## Project layout

```
skillforge/
├── src/
│   ├── types.ts         # Shared type definitions
│   ├── frontmatter.ts   # Minimal YAML-frontmatter parser
│   ├── skill.ts         # Load + normalize a single SKILL.md
│   ├── registry.ts      # Scan a directory tree for skills
│   ├── matcher.ts       # Task → skill relevance scoring
│   ├── validator.ts     # Spec validation (errors + warnings)
│   ├── disclosure.ts    # The 3-stage progressive-disclosure engine
│   ├── executor.ts      # Safe execution of declared scripts
│   ├── cli.ts           # Command-line entry point
│   └── index.ts         # Public API surface
├── skills/              # Bundled example skills (each a SKILL.md folder)
│   ├── pdf-invoice-extract/
│   ├── git-commit-message/
│   └── csv-data-profile/
└── test/                # node:test unit tests
```

## The `SKILL.md` format

```markdown
---
name: my-skill                 # required, kebab-case
description: One line used...   # required (Discovery + matching)
version: 1.0.0
license: MIT
keywords: [pdf, invoice]
scripts:
  parse: scripts/parse.js       # Execution-stage payloads
---

# Instructions

Markdown body the agent reads once the skill is activated.
```

## License

MIT
