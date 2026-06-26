# context-compactor

A **zero-dependency LLM prompt / context compression toolkit** written in
TypeScript. It trims the number of tokens you send to an LLM — losslessly first,
then progressively more aggressively — while keeping the information that
actually matters for the task.

This is a faithful, transparent re-implementation of the techniques behind the
June 2026 **"context compression"** trend (the *Headroom* project and the
LLMLingua / Selective-Context line of research): real models pay per token,
longer inputs cost more *and* degrade quality, so squeezing the prompt is one of
the highest-leverage optimizations in an agent / RAG stack.

> 日本語の概要: LLM に渡すプロンプト／コンテキストのトークン数を、意味を保ったまま
> 削減する依存ゼロの TypeScript ツールです。空白整形・重複除去・コードコメント除去
> （ロスレス）から、フィラー語句除去・ストップワード間引き・クエリ関連度に基づく文の
> 取捨選択（トークン予算に合わせる）まで、6 段階のパイプラインで圧縮します。

## Why

- **Cost** — you pay per input token. 60–95% fewer tokens ≈ 60–95% lower input cost.
- **Quality** — LLMs lose signal in long, noisy contexts. Removing redundancy can
  *improve* answers, not just cheapen them.
- **Budget fitting** — pack the most relevant context into a fixed token budget
  (e.g. fit retrieved docs into a 4k window).

## How it works

A six-stage pipeline runs in order of increasing lossiness. Stages activate
based on the chosen **level** (and whether a **budget** is set):

| Stage | Level | Lossy? | What it does |
| :-- | :-: | :-: | :-- |
| `whitespace` | 0 | no | Collapse interior space runs (keeps indentation), strip trailing space, squash blank-line runs |
| `dedup` | 0 | no | Drop later exact duplicates of substantial lines (keeps short structural lines like `}`) |
| `comments` | 0 | no | Strip `//` / `#` / `/* */` comments inside fenced code blocks (or everywhere with `--code`) |
| `fillers` | 1 | mild | Remove/rewrite wordy filler ("in order to" → "to", drop "it is important to note that") |
| `stopwords` | 2 | yes | Thin a small set of low-information stop-words from prose (code untouched) |
| `relevance` | 3 | yes | TF-IDF rank sentences/code-blocks by query relevance, keep the best until the **budget** is met |

Prose-only stages never touch fenced code blocks, and the relevance ranker keeps
units in their original order so the output stays readable.

The token counter (`estimateTokens`) is a deterministic BPE approximation
(~4 chars/token for ASCII words, ~1 token per punctuation / CJK character) — no
multi-megabyte vocabulary, no network. It's used to compare prompts and drive
budget fitting, not to bill anyone.

## Install / build

Requires Node.js ≥ 20 and TypeScript (a global `tsc`, or `npx tsc`).

```bash
npm install      # installs the single dev-dependency: @types/node
npm run build    # tsc -> dist/
npm test         # node --test (10 tests, built-in runner, no test deps)
```

The shipped package has **zero runtime dependencies**.

## CLI usage

```
context-compactor [FILE] [options]
cat prompt.txt | context-compactor [options]

  -q, --query <text>   Query the context will answer (drives relevance ranking)
  -b, --budget <n>     Target token budget; trims until the output fits (implies level 3)
  -l, --level <0-3>    Aggressiveness: 0 lossless, 1 light, 2 medium, 3 aggressive (default 1)
      --code           Treat the whole input as source code (strip all comments)
  -s, --stats          Print compression stats to stderr
  -j, --json           Emit {"compressed","stats"} as JSON on stdout
  -h, --help           Show help
```

### Examples

```bash
# Lossy-light cleanup with a stats report
node dist/cli.js examples/sample-context.txt --stats

# Fit a noisy doc into 120 tokens, biased toward a question
node dist/cli.js examples/sample-context.txt -b 120 -q "How do I configure the retry policy?" -s

# Pipe a huge context through medium compression
cat huge_context.txt | node dist/cli.js -l 2 > small_context.txt

# JSON output for programmatic use
node dist/cli.js docs.md -b 500 --json
```

On the bundled `examples/sample-context.txt`, a 120-token budget with a retry
query compresses **376 → 120 tokens (68% saved)** while keeping every
retry-configuration sentence and dropping the picnic / banana noise.

## Library usage

```ts
import { compress, estimateTokens, Level } from 'context-compactor';

const { compressed, stats } = compress(longContext, {
  query: 'How do I configure the retry policy?',
  budget: 500,            // implies Level.Aggressive
});

console.log(stats);
// {
//   originalTokens, compressedTokens, savedTokens,
//   ratio, appliedTechniques, budget, withinBudget
// }

estimateTokens(compressed); // number
```

## Project layout

```
context-compactor/
├── src/
│   ├── tokenizer.ts          # dependency-free BPE-approximate token estimator
│   ├── types.ts              # Level enum, options, Technique interface
│   ├── text.ts               # segment / sentence / word splitters
│   ├── compressor.ts         # the 6-stage pipeline + stats
│   ├── cli.ts                # argument parsing + stdin/stdout/JSON
│   ├── index.ts              # public API
│   └── techniques/
│       ├── whitespace.ts     # (lossless) verbatim compaction
│       ├── dedup.ts          # (lossless) duplicate removal
│       ├── comments.ts       # (lossless) code-aware comment stripping
│       ├── fillers.ts        # (light)    filler-phrase compaction
│       ├── stopwords.ts      # (medium)   stop-word thinning
│       └── relevance.ts      # (aggressive) TF-IDF budget-aware trimming
├── test/compressor.test.ts   # node:test suite
└── examples/sample-context.txt
```

## Design notes & limitations

- The token estimate is an approximation; for exact billing use the target
  model's real tokenizer. The pipeline only needs *monotonicity*, which the
  estimator guarantees.
- `stopwords` and `relevance` are lossy by design — keep them for retrieval /
  summarization context, not for text that must be reproduced verbatim.
- The relevance ranker is intentionally a transparent TF-IDF scorer (no
  embeddings, no API). That makes it fast, free and explainable, at the cost of
  semantic nuance a neural compressor would catch.

## License

MIT
