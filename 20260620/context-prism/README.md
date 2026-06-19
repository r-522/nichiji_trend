# context-prism

A local-first **Progressive Disclosure context engine** for `AGENTS.md` +
Agent Skills, written in TypeScript with **zero runtime dependencies**
(Node.js standard library only).

> The 2026 context-engineering consensus is that you should *never* dump your
> whole knowledge base into an agent's prompt. Instead you expose a tiny
> always-on index and **progressively disclose** detail only for the skills a
> query actually activates. `context-prism` implements exactly that pattern and
> *measures the tokens it saves.*

## The three disclosure levels

| Level | What it contains | When it's paid for |
| :---- | :--------------- | :----------------- |
| **0 — Metadata** | One `name: description` line per skill | Always resident |
| **1 — Body** | The full `SKILL.md` instructions | Only for skills a query matches |
| **2 — Resource** | Files a matched skill references (scripts, tables) | Only fetched on demand |

A query routes to the relevant skill(s); everything else stays at the cheap
Level 0. The CLI shows you the resulting context block *and* how many tokens it
saved versus naively concatenating the entire workspace.

## Workspace layout

```
<workspace>/
  AGENTS.md                 # always-on, project-wide context (keep it short)
  skills/
    pdf-extract/
      SKILL.md              # frontmatter (name/description/keywords/resources) + body
      scripts/extract.py    # a Level-2 resource
      REFERENCE.md          # a Level-2 resource
    sql-tuning/
      SKILL.md
      CHECKLIST.md
    release-notes/
      SKILL.md
```

`SKILL.md` frontmatter:

```yaml
---
name: PDF Extract
description: Extract text, tables, and form fields from PDF documents.
keywords: [pdf, extract, table, ocr, scanned, invoice]
resources:
  - scripts/extract.py
  - REFERENCE.md
---
<markdown body — the Level 1 instructions>
```

## Build & run

Requires Node.js >= 22.

```bash
npm install      # only dev dependency is @types/node
npm run build    # tsc -> dist/
npm test         # 13 unit/integration tests via node:test

# If no workspace path is given, the bundled examples/workspace is used.
node dist/src/cli.js list
node dist/src/cli.js route   "extract a table from a scanned pdf invoice"
node dist/src/cli.js context "how do I OCR a scanned pdf" --level 2
node dist/src/cli.js bench   "my postgres query is slow, add an index"
node dist/src/cli.js lint
node dist/src/cli.js init    ./my-workspace
```

## Commands

| Command | Description |
| :------ | :---------- |
| `list [ws]` | Print the Level 0 metadata index and its token cost vs a naive dump. |
| `route "<query>" [ws]` | Show which skills a query activates, with scores and matched terms. |
| `context "<query>" [ws] [--level 0\|1\|2]` | Emit the exact context block an agent would receive. |
| `bench "<query>" [ws]` | Compare token usage at each level against the naive baseline. |
| `lint [ws]` | Validate `AGENTS.md` + skills (missing description/keywords, dead resources…). Exit code 1 on errors. |
| `init <dir>` | Scaffold a new, lint-clean workspace. |

## Example: token savings

For the bundled workspace, the query *"my postgres query is slow, add an
index"* routes to a single skill and the context engine reports:

```
level                         tokens   vs naive
-----------------------------------------------
0 metadata                       247   -78.4%
1 +bodies                        390   -65.9%
2 +resources                     515   -55%

naive full dump:               1,144    (baseline)
```

Progressive disclosure delivers the agent only what the task needs — here
slashing context by more than half even at full Level-2 disclosure.

## How it works

- `frontmatter.ts` — a tiny dependency-free parser for `SKILL.md` frontmatter
  (scalar fields + inline/block string lists).
- `loader.ts` — discovers `AGENTS.md` and every `skills/*/SKILL.md`, resolving
  declared resources lazily.
- `router.ts` — transparent keyword/description scorer (no embeddings, no
  network) that decides which skills a query activates.
- `discloser.ts` — assembles the level-bounded context block and computes the
  token cost vs a naive full dump.
- `linter.ts` — flags the metadata bugs that silently break routing.
- `tokens.ts` — a stable `~4 chars/token` estimator for comparison purposes.

## License

MIT
