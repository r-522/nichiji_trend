# mcp-cli-token-meter

> Measure the **context-token cost** of exposing agent tools over an **MCP channel**
> vs a **CLI channel** — the concrete trade-off behind the mid-2026 "MCP vs CLI"
> debate. TypeScript, **zero runtime dependencies**, runs on Node 22+.

## Why this exists

In 2026 — "the year agents went mainstream" — a recurring finding made the rounds
on tech SNS and blogs:

> A CLI invocation averages **~200 tokens**, while the equivalent **MCP** operation
> can cost **32,000–82,000 tokens**, because the self-describing JSON-RPC 2.0 +
> JSON Schema tool catalogue stays resident in the model's context and is
> re-presented on every turn.

Rather than argue about it, this tool **runs an agent scenario through both
channels and accounts the tokens**, so you can see *where* the cost comes from and
choose per workload. (The headline figures come from real-world stacks with far
larger schemas than the toy tools here; this project reproduces the *shape* of the
gap, not the absolute numbers.)

## What it does

1. Registers a small catalogue of tools (`search_docs`, `read_file`, `list_dir`,
   `http_get`, `sql_query`) with real (mock, deterministic) handlers.
2. Defines two **channels**:
   - **`McpChannel`** — full `tools/list` JSON Schema catalogue + `tools/call`
     JSON-RPC request/response envelopes.
   - **`CliChannel`** — a terse man-page catalogue + `$ tool --flag value`
     invocations + raw line-oriented stdout.
3. Runs a 6-step **scenario** through each channel — actually executing the tools —
   and a deterministic token estimator accounts:
   - the **resident catalogue** cost (counted once, and amortized per turn),
   - per-step **call** and **result** tokens.
4. Prints a comparison report (or `--json`).

The amortized total models the realistic detail that an LLM agent loop keeps the
tool catalogue in context **every turn**, which is exactly where MCP's verbosity
compounds.

## Run it

Requires **Node ≥ 22.6** (uses built-in TypeScript type-stripping and the built-in
test runner — nothing to `npm install`).

```bash
npm start          # pretty report
npm run json       # machine-readable JSON
npm test           # run the test suite (node --test)
npm run typecheck  # optional: needs `npm i` for the typescript devDependency
```

Or directly:

```bash
node --experimental-strip-types src/index.ts
node --experimental-strip-types --test tests/*.test.ts
```

## Example output

```
  MCP: MCP (JSON-RPC 2.0 + JSON Schema)
    tool catalogue (resident, 1 copy) :     1084 tok
    interaction (calls + results)     :     1544 tok
    total (catalogue resident/turn)   :     8048 tok

  CLI: CLI (man entries + raw stdout)
    tool catalogue (resident, 1 copy) :      207 tok
    interaction (calls + results)     :      500 tok
    total (catalogue resident/turn)   :     1742 tok

    single-copy ratio (MCP / CLI)      : 3.72x
    amortized ratio  (MCP / CLI)       : 4.62x
    tokens saved by CLI (amortized)    : 6306 tok
```

## Project layout

```
mcp-cli-token-meter/
├── package.json
├── tsconfig.json
├── src/
│   ├── tokenizer.ts   # deterministic, dependency-free token estimator
│   ├── tools.ts       # tool registry + mock handlers
│   ├── channel.ts     # McpChannel + CliChannel (rendering strategies)
│   ├── harness.ts     # runs a scenario, accounts tokens, compares channels
│   ├── scenario.ts    # the default multi-step agent task
│   ├── report.ts      # human-readable report
│   └── index.ts       # CLI entry point
└── tests/
    └── harness.test.ts
```

## Extending it

- **Add a tool**: append to `DEFAULT_TOOLS` in `src/tools.ts`.
- **Change the workload**: edit `DEFAULT_SCENARIO` in `src/scenario.ts`.
- **Try a new channel** (e.g. a "compact JSON" or "gRPC" channel): implement the
  `Channel` interface in `src/channel.ts` and feed it to `runScenario`.

## Note on the tokenizer

`src/tokenizer.ts` is a heuristic (alphanumeric runs → ~4 chars/token, each
punctuation char → 1 token, newlines counted). It is **not** a model-accurate BPE
tokenizer; it deliberately captures the property that punctuation-dense JSON costs
more than terse CLI text, which is what drives the comparison. Swap it for a real
tokenizer if you need exact counts for a specific model.

## License

MIT
