# llmstxt-forge

A **zero-dependency TypeScript** toolkit to **parse, lint, generate and audit
`llms.txt`** files — the machine-readable site map that AI agents use to
navigate a website without scraping it.

Built the week Google shipped **Lighthouse 13.3**, which promoted the
**"Agentic Browsing"** audit category into the default config. That category
checks a site's `llms.txt`, WebMCP annotations, accessibility tree and layout
stability. `llmstxt-forge` focuses on the `llms.txt` half and lets you run the
same kind of checks from the CLI or from code.

> Trend context and sources are documented in [`../readme.md`](../readme.md).

## What is `llms.txt`?

A markdown file served at the domain root (`/llms.txt`) that gives AI agents a
curated map of the most useful pages. The format (proposed at
[llmstxt.org](https://llmstxt.org)) is:

```
# Title                        ← required H1 (the only mandatory element)
> One-line summary blockquote   ← recommended
Optional free-form markdown…    ← detail, no headings

## Section                      ← zero or more H2 "file list" sections
- [name](url): description      ← link items

## Optional                     ← special section: links safe to skip
- [name](url): description         when the context budget is tight
```

## Install & build

```bash
npm install       # installs the only dependency: typescript (dev-only)
npm run build     # compiles src/ + test/ to dist/
```

Requires Node.js ≥ 20 (uses the built-in global `fetch` and `node:test`).

## CLI

```bash
# Lint a file (exit code 1 if there are errors)
node dist/src/cli.js lint examples/llms.txt

# See the diagnostics on a deliberately broken file
node dist/src/cli.js lint examples/bad-llms.txt

# Inspect the parsed structure
node dist/src/cli.js parse examples/llms.txt --json

# Generate a canonical llms.txt from a JSON spec
node dist/src/cli.js generate examples/site.json -o /tmp/llms.txt

# Audit a live site the "Agentic Browsing" way
node dist/src/cli.js audit example.com
node dist/src/cli.js audit example.com --check-links --json
```

### Commands

| Command | Purpose |
| :-- | :-- |
| `lint <file>` | Validate structure; prints coded diagnostics (`LT001`…`LT014`). |
| `parse <file>` | Show the parsed document (add `--json` for the AST). |
| `generate <spec.json>` | Emit a spec-compliant `llms.txt` (write with `-o`). |
| `audit <url>` | Fetch `<url>/llms.txt` and run the Agentic-Browsing checks. |

Common flags: `--json`, `--no-relative` (lint), `--check-links` / `--timeout <ms>` (audit).

## Library API

```ts
import { parse, lint, generate, audit, formatAuditReport } from "llmstxt-forge";

const doc = parse(source);
const diagnostics = lint(source);              // Diagnostic[]

const text = generate({
  title: "Acme",
  summary: "APIs and guides for Acme.",
  sections: [{ name: "Docs", links: [{ title: "Quickstart", url: "https://acme.dev/q" }] }],
});

const report = await audit("acme.dev", { checkLinks: true });
console.log(formatAuditReport(report));        // pass/fail/warn table + score
```

`audit()` accepts a `fetchImpl` so you can drive it in tests without real
network access.

## Lint rules

| Code | Severity | Meaning |
| :-- | :-- | :-- |
| LT001 | error | Missing H1 title |
| LT002 | warning | Missing `>` summary blockquote |
| LT003 | warning | More than one H1 heading |
| LT004 | warning | Heading deeper than H2 (H3–H6) |
| LT005 | warning | Section with no links |
| LT006 | error | Malformed link (empty name or URL) |
| LT007 | info | Link without a description |
| LT008 | warning | Duplicate URL |
| LT009 | warning | Relative URL (prefer absolute `https://`) |
| LT010 | warning | Insecure `http://` URL |
| LT011 | error | Empty document |
| LT012 | error | H1 present but empty |
| LT014 | info | `## Optional` section detected (good practice) |

## Audit scoring

Modeled on Lighthouse: the score is `passed / applicable`, where
`not-applicable` checks are excluded (they never drag the score down) and a
`warn` counts as **half a pass** so recommendations nudge without failing you.

| Check | Fails when |
| :-- | :-- |
| `llms-txt-present` | `/llms.txt` is missing, empty or non-2xx |
| `llms-txt-valid` | The file has structural (error-level) lint problems |
| `llms-txt-title` | No H1 title |
| `llms-txt-summary` | No summary (warn, not fail) |
| `llms-txt-links` | No linked resources (warn) |
| `llms-txt-links-reachable` | A linked URL returns ≥ 400 (only with `--check-links`) |

## Tests

```bash
npm test          # builds, then runs the node:test suite in dist/test/
```

## License

MIT
