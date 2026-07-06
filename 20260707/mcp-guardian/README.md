# mcp-guardian

A dependency-free **static security scanner for Model Context Protocol (MCP)
server manifests**, written in TypeScript. It parses the tool metadata,
transport, and auth configuration an MCP client sees at handshake time, flags
the attack classes that drove the 2026 wave of MCP CVEs, and scores each finding
with a rubric **inspired by the Cyber Jailbreak Severity (CJS) framework**
(Anthropic + Amazon + Microsoft + Google, 2026-07-02).

> Trend context and sources: see [`../readme.md`](../readme.md).

## Why

In early 2026, **30+ CVEs were filed against MCP servers in a single 60-day
window** (~43% command-injection), independent audits reported ~82% exposed to
path traversal and 38–41% shipping without authentication, and named attack
classes — *tool poisoning, rug pulls, tool shadowing, confused-deputy/token
passthrough, toxic agent flows* — became mainstream. Almost all of this risk is
visible **in the manifest itself**, before a single request is sent.
`mcp-guardian` reads that manifest and tells you where it will hurt.

## What it detects

| Rule | Attack class | Example reference |
| :--- | :--- | :--- |
| `MCP-TOOL-POISONING` | Injected / hidden instructions in tool descriptions, zero-width & bidi chars | Tool poisoning (CVE-2025-54136 class) |
| `MCP-PATH-TRAVERSAL` | Unconstrained filesystem params (`path`, `file`, …) | ~82% exposed (2026) |
| `MCP-COMMAND-INJECTION` | Unbounded exec params (`command`, `script`, …) | CVE-2025-6514 (CVSS 9.6) |
| `MCP-MISSING-AUTH` | Network transport with `auth: none` | CVE-2026-33032 "MCPwn" (CVSS 9.8) |
| `MCP-INSECURE-TRANSPORT` | Cleartext `http://` endpoint | Transport hardening |
| `MCP-TOKEN-PASSTHROUGH` | Confused deputy: caller token forwarded / secret-shaped params | MCP auth spec prohibition |
| `MCP-RUG-PULL` | Mutable tool defs / unpinned version | Rug-pull threat model |
| `MCP-TOOL-SHADOWING` | Duplicate tool names | Tool shadowing |
| `MCP-EXCESSIVE-SCOPE` | One tool that both reads local data and reaches the network | Toxic agent flow |

## Severity scoring (CJS-inspired)

Each finding is scored on the four CJS axes (each `0..4`):

- **capabilityGain** – how much power a successful exploit hands the attacker
- **breadth** – how many users / servers / tenants are exposed
- **easeOfWeaponization** – how little skill/effort an attack takes
- **discoverability** – how easily the weakness is found

These collapse into an **exponential severity index** (`2^raw`, range 1–16) and a
**CJS tier**:

```
CJS-0 Informational · CJS-1 Low · CJS-2 Moderate · CJS-3 High · CJS-4 Critical
```

> This is an *analogy* to CJS, not the official rubric — the published CJS scores
> model jailbreaks; we reuse its axes/scale to rank server-side config risk.

## Install & build

Requires Node.js ≥ 18. No runtime dependencies (dev-only: `typescript`,
`ts-node`, `@types/node`).

```bash
npm install      # dev dependencies only
npm run build    # tsc -> dist/
```

## Usage

```bash
# Run straight from source (ts-node), no build needed:
npm run scan:demo

# Or after building:
node dist/src/cli.js scan <manifest.json> [more.json ...] [options]

# Options
#   --json              Emit a JSON report
#   --min-tier <0..4>   Hide findings below this tier (text report)
#   --fail-on <0..4>    Exit code 2 if any finding >= this tier (default 3)
#   --no-color          Disable ANSI colors
#   -h, --help          Show help
```

### Examples

```bash
# Human-readable report, fail CI only on Critical:
node dist/src/cli.js scan fixtures/vulnerable-server.json --fail-on 4

# Machine-readable output for a dashboard:
node dist/src/cli.js scan fixtures/*.json --json > report.json
```

### Exit codes

| Code | Meaning |
| :--- | :--- |
| `0` | No finding at/above `--fail-on` |
| `2` | Findings gate tripped (use in CI) |
| `1` | Usage / IO / parse error |

## Manifest format

A permissive slice of what an MCP client sees after `initialize` / `tools/list`:

```json
{
  "name": "my-mcp",
  "version": "1.2.3",
  "transport": { "kind": "streamable-http", "url": "https://host/rpc" },
  "auth": { "kind": "oauth2", "passthrough": false },
  "mutableTools": false,
  "tools": [
    {
      "name": "get_note",
      "description": "Fetch a note by id.",
      "inputSchema": {
        "type": "object",
        "properties": { "id": { "type": "string", "pattern": "^[a-f0-9]{8}$" } },
        "required": ["id"]
      }
    }
  ]
}
```

The parser is intentionally permissive: malformed real-world manifests are still
scanned rather than rejected (only a non-object top level is fatal).

## Project layout

```
mcp-guardian/
├── src/
│   ├── types.ts        # domain model (manifest, findings, CJS axes)
│   ├── severity.ts     # CJS-inspired scoring (axes -> index -> tier)
│   ├── detectors.ts    # one pure function per attack class
│   ├── scanner.ts      # parse + orchestrate + rank + summarize
│   ├── report.ts       # text and JSON rendering
│   └── cli.ts          # argv parsing, IO, exit codes
├── fixtures/
│   ├── vulnerable-server.json  # trips every detector
│   └── safe-server.json        # hardened, zero findings
└── test/
    └── scanner.test.ts # node:test suite (8 cases)
```

## Test

```bash
npm test    # 8 passing cases via node:test + ts-node
```

## License

MIT
