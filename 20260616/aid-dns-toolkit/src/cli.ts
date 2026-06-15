#!/usr/bin/env node
/**
 * aid-dns-toolkit CLI.
 *
 * Commands:
 *   aid new      --uri <url> --proto <p> [--auth <a>] [--desc <s>] [--docs <url>]
 *                [--domain <d>] [--proto-record] [--ttl <n>]
 *   aid parse    "<txt>"
 *   aid validate "<txt>"
 *   aid doctor   "<txt>"
 *   aid resolve  <domain> [--proto <p>] [--zone <file.json>]
 *
 * Runs directly on Node's native TypeScript support: `node src/cli.ts ...`.
 */
import { readFile } from "node:fs/promises";
import { buildRecord, toZoneLine } from "./builder.ts";
import { doctor } from "./doctor.ts";
import { parseRecord, serializeRecord, type ValidationIssue } from "./record.ts";
import { resolveAgent, zoneLookup } from "./resolver.ts";

interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): Args {
  const _: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      _.push(a);
    }
  }
  return { _, flags };
}

function str(v: string | boolean | undefined): string | undefined {
  return typeof v === "string" ? v : undefined;
}

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const GREEN = "\x1b[32m";
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code: string, s: string) => (useColor ? `${code}${s}${RESET}` : s);

function printIssues(issues: ValidationIssue[]): void {
  for (const i of issues) {
    const tag = i.level === "error" ? c(RED, "ERROR") : c(YELLOW, "WARN ");
    const field = i.field ? ` [${i.field}]` : "";
    console.log(`  ${tag}${field} ${i.message}`);
  }
}

function summarize(ok: boolean, issues: ValidationIssue[]): void {
  const errors = issues.filter((i) => i.level === "error").length;
  const warns = issues.filter((i) => i.level === "warning").length;
  if (ok) {
    console.log(c(GREEN, `✓ valid`) + (warns ? ` (${warns} warning${warns > 1 ? "s" : ""})` : ""));
  } else {
    console.log(c(RED, `✗ invalid`) + ` (${errors} error${errors > 1 ? "s" : ""}, ${warns} warning${warns > 1 ? "s" : ""})`);
  }
}

const HELP = `aid-dns-toolkit — DNS-AID / AID (Agent Identity & Discovery) CLI

USAGE
  aid <command> [args]

COMMANDS
  new        Build a record. --uri <url> --proto <p> [--auth] [--desc] [--docs]
             [--domain <d>] [--proto-record] [--ttl <n>] [--json]
  parse      Parse a TXT value to JSON.        aid parse "<txt>"
  validate   Validate a TXT value (spec).      aid validate "<txt>"
  doctor     Lint + security audit.            aid doctor "<txt>"
  resolve    Discover an agent via DNS.        aid resolve <domain> [--proto <p>] [--zone <file>]

EXAMPLES
  aid new --uri https://api.example.com/mcp --proto mcp --auth pat \\
          --desc "Example MCP Assistant" --domain example.com
  aid parse "v=aid1;u=https://api.example.com/mcp;p=mcp"
  aid resolve example.com --proto mcp --zone examples/zone.json
`;

async function main(): Promise<number> {
  const { _, flags } = parseArgs(process.argv.slice(2));
  const cmd = _[0];

  if (!cmd || flags.help || cmd === "help") {
    console.log(HELP);
    return cmd ? 0 : 1;
  }

  switch (cmd) {
    case "new": {
      const uri = str(flags.uri);
      const proto = str(flags.proto);
      if (!uri || !proto) {
        console.error("error: --uri and --proto are required");
        return 2;
      }
      const built = buildRecord({
        uri,
        proto,
        auth: str(flags.auth),
        desc: str(flags.desc),
        docs: str(flags.docs),
        expires: str(flags.expires),
        kid: str(flags.kid),
        id: str(flags.id),
      });
      if (flags.json) {
        console.log(JSON.stringify({ txt: built.txt, ...built }, null, 2));
        return built.ok ? 0 : 1;
      }
      const domain = str(flags.domain);
      if (domain) {
        const ttl = str(flags.ttl) ? Number(flags.ttl) : undefined;
        console.log(toZoneLine(domain, built.txt, { proto: flags["proto-record"] ? proto : undefined, ttl }));
      } else {
        console.log(built.txt);
      }
      if (built.issues.length) printIssues(built.issues);
      return built.ok ? 0 : 1;
    }

    case "parse": {
      const raw = _[1];
      if (!raw) {
        console.error('error: usage: aid parse "<txt>"');
        return 2;
      }
      const parsed = parseRecord(raw);
      console.log(JSON.stringify(parsed.record, null, 2));
      if (parsed.issues.length) printIssues(parsed.issues);
      return parsed.ok ? 0 : 1;
    }

    case "validate": {
      const raw = _[1];
      if (!raw) {
        console.error('error: usage: aid validate "<txt>"');
        return 2;
      }
      const parsed = parseRecord(raw);
      console.log("canonical: " + serializeRecord(parsed.record!));
      printIssues(parsed.issues);
      summarize(parsed.ok, parsed.issues);
      return parsed.ok ? 0 : 1;
    }

    case "doctor": {
      const raw = _[1];
      if (!raw) {
        console.error('error: usage: aid doctor "<txt>"');
        return 2;
      }
      const report = doctor(raw);
      printIssues(report.issues);
      summarize(report.ok, report.issues);
      return report.ok ? 0 : 1;
    }

    case "resolve": {
      const domain = _[1];
      if (!domain) {
        console.error("error: usage: aid resolve <domain> [--proto <p>] [--zone <file>]");
        return 2;
      }
      const zoneFile = str(flags.zone);
      let lookup;
      if (zoneFile) {
        const zone = JSON.parse(await readFile(zoneFile, "utf8"));
        lookup = zoneLookup(zone);
      }
      const res = await resolveAgent(domain, { proto: str(flags.proto), lookup });
      if (res.record && res.name) {
        console.log(`resolved via ${c(GREEN, res.source!)} record ${res.name}`);
        console.log(JSON.stringify(res.record, null, 2));
      }
      if (res.issues.length) printIssues(res.issues);
      summarize(res.ok, res.issues);
      return res.ok ? 0 : 1;
    }

    default:
      console.error(`error: unknown command "${cmd}"\n`);
      console.log(HELP);
      return 2;
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`fatal: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
