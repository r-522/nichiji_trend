# geo-forge

A **zero-dependency TypeScript CLI** for the two things that decide whether AI
answer engines can find and cite your content in 2026:

1. **`llms.txt`** — generate and validate the [llms.txt](https://llmstxt.org/)
   standard file that gives LLMs a curated, Markdown index of your site.
2. **GEO scoring** — score any page for **Generative Engine Optimization**: how
   likely ChatGPT Search, Perplexity, Gemini, and Google AI Overviews are to
   cite it, based on 2026 GEO research.

No runtime dependencies. The only devDependency is the TypeScript compiler's
Node type definitions — the code itself pulls in nothing.

## Why this exists

AI answer engines are becoming the new front page of the web. Two techniques
consistently move the needle on whether your content gets surfaced:

- Publishing a `/llms.txt` so models get a clean, link-first map of your docs.
- Writing content the way answer engines reward — statistics, quotations,
  inline citations, definition-first phrasing, fresh dates, and chunkable
  structure. Princeton's GEO study measured lifts of up to **+40%** in AI
  citations from exactly these moves.

`geo-forge` turns both into a repeatable command you can run in CI.

## Install & build

```bash
npm install      # installs @types/node (devDependency) only
npm run build    # tsc -> dist/
npm test         # runs the built-in test suite
```

Requires Node.js ≥ 18.

## Usage

### 1. Generate an `llms.txt`

Walks a content directory (`.md`, `.mdx`, `.html`), groups pages into H2
sections by top-level folder, and emits a spec-compliant `llms.txt`:

```bash
node dist/src/cli.js generate ./docs \
  --base-url https://acme.dev \
  --name "Acme Docs" \
  --full \
  --out .
```

- `--full` also writes `llms-full.txt` with every page's text inlined, so an LLM
  can ingest the whole corpus in a single fetch.
- Omit `--out` to print to stdout.

Titles and summaries come from YAML frontmatter (`title`, `summary`/
`description`) when present, otherwise from the first H1 and first sentence.

### 2. Validate an `llms.txt`

```bash
node dist/src/cli.js validate ./llms.txt
```

Checks the document against the spec: a single required H1, a recommended
blockquote summary, and H2 sections whose bodies are `- [name](url): notes`
link lists. Reports errors (spec violations) and warnings (relative links,
prose inside link lists, empty sections, …).

### 3. Score a page for GEO

```bash
node dist/src/cli.js score ./blog/post.md          # Markdown
node dist/src/cli.js score ./public/post.html --html   # HTML (also checks JSON-LD)
```

Produces a 0–100 score, a letter grade, a per-factor breakdown, and a ranked
list of the highest-impact fixes.

## How the GEO score works

Each factor is a heuristic proxy for a research-backed citation driver:

| Factor | Weight | Research signal |
| :--- | :--- | :--- |
| Statistics & concrete numbers | 1.6 | Stats in a passage ≈ **+32%** citations |
| Quotations & expert voices | 1.4 | Direct quotations ≈ **+41%** (largest single lift) |
| Definition-first / answer-up-front | 1.5 | Definition lead ≈ **2.1×** citation rate |
| Inline citations & outbound links | 1.2 | Inline citations ≈ **+30%** |
| Retrievable structure (headings/lists/FAQ) | 1.1 | Structure ≈ **+17.3%** across engines |
| Freshness / explicit dates | 1.0 | Fresh content cited ≈ **4.3×** more often |
| Structured data (JSON-LD, HTML) | 0.9 | Schema ≈ **+67%** LLM discoverability |
| Content depth | 0.7 | Thin pages are rarely retrieved |

The score is a weighted blend of these factors, normalized to 0–100. It's a
**writing aid**, not a ranking guarantee — it operationalizes the findings into
a checklist you can act on.

## Project layout

```
geo-forge/
├── src/
│   ├── cli.ts            # argument parsing + command dispatch
│   ├── generate.ts       # llms.txt / llms-full.txt generator
│   ├── validate.ts       # spec validator
│   ├── score.ts          # GEO scoring engine
│   ├── types.ts          # shared types
│   └── lib/
│       ├── markdown.ts   # dependency-free MD/HTML extraction
│       └── walk.ts       # directory walking + page parsing
├── test/run.ts           # zero-dependency test runner
└── examples/sample-site/ # demo content used by tests + `npm run demo`
```

## License

MIT
