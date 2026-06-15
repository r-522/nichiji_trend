# aid-dns-toolkit

**Generate, parse, validate and *discover* AI agents over DNS — using the DNS-AID / AID (Agent Identity & Discovery) v1 convention.** Zero runtime dependencies; runs on Node's native TypeScript support.

> **What is DNS-AID / AID?** A 2026 open standard (Linux Foundation Agentic AI Foundation + IETF draft) that lets AI agents publish their endpoint and protocol as a single DNS `TXT` record at `_agent.<domain>` — so other agents can *find and verify* them with no central registry. After discovery, richer protocols like **MCP** or **A2A** take over the conversation. See `../readme.md` for the full trend writeup.

## Why it matters

MCP and A2A solved "how agents *talk*". DNS-AID solves the step before that: **how agents *find* each other** — using DNS (TXT / SVCB / TLSA) and DNSSEC, infrastructure that already exists everywhere. No new servers, no vendor lock-in, no single point of failure.

## Record format (AID v1)

A single `TXT` record, semicolon-delimited `key=value` pairs:

```
_agent.example.com.      300 IN TXT "v=aid1;u=https://api.example.com/mcp;p=mcp;a=pat;s=Example MCP Assistant"
_agent._mcp.example.com. 300 IN TXT "v=aid1;u=https://api.example.com/mcp;p=mcp"
```

| Key | Long | Meaning | Required |
| :-- | :--- | :------ | :------- |
| `v` | version | Must be `aid1` | ✅ |
| `u` | uri     | Absolute endpoint URL (https for remote protos) | ✅ |
| `p` | proto   | `mcp`, `a2a`, `openapi`, `grpc`, `local`, … | ✅ |
| `a` | auth    | `none`, `pat`, `apikey`, `oauth2_code`, `mtls`, … | – |
| `s` | desc    | Short human-readable description | – |
| `d` | docs    | Capability / documentation URL | – |
| `e` | expires | ISO 8601 expiry | – |
| `k` | kid     | Public-key id for record signing (PKA) | – |
| `i` | id      | Stable agent identifier | – |

**Discovery:** when a protocol is requested, query `_agent._<proto>.<domain>` first, then fall back to the base `_agent.<domain>` record. Authenticity comes from **DNSSEC**; the TXT record **MUST NOT contain secrets**.

## Requirements

- **Node.js ≥ 22.6** (uses native TypeScript type-stripping — no build step to run or test).

## Quick start

```bash
# from this directory
node src/cli.ts --help

# build a zone line for your domain
node src/cli.ts new --uri https://api.example.com/mcp --proto mcp \
                    --auth pat --desc "Example MCP Assistant" --domain example.com

# parse / validate a record
node src/cli.ts parse    "v=aid1;u=https://api.example.com/mcp;p=mcp"
node src/cli.ts validate "v=aid1;u=http://api.example.com/mcp;p=mcp"

# lint + security audit (flags leaked secrets, http endpoints, embedded creds…)
node src/cli.ts doctor   "v=aid1;u=https://api.example.com/mcp;p=mcp;a=apikey;s=key sk-XXXXXXXXXXXXXXXX"

# discover an agent — against a local mock zone (offline) …
node src/cli.ts resolve example.com --proto mcp --zone examples/zone.json
# … or against real DNS (omit --zone)
node src/cli.ts resolve modelcontextprotocol.io --proto mcp
```

`npm run demo` runs the offline resolve example.

## Commands

| Command | Description |
| :------ | :---------- |
| `new`      | Build a record / zone line from flags (`--json` for structured output). |
| `parse`    | Parse a TXT value to JSON. |
| `validate` | Validate against the AID v1 spec; prints the canonical form. |
| `doctor`   | Spec validation **plus** security checks (secret leakage, userinfo in URL, localhost, missing metadata). |
| `resolve`  | Run the proto-first / base-fallback discovery algorithm. `--zone <file>` uses a mock zone instead of system DNS. |

## Library API

```ts
import { parseRecord, buildRecord, resolveAgent, zoneLookup, doctor } from "./src/index.ts";

const { txt, ok } = buildRecord({ uri: "https://api.example.com/mcp", proto: "mcp", auth: "pat" });

// Resolve against real DNS:
const res = await resolveAgent("example.com", { proto: "mcp" });

// …or inject any TXT lookup (mock zone, DoH, cache, etc.):
const lookup = zoneLookup({ "_agent._mcp.example.com": ["v=aid1;u=https://x/mcp;p=mcp"] });
const offline = await resolveAgent("example.com", { proto: "mcp", lookup });
```

The `resolveAgent` lookup is fully pluggable (`LookupTxt`), so the same code path works against the OS resolver, a JSON zone, DNS-over-HTTPS, or a test double.

## Develop / test

```bash
node --test test/*.test.ts     # 20 tests, no install required

npm install                    # only needed for type-checking
npm run typecheck              # tsc --noEmit (needs @types/node)
```

## Project layout

```
src/
  record.ts     parse / validate / serialize AID TXT records + token registries
  builder.ts    build records and BIND-style zone lines
  resolver.ts   pluggable DNS discovery (proto-first, base-fallback)
  doctor.ts     spec lint + security audit
  cli.ts        command-line interface
  index.ts      library entry
test/           node:test suites (record / resolver / doctor)
examples/       mock zone.json + sample-records.txt
```

## Notes & disclaimer

This is an independent, educational re-implementation of the **AID v1 core** (naming convention, TXT format, discovery flow) reconstructed from the public IETF drafts and spec docs. It is **not** the official `@agentcommunity/aid` implementation, and it does not perform DNSSEC validation itself — it relies on a validating resolver upstream and surfaces the trust assumption. See `../readme.md` for sources.

## License

MIT
