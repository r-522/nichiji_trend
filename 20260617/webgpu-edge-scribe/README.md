# 🔒 WebGPU Edge Scribe

A privacy-first AI **text studio that runs a quantized LLM entirely in your
browser** using **WebGPU** + [WebLLM](https://github.com/mlc-ai/web-llm).
No backend, no API key, no network round-trips during inference — your text
never leaves the device.

> Trend captured: 2026-06-17 (JST). In-browser on-device LLM inference is one of
> the dominant developer trends of mid-2026, driven by WebGPU reaching W3C
> Candidate Recommendation (March 2026, 84%+ browser support), privacy
> regulation, and the per-request cost of server-side inference.

## What it does

Paste any text and run one of four on-device tasks:

| Task | Description |
| --- | --- |
| **Summarize** | 3-bullet summary of the source text |
| **Rewrite** | Rewrite in a tone/style you specify |
| **Translate** | Translate into a target language |
| **Ask about text** | Answer a question grounded only in the source text |

Generation streams token-by-token, and the first run downloads the model once
(~1 GB for the default 1.5B model) and caches it in the browser for offline reuse.

## Architecture

The app is intentionally tiny and layered. The UI depends only on the
`LlmEngine` interface, so the real WebGPU engine and a deterministic mock are
fully interchangeable:

```
src/
  types.ts     # LlmEngine contract + shared types
  prompts.ts   # pure task → prompt builders (unit-tested)
  engine.ts    # WebLLMEngine (WebGPU) + MockEngine (fallback/tests) + factory
  ui.ts        # the only DOM-touching module
  main.ts      # entry point
```

- **`WebLLMEngine`** lazily imports `@mlc-ai/web-llm` from a CDN at runtime, so a
  page that never starts inference downloads nothing and `tsc` stays fully
  offline-buildable.
- **`MockEngine`** is a deterministic, dependency-free engine that implements the
  exact same streaming + lifecycle contract. It powers the automated tests and
  is used automatically when the browser has no WebGPU.

## Run it

WebGPU + ES modules must be served over http(s) (not `file://`):

```bash
npm run build     # compile TypeScript → dist/
npm run serve     # static server on http://localhost:8080
# open http://localhost:8080 in a WebGPU-capable browser (Chrome/Edge 113+, etc.)
```

The committed `dist/` lets you skip the build and just `npm run serve`.

## Test

```bash
npm test          # builds, then runs node:test against the compiled output
```

12 tests cover the prompt builders and the engine streaming/lifecycle contract
via the `MockEngine` (no GPU or network required).

## Browser support

Requires a WebGPU-capable browser. Without WebGPU the app still loads and runs
the transparent mock engine, clearly labelled in the status bar — so the full UI,
streaming, and error paths remain exercisable everywhere.

## License

MIT
